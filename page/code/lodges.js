// The Trophies tab: a plan of each trophy lodge, seen from above, and beside it what's on display, in storage and not mounted yet, and the mounts of several animals.
// The plans are drawn from the game's own walls and furniture by dev/lodge_plans.py. Everything here is in metres on the plan, times ten: browsers don't like letters smaller than 1.
let hallNow = null, hallPick = "", mountPick = 0, loosePick = "", trophySp = ""; // the lodge on screen, the spot that's picked ("1:301"), and what lights up the spots it fits: a mount of several animals, or a trophy without a place ("store:0", "saved:2")
const hallFloor = {}, hallView = {}; // per lodge: the floor, and where the plan is zoomed to
const SPOT_KINDS = [["Walls", "Wall"], ["Floor", "Floor"], ["Gun racks", "Gun rack"]], SPOT_SIZE = { XS: 2.7, S: 3.2, M: 3.8, L: 4.5, XL: 5.3, XXL: 6.6, C: 3 }, SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const mountPic = m => `page/data/mounts/${m[0]}.webp`, mountOf = t => MULTI.find(m => m[0] === t.name || m[1] === MOUNTS[t.name]), mountName = t => mountOf(t)?.[1] || MOUNTS[t.name] || "Mount of several animals";
const noTrophies = { halls: [], list: [], mounts: [], saved: [] };
// The lodges in the player's saves, then the others, which can be looked at too.
function lodgesNow() { const mine = (db.trophies || noTrophies).halls, have = new Set(mine.map(h => h.type)); return [...mine, ...Object.keys(LODGES).filter(t => !have.has(+t)).map(t => ({ id: "t" + t, type: +t, name: "", none: true }))]; }
function lodgeNow() { const all = lodgesNow(); return all.find(h => String(h.id) === String(hallNow)) || all[0]; }
const spotsOf = h => LODGES[h.type]?.[1] || [], floorsOf = h => LODGES[h.type]?.[2] || [], spotOff = () => db.lodgeOff || [];
function onShow(h) { const T = db.trophies || noTrophies, all = new Map(); for (const t of T.list) if (t.hall === h.id) all.set(t.slot, t); for (const m of T.mounts) if (m.hall === h.id) all.set(m.slot, { many: m, hall: m.hall, slot: m.slot }); for (const g of T.guns || []) if (g.hall === h.id) all.set(g.slot, g); return all; }
// Goes to the lodge and the floor of a picked spot, so it can be seen.
function showSpot(key) { const [id, n] = String(key).split(":"), h = lodgesNow().find(h => String(h.id) === id), s = h && spotsOf(h).find(s => s[0] === +n); if (!s) return; hallNow = h.id; hallFloor[h.id] = s[5]; if (spotOff().includes(s[1])) db.lodgeOff = spotOff().filter(k => k !== s[1]); const v = hallView[h.id + ":" + s[5]]; if (v && (s[3] * 10 < v.x || s[4] * 10 < v.y || s[3] * 10 > v.x + v.w || s[4] * 10 > v.y + v.h)) delete hallView[h.id + ":" + s[5]]; }

