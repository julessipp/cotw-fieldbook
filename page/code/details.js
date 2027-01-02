/* =====================================================================
   ANIMAL DETAILS
   DETAILS, FUR_NAMES and PICTURES are read from the installed game by update_animal_details.py.
   Each fur is [name, sex (0 both, 1 male, 2 female), weight, rarity, 1 if only Great Ones have it].
   ===================================================================== */
const RARITY = ["Common", "Uncommon", "Rare", "Very rare"];
const rarityChip = (fur, great) => great || fur[3] > 1 ? ` <span class="chip r${great ? 4 : fur[3]}">${great ? "Great One" : RARITY[fur[3]]}</span>` : "";
const percent = p => !p ? "" : p >= 1 ? p.toFixed(1) + "%" : `${+p.toPrecision(2)}% <small>(1 in ${(+(100 / p).toPrecision(2)).toLocaleString()})</small>`;
function furOdds(furs) {
  const rows = new Map(), wild = furs.filter(f => f[2] && !f[4]), total = sex => wild.reduce((n, f) => n + (f[1] === 0 || f[1] === sex ? f[2] : 0), 0), all = [0, total(1), total(2)];
  for (const [name, sex, weight, rarity] of wild) { // looks that share a name and rarity are added together
    const r = rows.get(name + "/" + rarity) || { name, rarity, p: [0, 0, 0] };
    for (const s of [1, 2]) if (sex === 0 || sex === s) r.p[s] += 100 * weight / all[s];
    rows.set(name + "/" + rarity, r);
  }
  return [...rows.values()].sort((a, b) => Math.max(b.p[1], b.p[2]) - Math.max(a.p[1], a.p[2]));
}
const FUR_CUP = ' <span class="tro" title="You have a trophy with this fur">✓</span>';
const cupLine = (cups, most, more = "") => cups.length ? `<p class="facts"><span class="tro">${icon("cup")} ${cups.length === 1 ? "Trophy" : cups.length + " trophies"}</span>${cups.slice(0, most).map(t => `<span>${trophySpot(t)}</span>`).join("")}${more}</p>` : "";
const medalChips = (k, g, none = "") => goalsOf(k).map(t => { const n = g?.medals[t]; return `<span class="chip ${n ? "m-" + t : "off"}">${medalIcon(t)} ${TIER_NAME[t]}${n ? " " + n : none}</span>`; }).join("");
// The maps where an animal and each of its furs were harvested: { any: maps, furs: fur number -> maps }.
function harvestedOn(sp) {
  const out = { any: new Set(), furs: new Map() };
  for (const k of counted()) if (killSpecies(k) === sp) { out.any.add(k.map); const f = furOf(k); if (f) out.furs.set(f[0], (out.furs.get(f[0]) || new Set()).add(k.map)); }
  return out;
}
const onlyHere = on => on === "all" ? "" : `<p class="from">Only harvests from ${esc(mapName(on))} count here</p>`;
// An animal's harvests as figures with a symbol each, and then how many were on which map. The maps are always all of them, also when only one counts.
function killStats(k, g) {
  const cell = (sign, n, text, cls = "") => `<span class="stat${cls}">${sign}<b>${n}</b><i>${text}</i></span>`, on = new Map();
  for (const x of counted()) if (killSpecies(x) === k) on.set(x.map, (on.get(x.map) || 0) + 1);
  const all = [...on].sort((a, b) => b[1] - a[1] || mapName(a[0]).localeCompare(mapName(b[0]))), tone = m => m == null ? "--h:0;--l:0%" : mapTone(m);
  return (g ? `<div class="stats">${cell(medalIcon(g.best.tier), g.best.score ? g.best.score.toFixed(1) : TIER_NAME[g.best.tier], g.best.score ? `Best, ${TIER_NAME[g.best.tier].toLowerCase()}` : "Best medal", " m-" + g.best.tier)}${cell(icon("aim"), g.n, "Harvested")}${g.m ? cell(icon("male"), g.m, g.m === 1 ? "Male" : "Males") : ""}${g.f ? cell(icon("female"), g.f, g.f === 1 ? "Female" : "Females") : ""}${g.weight ? cell(icon("weight"), g.weight.toFixed(g.weight < 100 ? 1 : 0) + " <small>kg</small>", "Heaviest") : ""}${g.dist ? cell(icon("range"), g.dist.toFixed(0) + " <small>m</small>", "Longest shot") : ""}</div>` : "<p>Not harvested yet</p>")
    + (all.length ? `<div class="permaps"><h3>Harvests per map</h3>${all.length > 1 ? `<div class="split" aria-hidden="true">${all.map(([m, n]) => `<span style="${tone(m)};flex-grow:${n}" title="${esc(mapName(m))}, ${n}"></span>`).join("")}</div>` : ""}<p class="facts">${all.map(([m, n]) => `<span class="key" style="${tone(m)}">${esc(mapName(m))} <b>${n}</b></span>`).join("")}</p></div>` : "");
}
// on: the map whose harvests count, or "all". Furs that are only known from other maps say so.
function animalInfo(k, on = "all") {
  const s = SPECIES[k], d = DETAILS[k], g = progress(on).got.get(k), src = n => EDITION.online ? "" : `<sup>[${n}]</sup>`, elsewhere = on === "all" ? null : harvestedOn(k);
  const maps = mapsWith(k).sort((a, b) => db.owned.includes(b) - db.owned.includes(a)).map(m => { const go = `<button class="link" data-onmap="${m}" data-sp="${k}" title="Show it on the Map tab">${esc(MAPS[m].name)}</button>`; return db.owned.includes(m) ? go : `<span class="soft">${go} (not owned)</span>`; }).join(", ");
  const fact = (name, value) => value ? `<dt>${name}</dt><dd>${value}</dd>` : "";
  const cups = trophiesOf(k, on), cupFurs = trophyFurs(k, on), wild = d ? furCount(k, g) : [0, 0];
  const loose = db.trophies ? [...storedNow().filter(t => !t.many), ...db.trophies.saved].filter(t => killSpecies(t) === k && (on === "all" || !db.perMap || t.map === +on)) : [];
  const both = (m, f) => `${m ? icon("male", "Male") + " " + m : ""}${m && f ? "&emsp;" : ""}${f ? icon("female", "Female") + " " + f : ""}`;
  const kg = x => x ? `${x[0]} to ${x[1]} kg` : "", top = x => x ? x[2] || "no score" : "";
  const head = `<button class="close" data-act="closeInfo">Close</button>${pic(k) ? `<img class="pic" src="${pic(k)}" alt="${esc(spName(k))}">` : ""}<div class="in"><h2 id="infoName">${esc(spName(k))} ${wikiLink(k, spName(k))}</h2>${d?.latin ? `<p class="soft"><em>${esc(d.latin)}</em>${src(2)}</p>` : ""}${onlyHere(on)}
  ${killStats(k, g)}${cupLine(cups, 6, '<button class="link" data-cup="">All trophies</button>')}
  <div class="chips" style="margin-top:10px">${medalChips(k, g, ", not yet")}</div>`;
  if (!d) return head + `<dl>${fact("Class", s.cls)}${fact("Maps", maps)}</dl><p class="soft">No details for this animal yet.${EDITION.online ? "" : " Run update_animal_details.py to add them."}</p></div>`;
  const odds = furOdds(d.furs), same = odds.every(r => Math.abs(r.p[1] - r.p[2]) < 1e-9);
  const names = (pick, r) => [...new Set(d.furs.filter(pick).map(f => f[0]))].map(n => `<span class="chip r${r}">${furTones(FUR_NAMES[n]).length ? furDot(FUR_NAMES[n]) : ""}${esc(FUR_NAMES[n])}${g?.furs.get(n) ? ` ✓ ${g.furs.get(n)}` : fromMaps(elsewhere?.furs.get(n))}${cupFurs.has(n) ? FUR_CUP : ""}</span>`).join("");
  const great = names(f => f[4], 4), special = names(f => !f[2] && !f[4], 0), text = x => x ? esc(x) + src(2) : "";
  return head + `<dl>${fact("Class", s.cls + src(1))}${fact("Weight", both(kg(d.m), kg(d.f)) + src(1))}${fact("Top score", both(top(d.m), top(d.f)) + src(1))}${fact("Trophy size", d.spot ? `<span class="facts">${spotFacts(k)}</span>${src(1)}` : "")}${fact("Not on display", loose.map(t => `<span class="loose">${sexIcon(t.male)} ${medalScore(t)}</span>`).join(""))}${fact("Habitat", text(d.habitat))}${fact("Behaviour", text(d.temper))}${fact("Senses", text(d.senses))}${fact("Groups", text(d.group))}${fact("Equipment", text(d.gear))}${fact("Home", Object.values(ZONE_DATA).some(z => z.homes?.[k]) ? "Burrow" + src(1) : "")}${fact("Maps", maps + src(3))}</dl>
  ${layer("hours") && schedulesOf(k) ? `<h3>Daily schedule${src(1)}</h3>${schedulesOf(k)}` : ""}
  ${d.check ? `<h3>Harvest check${src(4)}<span class="aside">Fail one and the medal is one lower</span></h3>${checkNeeds(k)}` : ""}
  <h3>Furs, ${wild[0]} of ${wild[1]} found${src(1)}</h3><table><thead><tr><th>Fur</th>${same ? "<th>Chance</th>" : `<th>${icon("male")} Male</th><th>${icon("female")} Female</th>`}<th>Rarity</th><th>Found</th></tr></thead><tbody>${odds.map(r => `<tr><td>${furName(r.name)}</td>${(same ? [1] : [1, 2]).map(x => `<td class="n">${percent(r.p[x])}</td>`).join("")}<td><span class="chip r${r.rarity}">${RARITY[r.rarity] || ""}</span></td><td>${g?.furs.get(r.name) ? `<span class="found">✓ ${g.furs.get(r.name)}</span>` : fromMaps(elsewhere?.furs.get(r.name))}${cupFurs.has(r.name) ? FUR_CUP : ""}</td></tr>`).join("")}</tbody></table>
  <p><small style="white-space:normal">The colour dots are a guide based on each fur's name. Striped means the name gives no colour.</small></p>
  ${great ? `<h3>Great One only, ${greatCount(k, g).join(" of ")} found${src(1)}</h3><div class="chips">${great}</div>` : ""}${special ? `<h3>Special${src(1)}</h3><div class="chips">${special}</div><p class="soft">The game gives no chance for this in the normal mix.</p>` : ""}${EDITION.online ? "" : `
  <h3>Sources</h3><ol><li>Your installed game, build ${esc(GAME_BUILD)}: <code>global/global_animal_types.bl</code>. Chances are worked out from it: a fur's weight divided by the total for that sex, without Great One furs.</li><li>The same game's codex: <code>codex_data.bin</code>, <code>string_ids.stringlookup</code> (texts and fur names) and <code>textures/ui/wildlife</code> (picture).</li><li>This page's own map list.</li><li>The same game: organs from <code>animal_internal_organs.bin</code>, the other rules from its codex page "Harvest check". Which birds must be flying isn't in there: that comes from <a href="https://steamcommunity.com/app/518790/discussions/0/4029096934198038533" target="_blank" rel="noopener noreferrer">players</a>.</li></ol>`}</div>`;
}
// What an animal needs to pass the harvest check. The game only says that "certain birds" must be flying, not which: these are what players report.
const FLYING = { pheasant: 1, northern_bobwhite_quail: 1, stubble_quail: 1, rock_ptarmigan: 1, willow_ptarmigan: 1, eurasian_woodcock: 1, wild_turkey: 0, rio_grande_turkey: 0, eastern_wild_turkey: 0, black_grouse: 0, western_capercaillie: 0 };
const isBird = k => DETAILS[k]?.check?.[1].length === 0 && !/rabbit|hare/.test(k);
function checkNeeds(k) {
  const [skull, vital] = DETAILS[k]?.check || [0, []], NAMES = ["brain", "heart", "neck", "lungs", "liver", "stomach", "neck"], hit = [...new Set(vital.filter(v => v || !skull).map(v => NAMES[v]))].sort((a, b) => ["heart", "lungs", "liver", "neck", "brain", "stomach"].indexOf(a) - ["heart", "lungs", "liver", "neck", "brain", "stomach"].indexOf(b));
  const organ = (n, cls = "", sex = "") => `<span class="organ${cls}">${n[0].toUpperCase() + n.slice(1)}${sex}</span>`, cell = (lab, val, cls = "") => `<span class="cell2${cls}"><span class="lab">${lab}</span><span class="val">${val}</span></span>`;
  const aim = hit.length ? hit.map(n => organ(n)).join("") + (skull === 1 ? organ("brain", "", " " + icon("female", "females only")) : "") : "Anywhere";
  return `<span class="needs">${cell("Ammo", "Class " + SPECIES[k].cls)}${cell("Hits", "2 at most")}${cell(hit.length ? "Hit one of these" : "Aim", aim, " wide")}${skull ? cell("Don't hit", organ("skull", " no", skull === 1 ? " " + icon("male", "males only") : "")) : ""}${isBird(k) ? cell("In flight", FLYING[k] === 1 ? 'Required <span class="who">players say</span>' : FLYING[k] === 0 ? 'Not needed <span class="who">players say</span>' : 'Safest <span class="who">the game doesn\'t say</span>') : ""}</span>`;
}
// Where a trophy is, in words: "Layton Lake Trophy Cabin, wall L".
const hallOf = id => (db.trophies?.halls || []).find(h => h.id === id), plainHall = h => h.name || (LODGES[h.type] ? LODGES[h.type][0] : "Lodge " + h.id);
// The player's own name for it, else the lodge's. One can have the same lodge several times: those get a number, in the order they were bought.
function hallName(h) { if (!h) return ""; const same = h.none ? [] : (db.trophies?.halls || []).filter(x => plainHall(x) === plainHall(h)).sort((a, b) => a.id - b.id); return plainHall(h) + (same.length > 1 ? " " + (same.findIndex(x => x.id === h.id) + 1) : ""); }
function slotOf(t) { const h = hallOf(t.hall), s = h && LODGES[h.type]?.[1].find(s => s[0] === t.slot); return s ? `${["Wall", "Floor", "Gun rack"][s[1]]} <b>${s[2] === "C" ? "crossbow" : s[2]}</b>` : `Slot <b>${t.slot}</b>`; }
const savedOf = (k, on = "all") => db.trophies ? [...db.trophies.list.filter(t => !t.hall), ...db.trophies.saved].filter(t => killSpecies(t) === k && (on === "all" || !db.perMap || t.map === +on)).length : 0; // harvests kept for a trophy, and trophies in storage
// The row of a trophy in the Trophies tab: the lodge and the slot, or its place among the stored ones.
const trophyKey = t => t.hall ? t.hall + ":" + t.slot : "store:" + [...db.trophies.list, ...db.trophies.mounts].filter(x => !x.hall).indexOf(t.mount || t);
const trophySpot = t => t.hall ? `<b>${esc(hallName(hallOf(t.hall)))}</b> ${slotOf(t)}` : "In storage";
// From an animal's details or a harvest in the history to the same thing on the Map tab.
function showOnMap(m, sp = "", kill) {
  $("info").close(); goTo("zones"); map = String(m); delete kept[m]; if (kill && !layer("kills")) { db.layers = { ...db.layers, kills: true }; save(); }
  Object.assign(zone, { ...NO_ZONE, sp, view: null, on: m, pick: null }); render(); if (kill) pickOnMap(["k:" + kill], true); scrollTo(0, 0); poll();
}
// The player's collection of a species, wherever an animal is on screen: a bar with a small picture, and a pop-up with the rest.
// who: the living animals being looked at. news() says what they'd add. Harvests of the chosen run count, and of the map if each counts on its own, like on the Collection screen.
// What one animal would add: 1 a new species, 2 a first medal of its kind, 4 a new fur, 8 a better score, or the first one. Called for thousands of them, so the collection is only counted again when it changed.
let mineNow = {};
function mineGot(on) {
  const now = [db.kills, db.kills.length, db.run, db.savedAt, db.perMap]; if (!mineNow.key || now.some((x, i) => x !== mineNow.key[i])) mineNow = { key: now, got: {} };
  return mineNow.got[on] ??= progress(on).got;
}
function gains(k, a, on = countsFor()) {
  const g = mineGot(on).get(k), n = Array.isArray(a.fur) ? a.fur[0] : a.fur; // without any harvest of that species, its medal, fur and score are all new too
  return (g ? 0 : 1) | (!g?.medals[a.tier] && goalsOf(k).includes(a.tier) ? 2 : 0) | (n != null && !g?.furs.has(n) ? 4 : 0) | (a.score > (g?.score || 0) ? 8 : 0);
}
const NEW = { mine: ["Anything new", 15], newsp: ["Never harvested", 1], newmedal: ["New medal", 2], newfur: ["New fur", 4], newbest: ["Better score", 8] };
for (const [k, [name, bit]] of Object.entries(NEW)) HAS[k] = [name, (x, g) => g.animals.some(a => gains(g.sp, a) & bit)];
const newOnes = keys => keys.map(k => [k, NEW[k][0]]), newLists = [["For my collection", newOnes(Object.keys(NEW))]];
const plainHas = () => Object.entries(HAS).filter(([k]) => !NEW[k]).map(([k, [name]]) => [k, name]), pickMine = () => pick("mine", "What it would add to my collection", [["", "My collection"], ...newOnes(Object.keys(NEW))]);
// These filters put the nearest first, and give the old order back when they're switched off.
let sortsWas = null;
function nearestFirst(on) {
  if (on && !sortsWas && origin(zoneMap())) { sortsWas = [sorts.spoil, sorts.herd]; sorts.spoil = { by: "dist", up: true }; sorts.herd = { by: "dist", up: true }; }
  else if (!on && sortsWas) { if (sorts.spoil.by === "dist") sorts.spoil = sortsWas[0]; if (sorts.herd.by === "dist") sorts.herd = sortsWas[1]; sortsWas = null; }
}
function news(k, who = []) {
  const g = mineGot(countsFor()).get(k); if (!who.length) return []; if (!g) return ['<span class="chip r2">New species</span>'];
  const tiers = goalsOf(k).filter(t => !g.medals[t] && who.some(a => a.tier === t)), all = new Set([...wildFurs(k), ...greatFurs(k)]), furs = new Map(who.filter(a => a.fur && all.has(a.fur[0]) && !g.furs.has(a.fur[0])).map(a => [a.fur[0], a.great ? 4 : a.fur[3]])), top = Math.max(...who.map(a => a.score || 0));
  return [...tiers.map(t => `<span class="chip m-${t}">${medalIcon(t)} First ${TIER_NAME[t]}</span>`), ...[...furs].sort((a, b) => b[1] - a[1]).map(([n, r]) => `<span class="chip r${r}">${furDot(FUR_NAMES[n])}New fur: ${esc(FUR_NAMES[n])}</span>`), ...(top > (g.score || 0) ? [`<span class="chip r1">${g.score ? `${top.toFixed(1)} beats your best ${g.score.toFixed(1)}` : `First score: ${top.toFixed(1)}`}</span>`] : [])];
}
const NEW_SHOWN = 4; // the bar stays small, the pop-up has them all
function collBar(k, who = [], key = "") {
  if (!SPECIES[k]) return ""; const on = countsFor(), g = mineGot(on).get(k), add = news(k, who), [furs, all] = furCount(k, g), here = on === "all" ? "" : " here";
  return `<button class="coll" data-coll="${k}" data-who="${esc(key)}" title="Your collection of this animal">${pic(k) ? `<img src="${pic(k)}" alt="" width="84" height="42">` : ""}<span><span class="facts">${g ? `<span><b>${g.n}</b> harvested${here}</span><span>${medalScore(g.best)}</span>${all ? `<span>Furs <b>${furs}</b>/${all}</span>` : ""}` : `<span>Not harvested${here} yet</span>${here && fromMaps(harvestedOn(k).any)}`}</span>${add.length ? `<span class="chips">${add.slice(0, NEW_SHOWN).join("")}${add.length > NEW_SHOWN ? `<span class="soft">and ${add.length - NEW_SHOWN} more</span>` : ""}</span>` : ""}</span></button>`;
}
const collWho = key => { const h = herds[zoneMap()]; if (!key || !h) return []; const g = h.groups.find(g => g.key === key); return g ? g.animals : h.animals.filter(a => a.key === key).slice(0, 1); };
function collectionOf(k, key) {
  const on = countsFor(), g = mineGot(on).get(k), elsewhere = on === "all" ? null : harvestedOn(k), who = collWho(key), add = news(k, who), [furs, all] = furCount(k, g), [great, allGreat] = greatCount(k, g);
  const furList = set => [...set].map(n => `<span class="chip ${g?.furs.has(n) ? "r1" : "off"}">${furName(n)}${g?.furs.has(n) ? " ✓" : fromMaps(elsewhere?.furs.get(n))}${cupFurs.has(n) ? FUR_CUP : ""}</span>`).join(""), cups = trophiesOf(k, on), cupFurs = trophyFurs(k, on);
  return `<button class="x" data-act="uncoll" aria-label="Close">✕</button>${pic(k) ? `<img src="${pic(k)}" alt="${esc(spName(k))}" width="480" height="240">` : ""}<div class="in"><h3>${esc(spName(k))}</h3>${onlyHere(on)}
  <p class="facts">${g ? `<span><b>${g.n}</b> harvested</span><span>${sexes(g)}</span>${g.score ? `<span>Best <b>${g.score.toFixed(1)}</b></span>` : ""}${g.weight ? `<span>Heaviest <b>${g.weight.toFixed(1)}</b> kg</span>` : ""}` : "<span>Not harvested yet</span>"}</p>
  ${add.length ? `<h4>${who.length > 1 ? "This group would add" : "This one would add"}</h4><div class="chips">${add.join("")}</div>` : who.length && g ? `<p class="soft">${who.length > 1 ? "This group has" : "This one has"} nothing you don't have yet.</p>` : ""}
  ${layer("hours") && scheduleOf(k, zoneMap()).length ? `<h4>Daily schedule <span class="n">${esc(MAPS[zoneMap()].name)}</span></h4>${dayList(scheduleOf(k, zoneMap()), null)}` : ""}${cupLine(cups, 4)}${DETAILS[k]?.spot ? `<h4>Trophy size</h4><p class="facts">${spotFacts(k)}${savedOf(k, on) ? `<span><b>${savedOf(k, on)}</b> not on display</span>` : ""}</p>` : ""}${DETAILS[k]?.check ? `<h4>Harvest check</h4>${checkNeeds(k)}` : ""}
  <h4>Medals</h4><div class="chips">${medalChips(k, g)}</div>
  ${all ? `<h4>Furs <span class="n">${furs}/${all}</span></h4><div class="chips">${furList(wildFurs(k))}</div>` : ""}${allGreat ? `<h4>Great One furs <span class="n">${great}/${allGreat}</span></h4><div class="chips">${furList(greatFurs(k))}</div>` : ""}
  <p><button data-animal="${k}">All details</button></p></div>`;
}
let collShut = { key: "", at: 0 }; // a second click on the same bar closes the pop-up, instead of opening it again
function openColl(b) {
  const e = $("cpop"), key = b.dataset.coll + b.dataset.who; if (collShut.key === key && performance.now() - collShut.at < 400) return; e.dataset.key = key;
  e.innerHTML = collectionOf(b.dataset.coll, b.dataset.who); e.showPopover(); const r = b.getBoundingClientRect(), w = e.offsetWidth, below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 320 && above > below; e.style.maxHeight = Math.max(200, Math.min(620, up ? above : below)) + "px";
  e.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + "px"; e.style.top = Math.max(8, up ? r.top - e.offsetHeight - 6 : Math.min(r.bottom + 6, innerHeight - e.offsetHeight - 8)) + "px"; e.scrollTop = 0;
}
$("cpop").addEventListener("toggle", e => { if (e.newState === "closed") collShut = { key: $("cpop").dataset.key, at: performance.now() }; });
addEventListener("keydown", e => { if (e.key === "Escape" && $("cpop").matches(":popover-open")) { e.preventDefault(); e.stopImmediatePropagation(); $("cpop").hidePopover(); } }, true); // only this pop-up, not what's under it
function openInfo(k) { const d = $("info"); d.innerHTML = animalInfo(k, countsFor()); d.showModal(); d.scrollTop = 0; }
$("view").addEventListener("scroll", e => { if (e.target.matches?.("#zpop .in")) popTop = e.target.scrollTop; else if ($("fnew") && e.target.id === "zlist" && e.target.scrollTop < 5) { feed.seen = feed.id; $("fnew").remove(); } }, true);
addEventListener("keydown", e => { if (e.key === "Escape" && $("zpop")?.firstChild) closePop(); });
$("view").addEventListener("toggle", e => { if (e.target.matches?.("details[data-quest]")) questOpen.set(e.target.dataset.quest, e.target.open); if (e.target.matches?.("details.session")) sessOpen.set(+e.target.dataset.start, e.target.open); }, true);
$("info").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
