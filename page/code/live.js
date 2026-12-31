// The spoiler tab gives away as little as possible at a time: first only counts, then a list, then the way to one animal.
const NO_FILTERS = { sp: "", sex: "", medal: "", fur: "", mine: "", reach: "", has: "all", spot: null, when: "now" };
const NO_SPOT = { spot: null, here: null, view: null, reach: "", when: "now" };
let spoil = { sel: null, herd: null, here: null, view: null, ...NO_FILTERS };
// The live animals screen has two lists, animals and groups (db.live). Everything else is a filter.
const liveGroups = () => db.live === "groups";
const groupNow = (g, h = clock) => { const p = placesOf(g, zoneMap()); return h == null ? p[0] : p.find(z => activeAt(z, h)) || p[0]; }; // where a group is at an hour, now unless given
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const sideOf = (from, z) => ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"][(Math.round(Math.atan2(z.z - from.z, z.x - from.x) / (Math.PI / 4)) + 8) % 8];
function wayTo(z) { // from where the player was at the last save
  const from = me[zoneMap()]; if (!from) return "";
  const d = away(from, z), side = sideOf(from, z);
  return d < 60 ? "right where you were" : `${d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1) + " km"} ${side} of you`;
}
// What makes a group worth the walk. The points only decide the order in the list.
const HAS = { all: ["Every group", () => true], worth: ["Worth a visit", g => g.great || g.diamond || g.rare || g.gold > 2], great: ["With a Great One", g => g.great], diamond: ["With a diamond", g => g.diamond], rare: ["With a rare fur", g => g.rare], gold: ["With a gold", g => g.gold] };
const groupSexes = g => { const m = groupStats(g).male; return sexes({ m, f: g.size - m }); };
const groupSize = g => g.size > 1 ? `group of ${g.size}` : "alone";
function groupStats(g) {
  if (g.stats) return g.stats; const n = f => g.animals.filter(f).length;
  const x = { great: n(a => a.great), diamond: n(a => a.tier === "diamond"), gold: n(a => a.tier === "gold"), veryrare: n(a => a.fur?.[3] === 3 && !a.great), rare: n(a => a.fur?.[3] >= 2 && !a.great), male: n(a => a.male) };
  x.worth = 100 * x.great + 12 * x.diamond + 8 * x.rare + 6 * x.veryrare + 2 * x.gold + g.size / 100; return g.stats = x;
}
function groupNotes(g) {
  const x = groupStats(g), rare = g.animals.filter(a => a.fur?.[3] >= 2 && !a.great), many = (n, word) => n > 1 ? `${n} ${word}s` : word;
  return [x.great && `<span class="medal m-greatone">${icon("greatone")} ${many(x.great, "Great One")}</span>`, x.diamond && `<span class="medal m-diamond">${icon("diamond")} ${many(x.diamond, "diamond")}</span>`,
    ...rare.map(a => `<span class="chip r${a.fur[3]}">${furDot(FUR_NAMES[a.fur[0]])}${esc(FUR_NAMES[a.fur[0]].toLowerCase())}</span>`), x.gold && `<span class="medal m-gold">${icon("medal")} ${many(x.gold, "gold")}</span>`].filter(Boolean).join(" ");
}
const km = d => d == null ? "" : d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1) + " km";
const pick = (id, label, list) => `<select data-spoil="${id}" id="s${id}"${id === "sp" ? ' data-find="animal"' : ""}${spoil[id] === NO_FILTERS[id] ? "" : ' class="on"'} aria-label="${label}">${options(list, spoil[id])}</select>`;
// Distances count from a spot the player clicked on the map, or else from where the player was at the last save.
const origin = m => spoil.spot || me[m];
function reachOf(g, m) {
  const o = origin(m); if (!o) return null; if (spoil.spot && spoil.when === "any") { const all = placesOf(g, m).map(p => away(o, p)); return all.length ? Math.min(...all) : null; }
  const p = groupNow(g); return p ? away(o, p) : null;
}
const spotFilters = m => spoil.spot ? `${pick("reach", "Distance from the spot", REACH.map(([v, name]) => [v, v ? name + " of the spot" : "Any distance from the spot"]))}${pick("when", "When", [["now", "There now"], ["any", "There at any hour"]])}<button data-act="unspot">Forget the spot</button>` : me[m] ? pick("reach", "Distance", REACH) : "";
// The whole map with a dot for every group in the list. A click picks a spot.
function spotMap(list, m) {
  const p = MAP_PICTURES[m], o = spoil.spot, seenAt = new Set(), dots = [];
  for (const x of list) { const g = x.group || x; if (seenAt.has(g)) continue; seenAt.add(g); const z = groupNow(g); if (z) dots.push([groupStats(g).worth, `<g class="mark pt ${dotKind(g)}" data-dot="${g.key}" data-x="${z.x}" data-z="${z.z}"><title>${esc(spName(g.sp))}, ${groupSize(g)}</title><circle class="hit" r="9"/><circle r="4"/></g>`]); }
  dots.sort((a, b) => a[0] - b[0]); // the best ones on top
  return `<p class="soft">${o ? "Click a dot to see that group, or another spot to move the circle." : "Click a dot to see that group, or anywhere else to see only what's around that spot."}</p>
  ${mapBox(m, `Map of ${esc(MAPS[m].name)}. Click to pick a spot.`, `${o && spoil.reach ? `<circle class="around" cx="${o.x}" cy="${o.z}" r="${spoil.reach}"/>` : ""}${dots.map(x => x[1]).join("")}${youMark(m)}${o ? `<g class="mark on spot" data-x="${o.x}" data-z="${o.z}"><title>The spot you picked</title><circle r="6"/></g>` : ""}`, { attrs: ' class="spotmap" data-pick="1"', zoom: me[m] ? NEAR_ME : "", pop: hereList(m) })}
  <p class="dotkey"><span class="pt">group</span><span class="pt gold">with a gold</span><span class="pt rare">rare fur</span><span class="pt dia">diamond</span><span class="pt great">Great One</span></p>`;
}
const dotKind = g => { const x = groupStats(g); return x.great ? "great" : x.diamond ? "dia" : x.rare ? "rare" : x.gold ? "gold" : ""; };
// Groups lying on top of each other: a click lists them all instead of guessing.
function hereList(m) {
  const all = (spoil.here || []).map(k => herds[m].groups.find(g => g.key === k)).filter(Boolean); if (!all.length) return "";
  return `<button class="x" data-act="unpop" aria-label="Close">✕</button><p class="soft">${all.length} groups right there</p><div class="in here">${all.map(g => `<button class="zone" data-herd="${g.key}"><span><b>${esc(spName(g.sp))}</b> ${groupSexes(g)} <span class="notes">${groupNotes(g)}</span></span><span class="soft">${km(reachOf(g, m))}</span></button>`).join("")}</div>`;
}
function pickDot(key, svg) {
  const at = svg.querySelector(`[data-dot="${key}"]`), near = 8 * zone.view.s / side(svg), x = +at.dataset.x, z = +at.dataset.z;
  const keys = [...svg.querySelectorAll("[data-dot]")].filter(d => Math.hypot(d.dataset.x - x, d.dataset.z - z) <= near).map(d => d.dataset.dot).reverse(); // best first
  if (keys.length > 1) { spoil.here = keys.slice(0, 30); popTop = 0; showPop(); return; } openHerd(key);
}
// A pick changes the marked row and the pane beside it, not the thousands of rows.
let rowsNow = []; // what the list shows, for the dots on the map
function guidePane(m) {
  const herd = herds[m], a = herd.animals.find(x => x.key === spoil.sel), g = herd.groups.find(x => x.size && x.key === spoil.herd); if (a) return guideTo(a, m); if (g) return guideToGroup(g, m);
  const lost = spoil.sel || spoil.herd; if (lost) { spoil.sel = spoil.herd = null; zone.view = spoil.view; } return (lost ? '<p class="warn">What you had open is gone since the last save.</p>' : "") + spotMap(rowsNow, m);
}
function showGuide(stay) {
  if (tab !== "spoilers" || !$("guide")) return render(); const was = focusKey(), g = $("guide");
  g.innerHTML = guidePane(zoneMap()); g.scrollTop = 0; drawZones(); markRow(); if (was && document.activeElement === document.body) document.querySelector(was)?.focus({ preventScroll: true });
  const top = g.getBoundingClientRect().top; if (!stay && (top < -100 || top > innerHeight - 200)) g.scrollIntoView();
}
function markRow() {
  const key = liveGroups() ? spoil.herd : spoil.sel; for (const b of document.querySelectorAll('#zlist [aria-pressed="true"]')) b.setAttribute("aria-pressed", false);
  if (key) document.querySelector(`#zlist [data-${liveGroups() ? "herd" : "track"}="${key}"]`)?.setAttribute("aria-pressed", true);
}
// The focused thing, or another one, as a selector to find it again after a redraw.
function focusKey(e = document.activeElement) {
  const box = e?.closest("[id]"); if (!box) return ""; if (e.id) return "#" + e.id;
  const d = [...e.attributes].filter(a => a.name.startsWith("data-")); return d.length ? `#${box.id} ` + d.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join("") : "";
}
function openHerd(key) {
  if ($("zmap")?.dataset.pick) spoil.view = zone.view; // to come back to the same part of the map
  spoil.herd = key; spoil.sel = null; zone.view = null; showGuide();
}
function pickSpot(e, svg) {
  spoil.here = null; const r = svg.getBoundingClientRect(), v = zone.view; spoil.spot = { x: Math.round(v.x + (e.clientX - r.left) / r.width * v.s), z: Math.round(v.y + (e.clientY - r.top) / r.height * v.s) }; if (!spoil.reach) spoil.reach = "1000";
  const s = 5 * spoil.reach; const from = shown; if (v.s > 1.5 * s) zone.view = { x: spoil.spot.x - s / 2, y: spoil.spot.z - s / 2, s }; // from the whole map, go closer
  render(); drawZones(from);
}
const REACH = [["", "Any distance"], ["500", "Within 500 m"], ["1000", "Within 1 km"], ["2000", "Within 2 km"], ["4000", "Within 4 km"]];
function groupsView(herd, m, top) {
  const from = origin(m), all = herd.groups.filter(g => g.size), kinds = [...new Set(all.map(g => g.sp))].sort(byName); if (!kinds.includes(spoil.sp)) spoil.sp = "";
  const dist = g => reachOf(g, m);
  const list = sorted(all.filter(g => HAS[spoil.has][1](groupStats(g), g) && (!spoil.mine || HAS[spoil.mine][1](null, g)) && (!spoil.sp || g.sp === spoil.sp) && (!from || !spoil.reach || (dist(g) ?? Infinity) <= +spoil.reach)), "herd", { animal: g => spName(g.sp), size: g => g.size, worth: g => groupStats(g).worth, dist });
  const filtered = spoil.sp || spoil.mine || spoil.has !== "all" || spoil.reach || spoil.spot; rowsNow = list;
  const rows = list.map(g => `<button class="zone spawn herds" data-herd="${g.key}" aria-pressed="${spoil.herd === g.key}"><span><b>${esc(spName(g.sp))}</b></span><span>${groupSexes(g)}</span><span class="notes">${groupNotes(g)}</span>${from ? `<span class="soft">${km(dist(g))}</span>` : ""}</button>`).join("");
  return `${top}<div class="row filters">${pick("has", "Which groups", plainHas())}${pick("sp", "Animal", [["", "Every animal"], ...kinds.map(k => [k, spName(k)])])}${spotFilters(m)}${pickMine()}${filtered ? '<button data-act="clearSpoil">Clear filters</button>' : ""}</div>
  <p class="soft">${count(list.length, "group")}${spoil.has === "worth" ? ": a diamond, a rare fur, a Great One or at least 3 golds" : ""}</p>
  <div class="zones long"><div id="zlist"><div class="spawn herds titles">${[["animal", "Group"], ["size", "Size"], ["worth", "Stands out for"], ...(from ? [["dist", "Distance"]] : [])].map(([k, n]) => `<span>${sortTitle("herd", k, n)}</span>`).join("")}</div>${rows || "<p>No group fits these filters.</p>"}</div><div id="guide">${guidePane(m)}</div></div>`;
}
// Everyone in a group, best first. The one being looked at is marked.
function members(g, sel) {
  return `<div class="members">${[...g.animals].sort((a, b) => b.great - a.great || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || (b.fur?.[3] || 0) - (a.fur?.[3] || 0) || b.score - a.score || b.weight - a.weight).map(a => `<button class="zone" data-track="${a.key}" aria-pressed="${a.key === sel}"><span>${sexIcon(a.male)}</span><span>${medalScore(a)}</span><span>${a.fur ? furName(a.fur[0]) + (a.great ? "" : rarityChip(a.fur)) : ""}</span><span class="soft">${a.weight.toFixed(1)} kg</span></button>`).join("")}</div>`;
}
function guideToGroup(g, m) {
  const x = groupStats(g), notes = groupNotes(g);
  return `<p><button data-act="overview">Back to the map</button></p><h3>${esc(spName(g.sp))}, ${groupSize(g)}</h3>${collBar(g.sp, g.animals, g.key)}${nowLine(g, m)}<p>${groupSexes(g)}${notes ? `<br><span class="notes">${notes}</span>` : ""}</p>${routeOf(g, m)}${members(g, null)}`;
}
function spoilersTab() {
  const m = zoneMap(), herd = herds[m], top = `<div class="top"><h2>${esc(MAPS[m].name)}</h2><p class="counts">${freshness()}</p></div>`;
  if (zone.on !== m) { zone.on = m; zone.view = null; }
  if (!herd) return top + `<p>${dir ? "Reading the animals on this map." : "Connect your saves first."}</p>`;
  if (!herd.animals.length) return top + "<p>The game hasn't filled this map with animals yet. That happens the first time you play it.</p>";
  const n = f => herd.animals.filter(f).length, groups = herd.groups.filter(g => g.size), num = (v, one, many = one + "s", cls = "") => `<span class="${v ? cls : ""}"><b>${v.toLocaleString()}</b> ${v === 1 ? one : many}</span>`;
  const head = `<div class="live"><div class="seg"><button data-live="animals" aria-pressed="${!liveGroups()}">Animals</button><button data-live="groups" aria-pressed="${liveGroups()}">Groups</button></div>
  <p class="counts">${[num(herd.animals.length, "animal"), num(groups.length, "group"), num(groups.filter(g => HAS.worth[1](groupStats(g))).length, "group worth a visit", "groups worth a visit"), num(n(a => a.great), "Great One", "Great Ones", "m-greatone"), num(n(a => a.tier === "diamond"), "diamond", "diamonds", "m-diamond"), num(n(a => a.fur?.[3] === 3 && !a.great), "very rare fur", "very rare furs", "f3"), num(n(a => a.fur?.[3] === 2 && !a.great), "rare fur", "rare furs", "f2")].join("")}</p></div>`;
  if (liveGroups()) return groupsView(herd, m, onlineNote() + top + head);
  const pool = herd.animals;
  const kinds = [...new Set(pool.map(a => a.sp))].sort(byName), from = origin(m), far = new Map(); if (!kinds.includes(spoil.sp)) spoil.sp = "";
  const dist = a => { if (!far.has(a.group)) far.set(a.group, reachOf(a.group, m)); return far.get(a.group); };
  const SPOIL = { animal: a => spName(a.sp), score: a => -1e3 * TIERS.indexOf(a.tier) + (a.score || 0) / (MEDALS[a.sp]?.[3] || 1), fur: a => a.fur ? 10 * (a.great ? 4 : a.fur[3]) - a.fur[2] / 1e5 : null, weight: a => a.weight, dist };
  const why = (a, bit) => spoil.mine && gains(a.sp, a) & NEW[spoil.mine][1] & bit ? ' class="adds"' : ""; // what's new about it gets a tint
  const enough = { great: 0, diamond: 1, gold: 2, silver: 3, bronze: 4 }[spoil.medal], list = sorted(pool.filter(a => (!spoil.sp || a.sp === spoil.sp) && (!spoil.sex || a.male === (spoil.sex === "m")) && (enough == null || TIERS.indexOf(a.tier) <= enough)
    && (!spoil.mine || gains(a.sp, a) & NEW[spoil.mine][1]) && (spoil.fur === "" || a.great || (a.fur?.[3] ?? 0) >= +spoil.fur) && (!from || !spoil.reach || (dist(a) ?? Infinity) <= +spoil.reach)), "spoil", SPOIL), filtered = Object.keys(NO_FILTERS).some(k => k !== "has" && spoil[k] !== NO_FILTERS[k]);
  const chip = a => a.fur ? `${furName(a.fur[0])}${rarityChip(a.fur, a.great)}` : "";
  const rows = list.map(a => `<button class="zone spawn" data-track="${a.key}" aria-pressed="${spoil.sel === a.key}"><span${why(a, 1)}><b>${esc(spName(a.sp))}</b> ${sexIcon(a.male)}</span><span${why(a, 2) || why(a, 8)}>${medalScore(a)}</span><span${why(a, 4)}>${chip(a)}</span><span class="soft">${a.weight.toFixed(1)} kg</span>${from ? `<span class="soft">${km(dist(a))}</span>` : ""}</button>`).join("");
  rowsNow = list;
  return onlineNote() + top + head + `<div class="row filters">${pick("sp", "Animal", [["", "Every animal"], ...kinds.map(k => [k, spName(k)])])}${pick("sex", "Sex", [["", "Any sex"], ["m", "Male"], ["f", "Female"]])}${pick("medal", "Medal", [["", "Any medal"], ["great", "Great One"], ["diamond", "Diamond or better"], ["gold", "Gold or better"], ["silver", "Silver or better"], ["bronze", "Any with a medal"]])}${pick("fur", "Fur", [["", "Any fur"], ["1", "Uncommon or rarer"], ["2", "Rare or rarer"], ["3", "Very rare"]])}${spotFilters(m)}${pickMine()}${filtered ? '<button data-act="clearSpoil">Clear filters</button>' : ""}</div>
  <p class="soft">${count(list.length, "animal")}</p>
  <div class="zones long"><div id="zlist"><div class="spawn titles${from ? "" : " near"}">${[["animal", "Animal"], ["score", "Medal"], ["fur", "Fur"], ["weight", "Weight"], ...(from ? [["dist", "Distance"]] : [])].map(([k, n]) => `<span>${sortTitle("spoil", k, n)}</span>`).join("")}</div>${rows || "<p>No animal fits these filters.</p>"}</div><div id="guide">${guidePane(m)}</div></div>`;
}
const inFacts = list => `<p class="facts">${list.filter(Boolean).map(f => `<span>${f}</span>`).join("")}</p>`;
function scoreFacts(a) {
  const t = MEDALS[a.sp]; if (a.great) return [`<b>${medal("greatone")}</b>`]; if (!t || !a.score) return ["No score, so no medal"];
  return [`<span title="If you pass the harvest check">${medal(a.tier)} <b>${a.score.toFixed(1)}</b></span>`, a.tier !== "diamond" && `Diamond from <b>${t[3].toFixed(1)}</b>`];
}
function nowLine(g, m) { const z = clock != null && groupNow(g); return z && z.type !== BURROW && !z.rough ? inFacts([`<b>Now ${needOf(z.type)[0].toLowerCase()}</b>`, `until <b>${hour(z.to)}</b>`, wayTo(z)]) : ""; }
function routeOf(g, m) {
  const places = placesOf(g, m).map(p => ({ ...p })).sort((x, y) => x.from - y.from), here = clock == null ? null : places.find(z => activeAt(z, clock)), p = MAP_PICTURES[m];
  const start = here ? places.indexOf(here) : 0, route = [...places.slice(start), ...places.slice(0, start)], from = me[m], home = burrowOf(g, m), own = home && !places.includes(home) && !places.some(z => z.type === BURROW) ? home : null;
  const line = (z, i) => `<li><span class="dot n-${needOf(z.type)[1]}">${needIcon(z.type)}</span><span>${z.type === BURROW ? "" : `<b>${i + 1}.</b> `}${z.type === BURROW ? "<b>Burrow</b>" : z.rough ? `${route.length > 1 ? `${during(z)}, somewhere` : "Somewhere"} within ${z.rough} m of here` : `${during(z)}, ${needOf(z.type)[0].toLowerCase()}`}${z === here && !z.rough && z.type !== BURROW ? ' <span class="chip r1">now</span>' : ""}${from ? `<br><span class="soft">${wayTo(z)}</span>` : ""}${z.holes ? inFacts(holeFacts(z)) : ""}</span></li>`;
  return `${route.length ? `${mapBox(m, "Map with the places they go. The list below has the same places.", `${route.map((z, i) => markAt(z, `${needOf(z.type)[0]} ${during(z)}`, z === here ? " on" : "", z.type === BURROW ? "" : i + 1)).reverse().join("")}${own ? markAt(own, "Burrow") : ""}${youMark(m)}`, { zoom: '<button data-zoom="fit">Their places</button>' })}
  <ol class="route">${route.map(line).join("")}${own ? line(own) : ""}</ol><p class="soft">${from ? "The red dot is you at the last save. " : ""}${route[0].type === BURROW ? "They have no need zones, only this burrow." : "They move between these places over the day."} Too much hunting pressure can chase them off.</p>` : "<p>The game doesn't say where they live.</p>"}`;
}
function guideTo(a, m) {
  return `<p><button data-act="overview">Back to the map</button></p><h3>${esc(spName(a.sp))} ${sexIcon(a.male)}</h3>${collBar(a.sp, [a], a.key)}${nowLine(a.group, m)}${inFacts([...scoreFacts(a), a.fur && `${furName(a.fur[0])}`, `<b>${a.weight.toFixed(1)}</b> kg`, a.group.size === 1 && "Lives alone"])}
  ${routeOf(a.group, m)}${a.group.size > 1 ? `<h3 class="mates">Its group of ${a.group.size}</h3>${members(a.group, a.key)}${tab === "spoilers" && (liveGroups() || spoil.herd === a.group.key) ? `<p><button data-herd="${a.group.key}">Back to the group</button></p>` : ""}` : ""}`;
}