// What the player has for each animal of a mount: "got" a trophy in storage, which is what the game takes, "saved" one that isn't taxidermized yet, "shown" one that hangs somewhere, or nothing. Each one counts once.
function mountAnimals() {
  const T = db.trophies || noTrophies, n = {}, add = (t, how) => { const k = killSpecies(t) + (t.male ? 1 : 2) + how; n[k] = (n[k] || 0) + 1; }; for (const t of T.list) add(t, t.hall ? "shown" : "got"); for (const t of T.saved) add(t, "saved");
  return m => { const left = { ...n }, out = m[4].map(() => ""); for (const how of ["got", "saved", "shown"]) m[4].forEach(([sp, sex], i) => { if (!out[i] && left[sp + sex + how] > 0) { left[sp + sex + how]--; out[i] = how; } }); return out; };
}
const allGot = got => got.every(x => x === "got");
// Whether something fits a spot: 2 exactly, 1 the spot is bigger, 0 no. The game has a smallest wall and floor size per animal (DETAILS[k].spot). Bigger spots work too, and mounts of several animals only go on the floor: that comes from players' guides.
const sizeFits = (need, has) => { const d = SIZES.indexOf(has) - SIZES.indexOf(need); return d < 0 || !SIZES.includes(need) ? 0 : d ? 1 : 2; };
const fitsMount = (m, s) => m && s[1] === 1 ? sizeFits(m[2], s[2]) : 0, fitsTrophy = (t, s) => t.many ? fitsMount(mountOf(t.many), s) : s[1] < 2 ? sizeFits(DETAILS[killSpecies(t)]?.spot?.[s[1]], s[2]) : 0;
const allTrophies = () => { const T = db.trophies || noTrophies; return [...T.list, ...T.mounts.map(x => ({ many: x, hall: x.hall, slot: x.slot }))]; }, storedNow = () => allTrophies().filter(t => !t.hall);
function looseNow() { const [where, i] = loosePick.split(":"); return (where === "store" ? storedNow() : where === "saved" ? (db.trophies || noTrophies).saved : [])[i]; }
// What the lit spots are for, as a function that says how a spot fits. Nothing when nothing is picked.
function wanted() { const m = MULTI.find(m => m[0] === mountPick), t = !m && looseNow(); return m ? s => fitsMount(m, s) : t ? s => fitsTrophy(t, s) : null; }
// The smallest spots an animal fits, in figures.
const spotFacts = k => { const z = DETAILS[k]?.spot; const t = ' title="The smallest it fits. Bigger ones work too"'; return z ? `<span${t}>Wall from <b>${z[0]}</b></span><span${t}>Floor from <b>${z[1]}</b></span>` : ""; };

