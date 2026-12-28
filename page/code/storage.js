/* =====================================================================
   STORAGE
   ===================================================================== */
const TIERS = ["greatone", "diamond", "gold", "silver", "bronze", "none"];
const TIER_NAME = { greatone: "Great One", diamond: "Diamond", gold: "Gold", silver: "Silver", bronze: "Bronze", none: "No medal" };
const GAME_TIERS = ["diamond", "gold", "silver", "bronze", "none"];
// The page had two other names before. Its storage keeps the second one on purpose, so nothing has to be moved.
const KEY = "cotw-collection-v1", OLD_KEY = "hunt-collection-v1", OLD_DB = "hunt-collection";
let db = { kills: [], removed: [], owned: EDITION.owned, aliases: {} };
let example = false; // made-up data is on screen: then nothing is saved anywhere, and leaving it loads the real data again
let storageOk = true;
try { db = { ...db, ...JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY) || "{}") }; } catch { storageOk = false; }

function cache() { if (example) return; try { localStorage.setItem(KEY, JSON.stringify(db)); storageOk = true; } catch { storageOk = false; } }
function save() { db.savedAt = Date.now(); cache(); syncHome(); }
// Brings older data up to date. Runs: each has a name and a start, and lasts until the next one starts.
// db.run is the one on screen, 0 for everything.
function upgrade() {
  if (!db.runs) { db.runs = runsOf(db); db.run = db.runs.length; }
  if (!db.runs.some(r => r.id === db.run)) db.run = 0;
  db.byHand ??= Math.floor(Date.now() / 1000); // from here on the player starts sessions by hand
  if (db.feed?.alert?.length && !db.feed.mine) db.feed = { ...db.feed, alert: [...new Set([...db.feed.alert, "mine"])], mine: true }; // this alert came later: on for who already had alerts
  db.sess ??= []; if (db.histView === "trophies") db.histView = ""; // they have their own tab now
  forgetTimes(db.zones);
}
// An earlier version forgot its need zones every time it opened, and took them all for found at that moment. Nothing is older than that moment then, and many share it. When they were really found isn't known any more.
function forgetTimes(zones) {
  const all = Object.entries(zones || {}).flatMap(([m, z]) => (z.list || []).map(z => [m, z])); if (!all.length || all.some(([, z]) => !z.seen)) return;
  const first = Math.min(...all.map(([, z]) => z.seen)), same = all.filter(([, z]) => z.seen === first); if (same.length > 3 || new Set(same.map(([m]) => m)).size > 1) for (const [, z] of same) z.seen = null;
}
// The runs of a history, checked. The oldest data only has one start date.
const runsOf = o => o.runs ? o.runs.filter(r => r && Number.isFinite(r.id) && Number.isFinite(r.start)).map(r => ({ id: r.id, name: String(r.name || "Run"), start: r.start })) : o.since ? [{ id: 1, name: "Run 1", start: o.since }] : [];
const addRuns = list => { for (const r of list) if (!db.runs.some(x => x.id === r.id || x.start === r.start)) db.runs.push(r); };
upgrade(); if (storageOk) cache();
const runs = () => [...db.runs].sort((a, b) => a.start - b.start);
function runOf(k) { let last = null; for (const r of db.runs) if (r.start <= k.time && !(last?.start > r.start)) last = r; return last?.id ?? 0; }
// Folder permissions are remembered in the browser's own database.
const idb = (mode, fn, name = "cotw-collection") => new Promise((ok, no) => {
  const o = indexedDB.open(name, 1);
  o.onupgradeneeded = () => o.result.createObjectStore("h");
  o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction("h", mode), r = fn(t.objectStore("h")); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = () => no(t.error); };
});
const remember = (k, v) => example ? Promise.resolve() : idb("readwrite", s => s.put(v, k)).catch(() => {});
const recall = async k => {
  const v = await idb("readonly", s => s.get(k)).catch(() => null); if (v !== undefined) return v;
  if (!(await indexedDB.databases?.() || []).some(d => d.name === OLD_DB)) return null;
  const old = await idb("readonly", s => s.get(k), OLD_DB).catch(() => null) ?? null; if (old) await remember(k, old); return old;
};

