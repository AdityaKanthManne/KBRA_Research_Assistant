"""Build a de-identified feature extract from the official UCI workbook.
Requires xlrd. Usage: python scripts/build_historical_credit.py /path/to/official.zip
"""
import hashlib
import io
import json
import math
import sys
import zipfile
from pathlib import Path

import xlrd

archive = Path(sys.argv[1]).read_bytes()
with zipfile.ZipFile(io.BytesIO(archive)) as z:
    source = z.read("default of credit card clients.xls")
sheet = xlrd.open_workbook(file_contents=source).sheet_by_index(0)
assert sheet.row_values(1)[1:3] == ["LIMIT_BAL", "SEX"]
rows = []
for row in sheet.get_rows():
    if row[0].ctype != xlrd.XL_CELL_NUMBER:
        continue
    v = [cell.value for cell in row]
    limit = v[1]
    assert limit > 0 and v[24] in (0, 1)
    # Exclude demographics, source IDs and future outcomes from predictors.
    features = [
        v[6],  # September repayment status
        sum(x > 0 for x in v[6:12]),  # April–September late months
        max(-1, min(5, v[12] / limit)),  # September bill utilization
        max(0, min(3, v[18] / limit)),  # September payment / limit
        round(math.log(limit), 5),
    ]
    rows.append([*map(lambda x: round(x, 5), features), int(v[24])])
assert len(rows) == 30000
out = {
    "source": "https://doi.org/10.24432/C55S3H",
    "license": "CC BY 4.0",
    "sourceSha256": hashlib.sha256(source).hexdigest(),
    "features": ["September repayment status", "Late months in six months",
                 "September bill / limit", "September payment / limit", "Log credit limit"],
    "rows": rows,
}
Path("frontend/public/demo/uci-credit.json").write_text(json.dumps(out, separators=(",", ":")))
