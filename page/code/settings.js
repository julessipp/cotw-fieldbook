const DISCLAIMER = "A fan project, free for everyone. Parts of the materials used are property of Fatalist Development or its affiliates. All rights reserved. This material is not approved or endorsed by Fatalist Development AB or any of its affiliates.";
function settings() {
  const local = s => new Date(s * 1000 - new Date(s * 1000).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return `<div class="top"><h2>Settings</h2></div>
  <div class="note"><h3>History folder</h3><p>Your history is kept in <b>${HOME_FILE}</b> in a folder you choose, and saved there after every change. Daily copies of the last ${KEEP_DAYS} days go into its "backups" folder. If the browser forgets everything, choose the same folder again and it's all back.</p>
  <p class="${home && HOME_TROUBLE[homeState] ? "warn" : ""}">${home ? HOME_TROUBLE[homeState] || `On, in "${esc(home.name)}".` : window.showDirectoryPicker ? "Not chosen yet, so your history is only in this browser." : "This browser can't save to a folder. Use Export instead."}</p>
  <div class="row">${window.showDirectoryPicker ? `<button data-act="home">${home ? "Change folder" : "Choose history folder"}</button>` : ""}<button data-act="export">Export a copy</button><button data-act="import">Import a copy</button></div></div>
  <div class="note"><h3>Runs</h3><p>Start a run whenever you start a new game. A run lasts until the next one starts, and you can switch between them above the map list. No harvest is ever deleted.</p>${runs().map(r => `<div class="row" style="margin-bottom:8px"><input id="rn${r.id}" data-runname="${r.id}" value="${esc(r.name)}" aria-label="Run name"><input id="rs${r.id}" type="datetime-local" data-runstart="${r.id}" value="${local(r.start)}" aria-label="Start of ${esc(r.name)}"><span>${db.kills.filter(k => runOf(k) === r.id).length} harvests</span><button data-delrun="${r.id}">Remove run</button></div>`).join("")}<button data-act="newRun">Start a new run now</button></div>
  <div class="note"><h3>New harvests</h3><p>A message appears when a harvest comes in. The sound lets you notice it while you play. Browsers only allow it after you've clicked somewhere on the page once.</p><label class="row"><input type="checkbox" id="sound"${db.sound ? " checked" : ""}> Play a sound</label></div>
  <div class="note"><h3>Maps you own</h3><p>Every map stays visible. This only decides which group it's listed in.</p><div class="owned">${Object.keys(MAPS).map(m => `<label class="row"><input type="checkbox" data-own="${m}"${db.owned.includes(+m) ? " checked" : ""}> ${esc(MAPS[m].name)}</label>`).join("")}</div></div>
  <div class="note"><h3>Collection of a map</h3><p>An animal counts on every map it lives on, wherever you harvested it. For a harder collection, turn this on: then each map starts from zero and needs its own harvests, medals and furs. "Every species" always counts all maps.</p><label class="row"><input type="checkbox" id="permap"${db.perMap ? " checked" : ""}> Only count harvests from that map</label></div>
  <div class="note"><h3>Example data</h3><p>${example ? "You're looking at a made-up season. None of it is saved." : "Look around with a made-up season. Your own data stays as it is, and comes back when you leave the example."}</p><div class="row"><button data-act="example">${example ? "Leave the example" : "Show example data"}</button></div></div>
  <details class="note"${db.spoilers ? " open" : ""}><summary>Spoilers</summary><p>Adds a quiet "Live animals" tab that can tell you which diamonds, Great Ones and rare furs are alive on a map, and where they live, and a "Live feed" of what appears, disappears and gets killed while you play. The map also gets layers with the need zones and places you haven't found, and the animals. Missions show the names, steps and rewards of the locked ones. This takes some of the surprise out of hunting.</p><label class="row"><input type="checkbox" id="spoilers"${db.spoilers ? " checked" : ""}> Show spoilers</label></details>
  ${EDITION.online ? `<p class="soft">${DISCLAIMER}</p>` : ""}`;
}
function addDialog() {
  const d = $("dlg"), now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  d.innerHTML = `<form method="dialog"><h3>Add a harvest</h3><label>Animal<select name="sp">${speciesOptions()}</select></label><label>Map<select name="map">${mapOptions(map === "all" ? currentMap ?? db.owned[0] : +map)}</select></label><label>Sex<select name="sex"><option value="">Not noted</option><option value="m">Male</option><option value="f">Female</option></select></label><label>Fur (optional)<select name="fur"></select></label><label>Medal<select name="tier">${[...TIERS].reverse().map(t => `<option value="${t}">${TIER_NAME[t]}</option>`).join("")}</select></label><label>Score (optional)<input name="score" type="number" step="any" min="0"></label><label>Weight in kg (optional)<input name="weight" type="number" step="any" min="0"></label><label>Shot distance in metres (optional)<input name="dist" type="number" step="any" min="0"></label><label>When<input name="time" type="datetime-local" value="${now}" required></label><div class="row"><button class="main" value="ok">Add harvest</button><button value="" formnovalidate>Cancel</button></div></form>`;
  const form = d.querySelector("form"), fillFurs = () => {
    const sex = { m: 1, f: 2 }[form.sex.value] || 0, was = form.fur.value, names = [...new Set((DETAILS[form.sp.value]?.furs || []).filter(f => !sex || !f[1] || f[1] === sex).map(f => f[0]))];
    form.fur.innerHTML = '<option value="">Not noted</option>' + names.map(n => `<option value="${FUR_IDS[n]}">${esc(FUR_NAMES[n])}</option>`).join("");
    if ([...form.fur.options].some(o => o.value === was)) form.fur.value = was;
  };
  form.sp.onchange = form.sex.onchange = fillFurs; fillFurs();
  d.onclose = () => {
    if (d.returnValue !== "ok") return;
    const f = new FormData(d.querySelector("form")), time = Math.floor(new Date(f.get("time")).getTime() / 1000);
    const k = { id: "manual-" + Date.now(), src: "manual", sp: f.get("sp"), time, map: +f.get("map"), sure: true, tier: f.get("tier"), score: +f.get("score") || 0, weight: +f.get("weight") || 0, dist: +f.get("dist") || 0, ...(f.get("sex") ? { male: f.get("sex") === "m" } : {}), ...(f.get("fur") ? { fh: +f.get("fur") } : {}) };
    addKill(k); save(); render();
    if (!db.run || runOf(k) === db.run) toast([describe(k, [])]); else toast([["Harvest added", "Its date is outside the run on screen. Choose \"All harvests\" to see it."]]);
  };
  d.returnValue = ""; d.showModal();
}
