"use strict";
/* ---------- מצב הצגה: מסך מלא לחדר ההלבשה ---------- */
/* מצייר על קנבס משלו ולא נוגע בלוח הפתוח, אז שום דבר לא משתנה בטעות מול השחקנים */
let show = null;
const slidesOf = b => isTrain(b) ? b.steps.map((s, i) => ({ b, i, film: { ...b, steps: chain(s), hold: 0 }, title: drillName(s, i), sub: [s.drill?.min ? s.drill.min + " דקות" : "", s.drill?.area].filter(Boolean).join(", "), view: viewOf(b, s), cam: s.drill?.cam || null })) : [{ b, film: b, title: b.title, sub: "", view: b.view, cam: b.cam || null }];
function openShow(list, from = 0) {
  const slides = list.flatMap(slidesOf); if (!slides.length) return;
  closeSheet(); stopPlay(); flush();
  const el = document.createElement("div"); el.id = "show"; el.setAttribute("aria-label", "מצב הצגה");
  el.innerHTML = `<canvas></canvas><div class="s-top"><h1></h1><p></p></div><p class="s-cap"></p><div class="s-bar"><button data-act="showEnd" aria-label="יציאה מההצגה">${icon("x")}</button><button data-act="showGo" data-k="-1" aria-label="הקודם">${icon("prev")}</button><button data-act="showPlay" class="s-play" aria-label="הפעלה או השהיה">${icon("play")}</button><button data-act="showGo" data-k="1" aria-label="הבא">${icon("next")}</button><span class="s-n" dir="ltr"></span><i></i>${["#FFE27A", "#F0674C", "#38C6F4"].map(c => `<button data-act="showPen" data-k="${c}" class="s-ink" style="--c:${c}" aria-label="ציור שנמחק לבד"></button>`).join("")}</div>`;
  document.body.append(el); document.body.classList.add("showing");
  show = { el, slides, at: clamp(from, 0, slides.length - 1), ms: 0, on: false, stop: null, pen: "", ink: [], c: el.querySelector("canvas"), x: null, timers: [] }; show.x = show.c.getContext("2d");
  showTouch(show.c); showSlide(show.at); showWake();
  (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
  navigator.wakeLock?.request("screen").then(l => show ? show.lock = l : l.release()).catch(() => {});
}
function closeShow() {
  if (!show) return; const s = show; show = null; s.lock?.release?.().catch?.(() => {}); s.timers.forEach(clearTimeout); clearTimeout(s.hide); cancelAnimationFrame(s.raf);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); s.el.remove(); document.body.classList.remove("showing"); if (!lobbyOpen()) render();
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && show?.full) closeShow(); else if (show) { show.full = !!document.fullscreenElement; showDraw(); } });
addEventListener("resize", () => { if (show) { show.ink = []; showDraw(); } });
const showFilm = () => show.slides[show.at].film;
function showSlide(i) {
  show.at = i; show.ms = 0; show.on = false; show.stop = null; show.ink = []; const s = show.slides[i];
  show.el.querySelector("h1").textContent = s.title; show.el.querySelector(".s-top p").textContent = s.sub; show.el.querySelector(".s-n").textContent = show.slides.length > 1 ? `${i + 1} / ${show.slides.length}` : "";
  show.el.querySelector(".s-play").hidden = s.film.steps.length < 2;
  /* תמונות של שחקנים נטענות רגע אחרי */
  show.timers.forEach(clearTimeout); show.timers = [150, 500, 1200].map(t => setTimeout(() => show && showDraw(), t)); showDraw();
}
const showPace = s => s.b.pace || SPEEDS[prefs.speed] || 1;
function showDraw() {
  if (!show || show.raf) return; show.raf = requestAnimationFrame(now => {
    if (!show) return; show.raf = 0; const s = show.slides[show.at], b = s.film, v = showPace(s), w = innerWidth, h = innerHeight, d = Math.min(2.5, devicePixelRatio || 1), c = show.c, x = show.x;
    if (show.on) { show.ms += Math.min(100, now - (show.t || now)); const end = show.stop ?? duration(b, v); if (show.ms >= end) { show.ms = show.stop ?? end - 1; show.on = false; show.stop = null; showWake(); } } show.t = now;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0);
    const f = b.steps.length > 1 ? sceneAt(b, show.ms, v) : { scene: b.steps[0], i: 0 }, note = f.scene.note || "", up = !!s.b.set || s.view === "own", tall = h * 1.05 > w;
    drawBoard(x, w, h, s.b, f.scene, { look: prefs.look, token: prefs.token, tilt: prefs.tilt, names: prefs.names, plate: prefs.plate, dash: prefs.dash, roomy: isTrain(s.b), tidy: !!s.b.set, view: s.view, cam: s.cam, vertical: up || tall, big: (s.b.mode === "lineup" ? tall ? 1.45 : 1.1 : 1) * (s.b.size || prefs.size), unit: Math.max(11, Math.min(w, h) / 62), inset: !tall && h <= 480 ? { t: 10, r: 154, l: 154, b: 10 } : { t: s.sub ? 92 : 74, r: 14, l: 14, b: note ? 84 : 26 } });
    const cap = show.el.querySelector(".s-cap"); if (cap.textContent !== note) cap.textContent = note; show.el.classList.toggle("light", !LOOKS[prefs.look].grain);
    show.el.querySelector(".s-play use").setAttribute("href", show.on ? "#i-pause" : "#i-play");
    show.ink = show.ink.filter(k => !k.end || now - k.end < 4200); x.lineCap = x.lineJoin = "round";
    for (const k of show.ink) { x.globalAlpha = k.end ? clamp((4200 - (now - k.end)) / 900, 0, 1) : 1; x.strokeStyle = k.c; x.lineWidth = Math.max(4, Math.min(w, h) / 130); x.beginPath(); k.p.forEach(p => x.lineTo(...p)); x.stroke(); } x.globalAlpha = 1;
    if (show.on || show.ink.length) showDraw();
  });
}
/* "הבא" במהלך: שלב אחד קדימה ועוצר, כדי להסביר. בסוף המהלך עובר ללוח הבא */
function showGo(by) {
  if (!show) return; const s = show.slides[show.at], b = s.film, v = showPace(s), plays = s.b.mode === "anim" && b.steps.length > 1, i = plays ? sceneAt(b, show.stop ?? show.ms, v).i : 0; show.ink = [];
  if (by > 0 && plays && i < b.steps.length - 1) { show.stop = stepStart(b, i + 1, v) + 1; const go = stepStart(b, i, v) + holdMs(b, i, v); if (show.ms < go) show.ms = go; show.on = true; show.t = 0; showDraw(); return; }
  if (by < 0 && plays && show.ms > 1) { const j = sceneAt(b, show.ms, v), k = j.t ? j.i : Math.max(0, j.i - 1); show.on = false; show.stop = null; show.ms = k ? stepStart(b, k, v) + 1 : 0; showDraw(); return; }
  showJump(by);
}
function showJump(by) { const n = show.at + by; if (n < 0 || n >= show.slides.length) { showWake(); return; } showSlide(n); }
function showPlay() { if (showFilm().steps.length < 2) return; const end = duration(showFilm(), showPace(show.slides[show.at])); if (show.on) show.on = false; else { if (show.ms >= end - 950) show.ms = 0; show.stop = null; show.on = true; show.t = 0; } showWake(); showDraw(); }
/* הכפתורים נעלמים לבד ומופיעים בנגיעה */
function showWake() { if (!show) return; show.el.classList.add("awake"); clearTimeout(show.hide); show.hide = setTimeout(() => show?.el.classList.remove("awake"), 3500); }
function showTouch(c) {
  let d = null;
  c.addEventListener("pointerdown", e => { if (d) return; c.setPointerCapture(e.pointerId); d = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (show.pen) { show.ink.push(d.k = { c: show.pen, p: [[e.clientX, e.clientY]] }); showDraw(); } });
  c.addEventListener("pointermove", e => { if (!d) { if (e.pointerType === "mouse") showWake(); return; } if (d.id === e.pointerId && d.k) d.k.p.push([e.clientX, e.clientY]); });
  const up = e => { if (!d || d.id !== e.pointerId) return; const q = d, dx = e.clientX - q.x, dy = e.clientY - q.y; d = null; if (!show) return;
    if (q.k) { q.k.end = performance.now(); if (Math.hypot(dx, dy) < 8 && q.k.p.length < 4) { show.ink = show.ink.filter(k => k !== q.k); showWake(); } showDraw(); return; } if (e.type === "pointercancel") return;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) showJump(dx > 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 12) { if (showFilm().steps.length > 1) showPlay(); else showWake(); } };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
}
addEventListener("keydown", e => {
  if (!show) return; e.stopImmediatePropagation(); const k = e.key;
  if (k === "Escape") closeShow(); else if (["ArrowLeft", "PageDown", "Enter"].includes(k)) { e.preventDefault(); showGo(1); } else if (["ArrowRight", "PageUp"].includes(k)) { e.preventDefault(); showGo(-1); } else if (e.code === "Space") { e.preventDefault(); showPlay(); }
}, true);

