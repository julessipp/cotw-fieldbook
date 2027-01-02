const GOALS = ["greatone", "diamond", "gold", "silver", "bronze"];
const goalsOf = k => GOALS.filter(t => t !== "greatone" || SPECIES[k].greatOne);
const wildFurs = k => new Set((DETAILS[k]?.furs || []).filter(f => f[2] && !f[4]).map(f => f[0])); // furs with a normal chance
const greatFurs = k => new Set((DETAILS[k]?.furs || []).filter(f => f[4]).map(f => f[0])); // furs only Great Ones have, counted apart
const greatCount = (k, g) => { const all = greatFurs(k); return [[...all].filter(n => g?.furs.has(n)).length, all.size]; };
const furCount = (k, g) => { const all = wildFurs(k); return [[...(g?.furs.keys() || [])].filter(n => all.has(n)).length, all.size]; };
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f’']/g, "").toLowerCase();
const NO_CARDS = { q: "", cls: "", tier: "", own: false };
let filter = { ...NO_CARDS };
const inOwned = k => mapsWith(k).some(m => db.owned.includes(m));
const HOME_TROUBLE = { paused: "Saving to your history folder is paused until you allow it again.", failed: "The last save to your history folder failed. It will try again at the next change.", unreadable: "The history file can't be read, so nothing is being written to it. Your harvests are still in this browser." };
function backupNote() {
  if (!homeChecked || hideReminder || (home ? !HOME_TROUBLE[homeState] : !db.kills.length)) return "";
  const [text, act, label] = !window.showDirectoryPicker ? ["Your history is only in this browser. Export it now and then so it can't get lost.", "export", "Export"]
    : !home ? ["Your history is only in this browser. Choose a folder once, and it's saved there by itself from then on.", "home", "Choose history folder"]
    : homeState === "paused" ? [HOME_TROUBLE.paused, "resumeHome", "Resume saving"] : [HOME_TROUBLE[homeState], "home", "Choose history folder"];
  return `<div class="strip"><span>${text}</span><button class="main" data-act="${act}">${label}</button><button data-act="later">Later</button></div>`;
}
function cards() {
  const { list, got } = progress(map), q = plain(filter.q.trim());
  const fits = k => (show === "all" || (show === "got") === got.has(k)) && (!q || plain(SPECIES[k].name).includes(q)) && (!filter.cls || SPECIES[k].cls === +filter.cls)
    && (!filter.tier || got.get(k)?.best.tier === filter.tier) && (map !== "all" || !filter.own || inOwned(k));
  const html = list.filter(fits).sort((a, b) => SPECIES[a].cls - SPECIES[b].cls || byName(a, b)).map(k => {
    const g = got.get(k), s = SPECIES[k], img = pic(k) ? `<img src="${pic(k)}" alt="" width="480" height="240" loading="lazy">` : "";
    if (!g) return `<div class="cell"><button class="card miss" data-animal="${k}">${img}<span><b>${esc(spName(k))}</b><i>Class ${s.cls}, not harvested</i></span></button>${wikiLink(k, spName(k))}</div>`;
    const cups = trophiesOf(k, map), up = cups.filter(t => t.hall).length, won = goalsOf(k).filter(t => g.medals[t]), [furs, allFurs] = furCount(k, g), [great, allGreat] = greatCount(k, g);
    return `<div class="cell"><button class="card" data-animal="${k}">${cups.length ? `<span class="badge" title="${cups.length === 1 ? "1 trophy" : cups.length + " trophies"}, ${up} on display">${icon("cup")} ✓${cups.length > 1 ? " " + cups.length : ""}</span>` : ""}${img}<span><b>${esc(spName(k))}</b><i>${medalScore(g.best)}</i><i>Class ${s.cls}, ${g.n} harvested ${sexes(g)}</i>${map === "all" || g.on.has(+map) ? "" : `<i>${fromMaps(g.on)}</i>`}${allFurs ? `<i>Furs ${furs}/${allFurs}${allGreat ? `, Great One ${great}/${allGreat}` : ""}</i>` : ""}
      <i class="goals" role="img" aria-label="Medals so far: ${won.map(t => TIER_NAME[t]).join(", ") || "none"}">${goalsOf(k).map(t => `<span class="${g.medals[t] ? "m-" + t : "off"}">${medalIcon(t)}</span>`).join("")}</i></span></button>${wikiLink(k, spName(k))}</div>`;
  }).join("");
  const filtered = q || filter.cls || filter.tier || (map === "all" && filter.own);
  return html || `<p>${filtered ? 'No animal fits these filters. <button data-act="clearCards">Clear filters</button>' : show === "miss" ? "Nothing missing here. This one is complete." : "Nothing harvested here yet."}</p>`;
}
function collection() {
  const p = progress(map), classes = [...new Set(p.list.map(k => SPECIES[k].cls))].sort((a, b) => a - b); if (!classes.includes(+filter.cls)) filter.cls = ""; // not on this map
  const list = map === "all" && filter.own ? p.list.filter(inOwned) : p.list, got = list.filter(k => p.got.has(k)), missing = list.length - got.length;
  const first = !db.kills.length && !dir ? `<div class="note"><h3>Connect your saves</h3><p>Pick Documents, Avalanche Studios, COTW, Saves. The page only reads those files. Leave it open while you play and new harvests appear by themselves.</p><p><button class="main" data-act="connect">Choose Saves folder</button></p>${!home && window.showDirectoryPicker ? '<p>Used this page before?</p><button data-act="home">Open your history folder</button>' : ""}</div>` : "";
  let medals = 0, medalsAll = 0, furs = 0, fursAll = 0, great = 0, greatAll = 0, cups = 0, cupFurs = 0, cupGreat = 0;
  // Trophies count like the badges on the cards: for animals harvested here.
  for (const k of got) if (trophiesOf(k, map).length) { const have = [...trophyFurs(k, map)], wild = wildFurs(k), rare = greatFurs(k); cups++; cupFurs += have.filter(n => wild.has(n)).length; cupGreat += have.filter(n => rare.has(n)).length; }
  for (const k of list) { const g = p.got.get(k), [a, b] = furCount(k, g), [c, d] = greatCount(k, g); furs += a; fursAll += b; great += c; greatAll += d; for (const t of goalsOf(k)) { medalsAll++; if (g?.medals[t]) medals++; } }
  const run = db.runs.find(r => r.id === db.run);
  return backupNote() + first + unknownNote() + `<div class="top"><h2>${map === "all" ? "Every species" : esc(MAPS[map].name)}</h2>${wikiLink(map, map === "all" ? "every species" : MAPS[map].name)}<div class="seg">${[["all", "All"], ["miss", `Missing ${missing}`], ["got", `Harvested ${got.length}`]].map(([k, n]) => `<button data-show="${k}" aria-pressed="${show === k}">${n}</button>`).join("")}</div><div class="tally">${map === "all" ? "" : `<div class="seg" role="group" aria-label="Harvests that count">${[["", "All maps", "Harvests from every map count here"], ["1", "This map", "Only harvests from this map count here"]].map(([v, n, tip]) => `<button data-permap="${v}" aria-pressed="${!!db.perMap === !!v}" title="${tip}">${n}</button>`).join("")}</div>`}<p class="counts">${run ? `<span>${esc(run.name)}</span>` : ""}${[["Species", got.length, list.length, cups, "species"], ["Furs", furs, fursAll, cupFurs, "furs"], ...(greatAll ? [["Great One furs", great, greatAll, cupGreat, "Great One furs"]] : []), ["Medals", medals, medalsAll]].map(([k, n, all, cup, what]) => `<span>${k} <b>${n}</b>/${all}${what ? cupCount(cup, all, what) : ""}</span>`).join("")}</p></div></div>
  <div class="row filters"><input type="search" id="q" placeholder="Find an animal" aria-label="Find an animal" value="${esc(filter.q)}"><select id="fcls" aria-label="Class"><option value="">Any class</option>${classes.map(c => `<option value="${c}"${+filter.cls === c ? " selected" : ""}>Class ${c}</option>`).join("")}</select>
  <select id="ftier" aria-label="Best medal"><option value="">Any medal</option>${TIERS.map(x => `<option value="${x}"${filter.tier === x ? " selected" : ""}>Best: ${TIER_NAME[x]}</option>`).join("")}</select>${map === "all" ? `<label class="row"><input type="checkbox" id="fown"${filter.own ? " checked" : ""}> Only on maps I own</label>` : ""}</div>
  <div class="grid" id="grid">${cards()}</div>`;
}
