"""Check a CSV of employee records for thirteen common mistakes.

On your own:
    python hr_check.py records.csv
    python hr_check.py records.csv --date 2026-12-24 --out problems.csv

As a tool for an AI agent (it speaks MCP, the Model Context Protocol):
    claude mcp add hr-check -- python /full/path/to/hr_check.py --mcp
Then ask: "Check /full/path/to/records.csv with hr-check."
The agent gets employee IDs and never names, unless you ask it to include them.

Needs Python 3.9 or later and nothing else. It never changes your file.
Same checks as https://fahad21-nocode.github.io/fahad-anwar-site/checker.html
"""
import argparse
import csv
import datetime as dt
import json
import re
import sys

COLUMNS = ["employee_id", "first_name", "last_name", "date_of_birth", "job_title", "manager_id",
           "start_date", "contract", "contract_end", "leaving_date", "on_payroll", "right_to_work_expires"]
NEEDED = {"first_name": "first name", "last_name": "last name", "date_of_birth": "date of birth",
          "job_title": "job title", "start_date": "start date", "contract": "contract"}
DATES = ["date_of_birth", "start_date", "contract_end", "leaving_date", "right_to_work_expires"]


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        first = f.readline()
        f.seek(0)
        sep = max(",;\t", key=first.count)
        data = csv.DictReader(f, delimiter=sep)
        data.fieldnames = [h.strip().lower().replace(" ", "_") for h in data.fieldnames or []]
        missing = [c for c in COLUMNS if c not in data.fieldnames]
        if missing:
            raise ValueError("Your file needs these columns too: " + ", ".join(missing))
        rows = [{c: (r[c] or "").strip() for c in COLUMNS} for r in data]
    return [r for r in rows if any(r.values())]


def to_date(text):
    """2026-12-31 or 31/12/2026. None for blank, False for a date that doesn't exist."""
    if not text:
        return None
    m = re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})", text)
    parts = m.groups() if m else None
    if not parts:
        m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", text)
        parts = m.groups()[::-1] if m else None
    try:
        return dt.date(*map(int, parts)) if parts else False
    except ValueError:
        return False


def say(d):
    return f"{d.day} {d:%B %Y}"


def check(rows, today, names=True):
    found = []
    full = lambda r: f"{r['first_name']} {r['last_name']}".strip() if names else r["employee_id"]
    by_id, people = {}, {}
    for r in rows:
        by_id.setdefault(r["employee_id"], r)
    left_on = lambda r: (d := to_date(r["leaving_date"])) and d <= today and d

    for r in rows:
        d = {c: to_date(r[c]) for c in DATES}
        left = left_on(r)

        def add(rule, detail, urgent=False):
            found.append((r["employee_id"] or "(no ID)", full(r) if names else "", rule, detail, "Fix today" if urgent else "Fix this week"))

        if not r["employee_id"]:
            add("Missing details", "No employee ID.")
        elif by_id[r["employee_id"]] is not r:
            other = by_id[r["employee_id"]]
            add("ID used twice", f"Shares an ID with {full(other) if names else 'another record'}.")

        if r["first_name"] and r["last_name"] and r["date_of_birth"]:
            person = (r["first_name"].lower(), r["last_name"].lower(), d["date_of_birth"] or r["date_of_birth"])
            if person in people:
                add("Same person twice", f"Same name and date of birth as {people[person]}.")
            else:
                people[person] = r["employee_id"]

        gaps = [label for c, label in NEEDED.items() if not r[c]]
        if gaps:
            add("Missing details", f"No {', '.join(gaps)}.")
        for c in DATES:
            if d[c] is False:
                add("Impossible date", f"\"{r[c]}\" isn't a real date.")

        if left and r["on_payroll"].lower().startswith("y"):
            add("Leaver still paid", f"Left on {say(left)} and is still on the payroll.", True)
        if d["leaving_date"] and d["start_date"] and d["leaving_date"] < d["start_date"]:
            add("Left before starting", f"Started {say(d['start_date'])} but left {say(d['leaving_date'])}.")
        if r["contract"].lower().startswith("fixed"):
            if not r["contract_end"]:
                add("No contract end", "Fixed term contract with no end date.")
            elif d["contract_end"] and d["contract_end"] < today and not left:
                add("Contract run out", f"Fixed term ended {say(d['contract_end'])}. Extend it or end it.", True)
        if d["right_to_work_expires"] and d["right_to_work_expires"] < today and not left:
            add("Right to work expired", f"Ran out on {say(d['right_to_work_expires'])}. Do a new check.", True)
        if d["date_of_birth"] and d["start_date"] and (d["start_date"] - d["date_of_birth"]).days / 365.25 < 16:
            add("Too young", "Would have been under 16 on their first day. Check the date of birth.")

        if r["manager_id"] and not left:
            boss = by_id.get(r["manager_id"])
            if not boss:
                add("Manager not found", f"Reports to {r['manager_id']}, who isn't in the file.")
            elif left_on(boss):
                add("Manager has left", f"Reports to {full(boss)}, who left on {say(left_on(boss))}.")
            else:
                seen, at = set(), r
                while at and at["manager_id"] and at["employee_id"] not in seen:
                    seen.add(at["employee_id"])
                    at = by_id.get(at["manager_id"])
                if at and at["manager_id"] and at["employee_id"] == r["employee_id"]:
                    add("Managers in a loop", "Follow the managers up from here and you end up back at this person.")
    return sorted(found, key=lambda f: f[4] != "Fix today")


