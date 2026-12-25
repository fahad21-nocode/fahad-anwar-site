"""Turn the Home Office register CSVs into the tracker's data files.

Usage: python build.py <folder with the two CSVs> [date]
"""
import csv, json, pathlib, re, sys
import duckdb

root = pathlib.Path(__file__).parent
folder = pathlib.Path(sys.argv[1]).resolve().as_posix()
date = sys.argv[2] if len(sys.argv) > 2 else "2026-12-24"

sql = (root / "sql/tracker.sql").read_text(encoding="utf-8")
q = dict((m[0], m[1].strip()) for m in
         re.findall(r"-- name: (\w+)\n(.*?)(?=-- name:|\Z)", sql, re.S))

db = duckdb.connect()
run = lambda name: db.execute(q[name].replace("{dir}", folder.replace("'", "''")).replace("{date}", date))
run("load"); run("clean")

assert run("missing_from_register").fetchone()[0] == 0, "new sponsor not on the register"
total, towns, everyone = run("totals").fetchone()
by_town = run("by_town").fetchall()
rows = run("rows").fetchall()
assert total == len(rows) == sum(n for _, n in by_town)

out = root / "docs/data"
(out / "sponsors.json").write_text(json.dumps(
    {"date": date, "total": total, "towns": towns, "all": everyone, "byTown": by_town, "rows": rows},
    ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

# A company name starting = + - @ would run as a formula in Excel.
safe = lambda v: "'" + v if v.startswith(("=", "+", "-", "@")) else v
with open(out / f"new-sponsors-{date}.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["Organisation", "Town", "County", "Rating"])
    w.writerows([safe(v) for v in r] for r in rows)

print(total, "new sponsors,", towns, "towns,", everyone, "on the route")
print(by_town[:16])
