// Go-live check. Works out the plan again every time something changes. Nothing is saved or sent.
const $ = id => document.getElementById(id);
const PASS = 75, DAY = 864e5;

// [id, name, weeks it takes, what has to finish first]
const STEPS = [
  ["design", "Agree the design", 3, []],
  ["org", "Agree teams and jobs", 2, ["design"]],
  ["build", "Set up the new system", 5, ["design"]],
  ["clean", "Clean the old records", 4, ["org"]],
  ["reports", "Build the reports", 4, ["build"]],
  ["load", "Practice data load", 2, ["build", "clean"]],
  ["test", "Staff test the system", 3, ["load"]],
  ["pay1", "Practice payroll run 1", 4, ["load"]],
  ["train", "Train the managers", 2, ["test"]],
  ["pay2", "Practice payroll run 2", 4, ["pay1"]],
  ["decide", "Go-live decision", 1, ["reports", "train", "pay2"]],
  ["live", "Go live", 1, ["decide"]],
];
const SCORES = [["s-build", 20], ["s-data", 25], ["s-test", 20], ["s-risk", 15]];
const STOPS = [
  ["x-pay", "the second practice payroll run hasn't been signed off"],
  ["x-fault", "there's a serious fault still open from testing"],
  ["x-legal", "the legal payroll reports haven't been checked"],
  ["x-back", "there's no tested way back to the old system"],
];
const fresh = () => Object.fromEntries(STEPS.map(s => [s[0], s[2]]));
let now = fresh(), planned = fresh();

// Critical path: forwards for the earliest finish, then backwards for the latest.
function schedule(weeks) {
  const at = {};
  for (const [id, , , needs] of STEPS) {
    const start = Math.max(0, ...needs.map(n => at[n].end));
    at[id] = { start, end: start + weeks[id] };
  }
  const total = Math.max(...Object.values(at).map(s => s.end));
  for (const [id] of [...STEPS].reverse()) {
    const next = STEPS.filter(s => s[3].includes(id)).map(s => at[s[0]].latest - weeks[s[0]]);
    at[id].latest = next.length ? Math.min(...next) : total;
    at[id].spare = at[id].latest - at[id].end;
  }
  return { at, total };
}

const wks = n => `${n} ${n === 1 ? "week" : "weeks"}`;
const list = a => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;
// Weeks run Monday to Friday, so any start date counts from that week's Monday.
const begin = () => { const d = new Date($("begin").value + "T00:00:00Z"); return new Date(+d - ((d.getUTCDay() + 6) % 7) * DAY); };
const after = (n, days = 0) => new Date(+begin() + (n * 7 + days) * DAY);
const say = d => isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const make = (tag, cls, text = "") => { const x = document.createElement(tag); x.className = cls; x.textContent = text; return x; };

for (const [id, name] of STEPS) {
  const li = make("li", ""), what = make("div", "what"), title = make("input", "title"), info = make("small", "");
  const lane = make("div", "lane"), step = make("div", "step");
  const less = make("button", "", "−"), n = make("span", ""), more = make("button", "", "+");
  li.id = `row-${id}`;
  title.value = name;
  title.setAttribute("aria-label", "Step name");
  lane.append(make("i", ""), make("i", "late"));
  less.type = more.type = "button";
  less.setAttribute("aria-label", `${name}: one week less`);
  more.setAttribute("aria-label", `${name}: one week more`);
  less.onclick = () => { now[id]--; draw(); };
  more.onclick = () => { now[id]++; draw(); };
  step.append(less, n, more);
  what.append(title, info);
  li.append(what, lane, step);
  $("plan").append(li);
}

