/* =====================================================================
   TURNING SAVE DATA INTO KILLS
   ===================================================================== */
let gameAt = 0, loads = []; // when the game was started, and the map loads the folder still shows, as [time, map]
let mapAt = 0, lookedAt = 0, mapSign = 0; // when the current map was loaded, when the page last looked, and the first save since a session started on a map loaded before it
let currentMap = null, fresh = [], touched = false; // fresh: kills to announce, touched: stored kills that gained details
// Seconds between a log entry and a lodge entry if they look like the same harvest, otherwise Infinity.
// When unsure it says no: a kill shown twice can be removed by hand, but a wrongly merged one is lost.
function gapIfSame(log, lodge) {
  const late = log.time - lodge.time, gap = Math.abs(late);
  const a = log.score || 0, b = lodge.score || 0, diff = Math.abs(a - b), furA = furOf(log)?.[0], furB = furOf(lodge)?.[0], bothFurs = furA != null && furB != null;
  if (diff >= 0.5 || (bothFurs && furA !== furB)) return Infinity;
  // The log is written when the harvest screen closes, 2 to 41 seconds after the lodge's time in real saves.
  // Equal scores or equal furs are good evidence. A score of 0 (many females) isn't, and then nobody harvests two animals in 10 seconds.
  return gap <= ((a && b && diff < 0.01) || (bothFurs && late > -3) ? 120 : 10) ? gap : Infinity;
}
const speciesOf = id => BY_ID[id] || (SPECIES[db.aliases[id]] ? db.aliases[id] : null);
const killSpecies = k => SPECIES[k.sp] ? k.sp : speciesOf(k.gid);
const mapsWith = sp => Object.keys(MAPS).map(Number).filter(m => MAPS[m].species.includes(sp));