/* בחירת כמה לוחות להצגה, לפי סדר הנגיעה */
const showList = () => (prefs.show || []).map(id => boards.find(b => b.id === id)).filter(Boolean);
const showSheet = () => {
  const all = [...boards].sort((a, b) => b.updated - a.updated), on = showList();
  return ["הצגה לשחקנים", `<p>נוגעים בלוחות לפי הסדר שבו רוצים להציג. הבחירה נשמרת.</p>${all.length > 8 ? `<input type="search" id="sh-find" placeholder="חיפוש לפי שם" aria-label="חיפוש לוח" autocomplete="off">` : ""}<button class="go" data-act="showStart" ${on.length ? "" : "disabled"}>התחלת ההצגה</button><ul class="shows">${all.map(b => { const n = on.indexOf(b) + 1; return `<li><button data-act="showPick" data-k="${esc(b.id)}" class="${n ? "on" : ""}" aria-pressed="${!!n}"><i>${n || ""}</i><span>${esc(b.title)}<small>${esc(MODES[kindOf(b)])}${isTrain(b) ? ", " + trainInfo(b) : b.mode === "anim" && !b.set ? ", " + steps_(b.steps.length) : ""}</small></span></button></li>`; }).join("")}</ul>`,
    () => { if ($("sh-find")) $("sh-find").oninput = e => { const q = e.target.value.trim(); $("body").querySelectorAll(".shows li").forEach(li => li.hidden = !li.textContent.includes(q)); }; }];
};
const showActs = {
  showNow() { openShow([board], isTrain(board) ? step : 0); }, showMany: () => sheet(showSheet), showStart() { openShow(showList()); }, showEnd: closeShow, showGo(k) { showWake(); showGo(+k); }, showPlay,
  showPick(k) { const l = showList().map(b => b.id); prefs.show = l.includes(k) ? l.filter(i => i !== k) : [...l, k]; save(); const on = prefs.show; $("body").querySelectorAll(".shows button").forEach(b => { const n = on.indexOf(b.dataset.k) + 1; b.classList.toggle("on", !!n); b.setAttribute("aria-pressed", !!n); b.querySelector("i").textContent = n || ""; }); $("body").querySelector("[data-act=showStart]").disabled = !on.length; },
  showPen(k) { show.pen = show.pen === k ? "" : k; show.el.querySelectorAll(".s-ink").forEach(b => b.classList.toggle("on", b.dataset.k === show.pen)); showWake(); }
};

