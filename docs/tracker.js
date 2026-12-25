const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en-GB");

// The full list is already in the page. This script only filters it.
const rows = [...$("rows").rows].map(tr => {
  const [name, town, county] = [...tr.cells].map(td => td.textContent);
  return { tr, town, text: `${name} ${town} ${county}`.toLowerCase() };
});
const bars = [...$("bars").querySelectorAll("button")];
let shown = 50;

for (const town of [...new Set(rows.map(r => r.town))].sort((a, b) => a.localeCompare(b))) {
  $("town").append(new Option(town, town));
}

function draw() {
  const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean);
  const town = $("town").value;
  const hits = rows.filter(r => (!town || r.town === town) && words.every(w => r.text.includes(w)));

  $("rows").replaceChildren(...hits.slice(0, shown).map(r => r.tr));
  $("count").textContent = hits.length
    ? `${fmt(hits.length)} ${hits.length === 1 ? "match" : "matches"}, showing ${fmt(Math.min(shown, hits.length))}.`
    : "No matches. Try a shorter name or choose All towns.";
  $("more").hidden = hits.length <= shown;
  for (const b of bars) b.setAttribute("aria-pressed", b.dataset.town === town);
}

const reset = () => { shown = 50; draw(); };
for (const b of bars) b.onclick = () => {
  $("town").value = $("town").value === b.dataset.town ? "" : b.dataset.town;
  reset();
};
$("q").oninput = reset;
$("town").onchange = reset;
$("more").onclick = () => { shown += 50; draw(); };
draw();