function guessMap(sp, time) {
  const all = mapsWith(sp);
  if (all.length === 1) return { map: all[0], sure: true };
  const fresh = Math.abs(Date.now() / 1000 - time) < 15 * 60;
  if (all.includes(currentMap)) return { map: currentMap, sure: fresh };
  const mine = all.filter(m => db.owned.includes(m));
  return { map: mine[0] ?? all[0] ?? currentMap, sure: false };
}
function addKill(k) {
  if (furOf(k)?.[4]) k.tier = "greatone"; // only Great Ones have these furs, and not all of their names say so
  const known = db.kills.find(x => x.id === k.id || x.twin === k.id);
  if (known) { // older entries were stored without their fur number, or without their place
    if (k.at && !known.at && known.map === k.map) { known.at = k.at; touched = true; }
    if (k.vi != null && known.vi == null) { known.vi = k.vi; touched = true; }
    if (k.chk != null && known.chk == null) { known.chk = k.chk; touched = true; }
    if (k.sure && !known.sure) { known.map = k.map; known.sure = true; touched = true; } // the map was a guess until now
    return false;
  }
  if (db.removed.includes(k.id)) return false;
  // The same animal can be in both files: keep one entry and the richer details.
  let twin = null, best = Infinity;
  for (const x of db.kills) {
    if (x.src === k.src || x.src === "manual" || k.src === "manual" || x.twin || !x.gid || !k.gid || speciesOf(x.gid) !== speciesOf(k.gid)) continue;
    const gap = k.src === "lodge" ? gapIfSame(x, k) : gapIfSame(k, x);
    if (gap < best) { best = gap; twin = x; }
  }
  if (twin) {
    const lodge = k.src === "lodge" ? k : twin, log = k.src === "lodge" ? twin : k;
    Object.assign(twin, { ...log, ...lodge, id: twin.id, fur: log.fur || lodge.fur, twin: k.id });
    if (log.tier === "greatone" || furOf(twin)?.[4]) twin.tier = "greatone";
    db.removed.push(k.id); return true;
  }
  db.kills.push(k); if (k.src !== "manual") fresh.push(k);
  return true;
}
// The fur of a kill, as its entry in DETAILS. The log names the fur, the lodge only has a number (vi).
const FUR_AT = new Map(FUR_IDS.map((id, i) => [id, i])), FUR_TEXT = {};
for (const [id, name] of Object.entries(FURS)) FUR_TEXT[name] ??= FUR_AT.get(+id);
function furOf(k) {
  const furs = DETAILS[killSpecies(k)]?.furs || [], fits = f => k.male == null || !f[1] || f[1] === (k.male ? 1 : 2);
  const name = FUR_AT.get(k.fh) ?? FUR_TEXT[k.fur];
  if (name != null) return furs.find(f => f[0] === name && fits(f)) || furs.find(f => f[0] === name) || [name, 0, 0, 0, 0];
  return k.vi == null ? null : furs.find(f => f[5] === k.vi && fits(f)) || null;
}
function fromLog(root) {
  let n = 0;
  for (const e of root.HarvestHistory || []) {
    const sp = speciesOf(e.SpeciesName), fur = FURS[e.VariationName] || "";
    const g = REGIONS[e.RegionName] != null ? { map: REGIONS[e.RegionName], sure: true } : guessMap(sp, e.Timestamp); // the log names the area
    n += addKill({ id: `log-${e.Timestamp}-${e.SpeciesName}-${(+e.Score || 0).toFixed(2)}`, gid: e.SpeciesName, src: "log", time: e.Timestamp, map: g.map, sure: g.sure,
      tier: /great one/i.test(fur) ? "greatone" : GAME_TIERS[e.TrophyScore] || "none", score: e.Score, fur, fh: e.VariationName });
  }
  return n;
}
// An animal in the lodge file, whether it's saved, mounted or the last one harvested.
const harvestOf = o => ({ id: `lodge-${o.HarvestedAt}-${o.Type}`, gid: o.Type, time: o.HarvestedAt, map: o.HarvestReserve, male: !!o.IsMale, vi: o.VariationIndex, tier: o.FeatureModifiers?.Flags & 1 ? "greatone" : GAME_TIERS[o.ScoreRank] || "none", score: o.TrophyScore, weight: o.Weight });
function fromLodge(root) {
  let n = 0;
  const visit = o => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(visit);
    if (!("HarvestedAt" in o)) return Object.values(o).forEach(visit);
    if (!o.HarvestedAt || !o.Type) return;
    const hit = (o.ProjectileHitInfo || [])[0] || {}, spot = o.HarvestMapPosition, corner = ZONE_DATA[o.HarvestReserve]?.corner; // the spot is a part of the 8192 m wide reserve
    checkFur(o, speciesOf(o.Type));
    n += addKill({ ...harvestOf(o), src: "lodge", map: MAPS[o.HarvestReserve] ? o.HarvestReserve : guessMap(speciesOf(o.Type), o.HarvestedAt).map, sure: !!MAPS[o.HarvestReserve], dist: hit.ShotDistance, ...(o.IntegrityCheckResult != null && { chk: o.IntegrityCheckResult }), ...(corner && spot && (spot.X || spot.Y) && { at: [Math.round(corner[0] + spot.X * 8192), Math.round(corner[1] + spot.Y * 8192)] }) });
  };
  visit(root.TrophyAnimals); visit(root.TrophyHybrids); return n; // the animals of a mount are harvests too
}
// The harvest check of a kill (chk), as bits: 1 hit more than twice, 2 the trophy organ was hit, 8 no vital organ was hit. Seen on real harvests. 0 is passed. The other bits stay without a reason until one is seen.
const CHECK_BITS = [[1, "More than 2 hits"], [2, "Trophy organ hit"], [8, "No vital organ hit"]];
const checkCell = k => k.chk == null ? "" : k.chk === 0 ? '<span class="ck ok" title="Harvest check passed">✓</span>' : `<span class="ck bad" title="Harvest check failed: the medal is one lower">✕ <span class="soft">${CHECK_BITS.filter(([b]) => k.chk & b).map(([, t]) => t).join(", ") || "Failed"}</span></span>`;