// Where each mark goes. What hangs on a wall sits in front of it, and what hangs above each other lies side by side.
let placedFor = "", placed = [];
function placeSpots(h, floor) {
  const off = spotOff(), key = [h.type, floor, off].join(); if (key === placedFor) return placed;
  const wide = Math.max(1, floorsOf(h)[floor][1] / 62), out = [], list = spotsOf(h).filter(s => s[5] === floor && !off.includes(s[1])).sort((a, b) => (b[1] === 1) - (a[1] === 1) || a[6] - b[6]);
  for (const s of list) {
    const [n, kind, size, sx, sz, , , nx, nz] = s, r = SPOT_SIZE[size] * wide * (kind === 2 ? .82 : 1); let x = sx * 10, y = sz * 10;
    if (kind !== 1) for (let away = r + 1.2, i = 0; i < 16; i++, away += r * .5) { x = sx * 10 + nx * away; y = sz * 10 + nz * away; if (!out.some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + .3)) break; }
    out.push({ n, s, kind, size, x, y, r });
  }
  placedFor = key; return placed = out;
}
function hallPlan(h) {
  const floor = hallFloor[h.id] ||= 0, f = floorsOf(h)[floor]; if (!f) return '<p class="soft">There\'s no plan of this lodge yet.</p>';
  const [name, w, d] = f, here = onShow(h), m = wanted(), v = hallView[h.id + ":" + floor] || { x: 0, y: 0, w: w * 10, h: d * 10 }, spots = placeSpots(h, floor), picked = p => hallPick === h.id + ":" + p.n;
  const free = p => !here.has(p.n), lit = p => m && free(p) ? m(p.s) : 0, rank = p => picked(p) ? 4 : lit(p) ? 1 + lit(p) : free(p) ? 0 : 1;
  const mark = p => {
    const { x, y, r, size, kind } = p, t = here.get(p.n), at = `data-spot="${h.id}:${p.n}"`, tell = t ? t.gun ? WEAPONS[t.gun] || "Weapon" : t.many ? mountName(t.many) : spName(killSpecies(t)) : `Free, ${SPOT_KINDS[kind][1].toLowerCase()} ${size === "C" ? "for a crossbow" : size}`, cls = `${picked(p) ? " on" : ""}${!picked(p) && (m ? !lit(p) : trophySp && t && !ofSpecies(t)) ? " dim" : ""}`;
    const img = t && !t.gun && (t.many ? mountOf(t.many) && mountPic(mountOf(t.many)) : pic(killSpecies(t))), big = r * 1.45;
    if (t) return `<g class="t${cls} m-${t.many ? "none many" : t.tier || "none"}" ${at}><title>${esc(tell)}</title><circle class="back" cx="${x}" cy="${y}" r="${big + 1.3}"/><circle class="ring" cx="${x}" cy="${y}" r="${big}"/>${img ? `<image href="${img}" x="${x - big + .5}" y="${y - big + .5}" width="${2 * big - 1}" height="${2 * big - 1}" preserveAspectRatio="xMidYMid slice" clip-path="url(#round)"/>` : `<text x="${x}" y="${y}" style="font-size:${r}px">${t.gun ? "⌖" : "?"}</text>`}</g>`;
    const shape = kind === 1 ? `<circle cx="${x}" cy="${y}" r="${r}"/>` : kind === 0 ? `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="${r * .35}"/>` : `<rect x="${x - r * .8}" y="${y - r * .8}" width="${1.6 * r}" height="${1.6 * r}" transform="rotate(45 ${x} ${y})"/>`;
    return `<g class="s k${kind}${lit(p) ? lit(p) === 2 ? " lit" : " lit more" : ""}${cls}" ${at}><title>${tell}</title>${lit(p) === 2 ? `<circle class="glow" cx="${x}" cy="${y}" r="${r * 2.5}"/>` : ""}${shape}<text x="${x}" y="${y}" style="font-size:${r * (size.length > 1 ? .85 : 1.1)}px">${size === "C" ? "+" : size}</text></g>`;
  };
  return `<div class="plan${m ? " some" : ""}" style="--w:${w};--h:${d}"><div class="canvas"><svg data-plan="${h.id}:${floor}" viewBox="${v.x} ${v.y} ${v.w} ${v.h}" role="img" aria-label="${esc(hallName(h))}, ${name.toLowerCase()}, seen from above. Squares are on a wall, circles on the floor, diamonds are gun racks. What's on display is also in the list."><defs><clipPath id="round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath><radialGradient id="glow"><stop offset="0" stop-color="#ffd76a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs><image class="house" href="page/data/lodges/${h.type}-${floor}.avif" width="${w * 10}" height="${d * 10}" preserveAspectRatio="none"/>${[...spots].sort((a, b) => rank(a) - rank(b)).map(mark).join("")}</svg>${spotPop(h, floor, v, here)}</div>
  <div class="zoom"><button data-plan-zoom="in" aria-label="Zoom in">+</button><button data-plan-zoom="out" aria-label="Zoom out">−</button><button data-plan-zoom="all"${hallView[h.id + ":" + floor] ? "" : " disabled"}>Whole floor</button></div></div>`;
}
// The animal the lists beside the plan are filtered on (trophySp).
const ofSpecies = t => !trophySp || !t.gun && (t.many ? t.many.animals : [t]).some(a => killSpecies(a) === trophySp);
// What's at the picked spot, next to it.
function spotPop(h, floor, v, here) {
  const p = placed.find(p => hallPick === h.id + ":" + p.n); if (!p) return ""; const x = (p.x - v.x) / v.w, y = (p.y - v.y) / v.h; if (x < 0 || y < 0 || x > 1 || y > 1) return "";
  const t = here.get(p.n), where = `<span>${SPOT_KINDS[p.kind][1]} <b>${p.size === "C" ? "crossbow" : p.size}</b></span>`, coll = sp => SPECIES[sp] ? `<button class="link" data-coll="${sp}" data-who="">${esc(spName(sp))}</button>` : "Unknown animal", shot = (src, body) => `${src ? `<img src="${src}" alt="">` : ""}<div>${body}</div>`; let body;
  if (t?.gun) body = shot("", `<b>${esc(WEAPONS[t.gun] || "Weapon")}</b><p class="facts">${where}</p>`);
  else if (t?.many) { const m = mountOf(t.many); body = shot(m && mountPic(m), `<b>${esc(mountName(t.many))}</b><p class="facts">${t.many.animals.map(a => `<span>${coll(killSpecies(a))} ${sexIcon(a.male)} ${medalScore(a)}</span>`).join("")}${where}</p>`); }
  else if (t) { const sp = killSpecies(t), f = sp && furOf({ ...t, sp }); body = shot(pic(sp), `<b>${coll(sp)}</b> ${sexIcon(t.male)}<p class="facts"><span>${medalScore(t)}</span>${f ? `<span>${furName(f[0])}</span>` : ""}${where}<span>${when(t.time)}</span></p>`); }
  else { const fit = MULTI.filter(m => fitsMount(m, p.s) === 2), have = mountAnimals(), ready = fit.filter(m => allGot(have(m))).length, loose = [...storedNow(), ...(db.trophies || noTrophies).saved].filter(t => fitsTrophy(t, p.s)).length; body = shot("", `<b>Free</b><p class="facts">${where}${loose ? `<span><b>${loose}</b> of yours fit</span>` : ""}${fit.length ? `<span><b>${fit.length}</b> multi-mounts this size</span>${ready ? `<span><b>${ready}</b> ready</span>` : ""}<button class="link" data-mount-size="${p.size}">Show</button>` : ""}</p>`); }
  return `<div class="spop${y < .34 ? " down" : ""}${x < .2 ? " left" : x > .8 ? " right" : ""}" style="left:${100 * x}%;top:${100 * y}%">${body}<button class="x" data-spot="${hallPick}" aria-label="Close">✕</button></div>`;
}
function trophyRow(t, i, where, far) { // far: it's in another lodge than the one on screen, so say which
  const key = where + ":" + (t.hall ? t.slot : i), press = `data-trophy="${key}" aria-pressed="${(t.hall ? hallPick : loosePick) === key}"${t.hall ? "" : ' title="Shows where it fits"'}`, m = t.many;
  if (t.gun) return `<button class="zone" ${press}><span><b>${esc(WEAPONS[t.gun] || "Weapon")}</b><span class="facts"><span>${slotOf(t)}</span></span></span></button>`;
  if (m) { const src = mountOf(m) ? mountPic(mountOf(m)) : pic(killSpecies(m.animals[0])); return `<button class="zone" ${press}>${src ? `<img src="${src}" alt="">` : ""}<span><b>${esc(mountName(m))}</b><span class="facts">${m.animals.map(a => `<span>${esc(spName(killSpecies(a)))} ${sexIcon(a.male)} ${medal(a.tier)}</span>`).join("")}${t.hall ? `<span>${far ? trophySpot(t) : slotOf(t)}</span>` : mountOf(m) ? `<span>Floor from <b>${mountOf(m)[2]}</b></span>` : ""}</span></span></button>`; }
  const sp = killSpecies(t), f = sp && furOf({ ...t, sp });
  return `<button class="zone" ${press}>${pic(sp) ? `<img src="${pic(sp)}" alt="">` : ""}<span><b>${esc(spName(sp))}</b> ${sexIcon(t.male)}<span class="facts"><span>${medalScore(t)}</span>${f ? `<span>${furName(f[0])}</span>` : ""}${t.hall ? `<span>${far ? trophySpot(t) : slotOf(t)}</span>` : spotFacts(sp)}<span>${when(t.time)}</span></span></span></button>`;
}
// The mounts of several animals. The picked one opens where it is and lights up its spots on the plan.
function mountList(h) {
  const have = mountAnimals(), T = db.trophies || noTrophies, sizes = Object.keys(SPOT_SIZE).filter(z => MULTI.some(m => m[2] === z)), size = db.mountSize || "", built = new Set(T.mounts.map(t => mountOf(t)?.[0]));
  const all = MULTI.map(m => { const got = have(m); return { m, got, n: got.filter(x => x === "got").length, near: got.filter(Boolean).length }; }), ready = x => x.n === x.m[4].length, shown = all.filter(x => !trophySp || x.m[4].some(a => a[0] === trophySp)).filter(x => size === "ready" ? ready(x) : !size || x.m[2] === size).sort((a, b) => ready(b) - ready(a) || b.n / b.m[4].length - a.n / a.m[4].length || b.near / b.m[4].length - a.near / a.m[4].length || a.m[1].localeCompare(b.m[1]));
  const tag = x => built.has(x.m[0]) ? '<span class="end tro">Built</span>' : ready(x) ? '<span class="end ready">Ready</span>' : `<span class="end n">${x.n} / ${x.m[4].length}</span>`;
  const row = x => {
    const { m, got } = x, on = mountPick === m[0], line = `<button class="zone" data-mount="${m[0]}" aria-pressed="${on}"><img src="${mountPic(m)}" alt="" loading="lazy"><span><b>${esc(m[1])}</b><span class="facts"><span><b>${m[2]}</b></span><span>${[...new Set(m[4].map(a => a[0]))].map(k => esc(spName(k))).join(", ")}</span></span></span>${tag(x)}</button>`; if (!on) return line;
    const free = lodgesNow().filter(l => !l.none || l.id === h.id).map(l => { const used = onShow(l), s = spotsOf(l).filter(s => !used.has(s[0]) && fitsMount(m, s)); const same = s.filter(s => fitsMount(m, s) === 2); return s.length ? `<button class="link" data-hall="${l.id}" data-floor="${(same[0] || s[0])[5]}">${esc(hallName(l))}</button> <b>${same.length}</b>${s.length > same.length ? ` +${s.length - same.length} bigger` : ""}` : ""; }).filter(Boolean);
    return `<div class="mount"><button class="x" data-mount="${m[0]}" aria-label="Close" aria-pressed="true">✕</button><img src="${mountPic(m)}" alt=""><div><h4>${esc(m[1])} ${tag(x)}</h4><p class="facts"><span>Floor from <b>${m[2]}</b></span><span><b>${m[3].toLocaleString()}</b> cash</span>${m[5] ? "<span>From a mission</span>" : ""}</p><p class="beasts">${m[4].map(([sp, sex], i) => `<span class="${got[i]}"><img src="${pic(sp)}" alt=""><button class="link" data-coll="${sp}" data-who="">${esc(spName(sp))}</button> ${sexIcon(sex === 1)}${{ got: " ✓", saved: "<i>taxidermize first</i>", shown: "<i>on display</i>" }[got[i]] || ""}</span>`).join("")}</p><p class="facts free"><span>Free spots</span>${free.map(f => `<span>${f}</span>`).join("") || "<span><b>None</b></span>"}</p></div></div>`;
  };
  return `<div class="seg pick">${[["", "All"], ["ready", "Ready"], ...sizes.map(z => [z, z])].map(([k, n]) => `<button data-mount-size="${k}" aria-pressed="${size === k}">${n}</button>`).join("")}</div>${shown.map(row).join("") || trophySp && `<p class="soft">None with ${esc(spName(trophySp))}.</p>` || '<p class="soft">None yet. "Ready" means every animal is taxidermized and in storage.</p>'}`;
}
function trophyList() {
  const T = db.trophies || noTrophies, h = lodgeNow(), here = onShow(h), floor = hallFloor[h.id] ||= 0, m = wanted(), places = l => spotsOf(l).filter(s => s[1] !== 2).length;
  const all = allTrophies(), shown = all.filter(t => t.hall), stored = storedNow(), rows = (list, where) => `<div class="tlist">${list.map((t, i) => ofSpecies(t) ? trophyRow(t, i, where) : "").join("")}</div>`, used = l => { let n = 0; for (const t of onShow(l).values()) if (!t.gun) n++; return n; };
  const kinds = SPOT_KINDS.map(([name], k) => { const s = spotsOf(h).filter(s => s[1] === k && s[5] === floor), free = s.filter(s => !here.has(s[0])).length, on = s.length && !spotOff().includes(k); return `<button class="lay" data-spot-kind="${k}" aria-pressed="${!!on}"${s.length ? "" : ' disabled title="None on this floor"'}><i class="sw sw-spot${k}"></i>${name} <span class="n">${free} free</span></button>`; }).join("");
  const own = lodgesNow().filter(l => !l.none).sort((a, b) => hallName(a).localeCompare(hallName(b), undefined, { numeric: true })), rest = lodgesNow().filter(l => l.none), entry = l => [l.id, `${hallName(l)}${l.name && LODGES[l.type] ? ` (${LODGES[l.type][0]})` : ""}, ${l.none ? places(l) + " places" : `${used(l)} / ${places(l)}`}`];
  const lit = i => m ? spotsOf(h).filter(s => s[5] === i && !here.has(s[0]) && m(s)).length : i !== floor && spotsOf(h).some(s => s[5] === i && hallPick === h.id + ":" + s[0]) ? 1 : 0, guns = trophySp ? [] : [...here.values()].filter(t => t.gun), mine = [...here.values()].filter(t => !t.gun && ofSpecies(t));
  const nStored = stored.filter(ofSpecies).length, nSaved = T.saved.filter(ofSpecies).length, far = trophySp ? shown.filter(t => t.hall !== h.id && ofSpecies(t)) : [], open = { still: !!trophySp }, beasts = [...new Set([...all, ...T.saved].flatMap(t => (t.many ? t.many.animals : [t]).map(killSpecies)).concat(MULTI.flatMap(m => m[4].map(a => a[0]))))].filter(k => SPECIES[k]).sort(byName);
  return `<span class="row filters beast">${trophySp ? '<button data-act="clearTrophies">Clear filters</button>' : ""}<select id="tsp" data-find="animal" aria-label="Animal"${trophySp ? ' class="on"' : ""}>${options([["", "Every animal"], ...beasts.map(k => [k, spName(k)])], trophySp)}</select></span><p class="counts">${countFact(all.length, "trophy", "trophies")}${fact(shown.length, "on display")}${fact(stored.length, "in storage")}${fact(T.saved.length, "to mount")}</p></div>${db.trophies ? all.length ? "" : '<p class="soft">No trophies yet. Have a saved harvest taxidermized in the game and it appears here.</p>' : `<p>${dir ? "Nothing read yet." : "Connect your saves first."}</p>`}
  <div class="halls"><select id="hallsel" data-find="lodge" aria-label="Lodge">${options([...own.map(entry), ...(rest.length ? [["Not owned", rest.map(entry)]] : [])], h.id)}</select><div class="seg">${floorsOf(h).map(([name], i) => `<button data-hall="${h.id}" data-floor="${i}" aria-pressed="${i === floor}">${name}${lit(i) ? ` <span class="litn">${lit(i)}</span>` : ""}</button>`).join("")}</div><div class="layers">${kinds}</div></div>
  <div class="lodge">${hallPlan(h)}<div id="zlist">${foldPart("t:here", "On display here", mine.length, mine.length ? rows(mine, h.id) : `<p class="soft">${h.none ? "Not owned." : trophySp ? "None here." : "Nothing on display here."}</p>`, open)}${far.length ? foldPart("t:far", "In other lodges", far.length, `<div class="tlist">${far.map(t => trophyRow(t, 0, t.hall, true)).join("")}</div>`, open) : ""}${guns.length ? foldPart("t:guns", "Weapons", guns.length, rows(guns, h.id)) : ""}${nStored ? foldPart("t:store", "In storage", nStored, rows(stored, "store"), open) : ""}${nSaved ? foldPart("t:saved", "Saved, not mounted yet", nSaved, rows(T.saved, "saved"), open) : ""}${foldPart("t:multi", "Multi-mounts", MULTI.filter(m => !trophySp || m[4].some(a => a[0] === trophySp)).length, mountList(h), open)}</div></div>`;
}
// From anywhere on the page to the Trophies tab, and to one trophy if there's a key (see trophyKey()).
function openTrophies(key) {
  for (const id of ["info", "dlg"]) $(id).close(); goTo("trophies"); trophySp = ""; if (key) { mountPick = 0; loosePick = hallPick = ""; if (/^store:/.test(key)) loosePick = key; else { hallPick = key; showSpot(key); } db.folded = (db.folded || []).filter(k => !/^t:(here|store)/.test(k)); save(); }
  render(); scrollTo(0, 0); if (key) document.querySelector(`[data-trophy="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
}
const trophies = () => backupNote() + `<div class="top"><h2>Trophies</h2>${trophyList()}`;
// Clicks. Buttons come through events.js, the marks on the plan through here.
function lodgeAct(d) {
  if (d.hall != null) { const l = lodgesNow().find(l => String(l.id) === d.hall); if (l) { if (String(hallNow) !== d.hall && !d.floor) hallPick = ""; hallNow = l.id; if (d.floor) hallFloor[l.id] = +d.floor; } }
  else if (d.mount) { mountPick = mountPick === +d.mount ? 0 : +d.mount; hallPick = loosePick = ""; }
  else if (d.mountSize != null) { db.mountSize = d.mountSize; db.folded = (db.folded || []).filter(k => k !== "t:multi"); save(); }
  else if (d.spotKind) { const k = +d.spotKind, off = spotOff(); db.lodgeOff = off.includes(k) ? off.filter(x => x !== k) : [...off, k]; save(); }
  else if (d.spot != null) { hallPick = hallPick === d.spot ? "" : d.spot; }
  else if (/^(store|saved):/.test(d.trophy)) { loosePick = loosePick === d.trophy ? "" : d.trophy; mountPick = 0; hallPick = ""; }
  else if (d.trophy) { hallPick = hallPick === d.trophy ? "" : d.trophy; if (hallPick && !hallPick.startsWith(lodgeNow().id + ":")) showSpot(hallPick); }  // the floor stays: the number on its button says where it is
  else if (d.planZoom) { zoomPlan(d.planZoom === "in" ? .7 : d.planZoom === "out" ? 1 / .7 : 0); return; }
  render(); if (d.mountSize != null) document.querySelector('[data-fold="t:multi"]')?.scrollIntoView({ block: "nearest" });
}
// Zooming in and moving around, like on the Map tab. f: how much, 0 for the whole floor. px, py: the point that stays put.
function zoomPlan(f, px = .5, py = .5, move) {
  const h = lodgeNow(), floor = hallFloor[h.id] || 0, k = h.id + ":" + floor, [, w, d] = floorsOf(h)[floor], v = hallView[k] || { x: 0, y: 0, w: w * 10, h: d * 10 }, s = Math.max(.12, Math.min(1, v.w / w / 10 * f)), nw = w * 10 * s, nh = d * 10 * s, keep = (a, all, part) => Math.max(0, Math.min(all - part, a));
  if (!f || s >= .999) delete hallView[k]; else hallView[k] = { x: keep(move ? move.x : v.x + (v.w - nw) * px, w * 10, nw), y: keep(move ? move.y : v.y + (v.h - nh) * py, d * 10, nh), w: nw, h: nh };
  const old = document.querySelector(".lodge .plan"); if (!old) return; const now = hallView[k] || { x: 0, y: 0, w: w * 10, h: d * 10 }; old.querySelector("svg").setAttribute("viewBox", `${now.x} ${now.y} ${now.w} ${now.h}`); old.querySelector(".spop")?.remove(); old.querySelector(".canvas").insertAdjacentHTML("beforeend", spotPop(h, floor, now, onShow(h))); old.querySelector('[data-plan-zoom="all"]').disabled = !hallView[k];
}
let planDrag = null;
const planOf = e => e.target.closest?.(".spop,.zoom") ? null : e.target.closest?.(".plan")?.querySelector("svg[data-plan]");
const planAt = (svg, e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
$("view").addEventListener("wheel", e => { const svg = planOf(e); if (!svg) return; e.preventDefault(); const d = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 4 : 1); zoomPlan(Math.exp(Math.max(-.5, Math.min(.5, d * .0022))), ...planAt(svg, e)); }, { passive: false });
$("view").addEventListener("pointerdown", e => { const svg = planOf(e); if (!svg || e.button) return; const v = svg.viewBox.baseVal; planDrag = { x: e.clientX, y: e.clientY, from: { x: v.x, y: v.y, w: v.width, h: v.height }, wide: svg.clientWidth, spot: e.target.closest("[data-spot]")?.dataset.spot, moved: false }; });
addEventListener("pointermove", e => { const d = planDrag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved ||= Math.hypot(dx, dy) > 4; if (d.moved) zoomPlan(1, 0, 0, { x: d.from.x - dx * d.from.w / d.wide, y: d.from.y - dy * d.from.w / d.wide }); });
addEventListener("pointerup", () => { const d = planDrag; planDrag = null; if (d && !d.moved && (d.spot || hallPick.includes(":"))) lodgeAct({ spot: d.spot || hallPick }); });
addEventListener("pointercancel", () => { planDrag = null; });
addEventListener("keydown", e => { if (e.key === "Escape" && document.querySelector(".spop")) { hallPick = ""; render(); } });
