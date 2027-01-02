/* =====================================================================
   WATCHING THE FOLDER
   ===================================================================== */
const FILES = ["reserveworlddata_adf", "hunting_log_adf", "trophy_lodges_adf", "found_need_zones_adf", "playerinformation_adf"], EXTRA = FILES.slice(3); // the page works without the extra ones
let root = null, dir = null, seen = {}, lastRead = 0, problem = "", reading = null, again = false, watcher = null, firstRead = true, lastSave = 0, lastPoll = 0; // lastSave: the newest time any of these files was written

async function findSaveDir(d, depth = 3) {
  try { await d.getFileHandle("trophy_lodges_adf"); return d; } catch {}
  if (!depth) return null;
  for await (const [name, h] of d.entries()) if (h.kind === "directory" && name !== "slots") { const f = await findSaveDir(h, depth - 1); if (f) return f; }
  return null;
}
async function ingest(name, file) {
  if (name === "socialconfig") { changedOnline = readOverrides(await inflate(new Uint8Array(await file.arrayBuffer()).subarray(32))); return 0; }
  const data = await readSave(await file.arrayBuffer());
  if (name === FILES[0]) { currentMap = data.Reserve; mapAt = Math.floor(file.lastModified / 1000); addLoad(mapAt, currentMap); return 0; }
  if (name === FILES[3]) { if (fromZones(data)) touched = true; return 0; }
  if (name === FILES[4]) { if (Number.isFinite(data.TimeOfDay)) { clock = data.TimeOfDay; clockMoved = true; } feedDown(data.NumUnharvestedAnimals); for (const p of data.LastPlayerPositions_Memory?.ChainMemory || []) if (p.Value) { const [dx, dz] = ZONE_DATA[p.Key]?.offset || [0, 0]; me[p.Key] = { x: p.Value.X + dx, z: p.Value.Z + dz }; } return 0; }
  if (name === QUEST_FILE) { if (fromMissions(data)) touched = true; return 0; }
  if (name === GOT_FILE) { if (fromCollected(data)) touched = true; return 0; }
  if (name === BUILT_FILE) { if (fromBuilt(data)) touched = true; return 0; }
  if (/^found_icons_/.test(name)) { if (fromIcons(+name.slice(12), data, file.lastModified < 1000 * gameAt)) touched = true; return 0; }
  if (/^animal_population_/.test(name)) { const m = name.slice(18); setPressure(m, data.HuntingPressureMap); clockMoved = true; if (!db.spoilers) return 0; await loadAntlers(m); herds[m] = fromPopulation(data, m); herds[m].at = file.lastModified; clockMoved = true; feedDiff(m); return 0; }
  if (name === FILES[1]) return fromLog(data); if (fromTrophies(data)) touched = true; return fromLodge(data);
}
// The game writes the map file when a map loads and when it's left, and keeps older copies in "slots". They tell a page that was opened late what was played before.
const addLoad = (at, m) => { loads = [...loads.filter(l => l[0] !== at), [at, m]].sort((a, b) => a[0] - b[0]).slice(-9); };
async function oldLoads() {
  try { for await (const slot of (await dir.getDirectoryHandle("slots")).values()) try { const f = await (await slot.getFileHandle(FILES[0])).getFile(); addLoad(Math.floor(f.lastModified / 1000), (await readSave(await f.arrayBuffer())).Reserve); } catch {} } catch {}
}
const listOpen = () => { try { return !!document.querySelector("select:open"); } catch { return false; } }; // older browsers don't know :open
const redraw = () => { if (listOpen() || pickerOpen()) setTimeout(redraw, 400); else render(); }; // never closes a list the player is choosing from
const fileOf = async name => (await dir.getFileHandle(name)).getFile();
const savedAt = t => { if (t > lastSave) { lastSave = t; clockMoved = true; } };
// Reads what's new. A call during a read gets the same promise, and the folder is looked at once more before it's done.
function poll() {
  if (!dir || example) return Promise.resolve();
  if (reading) { again = true; return reading; }
  return reading = (async () => { try { do { again = false; await readFolder(); } while (again && dir && !example); } finally { reading = null; } })();
}
async function readFolder() {
  lastPoll = Date.now(); let added = 0; problem = "";
  try { const at = (await fileOf(START_FILE)).lastModified; gameAt = Math.floor(at / 1000); savedAt(at); } catch {}
  if (firstRead) await oldLoads();
  for (const name of signFiles()) try { savedAt((await fileOf(name)).lastModified); } catch {}
  for (const name of new Set([...FILES, QUEST_FILE, GOT_FILE, BUILT_FILE, ...iconFiles(), ...herdFiles(), ...feedFiles(), ...(db.spoilers ? ["socialconfig"] : [])])) {
    try {
      const f = await fileOf(name), stamp = f.lastModified + ":" + f.size;
      if (seen[name] === stamp) continue;
      added += await ingest(name, f); seen[name] = stamp; savedAt(f.lastModified);
    } catch (e) {
      // The game may be writing the file right now, so the next check tries again.
      if ((EXTRA.includes(name) || !FILES.includes(name)) && e.name === "NotFoundError") continue;
      problem = e.name === "NotAllowedError" ? "Folder access was withdrawn" : `Couldn't read ${name}, trying again`;
    }
  }
  lastRead = Date.now();
  if (added || touched) { touched = false; save(); redraw(); }
  else if ((clockMoved && MAP_TABS.includes(tab)) || (feed.dirty && tab === "feed")) redraw();
  clockMoved = false; status();
  const came = fresh.splice(0); feedKills(came, firstRead); feedTick(); announce(came, !firstRead); sessionTick(); firstRead = false;
}
// The browser reports changes in the folder as they happen. The timer below is the safety net.
async function watch() {
  watcher?.disconnect(); watcher = null;
  if (!window.FileSystemObserver) return;
  try { watcher = new FileSystemObserver(() => poll()); await watcher.observe(dir); } catch { watcher = null; }
}
async function useFolder(d) {
  dir = await findSaveDir(d);
  if (!dir) { root = null; problem = "No save files in that folder"; status(); return; }
  root = d; seen = {}; gameAt = 0; loads = []; forgetHerds(); lastSave = 0; firstRead = true; remember("folder", d); await watch(); await poll(); render();
}
document.getElementById("connect").onclick = async () => {
  if (example) return location.reload();
  try {
    if (!window.showDirectoryPicker) return document.getElementById("folderInput").click();
    if (root && !dir) { // remembered folder, needs a fresh OK
      if (await root.requestPermission({ mode: "read" }) === "granted") {
        if (home && await home.requestPermission({ mode: "readwrite" }) === "granted") await syncHome(); // the history first: this browser's copy can be old, and what's new is worked out from it
        await useFolder(root);
      }
      return;
    }
    await useFolder(await showDirectoryPicker({ id: "cotw", mode: "read", startIn: "documents" }));
  } catch (e) { if (e.name !== "AbortError") { problem = "Couldn't open that folder"; status(); } }
};
document.getElementById("folderInput").onchange = async e => { // browsers without folder access: read once
  const files = [...e.target.files]; let added = 0; problem = "";
  for (const name of [...FILES, QUEST_FILE, GOT_FILE, BUILT_FILE, ...iconFiles(true)]) {
    const f = files.find(x => x.name === name && !/\/slots\//.test(x.webkitRelativePath));
    if (!f) { if (FILES.includes(name) && !EXTRA.includes(name)) problem = "No save files in that folder"; continue; }
    try { added += await ingest(name, f); } catch { problem = `Couldn't read ${name}`; }
  }
  e.target.value = ""; lastRead = Date.now(); if (added || touched) { touched = false; save(); } render(); status(); announce(fresh.splice(0), false);
};
// Not playing: when the game hasn't saved for 10 minutes, the page looks only every 30 seconds instead of every 2.
// A change in the folder still wakes it at once.
const asleep = () => !!dir && lastSave > 0 && (Date.now() - lastSave > 10 * 60000 || ended());
const tick = () => { if (!asleep() || Date.now() - lastPoll >= 30000) poll(); };
// Browsers slow down a hidden page's timers to about once a minute, but not a worker's. So the clock runs in a worker.
function startClock() {
  const plain = () => setInterval(tick, 5000);
  try {
    const w = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 2000)"], { type: "text/javascript" })));
    w.onmessage = tick; w.onerror = plain;
  } catch { plain(); }
}
startClock();
// Holding a lock asks the browser not to freeze this page while it's in the background.
navigator.locks?.request("cotw-collection", { mode: "shared" }, () => new Promise(() => {})).catch(() => {});
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