TOOL = {
    "name": "check_hr_records",
    "description": "Check a CSV of employee records for thirteen common mistakes: leavers still paid, expired right to "
                   "work, repeated IDs, missing details, impossible dates, managers who have left and more. "
                   "Returns each problem with the employee ID and how soon to fix it. Never changes the file.",
    "inputSchema": {
        "type": "object",
        "properties": {
            "file": {"type": "string", "description": "Full path to the CSV file"},
            "date": {"type": "string", "description": "Check as of this date, YYYY-MM-DD. Today if left out."},
            "include_names": {"type": "boolean", "description": "Include employee names. Leave this off unless the user asks for names."},
        },
        "required": ["file"],
    },
}


def run_tool(args):
    names = args.get("include_names") is True
    today = dt.date.fromisoformat(args["date"]) if args.get("date") else dt.date.today()
    rows = read(args["file"])
    problems = check(rows, today, names)
    lines = [f"{len(rows)} records checked as of {say(today)}, {len(problems)} problems found."]
    for who, name, rule, detail, when in problems:
        lines.append(f"{when}: {who}{' ' + name if name else ''}, {rule}. {detail}")
    return "\n".join(lines)


def serve():
    """Answer an AI agent over stdin and stdout, one JSON message per line."""
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    for line in sys.stdin:
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        if not isinstance(msg, dict) or "id" not in msg:
            continue
        method, params = msg.get("method"), msg.get("params") or {}
        reply = {"jsonrpc": "2.0", "id": msg["id"]}
        if method == "initialize":
            reply["result"] = {"protocolVersion": params.get("protocolVersion", "2025-06-18"),
                               "capabilities": {"tools": {}}, "serverInfo": {"name": "hr-check", "version": "1.0.0"}}
        elif method == "ping":
            reply["result"] = {}
        elif method == "tools/list":
            reply["result"] = {"tools": [TOOL]}
        elif method == "tools/call" and params.get("name") == TOOL["name"]:
            try:
                text, bad = run_tool(params.get("arguments") or {}), False
            except (KeyError, OSError, ValueError, csv.Error) as err:
                text, bad = f"Couldn't check that file. {err}", True
            reply["result"] = {"content": [{"type": "text", "text": text}], "isError": bad}
        else:
            reply["error"] = {"code": -32601, "message": f"Unknown method: {method}"}
        print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Check a CSV of employee records for common mistakes.")
    ap.add_argument("file", nargs="?")
    ap.add_argument("--date", type=dt.date.fromisoformat, default=dt.date.today(), help="check as of this date, YYYY-MM-DD")
    ap.add_argument("--out", help="also save the problems to this CSV")
    ap.add_argument("--mcp", action="store_true", help="run as a tool for an AI agent")
    args = ap.parse_args()

    if args.mcp:
        serve()
        sys.exit()
    if not args.file:
        ap.error("name the CSV file to check")
    try:
        records = read(args.file)
    except (OSError, ValueError) as err:
        sys.exit(f"Couldn't check that file. {err}")
    problems = check(records, args.date)
    for who, name, rule, detail, when in problems:
        print(f"{when:<14} {who:<7} {name:<20} {rule:<22} {detail}")
    print(f"\n{len(records)} records checked, {len(problems)} problems found.")

    if args.out:
        # A cell starting = + - @ would run as a formula in Excel.
        safe = lambda v: "'" + v if v.startswith(("=", "+", "-", "@")) else v
        with open(args.out, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.writer(f)
            w.writerow(["Employee ID", "Name", "Problem", "Detail", "When"])
            w.writerows([safe(v) for v in p] for p in problems)
