/* =====================================================================
   NEW HARVEST MESSAGE
   ===================================================================== */
let audio = null, toastTimer = 0;
const wakeAudio = () => { if (!db.sound) return; audio ??= new AudioContext(); if (audio.state !== "running") audio.resume(); };
addEventListener("pointerdown", wakeAudio); addEventListener("keydown", wakeAudio);
function chime() {
  if (!db.sound || audio?.state !== "running") return;
  [[660, 0], [880, .15]].forEach(([pitch, at]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = pitch; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .55);
  });
}
function toast(lines, act) {
  const card = document.createElement("div"); card.innerHTML = `${lines.map(([a, b, ev]) => `<p>${ev ? `<button class="link" data-feed="open" data-ev="${ev}">${esc(a)}</button>` : esc(a)}</p>${b ? `<small>${esc(b)}</small>` : ""}`).join("")}<div class="row">${act ? `<button class="do">${act[0]}</button>` : ""}<button class="shut">Close</button></div>`;
  card.onclick = e => { if (e.target.closest("button")) card.remove(); if (e.target.closest(".do")) act[1](); };
  $("toast").append(card); while ($("toast").children.length > 4) $("toast").firstChild.remove();
  hideToastSoon();
}
// The countdown only runs while you can see the message, so it's still there when you come back from the game.
function hideToastSoon() { clearTimeout(toastTimer); if (!document.hidden && !$("toast").matches(":hover")) toastTimer = setTimeout(() => { $("toast").innerHTML = ""; }, 12000); }
document.addEventListener("visibilitychange", hideToastSoon); $("toast").onmouseenter = $("toast").onmouseleave = () => hideToastSoon();
function describe(k, list) {
  const sp = killSpecies(k); if (!sp) return ["New harvest: unknown animal", "Choose which one it was on the Collection screen."];
  const others = db.kills.filter(x => x !== k && (!db.run || runOf(x) === runOf(k)) && (!list.includes(x) || list.indexOf(x) < list.indexOf(k)));
  const same = others.filter(x => killSpecies(x) === sp), here = progress(k.map, [...others, k]), fur = furOf(k), top = x => Math.max(0, ...same.map(y => y[x] || 0)), bits = [], sameHere = same.filter(x => !db.perMap || x.map === k.map);
  if (k.tier !== "none") bits.push(TIER_NAME[k.tier] + (k.score ? " " + k.score.toFixed(1) : ""));
  if (fur) bits.push((sameHere.some(x => furOf(x)?.[0] === fur[0]) ? "" : "new fur: ") + FUR_NAMES[fur[0]] + (fur[4] ? "" : fur[3] > 1 ? ` (${RARITY[fur[3]].toLowerCase()})` : ""));
  if (same.length && k.score > top("score")) bits.push("your best score for this animal");
  if (same.length && k.dist > top("dist")) bits.push(`your longest shot for this animal, ${k.dist.toFixed(0)} m`);
  if (k.tier === "greatone") return [`Great One! ${spName(sp)}`, bits.join(", ")];
  const fresh = here.got.has(sp) && !sameHere.length;
  return [fresh ? `New species: ${spName(sp)}, ${here.got.size}/${here.list.length} on ${mapName(k.map)}` : `New harvest: ${spName(sp)}`, bits.join(", ")];
}
function announce(list, loud) {
  list = list.map(k => db.kills.find(x => x.id === k.id)).filter(Boolean); // the history file may have been merged in meanwhile
  if (!list.length) return;
  toast(list.length > 3 ? [[`${list.length} new harvests`, "They're in your history."]] : list.map(k => describe(k, list)));
  if (loud) chime();
}
// Adds what a backup has and this history doesn't: harvests, sessions, runs and names given to unknown animals. Settings stay, except the clock if none was chosen here yet. Returns how many harvests and sessions.
function mergeImport(o) {
  if (!Array.isArray(o?.kills)) throw new Error("no history");
  const kills = addMissing(db.kills, o.kills), ends = s => s.end || s.last || s.start;
  const sess = (o.sess || []).filter(s => s && Number.isFinite(s.start) && s.end && !db.sess.some(x => s.start <= ends(x) && x.start <= ends(s)));
  db.sess = [...db.sess, ...sess].sort((a, b) => a.start - b.start); db.sessGone = (db.sessGone || []).filter(t => !sess.some(s => s.start === t)); addRuns(runsOf(o)); db.removed = joinRemoved(db.kills, db.removed, o.removed);
  for (const [id, sp] of Object.entries(o.aliases || {})) if (SPECIES[sp]) db.aliases[id] = sp;
  if (db.h12 == null && o.h12 != null) db.h12 = !!o.h12;
  return { kills, sess: sess.length };
}
