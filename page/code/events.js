function chooseMap(m) {
  keepMap(); mapQ = ""; map = m; if (!MAP_TABS.includes(tab) || m === "all") tab = "collection";
  Object.assign(zone, { view: null, pick: null, sp: "" }); spoil.sel = spoil.herd = feed.sel = null; if (spoil.spot) Object.assign(spoil, NO_SPOT); filter.cls = filter.q = ""; places.collection = 0;
  render(); if (tab === "collection") scrollTo(0, 0); if (tab === "zones" || herdFiles().length) poll();
}
// A group, or one of its animals, on the Live animals screen. "Back" leads to where the player came from.
function showLive(herd, sel = null) {
  goTo("spoilers"); db.live = "groups"; Object.assign(spoil, { herd, sel, here: null, view: null, from: herd }); zone.view = zone.pick = null; render();
  document.querySelector('#zlist [aria-pressed="true"]')?.scrollIntoView({ block: "center" }); scrollTo(0, 0); poll();
}
// The buttons with data-act: one thing to do, whatever the screen.
const ACTS = {
  overview() { // back to the map, or to where "see the group" was clicked
    if (spoil.from && spoil.from === spoil.herd) return document.querySelector("[data-tab=zones]").click();
    spoil.sel = spoil.herd = null; zone.view = spoil.view; showGuide();
  },
  example() { if (example) location.reload(); else showExample(); },
  side() { db.noSide = !db.noSide; save(); render(); },
  startsession(b) { b.disabled = true; startSession(); },
  endsession(b) { b.disabled = true; endSession(); },
  resumesession() { resumeSession(); },
  unspot() { Object.assign(spoil, NO_SPOT); render(); },
  clearSpoil() { Object.assign(spoil, NO_FILTERS); nearestFirst(false); render(); },
  clearCards() { filter = { ...NO_CARDS }; render(); $("q").focus(); },
  clearHist() { hist = { ...NO_HIST }; render(); },
  clearMap() { Object.assign(zone, NO_ZONE); render(); $("zq")?.focus(); },
  clearTrophies() { trophySp = ""; render(); $("tsp").focus(); },
  clearQuest() { questQ = ""; render(); $("questq").focus(); },
  unpop() { closePop(); },
  uncoll() { $("cpop").hidePopover(); },
  closeInfo() { $("info").close(); },
  add() { addDialog(); },
  newRun() {
    const now = Date.now(); db.runs.push({ id: now, name: `Run ${db.runs.length + 1}`, start: Math.floor(now / 1000) }); db.run = now; save(); render(); $("rn" + now)?.select();
  },
  permap() { goTo("settings"); render(); $("permap").scrollIntoView({ block: "center" }); $("permap").focus({ preventScroll: true }); },
  later() { hideReminder = true; render(); },
  async resumeHome() { try { if (await home.requestPermission({ mode: "readwrite" }) === "granted") await syncHome(); } catch { homeState = "failed"; } render(); },
  connect() { $("connect").click(); },
  async home() { await chooseHome(); },
  import() { $("importInput").click(); },
  export() {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: "application/json" }));
    a.download = "cotw-fieldbook-backup.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