// Trophies: animals the player had mounted, on display in a lodge or in storage, and mounts of several animals. saved: harvests kept for it but not mounted yet.
function fromTrophies(root) {
  const beast = a => a?.HarvestedAt && a.Type ? harvestOf(a) : null;
  const text = b => { b = (b || []).slice(0, (b || []).indexOf(0) < 0 ? undefined : b.indexOf(0)); try { return new TextDecoder().decode(Uint8Array.from(b, x => x & 255)).trim(); } catch { return ""; } };
  const halls = (root.TrophyLodges?.Lodges || []).map(l => ({ id: l.Id, type: l.Type, name: text(l.NewName) })), ids = new Set(halls.map(h => h.id)), slots = [];
  for (const c of root.TrophyLodgesData_Memory?.ChainMemory || []) for (const s of c.Value?.Slots || []) slots.push({ hall: c.Key, slot: s.Id, one: beast(s.TrophyAnimal), many: s.TrophyHybrid?.TrophyAnimals?.length ? s.TrophyHybrid : null, gun: s.TrophyWeapon?.WeaponHash || 0 });
  const place = (e, hit) => { const s = slots.find(hit); return ids.has(e.LodgeId) && e.SlotId ? { hall: e.LodgeId, slot: e.SlotId } : s ? { hall: s.hall, slot: s.slot } : {}; }, list = [], mounts = [], key = h => (h?.TrophyAnimals || []).map(a => a.HarvestedAt).join();
  for (const e of root.TrophyAnimals?.Trophies || []) { const a = beast(e.TrophyAnimal); if (a) list.push({ ...a, ...place(e, s => s.one?.id === a.id) }); }
  for (const s of slots) if (s.one && !list.some(t => t.id === s.one.id)) list.push({ ...s.one, hall: s.hall, slot: s.slot });
  const mount = (h, at) => ({ name: h.Name, animals: h.TrophyAnimals.map(beast).filter(Boolean), key: key(h), ...at });
  for (const e of root.TrophyHybrids?.Trophies || []) if (e.TrophyHybrid?.TrophyAnimals?.length) mounts.push({ ...mount(e.TrophyHybrid, place(e, s => s.many && key(s.many) === key(e.TrophyHybrid))), type: e.TypeId });
  for (const s of slots) if (s.many && !mounts.some(t => t.key === key(s.many))) mounts.push(mount(s.many, { hall: s.hall, slot: s.slot }));
  const out = { halls, list, mounts, saved: (root.TrophyAnimals?.SavedHarvests || []).map(beast).filter(Boolean) }; const guns = slots.filter(s => s.gun && !s.one && !s.many).map(({ hall, slot, gun }) => ({ hall, slot, gun })); if (guns.length) out.guns = guns;
  if (JSON.stringify(out) === JSON.stringify(db.trophies)) return false; db.trophies = out; return true;
}
// Everything mounted, those in a mount of several animals too.
const mounted = () => [...(db.trophies?.list || []), ...(db.trophies?.mounts || []).flatMap(m => m.animals.map(a => ({ ...a, hall: m.hall, slot: m.slot, mount: m })))];
// on: the map on screen. It only matters when each map counts on its own (db.perMap).
const trophiesOf = (sp, on = "all") => mounted().filter(t => killSpecies(t) === sp && (on === "all" || !db.perMap || t.map === +on)), trophyFurs = (sp, on) => new Set(trophiesOf(sp, on).map(t => furOf({ ...t, sp })?.[0]).filter(n => n != null));

// Need zones: only the ones the player has found, because that's all this file holds.
// db.zones has, per map, the current list and what recently disappeared from it. seen is 0 for zones that were there from the start, null when nobody knows.
let clock = null, clockMoved = false; // the game's hour when it last saved
const zoneKey = z => `${z.id}:${z.gid}:${z.type}:${z.from}`;
function fromZones(root) {
  const shift = m => ZONE_DATA[m]?.offset || [0, 0]; // from the game's world position to metres on the map picture
  const now = Math.floor(Date.now() / 1000), before = JSON.stringify(db.zones || null), first = !db.zones, old = db.zones || {}, out = {};
  const found = Object.fromEntries((root.NZData || []).map(r => [r.ReserveId, r.NeedZoneData || []]));
  for (const m of new Set([...Object.keys(found), ...Object.keys(old)])) {
    if (!MAPS[m]) continue;
    const was = old[m] || { list: [], gone: [] }, byKey = new Map(was.list.map(z => [zoneKey(z), z])), list = [], keys = new Set();
    for (const n of found[m] || []) {
      const z = { id: n.NeedZoneId, gid: n.AnimalTypeLocalizationName, type: n.NeedType, from: n.NeedZoneStartTimeHours, to: n.NeedZoneEndTimeHours, x: Math.round(n.Position.X + shift(m)[0]), z: Math.round(n.Position.Z + shift(m)[1]) }, k = zoneKey(z);
      if (!keys.has(k)) { keys.add(k); list.push({ ...z, seen: byKey.has(k) ? byKey.get(k).seen ?? null : first ? 0 : now }); }
    }
    const lost = was.list.filter(z => !keys.has(zoneKey(z))), otherSave = lost.length > 3 && lost.length > was.list.length / 2; // most of them at once: another save was loaded
    const gone = otherSave ? [] : [...lost.map(z => ({ ...z, gone: now })), ...was.gone].filter(z => !keys.has(zoneKey(z)) && now - z.gone < 7 * 86400).slice(0, 20);
    if (list.length || gone.length) out[m] = { list, gone };
    if (!first && !otherSave) feedZones(m, list.filter(z => !byKey.has(zoneKey(z))), lost);
  }
  db.zones = out; return JSON.stringify(out) !== before;
}

