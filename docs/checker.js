// HR record check. The file you choose is read in this page and never sent anywhere.
// files/hr_check.py runs the same thirteen checks.
const $ = id => document.getElementById(id);
const COLUMNS = ["employee_id", "first_name", "last_name", "date_of_birth", "job_title", "manager_id", "start_date",
  "contract", "contract_end", "leaving_date", "on_payroll", "right_to_work_expires"];
const HEADINGS = ["ID", "First name", "Last name", "Born", "Job title", "Manager", "Started",
  "Contract", "Contract ends", "Left", "On payroll", "Right to work ends"];
const NEEDED = ["first_name", "last_name", "date_of_birth", "job_title", "start_date", "contract"];
const DATES = ["date_of_birth", "start_date", "contract_end", "leaving_date", "right_to_work_expires"];
const label = c => HEADINGS[COLUMNS.indexOf(c)].toLowerCase();

let rows = [], found = [], only = "", sample = true;

function parseCSV(text) {
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const out = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { out.at(-1).push(cell); cell = ""; }
    else if (c === "\n") { out.at(-1).push(cell); out.push([]); cell = ""; }
    else if (c !== "\r") cell += c;
  }
  out.at(-1).push(cell);
  const [head, ...body] = out.filter(r => r.some(x => x.trim()));
  const names = (head || []).map(h => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = COLUMNS.filter(c => !names.includes(c));
  if (missing.length) throw new Error(`Your file needs these columns too: ${missing.join(", ")}. Download the sample to see the layout.`);
  return body.map(r => Object.fromEntries(COLUMNS.map(c => [c, (r[names.indexOf(c)] || "").trim()])));
}

// Accepts 2026-12-31 or 31/12/2026. Returns null for blank and NaN for a date that doesn't exist.
function toDate(s) {
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) m = [0, m[1], m[2], m[3]];
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) m = [0, m[3], m[2], m[1]];
  else return NaN;
  const [, y, mo, d] = m.map(Number), t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? +t : NaN;
}
const say = t => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function runChecks(rows, now) {
  const out = [];
  const byId = Map.groupBy ? Map.groupBy(rows, r => r.employee_id) : rows.reduce((m, r) => m.set(r.employee_id, [...(m.get(r.employee_id) || []), r]), new Map());
  const byPerson = new Map();
  rows.forEach((r, i) => {
    const d = Object.fromEntries(DATES.map(c => [c, toDate(r[c])]));
    const add = (rule, text, urgent = false) => out.push({ i, id: r.employee_id || "(no ID)", name: `${r.first_name} ${r.last_name}`.trim(), rule, text, urgent });
    const left = d.leaving_date && d.leaving_date <= now;

    if (!r.employee_id) add("Missing details", "No employee ID.");
    else if (byId.get(r.employee_id)[0] !== r) add("ID used twice", `Shares an ID with ${byId.get(r.employee_id)[0].first_name} ${byId.get(r.employee_id)[0].last_name}.`);

    const person = `${r.first_name}|${r.last_name}|${d.date_of_birth || r.date_of_birth}`.toLowerCase();
    if (r.first_name && r.last_name && r.date_of_birth) {
      if (byPerson.has(person)) add("Same person twice", `Same name and date of birth as ${byPerson.get(person)}.`);
      else byPerson.set(person, r.employee_id);
    }

    const gaps = NEEDED.filter(c => !r[c]);
    if (gaps.length) add("Missing details", `No ${gaps.map(label).map(x => x === "born" ? "date of birth" : x === "started" ? "start date" : x).join(", ")}.`);
    for (const c of DATES) if (Number.isNaN(d[c])) add("Impossible date", `"${r[c]}" isn't a real date.`);

    if (left && /^y/i.test(r.on_payroll)) add("Leaver still paid", `Left on ${say(d.leaving_date)} and is still on the payroll.`, true);
    if (d.leaving_date && d.start_date && d.leaving_date < d.start_date) add("Left before starting", `Started ${say(d.start_date)} but left ${say(d.leaving_date)}.`);
    if (/^fixed/i.test(r.contract)) {
      if (!r.contract_end) add("No contract end", "Fixed term contract with no end date.");
      else if (d.contract_end < now && !left) add("Contract run out", `Fixed term ended ${say(d.contract_end)}. Extend it or end it.`, true);
    }
    if (d.right_to_work_expires && d.right_to_work_expires < now && !left) add("Right to work expired", `Ran out on ${say(d.right_to_work_expires)}. Do a new check.`, true);
    if (d.date_of_birth && d.start_date && (d.start_date - d.date_of_birth) / 31557600000 < 16) add("Too young", "Would have been under 16 on their first day. Check the date of birth.");

    if (r.manager_id && !left) {
      const boss = (byId.get(r.manager_id) || [])[0];
      const bossLeft = boss && toDate(boss.leaving_date) && toDate(boss.leaving_date) <= now;
      if (!boss) add("Manager not found", `Reports to ${r.manager_id}, who isn't in the file.`);
      else if (bossLeft) add("Manager has left", `Reports to ${boss.first_name} ${boss.last_name}, who left on ${say(toDate(boss.leaving_date))}.`);
      else {
        const seen = new Set();
        let at = r;
        while (at && at.manager_id && !seen.has(at.employee_id)) { seen.add(at.employee_id); at = (byId.get(at.manager_id) || [])[0]; }
        if (at && at.manager_id && at.employee_id === r.employee_id) add("Managers in a loop", "Follow the managers up from here and you end up back at this person.");
      }
    }
  });
  return out.sort((a, b) => b.urgent - a.urgent || a.i - b.i);
}

