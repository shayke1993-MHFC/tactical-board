"use strict";
/* ---------- בחירה של כמה שחקנים ---------- */
let group = [], groupAt = "", pickMore = false;
const here = () => board.id + ":" + step;
const setGroup = ids => { group = [...new Set(ids)]; groupAt = here(); };
const picking = () => pickMore && groupAt === here() && tool === "move" && !selected && !playing;
const picked = () => playing || selected || tool !== "move" || groupAt !== here() ? [] : cur().markers.filter(m => group.includes(m.id));
const dropGroup = () => { group = []; pickMore = false; };
/* בלוח רגיל הדגשה וקו ממשיכים לשלבים הבאים. באימון הם שייכים רק לתרגיל הפתוח */
const forth = f => isTrain(board) ? f(cur()) : onward(f);
function moveTo(m, x, y) { m.x = x; m.y = y; for (const k of cur().marks) if (k.who === m.id) { k.x1 = x; k.y1 = y; } }
/* מחזיר true כשהנגיעה שייכת לבחירה מרובה */
function groupDown(e, m, q, x, y) {
  if (selected && e.shiftKey && m && m.id !== selected && marker(selected)) { setGroup([selected]); selected = null; }
  const all = picked(), more = picking() || e.shiftKey, hold = () => all.map(m => ({ m, x: m.x, y: m.y }));
  if (m && more) { selected = null; drag.tap = m.id; drag.add = true; if (all.includes(m)) drag.many = hold(); return true; }
  if (m && all.length > 1 && all.includes(m)) { drag.tap = m.id; drag.many = hold(); return true; }
  if (!m && (more || !q && !board.cam)) { if (!more) { selected = null; dropGroup(); renderCtx(); renderSide(); } drag.box = [x, y]; return true; }
  dropGroup(); return false;
}
function groupMove(x, y, p) {
  if (drag.box) { drag.to = [x, y]; paint(); return true; }
  if (!drag.many) return !!drag.tap;
  const lo = rim(-9, -9), hi = rim(9, 9), fit = (d, k) => clamp(d, Math.min(0, Math.max(...drag.many.map(q => lo[k] - q[k]))), Math.max(0, Math.min(...drag.many.map(q => hi[k] - q[k])))), dx = fit(p.x - drag.p.x, "x"), dy = fit(p.y - drag.p.y, "y");
  for (const q of drag.many) moveTo(q.m, q.x + dx, q.y + dy); paint(); return true;
}
function groupUp(d) {
  if (!d.box && !d.tap) return false;
  if (d.box && d.to) {
    const [l, r] = [d.box[0], d.to[0]].sort((a, b) => a - b), [t, b] = [d.box[1], d.to[1]].sort((a, b) => a - b), inside = cur().markers.filter(m => { const s = geo.spot(m); return s.x > l && s.x < r && s.y > t && s.y < b; }).map(m => m.id);
    if (picking()) setGroup([...group, ...inside]); else if (inside.length === 1) selected = inside[0]; else setGroup(inside);
  } else if (d.tap && !d.moved) { if (d.add) setGroup(groupAt === here() && group.includes(d.tap) ? group.filter(i => i !== d.tap) : [...(groupAt === here() ? group : []), d.tap]); else { dropGroup(); selected = d.tap; } }
  commit(); return true;
}
/* הצמדה עדינה לשורה של שחקן אחר, עם קו עזר */
function snap(m, x, y) {
  drag.guide = []; if (!isPlayer(m)) return [x, y]; let dx = .45, dy = .45, X = x, Y = y;
  for (const q of cur().markers) if (q !== m && isPlayer(q)) { const a = Math.abs(q.x - x) * L, b = Math.abs(q.y - y) * W; if (a < dx && b < 45) { dx = a; X = q.x; drag.guide[0] = q; } if (b < dy && a < 45) { dy = b; Y = q.y; drag.guide[1] = q; } }
  return [X, Y];
}
function drawOver(c) {
  const line = (a, b) => { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); };
  c.save(); c.setLineDash([5, 5]); c.lineWidth = 1.5; c.strokeStyle = LOOKS[prefs.look].pick || "#FFE27A";
  if (drag?.item) for (const q of drag.guide || []) if (q) line(geo.at(q.x, q.y), geo.at(drag.item.x, drag.item.y));
  if (drag?.box && drag.to) { const [a, b] = drag.box, [p, q] = drag.to; c.setLineDash([]); c.fillStyle = "rgba(120,200,255,.18)"; c.strokeStyle = LOOKS[prefs.look].pick || "#fff"; c.fillRect(a, b, p - a, q - b); c.strokeRect(a, b, p - a, q - b); }
  c.restore();
}
const lined = () => picked().filter(m => m.kind !== "ball" && m.kind !== "text");
const span = (l, k, z) => (Math.max(...l.map(m => m[k])) - Math.min(...l.map(m => m[k]))) * z;
function groupBar(b) {
  const l = picked(), n = lined().length, p = l.filter(isPlayer).length;
  return `<button data-act="groupEnd" class="count" aria-label="סיום הבחירה">${icon("x")}${l.length ? l.length + " נבחרו" : "נוגעים בשחקנים"}</button>` + (!picking() ? b("more", "plus", "עוד") : "")
    + (n > 1 ? b("align", "straight", "יישור") : "") + (n > 2 ? b("space", "size", "רווח שווה") : "") + (p > 1 ? b("link", "line", "חיבור בקו") : "") + (p ? b("glow", "glow", "הדגשה") : "") + (l.length ? b("removeAll", "erase", "הסרה", "danger") : "");
}
const linkBar = (b, k) => (k.ids.length > 2 ? b("closeLink", "zone", k.closed ? "קו פתוח" : "סגירה לשטח") : "") + b("dim", "size", k.dim ? "בלי מרחקים" : "מרחקים");
const linkEach = (id, f) => forth(s => s.marks.filter(k => k.id === id).forEach(f));

