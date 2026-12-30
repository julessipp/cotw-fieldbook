let shown = null, gliding = 0; // what the map shows at this moment (zone.view is where it's going), and the frame that comes next
const calm = matchMedia("(prefers-reduced-motion:reduce)");
// zone.view is a square. On a map that isn't square, the shorter side shows it and the longer side shows more around it.
const side = svg => Math.min(svg.clientWidth, svg.clientHeight) || 700;
function inSight(svg, v) { const k = v.s / side(svg), w = svg.clientWidth * k || v.s, h = svg.clientHeight * k || v.s; return { x: v.x - (w - v.s) / 2, y: v.y - (h - v.s) / 2, w, h }; }
function spotAt(svg, e) { const r = svg.getBoundingClientRect(), s = side(svg); return [(e.clientX - r.left - (r.width - s) / 2) / s, (e.clientY - r.top - (r.height - s) / 2) / s]; } // where the mouse is in that square, from 0 to 1
function drawZones(from) { // from: the view to glide from. The marks are already those of the new view, so a glide only moves things.
  const svg = $("zmap"); if (!svg) return; cancelAnimationFrame(gliding); const box = svg.closest(".atlas"); if (box) box.style.setProperty("--room", innerHeight - (box.getBoundingClientRect().top + scrollY) - 21 + "px"); // the map ends where the window ends
  if (tab === "zones") for (const g of svg.querySelectorAll(":scope>.mark.on")) svg.append(g); const to = zone.view ||= tab === "zones" ? wholeReserve() : fitZones(), scale = to.s / side(svg); drawPieces(svg, to, scale); if ($("zall")) drawAll(scale); drawHoles(svg, scale);
  if (!from || calm.matches) return showView(svg, to);
  const start = performance.now(), step = now => {
    const k = Math.min(1, Math.max(0, (now - start) / 180)), e = 1 - (1 - k) ** 3, mix = (a, b) => a + (b - a) * e;
    showView(svg, k < 1 ? { x: mix(from.x, to.x), y: mix(from.y, to.y), s: mix(from.s, to.s) } : to); if (k < 1) gliding = requestAnimationFrame(step);
  }; step(start);
}
function showView(svg, v) {
  shown = v; const scale = v.s / side(svg); svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.s} ${v.s}`);
  const long = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5].find(m => m / scale <= 90), bar = svg.parentNode.querySelector(".scale") || svg.insertAdjacentElement("afterend", Object.assign(document.createElement("div"), { className: "scale" })); bar.style.width = long / scale + "px"; bar.textContent = long < 1000 ? long + " m" : long / 1000 + " km";
  const far = tab === "zones" && scale > 7, crowd = svg.querySelectorAll(".pt").length > 200 ? ".small,.unknown,.pt" : ".small,.unknown"; // smaller marks when zoomed out, or they cover the map
  for (const g of svg.querySelectorAll(".mark")) g.setAttribute("transform", `translate(${g.dataset.x} ${g.dataset.z}) scale(${scale * (g.classList.contains("open") ? .55 : g.classList.contains("on") ? 1.35 : far && !g.dataset.cluster ? g.matches(crowd) ? .62 : g.matches(".pl,.kl,.qu,.it,.bt") ? .8 : 1 : 1)})`);
  placePop(svg, v, scale);
}
function fitZones() {
  if ($("zmap").dataset.pick) return wholeMap();
  const all = [...document.querySelectorAll(tab === "zones" ? '#zmap [data-zone^="z:"]' : "#zmap .mark")].map(g => ({ x: +g.dataset.x, z: +g.dataset.z })); if (!all.length) return wholeMap();
  const xs = all.map(z => z.x), ys = all.map(z => z.z), free = 1 - 56 / ($("zmap").clientHeight || 700), s = Math.max(1200, 1.25 * Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) / free)); // free: the part above the buttons
  return { x: (Math.min(...xs) + Math.max(...xs) - s) / 2, y: (Math.min(...ys) + Math.max(...ys) - s * free) / 2, s };
}
// The part one can play in: a square of 8 km from the corner. A small reserve, so far only Salzwiesen, only has places in the first 4 km of it.
const reserveSide = m => { const c = ZONE_DATA[m]?.corner; return c && PLACES[m]?.length && PLACES[m].every(p => p[2] - c[0] < 4096 && p[3] - c[1] < 4096) ? 4096 : 8192; };
function wholeReserve() { const m = zoneMap(), c = ZONE_DATA[m]?.corner, s = reserveSide(m), edge = s * .035; return c ? { x: c[0] - edge, y: c[1] - edge, s: s + 2 * edge } : wholeMap(); }
function wholeMap() { const [x, y, w, h] = MAP_PICTURES[zoneMap()] || [0, 0, 16384, 16384], s = Math.max(w, h); return { x: x + (w - s) / 2, y: y + (h - s) / 2, s }; }
// A burrow's mark is only its middle, the holes are up to 18 m around it. They appear once the map is close enough to tell them apart.
const closest = () => Math.min(150, side($("zmap")) / 4), holeFacts = z => [`<b>${z.holes.length}</b> holes`, `up to <b>${z.reach} m</b> from the mark`, `<button class="link" data-holes="${z.x},${z.z}">See the holes</button>`];
function drawHoles(svg, scale) {
  svg.querySelector("#zholes")?.remove(); const homes = scale <= .35 ? [...zoneData(zoneMap())?.homes.values() || []] : [], out = []; let first = null;
  for (const g of svg.querySelectorAll(".mark.n-burrow,.mark.pt")) {
    const h = homes.find(o => o.x === +g.dataset.x && o.z === +g.dataset.z); g.classList.toggle("open", !!h); if (!h) continue; first ||= g.closest("#zall") || g;
    out.push(`<circle class="den" cx="${h.x}" cy="${h.z}" r="${h.reach + 3}"/>${h.holes.map(o => `<g class="mark hole" data-x="${o.x}" data-z="${o.z}"><circle r="7"/></g>`).join("")}`);
  }
  if (first) { const e = document.createElementNS("http://www.w3.org/2000/svg", "g"); e.id = "zholes"; e.innerHTML = out.join(""); first.before(e); }
}
function seeHoles(at) { const [x, z] = at.split(",").map(Number), s = closest(); zone.view = { x: x - s / 2, y: z - s / 2, s }; drawZones(shown); }
function zoomBy(f, px = .5, py = .5, glide = true) { // px, py: the point that stays put, from 0 to 1
  const v = zone.view, s = Math.min(16384, Math.max(closest(), v.s * f)); zone.view = keepIn({ x: v.x + (v.s - s) * px, y: v.y + (v.s - s) * py, s }); drawZones(glide && shown);
}
function keepIn(v) { // the middle of the view stays on the map, so it can't get lost
  const [x, y, w, h] = MAP_PICTURES[zoneMap()] || [0, 0, 16384, 16384], half = v.s / 2, fit = (a, from, size) => Math.min(from + size, Math.max(from, a + half)) - half; return { x: fit(v.x, x, w), y: fit(v.y, y, h), s: v.s };
}
function zoomZones(how) { if (how === "in") zoomBy(.7); else if (how === "out") zoomBy(1 / .7); else { zone.view = how === "fit" ? fitZones() : how === "me" ? { x: me[zoneMap()].x - 750, y: me[zoneMap()].z - 750, s: 1500 } : tab === "zones" ? wholeReserve() : wholeMap(); drawZones(shown); } }
function pickOnMap(keys, centre) { // the same pick again closes it
  zone.pick = keys && zone.pick?.join() !== keys.join() ? keys : null; const now = new Set(zone.pick), z = zone.pick && onMap.get(zone.pick[0]);
  for (const b of document.querySelectorAll("#zlist [data-zone]")) b.setAttribute("aria-pressed", now.has(b.dataset.zone));
  for (const g of document.querySelectorAll("#zmap [data-zone]")) g.classList.toggle("on", now.has(g.dataset.zone));
  if (z && centre) { if (zone.view !== zone.went) zone.back = zone.view; const s = Math.min(zone.view.s, 2500); zone.view = zone.went = { x: z.x - s / 2, y: z.z - s / 2, s }; }
  else if (centre && zone.view === zone.went) zone.view = zone.back; // the same row again: back to where the map was
  popTop = 0; showPop(centre && shown);
}
function pickHere(el) { // what was clicked, and everything lying under it
  const near = 11 * zone.view.s / side($("zmap")), x = +el.dataset.x, y = +el.dataset.z, keys = [];
  for (const g of [...document.querySelectorAll("#zmap [data-zone],#zmap [data-cluster]")].reverse()) if (g === el || Math.hypot(g.dataset.x - x, g.dataset.z - y) <= near) {
    const its = g.dataset.zone ? [g.dataset.zone] : clusters[g.dataset.cluster].map(z => z.key); if (g === el) keys.unshift(...its); else if (its.length < 7) keys.push(...its);
  }
  const all = keys.map(k => onMap.get(k)).filter(Boolean), xs = all.map(z => z.x), ys = all.map(z => z.z), spread = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (!all.length) return pickOnMap(null);
  if (el.dataset.cluster && all.length > 6 && spread > 40 && zone.view.s > 600) { // too many to list: go closer first
    const s = Math.max(500, Math.min(zone.view.s * .5, spread * 1.6)); zone.view = { x: (Math.min(...xs) + Math.max(...xs) - s) / 2, y: (Math.min(...ys) + Math.max(...ys) - s) / 2, s }; const from = shown; pickOnMap(null); drawZones(from); return;
  }
  pickOnMap(keys);
}
// A click on the map opens a pop-up next to it. The list beside the map stays as it is.
let popTop = 0; // how far the pop-up is scrolled, kept when the page redraws
const popZones = m => tab === "spoilers" ? (spoil.here || []).map(k => herds[m]?.groups.find(g => g.key === k)).map(g => g && groupNow(g)).filter(Boolean) : (zone.pick || []).map(k => onMap.get(k)).filter(Boolean);
function zonePop(m) {
  if (tab === "spoilers") return hereList(m);
  const list = popZones(m); if (!list.length) return ""; const one = list.length === 1, order = ["quest", "built", "place", "item", "kill", "group", "zone"]; const top = list[0]; list.sort((a, b) => (b === top) - (a === top) || (b.sort === top.sort) - (a.sort === top.sort) || order.indexOf(a.sort) - order.indexOf(b.sort)); // what was clicked comes first
  const link = (sp, who = "") => SPECIES[sp] ? `<button class="link" data-coll="${sp}" data-who="${who}">${esc(spName(sp))}</button>` : "Unknown animal", line = (icon, text, facts) => `<div class="zone">${icon}<span>${text}<span class="facts">${facts.filter(Boolean).map(f => `<span>${f}</span>`).join("")}</span></span></div>`, use = z => clock != null && activeAt(z, clock) ? ' <span class="chip r1">now</span>' : "";
  const show = {
    zone: z => line(`<span class="dot n-${needOf(z.type)[1]}">${needIcon(z.type)}</span>`, `${link(z.sp)}, ${needOf(z.type)[0].toLowerCase()}${use(z)}${z.found && layer("other") ? ' <span class="chip r2">found</span>' : ""}${pressureChip(m, z)}`, [`${during(z)}`, z.animals && `${count(z.animals, "animal")}`, one && wayTo(z), ...(z.holes ? holeFacts(z) : [])]),
    place: p => line(`<span class="dot pl${p.been ? " been" : ""}">${placeIcon(p)}</span>`, `<b>${esc(placeName(p))}</b>`, [!p.asked && p.title && PLACE_KINDS[p.kind][0], placeState(p)[0].toUpperCase() + placeState(p).slice(1), one && wayTo(p)]),
    built: b => line(`<span class="dot bt">${builtIcon(b)}</span>`, `<b>${builtTitle(b)}</b>${baitChip(baitState(b))}`, [...builtFacts(b), one && wayTo(b)]),
    item: p => line(`<span class="dot it">${placeIcon(p)}</span>`, `<b>${esc(placeName(p))}</b>`, [p.title && PLACE_KINDS[p.kind][0], one && wayTo(p)]),
    quest: ({ q, s, ...z }) => line('<span class="dot qu">!</span>', `<b>${esc(q.name)}</b>`, [esc(s.text), s.need > 1 && `<b>${s.done} / ${s.need}</b>`, ...s.also, one && wayTo(z), `<button class="link" data-goquest="${q.id}">See the mission</button>`]),
    kill: ({ k, ...z }) => line("", `${link(killSpecies(k))} ${sexIcon(k.male)} ${medalScore(k)}`, [`Harvested ${when(k.time)}`, k.weight && k.weight.toFixed(0) + " kg", k.dist && `Shot from ${k.dist.toFixed(0)} m`, one && wayTo(z)]),
    group: ({ g, ...z }) => line('<i class="sw sw-herds"></i>', `${link(g.sp, g.key)} ${groupSexes(g)} <span class="notes">${groupNotes(g)}</span>`, [z.rough ? `Somewhere within ${z.rough} m of here` : `${needOf(z.type)[0]} ${during(z)}`, one && wayTo(z), `<button class="link" data-goherd="${g.key}">See the group</button>`]) + (one ? collBar(g.sp, g.animals, g.key) : "") };
  return `<button class="x" data-act="unpop" aria-label="Close">✕</button>${one ? "" : `<p class="facts">${[`<b>${list.length}</b> things here`, wayTo({ x: list.reduce((a, z) => a + z.x, 0) / list.length, z: list.reduce((a, z) => a + z.z, 0) / list.length })].filter(Boolean).map(f => `<span>${f}</span>`).join("")}</p>`}<div class="in">${list.slice(0, 40).map(x => show[x.sort](x)).join("")}${list.length > 40 ? `<p class="soft">And ${list.length - 40} more. Zoom in to split them up.</p>` : ""}</div>`;
}
function showPop(from) { const e = $("zpop"); if (e) e.innerHTML = zonePop(zoneMap()); drawZones(from); }
function closePop() { // the focus goes back to the row, not to the top of the page
  const key = zone.pick?.[0], inside = $("zpop")?.contains(document.activeElement); if (tab === "spoilers") { spoil.here = null; showPop(); } else pickOnMap(null);
  if (inside) (document.querySelector(`#zlist [data-zone="${CSS.escape(key || "")}"]`) || document.querySelector("[data-zoom=in]"))?.focus({ preventScroll: true });
}
function placePop(svg, v, scale) { // above the zone if it fits there, else below, and always inside the map
  const e = $("zpop"), list = e?.firstChild ? popZones(zoneMap()) : []; if (!list.length) return;
  const b = inSight(svg, v), mid = f => list.reduce((a, z) => a + f(z), 0) / list.length, x = (mid(z => z.x) - b.x) / scale, y = (mid(z => z.z) - b.y) / scale, w = svg.clientWidth, h = svg.clientHeight, gap = Math.max(22, ...list.map(z => z.holes && scale <= .35 ? (z.reach + 4) / scale : 0));
  e.hidden = x < 0 || y < 0 || x > w || y > h; if (e.hidden) return;
  const box = e.querySelector(".in"), wide = Math.min(320, w - 16); e.style.width = wide + "px"; box.style.maxHeight = ""; const extra = e.offsetHeight - box.offsetHeight, up = y - gap >= e.offsetHeight + 8 || y > h / 2, room = (up ? y : h - y) - gap - 8;
  box.style.maxHeight = Math.max(60, Math.min(300, room - extra)) + "px"; const left = Math.min(w - wide - 8, Math.max(8, x - wide / 2));
  e.style.left = left + "px"; e.style.top = (up ? y - gap - e.offsetHeight : y + gap) + "px"; e.style.setProperty("--tip", Math.min(wide - 16, Math.max(16, x - left)) + "px"); e.className = up ? "up" : "down"; box.scrollTop = popTop;
}
const youMark = m => me[m] ? `<g class="mark you" data-x="${me[m].x}" data-z="${me[m].z}"><title>You, at the last save</title><circle r="8"/></g>` : "";
const NEAR_ME = '<button data-zoom="me">Near me</button>';
// The map of a reserve with marks on it. attrs: more for the svg, zoom: more buttons, pop: what the pop-up on the map shows.
const mapBox = (m, label, marks, { attrs = "", zoom = "", pop } = {}) => `<div class="mapbox"><svg id="zmap"${attrs} role="img" aria-label="${label}">${mapImage(m)}${pressureImage(m)}${marks}</svg>${pressureKey(m)}<div class="zoom"><button data-zoom="in" aria-label="Zoom in">+</button><button data-zoom="out" aria-label="Zoom out">−</button>${zoom}<button data-zoom="all">Whole map</button></div>${pop == null ? "" : `<div id="zpop">${pop}</div>`}</div>`;
function markAt(z, title, cls = "", label = "") {
  return `<g class="mark n-${needOf(z.type)[1]}${cls}" data-x="${z.x}" data-z="${z.z}"><title>${esc(title)}</title><circle r="12"/>${label ? `<text y="4.500">${label}</text>` : `<g transform="translate(-8 -8)">${needOf(z.type)[2]}</g>`}</g>`;
}
// Every need zone that a living group uses. There are thousands, so the map joins close ones into a numbered dot that splits up as you zoom in.
function everyZone(m) {
  const herd = herds[m]; if (!herd) return []; if (herd.zones && herd.zonesFor === db.zones) return herd.zones; // made again when the animals or the found zones change
  const out = new Map(), key = (sp, z) => [sp, z.x, z.z, z.type, z.from].join(), found = new Set((db.zones?.[m]?.list || []).map(z => key(speciesOf(z.gid), z)));
  for (const g of herd.groups) if (g.size) for (const p of [...placesOf(g, m).filter(p => p.type !== BURROW), burrowOf(g, m)]) if (p?.type) { const k = key(g.sp, p), z = out.get(k); if (z) { z.groups++; z.animals += g.size; } else out.set(k, { ...p, sp: g.sp, key: k, groups: 1, animals: g.size, found: found.has(k) }); }
  herd.zonesFor = db.zones; return herd.zones = [...out.values()];
}
const pickedZones = skipSp => everyZone(zoneMap()).filter(z => !z.found && (skipSp || !zone.sp || z.sp === zone.sp) && zoneFits(z)); // the ones the player hasn't found
const zoneText = z => `${spName(z.sp)}, ${needOf(z.type)[0].toLowerCase()} ${during(z)}`.trim();
let clusters = [];
const dotSize = n => n > 99 ? 17 : n > 9 ? 14 : 12, middle = zs => ({ x: zs.reduce((a, z) => a + z.x, 0) / zs.length, z: zs.reduce((a, z) => a + z.z, 0) / zs.length });
let joined = {}; // kept until the zoom or a filter changes, so dragging doesn't join them again
function joinZones(scale) { // on a grid of about 40 pixels, and then the dots that would still cover each other
  const every = everyZone(zoneMap()), key = [scale, zone.q, zone.sp, zone.need, zoneHour()].join(); if (joined.key === key && joined.every === every) return joined.list;
  const cell = 40 * scale, at = (x, z) => Math.floor(x / cell) + ":" + Math.floor(z / cell), cells = new Map(); for (const z of pickedZones()) { const k = at(z.x, z.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(z); }
  let list = [...cells.values()].map(zs => ({ zs, ...middle(zs) })), before;
  do {
    before = list.length; const kept = new Map(); list.sort((a, b) => b.zs.length - a.zs.length);
    for (const c of list) {
      let to = null, best = Infinity; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const o of kept.get(at(c.x + i * cell, c.z + j * cell)) || []) { const d = Math.hypot(o.x - c.x, o.z - c.z) / scale; if (d < dotSize(o.zs.length) + dotSize(c.zs.length) - 1 && d < best) { best = d; to = o; } }
      if (to) to.more.push(c); else { const k = at(c.x, c.z); if (!kept.has(k)) kept.set(k, []); kept.get(k).push({ ...c, more: [] }); }
    }
    list = [...kept.values()].flat().map(c => { if (!c.more.length) return c; const zs = [c, ...c.more].flatMap(o => o.zs); return { zs, ...middle(zs) }; });
  } while (list.length < before);
  joined = { key, every, list }; return list;
}
function drawAll(scale) {
  const b = inSight($("zmap"), zone.view), edge = 20 * scale; clusters = joinZones(scale).filter(c => c.x > b.x - edge && c.x < b.x + b.w + edge && c.z > b.y - edge && c.z < b.y + b.h + edge).map(c => c.zs);
  $("zall").innerHTML = clusters.map((zs, i) => {
    const one = zs.length === 1, x = Math.round(zs.reduce((a, z) => a + z.x, 0) / zs.length), y = Math.round(zs.reduce((a, z) => a + z.z, 0) / zs.length), same = zs.every(z => z.type === zs[0].type), on = zone.pick?.includes(zs[0].key);
    const mark = markAt({ x, z: y, type: same ? zs[0].type : -1 }, one ? zoneText(zs[0]) : `${zs.length} zones: ${[1, 2, 3, BURROW].map(t => [zs.filter(z => z.type === t).length, t]).filter(([n]) => n).map(([n, t]) => `${n} ${needOf(t)[0].toLowerCase()}`).join(", ")}`, `${on ? " on" : ""}${one ? " unfound" : ""}`, one ? "" : zs.length);
    return mark.replace("<g class", `<g data-cluster="${i}" class`).replace('<circle r="12"/>', one ? '<circle r="12"/>' : `<circle r="${zs.length > 99 ? 17 : zs.length > 9 ? 14 : 12}"/>`);
  }).join("");
}
