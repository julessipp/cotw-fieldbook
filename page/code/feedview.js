// The feed screen: dense on purpose. Colour says what happened, the columns always sit in the same place.
const feedHot = e => e.great || (e.real?.tier || e.tier) === "diamond" || e.rarity > 1;
function feedShown(m) {
  const off = feedOff(); return feed.events.filter(e => (e.m === m || e.m == null) && (!feed.sp || e.sp === feed.sp) && feedPasses(e, off)).sort((a, b) => b.t - a.t || b.id - a.id);
}
const FEED_COLS = { medal: "62px", fur: "minmax(100px,1fr)", weight: "62px", dist: "74px" };
const feedCols = off => `${db.h12 ? "58px 60px minmax(138px" : "38px 60px minmax(158px"},1.4fr) ${Object.keys(FEED_COLS).filter(c => !off.has("col:" + c)).map(c => FEED_COLS[c]).join(" ") || "1fr"}`;
function feedRow(e, small, off = feedOff()) {
  const col = c => !off.has("col:" + c);
  const time = clockTime(e.t / 1000), tag = `<span class="tag">${e.kind === "zone" && !e.on ? "ZONE GONE" : FEED_KINDS[e.kind][0]}</span>`;
  if (e.kind === "info") return `<div class="ev e-info"><span>${time}</span>${tag}<span class="fw">${esc(e.text)}</span></div>`;
  const tier = e.real?.tier || e.tier, score = e.real?.score ?? e.score, fur = e.fur != null ? `${furName(e.fur)}` : "";
  const far = e.x != null && me[e.m] ? km(away(me[e.m], e)) : "", rest = e.kind === "zone" ? `<span class="fw">${needIcon(e.need)} ${needOf(e.need)[0].toLowerCase()} ${during(e)}</span>` : `${small || col("medal") ? `<span>${tier && tier !== "none" ? medal(tier).replace(">" , ` title="${TIER_NAME[tier]}">`).replace(TIER_NAME[tier] + "</span>", "</span>") : ""}${score ? " " + score.toFixed(1) : ""}</span>` : ""}${small || col("fur") ? `<span>${fur}</span>` : ""}${small || !col("weight") ? "" : `<span class="n">${e.weight ? e.weight.toFixed(1) + " kg" : ""}</span>`}`;
  return `<button class="ev e-${e.kind === "zone" && !e.on ? "gone" : e.kind}${feedHot(e) ? " hot" : ""}" data-feed="open" data-ev="${e.id}" aria-pressed="${feed.sel === e.id}"><span>${time}</span>${tag}<span><b>${esc(spName(e.sp))}</b> ${small || col("sex") ? sexIcon(e.male) : ""}</span>${rest}${small || !col("dist") || e.kind === "zone" ? "" : `<span class="n">${e.kind === "kill" && e.real?.dist ? `shot ${e.real.dist.toFixed(0)} m` : far}</span>`}${small && feed.more === e.id ? `<span class="more">${[e.kind !== "zone" && e.weight ? `${e.weight.toFixed(1)} kg` : "", e.real?.dist ? `shot ${e.real.dist.toFixed(0)} m` : "", e.x != null ? wayTo({ x: e.x, z: e.z }) : ""].filter(Boolean).join(", ")}</span>` : ""}</button>`;
}
function feedTab() {
  const m = zoneMap(), herd = herds[m]?.animals.map(a => ({ sp: a.sp, tier: a.tier, great: a.great, rarity: a.fur?.[3] || 0 })) || feed.base[m] || [], here = feed.events.filter(e => e.m === m && e.kind !== "gone"), set = feedSet(), beasts = [...new Set([...MAPS[m].species, ...here.map(e => e.sp)])].filter(k => SPECIES[k]).sort(byName); if (!beasts.includes(feed.sp)) feed.sp = ""; const list = feedShown(m); if (zone.on !== m) { zone.on = m; zone.view = null; }
  const n = f => herd.filter(f).length, num = (label, v, cls = "") => `<span class="stat ${cls}"><b>${v}</b> ${label}</span>`;
  const bar = `<div class="fbar">${num("alive", herd.length.toLocaleString())}${num("Great Ones", n(a => a.great), "m-greatone")}${num("diamonds", n(a => a.tier === "diamond"), "m-diamond")}${num("rare furs", n(a => a.rarity > 1 && !a.great))}${feed.down ? num("down, not collected", feed.down, "warn") : ""}${clock == null ? "" : num("in the game", hour(clock))}${lastSave ? num("last save", clockTime(lastSave / 1000)) : ""}<span class="stat" id="fnext">${feedNext()}</span></div>`;
  const off = feedOff(), kinds = [["kill", "Killed"], ["down", "Down"], ["new", "Appeared"], ["zone", "Need zones"]].map(([k, name]) => `<button class="fk e-${k}" data-feed="kind" data-kind="${k}" aria-pressed="${!off.has("kind:" + k)}" title="Shortcut: ${FEED_KINDS[k][2]}">${name} <span class="n">${here.filter(e => e.kind === k).length}</span></button>`).join("");
  let day = ""; const rows = list.map(e => { const d = new Date(e.t).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }), head = d !== day ? `<div class="fday">${d}</div>` : ""; day = d; return head + feedRow(e, false, off); }).join("");
  const table = new Map(); const row = sp => { if (!table.has(sp)) table.set(sp, { sp, alive: 0, great: 0, diamond: 0, gold: 0, rare: 0, new: 0, kill: 0 }); return table.get(sp); };
  for (const a of herd) { const r = row(a.sp); r.alive++; if (a.great) r.great++; else if (a.tier === "diamond") r.diamond++; if (a.tier === "gold") r.gold++; if (a.rarity > 1) r.rare++; } for (const e of here) if (e.sp && e.kind !== "zone" && e.kind !== "gone") row(e.sp)[e.kind === "down" ? "kill" : e.kind]++;
  const cols = [["animal", "Animal"], ["alive", "Alive"], ...(n(a => a.great) ? [["great", "Great One"]] : []), ["diamond", "Dia"], ["gold", "Gold"], ["rare", "Rare"], ["new", "+"], ["kill", "Kills"]], val = Object.fromEntries([...cols, ["great"]].map(([k]) => [k, r => k === "animal" ? spName(r.sp) : r[k]]));
  const late = list.filter(e => e.id > (feed.seen ?? feed.id)).length, side = feed.sel ? feedDetail(feed.events.find(e => e.id === feed.sel && e.kind !== "gone"), m) : `<table class="ftable"><thead><tr>${cols.map(([k, name]) => `<th>${sortTitle("feed", k, name)}</th>`).join("")}</tr></thead><tbody>${sorted([...table.values()], "feed", val).map(r => `<tr${feed.sp === r.sp ? ' class="on"' : ""}><td><button class="link" data-feed="species" data-sp="${r.sp}" aria-pressed="${feed.sp === r.sp}">${esc(spName(r.sp))}</button></td>${cols.slice(1).map(([k]) => `<td class="n c-${k}">${r[k] || ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<div class="top"><h2>${esc(MAPS[m].name)}</h2><div class="seg"><button data-feed="pause" title="Shortcut: P" aria-pressed="${feed.paused}">${feed.paused ? "Resume" : "Pause"}</button><button data-feed="check" title="Shortcut: R">Check now</button><button data-feed="pop" title="Shortcut: O">${pip ? "Close small window" : "Small window"}</button>${sessionButton()}</div></div>${bar}
  <div class="row filters">${kinds}<select id="fsp" data-find="animal" aria-label="Animal"${feed.sp ? ' class="on"' : ""}>${options([["", "Every animal"], ...beasts.map(k => [k, spName(k)])], feed.sp)}</select>
  <label class="row">Check <select data-fset="every" id="fevery" aria-label="How often to check">${options(FEED_EVERY, set.every)}</select></label><button data-feed="panel" title="Shortcut: S" aria-expanded="${set.open}">What to show${off.size ? ` <span class="n">(${off.size} off)</span>` : ""}</button>${here.length ? '<button data-feed="clear">Clear</button>' : ""}</div>
  ${set.open ? feedPanel(m, here, off) : ""}
  <div class="fgrid long"><div id="zlist" class="feed" style="--cols:${feedCols(off)}">${late ? `<button id="fnew" data-feed="top">↑ ${late} new</button>` : ""}${rows || `<p class="soft">${here.length ? "Nothing fits these filters." : dir ? "Nothing yet. Events appear here when the game saves, which can take a few minutes." : "Connect your saves first."}</p>`}</div><div id="fside">${side}</div></div>`;
}
// Every kind of thing the feed can show, as checkboxes. The numbers say how many events here fit each one.
function feedPanel(m, here, off) {
  const has = { kind: feedKind, medal: e => e.kind === "info" || e.kind === "zone" ? null : feedMedal(e), fur: e => e.fur == null ? null : String(e.rarity || 0), sex: e => e.male == null ? null : e.male ? "m" : "f", sp: e => e.sp };
  const box = (g, [k, name]) => { const n = has[g] ? here.filter(e => has[g](e) === k).length : 0; return `<label><input type="checkbox" id="fc-${g}-${k}" data-fcheck="${g}:${k}"${off.has(`${g}:${k}`) ? "" : " checked"}> ${esc(name)}${n ? ` <span class="n">${n}</span>` : ""}</label>`; };
  const group = (g, title, list) => `<fieldset><legend>${title}</legend><span class="all"><button data-feed="all" data-group="${g}">All</button><button data-feed="none" data-group="${g}">None</button></span><div class="${g === "sp" ? "many" : ""}">${list.map(x => box(g, x)).join("")}</div></fieldset>`;
  const alert = new Set(feedSet().alert), kinds = [...MAPS[m].species].sort(byName).map(k => [k, spName(k)]);
  return `<div class="fpanel"><div class="row"><b>Quick picks</b><button data-feed="preset" data-preset="all">Everything</button><button data-feed="preset" data-preset="trophies">Only trophies and rare furs</button><button data-feed="preset" data-preset="mine">Only what I shoot</button><button data-feed="panel">Done</button></div>
  <div class="fsets">${Object.entries(FEED_CHECKS).map(([g, [title, list]]) => group(g, title, list)).join("")}<fieldset><legend>Alert me when</legend><div>${FEED_ALERTS.map(([k, name]) => `<label><input type="checkbox" id="fa-${k}" data-falert="${k}"${alert.has(k) ? " checked" : ""}> ${name}</label>`).join("")}</div></fieldset>${group("sp", `Animals on ${esc(MAPS[m].name)}`, kinds)}</div></div>`;
}
const feedSave = x => { db.feed = { ...feedSet(), ...x, mine: true }; save(); }; // mine: these settings know the alert for new things
function feedDetail(e, m) {
  const back = '<p><button data-feed="close">Back to the species</button></p>'; if (!e) return back;
  const alive = e.kind === "new" && herds[m]?.animals.find(a => `${a.sp}:${a.key}` === e.key); if (alive) return `${back}<div id="guide">${guideTo(alive, m).replace(/^<p>.*?<\/p>/, "")}</div>`;
  const at = e.kill && db.kills.find(k => k.id === e.kill)?.at; if (at) e = { ...e, x: at[0], z: at[1] }; // the game knows where a harvest was
  const p = MAP_PICTURES[m], head = e.kind === "zone" ? `${needOf(e.need)[0]} zone, ${during(e)}` : { kill: "You killed it", down: "Shot, but not collected yet", new: herds[m] || !feed.base[m]?.some(a => a.key === e.key) ? "It appeared, but isn't alive any more" : "It appeared, and was alive at the last look" }[e.kind];
  const facts = e.kind === "zone" ? [] : [e.real ? `${TIER_NAME[e.real.tier]}${e.real.score ? " " + e.real.score.toFixed(1) : ""}` : "", e.score && (!e.real || Math.abs(e.score - (e.real.score || 0)) > .05) ? `${e.real ? "This page expected" : "Score"} ${e.score.toFixed(1)}` : "", e.fur != null ? FUR_NAMES[e.fur] : "", e.weight ? `${e.weight.toFixed(1)} kg` : "", e.real?.dist ? `shot from ${e.real.dist.toFixed(0)} m` : ""];
  return `${back}<div id="guide"><h3>${esc(spName(e.sp))} ${sexIcon(e.male)}</h3>${collBar(e.sp)}<p>${head}</p>${inFacts([when(e.t / 1000), ...facts.map(esc)])}${e.x == null ? "" : `${mapBox(m, "Map with the place", `${markAt({ x: e.x, z: e.z, type: e.need ?? -1 }, "Place", " on", e.kind === "zone" ? "" : "×")}${youMark(m)}`)}<p class="soft">${e.kind === "zone" || at ? "" : "Where its group should have been at that hour. "}${wayTo({ x: e.x, z: e.z })}</p>`}</div>`;
}
function feedAct(what, d) {
  if (what === "pause") { feed.paused = !feed.paused; feed.checked = 0; if (!feed.paused) { for (const m in herds) feedDiff(m); poll(); } }
  else if (what === "check") { feed.checked = 0; if (currentMap != null) delete seen[`animal_population_${currentMap}`]; poll(); return; }
  else if (what === "kind") { const off = feedOff(), k = "kind:" + d.kind; off.has(k) ? off.delete(k) : off.add(k); if (d.kind === "zone") off.has(k) ? off.add("kind:zonegone") : off.delete("kind:zonegone"); feedSave({ off: [...off] }); }
  else if (what === "panel") feedSave({ open: !feedSet().open });
  else if (what === "all" || what === "none") { const off = feedOff(), list = d.group === "sp" ? MAPS[zoneMap()].species : FEED_CHECKS[d.group][1].map(x => x[0]); for (const k of list) what === "all" ? off.delete(`${d.group}:${k}`) : off.add(`${d.group}:${k}`); feedSave({ off: [...off] }); }
  else if (what === "preset") { feed.sp = ""; const cols = feedSet().off.filter(x => x.startsWith("col:")); feedSave({ off: [...cols, ...{ all: [], trophies: ["medal:silver", "medal:bronze", "medal:none", "kind:zone", "kind:zonegone"], mine: ["kind:new", "kind:zone", "kind:zonegone"] }[d.preset]] }); }
  else if (what === "species") { feed.sp = feed.sp === d.sp ? "" : d.sp; }
  else if (what === "open") { const id = +d.ev; if (tab !== "feed") { tab = "feed"; map = String(feed.events.find(e => e.id === id)?.m ?? map); feed.sel = null; } feed.sel = feed.sel === id ? null : id; zone.view = null; }
  else if (what === "close") feed.sel = null;
  else if (what === "top") $("zlist").scrollTop = 0;
  else if (what === "clear") { const m = zoneMap(), was = feed.events.filter(e => e.m === m); feed.events = feed.events.filter(e => e.m !== m); feed.sel = null; feedKeep(); toast([["Feed cleared", MAPS[m].name]], ["Undo", () => { feed.events = [...was, ...feed.events]; feedKeep(); if (tab === "feed") render(); drawPip(); }]); }
  else if (what === "pop") { popOut(); return; }
  render(); drawPip(); if (what === "open" && feed.sel && $("fside")?.getBoundingClientRect().top > innerHeight - 200) $("fside").scrollIntoView();
}
// The small window stays on top of other windows. It needs a Chromium browser, and the game in borderless or windowed mode.
let pip = null;
async function popOut() {
  if (pip) { pip.close(); return; }
  if (!window.documentPictureInPicture) { toast([["This browser can't open the small window", "Vivaldi, Edge and Chrome can."]]); return; }
  try { pip = await documentPictureInPicture.requestWindow({ width: 460, height: 420 }); } catch { toast([["The small window couldn't open", "Click the button once more."]]); return; }
  pip.document.documentElement.lang = "en"; pip.document.title = "COTW feed"; pip.document.body.className = "pip";
  pip.addEventListener("pagehide", () => { pip = null; if (tab === "feed") render(); });
  const css = document.querySelector("link[rel=stylesheet]").cloneNode(); css.href = css.href; // the whole address, because the window has none of its own
  await new Promise(done => { css.onload = css.onerror = done; pip.document.head.append(css); }); if (!pip) return;
  pip.document.body.onclick = e => { const b = e.target.closest("[data-ev]"); if (b) { feed.more = feed.more === +b.dataset.ev ? null : +b.dataset.ev; drawPip(); } }; drawPip(); if (tab === "feed") render();
}
function drawPip() {
  if (!pip) return; pip.document.body.classList.toggle("h12", !!db.h12); const m = MAPS[currentMap] ? currentMap : zoneMap(), herd = feed.base[m] || [], rows = feedShown(m).slice(0, 40).map(e => feedRow(e, true)).join("");
  pip.document.body.innerHTML = `<div class="fbar"><span class="stat"><b>${esc(MAPS[m].name)}</b></span><span class="stat"><b>${herd.length.toLocaleString()}</b> alive</span><span class="stat m-diamond"><b>${herd.filter(a => a.tier === "diamond").length}</b> diamonds</span>${feed.down ? `<span class="stat warn"><b>${feed.down}</b> down</span>` : ""}${clock == null ? "" : `<span class="stat">${hour(clock)}</span>`}</div><div class="feed small">${rows || '<p class="soft">Nothing yet.</p>'}</div>`;
}
addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector("dialog[open]")) return; const k = e.key.toLowerCase();
  if (k === "m") { db.noSide = !db.noSide; save(); render(); return; }
  if (tab === "spoilers" && k === "escape" && (spoil.sel || spoil.herd) && !$("zpop")?.firstChild) { e.stopImmediatePropagation(); document.querySelector("#guide [data-act=overview]")?.click(); return; }
  if (tab === "spoilers" && (k === "arrowdown" || k === "arrowup")) {
    const at = document.activeElement.closest("#zlist .spawn") || document.querySelector('#zlist [aria-pressed="true"]'), to = at?.[k === "arrowdown" ? "nextElementSibling" : "previousElementSibling"]; if (!to?.matches("button")) return;
    e.preventDefault(); to.focus({ preventScroll: true }); to.scrollIntoView({ block: "nearest" }); if ($("zmap")?.dataset.pick) spoil.view = zone.view;
    spoil.sel = to.dataset.track || null; spoil.herd = to.dataset.herd || null; zone.view = null; showGuide(true); return;
  }
  if (tab !== "feed") return;
  const kind = { 1: "kill", 2: "down", 3: "new", 4: "zone" }[k], act = { p: "pause", r: "check", o: "pop", s: "panel" }[k]; if (kind) feedAct("kind", { kind }); else if (act) feedAct(act, {}); else if (k === "escape" && feed.sel) feedAct("close", {});
});
new ResizeObserver(() => document.documentElement.style.setProperty("--head", document.querySelector("header").offsetHeight + "px")).observe(document.querySelector("header"));
