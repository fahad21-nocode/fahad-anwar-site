"""Turn the Home Office register CSVs into the tracker page and its CSV.

Usage: python build.py <folder with the two CSVs> [date]
"""
import csv, html, pathlib, re, sys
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

# Write the list into the page itself. Most AI crawlers don't run JavaScript,
# so anything loaded later by a script is invisible to them.
esc = html.escape
stated = [(t, n) for t, n in by_town if t != "Not stated"]
(a, an), (b, bn), (c, cn) = stated[:3]
parts = {
    "top": f"{esc(a)} gained the most ({an}), then {esc(b)} ({bn}) and {esc(c)} ({cn}).",
    "bars": "".join(
        f'\n<li><button type="button" data-town="{esc(t)}"><span>{esc(t)}</span><span class="track">'
        f'<span class="bar" style="--v:{n / an:.4f}"></span><span>{n:,}</span></span></button></li>'
        for t, n in stated[:15]) + "\n",
    "rows": "".join("\n<tr>" + "".join(f"<td>{esc(v)}</td>" for v in r) + "</tr>" for r in rows) + "\n",
}
page = root / "docs/tracker.html"
text = page.read_text(encoding="utf-8")
for name, new in parts.items():
    text, n = re.subn(rf"(<!--{name}-->).*?(<!--/{name}-->)", lambda m: m[1] + new + m[2], text, flags=re.S)
    assert n == 1, f"{name} marker missing from tracker.html"
page.write_text(text, encoding="utf-8", newline="\n")

# A company name starting = + - @ would run as a formula in Excel.
safe = lambda v: "'" + v if v.startswith(("=", "+", "-", "@")) else v
with open(out / f"new-sponsors-{date}.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["Organisation", "Town", "County", "Rating"])
    w.writerows([safe(v) for v in r] for r in rows)

print(total, "new sponsors,", towns, "towns,", everyone, "on the route")
print(by_town[:16])
