"""Append-only run snapshots and versioned SQLite schema."""

import hashlib
import json
import os
import sqlite3
import subprocess
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path


@contextmanager
def connect():
    path = Path(os.getenv("WORKBENCH_DB", "runtime/workbench.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path, timeout=15)
    con.row_factory = sqlite3.Row
    try:
        con.execute("PRAGMA foreign_keys=ON")
        yield con
        con.commit()
    finally:
        con.close()


def migrate():
    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS snapshots(id TEXT PRIMARY KEY, payload TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, model TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id), created_at TEXT NOT NULL);
        INSERT OR IGNORE INTO schema_migrations VALUES(1, CURRENT_TIMESTAMP);
        """)


def save_run(model, config, dataset, result, duration):
    now = datetime.now(UTC).isoformat()
    raw = json.dumps(dataset, sort_keys=True, allow_nan=False, separators=(",", ":"))
    digest = hashlib.sha256(raw.encode()).hexdigest()
    try:
        version = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], text=True, stderr=subprocess.DEVNULL
        ).strip()
        dirty = bool(
            subprocess.check_output(["git", "status", "--porcelain"], text=True).strip()
        )
    except (OSError, subprocess.CalledProcessError):
        version, dirty = "unavailable", True
    # A tree fingerprint identifies uncommitted implementation independently of HEAD.
    source_hash = hashlib.sha256()
    for folder in ("quant_engine", "data", "backend", "reports"):
        for file in sorted(Path(folder).rglob("*.py")):
            source_hash.update(str(file).encode())
            source_hash.update(file.read_bytes())
    run = {
        "id": "RUN-" + uuid.uuid4().hex[:12].upper(),
        "model": model,
        "config": config,
        "created_at": now,
        "status": "completed",
        "dataset_id": "synthetic-v1",
        "snapshot_hash": digest,
        "code_version": version,
        "working_tree_dirty": dirty,
        "source_hash": source_hash.hexdigest(),
        "duration_seconds": round(duration, 4),
        **result,
    }
    with connect() as c:
        c.execute("INSERT OR IGNORE INTO snapshots VALUES(?,?,?)", (digest, raw, now))
        c.execute(
            "INSERT INTO runs VALUES(?,?,?,?)",
            (run["id"], model, now, json.dumps(run, allow_nan=False)),
        )
    return run


def list_runs():
    with connect() as c:
        return [
            json.loads(r[0])
            for r in c.execute(
                "SELECT payload FROM runs ORDER BY created_at DESC LIMIT 100"
            )
        ]


def get_run(id):
    with connect() as c:
        row = c.execute("SELECT payload FROM runs WHERE id=?", (id,)).fetchone()
    if not row:
        raise KeyError("Research run not found")
    return json.loads(row[0])


def get_snapshot(digest):
    with connect() as c:
        row = c.execute(
            "SELECT payload FROM snapshots WHERE id=?", (digest,)
        ).fetchone()
    if not row:
        raise KeyError("Snapshot not found")
    return json.loads(row[0])
