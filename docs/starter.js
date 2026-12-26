// New starter form. Everything happens in this page: nothing is saved or sent.
const $ = id => document.getElementById(id);
const DAY = 864e5;
const day = s => s ? new Date(s + "T00:00:00Z") : null;
const iso = d => d.toISOString().slice(0, 10);
const plus = (d, n) => new Date(+d + n * DAY);
const isWeekend = d => d.getUTCDay() % 6 === 0;
const show = d => d ? d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(",", "") : "";
const money = n => "£" + n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = day(iso(new Date()));

function workingDaysBefore(d, n) {
  while (n > 0) { d = plus(d, -1); if (!isWeekend(d)) n--; }
  return d;
}
const workingDay = d => isWeekend(d) ? workingDaysBefore(d, 1) : d;
function monthsAfter(d, n) {
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), last)));
}

// National Living Wage, age 21 and over. Source: GOV.UK.
const WAGE = [["2026-04-01", "2027-03-31", 12.71], ["2027-04-01", "2028-03-31", 13.21]];

const TEAMS = {
  Finance: "Finance shared drive, expenses system",
  "People team": "HR system, HR shared drive",
  Operations: "Rota system, operations shared drive",
  Sales: "Customer database, sales shared drive",
};

function read() {
  const v = id => $(id).value.trim();
  return {
    first: v("first"), last: v("last"), job: v("job"), team: v("team"), manager: v("manager"), base: v("base"),
    start: day(v("start")), contract: v("contract"), end: v("contract") === "Fixed term" ? day(v("end")) : null,
    hours: Number(v("hours")), salary: Number(v("salary")),
    mail: v("mail").replace(/^@/, "") || "example.com",
    rtw: v("rtw"), rtwEnd: v("rtw") === "Time-limited" ? day(v("rtwEnd")) : null,
  };
}

function check(p) {
  const bad = [];
  for (const [key, label] of [["first", "first name"], ["last", "last name"], ["job", "job title"], ["manager", "manager"]])
    if (!p[key]) bad.push(`The ${label} is missing.`);
  if (!p.start) bad.push("The start date is missing.");
  else {
    if (p.start < today) bad.push("The start date has already passed.");
    if (isWeekend(p.start)) bad.push(`${show(p.start)} is a weekend. Is anyone in to meet them?`);
  }
  if (p.contract === "Fixed term") {
    if (!p.end) bad.push("It's a fixed term contract with no end date.");
    else if (p.start && p.end <= p.start) bad.push("The contract ends before it starts.");
  }
  if (p.rtw === "Time-limited") {
    if (!p.rtwEnd) bad.push("Their right to work is time-limited, so add the date it runs out.");
    else if (p.start && p.rtwEnd <= p.start) bad.push("Their right to work runs out before they start.");
  }
  if (!(p.hours > 0)) bad.push("The weekly hours are missing.");
  else if (p.hours > 48) bad.push("That's over 48 hours a week. They'd have to agree in writing to opt out of the limit.");
  if (!(p.salary > 0)) bad.push("The salary is missing.");
  else if (p.hours > 0 && p.start) {
    const rate = WAGE.find(([from, to]) => p.start >= day(from) && p.start <= day(to));
    const hourly = p.salary / 52 / p.hours;
    if (rate && hourly < rate[2]) bad.push(`That works out at ${money(hourly)} an hour. The National Living Wage on their start date is ${money(rate[2])} for anyone 21 or over.`);
  }
  if (p.manager && p.manager.toLowerCase() === `${p.first} ${p.last}`.toLowerCase()) bad.push("They can't be their own manager.");
  return bad;
}

