// Dropdowns with a search field. A <select> with data-find="animal" (or map, fur, lodge) stays an ordinary one for the rest of the page: it holds the value and says "change".
// Only its list is another one: this pop-up instead of the browser's, with a field on top to type a name in.
let picker = null; // the open list: { sel, key (to find sel again after a redraw), box, at }
const pickerOpen = () => !!picker;
const findable = e => e.target.closest?.("select[data-find]:not(:disabled)");
const pickAll = s => s.trim().split(/\s+/).filter(Boolean);
// What fits the words typed. A map also by an animal that lives there, if no map is called that, like the field above the map list.
function pickHits(sel, text) {
  const words = pickAll(plain(text)), all = [...sel.options], fits = s => { const t = plain(s); return words.every(w => t.includes(w)); }; if (!words.length) return all.map(o => [o]);
  const real = all.filter(o => o.value !== "" && o.value !== "all"), first = o => plain(o.text).startsWith(words[0]) ? 0 : 1, hits = real.filter(o => fits(o.text)).sort((a, b) => first(a) - first(b));
  if (hits.length || sel.dataset.find !== "map") return hits.map(o => [o]);
  return real.map(o => [o, (MAPS[o.value]?.species || []).filter(k => fits(spName(k))).sort(byName).map(spName).join(", ")]).filter(x => x[1]);
}
function drawPicker() {
  const { sel, box } = picker, q = box.querySelector("input"), hits = pickHits(sel, q.value), list = box.querySelector("div"), what = sel.dataset.find; let group = "";
  picker.hits = hits.map(h => h[0]); picker.at = q.value.trim() ? 0 : Math.max(0, picker.hits.indexOf(sel.selectedOptions[0]));
  list.innerHTML = hits.map(([o, why], i) => {
    const g = o.parentNode.label || "", head = g && g !== group && !q.value.trim() ? `<p>${esc(g)}</p>` : "", src = what === "animal" && pic(o.value); group = g;
    return `${head}<div role="option" id="pick${i}" data-i="${i}" aria-selected="${o.selected}">${what !== "animal" ? "" : src ? `<img src="${src}" alt="" loading="lazy">` : "<i></i>"}<span>${what === "fur" && o.value ? furDot(o.text) : ""}${esc(o.text)}${why ? ` <small>${esc(why)}</small>` : ""}</span></div>`;
  }).join("") || `<p>No ${what} here is called that.</p>`;
  list.scrollTop = 0; markPick();
}
function markPick() {
  const { box, at } = picker; box.querySelector(".at")?.classList.remove("at"); const row = box.querySelector("#pick" + at), q = box.querySelector("input");
  if (row) { row.classList.add("at"); row.scrollIntoView({ block: "nearest" }); q.setAttribute("aria-activedescendant", row.id); } else q.removeAttribute("aria-activedescendant");
}
// Under the dropdown, or over it if there's more room.
function placePicker() {
  if (!picker) return; const { box } = picker, sel = pickerSelect(); if (!sel) return closePicker(); const r = sel.getBoundingClientRect(), wide = document.documentElement.clientWidth, under = innerHeight - r.bottom - 12, over = r.top - 12, up = under < 260 && over > under;
  box.style.minWidth = Math.min(wide - 16, Math.max(250, r.width)) + "px"; box.style.maxHeight = Math.max(150, Math.min(400, up ? over : under)) + "px";
  box.style.left = Math.max(8, Math.min(wide - box.offsetWidth - 8, r.left)) + "px"; box.style.top = (up ? r.top - box.offsetHeight - 4 : r.bottom + 4) + "px";
}
const pickerSelect = () => picker.sel.isConnected ? picker.sel : document.querySelector(picker.key); // a redraw makes a new one
function openPicker(sel, typed = "") {
  closePicker(); const box = document.createElement("div"), what = sel.dataset.find, name = `Find ${/^[aeiou]/.test(what) ? "an" : "a"} ${what}`;
  box.id = "picker"; box.popover = "auto"; box.innerHTML = `<input type="search" role="combobox" aria-expanded="true" aria-controls="pickList" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="${name}" aria-label="${name}"><div id="pickList" role="listbox" aria-label="${esc(sel.getAttribute("aria-label") || what)}"></div>`;
  picker = { sel, key: focusKey(sel), box, hits: [], at: 0 }; (sel.closest("dialog") || document.body).append(box); // behind an open dialog nothing can be clicked, so then the list goes inside it
  const q = box.querySelector("input"); q.value = typed; box.showPopover(); drawPicker(); placePicker(); markPick(); q.focus({ preventScroll: true });
  box.addEventListener("beforetoggle", e => { if (e.newState === "closed" && picker?.box === box) picker = null; }); box.addEventListener("toggle", e => { if (e.newState === "closed") box.remove(); }); // a click elsewhere
  box.addEventListener("input", e => { e.stopPropagation(); drawPicker(); }); box.addEventListener("change", e => e.stopPropagation());
  box.addEventListener("click", e => { const row = e.target.closest("[role=option]"); if (row) choosePick(+row.dataset.i); });
  box.addEventListener("pointermove", e => { const row = e.target.closest("[role=option]"); if (row && +row.dataset.i !== picker.at && (e.movementX || e.movementY)) { picker.at = +row.dataset.i; box.querySelector(".at")?.classList.remove("at"); row.classList.add("at"); } });
  box.addEventListener("keydown", e => {
    e.stopPropagation(); const n = picker.hits.length, to = { ArrowDown: picker.at + 1, ArrowUp: picker.at - 1, PageDown: picker.at + 8, PageUp: picker.at - 8 }[e.key]; if (e.isComposing) return;
    if (to != null) { e.preventDefault(); if (n) { picker.at = Math.max(0, Math.min(n - 1, to)); markPick(); } }
    else if (e.key === "Enter") { e.preventDefault(); if (n) choosePick(picker.at); }
    else if (e.key === "Escape" || e.key === "Tab") { if (e.key === "Escape") e.preventDefault(); const sel = pickerSelect(); closePicker(); sel?.focus({ preventScroll: true }); }
  });
}
function closePicker() { if (!picker) return; const { box } = picker; picker = null; box.remove(); }
function choosePick(i) {
  const value = picker.hits[i].value, sel = pickerSelect(); closePicker(); if (!sel) return; sel.focus({ preventScroll: true });
  if (sel.value !== value) { sel.value = value; sel.dispatchEvent(new Event("change", { bubbles: true })); }
}
let pickShut = null; // the dropdown whose list was open when the mouse went down on it: that click closes it
document.addEventListener("mousedown", e => { const sel = findable(e); pickShut = null; if (!sel || e.button) return; e.preventDefault(); if (picker && pickerSelect() === sel) pickShut = sel; });
document.addEventListener("click", e => { const sel = findable(e); if (!sel) return; const shut = pickShut === sel; pickShut = null; if (shut) closePicker(); else openPicker(sel); });
document.addEventListener("keydown", e => {
  const sel = findable(e); if (!sel || e.target !== sel || e.ctrlKey || e.metaKey || e.isComposing) return; const letter = e.key.length === 1 && e.key !== " " && !e.altKey;
  if (letter || [" ", "Enter", "ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); openPicker(sel, letter ? e.key : ""); }
}, true);
addEventListener("resize", placePicker); addEventListener("scroll", e => { if (picker && !picker.box.contains(e.target)) placePicker(); }, true);