/* ---------- דמות גוף מלא ---------- */
/* הראש נגזר מהתמונה שבסגל, והצוואר נכנס לתוך החולצה. התמונה עצמה לא משתנה, והגוף נשאר ציור אחיד.
   כשהרקע מורכב מדי לגזירה הפנים מופיעות בעיגול. 110 נקודות כאן הן רוחב הראש, 192 קו הסנטר */
const heads = new WeakMap(), HW = 200, HH = 244;
function headOf(img) {
  if (heads.has(img)) return heads.get(img);
  const b = bust(img), whole = sticker(img).whole, cv = () => { const c = document.createElement("canvas"); c.width = HW * 2; c.height = HH * 2; const x = c.getContext("2d", { willReadFrequently: true }); x.scale(2, 2); x.imageSmoothingQuality = "high"; return [c, x]; };
  const [a, x] = cv(); let k = 110 / b.head, out;
  /* הצוואר הוא השורה הצרה ביותר מתחת לראש. כשרואים אותו הסנטר נקבע לפיו, ולא לפי גובה השיער */
  const wide = (() => { const d = b.c.getContext("2d").getImageData(0, 0, 276, 276).data; return y => { let l = -1, r = -1; for (let i = 0; i < 276; i += 2) if (d[(y * 276 + i) * 4 + 3] > 120) { if (l < 0) l = i; r = i; } return r - l; }; })();
  let neck = 0, thin = 1e9, grew = false; for (let y = Math.round(b.top + b.head * 1.05); y < Math.min(b.end - 2, b.top + b.head * 2); y += 2) { const w = wide(y); if (w > 0 && w < thin) { thin = w; neck = y; } if (w > thin * 1.1) grew = true; if (thin < b.head * .9 && w > thin * 1.3) break; }
  /* בלי התרחבות מתחת לשורה הצרה אין בתמונה צוואר: היא נחתכה בסנטר, והקצה שלה הוא הסנטר */
  const short = !grew && b.end - b.top < b.head * 1.7, tall = short ? clamp(b.end - b.top - 2, b.head * .9, b.head * 1.7) : neck && thin < b.head * .92 ? clamp(neck - b.head * .06 - b.top, b.head * 1.15, b.head * 1.75) : b.head * 1.36; k = Math.min(k, 176 / tall); const lift = (short ? 203 : 192) - tall * k;
  /* אמצע הלסת, כדי שהראש יישב מעל הצוואר גם כשהוא מוטה */
  const jaw = (() => { const d = b.c.getContext("2d").getImageData(0, 0, 276, 276).data, l = []; for (let y = Math.round(b.top + tall * (short ? .88 : .97)); y < Math.min(b.end, b.top + tall * (short ? .96 : 1.06)); y++) { let p = -1, q = -1; for (let i = 0; i < 276; i++) if (d[(y * 276 + i) * 4 + 3] > 120) { if (p < 0) p = i; q = i; } if (q > p) l.push((p + q) / 2); } l.sort((p, q) => p - q); return l.length ? l[l.length >> 1] : b.cx; })(), slide = clamp((b.cx - jaw) * k, -24, 24) * (short ? 1 : .6);
  if (whole) {
    x.drawImage(whole, HW / 2 - b.cx * k + slide, lift - b.top * k, 276 * k, 276 * k);
    const m = cv(), y = m[1]; y.beginPath(); y.moveTo(2, 0); y.lineTo(198, 0); y.lineTo(194, 118); if (short) y.bezierCurveTo(182, 160, 148, 205, 100, 205); else y.bezierCurveTo(186, 160, 154, 184, 132, 203); if (!short) { y.quadraticCurveTo(128, 208, 128, 216); y.lineTo(128, HH); y.lineTo(72, HH); y.lineTo(72, 216); y.quadraticCurveTo(72, 208, 68, 203); y.bezierCurveTo(46, 184, 14, 160, 6, 118); } else y.bezierCurveTo(52, 205, 18, 160, 6, 118); y.closePath(); y.fill();
    x.globalCompositeOperation = "destination-in"; x.drawImage(m[0], 0, 0, HW, HH); const raw = x.getImageData(0, 0, HW * 2, HH * 2).data, fade = short ? x.createLinearGradient(0, 188, 0, 205) : x.createLinearGradient(0, 203, 0, 226); fade.addColorStop(0, "#000"); fade.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = fade; x.fillRect(0, 0, HW, HH);
    const t = cv(), z = t[1]; z.drawImage(a, 0, 0, HW, HH); z.globalCompositeOperation = "source-in"; z.fillStyle = "#0A2419"; z.fillRect(0, 0, HW, HH);
    const o = cv(), q = o[1]; for (let i = 0; i < 20; i++) q.globalAlpha = .16, q.drawImage(t[0], Math.cos(i * Math.PI / 10) * 1.6, Math.sin(i * Math.PI / 10) * 1.6, HW, HH); q.globalAlpha = 1; q.globalCompositeOperation = "destination-out"; const off = q.createLinearGradient(0, 182, 0, 202); off.addColorStop(0, "rgba(0,0,0,0)"); off.addColorStop(1, "#000"); q.fillStyle = off; q.fillRect(0, 0, HW, HH); q.globalCompositeOperation = "source-over"; q.drawImage(a, 0, 0, HW, HH);
    /* גוון העור מהלחיים, כדי שהידיים והרגליים יתאימו לפנים */
    const px = [[74, 138], [126, 138], [82, 128], [118, 128], [100, 132]].flatMap(([u, v]) => { const d = x.getImageData(u * 2 - 8, v * 2 - 8, 16, 16).data, l = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 240 && d[i] > d[i + 1] && d[i + 1] > d[i + 2] * .9) l.push([d[i], d[i + 1], d[i + 2]]); return l; }).sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]), mid = px[Math.floor(px.length * .86)];
    const tint = px.length > 200 ? mid : [217, 168, 130], nk = []; for (let v = 202; v < 216; v++) for (let u = 84; u < 117; u++) { const i = (v * 2 * HW * 2 + u * 2) * 4, [R, G, B, A] = [raw[i], raw[i + 1], raw[i + 2], raw[i + 3]]; if (A > 240 && R > G && G > B * .9) nk.push([R, G, B]); }
    nk.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]); const near = short ? null : nk[nk.length >> 1], sum = q => q[0] + q[1] + q[2], fits = near && nk.length > 130 && sum(near) > sum(tint) * .45 && sum(near) < sum(tint) * 1.1;
    /* צבע הצוואר נלקח מהצוואר שבתמונה. כשהוא מכוסה בבגד הוא נגזר מגוון הפנים */
    out = { c: o[0], cut: true, skin: px.length > 200 ? `rgb(${mid.map((q, i) => Math.round(q * .7 + (mid[0] * .3 + mid[1] * .59 + mid[2] * .11) * [1.27, .95, .76][i] * .3)).join()})` : "", neck: `rgb(${(fits ? near.map((q, i) => Math.round(q * .7 + tint[i] * .84 * .3)) : tint.map((q, i) => Math.round((q * .7 + (tint[0] * .3 + tint[1] * .59 + tint[2] * .11) * [1.27, .95, .76][i] * .3) * .87))).join()})`, short };
  } else {
    const N = 160, c = document.createElement("canvas"), y = c.getContext("2d"), f = N / (b.head * 1.5); c.width = c.height = N; y.fillStyle = "#DCE8E1"; y.fillRect(0, 0, N, N); y.imageSmoothingQuality = "high"; y.drawImage(b.c, N / 2 - b.cx * f, N * .05 - b.top * f, 276 * f, 276 * f); out = { c, cut: false, skin: "" };
  }
  heads.set(img, out); return out;
}
/* צבע בהיר או כהה יותר, לאור ולצל */
const tones = new Map();
function tone(col, k) {
  const key = col + k; if (tones.has(key)) return tones.get(key);
  const n = col[0] === "#" ? [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16)) : (col.match(/\d+/g) || [200, 160, 130]).slice(0, 3).map(Number), v = `rgb(${n.map(q => Math.round(k < 0 ? q * (1 + k) : q + (255 - q) * k)).join()})`;
  if (tones.size > 400) tones.clear(); tones.set(key, v); return v;
}
/* דמות מצוירת בצבעי הקבוצה, עם אור משמאל. y=0 הוא כפות הרגליים. mv מגיע מהאנימציה ומזיז רגליים וידיים.
   רק הראש מגיע מהתמונה, והוא לא משתנה. הגוף נשאר ציור אחיד לכולם */
