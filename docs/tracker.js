const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString("en-GB");
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

fetch("data/sponsors.json")
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(start)
  .catch(() => { $("count").textContent = "The list didn't load. Refresh the page, or download the CSV above."; });

function start({ total, byTown, rows }) {
  let shown = 50;
  $("total").textContent = fmt(total);

  for (const [town] of [...byTown].sort((a, b) => a[0].localeCompare(b[0]))) {
    $("town").append(new Option(town, town));
  }

  const top = byTown.filter(([t]) => t !== "Not stated").slice(0, 15);
  for (const [town, n] of top) {
    const button = el("button");
    button.type = "button";
    button.dataset.town = town;
    const bar = el("span", undefined, "bar");
    bar.style.setProperty("--v", n / top[0][1]);
    const track = el("span", undefined, "track");
    track.append(bar, el("span", fmt(n)));
    button.append(el("span", town), track);
    button.onclick = () => {
      $("town").value = $("town").value === town ? "" : town;
      reset();
    };
    const li = el("li");
    li.append(button);
    $("bars").append(li);
  }

  function draw() {
    const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean);
    const town = $("town").value;
    const hits = rows.filter(r =>
      (!town || r[1] === town) &&
      words.every(w => `${r[0]} ${r[1]} ${r[2]}`.toLowerCase().includes(w)));

    $("rows").replaceChildren(...hits.slice(0, shown).map(r => {
      const tr = el("tr");
      tr.append(...r.map(v => el("td", v)));
      return tr;
    }));
    $("count").textContent = hits.length
      ? `${fmt(hits.length)} ${hits.length === 1 ? "match" : "matches"}, showing ${fmt(Math.min(shown, hits.length))}.`
      : "No matches. Try a shorter name or choose All towns.";
    $("more").hidden = hits.length <= shown;
    for (const b of $("bars").querySelectorAll("button")) {
      b.setAttribute("aria-pressed", b.dataset.town === town);
    }
  }
  const reset = () => { shown = 50; draw(); };
  $("q").oninput = reset;
  $("town").onchange = reset;
  $("more").onclick = () => { shown += 50; draw(); };
  draw();
}
