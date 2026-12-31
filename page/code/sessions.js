// Sessions: they start by themselves when the game saves, or when the player presses Start, and the player can end them. db.sess holds them as { start, end, last } in seconds. The running one has no end, last is the newest save seen in it, and auto marks one that started by itself.
// Before db.byHand they were worked out: kills and saves less than 90 minutes apart, from db.plays (when the game was saving, as [first, last]) and db.ends. Those two aren't added to any more.
// The game saves once more while it closes, so saves in the 10 minutes after the end don't wake the page.
const SESSION_GAP = 90 * 60, SESSION_QUIET = 20 * 60, CLOSING = 10 * 60;
const running = () => { const s = db.sess.at(-1); return s && !s.end ? s : null; };
const playedSince = t => db.kills.some(k => k.src !== "manual" && k.time > t);
const ended = () => { const e = db.sess.at(-1)?.end || 0; return e > 0 && lastSave / 1000 < e + CLOSING && gameAt <= e && !playedSince(e); }; // ended, and not playing again since
const sessionButton = both => running() ? `<button data-act="endsession" class="stop" title="Use it just before you close the game">End session</button>${both ? '<button data-act="startsession" title="Ends this one and starts the next">New session</button>' : ""}` : '<button data-act="startsession" title="Everything you harvest from now on counts for this session. It also starts by itself when you play.">Start session</button>';
// Closes a session. One that started by itself, lasted under 2 minutes and has nothing in it isn't worth a line.
const nothingIn = s => !s.found?.length && !s.quests?.length && !db.kills.some(k => k.src !== "manual" && k.time >= s.start && k.time <= s.end) && !Object.values(db.zones || {}).some(z => z.list.some(z => z.seen >= s.start && z.seen <= s.end + 600));
function closeSession(s, end, how) { // how: "forgot" when it ended by itself, "quiet" for no message
  s.end = end; const idle = s.auto && end - s.start < 120 && nothingIn(s); db.sessEnd = Math.max(db.sessEnd || 0, end);
  if (idle) db.sess = db.sess.filter(x => x !== s); else if (how !== "quiet") tellSession(s, how === "forgot"); return !idle;
}
// Both read the folder once more first, so the last harvest and the current map count.
async function startSession() {
  if (dir && running()) await poll();
  const now = Math.floor(Date.now() / 1000), old = running(), on = old?.maps?.at(-1)[0]; if (old) closeSession(old, now);
  mapSign = 0; db.sess = [...db.sess, { start: now, last: now, ...(on != null ? { maps: [[on, now]], load: old.load } : {}) }]; save(); render(); status(); poll();
}
async function endSession() {
  if (dir) await poll(); const s = running(); if (!s) return render();
  if (!closeSession(s, Math.floor(Date.now() / 1000))) toast([["Session over: nothing harvested", "It lasted under 2 minutes, so it isn't kept."]]);
  save(); render(); status();
}
function resumeSession() { const s = db.sess.at(-1); if (s) delete s.end; save(); render(); status(); }
// A session the player forgot to end stops at its last save: once the game hasn't saved for 90 minutes, or when the page was closed and the game was started again more than 90 minutes later, or next saved more than 6 hours later.
function sessionTick() {
  if (!dir || !lastSave) return;
  const t = Math.floor(lastSave / 1000), now = Math.floor(Date.now() / 1000); let s = running(), moved = false, changed = false;
  if (s) {
    const seen = Math.max(s.start, s.last || 0), away = gameAt - seen > SESSION_GAP || t - seen > 6 * 3600;
    if (!away) { if (t - seen >= 60) { s.last = t; moved = true; } changed = trackMap(s, seen); }
    if (away || now - Math.max(seen, t) > SESSION_GAP) { closeSession(s, away ? seen : Math.max(seen, t), "forgot"); s = null; changed = true; }
  }
  // The game saved something: a session starts. It counts from when the game was started, else from when the map was loaded, or from the first harvest of this stretch.
  const from = Math.max(db.sessEnd || 0, db.sess.at(-1)?.end || 0, db.byHand), closing = db.sessEnd && t < db.sessEnd + CLOSING && gameAt <= db.sessEnd && !playedSince(db.sessEnd);
  if (!s && !ended() && t > from + 60 && !closing) {
    let start = gameAt > from && gameAt <= t ? gameAt : mapAt > from && mapAt < t && t - mapAt < 12 * 3600 ? mapAt : t;
    for (const k of db.kills.filter(k => k.src !== "manual" && k.time > from).sort((a, b) => b.time - a.time)) if (start - k.time < SESSION_GAP) start = Math.min(start, k.time);
    s = { start, last: t, auto: true }; mapSign = 0; db.sess = [...db.sess, s]; give(s); mapsSince(s); trackMap(s, start); changed = true;
    if (now - t > SESSION_QUIET) closeSession(s, t, "quiet"); // the page wasn't open while it was played
  }
  if (finds.length || questNews.length) { s ||= ended() ? db.sess.at(-1) : null; if (s) { give(s); changed = true; } finds = []; questNews = []; } // the game often saves the last ones while it closes
  lookedAt = now;
  if (moved || changed) save();
  if (changed && (tab === "history" || tab === "feed")) render();
}
// Which map was played when: s.maps holds [map, from], each until the next one or the end of the session, s.load the last load that's in it. The game writes the map's number when it loads one, and again when it's left.
// map is null while it isn't known: from the start until the game shows which map it's on, and when maps were loaded while the page was closed (seen: the last save before that).
const onto = (list, m, at) => { const last = list.at(-1); if (at - last[1] < 60) last[0] = m; else if (last[0] !== m) list.push([m, at]); }; // under a minute is a loading screen or a wrong click
// A new session's maps, from every load the folder still shows.
function mapsSince(s) { const seen = loads.filter(l => l[0] >= s.start); if (!seen.length) return; s.maps = [[null, s.start]]; for (const [at, m] of seen) onto(s.maps, m, at); s.load = mapAt; }
function trackMap(s, seen) {
  if (currentMap == null || !mapAt) return false;
  const now = Math.floor(Date.now() / 1000), was = JSON.stringify([s.maps, s.load]), list = s.maps ??= [[null, s.start]];
  if (s.load !== mapAt) {
    s.load = mapAt;
    if (mapAt >= s.start) {
      if (list.at(-1)[0] != null && mapAt - lookedAt > 120) { const to = Math.max(list.at(-1)[1], Math.min(seen, mapAt)); if (mapAt - to >= 60) list.push([null, to]); }
      onto(list, currentMap, mapAt);
    }
  }
  // Started on a map loaded before: the game saves just before it loads a map too, so wait a minute for that first.
  const last = list.at(-1), saved = Math.floor(lastSave / 1000);
  if (last[0] == null && mapAt <= last[1] && mapAt >= gameAt && saved >= last[1]) { mapSign ||= saved; if (now - mapSign > 60) last[0] = currentMap; }
  return JSON.stringify([s.maps, s.load]) !== was;
}
function give(s) { const all = new Map((s.found || []).map(f => [f[0] + ":" + f[1], f])); for (const f of finds) if (!(all.get(f[0] + ":" + f[1])?.[2] > f[2])) all.set(f[0] + ":" + f[1], f); if (all.size) s.found = [...all.values()]; finds = [];
  const list = new Map((s.quests || []).map(q => [q[0] + ":" + q[1], q])); for (const q of questNews) { const k = q[0] + ":" + q[1], o = list.get(k); list.set(k, o ? [q[0], q[1], o[2] | q[2], o[3] + q[3], ...(q.length > 4 ? q.slice(4) : o.slice(4))] : q); }
  if (list.size) s.quests = [...list.values()]; questNews = [];
}
// A session's missions: finished, started, moved forward, and what the finished ones gave.
function sessionQuests(s) {
  const x = { done: [], fresh: [], moved: [], steps: 0, cash: 0, xp: 0, items: [] };
  for (const [m, id, flags, steps, step, count] of s.quests || []) {
    const q = (MISSIONS[m] || []).find(q => q[0] === id); if (!q) continue; const name = `<button class="link" data-goquest="${id}" data-of="${m}" title="${esc(MAPS[m].name)}">${esc(q[2])}</button>`; x.steps += steps;
    if (flags & 2) { x.done.push(name); x.cash += q[5][0]; x.xp += q[5][1]; x.items.push(...q[5][2]); continue; }
    const at = count && q[7].find(t => t[0] === step);
    if (steps || at || flags & 1) (flags & 1 ? x.fresh : x.moved).push(`${name}${steps ? ` <b>${steps}</b> ${noun(steps, "step")}` : ""}${at ? ` <span class="soft">${esc(at[1])}</span> <b>${count} / ${at[2]}</b>` : ""}`);
  }
  return x;
}
// Found places by map and kind: the names of those visited, and how many others were found, built, taken or hit.
function foundPlaces(found = []) {
  const out = []; for (const [m, id, s] of found) {
    const p = (PLACES[m] || []).find(p => p[0] === id); if (!p) continue; const [, kind, , , name] = p, been = beenTo(kind, s); let g = out.find(g => g.m === m && g.kind === kind); if (!g) out.push(g = { m, kind, names: [], counts: {} });
    if (name && been && !isItem(kind)) g.names.push(name); else { const how = been ? beenWord(kind) : "found"; g.counts[how] = (g.counts[how] || 0) + 1; }
  }
  return out.sort((a, b) => a.kind - b.kind);
}
function sessions() {
  const own = db.kills.filter(k => k.src !== "manual"), out = [], old = own.filter(k => k.time < db.byHand);
  for (const [a, b] of [...(db.plays || []), ...old.map(k => [k.time, k.time])].sort((a, b) => a[0] - b[0])) { const l = out.at(-1); if (l && a - l.last < SESSION_GAP && !(db.ends || []).some(e => e >= l.last && e < a)) l.last = Math.max(l.last, b); else out.push({ start: a, last: b }); }
  const fill = (s, from) => ({ ...s, kills: from.filter(k => k.time >= s.start && k.time <= s.last).sort((a, b) => a.time - b.time) });
  return [...out.map(s => fill(s, old)).filter(s => (s.kills.length || s.last - s.start >= 120) && !(db.sessHid || []).some(([a, b]) => s.start >= a && s.last <= b)), ...db.sess.map(s => fill({ start: s.start, found: s.found, quests: s.quests, maps: s.maps, last: s.end || Math.max(s.start, Math.floor(Date.now() / 1000)), live: !s.end, own: true }, own))]; // one without kills is a session too
}
// What each harvest was the first of, compared with everything before it in the same run, and on the same map if each counts on its own.
function firsts() {
  const seen = new Set(), out = new Map(), first = key => !seen.has(key) && !!seen.add(key);
  for (const k of [...db.kills].sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1))) {
    const sp = killSpecies(k); if (!sp) continue; const at = [runOf(k), sp, db.perMap && k.map].join(), fur = furOf(k);
    out.set(k, { species: first(at), fur: !!fur && first(`${at}:${fur[0]}`), medal: k.tier !== "none" && first(`${at}:${k.tier}`) });
  }
  return out;
}
function sessionStats(s, isFirst = firsts()) {
  const x = { species: [], furs: [], medals: [] };
  for (const k of s.kills) {
    const f = isFirst.get(k); if (!f) continue; const name = spName(killSpecies(k));
    if (f.species) x.species.push(name);
    if (f.fur) x.furs.push(`${name}, ${FUR_NAMES[furOf(k)[0]].toLowerCase()}`);
    if (f.medal) x.medals.push(`${name}, ${TIER_NAME[k.tier].toLowerCase()}`);
  }
  x.best = [...s.kills].sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || (b.score || 0) - (a.score || 0))[0]; x.far = [...s.kills].sort((a, b) => (b.dist || 0) - (a.dist || 0))[0];
  x.zones = Object.values(db.zones || {}).flatMap(z => z.list).filter(z => z.seen >= s.start && z.seen <= s.last + 600).length; return x;
}
const span = s => { const m = Math.round((s.last - s.start) / 60); return m < 1 ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
// The stretches of a session, each on one map. Empty when none is known in older sessions, which only have the maps of their harvests.
function stretches(s) {
  const out = []; (s.maps || []).forEach(([m, from], i, all) => { const a = Math.max(from, s.start), b = Math.min(all[i + 1]?.[1] ?? s.last, s.last); if (b < a || b === a && i) return; if (out.length && out.at(-1).m === m) out.at(-1).to = b; else out.push({ m, from: a, to: b }); });
  return out.some(x => x.m != null) ? out : [];
}
const mapName = m => MAPS[m]?.name || (m == null ? "Unknown map" : `Map ${m}`), mapTone = m => `--h:${(30 + m * 137.5) % 360};--l:${[0, 14, -8][Math.floor(m / 8) % 3]}%`, lasted = n => span({ start: 0, last: n }) || "under 1 min";
// A session as a line: coloured by map, a mark for each harvest, and how long each map was played. Without known times only the maps with a harvest.
function timeline(s) {
  const parts = stretches(s), all = Math.max(1, s.last - s.start), at = t => ((t - s.start) / all * 100).toFixed(2) + "%", total = new Map();
  if (!parts.length) { const on = [...new Set(s.kills.map(k => k.map))].filter(m => MAPS[m]); return on.length ? `<span class="tl facts">${on.map(m => `<span class="key" style="${mapTone(m)}">${esc(mapName(m))}</span>`).join("")}</span>` : ""; }
  for (const p of parts) total.set(p.m, (total.get(p.m) || 0) + p.to - p.from); if (total.get(null) < 60) total.delete(null);
  const name = m => m == null ? "Map not known" : mapName(m), look = m => m == null ? '"' : `" style="${mapTone(m)}"`;
  return `<span class="tl"><span class="bar">${parts.map((p, i) => `<span class="${p.m == null ? "gap" : ""}${i === parts.length - 1 ? " end" : ""}" style="${p.m == null ? "" : mapTone(p.m) + ";"}left:${at(p.from)};width:${i === parts.length - 1 ? at(s.start + p.to - p.from) : `calc(${at(s.start + p.to - p.from)} - 2px)`}" title="${esc(name(p.m))}, ${clockTime(p.from)} to ${clockTime(p.to)}"></span>`).join("")}${s.kills.map(k => `<i class="m-${k.tier}" style="left:${at(k.time)}" title="${clockTime(k.time)}, ${esc(spName(killSpecies(k)))}, ${TIER_NAME[k.tier]}"></i>`).join("")}</span><span class="facts">${[...total].map(([m, n]) => `<span class="key${m == null ? " gap" : ""}${look(m)}>${esc(name(m))} <b>${lasted(n)}</b></span>`).join("")}</span></span>`;
}
// The Sessions half of History (db.histView): one line each, with the details inside. The newest starts open, and what the player opens or shuts stays that way while the page is open.
const sessOpen = new Map();
function sessionList() {
  const every = sessions().reverse(), mapsOf = s => new Set([...(s.maps || []).map(x => x[0]), ...s.kills.map(k => k.map)].filter(m => MAPS[m])); if (!every.length) return "<p>No sessions yet. One starts by itself when you play, or when you press Start session.</p>";
  const kinds = [...new Set(every.flatMap(s => s.kills.map(killSpecies)))].filter(Boolean).sort(byName), places = [...new Set(every.flatMap(s => [...mapsOf(s)]))].sort((a, b) => a - b); if (!kinds.includes(hist.sp)) hist.sp = ""; if (!places.includes(+hist.map)) hist.map = "";
  const all = every.filter(s => (!hist.sp || s.kills.some(k => killSpecies(k) === hist.sp)) && (hist.map === "" || mapsOf(s).has(+hist.map))), kills = all.reduce((a, s) => a + s.kills.length, 0), filtered = hist.sp || hist.map !== "";
  const filters = `<div class="row filters">${histPick("sp", kinds)}${histPick("map", places)}${filtered ? '<button data-act="clearHist">Clear filters</button>' : ""}</div>`; if (!all.length) return filters + "<p>No session fits these filters.</p>";
  const isFirst = firsts(), done = all.reduce((a, s) => a + sessionQuests(s).done.length, 0), days = Map.groupBy ? Map.groupBy(all, dayOf) : all.reduce((o, s) => o.set(dayOf(s), [...(o.get(dayOf(s)) || []), s]), new Map()), played = list => span({ start: 0, last: list.reduce((a, s) => a + s.last - s.start, 0) }) || "under a minute";
  return `${filters}<p class="counts">${filtered ? `<span><b>${all.length}</b> of ${count(every.length, "session")}</span>` : countFact(all.length, "session")}${countFact(kills, "kill")}${done ? countFact(done, "mission done", "missions done") : ""}<span>Played <b>${played(all)}</b></span></p><div class="sesslist">${[...days].map(([day, list]) => `<h3 class="sday">${esc(day)}<span class="facts">${list.length > 1 ? countFact(list.length, "session") : ""}<span>${played(list)}</span></span></h3>${list.map(s => sessionCard(s, s === every[0], isFirst)).join("")}`).join("")}</div>`;
}
const dayOf = s => new Date(s.start * 1000).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
// One session: what counts in a line, then a block for each thing that happened, in the colour its number has in the line.
function sessionCard(s, newest, isFirst) {
  const n = s.kills.length, x = sessionStats(s, isFirst), last = db.sess.at(-1), canResume = s.own && !s.live && last.start === s.start && Date.now() / 1000 - last.end < SESSION_QUIET, qs = sessionQuests(s), route = stretches(s), down = newest && feed.down, places = foundPlaces(s.found), maps = [...new Set(places.map(p => p.m))];
  const raw = (name, list) => list.length ? `<dt>${name}</dt><dd>${list.map(v => `<span>${v}</span>`).join("")}</dd>` : "", block = (cls, title, body) => body ? `<div class="blk ${cls}"><h4>${title}</h4>${body}</div>` : "", of = (cls, n, ...words) => n ? countFact(n, ...words).replace("<span", `<span class="${cls}"`) : "";
  const quests = raw("Done", qs.done) + raw("Earned", [qs.cash && `<b>${plenty(qs.cash)}</b> cash`, qs.xp && `<b>${plenty(qs.xp)}</b> XP`, ...qs.items.map(i => `<b>${esc(i)}</b>`)].filter(Boolean)) + raw("New", qs.fresh) + raw("Moved forward", qs.moved);
  const tags = k => { const f = isFirst.get(k) || {}; return [f.species && "New species", f.fur && !f.species && "New fur", f.medal && "First " + TIER_NAME[k.tier].toLowerCase(), n > 1 && k === x.far && k.dist && "Longest shot"].filter(Boolean).map(t => `<span class="chip">${t}</span>`).join(" "); };
  const rows = s.kills.map(k => `<li><span class="soft">${clockTime(k.time)}</span><span>${killSpecies(k) ? `<button class="link" data-coll="${killSpecies(k)}" data-who="">${esc(spName(killSpecies(k)))}</button>` : spName(null)} ${sexIcon(k.male)}</span><span>${medalScore(k)}</span><span>${furCell(k)}</span><span class="soft">${k.dist ? k.dist.toFixed(0) + " m" : ""}</span>${k.at ? `<button class="link" data-onmap="${k.map}" data-kill="${esc(k.id)}">On the map</button>` : "<span></span>"}<span class="tags">${tags(k)}</span></li>`).join("");
  const kindRow = ({ kind, names, counts }) => `<li>${placeIcon({ kind })}<span class="soft">${PLACE_KINDS[kind][names.length + Object.values(counts).reduce((a, n) => a + n, 0) === 1 ? 0 : 1]}</span><span class="facts">${names.map(v => `<span class="nm">${esc(v)}</span>`).join("")}${Object.entries(counts).map(([how, n]) => fact(n, how)).join("")}</span></li>`;
  const placeRows = maps.map(m => `${maps.length > 1 ? `<p class="key" style="${mapTone(m)}">${esc(mapName(m))}</p>` : ""}<ul class="kinds">${places.filter(p => p.m === m).map(kindRow).join("")}</ul>`).join("") + (x.zones ? `<ul class="kinds"><li>${needIcon(1)}<span class="soft">Need zones</span><span class="facts">${fact(x.zones, "found")}</span></li></ul>` : "");
  return `<details class="note session" data-start="${s.start}"${sessOpen.get(s.start) ?? newest ? " open" : ""}><summary><span class="facts"><b class="at">${s.live ? `Running since ${clockTime(s.start)}` : `${clockTime(s.start)}${span(s) ? ` to ${clockTime(s.last)}` : ""}`}</b>${span(s) ? `<span>${span(s)}</span>` : ""}${n ? of("s-kill", n, "kill") : "<span><b>0</b> kills</span>"}${of("s-quest", qs.done.length, "mission done", "missions done") || of("s-quest", qs.steps, "mission step")}${of("s-place", s.found?.length, "place")}${of("s-place", x.zones, "need zone")}${x.best && x.best.tier !== "none" ? `<span>${medal(x.best.tier)}</span>` : ""}</span>${timeline(s)}</summary>
  <div class="blks">${route.length > 2 ? block("b-route", "Route", `<p class="facts">${route.map(p => `<span>${clockTime(p.from)} <b>${p.m == null ? "Not known" : esc(mapName(p.m))}</b></span>`).join("")}</p>`) : ""}${block("b-kill", "Harvests", (n ? `<ul class="skills">${rows}</ul>` : "") + (down ? `<p class="warn">${down} still on the ground when the game last saved</p>` : ""))}${block("b-quest", "Missions", quests && `<dl>${quests}</dl>`)}${block("b-place", "Places", placeRows)}</div>
  ${!s.live ? `<div class="row">${canResume ? '<button data-act="resumesession">Not finished, continue it</button>' : ""}<button class="link soft" data-delsess="${s.start}" title="Only the session goes. Its harvests stay.">Remove session</button></div>` : ""}</details>`;
}
function tellSession(one, forgot) {
  const s = sessions().find(s => s.own && s.start === one.start), qs = sessionQuests(s), n = (l, w) => l.length ? `${l.length} new ${w}${l.length === 1 || w === "species" ? "" : "s"}` : "", x = sessionStats(s), time = span(s), kills = s.kills.length;
  toast([[`Session over: ${kills ? `${count(kills, "kill")}` : "nothing harvested"}${time ? " in " + time : ""}`, [forgot && "Ended by itself, the game stopped saving", qs.done.length ? `${count(qs.done.length, "mission")} done` : qs.steps && `${count(qs.steps, "mission step")} done`, s.found?.length && `${count(s.found.length, "place")} found`, x.zones && `${count(x.zones, "need zone")} found`, n(x.species, "species"), n(x.furs, "fur"), n(x.medals, "medal"), feed.down ? `${feed.down} not collected` : ""].filter(Boolean).join(", ") || "It's in History, under Sessions."]]);
}
function furCell(k) {
  const f = furOf(k); if (!f) return k.fur ? furDot(k.fur) + esc(k.fur) : "";
  return furName(f[0]) + rarityChip(f, f[4]);
}
// The three overall bests, above the list of harvests.
function bests(list) {
  const kills = list.filter(killSpecies); if (!kills.length) return "";
  const tile = (name, field, unit, digits) => {
    const k = kills.reduce((a, b) => (b[field] || 0) > (a?.[field] || 0) ? b : a, null), sp = k && killSpecies(k);
    return `<div class="tile"><h3>${name}</h3>${k ? `<strong>${k[field].toFixed(digits)}${unit}</strong><p><button class="link" data-animal="${sp}">${esc(spName(sp))}</button> ${sexIcon(k.male)}</p><p>${esc(mapName(k.map))}, ${when(k.time)}</p>` : "<strong>None yet</strong>"}</div>`;
  };
  return `<div class="tiles">${tile("Highest score", "score", "", 1)}${tile("Heaviest animal", "weight", " kg", 1)}${tile("Longest shot", "dist", " m", 0)}</div>`;
}
