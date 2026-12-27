// Missions. MISSIONS has what the game's files say, db.missions how far the player is.
// Names of locked missions, and steps that come later, are spoilers.
const plenty = n => n.toLocaleString("en"), questOrders = {};
// The order of the lists: the main story first, then the side missions giver by giver ("Hope #1", "Hope #2"). Within that, a mission comes after the ones it needs.
function questOrder(m) {
  if (questOrders[m]) return questOrders[m]; const all = MISSIONS[m] || [], by = new Map(all.map(q => [q[0], q])), line = [], seen = new Set();
  const add = q => { if (seen.has(q[0])) return; seen.add(q[0]); for (const n of [...q[6], ...q[8]]) if (by.has(n)) add(by.get(n)); line.push(q); }; all.forEach(add);
  const giver = q => q[2].match(/^(.+?) ?#\d+$/)?.[1] || "", first = new Map(); line.forEach((q, i) => { const g = giver(q); if (g && !first.has(g)) first.set(g, i); });
  const at = new Map(line.map((q, i) => [q[0], [q[1] ? 0 : 1, first.get(giver(q)) ?? i, i]])); return questOrders[m] = [...all].sort((a, b) => { const x = at.get(a[0]), y = at.get(b[0]); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
}
function questsOn(m) {
  const mine = db.missions?.[m] || {};
  return questOrder(m).map(([id, main, name, todo, story, reward, needs, steps, either, opens]) => {
    const at = mine[id], state = at === 1 ? "done" : at ? "active" : "locked";
    return { id, main, state, needs, either, opens, reward, name: name, todo: todo || "", story: story, steps: steps.map(([sid, text, need, how, also, xz]) => {
      const [done = 0, st = 0] = (state === "active" && at[sid]) || [];
      return { id: sid, text: text, need, done: state === "done" || st === 4 ? need : Math.min(done, need), optional: !!(how & 1), later: state === "active" && !st && !!(how & 2), ok: state === "done" || st === 4, skipped: st === 3, now: st === 2, also: alsoNeeded(also), about: also.about || [], spots: Array.from({ length: xz.length / 2 }, (_, i) => [xz[2 * i], xz[2 * i + 1]]) };
    }) };
  });
}
// What the game checks although its own text doesn't say so.
function alsoNeeded(a) {
  const or = l => l.map(x => `<b>${x}</b>`).join(" or "), out = [];
  if (a.where) out.push(`Where ${or(a.where.map(w => esc(w)))}`); if (a.area) out.push("Only in the area <b>marked in the game</b>");
  if (a.animals) out.push(`Counts ${or(a.animals.map(k => esc(spName(k))))}`); if (a.sex) out.push(`Only <b>${a.sex[0]}</b>`); if (a.time) out.push(`At <b>${a.time[0]}</b>`);
  if (a.from) out.push(`From a ${or(a.from.map(x => x === "stand" ? "hunting stand" : "ground blind"))}`); if (a.weapon) out.push(`With a ${or(a.weapon)}`);
  if (a.least) out.push(`From at least <b>${a.least} m</b>`); if (a.most) out.push(`From at most <b>${a.most} m</b>`); if (a.check) out.push("Must pass the <b>harvest check</b>"); for (const x of a.more || []) out.push(`<b>${esc(x)}</b>`); return out;
}
function questCount(m) { const all = MISSIONS[m] || [], mine = db.missions?.[m] || {}; return { list: all, got: { size: all.filter(q => mine[q[0]] === 1).length } }; }
const questsActive = m => Object.values(db.missions?.[m] || {}).filter(x => x !== 1).length;
let questQ = "", questList = ""; const questOpen = new Map(); // which ones the player opened or closed
function questsBefore(q, all) { // everything unfinished that has to be done first
  const by = new Map(all.map(x => [x.id, x])), open = n => by.get(n) && by.get(n).state !== "done";
  const go = (x, seen) => { const out = new Set(); for (const n of x.needs) if (open(n) && !seen.has(n)) { out.add(by.get(n)); for (const y of go(by.get(n), new Set([...seen, n]))) out.add(y); }
    if (x.either.length && x.either.every(open)) { const ways = x.either.filter(n => !seen.has(n)).map(n => new Set([by.get(n), ...go(by.get(n), new Set([...seen, n]))])).sort((a, b) => a.size - b.size); for (const y of ways[0] || []) out.add(y); } return out; };
  return [...go(q, new Set([q.id]))];
}
// What sets a mission off besides other missions: finding an animal, going somewhere, or something on the map that the game's files don't describe.
function questStart(q) {
  const o = q.opens, or = l => l.map(x => `<b>${esc(x)}</b>`).join(" or "); if (!o) return q.needs.length || q.either.length ? "" : "Starts <b>by itself</b>";
  if (o.animals) { const how = [["spotted", "spot"], ["heard", "hear"], ["tracked", "track"], ["shot", "shoot"], ["harvested", "harvest"]].filter(([k]) => o.how?.includes("animal_" + k)).map(([, w]) => w); return `${how.length > 1 ? "Find" : (how[0] || "find").replace(/^./, c => c.toUpperCase())} ${or(o.animals.map(spName))}`; }
  if (o.where) return q.needs.length ? "" : `Go to ${or(o.where)}`; return q.needs.length || q.either.length ? "" : "Found <b>on the map</b>";
}
function questCard(q, all, m) {
  const see = x => db.spoilers || x.state !== "locked", link = x => `<button class="link" data-goquest="${x.id}">${esc(x.name)}</button>`, mark = x => x.state === "done" ? " ✓" : "";
  const names = (list, word) => { const open = list.filter(see), shut = list.length - open.length; return open.map(x => `<span>${link(x)}${mark(x)}</span>`).join("") + (shut ? `<span class="soft">${open.length ? "and " : ""}${shut} locked ${word}${shut === 1 ? "" : "s"}</span>` : ""); };
  const needs = all.filter(x => q.needs.includes(x.id)), start = questStart(q), next = all.filter(x => x.needs.includes(q.id) || x.either.includes(q.id)), [cash, xp, items] = q.reward, steps = q.steps.filter(s => db.spoilers || !s.later), later = q.steps.length - steps.length, wait = q.state === "locked" ? questsBefore(q, all) : [], left = q.steps.filter(s => !s.optional && !s.ok).length;
  const gifts = [cash && `<span><b>${plenty(cash)}</b> cash</span>`, xp && `<span><b>${plenty(xp)}</b> XP</span>`, ...items.map(i => `<span><b>${esc(i)}</b></span>`)].filter(Boolean).join("");
  return `<details class="note quest${q.state === "active" ? "" : " off"}" data-quest="${m}:${q.id}"${questOpen.get(m + ":" + q.id) ?? q.state === "active" ? " open" : ""}><summary><span class="facts"><b>${esc(q.name)}</b>${q.state === "active" && left ? `<span>${count(left, "step")} left</span>` : ""}${q.state === "active" || !items.length ? "" : `<span class="gun">${esc(items[0])}</span>`}${q.state === "locked" ? `<span class="end">${!wait.length ? questStart(q) : wait.length === 1 && wait[0].state === "active" ? `<b title="After ${esc(wait[0].name)}">Next</b>` : `<b>${wait.length}</b> before it`}</span>` : ""}</span></summary>
  ${q.todo ? `<p>${esc(q.todo)}</p>` : ""}<ol class="steps">${steps.map(s => `<li class="${s.ok ? "ok" : ""}"><span class="tick">${s.ok ? "✓" : ""}</span><span>${esc(s.text)}${s.optional && !/optional|optionnel|facultatif/i.test(s.text) ? ' <span class="soft">Optional</span>' : ""}${s.skipped ? ' <span class="soft">Skipped</span>' : ""}${s.also.length && !s.ok ? `<span class="facts also" title="The game checks this, but its own text doesn't say so">${s.also.map(x => `<span>${x}</span>`).join("")}</span>` : ""}${s.ok ? "" : s.about.map(k => `${s.about.length > 1 ? `<span class="soft">${esc(spName(k))}</span>` : ""}${checkNeeds(k)}`).join("")}</span><span class="num">${s.need > 1 ? q.state === "active" ? `<b>${s.done}</b> / ${s.need}` : `× ${s.need}` : ""}${s.now && s.spots.length ? ` <button class="link" data-questspot="q:${s.id}:0" data-of="${m}">On the map</button>` : ""}</span></li>`).join("")}${later ? `<li><span></span><span class="soft">${count(later, "more step")} after this</span></li>` : ""}</ol>
  ${!q.story ? "" : q.todo ? `<details class="tale" data-quest="${m}:${q.id}:story"${questOpen.get(`${m}:${q.id}:story`) ? " open" : ""}><summary>Story</summary><p>${esc(q.story)}</p></details>` : `<p class="story">${esc(q.story)}</p>`}<dl><dt>Reward</dt><dd>${gifts || '<span class="soft">None</span>'}</dd><dt>Unlocked by</dt><dd>${needs.length ? names(needs, "mission") : ""}${q.either.length ? `${q.either.length > 1 || needs.length ? `<span class="soft">${needs.length ? "and one of" : "One of"}</span>` : ""}${names(all.filter(x => q.either.includes(x.id)), "mission")}` : ""}${start ? `<span>${start}</span>` : ""}</dd>${next.length ? `<dt>Unlocks</dt><dd>${names(next, "mission")}</dd>` : ""}</dl></details>`;
}
function missionsTab() {
  const m = zoneMap(), all = questsOn(m), find = plain(questQ.trim()), ofKind = k => all.filter(q => !k || (k === "main") === !!q.main), kind = ofKind(db.questKind).length ? db.questKind || "" : "", pool = ofKind(kind), of = s => pool.filter(q => q.state === s), active = of("active"), done = of("done"), locked = of("locked"), started = !!db.missions?.[m];
  const bare = s => s.replace(/<[^>]*>/g, "").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c)), fits = q => !find || [q.name, q.todo, ...(q.state === "locked" && !db.spoilers ? [] : q.reward[2]), ...q.steps.filter(s => db.spoilers || !s.later).flatMap(s => [s.text, ...s.also.map(bare)])].some(t => plain(t).includes(find));
  // The main story first, under its own title when both kinds are shown.
  const group = qs => { const its = qs.filter(fits), parts = [["Main story", its.filter(q => q.main)], ["Side missions", its.filter(q => !q.main)]].filter(([, l]) => l.length); return parts.map(([name, l]) => `${kind ? "" : `<h4>${name} <span class="n">${l.length}</span></h4>`}${l.map(q => questCard(q, all, m)).join("")}`).join("") || '<p class="soft">No mission here fits.</p>'; };
  const count = k => { const l = ofKind(k); return `${l.filter(q => q.state === "done").length}/${l.length}`; }, seg = [["", "All"], ["main", "Main story"], ["side", "Side missions"]].filter(([k]) => !k || ofKind(k).length).map(([k, n]) => `<button data-questkind="${k}" aria-pressed="${kind === k}">${n}<span class="n">${count(k)}</span></button>`).join("");
  const show = questList || (db.spoilers ? "locked" : "done"), nMain = locked.filter(q => q.main).length, secret = `<p class="counts">${nMain ? fact(nMain, "main story") : ""}${locked.length - nMain ? fact(locked.length - nMain, "side missions") : ""}</p><p class="soft">Their names and steps are spoilers.</p><button data-tab="settings">Open Settings to show them</button>`;
  const right = show === "locked" ? !locked.length ? '<p class="soft">Nothing is locked any more.</p>' : db.spoilers ? group(locked) : secret : done.length ? group(done) : `<p class="soft">${kind === "main" ? "No main story mission" : "No mission"} done here yet.</p>`;
  const nothing = !dir && !db.missions ? "Connect your saves first. Your missions then appear here." : !started ? "You haven't started any missions here yet. Play this map once and they appear." : kind ? `No active ${kind === "main" ? "main story" : "side"} mission here.` : "No active mission here.";
  return backupNote() + `<div class="top"><h2>${esc(MAPS[m].name)}</h2>${wikiLink(m, MAPS[m].name)}<p class="counts">${freshness()}</p></div>
  <div class="row filters"><div class="seg" role="group" aria-label="Kind of mission">${seg}</div><input type="search" id="questq" placeholder="Find a mission" aria-label="Find a mission on this map" title="By its name, what you have to do, where, or an animal" value="${esc(questQ)}">${questQ ? '<button data-act="clearQuest">Clear filters</button>' : ""}</div>
  <div class="quests${active.length ? "" : " solo"}"><div><h3 class="top2">Active<span class="n">${active.length}</span></h3>${active.length ? group(active) : `<p class="soft">${nothing}</p>`}</div>
  <div><div class="seg" role="group" aria-label="Other missions">${[["locked", "Locked", locked], ["done", "Done", done]].map(([k, n, l]) => `<button data-questlist="${k}" aria-pressed="${show === k}">${n}<span class="n">${l.length}</span></button>`).join("")}</div><div id="zlist">${right}</div></div></div>`;
}
function goQuest(id, of) { // opens a mission on its own screen, wherever it was clicked. of: its map, if that isn't the one on screen
  if (of != null) map = String(of); const m = zoneMap(), q = questsOn(m).find(q => q.id === id); if (!q) return; if (tab !== "missions") goTo("missions");
  questQ = ""; if (db.questKind && (db.questKind === "main") !== !!q.main) { db.questKind = ""; save(); } if (q.state !== "active") questList = q.state; questOpen.set(m + ":" + id, true); render();
  const e = document.querySelector(`.quest[data-quest="${m}:${id}"]`); if (!e) return; e.scrollIntoView({ block: "nearest" }); e.querySelector("summary").focus({ preventScroll: true });
}
function questSpot(m, key) { if (!layer("quests")) { db.layers = { ...db.layers, quests: true }; save(); } showOnMap(m); pickOnMap([key], true); }