/* ---------- הדגשה ושובל ---------- */
let glowIds = [];
const glowSheet = () => {
  const l = cur().markers.filter(m => glowIds.includes(m.id)), on = l[0]?.glow || "", moves = board.mode === "anim" || isTrain(board);
  return [l.length > 1 ? `הדגשה של ${l.length} שחקנים` : `הדגשה: ${l[0]?.nick || l[0]?.name || "שחקן " + l[0]?.number}`, `<h3>עיגול מסביב</h3><div class="inks wide">${Object.entries(INKS).filter(([c]) => c).map(([c, t]) => `<button data-act="glowSet" data-k="${c}" class="${c === on ? "on" : ""}" style="--c:${c}" aria-label="${t}" title="${t}"></button>`).join("")}</div>
    <div class="seg"><button data-act="glowSet" data-k="" class="${on ? "" : "on"}">בלי עיגול</button></div>
    ${moves ? `<h3>שובל בתנועה</h3><div class="seg"><button data-act="trailSet" data-k="" class="${l[0]?.trail ? "" : "on"}">בלי</button><button data-act="trailSet" data-k="1" class="${l[0]?.trail ? "on" : ""}">עם שובל</button></div><p>השובל מראה מאיפה השחקן הגיע, בזמן שהמהלך מתנגן ובסרטון.</p>` : ""}
    <p>${isTrain(board) ? "חל על התרגיל הזה." : board.mode === "anim" ? "חל מהשלב הזה והלאה. כדי להפסיק, עוברים לשלב שבו זה נגמר ובוחרים \"בלי\"." : ""}</p><button class="go" data-act="close">סיום</button>`];
};
const glowEach = f => forth(s => s.markers.filter(m => glowIds.includes(m.id)).forEach(f));
const focusActs = {
  groupEnd() { dropGroup(); render(); },
  more() { setGroup(selected ? [selected] : group); selected = null; pickMore = true; render(); },
  align() { const l = lined(), k = span(l, "x", L) <= span(l, "y", W) ? "x" : "y", v = l.reduce((n, m) => n + m[k], 0) / l.length; for (const m of l) moveTo(m, k === "x" ? v : m.x, k === "y" ? v : m.y); commit(); },
  space() { const l = lined(), k = span(l, "x", L) > span(l, "y", W) ? "x" : "y"; l.sort((a, b) => a[k] - b[k]); const a = l[0][k], d = (l.at(-1)[k] - a) / (l.length - 1); l.forEach((m, i) => moveTo(m, k === "x" ? a + d * i : m.x, k === "y" ? a + d * i : m.y)); commit(); },
  link() { const l = picked().filter(isPlayer), k = span(l, "x", L) > span(l, "y", W) ? "x" : "y", id = uid(), ids = l.sort((a, b) => a[k] - b[k]).map(m => m.id); forth(s => s.marks.push({ id, kind: "LINK", ids: [...ids], ...(ink ? { color: ink } : {}) })); dropGroup(); selected = id; commit(); },
  closeLink() {
    const k = mark(selected), l = k.ids.map(marker).filter(Boolean), open = k.closed, X = l.reduce((n, m) => n + m.x * L, 0) / l.length, Y = l.reduce((n, m) => n + m.y * W, 0) / l.length, a = span(l, "x", L) > span(l, "y", W) ? "x" : "y";
    const ids = (open ? l.sort((p, q) => p[a] - q[a]) : l.sort((p, q) => Math.atan2(p.y * W - Y, p.x * L - X) - Math.atan2(q.y * W - Y, q.x * L - X))).map(m => m.id);
    linkEach(k.id, q => { q.ids = [...ids]; if (open) delete q.closed; else q.closed = true; }); commit();
  },
  glow() { glowIds = picked().length ? picked().filter(isPlayer).map(m => m.id) : [selected]; const l = cur().markers.filter(m => glowIds.includes(m.id)); if (!l.some(m => m.glow || m.trail)) { const c = ink || (LOOKS[prefs.look].grain ? "#FFE27A" : "#FF9F1C"); glowEach(m => m.glow = c); commit(); } sheet(glowSheet); },
  glowSet(k) { glowEach(m => { if (k) m.glow = k; else delete m.glow; }); commit(); refreshSheet(); },
  trailSet(k) { glowEach(m => { if (k) m.trail = true; else delete m.trail; }); commit(); refreshSheet(); },
  removeAll() { const ids = new Set(picked().map(m => m.id)); onward(s => { s.markers = s.markers.filter(m => !ids.has(m.id)); s.marks = s.marks.filter(k => !ids.has(k.who)); }); dropGroup(); commit(); toast(`${ids.size} הוסרו`, "undo"); }
};

