/* =====================================================================
   SCREENS
   ===================================================================== */
const $ = id => document.getElementById(id);
const noun = (n, one, many = one + "s") => n === 1 ? one : many;
const count = (n, one, many) => `${n.toLocaleString()} ${noun(n, one, many)}`;
const byName = (a, b) => spName(a).localeCompare(spName(b)); // to sort species
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const spName = k => k ? SPECIES[k].name : "Unknown animal";
// Every time on the page goes through these two, or through hour() for the hours in the game. 24 hours, unless the player wants 12 (db.h12), whatever the browser is set to.
const timeText = (h, min) => db.h12 ? `${h % 12 || 12}:${twoDigits(min)} ${h % 24 < 12 ? "AM" : "PM"}` : `${twoDigits(h)}:${twoDigits(min)}`, twoDigits = n => String(n).padStart(2, "0");
const clockTime = t => { const d = new Date(t * 1000); return timeText(d.getHours(), d.getMinutes()); };
const when = t => `${new Date(t * 1000).toLocaleDateString([], { dateStyle: "medium" })}, ${clockTime(t)}`;
// A field for a day and one for a time. The browser's own field for both follows the browser's clock, so it can't be used. readTime() takes 14:30, 1430, 9 and 2:30 pm.
const dayValue = d => `${d.getFullYear()}-${twoDigits(d.getMonth() + 1)}-${twoDigits(d.getDate())}`;
const whenField = (t, name, id = "") => `<span class="dt"><input type="date" name="day" ${id && `id="${id}d" data-runstart="${id.slice(2)}" `}value="${dayValue(new Date(t * 1000))}" aria-label="${name}: day" required><input name="clock" ${id && `id="${id}t" data-runstart="${id.slice(2)}" `}value="${clockTime(t)}" aria-label="${name}: time" placeholder="${timeText(14, 30)}" autocomplete="off" required></span>`;
function readTime(text) { const m = /^\s*(\d{1,2})(?:\s*[:.h]?\s*(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?\s*$/i.exec(text); if (!m) return null; let h = +m[1]; const min = +(m[2] || 0); if (m[3]) { if (h < 1 || h > 12) return null; h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); } return h < 24 && min < 60 ? [h, min] : null; }
function readWhen(day, clock) { const t = readTime(clock), d = /^(\d{4,})-(\d\d)-(\d\d)$/.exec(day); return t && d ? Math.floor(new Date(+d[1], d[2] - 1, +d[3], ...t).getTime() / 1000) : null; } // in seconds, or null
const counted = () => db.run ? db.kills.filter(k => runOf(k) === db.run) : db.kills;
const ICONS = {
  aim: '<circle cx="8" cy="8" r="4.500"/><path d="M8 1v4M8 11v4M1 8h4M11 8h4"/>',
  weight: '<path d="M3.500 6h9l1.500 8H2zM8 6a2 2 0 1 0-.010 0"/>',
  range: '<path d="M1.500 8h13M4.500 5L1.500 8l3 3M11.500 5l3 3-3 3"/>',
  male: '<circle cx="6.5" cy="9.5" r="4"/><path d="M9.500 6.500L14 2M10 2h4v4"/>',
  female: '<circle cx="8" cy="5.500" r="4"/><path d="M8 9.500V15M5.500 12.500h5"/>',
  greatone: '<path d="M2 12.500L1.500 4.500 5 7.500 8 2.500l3 5 3.500-3-.5 8z" fill="currentColor"/>',
  diamond: '<path d="M4.500 2.500h7L15 6.500 8 14 1 6.500zM1 6.500h14M5.500 6.500L8 14l2.500-7.500"/>',
  medal: '<path d="M4.500 1.500L7 6M11.500 1.500L9 6"/><circle cx="8" cy="10" r="4" fill="currentColor"/>',
  none: '<circle cx="8" cy="8" r="4.500" stroke-dasharray="2 2.700"/>',
  cup: '<path d="M4.500 2.500h7v4a3.500 3.500 0 0 1-7 0zM4.500 4H2.500c0 2 .8 3 2.300 3.200M11.500 4h2c0 2-.8 3-2.300 3.200M8 10v2.500M5.500 13.500h5"/>'
};
const cupCount = (n, all, what) => mounted().length ? ` <span class="${n ? "tro" : "soft"}" title="${n} of ${all} ${what} with a trophy">${icon("cup")} ${n}</span>` : ""; // behind a count, from the first trophy on
// Give a label when the symbol stands alone, leave it out when text beside it says the same.
const icon = (n, label) => `<svg class="ic ${n}" viewBox="0 0 16 16" ${label ? `role="img"><title>${label}</title>` : 'aria-hidden="true">'}${ICONS[n]}</svg>`;
const sexIcon = male => male == null ? "" : male ? icon("male", "Male") : icon("female", "Female");
const sexes = g => (g.m || g.f) ? `<span class="sexes">${g.m ? icon("male", "Males") + " " + g.m : ""}${g.m && g.f ? "&ensp;" : ""}${g.f ? icon("female", "Females") + " " + g.f : ""}</span>` : "";
const medalIcon = t => icon(ICONS[t] ? t : "medal");
const medalScore = k => medal(k.tier) + (k.score ? " " + k.score.toFixed(1) : "");
const medal = t => `<span class="medal m-${t}">${medalIcon(t)} ${TIER_NAME[t]}</span>`;
// A colour dot for a fur, worked out from the words in its English name. It's a guide, not the game's exact colour.
const TONES = { white: "#f3f0e8", snow: "#f3f5f7", winter: "#e6eaed", albino: "#f8efec", leucistic: "#e8e2d3", pale: "#ddcfb6", cream: "#ecdfbf", beige: "#d8c4a2", buff: "#cfac78", blonde: "#dcbc7a", blond: "#dcbc7a", straw: "#dac27e", sand: "#cfb387",
  tan: "#b98d5c", tawny: "#b77c3e", caramel: "#bb763c", honeytones: "#d59d48", ochre: "#ba8430", gold: "#d1a13b", golden: "#d1a13b", yellow: "#dfc040", orange: "#d67d2c", ginger: "#c46c30", cinnamon: "#a95f35", erythristic: "#b6552b", chestnut: "#7f4327",
  red: "#a6442e", reddish: "#a6442e", maroon: "#6d2a28", mahogany: "#602b21", brown: "#7a5233", mocha: "#6b4a38", chocolate: "#4d3121", bronze: "#8f6c3b", olive: "#716d3b", green: "#4f6f40", blue: "#5b7892", purple: "#6e5978", pink: "#dea3a4",
  silver: "#b6bbbf", grey: "#8b8b87", gray: "#8b8b87", slate: "#5c6771", smoke: "#7c8081", dusky: "#62584f", charcoal: "#3b3a3a", black: "#262220", melanistic: "#2b2725", dark: "#40352c", sombra: "#40352c", isabelline: "#cdb594" };
const PATCHED = /piebald|piedbald|spotted|speckled|mottled|calico|spots/i;
function furTones(name) {
  const words = String(name).toLowerCase().match(/[a-z]+/g) || [], shade = words.includes("light") ? "white" : "", own = words.filter(w => TONES[w] && w !== "dark");
  let tones = own.map(w => TONES[w]);
  if (words.includes("dark") || words.includes("jet")) tones = tones.length ? tones.map(c => `color-mix(in srgb,${c} 65%,#000)`) : words.includes("dark") ? [TONES.dark] : [];
  if (shade) tones = tones.map(c => `color-mix(in srgb,${c} 62%,#fff)`);
  if (PATCHED.test(name) && tones.length < 2) tones = [tones[0] || TONES.brown, own[0] === "white" ? TONES.brown : TONES.white];
  return tones.slice(0, 2);
}
function furDot(name) {
  const [a, b] = furTones(name);
  return `<span class="fur" aria-hidden="true" style="background:${!a ? "repeating-linear-gradient(45deg,var(--line) 0 3px,transparent 3px 6px)" : b ? `linear-gradient(135deg,${a} 50%,${b} 50%)` : a}"></span>`;
}
// Where something was harvested, when that isn't the map on screen.
const fromMaps = on => on?.size ? `<span class="from">From ${on.size === 1 ? esc(mapName([...on][0])) : on.size + " other maps"}</span>` : "";
const furName = n => furDot(FUR_NAMES[n]) + esc(FUR_NAMES[n]);
// Wiki pages have the animal's or map's English name, except these. Only a click goes online.
const WIKI = "https://thehuntercotw.fandom.com/wiki/";
const WIKI_NAMES = { ankole_watusi: "Ankole-watusi", bighorn_sheep: "Rocky Mountain Bighorn Sheep", reindeer: "Mountain Reindeer", scimitar_horned_oryx: "Scimitar Horned Oryx", vicuna: "Vicuña", wild_haggis: "https://cotw.tictactical.co.uk/animals/wild-haggis",
  17: "Sundarpatan", 20: "Tòrr nan Sithean", 21: "Intisuyu", 22: "Goodnight Ranch" };
function wikiUrl(k) {
  const name = k === "all" ? "Animals" : WIKI_NAMES[k] || (SPECIES[k] || MAPS[k]).name;
  return name.startsWith("https:") ? name : WIKI + encodeURIComponent(name.replace(/ /g, "_"));
}
const wikiLink = (k, what) => `<a class="wiki" href="${esc(wikiUrl(k))}" target="_blank" rel="noopener noreferrer" aria-label="Open wiki: ${esc(what)}">Open wiki</a>`;
const pic = k => PICTURES.has(k) ? `page/data/animals/${k}.webp` : "";
// The whole map is one picture (MAP_PICTURES). Up close, pieces four times as sharp go on top: 2 metres a pixel, 2048 metres a piece.
const PIECE = 2048, pieces = {}, pieceNodes = {};
const piecesOf = m => pieces[m] ??= new Set(PIECES[m]);
const mapImage = m => { const p = MAP_PICTURES[m]; return p ? `<image href="${mapPic(m)}" x="${p[0]}" y="${p[1]}" width="${p[2]}" height="${p[3]}" preserveAspectRatio="none"/><g class="pieces" data-m="${m}"></g>` : ""; };
function drawPieces(svg, v, scale) {
  const g = svg.querySelector(".pieces"); if (!g) return; const m = g.dataset.m, p = MAP_PICTURES[m], want = [];
  if (scale / (window.devicePixelRatio || 1) < .8 * p[2] / p[4]) { // only when the whole picture isn't sharp enough
    const from = x => Math.max(0, Math.floor(x / PIECE)), to = x => Math.min(7, Math.floor(x / PIECE)), have = piecesOf(m), b = inSight(svg, v);
    for (let y = from(b.y); y <= to(b.y + b.h); y++) for (let x = from(b.x); x <= to(b.x + b.w); x++) if (have.has(y * 8 + x)) want.push([y * 8 + x, x, y]);
  }
  const nodes = want.map(([i, x, y]) => pieceNodes[m + ":" + i] ??= (() => { // kept, so a redraw doesn't flicker
    const e = document.createElementNS("http://www.w3.org/2000/svg", "image"), a = { href: `page/data/maps/${m}/${i}.avif`, x: x * PIECE, y: y * PIECE, width: PIECE + 2, height: PIECE + 2, preserveAspectRatio: "none" };
    for (const k in a) e.setAttribute(k, a[k]); return e; })());
  for (const e of [...g.children]) if (!nodes.includes(e)) e.remove(); for (const e of nodes) if (e.parentNode !== g) g.append(e);
}
const mapPic = m => MAP_PICTURES[m] ? `page/data/maps/${m}.avif` : "";
let tab = "collection", map = "all", show = "all";
// Column titles that sort. Each list remembers its column (by) and direction (up).
const sorts = { hist: { by: "when", up: false }, spoil: { by: "score", up: false }, herd: { by: "worth", up: false }, feed: { by: "alive", up: false } }, UP_FIRST = ["animal", "map", "dist"]; // these start with A or the smallest
const sortTitle = (list, by, name) => { const o = sorts[list], on = o.by === by; return `<button class="sort" data-sort="${list}:${by}" aria-label="Sort by ${name.toLowerCase()}${on ? (o.up ? ", now ascending" : ", now descending") : ""}">${name}<span aria-hidden="true">${on ? (o.up ? " ▲" : " ▼") : ""}</span></button>`; };
function sorted(items, list, values) { // values: what to compare per column, always so that bigger comes first when going down
  const { by, up } = sorts[list], value = values[by], v = new Map(items.map(x => [x, value(x)])), order = (a, b) => typeof a === "string" ? a.localeCompare(b) : a - b;
  return [...items].sort((a, b) => { const x = v.get(a), y = v.get(b), empty = (x == null) - (y == null); return empty || (up ? 1 : -1) * order(x ?? 0, y ?? 0); }); // unknown values always last
}

// The map whose harvests count for what's on screen, or "all". Only when each map counts on its own (db.perMap).
const countsFor = () => !db.perMap ? "all" : tab === "collection" ? map : MAP_TABS.includes(tab) ? zoneMap() : "all";
function progress(m, kills = counted()) {
  const list = m === "all" ? Object.keys(SPECIES) : MAPS[m].species;
  const got = new Map();
  for (const k of kills) {
    const sp = killSpecies(k);
    if (!sp || (m !== "all" && k.map !== +m && db.perMap) || !list.includes(sp)) continue; // db.perMap: a map only counts what was harvested on it
    const g = got.get(sp) || { on: new Set(), n: 0, m: 0, f: 0, best: null, medals: {}, furs: new Map(), score: 0, weight: 0, dist: 0 }; g.n++; g.on.add(k.map); if (k.male != null) k.male ? g.m++ : g.f++;
    const better = !g.best || TIERS.indexOf(k.tier) < TIERS.indexOf(g.best.tier) || (k.tier === g.best.tier && (k.score || 0) > (g.best.score || 0));
    if (better) g.best = k;
    g.medals[k.tier] = (g.medals[k.tier] || 0) + 1;
    const fur = furOf(k); if (fur) g.furs.set(fur[0], (g.furs.get(fur[0]) || 0) + 1);
    for (const x of ["score", "weight", "dist"]) g[x] = Math.max(g[x], k[x] || 0);
    got.set(sp, g);
  }
  return { list, got };
}
function status() {
  const c = $("connect"), s = $("status");
  if (example) { c.textContent = "Leave the example"; c.className = "main"; s.textContent = s.title = "Example data"; return; }
  c.textContent = dir ? "Change folder" : root ? "Resume tracking" : "Choose Saves folder"; c.className = dir ? "" : "main";
  s.textContent = !storageOk && homeState !== "ok" ? "This browser isn't saving your history. Export it in Settings." : problem || (dir ? `Tracking${currentMap != null && MAPS[currentMap] ? " on " + MAPS[currentMap].name : ""}` : lastRead ? "Saves read once" : "Not tracking"); s.title = s.textContent;
}
let paneShown = "";
// The first row in sight and where it was, so a redraw can put the same row in the same place.
// A part of a list that folds down to its title. What's folded is kept in db.folded. still: while searching everything is open, or a match could stay hidden.
const isFolded = key => (db.folded || []).includes(key);
const foldHead = (key, title, n, { tag = "h3", cls = "sec", still = false, more = "" } = {}) => `<${tag} class="${cls} fold">${`<button data-fold="${esc(key)}" aria-expanded="${still || !isFolded(key)}"${still ? " disabled" : ""}${more ? ` aria-label="${esc(title)}"` : ""}><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>${more ? "" : `${title}${n || n === 0 ? ` <span class="n">${n}</span>` : ""}`}</button>`}${more}</${tag}>`;
const foldPart = (key, title, n, body, o) => foldHead(key, title, n, o) + (o?.still || !isFolded(key) ? typeof body === "function" ? body() : body : "");
function rowAtTop() { const L = $("zlist"), y = L.getBoundingClientRect().top + 44, all = [...L.querySelectorAll("[data-track],[data-herd],[data-ev],[data-zone]")], i = all.findIndex(e => e.getBoundingClientRect().bottom > y); return i < 0 ? null : all.slice(i, tab === "zones" ? all.length : i + 1).map(e => { const k = ["track", "herd", "ev", "zone"].find(k => e.dataset[k]); return { of: `[data-${k}="${CSS.escape(e.dataset[k])}"]`, top: e.getBoundingClientRect().top - y }; }); }
function backTo(at, rows) { // the first of those rows that's still there. Rows out of sight have a guessed height, so it takes a few steps
  const L = $("zlist"); L.scrollTop = at; const row = rows?.find(r => L.querySelector(r.of)), e = row && L.querySelector(row.of); if (!e) return;
  for (let i = 0; i < 4; i++) { const off = e.getBoundingClientRect().top - L.getBoundingClientRect().top - 44 - row.top; if (Math.abs(off) < 1) break; L.scrollTop += off; }
}
// The search field above the map list: by name, or else by an animal that lives there. It only hides rows.
// Leaves a screen: its scroll and the map's view are there again when the player comes back.
function goTo(t) { keepMap(); places[tab] = scrollY; tab = t; }
let mapQ = "";
function findMap() {
  const side = $("side"), rows = [...side.querySelectorAll(".map")]; if (!rows.length) return; const q = plain(mapQ.trim()), has = f => rows.filter(b => b.dataset.map !== "all" && f(MAPS[b.dataset.map]));
  let hits = q ? has(o => plain(o.name).includes(q)) : rows; if (!hits.length) hits = has(o => o.species.some(k => plain(SPECIES[k].name).includes(q)));
  for (const b of rows) b.hidden = !hits.includes(b); for (const h of side.querySelectorAll("h2")) { let e = h.nextElementSibling, any = false; for (; e?.matches(".map"); e = e.nextElementSibling) any ||= !e.hidden; h.hidden = !any; }
  $("mnone")?.remove(); if (!hits.length) $("mq").insertAdjacentHTML("afterend", '<p id="mnone" class="soft">No map or animal is called that.</p>'); return hits;
}
let listShown = ""; // which list was on screen, so its scroll position isn't given to another one
function render() {
  const which = [tab, zoneMap(), tab === "spoilers" ? db.live : tab === "history" ? db.histView : tab === "zones" && (layer("other") || layer("herds"))].join(), listAt = which === listShown ? $("zlist")?.scrollTop : tab === "zones" ? kept[zoneMap()]?.at : 0, was = focusKey(), caret = /^#([zm]|quest)?q$/.test(was) ? document.activeElement.selectionStart : null;
  const picked = [spoil.sel, spoil.herd, feed.sel].join(), paneAt = which === listShown && picked === paneShown ? $("guide")?.scrollTop : 0, topRow = which === listShown && listAt > 4 ? rowAtTop() : null; if (tab === "feed" && !(listAt > 4)) feed.seen = feed.id;
  $("nav").innerHTML = [["collection", "Collection"], ["zones", "Map"], ["missions", "Missions"], ["great", "Great Ones"], ["trophies", "Trophies"], ["history", "History"], ...(db.spoilers ? [["spoilers", "Live animals"], ["feed", "Live feed"]] : [])].map(([k, n]) => `<button data-tab="${k}"${k === "spoilers" || k === "feed" ? ' class="quiet"' : ""} aria-current="${tab === k}">${n}</button>`).join("");
  const kills = counted(), item = m => {
    const { list, got } = tab === "missions" ? questCount(m) : tab === "zones" ? placeCount(m) : progress(m, kills);
    return `<button class="map" data-map="${m}" aria-current="${(tab === "collection" && String(map) === String(m)) || (MAP_TABS.includes(tab) && zoneMap() === m)}"><span><b>${m === "all" ? "Every species" : esc(MAPS[m].name)}</b><i>${tab === "missions" && questsActive(m) ? `<span class="act" title="${questsActive(m)} active">${questsActive(m)}</span>` : ""}<span${tab === "zones" ? ' title="Places visited, built or taken"' : ""}>${got.size}/${list.length}</span></i></span><span class="bar"><u style="width:${100 * got.size / list.length}%"></u></span></button>`;
  };
  const ids = Object.keys(MAPS).map(Number), mine = ids.filter(i => db.owned.includes(i)), rest = ids.filter(i => !db.owned.includes(i));
  $("side").innerHTML = db.noSide ? "" : (db.runs.length ? `<label class="run">Showing<select id="run"><option value="0">All harvests</option>${runs().reverse().map(r => `<option value="${r.id}"${r.id === db.run ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label>` : "") + `<input type="search" id="mq" placeholder="Find a map" aria-label="Find a map, by its name or an animal" title="A map, or an animal to see which maps have it" value="${esc(mapQ)}">` + (tab === "missions" || tab === "zones" ? "" : item("all")) + `<h2>Your maps</h2>${mine.map(item).join("")}` + (rest.length ? `<h2>Not owned yet</h2>${rest.map(item).join("")}` : "");
  findMap();
  $("view").innerHTML = { collection, zones: mapTab, missions: missionsTab, great: greatOnes, trophies, history, settings, spoilers: spoilersTab, feed: feedTab }[tab]();
  status();
  $("gear").setAttribute("aria-current", tab === "settings");
  $("side").hidden = !!db.noSide; document.querySelector("main").classList.toggle("wide", !!db.noSide); $("sideBtn").setAttribute("aria-expanded", !db.noSide); $("sideBtn").title = db.noSide ? "Show the map list (M)" : "Hide the map list (M)";
  $("mapPick").innerHTML = db.noSide ? `<select id="mapsel" data-find="map" aria-label="Map">${options([...(MAP_TABS.includes(tab) ? [] : [["all", "Every species"]]), ...mine.map(i => [i, MAPS[i].name]), ...rest.map(i => [i, `${MAPS[i].name} (not owned)`])], MAP_TABS.includes(tab) ? zoneMap() : map)}</select>${db.runs.length ? `<select id="run" aria-label="Run">${options([[0, "All harvests"], ...runs().reverse().map(r => [r.id, r.name])], db.run)}</select>` : ""}` : "";
  if (tab === "trophies" && listAt && $("zlist")) $("zlist").scrollTop = listAt;
  if (MAP_TABS.includes(tab)) { drawZones(); if (listAt && $("zlist")) backTo(listAt, topRow); if (paneAt && $("guide")) $("guide").scrollTop = paneAt; }
  paneShown = picked;
  listShown = which;
  if (was && document.activeElement === document.body) { document.querySelector(was)?.focus({ preventScroll: true }); if (caret != null) document.activeElement.setSelectionRange?.(caret, caret); }
}
function unknownNote() {
  const ids = [...new Set(db.kills.filter(k => !killSpecies(k)).map(k => k.gid))];
  return ids.map(id => `<div class="note"><h3>Unknown animal</h3><p>You harvested an animal this page doesn't know (first seen ${when(db.kills.find(k => k.gid === id).time)}). Which one was it?</p><div class="row"><select data-alias="${esc(id)}" data-find="animal" aria-label="Which animal"><option value="">Choose an animal</option>${speciesOptions()}</select></div></div>`).join("");
}
const speciesOptions = sel => Object.keys(SPECIES).sort(byName).map(k => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(spName(k))}</option>`).join("");
const mapOptions = sel => Object.keys(MAPS).map(m => `<option value="${m}"${+m === sel ? " selected" : ""}>${esc(MAPS[m].name)}</option>`).join("");