// The history file is the main copy. It sits in a folder the player chose, and localStorage is only a cache of it.
// Before writing, the page reads the file again if something else changed it, so nothing in it gets lost.
const HOME_FILE = "hunt-history.json", KEEP_DAYS = 14;
let home = null, homeState = "", homeStamp = 0, homeDay = "", homeQueue = Promise.resolve();
let homeChecked = false, hideReminder = false; // the reminder waits until we know whether a folder was chosen
function syncHome() {
  if (example) return homeQueue;
  if (home) homeQueue = homeQueue.then(syncNow).catch(e => { homeState = e.message === "unreadable" ? "unreadable" : "failed"; console.error(e); });
  return homeQueue;
}
async function put(handle, text) { const w = await handle.createWritable(); await w.write(text); await w.close(); }
async function syncNow() {
  if (await home.queryPermission({ mode: "readwrite" }) !== "granted") { homeState = "paused"; return; }
  const inFolder = home.kind === "directory", handle = inFolder ? await home.getFileHandle(HOME_FILE, { create: true }) : home; // earlier versions remembered a single file
  const file = await handle.getFile(); let text = "", changed = false;
  if (file.size && file.lastModified !== homeStamp) {
    text = await file.text(); let o = null; try { o = JSON.parse(text); } catch {}
    if (!o || !Array.isArray(o.kills)) throw new Error("unreadable"); // never write over something we can't read
    const before = JSON.stringify(db); mergeHome(o); changed = JSON.stringify(db) !== before;
  }
  db.fileId ||= crypto.randomUUID(); cache();
  if (inFolder) await dailyCopy(file).catch(e => console.error("No backup of today:", e));
  const now = JSON.stringify(db, null, 1);
  if (now !== text) await put(handle, now);
  homeStamp = (await handle.getFile()).lastModified; homeState = "ok";
  if (changed) render();
}
// Once a day, the file as it was goes into "backups". Only this page's own dated copies are ever cleaned up.
async function dailyCopy(file) {
  const day = new Date().toLocaleDateString("sv"); if (homeDay === day || !file.size) return;
  const d = await home.getDirectoryHandle("backups", { create: true }), names = [];
  for await (const name of d.keys()) if (/^hunt-history \d{4}-\d\d-\d\d\.json$/.test(name)) names.push(name);
  const mine = `hunt-history ${day}.json`;
  if (!names.includes(mine)) { await put(await d.getFileHandle(mine, { create: true }), await file.text()); names.push(mine); }
  for (const old of names.sort().slice(0, -KEEP_DAYS)) await d.removeEntry(old);
  homeDay = day;
}
// Joins the file with what this browser holds, which can be old: the page online and the one on disk may share a file, each with its own copy. Harvests and sessions from both are kept, except the ones the player removed.
// Settings come from whichever was saved last, or from the file if this browser hasn't used it before.
function mergeHome(o) {
  forgetTimes(o.zones); const unused = !db.savedAt && !db.kills.length, same = o.fileId ? o.fileId === db.fileId : !unused;
  const [a, b] = !same || (o.savedAt || 0) > (db.savedAt || 0) ? [o, db] : [db, o];
  const kills = cleanKills(a.kills); addMissing(kills, b.kills, a.removed);
  db = { ...b, ...a, kills, removed: joinRemoved(kills, a.removed, b.removed), aliases: { ...b.aliases, ...a.aliases }, zones: joinFound(a.zones, b.zones),
    ...Object.fromEntries(["plays", "ends", "sessHid", "sessGone"].map(k => [k, [...new Map([...(a[k] || []), ...(b[k] || [])].map(x => [JSON.stringify(x), x])).values()]])), sessEnd: Math.max(a.sessEnd || 0, b.sessEnd || 0),
    fileId: o.fileId || db.fileId, savedAt: Math.max(o.savedAt || 0, db.savedAt || 0) };
  db.sessGone = db.sessGone.filter(t => !(a.sess || []).some(s => s.start === t)); db.sess = joinSessions(a.sess, b.sess, db.sessGone); // like harvests: what the newer side has, stays
  if (!Array.isArray(db.owned)) db.owned = EDITION.owned;
  db.runs = runsOf(a); if (!a.runs) db.run = db.runs.length;
  if (!same) addRuns(runsOf(b));
  upgrade();
}
// Sessions of both, a being the newer side. If both have one for the same time, the side that also knows the one before it was up to date when it started, so that one's finds are right. If both do, the one with more maps.
function joinSessions(a = [], b = [], gone = []) {
  const end = s => s.end || s.last || s.start, own = l => (l || []).filter(s => s && Number.isFinite(s.start) && !gone.includes(s.start)), before = (l, s) => Math.max(0, ...l.filter(x => end(x) < s.start).map(end)), maps = s => (s.maps || []).filter(m => m[0] != null).length; a = own(a); b = own(b); const out = [...a];
  for (const s of b) {
    const same = a.filter(x => s.start <= end(x) && x.start <= end(s)); if (!same.length) out.push(s);
    else if (same.length === 1 && (before(b, s) - before(a, same[0]) || maps(s) - maps(same[0])) > 0) { const at = out.indexOf(same[0]); if (at >= 0) out[at] = { ...s, end: same[0].end, last: Math.max(s.last || 0, same[0].last || 0) }; }
  }
  return out.sort((x, y) => x.start - y.start).map((s, i, all) => s.end || i === all.length - 1 ? s : { ...s, end: end(s) }); // only the last one can still be running
}
// The newer side's need zones, each with the earlier of the two times it was found. null: nobody knows when.
function joinFound(a, b) {
  a ||= {}; b ||= {}; const first = (x, y) => x == null || y == null ? x ?? y ?? null : Math.min(x, y);
  const out = { ...b, ...a }; for (const m in a) if (b[m]) { const was = new Map((b[m].list || []).map(z => [zoneKey(z), z.seen])); out[m] = { ...a[m], list: (a[m].list || []).map(z => was.has(zoneKey(z)) ? { ...z, seen: first(z.seen, was.get(zoneKey(z))) } : z) }; }
  return out;
}
// Harvests from a file. Species and maps this page doesn't know stay as they are: the file may come from a newer one.
const cleanKills = kills => kills.filter(k => k && typeof k.id === "string" && Number.isFinite(k.time) && TIERS.includes(k.tier)).map(k => {
  const { at, ...rest } = k, spot = Array.isArray(at) && at.length === 2 && at.every(Number.isFinite);
  return { ...rest, ...(spot && { at }), score: +k.score || 0, weight: +k.weight || 0, dist: +k.dist || 0, map: k.map == null ? null : +k.map || 0 };
});
// Adds the kills that aren't there yet, under either of their ids, except removed ones. Returns how many.
function addMissing(kills, more, gone = []) {
  const ids = new Set(kills.flatMap(k => k.twin ? [k.id, k.twin] : [k.id])); let n = 0;
  for (const k of cleanKills(more)) {
    const half = k.twin && !ids.has(k.twin) && kills.find(x => x.id === k.id); // here it's only known from one of the game's two files
    if (half) { Object.assign(half, k, half.sure && { map: half.map, sure: true }); ids.add(k.twin); }
    else if (!ids.has(k.id) && !ids.has(k.twin) && !gone.includes(k.id)) { kills.push(k); ids.add(k.id); if (k.twin) ids.add(k.twin); n++; }
  }
  return n;
}
const joinRemoved = (kills, ...lists) => [...new Set(lists.flatMap(l => l || []))].filter(id => !kills.some(k => k.id === id));
async function chooseHome() {
  let d; try { d = await showDirectoryPicker({ id: "hunt-history", mode: "readwrite", startIn: "documents" }); } catch (e) { if (e.name !== "AbortError") alert("Couldn't open that folder."); return; }
  await useHome(d);
}
async function useHome(d) {
  // Never write near the game's saves.
  if (await findSaveDir(d, 1) || (root && await root.resolve(d))) { alert("That folder belongs to the game. Choose another one, such as the folder this page is in."); return; }
  await homeQueue; home = d; homeStamp = 0; homeDay = ""; remember("home", d); await syncHome(); homeChecked = true; render();
  if (homeState === "ok") toast([["History folder is on", `${count(db.kills.length, "harvest")} in ${d.name}\\${HOME_FILE}. Every change is saved there.`]]);
}