const cell = (tag, text, cls) => { const x = document.createElement(tag); x.textContent = text; if (cls) x.className = cls; return x; };

function drawTable() {
  const hit = new Set(found.map(f => f.i));
  $("rows").replaceChildren(...rows.slice(0, 500).map((r, i) => {
    const tr = document.createElement("tr");
    if (hit.has(i)) tr.className = "hit";
    tr.append(...COLUMNS.map(c => cell("td", r[c])));
    return tr;
  }));
  $("size").textContent = `${rows.length.toLocaleString("en-GB")} ${sample ? "made-up employees" : "records from your file"}${rows.length > 500 ? ", showing the first 500" : ""}.`;
}

function drawFound() {
  $("found").replaceChildren(...found.filter(f => !only || f.rule === only).slice(0, 500).map(f => {
    const tr = document.createElement("tr"), when = cell("td", f.urgent ? "Fix today" : "Fix this week", f.urgent ? "urgent" : "");
    tr.append(cell("td", `${f.id} ${f.name}`), cell("td", f.text), when);
    return tr;
  }));
}

function drawFilter() {
  const counts = new Map();
  for (const f of found) counts.set(f.rule, (counts.get(f.rule) || 0) + 1);
  $("only").replaceChildren(new Option(`All problems (${found.length})`, ""),
    ...[...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([rule, n]) => new Option(`${rule} (${n})`, rule)));
}

function check() {
  const now = +new Date($("asof").value + "T00:00:00Z");
  if (!now) { $("result").textContent = "Pick a date to check against."; return; }
  found = runChecks(rows, now);
  only = "";
  const hit = new Set(found.map(f => f.i)).size, urgent = found.filter(f => f.urgent).length;
  $("result").textContent = hit
    ? `${rows.length - hit} of ${rows.length} records are clean. ${hit} ${hit === 1 ? "needs" : "need"} a look${urgent ? `, and ${urgent} of the problems can't wait` : ""}.`
    : `All ${rows.length} records passed every check.`;
  $("after").hidden = !hit;
  drawTable();
  drawFilter();
  drawFound();
}

function load(text, isSample) {
  rows = parseCSV(text);
  sample = isSample;
  found = [];
  $("after").hidden = true;
  $("result").textContent = "Not checked yet.";
  $("asof").value = isSample ? "2026-12-24" : new Date().toISOString().slice(0, 10);
  drawTable();
}

$("go").onclick = check;
$("only").onchange = e => { only = e.target.value; drawFound(); };
$("file").onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try { load(await f.text(), false); check(); }
  catch (err) { $("result").textContent = err.message; $("after").hidden = true; }
  e.target.value = "";
};
$("save").onclick = () => {
  // A cell starting = + - @ would run as a formula in Excel.
  const safe = v => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const csv = [["Employee ID", "Name", "Problem", "Detail", "When"], ...found.map(f => [f.id, f.name, f.rule, f.text, f.urgent ? "Fix today" : "Fix this week"])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv.map(r => r.map(safe).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "problems-found.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

fetch("data/sample-hr-records.csv").then(r => r.text()).then(t => load(t, true))
  .catch(() => { $("result").textContent = "The sample didn't load. Refresh the page, or choose your own file."; });
