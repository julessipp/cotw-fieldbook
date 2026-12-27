const places = {}; // how far down each screen was, for coming back to it
let drag = null;
$("view").addEventListener("wheel", e => {
  const svg = e.target.closest?.(".mapbox")?.querySelector("#zmap"), list = e.target.closest?.("#zpop .in"); if (!svg || list?.scrollHeight > list?.clientHeight) return; e.preventDefault();
  const d = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 4 : 1); // a wheel click is 100, a touchpad sends many small steps
  zoomBy(Math.exp(Math.max(-.5, Math.min(.5, d * .0022))), ...spotAt(svg, e), Math.abs(d) > 40);
}, { passive: false });
$("view").addEventListener("pointerdown", e => { const svg = e.target.closest?.("#zmap"); if (svg && e.button === 0) drag = { x: e.clientX, y: e.clientY, view: shown || zone.view, width: side(svg), mark: e.target.closest("[data-zone],[data-cluster],.you"), moved: false, pick: !!svg.dataset.pick, dot: e.target.closest(".mark")?.dataset.dot }; });
addEventListener("pointermove", e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved ||= Math.hypot(dx, dy) > 4;
  if (drag.moved) { const k = drag.view.s / drag.width; zone.view = keepIn({ ...drag.view, x: drag.view.x - dx * k, y: drag.view.y - dy * k }); drawZones(); }
});
let tap = null; // the last click on the map: a second one right after it goes closer instead of undoing the first
addEventListener("pointerup", e => { const d = drag; drag = null; if (!d || d.moved) return;
  if (tap && e.timeStamp - tap.time < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6 && !(d.dot && tap.dot && d.dot !== tap.dot)) { const svg = $("zmap"), still = tap.view === zone.view; tap = null; if (svg && still) zoomBy(.5, ...spotAt(svg, e)); return; }
  tap = { time: e.timeStamp, x: e.clientX, y: e.clientY, view: zone.view, dot: d.dot }; if (d.pick) { const svg = $("zmap"); if (!svg?.dataset.pick) return; if (d.dot) pickDot(d.dot, svg); else if (spoil.here) closePop(); else pickSpot(e, svg); } else if (tab !== "zones") return; else if (d.mark?.isConnected) pickHere(d.mark); else if (zone.pick) closePop(); });
addEventListener("pointercancel", () => { drag = null; });
// Pointing at a mark names it at once and lights up its row. Pointing at a row rings its mark.
let pointed = null;
function point(el) {
  if (el === pointed) return; pointed = el; $("ztip")?.remove(); $("zring")?.remove(); for (const r of document.querySelectorAll("#zlist .hov")) r.classList.remove("hov");
  const svg = $("zmap"); if (!svg || !el || drag) return; const mark = el.closest("#zmap .mark"), d = el.dataset;
  if (mark) {
    const t = mark.querySelector("title"); if (t) { d.tip = t.textContent; t.remove(); } // the browser's own label takes a second
    const row = d.dot || d.zone; if (row) for (const r of document.querySelectorAll(d.zone ? "#zlist [data-zone]" : "#zlist [data-herd]")) if ((r.dataset.zone || r.dataset.herd) === row) r.classList.add("hov");
    if (!d.tip || mark.classList.contains("on") && $("zpop")?.firstChild) return;
    const box = svg.parentNode, b = box.getBoundingClientRect(), m = mark.getBoundingClientRect(), tip = document.createElement("div"), way = mark.matches(".you,.spot") ? "" : wayTo({ x: +d.x, z: +d.z });
    tip.id = "ztip"; tip.textContent = d.tip + (way ? ", " + way : ""); box.append(tip); const x = m.x + m.width / 2 - b.x, y = m.y - b.y;
    tip.style.left = Math.max(4, Math.min(b.width - tip.offsetWidth - 6, x - tip.offsetWidth / 2)) + "px"; tip.style.top = (y > tip.offsetHeight + 8 ? y - tip.offsetHeight - 5 : y + m.height + 5) + "px"; return;
  }
  const key = d.zone || d.herd || herds[zoneMap()]?.animals.find(a => a.key === d.track)?.group.key, to = key && [...svg.querySelectorAll("[data-zone],[data-dot]")].find(g => (g.dataset.zone || g.dataset.dot) === key); if (!to) return;
  const v = shown, k = v.s / side(svg); svg.insertAdjacentHTML("beforeend", `<g id="zring" class="mark" data-x="${to.dataset.x}" data-z="${to.dataset.z}" transform="translate(${to.dataset.x} ${to.dataset.z}) scale(${k})"><circle r="${d.zone ? 18 : 11}"/></g>`);
}
$("view").addEventListener("pointerover", e => point(e.target.closest?.("#zmap .mark,#zlist [data-zone],#zlist [data-herd],#zlist [data-track]") || null));
$("view").addEventListener("pointerleave", () => point(null)); for (const type of ["pointerdown", "wheel"]) $("view").addEventListener(type, () => point(null), { passive: true });
addEventListener("resize", () => { if (MAP_TABS.includes(tab)) drawZones(); });