function drawFigure(c, g, m, team, color, r) {
  const mv = m.mv; let dx = 0, dy = 0, s = 0, amp = 0;
  if (mv) { const a = g.at(m.x, m.y), b = g.at(m.x + mv.dx, m.y + mv.dy), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; dx = (b[0] - a[0]) / l; dy = (b[1] - a[1]) / l; amp = mv.amp; s = Math.sin(mv.d * 1.9) * amp; }
  const img = photoOf(m), pic = img && headOf(img), side = mv ? Math.abs(dx) * amp : 0, dir = dx < 0 ? -1 : 1, skin = pic?.skin || "#D9A882", dark = "#1B2320", edge = "rgba(5,24,16,.5)", solo = m.gk || m.bib, second = team.second || "#FFFFFF", trim = solo ? tone(color, -.3) : second, shorts = solo ? dark : team.kit === "plain" || !team.kit ? second : color, lean = dir * side * .2, still = 1 - Math.min(1, amp), id = String(m.pid || m.number || ""), way = [...id].reduce((n, q) => n * 31 + q.charCodeAt(0) | 0, 7) >>> 0, rest = way % 3, lead = way & 4 ? 1 : -1;
  c.save(); c.scale(r, r); c.lineCap = c.lineJoin = "round";
  /* איבר שמתעבה ומצטמצם: נקודות [x, y, חצי רוחב]. קודם קו מתאר דק, אחר כך צל, ומעליו הצד המואר */
  const shape = (pts, off, k) => { c.beginPath(); const L_ = [], R_ = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, w = p[2] * k; L_.push([p[0] + nx * w + off, p[1] + ny * w]); R_.unshift([p[0] - nx * w + off, p[1] - ny * w]); });
    for (const S of [L_, R_]) S.forEach((p, i) => { if (!i) return c.lineTo(...p); i < S.length - 1 ? c.quadraticCurveTo(...p, (p[0] + S[i + 1][0]) / 2, (p[1] + S[i + 1][1]) / 2) : c.lineTo(...p); }); c.closePath(); };
  const limb = (pts, col) => {
    const [x0, y0, w0] = pts[0], [x1, y1, w1] = pts.at(-1), l = Math.hypot(x1 - x0, y1 - y0) || 1, w = Math.max(...pts.map(p => p[2])); let nx = -(y1 - y0) / l, ny = (x1 - x0) / l; if (nx > 0 || !nx && ny > 0) { nx = -nx; ny = -ny; }
    const f = c.createLinearGradient(x0 + nx * w, y0 + ny * w, x0 - nx * w, y0 - ny * w); f.addColorStop(0, tone(col, -.1)); f.addColorStop(.3, tone(col, .13)); f.addColorStop(.58, col); f.addColorStop(1, tone(col, -.36));
    shape(pts, 0, 1); c.lineWidth = .05; c.strokeStyle = edge; c.stroke(); c.fillStyle = f; c.beginPath(); c.arc(x0, y0, w0, 0, 7); c.moveTo(x1 + w1, y1); c.arc(x1, y1, w1, 0, 7); c.fill(); shape(pts, 0, 1); c.fill();
  };
  /* מפרקים. בריצה לצד הזוויות פתוחות, ובריצה אל הצופה הרגל רק מתרוממת */
  const turn = (p, a, l) => [p[0] + Math.sin(a) * l * dir, p[1] + Math.cos(a) * l];
  const legOf = v => { const z = s * v, hip = [.19 * v * (1 - side * .55) + lean * .1, -1.42], out_ = v * still * (v === lead ? .075 : .01), lift = (1 - side) * Math.max(0, z) * .42, t = z * .72 * side, k = turn(hip, t, .68 - lift * .5), knee = [k[0] + v * .03 * (1 - side) + out_ * .7, k[1] - (v === lead ? .015 : 0) * still], f = turn(knee, t - side * (z < 0 ? .25 - z * 1.05 : .12 * amp), .66 - lift * .55); return { v, hip, knee, foot: [f[0] + v * .03 * (1 - side) + out_, f[1]] }; };
  const legs = [legOf(dir > 0 ? -1 : 1), legOf(dir > 0 ? 1 : -1)], low = -.08 - Math.max(...legs.map(l => l.foot[1]));
  c.translate(0, low);
  const leg = ({ v, hip, knee, foot }) => {
    const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], out = dir * side, px = out * .2 + v * .05 * (1 - side), fl = side * Math.max(0, -s * v) * .9;
    /* נעל: גוף, סוליה בהירה */
    c.save(); c.translate(...foot); c.rotate(dir * fl * .8); c.beginPath(); c.moveTo(-.095 - Math.max(0, -px) * 1.1, .085); c.quadraticCurveTo(-.12 - Math.max(0, -px) * 1.1, -.03, -.08, -.1); c.lineTo(.08, -.1); c.quadraticCurveTo(.12 + Math.max(0, px) * 1.1, -.03, .095 + Math.max(0, px) * 1.1, .085); c.closePath(); c.lineWidth = .06; c.strokeStyle = edge; c.stroke(); c.fillStyle = dark; c.fill(); c.lineWidth = .035; c.strokeStyle = "#E9EFEC"; c.beginPath(); c.moveTo(-.08 - Math.max(0, -px), .09); c.lineTo(.08 + Math.max(0, px), .09); c.stroke(); c.restore();
    limb([[...hip, .2], [...mid(hip, knee, .55), .165], [...knee, .108]], skin);
    c.fillStyle = tone(skin, -.3); c.globalAlpha = .35; c.beginPath(); c.ellipse(knee[0] + .02, knee[1] + .01, .07, .035, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    limb([[...mid(knee, foot, .1), .122], [...mid(knee, foot, .36), .134], [...mid(knee, foot, .97), .07]], color);
    const a = mid(knee, foot, .1), b = mid(knee, foot, .2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * .12, ny = (b[0] - a[0]) / l * .12; c.lineWidth = .06; c.lineCap = "butt"; c.strokeStyle = trim; c.beginPath(); c.moveTo(b[0] - nx, b[1] - ny); c.lineTo(b[0] + nx, b[1] + ny); c.stroke(); c.lineCap = "round";
  };
  const arm = v => {
    const z = -s * v, sh = [.43 * v * (1 - side * .45) + lean, -2.63], a = z * .85 * side, e = turn(sh, a, .5), el = [e[0] + v * .15 * (1 - side), e[1]], h = turn(el, a + side * (.95 + z * .35) + 0, .46 - (1 - side) * Math.abs(s) * .16), hand = [h[0] - v * (.03 + .1 * Math.abs(s)) * (1 - side), h[1] - (1 - side) * Math.max(0, z) * .24], half = [sh[0] + (el[0] - sh[0]) * .78, sh[1] + (el[1] - sh[1]) * .78];
    if (still > 0) { /* ידיים בעמידה: לצד הגוף, מאחורי הגב, או שוער מוכן */
      const q = still, to = m.gk ? [[v * .66, -2.26], [v * .5, -1.9]] : rest === 2 ? [[v * .63, -2.2], [v * .3, -1.86]] : [[v * (v === lead ? .62 : .58), -2.16], [v * (v === lead ? .55 : .57), -1.74]];
      el[0] += (to[0][0] - el[0]) * q; el[1] += (to[0][1] - el[1]) * q; hand[0] += (to[1][0] - hand[0]) * q; hand[1] += (to[1][1] - hand[1]) * q; half[0] = sh[0] + (el[0] - sh[0]) * .78; half[1] = sh[1] + (el[1] - sh[1]) * .78; }
    if (m.gk) { limb([[...sh, .15], [...el, .115], [...hand, .085]], color); c.beginPath(); c.ellipse(hand[0], hand[1] + .06, .115, .14, 0, 0, 7); c.lineWidth = .06; c.strokeStyle = edge; c.stroke(); c.fillStyle = "#F3F6F4"; c.fill(); return; }
    limb([[...sh, .11], [...el, .085], [el[0] + (hand[0] - el[0]) * .35, el[1] + (hand[1] - el[1]) * .35, .088], [...hand, .052]], skin); const ha = Math.atan2(hand[1] - el[1], hand[0] - el[0]) - Math.PI / 2; c.save(); c.translate(...hand); c.rotate(ha); c.fillStyle = tone(skin, -.04); c.beginPath(); c.ellipse(-v * .045, .055, .026, .06, v * .35, 0, 7); c.fill(); c.beginPath(); c.roundRect(-.058, -.03, .116, .175, [.03, .03, .055, .055]); c.fill(); c.lineWidth = .014; c.strokeStyle = tone(skin, -.3); c.beginPath(); c.moveTo(-.018, .08); c.lineTo(-.016, .135); c.moveTo(.018, .08); c.lineTo(.018, .135); c.stroke(); c.restore();
    limb([[...sh, .155], [...half, .15]], color); const l = Math.hypot(half[0] - sh[0], half[1] - sh[1]) || 1, nx = -(half[1] - sh[1]) / l * .15, ny = (half[0] - sh[0]) / l * .15; c.lineCap = "butt"; c.lineWidth = .045; c.strokeStyle = trim; c.beginPath(); c.moveTo(half[0] - nx, half[1] - ny); c.lineTo(half[0] + nx, half[1] + ny); c.stroke(); c.lineCap = "round";
  };
  const back = -dir, over = amp > .25; arm(back); if (!over) arm(-back); leg(legs[0]); leg(legs[1]);
  /* מכנסיים: כל מכנס הולך עם הירך שלו */
  const w = .4 * (1 - side * .22), hem = l => { const k = .58; return [l.hip[0] + (l.knee[0] - l.hip[0]) * k, l.hip[1] + (l.knee[1] - l.hip[1]) * k]; };
  for (const l of legs) { const q = hem(l), inn = -l.v * .2, o = l.v * .24; c.beginPath(); c.moveTo(lean * .3 - l.v * .03, -1.72); c.lineTo(lean * .3 + l.v * w, -1.72); c.lineTo(q[0] + o, q[1] - .02); c.lineTo(q[0] + inn, q[1] + .03); c.closePath(); c.lineWidth = .07; c.strokeStyle = edge; c.stroke(); const f = c.createLinearGradient(-.42, 0, .42, 0); f.addColorStop(0, tone(shorts, .08)); f.addColorStop(.5, shorts); f.addColorStop(1, tone(shorts, -.24)); c.fillStyle = f; c.fill(); }
  c.lineWidth = .03; c.strokeStyle = "rgba(5,24,16,.28)"; c.beginPath(); c.moveTo(lean * .3, -1.5); c.lineTo(lean * .2, -1.3); c.stroke();
  /* צוואר וראש, ומעליהם החולצה */
  const nod = -3.0 - Math.abs(s) * .03, hx = lean * 1.3, neck = (w0, w1, col, chin) => { /* צוואר שמתרחב אל הכתפיים, מואר משמאל */
    const f = c.createLinearGradient(hx - w0, 0, hx + w0, 0); f.addColorStop(0, tone(col, -.04)); f.addColorStop(.35, tone(col, .06)); f.addColorStop(1, tone(col, -.26)); c.beginPath(); c.moveTo(hx - w0, nod - (chin ? .02 : .1)); c.bezierCurveTo(hx - w0, nod + .12, lean - w1 * .8, -2.84, lean - w1 * 1.3, -2.76); c.lineTo(lean, -2.5); c.lineTo(lean + w1 * 1.3, -2.76); c.bezierCurveTo(lean + w1 * .8, -2.84, hx + w0, nod + .12, hx + w0, nod - (chin ? .02 : .1)); if (chin) c.quadraticCurveTo(hx, nod - .22, hx - w0, nod - .02); c.closePath(); c.lineWidth = .04; c.strokeStyle = edge; c.stroke(); c.fillStyle = f; c.fill();
    if (chin) { const g = c.createLinearGradient(0, nod - .05, 0, nod + .2); g.addColorStop(0, "rgba(40,14,4,.4)"); g.addColorStop(1, "rgba(40,14,4,0)"); c.fillStyle = g; c.fill(); } };
  if (pic?.cut) { const u = .715 / 110; neck(pic.short ? .195 : .212, .235, pic.neck, pic.short);
    c.save(); c.translate(hx, nod + (pic.short ? .075 : 0)); c.rotate(lean * .3); c.imageSmoothingQuality = "high"; c.drawImage(pic.c, -HW / 2 * u, -199 * u, HW * u, HH * u); c.restore(); }
  else if (!pic) { neck(.17, .22, tone(skin, -.08)); c.fillStyle = "rgba(40,14,4,.22)"; c.beginPath(); c.ellipse(hx, nod + .02, .17, .07, 0, 0, 7); c.fill(); }
  const b0 = .53 * (1 - side * .18), b1 = .4 * (1 - side * .14), body = () => { c.beginPath(); c.moveTo(-.21 + lean, -2.83); c.bezierCurveTo(-.34 + lean, -2.79, -b0 + .02 + lean, -2.79, -b0 + lean, -2.58); c.quadraticCurveTo(-.45 + lean, -2.3, -b1 - .01 + lean * .6, -2.05); c.lineTo(-b1 - .025 + lean * .3, -1.56); c.quadraticCurveTo(lean * .3, -1.5, b1 + .025 + lean * .3, -1.56); c.lineTo(b1 + .01 + lean * .6, -2.05); c.quadraticCurveTo(.45 + lean, -2.3, b0 + lean, -2.58); c.bezierCurveTo(b0 - .02 + lean, -2.79, .34 + lean, -2.79, .21 + lean, -2.83); c.bezierCurveTo(.15 + lean, -2.63, -.15 + lean, -2.63, -.21 + lean, -2.83); c.closePath(); };
  body(); c.lineWidth = .07; c.strokeStyle = edge; c.stroke(); c.save(); body(); c.clip(); c.save(); c.translate(lean * .8, -2.2); kitFill(c, .56, solo ? {} : team, color); c.restore();
  const f = c.createLinearGradient(-.5 + lean, 0, .5 + lean, 0); f.addColorStop(0, "rgba(255,255,255,.05)"); f.addColorStop(.28, "rgba(255,255,255,.2)"); f.addColorStop(.6, "rgba(0,16,10,.02)"); f.addColorStop(1, "rgba(0,16,10,.38)"); c.fillStyle = f; c.fillRect(-.9, -3, 1.8, 1.6);
  const d = c.createLinearGradient(0, -2.05, 0, -1.5); d.addColorStop(0, "rgba(0,16,10,0)"); d.addColorStop(1, "rgba(0,16,10,.2)"); c.fillStyle = d; c.fillRect(-.9, -2.05, 1.8, .6);
  const sh_ = c.createRadialGradient(lean + .05, -2.74, .05, lean + .05, -2.74, .42); sh_.addColorStop(0, "rgba(0,16,10,.42)"); sh_.addColorStop(1, "rgba(0,16,10,0)"); c.fillStyle = sh_; c.fillRect(-.9, -3, 1.8, .9);
  /* תפר השרוול */ c.lineWidth = .025; c.strokeStyle = "rgba(0,16,10,.2)"; for (const v of [-1, 1]) { c.beginPath(); c.moveTo(lean + v * .36, -2.8); c.quadraticCurveTo(lean + v * .37, -2.58, lean + v * .44, -2.36); c.stroke(); }
  /* קפלים בבד, רק כשהדמות גדולה מספיק כדי לראות אותם */
  c.lineWidth = .045; c.strokeStyle = "rgba(0,16,10,.16)"; if (r > 13) for (const [x0, y0, x1, y1, x2, y2] of [[-.44, -2.5, -.3, -2.36, -.26, -2.12], [.44, -2.5, .32, -2.34, .27, -2.1], [-.36, -1.98, -.2, -1.82, -.02, -1.76], [.38, -1.9, .24, -1.74, .08, -1.68]]) { c.beginPath(); c.moveTo(x0 + lean * .7, y0); c.quadraticCurveTo(x1 + lean * .6, y1, x2 + lean * .5, y2); c.stroke(); } c.restore();
  c.beginPath(); c.moveTo(lean - .21, -2.83); c.bezierCurveTo(lean - .15, -2.63, lean + .15, -2.63, lean + .21, -2.83); c.lineWidth = .058; c.strokeStyle = trim; c.stroke();
  if (pic && !pic.cut) { const q = .5, hy = -3.5; c.fillStyle = "#fff"; c.beginPath(); c.arc(hx, hy, q + .06, 0, 7); c.lineWidth = .06; c.strokeStyle = edge; c.stroke(); c.fill(); c.save(); c.beginPath(); c.arc(hx, hy, q, 0, 7); c.clip(); c.imageSmoothingQuality = "high"; c.drawImage(pic.c, hx - q, hy - q, q * 2, q * 2); c.restore(); }
  else if (!pic) { /* ראש מצויר, באותו גודל בערך כמו ראש מתמונה */
    const hy = -3.4, R = .33; c.lineWidth = .07; c.strokeStyle = edge; c.fillStyle = tone(skin, -.1);
    for (const v of [-1, 1]) { c.beginPath(); c.ellipse(hx + v * R * .98, hy + .05, .06, .1, 0, 0, 7); c.stroke(); c.fill(); }
    const f = c.createLinearGradient(hx - R, 0, hx + R, 0); f.addColorStop(0, tone(skin, .12)); f.addColorStop(.5, skin); f.addColorStop(1, tone(skin, -.24)); c.beginPath(); c.moveTo(hx - R, hy - .08); c.bezierCurveTo(hx - R * 1.02, hy + .24, hx - R * .5, hy + .45, hx, hy + .45); c.bezierCurveTo(hx + R * .5, hy + .45, hx + R * 1.02, hy + .24, hx + R, hy - .08); c.bezierCurveTo(hx + R, hy - .52, hx - R, hy - .52, hx - R, hy - .08); c.stroke(); c.fillStyle = f; c.fill();
    c.fillStyle = "#2A221D"; c.beginPath(); c.moveTo(hx - R * 1.03, hy + .02); c.bezierCurveTo(hx - R * 1.2, hy - .56, hx + R * 1.2, hy - .56, hx + R * 1.03, hy + .02); c.quadraticCurveTo(hx + R * .9, hy - .16, hx + R * .6, hy - .2); c.quadraticCurveTo(hx, hy - .13, hx - R * .6, hy - .2); c.quadraticCurveTo(hx - R * .9, hy - .16, hx - R * 1.03, hy + .02); c.fill(); }
  if (over) arm(-back);
  if (m.number) { c.textAlign = "center"; c.textBaseline = "alphabetic"; c.direction = "ltr"; c.font = `700 ${m.number.length > 1 ? .58 : .68}px "Plex Hebrew", sans-serif`; if (over || team.kit && team.kit !== "plain" && !solo) { c.lineWidth = .17; c.strokeStyle = color; c.strokeText(m.number, lean * .7, -1.92); } c.fillStyle = inkOn(color); c.fillText(m.number, lean * .7, -1.92); }
  c.restore();
}
