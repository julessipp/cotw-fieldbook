// Great Ones: which species have been done, which of their furs, and how long the current hunt has been going on.
function greatOnes() {
  const kills = counted().filter(killSpecies), all = kills.filter(k => k.tier === "greatone"), { got } = progress("all");
  const list = Object.keys(SPECIES).filter(k => SPECIES[k].greatOne).sort((a, b) => inOwned(b) - inOwned(a) || byName(a, b));
  const tile = (name, value, text) => `<div class="tile"><h3>${name}</h3><strong>${value}</strong><p>${text}</p></div>`;
  let furs = 0, fursAll = 0, cups = 0, cupFurs = 0; for (const k of list) { const [a, b] = greatCount(k, got.get(k)); furs += a; fursAll += b; }
  const cards = list.map(k => {
    const up = trophiesOf(k).filter(t => t.tier === "greatone" || furOf({ ...t, sp: k })?.[4]), upFurs = new Set(up.map(t => furOf({ ...t, sp: k })?.[0]));
    const mine = kills.filter(x => killSpecies(x) === k).sort((a, b) => a.time - b.time), won = mine.filter(x => x.tier === "greatone"), last = won.at(-1);
    const since = last ? mine.filter(x => x.time > last.time) : mine, diamonds = since.filter(x => x.tier === "diamond").length, found = got.get(k)?.furs, own = mapsWith(k).filter(m => db.owned.includes(m));
    if (won.length && up.length) cups++; cupFurs += [...greatFurs(k)].filter(n => found?.has(n) && upFurs.has(n)).length;
    return `<div class="hunt${won.length ? " won" : ""}">${pic(k) ? `<img src="${pic(k)}" alt="">` : ""}<div><h3><button class="link" data-animal="${k}">${esc(spName(k))}</button>${won.length ? `<span class="chip r4">${icon("greatone")} ${won.length}</span>` : ""}${wikiLink(k, spName(k))}</h3>
      ${won.length ? `<ul>${[...won].reverse().map(x => { const f = furOf(x), t = up.find(t => t.id === x.id || t.id === x.twin), spot = t && "Trophy: " + trophySpot(t).replace(/<[^>]*>/g, ""); return `<li>${when(x.time)}${x.score ? ", " + x.score.toFixed(1) : ""}${f ? ", " + esc(FUR_NAMES[f[0]]) : ""}${t ? ` <button class="link tro" data-hview="trophies" data-leave="1" data-cup="${trophyKey(t)}" title="${spot}" aria-label="${spot}">${icon("cup")}</button>` : ""}</li>`; }).join("")}</ul>` : ""}
      <p><b>${since.length}</b> harvested ${last ? "since the last one" : "so far, no Great One yet"}${diamonds ? `, ${count(diamonds, "diamond")} among them` : ""}</p>
      <p class="soft">${own.length ? "On your maps: " + own.map(m => esc(MAPS[m].name)).join(", ") : "Not on any map you own"}</p>
      <div class="chips">${[...greatFurs(k)].map(n => found?.has(n) ? `<span class="chip r4">${furTones(FUR_NAMES[n]).length ? furDot(FUR_NAMES[n]) : ""}${esc(FUR_NAMES[n])} ✓${found.get(n) > 1 ? " " + found.get(n) : ""}${upFurs.has(n) ? ` <span class="tro" title="You have a trophy with this fur">${icon("cup")}</span>` : ""}</span>` : `<span class="chip off">${esc(FUR_NAMES[n])}</span>`).join("")}</div></div></div>`;
  }).join("");
  const done = list.filter(k => got.get(k)?.medals.greatone).length, run = db.runs.find(r => r.id === db.run);
  return backupNote() + `<div class="top"><h2>Great Ones</h2><p>${run ? esc(run.name) + ". " : ""}Every species that can have one. The counts only include harvests this page knows about.</p></div>
  <div class="tiles">${tile("Great Ones", all.length, all.length ? "Last one: " + esc(spName(killSpecies(all.reduce((a, b) => b.time > a.time ? b : a)))) : "The first is still out there")}${tile("Species", `${done}/${list.length}${cupCount(cups, list.length, "species")}`, "with at least one Great One")}${tile("Great One furs", `${furs}/${fursAll}${cupCount(cupFurs, fursAll, "Great One furs")}`, "found")}</div><div class="hunts">${cards}</div>`;
}