function fill(p) {
  const name = [p.first, p.last].filter(Boolean).join(" ");
  const slug = s => s.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();
  const email = p.first && p.last ? `${slug(p.first)}.${slug(p.last)}@${p.mail}` : "";
  const monthly = p.salary > 0 ? p.salary / 12 : 0;
  let part = "";
  if (monthly && p.start) {
    const days = new Date(Date.UTC(p.start.getUTCFullYear(), p.start.getUTCMonth() + 1, 0)).getUTCDate();
    part = money(monthly * (days - p.start.getUTCDate() + 1) / days);
  }
  const s = p.start;
  return {
    hr: [["Name", name], ["Job title", p.job], ["Team", p.team], ["Manager", p.manager], ["Based", p.base],
      ["Start date", show(s)], ["Contract", p.contract],
      ...(p.contract === "Fixed term" ? [["Ends", show(p.end)]] : []),
      ["Hours a week", p.hours > 0 ? String(p.hours) : ""],
      ["Right to work", p.rtw],
      ...(p.rtw === "Time-limited" ? [["Check again by", show(p.rtwEnd)]] : [])],
    pay: [["Name", name], ["Start date", show(s)], ["Yearly salary", p.salary > 0 ? money(p.salary) : ""],
      ["Monthly pay", monthly ? money(monthly) : ""], ["First month", part],
      ...(p.contract === "Fixed term" ? [["Stop pay after", show(p.end)]] : []),
      ["Still needed", "Bank details, P45"]],
    it: [["Name", name], ["Email", email], ["Team", p.team], ["Access", TEAMS[p.team]],
      ["Kit", p.base === "Home" ? "Laptop, screen and headset, sent home" : "Laptop and a door pass"],
      ["Order by", s ? show(workingDaysBefore(s, 10)) : ""], ["Ready by", s ? show(workingDaysBefore(s, 1)) : ""],
      ...(p.contract === "Fixed term" ? [["Close account", show(p.end)]] : [])],
    boss: [["New person", name && p.job ? `${name}, ${p.job}` : ""],
      ["Right to work", s ? `Checked by ${show(workingDaysBefore(s, 1))}` : ""],
      ["Written terms", s ? `Given by ${show(s)}` : ""],
      ["First catch-up", s ? show(plus(s, 7)) : ""],
      ["Pension letter", s ? `Sent by ${show(plus(s, 42))}` : ""],
      ["3-month review", s ? `Done by ${show(workingDay(monthsAfter(s, 3)))}` : ""]],
  };
}

let current = {};
for (const b of document.querySelectorAll("[data-copy]")) b.onclick = async () => {
  const id = b.dataset.copy;
  const text = [$(id).previousElementSibling.firstElementChild.textContent, ...current[id].map(([k, v]) => `${k}: ${v || "missing"}`)].join("\n");
  try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; }
  catch { b.textContent = "Copying is blocked"; }
  setTimeout(() => { b.textContent = "Copy"; }, 2000);
};

function draw() {
  $("endBox").hidden = $("contract").value !== "Fixed term";
  $("rtwBox").hidden = $("rtw").value !== "Time-limited";
  const p = read(), bad = check(p), forms = fill(p);
  let filled = 0;
  for (const [id, rows] of Object.entries(forms)) {
    $(id).replaceChildren(...rows.map(([k, v]) => {
      const box = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k;
      dd.textContent = v || "missing";
      dd.className = v ? "" : "gap";
      if (k === "Email" && v) dd.replaceChildren(v.split("@")[0], document.createElement("wbr"), "@" + v.split("@")[1]);
      if (v) filled++;
      box.append(dt, dd);
      return box;
    }));
  }
  current = forms;
  $("checks").replaceChildren(...bad.map(t => {
    const li = document.createElement("li");
    li.textContent = t;
    return li;
  }));
  $("state").textContent = bad.length
    ? `On hold: ${bad.length} ${bad.length === 1 ? "thing" : "things"} to fix. Nobody gets a form until ${bad.length === 1 ? "it's" : "they're"} sorted.`
    : "No problems found. All four forms can go.";
  const typed = [...document.querySelectorAll(".boxes label:not([hidden]) :is(input, select)")].filter(x => x.value).length;
  $("tally").textContent = `You filled in ${typed} boxes. It filled in ${filled}.`;
}

// Start with a Monday at least three weeks away, so the demo never goes out of date.
let monday = plus(today, 21);
while (monday.getUTCDay() !== 1) monday = plus(monday, 1);
$("start").value = iso(monday);
$("form").addEventListener("input", draw);
$("form").addEventListener("submit", e => e.preventDefault());
$("break").onclick = () => {
  let sunday = monday;
  while (sunday.getUTCDay() !== 0) sunday = plus(sunday, -1);
  $("start").value = iso(sunday);
  $("contract").value = "Fixed term";
  $("end").value = "";
  $("salary").value = 21000;
  draw();
};
$("reset").onclick = () => { $("form").reset(); $("start").value = iso(monday); draw(); };
draw();