// The icons on the player's own map in the game: 0 is a question mark, 1 is known, 2 is visited (see beenTo() for boats). db.icons has them per map, by the upper half of their id.
// All maps at the first look and on the Map tab, where the map list counts them. Otherwise only the map being played.
const iconFiles = (all = firstRead || tab === "zones") => (all ? Object.keys(MAPS) : [currentMap]).filter(m => MAPS[m]).map(m => `found_icons_${m}`);
// Missions: the ones being done (with their steps) and the ones finished, per map. A mission that isn't in here is still locked, or its map hasn't been played.
const QUEST_FILE = "missions_missiondata_adf";
function fromMissions(root) {
  const out = {};
  for (const c of root.Campaigns_Memory?.ChainMemory || []) {
    const known = new Set((MISSIONS[c.Key] || []).map(q => q[0])), its = {}; if (!known.size) continue;
    for (const q of c.Value?.Children || []) if (known.has(q.Id)) { if (q.CompletionState === 4) its[q.Id] = 1; else if (q.CompletionState === 2) its[q.Id] = Object.fromEntries((q.Children || []).filter(s => s.CompletionState).map(s => [s.Id, [s.CompletionsDone, s.CompletionState]])); }
    out[c.Key] = its;
  }
  if (JSON.stringify(out) === JSON.stringify(db.missions)) return false; if (db.missions) questSteps(db.missions, out); db.missions = out; return true;
}
// What moved since the last look, for the session: [map, mission, flags, steps finished, the step that's being counted, its count]. Flags: 1 started, 2 done.
let questNews = [];
function questSteps(was, now) {
  for (const m in now) {
    const a = was[m] || {}, b = now[m]; if (Object.keys(a).some(id => a[id] === 1 && b[id] !== 1)) continue; // a finished mission is open again: another save was loaded
    for (const [id, , , , , , , steps] of MISSIONS[m]) {
      const x = a[id], y = b[id]; if (!y || x === 1) continue; const ok = (q, s) => q === 1 || q?.[s]?.[1] === 4, finished = steps.filter(([s, , , how]) => ok(y, s) && !ok(x, s) && !(y === 1 && how & 1)).length;
      const counted = y === 1 ? null : steps.find(([s, , need]) => need > 1 && y[s]?.[1] === 2 && y[s][0] > (x?.[s]?.[0] || 0)), flags = (x ? 0 : 1) + (y === 1 ? 2 : 0);
      if (flags || finished || counted) questNews.push([+m, id, flags, finished, ...(counted ? [counted[0], y[counted[0]][0]] : [])]);
    }
  }
}
// Files the game writes while someone just walks around: the uncovered map, statistics, missions and so on. Here only their time is looked at.
const signFiles = () => ["statistics_adf", QUEST_FILE, "regions_adf", "achievements_adf", ...(MAPS[currentMap] ? [`adf_fog_of_war_data_faster_${currentMap}`] : [])];
const START_FILE = "health_component_manager_adf"; // written a few seconds after the game starts, and not again until the next time
let finds = []; // places found or visited just now, as [map, id, state], until sessionTick() gives them to a session
// Spots packed as 18 bits each: the column and row on a grid of 16 m. limit: only the first ones.
function unpackCells([n, text], [cx, cz], limit = n) {
  const b = bytesOf(text);
  return Array.from({ length: Math.min(n, limit) }, (_, i) => { const at = i * 18, p = at >> 3, v = (b[p] | b[p + 1] << 8 | (b[p + 2] || 0) << 16) >> (at & 7) & 0x3FFFF; return [cx + 16 * (v & 511), cz + 16 * (v >> 9)]; });
}
// old: written before the game was last started, so what's new in it is from an earlier session.
function fromIcons(m, root, old = false) {
  const out = Object.fromEntries((root.IconData || []).map(i => [Math.floor(i.Id / 2 ** 32), i.State])), was = db.icons?.[m]; if (JSON.stringify(out) === JSON.stringify(was)) return false;
  if (was && !old) for (const [id, s] of Object.entries(out)) if (s > (was[id] ?? 0)) finds.push([m, +id, s]); // new since the last look
  db.icons = { ...db.icons, [m]: out }; return true;
}
// What the player put down: tents, stands, blinds, feeders, decoys and callers, on all maps. Items the game sends back to the storage aren't on a map any more, so those are left out.
const BUILT_FILE = "worlditemsdata_adf";
function fromBuilt(root) {
  const out = []; for (const i of root.WorldItems || []) {
    if (!MAPS[i.ReserveId] || !i.Position) continue; const [dx, dz] = ZONE_DATA[i.ReserveId]?.offset || [0, 0], b = i.BaitSiteData?.[0];
    out.push({ m: i.ReserveId, h: i.EquipmentHash >>> 0, x: Math.round(i.Position.X + dx), z: Math.round(i.Position.Z + dz), ...(b && { bait: b.BaitTypeHash >>> 0, left: b.BaitAmountLeft, ...(b.IsDestroyed && { broken: 1 }) }) });
  }
  if (JSON.stringify(out) === JSON.stringify(db.built || [])) return false; db.built = out; return true;
}
// The antler sheds and artifacts the player picked up and the challenge circles they hit, on all maps, by the upper half of their id. The file lists much more, such as opened outposts: the map's own icons have those. A few exist twice in the game, so either number counts.
const GOT_FILE = "collectibles_adf";
function fromCollected(root) {
  const all = new Set((root.Collectables || []).map(i => Math.floor(i / 2 ** 32))), out = [], now = [], had = new Set(db.got);
  for (const m in PLACES) for (const [id, kind, , , , twin] of PLACES[m]) if (isItem(kind) && (all.has(id) || all.has(twin))) { out.push(id); if (!had.has(id)) now.push([+m, id, 2]); }
  if (db.got && JSON.stringify(out) === JSON.stringify(db.got)) return false;
  if (db.got) finds.push(...now); db.got = out; return true;
}

