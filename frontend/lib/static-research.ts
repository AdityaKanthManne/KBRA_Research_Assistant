import { BASE_PATH } from "./deployment";
import type { Filing, Price, Security } from "./research";

type Catalog = {
  securities: Security[];
  bonds: Security[];
  listings_as_of: string;
  bonds_as_of: string;
};
let catalogPromise: Promise<Catalog> | undefined;
async function readJson<T>(path: string): Promise<T> {
  const r = await fetch(BASE_PATH + "/data/" + path, {
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok || !r.headers.get("content-type")?.includes("json"))
    throw new Error("This snapshot is unavailable in the published catalog.");
  return r.json();
}
function catalog() {
  if (!catalogPromise)
    catalogPromise = readJson<Catalog>("catalog.json").catch((e) => {
      catalogPromise = undefined;
      throw e;
    });
  return catalogPromise;
}
function matches(s: Security, q: string) {
  const text = (s.ticker + " " + s.name + " " + (s.id || "")).toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((t) => text.includes(t));
}
async function treasury(q: string): Promise<Security[]> {
  const url = new URL(
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/treasury_securities_auctions_v2",
  );
  url.searchParams.set("sort", "-record_date");
  url.searchParams.set("page[size]", "500");
  url.searchParams.set(
    "filter",
    /^[a-z0-9]{9}$/i.test(q)
      ? "cusip:eq:" + q.toUpperCase()
      : "record_date:lte:" + new Date().toISOString().slice(0, 10),
  );
  const res = await fetch(url, { signal: AbortSignal.timeout(18000) });
  if (!res.ok)
    throw new Error("US Treasury Fiscal Data is temporarily unavailable.");
  const payload = await res.json();
  const seen = new Set<string>();
  return (payload.data as Record<string, string>[])
    .flatMap((r) => {
      const id = r.cusip;
      const s: Security = {
        ticker: id,
        id,
        cik: "",
        name:
          "US Treasury " +
          [r.security_type, r.security_term, r.security_desc].join(" "),
        type: "Treasury",
        source: "US Treasury Fiscal Data",
        source_url:
          "https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/",
        details: {
          issue_date: r.issue_date,
          maturity_date: r.maturity_date,
          interest_rate: r.interest_rate,
          high_yield: r.high_yield,
          record_date: r.record_date,
        },
      };
      if (!id || seen.has(id) || !matches(s, q)) return [];
      seen.add(id);
      return [s];
    })
    .slice(0, 20);
}

export async function staticResearch(path: string): Promise<unknown> {
  const u = new URL(path, "https://local.invalid");
  const q = (u.searchParams.get("q") || "").trim();
  if (u.pathname === "/search" || u.pathname === "/market-search") {
    const c = await catalog();
    return (c.securities || [])
      .filter((s) => (u.pathname !== "/search" || s.cik) && matches(s, q))
      .sort(
        (a, b) =>
          Number(b.ticker.toLowerCase() === q.toLowerCase()) -
          Number(a.ticker.toLowerCase() === q.toLowerCase()),
      )
      .slice(0, 20);
  }
  if (u.pathname === "/fixed-income") {
    const kind = u.searchParams.get("kind") || "all";
    const c = await catalog();
    const bonds = (c.bonds || []).filter(
      (s) =>
        matches(s, q) &&
        (kind === "all" ||
          (kind === "corporate" && s.type === "Corporate bond") ||
          (kind === "municipal" && s.type === "Municipal bond") ||
          (kind === "government" && s.type === "Government bond")),
    );
    const wantTreasury =
      kind === "treasury" ||
      (kind === "all" && /treasury|bill|note|\b\d{9}\b/i.test(q));
    if (wantTreasury) {
      try {
        return [...(await treasury(q)), ...bonds].slice(0, 30);
      } catch (e) {
        if (!bonds.length) throw e;
      }
    }
    return bonds.slice(0, 20);
  }
  if (u.pathname.startsWith("/company/")) {
    const cik = u.pathname.slice("/company/".length);
    if (!/^\d{1,10}$/.test(cik)) throw new Error("Invalid CIK.");
    return readJson<Filing>("filings/" + cik + ".json");
  }
  if (u.pathname.startsWith("/prices/")) {
    const symbol = decodeURIComponent(
      u.pathname.slice("/prices/".length),
    ).toUpperCase();
    if (!/^[A-Z0-9.-]{1,16}$/.test(symbol)) throw new Error("Invalid symbol.");
    try {
      return (await readJson<{ prices: Price[] }>("prices/" + symbol + ".json"))
        .prices;
    } catch {
      throw new Error(
        "No published price snapshot for this symbol. Import a price CSV or connect a hosted research API.",
      );
    }
  }
  if (u.pathname.startsWith("/macro/")) {
    const series = u.pathname.slice("/macro/".length);
    if (!["FEDFUNDS", "CPIAUCSL", "UNRATE", "DGS10", "T10Y2Y"].includes(series))
      throw new Error("Unsupported economic series.");
    return readJson("macro/" + series + ".json");
  }
  throw new Error("This feature requires a hosted research API.");
}