const NOT_IN_EXAMPLE = ["home", "resumeHome", "import", "export"];
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (example && NOT_IN_EXAMPLE.includes(d.act)) return toast([["This is the example", "Leave it first. Your own data is safe."]]);
  if (d.act) return ACTS[d.act](b);
  if (d.tab) { const moved = tab !== d.tab; if (moved) { goTo(d.tab); zone.view = zone.pick = null; spoil.sel = spoil.herd = spoil.here = spoil.view = spoil.from = null; } render(); scrollTo(0, moved && places[tab] || 0); if (tab === "zones" || herdFiles().length) poll(); }
  else if (d.map) chooseMap(d.map);
  else if (d.sort) { const [list, by] = d.sort.split(":"), o = sorts[list]; sorts[list] = { by, up: o.by === by ? !o.up : UP_FIRST.includes(by) }; if ($("zlist")) $("zlist").scrollTop = 0; render(); document.querySelector(`[data-sort="${d.sort}"]`)?.focus(); }
  else if (d.feed) feedAct(d.feed, d);
  else if (d.hview != null) { db.histView = d.hview; save(); render(); }
  else if (d.cup != null) openTrophies(d.cup);
  else if (d.fold) { const f = db.folded || []; db.folded = f.includes(d.fold) ? f.filter(k => k !== d.fold) : [...f, d.fold]; save(); render(); document.querySelector(`[data-fold="${CSS.escape(d.fold)}"]`)?.focus({ preventScroll: true }); }
  else if (d.hall != null || d.trophy || d.mount || d.mountSize != null || d.spotKind || d.spot || d.planZoom) lodgeAct(d);
  else if (d.delsess) {
    const was = db.sess, gone = +d.delsess, own = was.find(s => s.start === gone), old = !own && sessions().find(s => s.start === gone); if (!own && !old) return;
    if (own) { db.sessEnd = Math.max(db.sessEnd || 0, own.end || 0); db.sess = was.filter(s => s !== own); db.sessGone = [...(db.sessGone || []), own.start]; } else db.sessHid = [...(db.sessHid || []), [old.start, old.last]]; save(); render(); // an older one is worked out, so it's hidden
    toast([["Session removed", "Its harvests are still in your history."]], ["Undo", () => { if (own) { db.sessGone = db.sessGone.filter(t => t !== own.start); db.sess = [...db.sess, own].sort((a, b) => a.start - b.start); } else db.sessHid = db.sessHid.filter(x => x[0] !== old.start); save(); render(); }]);
  }
  else if (d.layer) { if (d.layer === "pressure") db.pressure = !pressureOn(); else db.layers = { ...db.layers, [d.layer]: !layer(d.layer) }; save(); render(); poll(); }
  else if (d.goherd) showLive(d.goherd);
  else if (d.holes) seeHoles(d.holes);
  else if (d.goquest) goQuest(+d.goquest, d.of);
  else if (d.questspot) questSpot(+d.of, d.questspot);
  else if (d.questkind != null) { db.questKind = d.questkind; save(); render(); }
  else if (d.questlist) { questList = d.questlist; $("zlist").scrollTop = 0; render(); $("zlist").scrollTop = 0; }
  else if (d.onmap) showOnMap(+d.onmap, d.sp, d.kill);
  else if (d.zsp != null) { zone.sp = zone.sp === d.zsp ? "" : d.zsp; render(); }
  else if (d.zone) pickOnMap([d.zone], true);
  else if (d.live) { db.live = d.live; if ($("zmap")?.dataset.pick) spoil.view = zone.view; spoil.sel = spoil.herd = spoil.here = null; zone.view = spoil.view; save(); render(); }
  else if (d.herd) { if (spoil.herd === d.herd && !spoil.sel) { spoil.herd = null; zone.view = spoil.view; showGuide(); } else openHerd(d.herd); }
  else if (d.track && tab === "feed") showLive(herds[zoneMap()].animals.find(a => a.key === d.track).group.key, d.track);
  else if (d.track) { if ($("zmap")?.dataset.pick) spoil.view = zone.view; spoil.sel = spoil.sel === d.track ? null : d.track; zone.view = spoil.sel || spoil.herd ? null : spoil.view; showGuide(); }
  else if (d.zoom) zoomZones(d.zoom);
  else if (d.show) { show = d.show; render(); }
  else if (d.del) {
    const k = db.kills.find(x => x.id === d.del);
    const at = [...document.querySelectorAll("[data-del]")].indexOf(b); if (!k) return;
    db.kills = db.kills.filter(x => x !== k); db.removed.push(k.id); save(); render(); document.querySelectorAll("[data-del]")[at]?.focus({ preventScroll: true });
    toast([[`Removed: ${spName(killSpecies(k))}`, when(k.time)]], ["Undo", () => { db.removed = db.removed.filter(id => id !== k.id); if (!db.kills.some(x => x.id === k.id)) db.kills.push(k); save(); render(); }]);
  }
  else if (d.coll) openColl(b);
  else if (d.animal) { $("cpop").hidePopover(); openInfo(d.animal); }
  else if (d.delrun) {
    const r = db.runs.find(x => x.id === +d.delrun);
    if (!r) return; const was = db.run; db.runs = db.runs.filter(x => x !== r); if (was === r.id) db.run = 0; save(); render();
    toast([[`Removed: ${esc(r.name)}`, "Its harvests are still in your history."]], ["Undo", () => { addRuns([r]); db.run = was; save(); render(); }]);
  }
});
// The filters stay in view, so a change made far down starts the new list at its top.
function toCards() { const y = $("grid").getBoundingClientRect().top + scrollY - document.querySelector("header").offsetHeight - document.querySelector(".filters").offsetHeight - 6; if (scrollY > y) scrollTo(0, y); }
document.addEventListener("keydown", e => { // Enter in a search field goes to what was found
  if (e.key !== "Enter" || e.isComposing) return;
  if (e.target.id === "mq" && mapQ.trim()) findMap()?.[0]?.click();
  if (e.target.id === "zq" && zone.q.trim() && onMap.size) {
    const all = [...onMap.values()]; if (all.length === 1) { if (zone.pick?.[0] !== all[0].key) pickOnMap([all[0].key], true); return; }
    const x0 = Math.min(...all.map(o => o.x)), x1 = Math.max(...all.map(o => o.x)), y0 = Math.min(...all.map(o => o.z)), y1 = Math.max(...all.map(o => o.z)), s = Math.min(8792, Math.max(1200, 1.25 * Math.max(x1 - x0, y1 - y0))); zone.view = { x: (x0 + x1 - s) / 2, y: (y0 + y1 - s) / 2, s }; drawZones(shown);
  }
});
document.addEventListener("input", e => { if (e.target.id === "mq") { mapQ = e.target.value; findMap(); } if (e.target.id === "questq") { questQ = e.target.value; render(); } if (e.target.id === "zq") { zone.q = e.target.value; if ($("zlist")) $("zlist").scrollTop = 0; render(); } if (e.target.id === "q") { filter.q = e.target.value; $("grid").innerHTML = cards(); toCards(); } });
document.addEventListener("change", async e => {
  const t = e.target, d = t.dataset;
  if (d.own) { db.owned = t.checked ? [...db.owned, +d.own] : db.owned.filter(m => m !== +d.own); save(); const y = scrollY; render(); scrollTo(0, y); document.querySelector(`[data-own="${d.own}"]`).focus(); }
  else if (d.setmap) { const k = db.kills.find(x => x.id === d.setmap); k.map = +t.value; k.sure = true; delete k.at; save(); render(); }
  else if (d.alias && t.value) { db.aliases[d.alias] = t.value; for (const k of db.kills) if (String(k.gid) === d.alias && !k.sure) Object.assign(k, guessMap(t.value, k.time)); save(); render(); }

  else if (d.hist) { hist[d.hist] = t.value; render(); }
  else if (d.spoil) { spoil[d.spoil] = t.type === "checkbox" ? t.checked : t.value; if (d.spoil === "mine") nearestFirst(!!t.value); if ($("zlist")) $("zlist").scrollTop = 0; render(); }
  else if (t.id === "zsp") { zone.sp = t.value; render(); }
  else if (t.id === "mapsel") chooseMap(t.value);
  else if (t.id === "fsp") { feed.sp = t.value; $("zlist").scrollTop = 0; render(); drawPip(); }
  else if (t.id === "tsp") { trophySp = t.value; $("zlist").scrollTop = 0; render(); }
  else if (t.id === "h12") { db.h12 = t.checked; save(); render(); drawPip(); }
  else if (t.id === "hallsel") lodgeAct({ hall: t.value });
  else if (d.fset) { db.feed = { ...feedSet(), [d.fset]: t.type === "checkbox" ? t.checked : +t.value }; feed.checked = 0; save(); render(); }
  else if (d.fcheck) { const off = feedOff(); t.checked ? off.delete(d.fcheck) : off.add(d.fcheck); feedSave({ off: [...off] }); render(); drawPip(); }
  else if (d.falert) { const a = new Set(feedSet().alert); t.checked ? a.add(d.falert) : a.delete(d.falert); feedSave({ alert: [...a] }); render(); }
  else if (t.id === "zhas") { zone.has = t.value; render(); }
  else if (t.id === "zkind") { zone.kind = t.value; render(); const L = $("zlist"), h = zone.kind && [...L.querySelectorAll(".sec")].pop(); if (h) L.scrollTop += h.getBoundingClientRect().top - L.getBoundingClientRect().top; }
  else if (t.id === "zneed") { zone.need = t.value; render(); }
  else if (t.id === "spoilers") { db.spoilers = t.checked; forgetHerds(); if (!t.checked) feedForget(); save(); render(); $("spoilers").closest("details").open = true; $("spoilers").focus({ preventScroll: true }); }
  else if (t.id === "zhour") { zone.hour = t.value; render(); }
  else if (t.id === "run") { db.run = +t.value; save(); render(); }
  else if (t.id === "fcls") { filter.cls = t.value; render(); toCards(); }
  else if (t.id === "ftier") { filter.tier = t.value; render(); toCards(); }
  else if (t.id === "fown") { filter.own = t.checked; render(); toCards(); }
  else if (t.id === "permap") { db.perMap = t.checked; save(); render(); }
  else if (t.id === "sound") { db.sound = t.checked; save(); if (t.checked) { wakeAudio(); await audio.resume(); chime(); } }
  else if (d.runname) { db.runs.find(r => r.id === +d.runname).name = t.value.trim() || "Run"; save(); render(); }
  else if (d.runstart) { const s = readWhen($(`rs${d.runstart}d`).value, $(`rs${d.runstart}t`).value); if (s != null) db.runs.find(r => r.id === +d.runstart).start = s; save(); render(); }
  else if (t.id === "importInput") {
    try { const n = mergeImport(JSON.parse(await t.files[0].text())); save(); render(); alert(`Imported: ${count(n.kills, "harvest")}, ${count(n.sess, "session")}. Your own settings stayed as they were.`); } catch { alert("That file isn't a COTW Fieldbook backup."); }
    t.value = "";
  }
});
