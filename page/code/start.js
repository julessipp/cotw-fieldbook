// The first visit: nothing stored yet, so say what this is and offer an example. Shown once.
const SEEN = "cotw-fieldbook-welcome";
function welcome() { try { if (localStorage.getItem(SEEN) || home || root || db.kills.length || db.zones || db.missions) return; } catch { return; } $("welcome").showModal(); }
$("welcome").addEventListener("close", () => { try { localStorage.setItem(SEEN, "1"); } catch {} });
$("welcome").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; $("welcome").close(); try { localStorage.setItem(SEEN, "1"); } catch {} if (b.dataset.hello === "saves") $("connect").click(); if (b.dataset.hello === "example") showExample(); });

// A made-up season, always the same, worked out from the page's own tables. It only lives in memory.
function exampleData() {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, any = l => l[Math.floor(rnd() * l.length)], DAY = 86400, now = Math.floor(Date.now() / 1000), out = { kills: [], removed: [], owned: [0, 1, 2, 6, 9], aliases: {}, since: 0, savedAt: 0, run: 0, plays: [], ends: [], zones: {}, icons: {}, got: [], missions: {}, sess: [], feed: undefined }, maps = [1, 0, 1, 2, 1, 9, 0, 1, 6, 0, 1, 9, 1, 0, 1], later = new Set(["coyote", "roosevelt_elk", "canada_goose", "eu_bison", "mountain_goat"]); // those are still missing
  const near = m => { const p = any(PLACES[m].filter(p => p[1] < 3)); return [Math.round(p[2] + (rnd() - .5) * 1100), Math.round(p[3] + (rnd() - .5) * 1100)]; };
  const beast = (sp, m, time, great) => {
    const d = DETAILS[sp], male = great || rnd() < .6, own = d[male ? "m" : "f"] || d.m, q = rnd() ** .8, furs = d.furs.filter(f => (great ? f[4] : f[2] && !f[4]) && (!f[1] || f[1] === (male ? 1 : 2))); let x = rnd() * furs.reduce((a, f) => a + f[2], 0); const fur = great ? any(furs) : furs.find(f => (x -= f[2]) <= 0) || furs[0];
    const chk = rnd() < .86 ? 0 : any([1, 8, ...(d.check?.[0] === 2 || d.check?.[0] === 1 && male ? [2] : [])]), score = own[2] ? own[2] * (great ? 1.25 : .2 + .79 * q) : 0; let tier = great ? "greatone" : score ? tierFor(sp, score) : "none"; if (chk && tier !== "none" && !great) tier = TIERS[Math.min(TIERS.length - 2, TIERS.indexOf(tier) + 1)];
    return { id: "example-" + out.kills.length, gid: SPECIES[sp].id, src: "lodge", time, map: m, sure: true, male, weight: own[0] + (own[1] - own[0]) * q, dist: 25 + rnd() * rnd() * 330, score, tier, vi: fur[5], chk: great ? 0 : chk, at: near(m) };
  };
  // What was found: places, need zones on the game's own spots, and missions in the order they unlock.
  const spots = m => unpackCells(ZONE_DATA[m].cells[0], ZONE_DATA[m].corner, 400);
  for (const m of new Set(maps)) {
    out.icons[m] = Object.fromEntries(PLACES[m].filter(p => !isItem(p[1]) && rnd() < .6).map(p => [p[0], p[1] < 2 ? 2 : rnd() < .2 ? 0 : rnd() < .5 ? 2 : 1])); const at = spots(m), list = [];
    for (const sp of MAPS[m].species) for (const [type, from, to] of [[1, 4, 8], [2, 12, 16], [3, 20, 24], [2, 8, 12]]) if (rnd() < .62) { const [x, z] = any(at); list.push({ id: list.length + 1, gid: SPECIES[sp].id, type, from, to, x, z, seen: now - Math.floor(rnd() * 40 * DAY) }); }
    out.got.push(...PLACES[m].filter(p => isItem(p[1])).filter((p, i) => i % 5 < 2).map(p => p[0])); out.zones[m] = { list, gone: [] }; const mine = out.missions[m] = {}, want = { 1: 41, 0: 26, 2: 9, 9: 6, 6: 4 }[m], ready = q => !mine[q[0]] && q[6].every(n => mine[n] === 1) && (!q[8].length || q[8].some(n => mine[n] === 1));
    for (let q; Object.keys(mine).length < want && (q = MISSIONS[m].find(ready));) mine[q[0]] = 1;
    for (const q of MISSIONS[m].filter(ready).slice(0, 3)) { const go = q[7].length > 1 ? 1 : 0; mine[q[0]] = Object.fromEntries(q[7].slice(0, go + 1).map(([s, , need], i) => [s, i < go ? [need, 4] : [Math.floor(need * rnd()), 2]])); }
  }
  // Sessions over eight weeks, each on one map.
  maps.forEach((m, i) => {
    const start = now - Math.floor((maps.length - i) * 3.7 * DAY + rnd() * DAY), n = 4 + Math.floor(rnd() * 9), end = start + 1800 + Math.floor(rnd() * 7200), done = Object.keys(out.missions[m]).filter(k => out.missions[m][k] === 1);
    const part = x => start + Math.floor((end - start) * x), route = i === 13 ? [[1, start], [0, part(.4)]] : i % 3 === 2 ? [[m, start], [maps[(i + 4) % maps.length], part(.42)], ...(i === 14 ? [[m, part(.74)]] : [])] : [[m, start]];
    for (let j = 0; j < n; j++) { const t = part((j + .5) / n), on = route.findLast(r => r[1] <= t)[0]; out.kills.push(beast(any(MAPS[on].species.filter(k => !later.has(k))), on, t)); }
    out.sess.push({ start, end, last: end, auto: true, maps: route, found: Object.entries(out.icons[m]).filter(() => rnd() < .06).map(([id, s]) => [m, +id, s || 1]), quests: done.slice(i, i + 1 + Math.floor(rnd() * 2)).map(id => [m, +id, 2, 2]) });
  });
  const last = out.sess.at(-2), great = beast("black_bear", 1, last.start + 700, true); out.kills.push(great); out.sess.at(-2).start = last.start; out.byHand = out.sess[0].start - 10; out.runs = [{ id: 1, name: "First game", start: out.byHand }];
  // A camp, a stand and two feeders on the first map, and a spread of decoys at a lake.
  const item = word => +Object.keys(STRUCTURES).find(h => STRUCTURES[h][1].includes(word)), bait = word => +Object.keys(BAITS).find(h => BAITS[h][0].includes(word)), put = (word, more) => { const [x, z] = near(1); return { m: 1, h: item(word), x, z, ...more }; }, pond = put("Mallard Decoy, Drake");
  out.built = [put("Tent, Green"), put("Tripod Stand, Timber"), put("Ground Blind, Conifer"), put("Post Feeder", { bait: bait("Multigrain"), left: 640 }), put("Bait Barrel", { bait: bait("Meat Scraps"), left: 210 }), ...[0, 1, 2, 3, 4, 5].map(i => ({ ...pond, h: item(i % 3 ? "Mallard Decoy, Drake" : "Mallard Decoy, Hen"), x: pond.x + i * 4, z: pond.z + i % 2 * 5 }))];
  // The best ones are on a wall.
  const best = [...out.kills].filter(k => k.tier !== "none").sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || b.score - a.score), thing = ({ id, gid, time, map, male, vi, tier, score, weight }) => ({ id, gid, time, map, male, vi, tier, score, weight }), taken = new Set(), hang = (k, hall, type, from) => { const all = LODGES[type][1].filter(s => s[2] !== "XXL"), its = [...all.slice(from), ...all.slice(0, from)], s = its.find(s => !taken.has(hall + ":" + s[0]) && fitsTrophy(k, s) === 2) || its.find(s => !taken.has(hall + ":" + s[0]) && fitsTrophy(k, s)); if (!s) return thing(k); taken.add(hall + ":" + s[0]); return { ...thing(k), hall, slot: s[0] }; };
  out.trophies = { halls: [{ id: 1, type: 3, name: "" }, { id: 2, type: 1, name: "" }], list: [...best.slice(0, 7).map((k, i) => hang(k, 1, 3, i * 2)), ...best.slice(7, 12).map((k, i) => hang(k, 2, 1, i * 31)), thing(best[12])], mounts: [], saved: best.slice(13, 15).map(thing) };
  const pair = out.kills.filter(k => k.gid === SPECIES.whitetail_deer.id && k.male && !best.slice(0, 15).includes(k)).slice(0, 2).map(thing), big = LODGES[3][1].find(s => s[2] === "XXL"); if (pair.length === 2 && big) out.trophies.mounts.push({ name: MULTI.find(m => m[1] === "Side by Side")[0], hall: 1, slot: big[0], animals: pair, key: "example" });
  return out;
}
async function showExample() {
  example = true; await homeQueue; await reading; // nothing new is saved from here on, and what was being saved is finished with the real data
  watcher?.disconnect(); feedForget(); forgetHerds(); db = exampleData(); dir = null; currentMap = 1; clock = 13.4; lastSave = 0; hideReminder = true; fresh = []; finds = []; questNews = []; for (const o of [kept, me, pressures]) for (const m in o) delete o[m];
  const c = ZONE_DATA[1].corner; me[1] = { x: c[0] + 4300, z: c[1] + 5200 }; for (const d of ["info", "dlg"]) $(d).close(); Object.assign(zone, { ...NO_ZONE, view: null, pick: null }); Object.assign(spoil, { ...NO_FILTERS, sel: null, herd: null, here: null, view: null }); filter = { ...NO_CARDS }; hist = { ...NO_HIST }; show = "all"; map = "1"; tab = "collection"; render(); scrollTo(0, 0);
}
(async () => {
  render();
  if (!window.showDirectoryPicker) { homeChecked = true; render(); return welcome(); }
  home = await recall("home") || await recall("backup") || null; // "backup" is from earlier versions
  await syncHome(); homeChecked = true; await feedLoad();
  const f = await recall("folder");
  if (f) { root = f; if (await f.queryPermission({ mode: "read" }) === "granted") await useFolder(f); }
  render(); welcome();
})().finally(() => document.documentElement.classList.remove("opening")); // until then the folder button stays hidden, so it can't flash