// Spoilers: every animal alive on a map. Only read when the player turned spoilers on and is looking at them.
// Kept in memory only, never in the history. me: where the player was on each map when the game last saved.
const herds = {}, me = {};
// Hunting pressure: the game shows it on its own map, so it isn't a spoiler. It sits in the same file as the animals.
// With spoilers off, only the pressure is kept from that file. The grid is 256 x 256 cells of 32 m from the map's corner.
// A fresh kill adds 50, every later kill takes 5 off the older spots. The levels are the game's own, with the names its map shows: from what value on, name, what the zones in it are.
const pressures = {}, PRESSURE = [[1, "Low pressure"], [49, "Mid pressure"], [100, "High pressure"], [150, "Dead Zone"]], DEAD = 4;
const pressureOn = () => db.pressure !== false;
function setPressure(m, grid) { if (Array.isArray(grid) && grid.length === 65536 && ZONE_DATA[m]) pressures[m] = { grid: Uint16Array.from(grid), svg: null, top: pressureLevel(grid.reduce((a, b) => Math.max(a, b), 0)) }; }
const pressureLevel = v => PRESSURE.filter(l => v >= l[0]).length; // 0 for none, 4 for a Dead Zone
function pressureAt(m, x, z) { const p = pressures[m]; if (!p) return 0; const [cx, cz] = ZONE_DATA[m].corner, c = Math.floor((x - cx) / 32), r = Math.floor((z - cz) / 32); return c < 0 || r < 0 || c > 255 || r > 255 ? 0 : p.grid[r * 256 + c]; }
// The outline of all cells with at least this value: along their edges, with the corners rounded off. In metres.
function pressureShape(grid, least, [x, z]) {
  const next = new Map(), W = 257, is = (c, r) => c >= 0 && r >= 0 && c < 256 && r < 256 && grid[r * 256 + c] >= least, edge = (a, b) => next.has(a) ? next.get(a).push(b) : next.set(a, [b]); let out = "";
  grid.forEach((v, i) => { if (v < least) return; const c = i % 256, r = i >> 8, a = r * W + c; if (!is(c, r - 1)) edge(a, a + 1); if (!is(c + 1, r)) edge(a + 1, a + W + 1); if (!is(c, r + 1)) edge(a + W + 1, a + W); if (!is(c - 1, r)) edge(a + W, a); });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], text = p => `${Math.round(x + p[0] * 32)} ${Math.round(z + p[1] * 32)}`;
  for (const start of next.keys()) while (next.get(start).length) {
    let line = [], at = start; do { const to = next.get(at).pop(); line.push(mid([at % W, at / W | 0], [to % W, to / W | 0])); at = to; } while (at !== start);
    for (let i = 0; i < 2 && line.length > 8; i++) line = line.map((p, j) => mid(mid(line.at(j - 1), p), mid(p, line[(j + 1) % line.length]))); // evens out the steps of the cells
    out += "M" + text(mid(line.at(-1), line[0])) + line.map((p, i) => `Q${text(p)} ${text(mid(p, line[(i + 1) % line.length]))}`).join("") + "Z";
  }
  return out;
}
function pressureImage(m) {
  const p = pressures[m]; if (!pressureOn() || !p?.top) return "";
  return p.svg ??= `<g class="pressure">${PRESSURE.slice(0, p.top).map(([least, name], i) => `<path class="p${i + 1}" d="${pressureShape(p.grid, least, ZONE_DATA[m].corner)}"><title>${name}</title></path>`).join("")}</g>`;
}
// What the colours mean, on the map itself. Only when there's any pressure to see.
const pressureKey = m => pressureOn() && pressures[m]?.top ? `<p class="presskey">${PRESSURE.map(([, name], i) => `<span class="p${i + 1}">${name.replace(" pressure", "")}</span>`).join("")}</p>` : "";
const pressureChip = (m, z) => { const v = pressureOn() ? pressureAt(m, z.x, z.z) : 0, l = pressureLevel(v); return l ? ` <span class="chip press p${l}" title="${l === DEAD ? "Animals avoid this area" : `${v} of the ${PRESSURE[DEAD - 1][0]} that make a Dead Zone`}">${PRESSURE[l - 1][1]}</span>` : ""; };
const forgetHerds = () => { for (const k of Object.keys(seen)) if (/^animal_population_/.test(k)) delete seen[k]; for (const m in herds) { delete herds[m]; delete seen[`animal_population_${m}`]; } }; // so the file is read again next time
const MAP_TABS = ["zones", "missions", "spoilers", "feed"]; // screens that show one map
// The file with the animals and the hunting pressure of the map on screen, when something there needs it.
const herdFiles = () => (tab === "zones" || tab === "spoilers") && (pressureOn() || tab === "spoilers" && db.spoilers || layer("other") || layer("herds")) ? [`animal_population_${zoneMap()}`] : [];
// The game's own way of picking a fur: a dice roll from the animal's seed, walked through the fur weights. Gives the fur's number.
function rollFur(seed, male, rows, great) {
  const f = Math.fround, col = (great ? 2 : 0) + (male ? 1 : 2), roll = f((((Math.imul(seed, 214013) + 2531011) >>> 16) & 0x7fff) / 32768 * 100);
  let total = 0, sum = 0; for (const r of rows) total = f(total + r[col]);
  for (const r of rows) { if (r[col] > 0) sum = f(sum + f(f(r[col] / total) * 100)); if (sum > 0 && roll <= sum) return r[0]; }
  return -1;
}
function spawnFur(a, sp, great) {
  const index = rollFur(a.VisualVariationSeed, a.Gender === 1, FUR_ROLLS[sp] || [], great); return (DETAILS[sp]?.furs || []).find(f => f[5] === index) || null;
}
// Final score of antlered and horned animals, worked out the way the game does (selection 140881560, score 140876B00 in build 3412188).
// The game ignores the save's Score for them: the weight picks the antlers, and the seed decides the rest.
const antlerData = {}; // per species, unpacked when a map needs it
let ANTLERS = null, antlersComing = null; // data/antlers.js is big, so it's only loaded for spoilers: one request for everybody, and a new try after a failed one
const fetchAntlers = () => ANTLERS || (antlersComing ??= new Promise((ok, no) => { const s = document.createElement("script"); s.src = "page/data/antlers.js"; s.onload = ok; s.onerror = () => { antlersComing = null; s.remove(); no(new Error("antlers.js didn't load")); }; document.head.append(s); }));
async function loadAntlers(m) {
  await fetchAntlers();
  const f = Math.fround, floats = b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), files = {};
  for (const sp of new Set(Object.values(POPULATIONS[m] || {}))) {
    const d = ANTLERS.species[sp]; if (!d || antlerData[sp]) continue; const sets = [];
    for (const [id, go, sex, weight, name] of d[1]) {
      if (!files[name]) { const [measures, range, models, values, packed] = ANTLERS.files[name], all = floats(await inflate(bytesOf(packed))), v = floats(bytesOf(values)), size = 100 * measures.length; files[name] = { measures, range: range.map(f), models: models.map((model, i) => ({ model, value: v[i], frames: all.subarray(i * size, (i + 1) * size) })) }; }
      sets.push({ id, go, sex, weight, ...files[name] });
    }
    antlerData[sp] = { range: Object.fromEntries(Object.entries(d[0]).map(([k, v]) => [k, v.map(f)])), sets };
  }
}
// One draw of std::normal_distribution<float>(50, 15) from std::mt19937(seed).
function antlerPose(seed) {
  const f = Math.fround, mt = new Uint32Array(624); mt[0] = seed; for (let i = 1; i < 624; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ mt[i - 1] >>> 30) + i;
  let i = 0; const word = () => { const y = mt[i] & 0x80000000 | mt[i + 1] & 0x7fffffff; let x = mt[i + 397] ^ y >>> 1 ^ (y & 1 ? 0x9908b0df : 0); i++; x ^= x >>> 11; x ^= x << 7 & 0x9d2c5680; x ^= x << 15 & 0xefc60000; x ^= x >>> 18; return f(x >>> 0) / 4294967296; };
  for (;;) { const a = f(f(word() * 2) - 1), b = f(f(word() * 2) - 1), s = f(f(b * b) + f(a * a)); if (s >= 1 || !a || !b) continue; return f(f(f(Math.sqrt(f(f(f(Math.log(s)) * -2) / s))) * a) * 15) + 50; }
}
// {sides: [[model, pose], [model, pose]], score}, or null if this animal has no antlers to measure (then the save's Score is the final one).
function antlers(seed, gender, weight, flags, species) {
  const f = Math.fround, next = s => (Math.imul(s, 214013) + 2531011) >>> 0, bits = s => (s >>> 16) & 0x7fff, roll = s => bits(s) / 32768; if (!species || flags & ~3) return null;
  const range = species.range[(flags & 1) + "" + gender], sets = species.sets.filter(s => s.go === (flags & 1) && s.sex === gender); if (!range || !sets.length) return null;
  const [min, max, spread, uneven, wMin, wMax] = range, s1 = next(seed); let all = 0, set = sets[0]; for (const s of sets) all = f(all + s.weight);
  let r = f(roll(s1) * all); for (const s of sets) { if (r < s.weight) { set = s; break; } r = f(r - s.weight); }
  let lo = Infinity, hi = -Infinity; for (const s of sets) { const [a, b] = s.id === 1 ? [min, max] : s.range; if (a < b) { lo = Math.min(lo, a); hi = Math.max(hi, b); } }
  const want = f(f(f(f(f(f(weight) - wMin) / f(wMax - wMin)) * f(hi - lo)) + lo) * .5), models = set.models; let first = null, gap = Infinity; for (const m of models) { const x = Math.abs(f(want - m.value)); if (x < gap) { gap = x; first = m; } }
  const odd = roll(s1) <= uneven && !(flags & 2), sides = []; let pose = -1;
  for (let side = 0; side < 2; side++) {
    let m = first, s = s1;
    if (side && odd) { const reach = f(f(f(hi - lo) * .5) * spread), near = models.filter(m => f(m.value - reach) <= first.value && first.value <= f(m.value + reach)); s = next(s); m = near[bits(s) % near.length]; } // the other side may differ a little
    if (side && (pose <= 15 && pose >= 0 || pose >= 85 && pose <= 99)) { const a = next(s), n = Math.trunc(f(roll(a) * 15)); pose = roll(next(a)) >= .5 ? n : 99 - n; }
    else { pose = Math.floor(f(antlerPose(s) + .5)); if (pose < 0 || pose > 99) pose = 99; }
    sides.push([models.find(x => x.model === m.model), pose]); // the animal keeps only the number: one used twice gives the first
  }
  let score = 0; const n = set.measures.length;
  set.measures.forEach(([times, minusDifference], p) => { const v = sides.map(([m, k]) => m.frames[k * n + p]); let x = f(v[0] + v[1]); if (minusDifference) x = f(x - Math.abs(f(v[0] - v[1]))); score = f(score + f(x * times)); });
  return { sides: sides.map(([m, k]) => [m.model, k]), score };
}
// The game's online service can change furs and scores. What it last sent is in the save file "socialconfig". Nothing else in there is looked at.
let changedOnline = false; const oddFurs = new Set(); // oddFurs: harvests whose fur isn't the one this page expects
function readOverrides(bytes) {
  const text = new TextDecoder("latin1").decode(bytes), start = text.indexOf("{"); if (start < 0) return false; let depth = 0, quoted = false, end = -1;
  for (let i = start; i < text.length; i++) { const c = text[i]; if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === "{") depth++; else if (c === "}" && !--depth) { end = i + 1; break; } }
  let all; try { all = JSON.parse(text.slice(start, end)); } catch { return false; } const a = all.AnimalPopulationManagerTuning || {}; return !!(a.visual_variations_settings?.length || a.scoring_settings?.length || all.AdfOverrides?.files?.length);
}
function checkFur(o, sp) { // a harvest keeps the roll that chose its fur, in FurLengthMultiplier
  const roll = Math.round((o.FurLengthMultiplier - .6) / .8 * 32768); if (!(roll >= 0 && roll < 32768) || !FUR_ROLLS[sp]) return; const seed = Math.imul((roll << 16) - 2531011 | 0, 3115528533 | 0) >>> 0, id = `lodge-${o.HarvestedAt}-${o.Type}`;
  if (rollFur(seed, !!o.IsMale, FUR_ROLLS[sp], (o.FeatureModifiers?.Flags & 1) === 1) !== o.VariationIndex) oddFurs.add(id);
}
const onlineNote = () => changedOnline ? '<div class="strip"><span>The game\'s online service has changed furs or scores, so some here may be wrong until that ends.</span></div>' : oddFurs.size ? `<div class="strip"><span>${count(oddFurs.size, "harvest")} had another fur than this page expected. A game update may have changed them${EDITION.online ? ". This page has to catch up first" : ": run update_animal_details.py"}.</span></div>` : "";
function tierFor(sp, score) { const t = MEDALS[sp]; return !t || !(score > 0) ? "none" : score >= t[3] ? "diamond" : score >= t[2] ? "gold" : score >= t[1] ? "silver" : "bronze"; }
// Rabbits and badgers live in a burrow, always the same one for a group. The rabbits have no need zones at all, the badgers have both.
const BURROW = 4, burrowOf = (group, m) => group.home ? zoneData(m)?.homes.get(group.home) : undefined;
const burrowsOnly = m => Object.entries(ZONE_DATA[m]?.homes || {}).filter(([, h]) => !h[0]).map(([k]) => k);
// Need zones from the game's files. Cells are 18 bits: 16 m steps east and south of the map's corner.
const zoneCache = {};
function zoneData(m) {
  if (zoneCache[m]) return zoneCache[m]; const d = ZONE_DATA[m]; if (!d) return null;
  const [cx, cz] = d.corner, cells = d.cells.map(c => unpackCells(c, d.corner));
  const files = d.files.map(([a, refs, k]) => {
    const av = new DataView(bytesOf(a).buffer), kv = new DataView(bytesOf(k).buffer), areas = new Map(); let p = 0;
    for (let i = 0; i < av.byteLength; i += 8) areas.set(av.getUint32(i, true), { x: cx + 32 * av.getUint8(i + 4) + 16, z: cz + 32 * av.getUint8(i + 5) + 16, r: av.getUint16(i + 6, true) });
    const low = refs.map(r => cells[r].map(() => { p += 2; return kv.getUint16(p - 2, true); }));
    // Ids are kept by their low 16 bits. Where two in a layer share those, the high bits follow at the end.
    const layers = low.map((ids, l) => {
      const n = new Map(), at = new Map(); for (const v of ids) n.set(v, (n.get(v) || 0) + 1);
      ids.forEach((v, i) => { if (n.get(v) > 1) { at.set(kv.getUint16(p, true) * 65536 + v, cells[refs[l]][i]); p += 2; } else at.set(v, cells[refs[l]][i]); });
      return id => n.get(id & 0xFFFF) > 1 ? at.get(id >>> 0) : at.get(id & 0xFFFF);
    });
    return { areas, layers };
  });
  const homes = new Map(); for (const [, h, near] of Object.values(d.homes || {})) {
    const v = new DataView(bytesOf(h).buffer), n = new Int8Array(bytesOf(near).buffer); // near: six holes each, in quarter metres from the middle, -128 for none
    for (let i = 0, j = 0; i < v.byteLength; i += 8, j += 12) {
      const x = cx + v.getUint16(i + 4, true), z = cz + v.getUint16(i + 6, true), holes = [0, 2, 4, 6, 8, 10].filter(k => n[j + k] !== -128).map(k => ({ x: x + n[j + k] / 4, z: z + n[j + k + 1] / 4 }));
      homes.set(v.getUint32(i, true), { x, z, type: BURROW, from: 0, to: 24, holes, reach: Math.ceil(Math.max(...holes.map(o => Math.hypot(o.x - x, o.z - z)))) });
    }
  }
  return zoneCache[m] = { files, homes, times: d.times };
}
// Where a group goes over the day. If its zones aren't in the game's files, its burrow, or else the rough area it lives in (type 0). Some geese have no resting or no feeding zone: the game leaves those empty (all bits set), and then only those hours are rough.
function placesOf(group, m) {
  if (group.places) return group.places;
  const d = zoneData(m), home = burrowOf(group, m), area = group.area >>> 0, t = d?.times[group.pop], ids = group.zones, n = ids.length, file = (d?.files || []).filter(f => f.areas.has(area));
  const a = file[0]?.areas.get(area), rough = a && { x: a.x, z: a.z, type: 0, rough: a.r }, empty = id => id >>> 0 === 0xFFFFFFFF;
  if (t?.length === 2 * n && !ids.every(empty)) for (const f of file) {
    const out = ids.map((id, i) => { if (empty(id)) return { ...(home || rough), from: t[2 * i], to: t[2 * ((i + 1) % n)] || 24 }; const p = f.layers[t[2 * i + 1] - 1]?.(id); return p && { x: p[0], z: p[1], type: t[2 * i + 1], from: t[2 * i], to: t[2 * ((i + 1) % n)] || 24 }; });
    if (out.every(Boolean)) return group.places = out;
  }
  if (home) return group.places = [home];
  return group.places = rough ? [{ ...rough, from: 0, to: 24 }] : [];
}
function fromPopulation(root, m) {
  const animals = [], groups = [];
  for (const p of root.Populations || []) {
    const pop = p.NameHashId >>> 0, sp = POPULATIONS[m]?.[pop]; if (!SPECIES[sp]) continue;
    for (const [i, g] of (p.Groups || []).entries()) {
      const group = { sp, pop, zones: g.NeedZonePathGuids || [], area: g.SpawnAreadId, home: Math.floor(Number(p.GroupToWarrenId?.[i] || 0) / 2 ** 32) >>> 0, size: g.Animals.length, animals: [], key: `g${groups.length}` }; groups.push(group);
      for (const a of g.Animals) {
        const great = (a.FeatureModifiers?.Flags & 1) === 1, fur = spawnFur(a, sp, great), score = antlers(a.VisualVariationSeed, a.Gender, a.Weight, a.FeatureModifiers?.Flags || 0, antlerData[sp])?.score ?? a.Score, tier = great ? "greatone" : tierFor(sp, score);
        group.animals.push(animals[animals.push({ key: `${a.VisualVariationSeed}-${Math.round(a.Weight * 1e4)}`, sp, male: a.Gender === 1, weight: a.Weight, score, great, fur, tier, group }) - 1]);
      }
    }
  }
  return { animals, groups };
}
