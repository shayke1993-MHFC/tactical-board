"use strict";
/* חיפוש, מיון ועמדות ברשימות השחקנים. העמדה היא העמדה הראשית של השחקן, והיא נשמרת בסגל */
const POS = { gk: "שוער", cb: "בלם", rb: "מגן ימני", lb: "מגן שמאלי", dm: "קשר אחורי", cm: "קשר", am: "קשר התקפי", rw: "כנף ימין", lw: "כנף שמאל", st: "חלוץ" };
const LINES = [["שוערים", ["gk"]], ["הגנה", ["cb", "rb", "lb"]], ["קישור", ["dm", "cm", "am"]], ["התקפה", ["rw", "lw", "st"]], ["בלי עמדה", [""]]];
const cleanPos = v => Object.hasOwn(POS, v) && v !== "gk" ? v : "";
const posOf = p => p.gk ? "gk" : cleanPos(p.pos || "");
const SORTS = { num: "מספר", abc: "א׳-ב׳", pos: "עמדה" }, sortNow = () => SORTS[prefs.sort] ? prefs.sort : "num";
const byName = (a, b) => a.name.localeCompare(b.name, "he"), byNum = (a, b) => (a.number || 100) - (b.number || 100) || byName(a, b), posAt_ = p => { const i = Object.keys(POS).indexOf(posOf(p)); return i < 0 ? 99 : i; };
const inOrder = l => [...l].sort({ num: byNum, abc: byName, pos: (a, b) => posAt_(a) - posAt_(b) || byNum(a, b) }[sortNow()]);
let seekText = "", seekSheet = null;
/* הטקסט שלפיו מחפשים: שם, כינוי, מספר ועמדה */
const seekOf = p => `data-s="${esc([p.name, p.nick, p.number, POS[posOf(p)]].filter(Boolean).join(" ").toLowerCase())}"`;
const tagOf = p => { const t = [p.number, POS[posOf(p)]].filter(Boolean).join(", "); return t ? `<small class="tag">${esc(t)}</small>` : ""; };
function pickBar() {
  if (seekSheet !== sheetFn) { seekText = ""; seekSheet = sheetFn; } const none = squad.filter(p => !posOf(p)).length;
  return squad.length < 6 ? "" : `<div class="pickbar"><input type="search" id="p-find" value="${esc(seekText)}" placeholder="חיפוש שחקן" aria-label="חיפוש שחקן לפי שם, מספר או עמדה" autocomplete="off" enterkeyhint="search"><div class="seg" role="group" aria-label="מיון לפי">${Object.entries(SORTS).map(([k, t]) => `<button type="button" data-act="sortBy" data-k="${k}" class="${sortNow() === k ? "on" : ""}" aria-pressed="${sortNow() === k}">${t}</button>`).join("")}</div>${sortNow() === "pos" && none ? `<button type="button" class="posnote" data-act="posAll">${none === squad.length ? "עוד לא נקבעו עמדות. לקביעה" : none === 1 ? "לשחקן אחד אין עמדה. לקביעה" : `ל־${none} שחקנים אין עמדה. לקביעה`}</button>` : ""}</div><p id="p-none" hidden>לא נמצא שחקן כזה.</p>`;
}
/* line מחזיר שורה אחת. במיון לפי עמדה יש כותרת לכל קו. keeper: true כשמחפשים שחקן שדה והשוערים בסוף, "first" כשמחפשים שוער */
function pickList(list, line, cls = "", keeper = false) {
  const l = inOrder(list); if (sortNow() !== "pos") return `<ul class="${cls}">${(keeper ? [...l.filter(p => !!p.gk === (keeper === "first")), ...l.filter(p => !!p.gk !== (keeper === "first"))] : l).map(line).join("")}</ul>`;
  const groups = LINES.map(([t, ks]) => [t, l.filter(p => ks.includes(posOf(p)))]).filter(g => g[1].length); if (keeper === true && groups[0]?.[0] === LINES[0][0]) groups.push(groups.shift());
  return `<ul class="${cls}">${groups.map(([t, g]) => `<li class="grp" role="presentation">${t}<b>${g.length}</b></li>${g.map(line).join("")}`).join("")}</ul>`;
}
function sift() {
  const q = seekText.trim().toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
  $("body").querySelectorAll("li[data-s]").forEach(li => { const s = li.dataset.s, ok = q.every(w => /^\d+$/.test(w) ? s.split(" ").includes(w) : s.includes(w)); li.hidden = !ok; n += ok; });
  $("body").querySelectorAll("li.grp").forEach(h => { let e = h.nextElementSibling, any = false; while (e && !e.classList.contains("grp")) { any ||= !e.hidden; e = e.nextElementSibling; } h.hidden = !any; });
  $("body").querySelectorAll("ul.outs").forEach(u => { const h = u.previousElementSibling; if (h?.tagName === "H3") h.hidden = ![...u.children].some(li => !li.hidden); });
  if ($("p-none")) $("p-none").hidden = !q.length || n > 0;
}
function wirePick() { const f = $("p-find"); if (!f) return; f.oninput = () => { seekText = f.value; sift(); }; f.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); f.blur(); } }; if (seekText) sift(); }
function setPos(p, v) { if (v === "gk") { p.gk = true; delete p.pos; } else { p.gk = false; if (cleanPos(v)) p.pos = v; else delete p.pos; } save(); }
const posSelect = p => `<select data-pos="${esc(p.id)}" aria-label="העמדה של ${esc(p.name)}"><option value="">בלי עמדה</option>${Object.entries(POS).map(([k, t]) => `<option value="${k}" ${posOf(p) === k ? "selected" : ""}>${t}</option>`).join("")}</select>`;
function wirePos() { $("body").querySelectorAll("[data-pos]").forEach(el => el.onchange = () => { setPos(squad.find(p => p.id === el.dataset.pos), el.value); if ($("p-left")) $("p-left").textContent = posLeft(); }); }
const posLeft = () => { const n = squad.filter(p => !posOf(p)).length; return n ? `נשארו ${n} בלי עמדה.` : "לכולם יש עמדה."; };
let posFrom = null;
const posSheet = () => ["עמדות", `<p>העמדה הראשית של כל שחקן. נשמר מיד, ומשמש למיון ולחיפוש. <span id="p-left">${posLeft()}</span></p><ul class="posl">${[...squad].sort(byNum).map(p => `<li>${avatar(p)}<span>${esc(p.name)}</span>${posSelect(p)}</li>`).join("")}</ul><button class="go" data-act="posDone">סיום</button>`, () => { drawAvatars(); wirePos(); }];
const pickActs = {
  sortBy(k) { prefs.sort = k; save(); refreshSheet(); renderSide(); },
  posAll() { posFrom = [sheetFn, sheetArg]; sheet(posSheet); $("sheet").scrollTop = 0; }, posDone() { const f = posFrom; posFrom = null; f ? sheet(...f) : closeSheet(); }
};