/* ---------- ציור ---------- */
/* קו שמחובר לשחקנים וזז איתם. סגור הוא שטח */
const linkEnds = (k, markers) => k.ids.map(id => markers.find(m => m.id === id)).filter(Boolean);
function drawLink(c, g, m, k, selected, o, markers, tags) {
  const l = linkEnds(m, markers); if (l.length < 2) return;
  const r = g.r, P = l.map(q => g.at(q.x, q.y)), closed = m.closed && l.length > 2, color = m.color || k.pass, path = () => { c.beginPath(); P.forEach(p => c.lineTo(...p)); if (closed) c.closePath(); };
  c.save(); c.globalAlpha = m.alpha ?? 1; c.strokeStyle = c.fillStyle = color;
  if (!tags) {
  if (closed) { path(); c.save(); c.globalAlpha *= .22; c.fill(); c.restore(); }
  if (selected) { c.save(); c.globalAlpha = .4; c.strokeStyle = k.pick || "#fff"; c.lineWidth = r * .7; path(); c.stroke(); c.restore(); }
  c.lineWidth = Math.max(2, r * .24); path(); c.stroke();
  } else if (m.dim && !o.lite && !o.bare) for (let i = 0; i < l.length - (closed ? 0 : 1); i++) {
    const a = l[i], b = l[(i + 1) % l.length], p = P[i], q = P[(i + 1) % l.length], t = `${Math.round(metres(a, b))} מ׳`, z = Math.max(o.unit || 11, r * .7); c.font = `500 ${z}px "Plex Hebrew", sans-serif`; c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    const w = c.measureText(t).width + z, x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; c.fillStyle = "#fff"; c.beginPath(); c.roundRect(x - w / 2, y - z * .8, w, z * 1.6, z * .5); c.fill(); c.fillStyle = "#06281B"; c.fillText(t, x, y + z * .36);
  }
  c.restore();
}
function hitLink(x, y) {
  for (const k of cur().marks) if (k.kind === "LINK") {
    const P = linkEnds(k, cur().markers).map(m => geo.at(m.x, m.y));
    for (let i = 0; i < P.length - (k.closed ? 0 : 1); i++) { const [a, b] = P[i], [p, q] = P[(i + 1) % P.length], t = clamp(((x - a) * (p - a) + (y - b) * (q - b)) / ((p - a) ** 2 + (q - b) ** 2 || 1), 0, 1); if (Math.hypot(a + (p - a) * t - x, b + (q - b) * t - y) < 16) return k; }
  }
  return null;
}
function drawGlow(c, m, r, down, tilt) {
  const R = r * 1.62; c.save(); c.globalAlpha *= m.glowA ?? 1; c.translate(0, down); if (tilt) c.scale(1, .42);
  const f = c.createRadialGradient(0, 0, R * .5, 0, 0, R * 1.45); f.addColorStop(0, m.glow + "88"); f.addColorStop(.68, m.glow + "66"); f.addColorStop(1, m.glow + "00");
  c.fillStyle = f; c.beginPath(); c.arc(0, 0, R * 1.45, 0, 7); c.fill(); c.strokeStyle = m.glow; c.lineWidth = r * .2; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke(); c.restore();
}
function drawTrail(c, g, m, k) {
  const P = m.path.map(p => g.at(p[0], p[1])); c.save(); c.strokeStyle = m.glow || (k.grain ? "#FFFFFF" : k.run); c.lineCap = "round";
  for (let i = 1; i < P.length; i++) { const v = i / (P.length - 1); if (Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) < .3) continue; c.globalAlpha = (m.pathA ?? 1) * v * .6; c.lineWidth = g.r * (.25 + .75 * v); c.beginPath(); c.moveTo(...P[i - 1]); c.lineTo(...P[i]); c.stroke(); }
  c.restore();
}
