/* =====================================================================
   LIVE FEED
   Compares each save of the map being played with the one before. Only runs while spoilers are on.
   Events and the last comparison are kept in the browser's own database, never in the history.
   ===================================================================== */
const FEED_EVERY = [[0, "As soon as the game saves"], [10, "Every 10 seconds"], [30, "Every 30 seconds"], [60, "Every minute"], [300, "Every 5 minutes"]], FEED_KEEP = 600;
// off: what the player unticked, as "group:item", so anything new is shown by default. alert: what gets a message.
const feedSet = () => ({ every: 10, off: [], alert: db.feed?.tell === false ? [] : ["great", "diamond", "veryrare", "rare", "mine"], open: false, ...db.feed });
const FEED_CHECKS = {
  kind: ["What happens", [["kill", "Killed and collected"], ["down", "Shot, not collected yet"], ["new", "Appeared"], ["zone", "Need zone found"], ["zonegone", "Need zone lost"], ["info", "Notes, such as another save loaded"]]],
  medal: ["Medal", [["greatone", "Great One"], ["diamond", "Diamond"], ["gold", "Gold"], ["silver", "Silver"], ["bronze", "Bronze"], ["none", "No medal"]]],
  fur: ["Fur", [["3", "Very rare"], ["2", "Rare"], ["1", "Uncommon"], ["0", "Common"]]],
  sex: ["Sex", [["m", "Male"], ["f", "Female"]]],
  col: ["Columns", [["sex", "Sex"], ["medal", "Medal and score"], ["fur", "Fur"], ["weight", "Weight"], ["dist", "Distance or shot"]]]
};
const FEED_ALERTS = [["great", "Great One appears"], ["diamond", "Diamond appears"], ["gold", "Gold appears"], ["veryrare", "Very rare fur appears"], ["rare", "Rare fur appears"], ["mine", "Something new for you appears"], ["down", "Animal down, not collected"], ["zone", "Need zone found"], ["zonegone", "Need zone lost"]];
const feedOff = () => new Set(feedSet().off.filter(x => x !== "medal:near" && x !== "kind:gone")); // boxes that no longer exist
const feedKind = e => e.kind === "zone" && !e.on ? "zonegone" : e.kind;
const feedMedal = e => e.great ? "greatone" : e.real ? e.real.tier : e.tier || "none";
function feedPasses(e, off) {
  if (e.kind === "gone" || off.has("kind:" + feedKind(e))) return false; if (e.kind === "info") return true; if (off.has("sp:" + e.sp)) return false; if (e.kind === "zone") return true;
  return !off.has("medal:" + feedMedal(e)) && (e.male == null || !off.has("sex:" + (e.male ? "m" : "f"))) && (e.great || e.fur == null || !off.has("fur:" + (e.rarity || 0)));
}
const FEED_KINDS = { kill: ["KILLED", "Killed", "1"], down: ["DOWN", "Down", "2"], new: ["APPEARED", "Appeared", "3"], zone: ["ZONE", "Need zones", "4"], info: ["INFO", "Info", ""] };
const feedClean = () => ({ events: [], base: {}, down: null, owed: 0, checked: 0, paused: false, sel: null, dirty: false, sp: "", id: 0 });
let feed = feedClean(), feedTimer = 0;
const feedFiles = () => { if (!db.spoilers || feed.paused || currentMap == null || Date.now() - feed.checked < feedSet().every * 1000 - 200) return []; feed.checked = Date.now(); return [`animal_population_${currentMap}`]; };
// An animal that vanished without a kill or a wound is kept as "gone", which is never shown: the save doesn't say why, and a harvest that comes in later may still explain it.
// What the feed remembers of an animal, so it can still tell about it once it's gone.
function feedAnimal(a, m) { const p = placesOf(a.group, m), z = p.find(z => clock != null && activeAt(z, clock)) || p[0]; return { key: `${a.sp}:${a.key}`, sp: a.sp, male: a.male, weight: a.weight, score: a.score, tier: a.tier, great: a.great, fur: a.fur ? a.fur[0] : null, rarity: a.fur ? a.fur[3] : 0, x: z?.x, z: z?.z }; }
function feedAdd(e) { feed.events.push({ id: ++feed.id, ...e }); if (feed.events.length > FEED_KEEP) feed.events.splice(0, feed.events.length - FEED_KEEP); feedKeep(); }
function feedKeep() { feed.dirty = true; clearTimeout(feedTimer); feedTimer = setTimeout(() => remember("feed", { events: feed.events, base: feed.base, down: feed.down, owed: feed.owed, id: feed.id }), 400); }
async function feedLoad() { const f = await recall("feed"); if (f && db.spoilers) Object.assign(feed, f); }
function feedForget() { clearTimeout(feedTimer); feed = feedClean(); remember("feed", null); pip?.close(); }
// A real kill and a vanished animal are the same one if species and fur fit, and the exact weight does (lodge) or the time and score do (log only).
function feedFits(e, k) {
  if (killSpecies(k) !== e.sp || (k.male != null && e.male != null && k.male !== e.male)) return false; const fur = furOf(k);
  if (k.weight && e.weight) return Math.abs(k.weight - e.weight) < .0006;
  if (fur && e.fur != null && fur[0] !== e.fur) return false;
  return Math.abs(e.t - k.time * 1000) < 45 * 60000 && (!!MEDALS[e.sp]?.[4] || Math.abs((k.score || 0) - (e.score || 0)) < .01);
}
const feedKilled = (e, k) => Object.assign(e, { kind: "kill", kill: k.id, t: k.time * 1000, m: k.map, real: { tier: k.tier, score: k.score, dist: k.dist }, male: e.male ?? k.male, weight: e.weight || k.weight, fur: e.fur ?? furOf(k)?.[0] ?? null });
function feedKills(list, first) {
  if (!db.spoilers || (first && !Object.keys(feed.base).length)) return; // the very first time, old harvests aren't news
  for (const k of list) {
    if (!killSpecies(k) || feed.events.some(e => e.kill === k.id) || Date.now() - k.time * 1000 > 2 * 86400000) continue;
    const e = feed.events.filter(e => (e.kind === "gone" || e.kind === "down") && e.sp && feedFits(e, k)).at(-1);
    if (e) { feedKilled(e, k); feedKeep(); } else feedAdd(feedKilled({ sp: killSpecies(k), rarity: furOf(k)?.[3] || 0 }, k));
  }
  feedSettle();
}
// Vanished animals that no kill explains, while the game counts just as many uncollected ones: those are the ones on the ground.
function feedSettle() {
  const last = feed.last?.at, open = feed.events.filter(e => e.kind === "gone" && e.key && last - e.t < 20 * 60000);
  if (feed.owed && open.length && open.length <= feed.owed) { for (const e of open) e.kind = "down"; feed.owed -= open.length; feedKeep(); if (feedSet().alert.includes("down")) feedTell(open.map(e => [`Animal down: ${spName(e.sp)}`, `${e.weight.toFixed(1)} kg, not collected yet`])); }
}
function feedDown(n) { // animals the player shot but hasn't collected yet, counted by the game
  if (!Number.isFinite(n)) return; if (db.spoilers && feed.down != null && n > feed.down) feed.owed += n - feed.down; feed.owed = Math.min(feed.owed, n);
  if (n === 0) for (const e of feed.events) if (e.kind === "down") e.kind = "gone"; // collected or lost: a kill that fits takes it from here
  if (n !== feed.down) { feed.down = n; if (db.spoilers) feedKeep(); }
}
function feedZones(m, found, lost) {
  if (!db.spoilers || found.length > 15) return; const t = Date.now(), say = (z, on) => feedAdd({ kind: "zone", t, m: +m, on, sp: speciesOf(z.gid), need: z.type, from: z.from, to: z.to, x: z.x, z: z.z });
  for (const z of found) say(z, true); for (const z of lost) say(z, false);
  const alert = feedSet().alert, line = (z, what) => [`Need zone ${what}: ${spName(speciesOf(z.gid))}`, `${needOf(z.type)[0]}, ${during(z)}`]; feedTell([...(alert.includes("zone") ? found.map(z => line(z, "found")) : []), ...(alert.includes("zonegone") ? lost.map(z => line(z, "lost")) : [])]);
}
const newName = (a, m) => { const x = gains(a.sp, a, db.perMap ? m : "all"); return x ? ["mine", x & 1 ? "New species" : x & 2 ? `First ${TIER_NAME[a.tier]}` : x & 4 ? "New fur" : "Better score"] : null; };
function feedDiff(m) {
  const herd = herds[m]; if (!db.spoilers || feed.paused || !herd || feed.last === herd) return; feed.last = herd;
  const now = herd.animals.map(a => feedAnimal(a, m)), old = feed.base[m], t = herd.at || Date.now(), name = MAPS[m].name; feed.base[m] = now;
  if (!old) { feedAdd({ kind: "info", t, m: +m, text: `Watching ${name}: ${now.length.toLocaleString()} animals` }); return; }
  const left = new Map(); for (const a of old) left.set(a.key, [...(left.get(a.key) || []), a]);
  const came = now.filter(a => { const l = left.get(a.key); if (!l?.length) return true; l.pop(); return false; }), gone = [...left.values()].flat();
  if (!came.length && !gone.length) return feedKeep();
  if (gone.length > Math.max(40, old.length * .2) || came.length > Math.max(150, old.length * .2)) { feedAdd({ kind: "info", t, m: +m, text: old.length < 50 ? `The game filled ${name} with ${now.length.toLocaleString()} animals` : `Another save was loaded: ${now.length.toLocaleString()} animals on ${name}` }); return; }
  const loose = []; for (const a of gone) {
    const e = feed.events.find(e => e.kind === "kill" && !e.key && feedFits({ ...a, t }, { ...db.kills.find(k => k.id === e.kill), ...(db.kills.some(k => k.id === e.kill) ? {} : { sp: null }) }));
    if (e) Object.assign(e, a, { fur: e.fur ?? a.fur }); else { const x = { kind: "gone", t, m: +m, ...a }; feedAdd(x); loose.push(feed.events.at(-1)); }
  }
  feedKills(db.kills.filter(k => k.src !== "manual" && Date.now() - k.time * 1000 < 6 * 3600000 && loose.some(e => feedFits(e, k))));
  feedSettle();
  for (const a of came) feedAdd({ kind: "new", t, m: +m, ...a });
  const alert = new Set(feedSet().alert), why = a => a.great ? ["great", "Great One"] : a.tier === "diamond" ? ["diamond", "Diamond"] : a.rarity > 2 ? ["veryrare", "Very rare fur"] : a.rarity > 1 ? ["rare", "Rare fur"] : a.tier === "gold" ? ["gold", "Gold"] : [];
  // An animal can qualify in several ways, such as a gold with a rare fur: one ticked reason is enough.
  const wanted = came.map(a => [a, [why(a), why({ ...a, tier: "none" }), why({ ...a, rarity: 0 })].find(w => alert.has(w[0])) || (alert.has("mine") && newName(a, m))]).filter(x => x[1]);
  feedTell(wanted.map(([a, w]) => [`${w[1]} ${w[0] === "mine" ? "for you" : "appeared"}: ${spName(a.sp)}`, [a.score ? a.score.toFixed(1) : "", a.fur != null ? FUR_NAMES[a.fur].toLowerCase() : "", `${a.weight.toFixed(1)} kg`].filter(Boolean).join(", "), feed.events.findLast(e => e.kind === "new" && e.key === a.key)?.id]));
  feedKeep();
}
function feedTell(lines) { if (!lines.length) return; toast(lines.length > 3 ? [...lines.slice(0, 3), [`And ${lines.length - 3} more`, "See the live feed."]] : lines); chime(); }
function feedTick() { if (feed.dirty) { feed.dirty = false; if (tab === "feed") render(); drawPip(); } const n = $("fnext"); if (n) n.textContent = feedNext(); }
const feedNext = () => feed.paused ? "Paused" : !dir ? "Not tracking" : currentMap == null ? "Waiting for the game" : ended() ? "Session ended" : asleep() ? "Asleep until the game saves" : !feedSet().every ? "Watching" : `Next check in ${Math.max(0, Math.ceil(feedSet().every - (Date.now() - feed.checked) / 1000))} s`;