let note = "";
function draw() {
  const { at, total } = schedule(now), plan = schedule(planned).total;
  const slip = total - plan, span = Math.max(total, plan);
  for (const [id] of STEPS) {
    const li = $(`row-${id}`), s = at[id], over = Math.max(0, now[id] - planned[id]);
    const [bar, extra] = li.querySelectorAll("i"), [less, more] = li.querySelectorAll("button");
    li.querySelector(".lane").style.setProperty("--weeks", span);
    bar.style.left = `${s.start / span * 100}%`;
    bar.style.width = `${(now[id] - over) / span * 100}%`;
    bar.className = s.spare === 0 ? "path" : "";
    extra.hidden = !over;
    extra.style.left = `${(s.end - over) / span * 100}%`;
    extra.style.width = `${over / span * 100}%`;
    li.querySelector("small").textContent = `Done by ${say(after(s.end, -3))}. ${s.spare ? `${wks(s.spare)} spare` : "No spare time"}.`;
    li.querySelector(".step span").textContent = wks(now[id]);
    less.disabled = now[id] === 1;
    more.disabled = now[id] === 26;
  }
  const changed = STEPS.some(([id]) => now[id] !== planned[id]);
  const live = say(after(at.live.start));
  $("effect").textContent = !changed ? `Go-live is ${live}, in week ${at.live.start + 1}.`
    : slip > 0 ? `Go-live moves to ${live}, ${wks(slip)} later than planned.`
    : slip < 0 ? `Go-live moves up to ${live}, ${wks(-slip)} early.`
    : `Go-live stays at ${live}. The change fits in the spare time.`;

  // The score: four sliders plus how late the plan is.
  const onTime = Math.max(0, 100 - Math.max(0, slip) * 15);
  $("time").value = onTime;
  $("o-time").textContent = `${onTime}%`;
  let score = onTime * 0.2;
  for (const [id, weight] of SCORES) {
    const v = Number($(id).value);
    $(`o${id.slice(1)}`).textContent = `${v}%`;
    score += v * weight / 100;
  }
  score = Math.round(score);

  const open = STOPS.filter(([id]) => !$(id).checked).map(s => s[1]);
  const go = !open.length && score >= PASS;
  $("verdict").textContent = go ? "Go live" : "Wait";
  $("verdict").className = `verdict${go ? " go" : ""}`;
  $("score").textContent = `Score: ${score} out of 100. The pass mark is ${PASS}.`;
  const why = go
    ? `The score is above the pass mark and nothing on the must-have list is open. Go live on ${live}${slip > 0 ? `, ${wks(slip)} later than planned` : ""}.`
    : open.length && score >= PASS
      ? `The score is good enough, but ${list(open)}. A good score can't make up for that. Fix it, then decide again.`
      : open.length
        ? `The score is below the pass mark, and ${list(open)}. Fix those before anyone talks about dates.`
        : "Nothing on the must-have list is open, but the score is below the pass mark. Raise the weakest scores first.";
  $("why").textContent = why;
  note = `Go-live decision: ${go ? "GO" : "WAIT"}\nScore ${score} out of 100 (pass mark ${PASS}).\n${why}\nGo-live date on the current plan: ${live}.`;
}

$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(note); $("copy").textContent = "Copied"; }
  catch { $("copy").textContent = "Your browser blocked copying"; }
  setTimeout(() => { $("copy").textContent = "Copy this decision"; }, 2000);
};
$("keep").onclick = () => { planned = { ...now }; draw(); };
$("undo").onclick = () => {
  now = fresh(); planned = fresh();
  for (const [id, name] of STEPS) $(`row-${id}`).querySelector(".title").value = name;
  draw();
};
$("save").onclick = () => {
  const { at } = schedule(now), title = id => $(`row-${id}`).querySelector(".title").value;
  // A cell starting = + - @ would run as a formula in Excel.
  const safe = v => `"${String(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const rows = [["Step", "Starts", "Ends", "Weeks", "Spare weeks", "Has to wait for"],
    ...STEPS.map(([id, , , needs]) => [title(id), say(after(at[id].start)), say(after(at[id].end, -3)), now[id], at[id].spare, needs.map(title).join("; ")])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(r => r.map(safe).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "go-live-plan.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// Start on the first Monday that's at least four weeks away, so the dates never go stale.
let monday = new Date(Math.floor(Date.now() / DAY) * DAY + 28 * DAY);
while (monday.getUTCDay() !== 1) monday = new Date(+monday + DAY);
$("begin").value = monday.toISOString().slice(0, 10);
document.querySelector("main").addEventListener("input", e => { if (e.target.className !== "title") draw(); });
draw();
