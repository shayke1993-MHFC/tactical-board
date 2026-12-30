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
  let neck = 0, thin = 1e9; for (let y = Math.round(b.top + b.head * 1.05); y < Math.min(b.end - 2, b.top + b.head * 2); y += 2) { const w = wide(y); if (w > 0 && w < thin) { thin = w; neck = y; } if (thin < b.head * .9 && w > thin * 1.3) break; }
  const tall = neck && thin < b.head * .92 ? clamp(neck - b.head * .06 - b.top, b.head * 1.15, b.head * 1.75) : b.head * 1.36; k = Math.min(k, 176 / tall); const lift = 192 - tall * k;
  if (whole) {
    x.drawImage(whole, HW / 2 - b.cx * k, lift - b.top * k, 276 * k, 276 * k);
    const m = cv(), y = m[1]; y.beginPath(); y.moveTo(18, 0); y.lineTo(182, 0); y.lineTo(178, 124); y.bezierCurveTo(172, 168, 150, 190, 128, 197); y.lineTo(128, HH); y.lineTo(72, HH); y.lineTo(72, 197); y.bezierCurveTo(50, 190, 28, 168, 22, 124); y.closePath(); y.fill();
    x.globalCompositeOperation = "destination-in"; x.drawImage(m[0], 0, 0, HW, HH);
    const t = cv(), z = t[1]; z.drawImage(a, 0, 0, HW, HH); z.globalCompositeOperation = "source-in"; z.fillStyle = "#0A2419"; z.fillRect(0, 0, HW, HH);
    const o = cv(), q = o[1]; for (let i = 0; i < 20; i++) q.drawImage(t[0], Math.cos(i * Math.PI / 10) * 4.5, Math.sin(i * Math.PI / 10) * 4.5, HW, HH); q.drawImage(a, 0, 0, HW, HH);
    /* גוון העור מהלחיים, כדי שהידיים והרגליים יתאימו לפנים */
    const px = [[74, 138], [126, 138], [82, 128], [118, 128], [100, 132]].flatMap(([u, v]) => { const d = x.getImageData(u * 2 - 8, v * 2 - 8, 16, 16).data, l = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 240 && d[i] > d[i + 1] && d[i + 1] > d[i + 2] * .9) l.push([d[i], d[i + 1], d[i + 2]]); return l; }).sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]), mid = px[Math.floor(px.length * .86)];
    out = { c: o[0], cut: true, skin: px.length > 200 ? `rgb(${mid.join()})` : "" };
  } else {
    const N = 160, c = document.createElement("canvas"), y = c.getContext("2d"), f = N / (b.head * 1.5); c.width = c.height = N; y.fillStyle = "#DCE8E1"; y.fillRect(0, 0, N, N); y.imageSmoothingQuality = "high"; y.drawImage(b.c, N / 2 - b.cx * f, N * .05 - b.top * f, 276 * f, 276 * f); out = { c, cut: false, skin: "" };
  }
  heads.set(img, out); return out;
}
/* דמות מצוירת בצבעי הקבוצה, אחידה לכולם. y=0 הוא כפות הרגליים. mv מגיע מהאנימציה ומזיז רגליים וידיים */
function drawFigure(c, g, m, team, color, r) {
  const mv = m.mv; let dx = 0, dy = 0, s = 0;
  if (mv) { const a = g.at(m.x, m.y), b = g.at(m.x + mv.dx, m.y + mv.dy), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; dx = (b[0] - a[0]) / l; dy = (b[1] - a[1]) / l; s = Math.sin(mv.d * 1.9) * mv.amp; }
  const img = photoOf(m), pic = img && headOf(img), side = Math.abs(dx), skin = pic?.skin || "#D9A882", dark = "#1D2A24", edge = "rgba(6,26,17,.62)", second = team.second || "#FFFFFF", shorts = m.gk || m.bib ? dark : team.kit === "plain" || !team.kit ? second : color, sock = color, lean = dx * (mv ? .16 * mv.amp : 0);
  const limb = (pts, w, col) => { for (const [q, k] of [[w + .1, edge], [w, col]]) { c.lineWidth = q; c.strokeStyle = k; c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.stroke(); } };
  c.save(); c.scale(r, r); c.lineCap = c.lineJoin = "round";
  const leg = v => { const z = s * v, hx = .17 * v * (1 - side * .5), fx = hx + (mv ? dx * z * .62 : v * .06), up = Math.max(0, -z) * .3 * (mv ? 1 : 0) + (1 - side) * Math.max(0, z) * .3, knee = [(hx + fx) / 2 + dx * .16 * Math.abs(z), -.68 - up * .5], foot = [fx, -.1 - up]; limb([[hx, -1.25], knee], .27, skin); limb([[knee[0], knee[1] + .06], foot], .23, sock); limb([foot, [foot[0] + (dx ? Math.sign(dx) * .16 : v * .08), foot[1] + .03]], .19, dark); };
  const arm = v => { const z = -s * v, sx = .5 * v * (1 - side * .3) + lean, hand = [sx + v * .2 * (1 - side) + dx * z * .55, -1.42 - Math.abs(z) * .22], el = [sx + v * .17, -1.82]; limb([[sx * .92, -2.18], el, hand], .17, skin); limb([[sx * .9, -2.2], el], .25, color); if (m.gk) { c.fillStyle = "#fff"; c.beginPath(); c.arc(...hand, .15, 0, 7); c.fill(); } };
  const back = dx >= 0 ? -1 : 1; arm(back); leg(back); leg(-back);
  /* מכנסיים, חולצה, צוואר וראש */
  c.beginPath(); c.moveTo(-.4 + lean * .4, -1.55); c.lineTo(.4 + lean * .4, -1.55); c.lineTo(.43, -1.0); c.lineTo(.06, -1.02); c.lineTo(0, -1.2); c.lineTo(-.06, -1.02); c.lineTo(-.43, -1.0); c.closePath(); c.lineWidth = .1; c.strokeStyle = edge; c.stroke(); c.fillStyle = shorts; c.fill();
  const body = () => { c.beginPath(); c.moveTo(-.2 + lean, -2.42); c.quadraticCurveTo(-.52 + lean, -2.38, -.56 + lean, -2.1); c.lineTo(-.42 + lean * .4, -1.42); c.lineTo(.42 + lean * .4, -1.42); c.lineTo(.56 + lean, -2.1); c.quadraticCurveTo(.52 + lean, -2.38, .2 + lean, -2.42); c.closePath(); };
  if (pic?.cut) { const u = .94 / 110; limb([[lean, -2.38], [lean * 1.05, -2.6]], .34, skin); c.lineWidth = .1; c.strokeStyle = edge; c.save(); c.translate(lean * 1.1, -2.44 - Math.abs(s) * .05); c.rotate(lean * .35); c.imageSmoothingQuality = "high"; c.drawImage(pic.c, -HW / 2 * u, -204 * u, HW * u, HH * u); c.restore(); }
  body(); c.stroke(); c.save(); body(); c.clip(); c.translate(lean, -1.9); kitFill(c, .56, m.gk || m.bib ? {} : team, color); const g_ = c.createLinearGradient(-.56, 0, .56, 0); g_.addColorStop(0, "rgba(255,255,255,.16)"); g_.addColorStop(.45, "rgba(255,255,255,0)"); g_.addColorStop(1, "rgba(0,20,12,.24)"); c.fillStyle = g_; c.fillRect(-.7, -.7, 1.4, 1.5); c.restore();
  if (!pic?.cut) limb([[lean, -2.42], [lean, -2.55]], .2, skin);
  if (pic?.cut) { /* צווארון */ c.beginPath(); c.moveTo(lean - .2, -2.42); c.quadraticCurveTo(lean, -2.26, lean + .2, -2.42); c.lineWidth = .08; c.strokeStyle = m.gk || m.bib ? edge : second; c.stroke(); }
  else if (pic) { const q = .6, hx = lean * 1.25, hy = -2.98; c.fillStyle = "#fff"; c.beginPath(); c.arc(hx, hy, q + .08, 0, 7); c.lineWidth = .07; c.strokeStyle = edge; c.stroke(); c.fill(); c.save(); c.beginPath(); c.arc(hx, hy, q, 0, 7); c.clip(); c.imageSmoothingQuality = "high"; c.drawImage(pic.c, hx - q, hy - q, q * 2, q * 2); c.restore(); }
  else { /* ראש מצויר, באותו גודל בערך כמו ראש מתמונה */
    const hx = lean * 1.25, hy = -2.92, R = .41; c.lineWidth = .1; c.strokeStyle = edge; c.fillStyle = skin;
    for (const v of [-1, 1]) { c.beginPath(); c.arc(hx + v * R * .98, hy + .06, .1, 0, 7); c.stroke(); c.fill(); }
    c.beginPath(); c.ellipse(hx, hy, R, R * 1.1, 0, 0, 7); c.stroke(); c.fill();
    c.fillStyle = dark; c.beginPath(); c.moveTo(hx - R * 1.02, hy + .02); c.bezierCurveTo(hx - R * 1.15, hy - R * 1.45, hx + R * 1.15, hy - R * 1.45, hx + R * 1.02, hy + .02); c.quadraticCurveTo(hx + R * .86, hy - .2, hx + R * .55, hy - .21); c.quadraticCurveTo(hx + dx * .1, hy - .13, hx - R * .55, hy - .21); c.quadraticCurveTo(hx - R * .86, hy - .2, hx - R * 1.02, hy + .02); c.fill(); }
  arm(-back);
  if (m.number) { c.textAlign = "center"; c.textBaseline = "alphabetic"; c.direction = "ltr"; c.font = `700 ${m.number.length > 1 ? .66 : .78}px "Plex Hebrew", sans-serif`; c.lineWidth = .2; c.strokeStyle = color; c.strokeText(m.number, lean * .8, -1.64); c.fillStyle = inkOn(color); c.fillText(m.number, lean * .8, -1.64); }
  c.restore();
}
