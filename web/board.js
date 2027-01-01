"use strict";
/* מודל הלוח, הציור והאנימציה. בלי תלות בממשק. קואורדינטות 0..1: x לאורך המגרש, y לרוחבו. מכבי תוקפת לכיוון x=1. */
const L = 105, W = 68;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clone = o => JSON.parse(JSON.stringify(o));
const metres = (a, b) => Math.hypot((a.x - b.x) * L, (a.y - b.y) * W);
const isPlayer = m => m.kind === "home" || m.kind === "away";

const FORMATIONS = {
  "4-3-3": [[3, 5, 4, 2], [8, 6, 10], [11, 9, 7]],
  "4-2-3-1": [[3, 5, 4, 2], [8, 6], [11, 10, 7], [9]],
  "4-4-2": [[3, 5, 4, 2], [11, 8, 6, 7], [10, 9]],
  "4-1-4-1": [[3, 5, 4, 2], [6], [11, 8, 10, 7], [9]],
  "3-5-2": [[5, 4, 2], [3, 8, 6, 10, 7], [11, 9]],
  "3-4-3": [[5, 4, 2], [3, 8, 6, 7], [11, 9, 10]],
  "5-3-2": [[3, 6, 5, 4, 2], [11, 8, 7], [10, 9]]
};
const SPREAD = { 1: [.5], 2: [.36, .64], 3: [.22, .5, .78], 4: [.13, .37, .63, .87], 5: [.09, .29, .5, .71, .91] };

function formationSpots(name, kind) {
  const lines = FORMATIONS[name], out = [{ n: 1, x: .05, y: .5, gk: true }];
  lines.forEach((nums, i) => nums.forEach((n, j) => {
    const y = SPREAD[nums.length][j];
    const x = .17 + i * .29 / (lines.length - 1) + (nums.length > 2 ? Math.abs(y - .5) * .07 : 0);
    out.push({ n, x, y, gk: false });
  }));
  return kind === "away" ? out.map(s => ({ ...s, x: 1 - s.x, y: 1 - s.y })) : out;
}
const formationMarkers = (name, kind) => formationSpots(name, kind)
  .map(s => ({ id: uid(), kind, x: s.x, y: s.y, number: String(s.n), name: "", gk: s.gk }));

const newBoard = (title, step) => ({
  v: 3, id: uid(), title, mode: "anim", view: "full", updated: Date.now(),
  home: { name: "מכבי", color: "#00633A", second: "#FFFFFF", kit: "plain" }, away: { name: "יריבה", color: "#D9382A", second: "#A3231A", kit: "stripes" },
  steps: [step || { markers: [], marks: [], note: "" }]
});

/* קורא גם לוחות מגרסה 2 */
/* תזמון: באיזה חלק מהמעבר לשלב הבא השחקן זז. מ־0 עד 1. בלי ערך, לאורך כל המעבר */
const goOf = (from, to) => { from = clamp(from || 0, 0, .85); to = clamp(to || 1, from + .15, 1); return from < .01 && to > .99 ? {} : { go: [+from.toFixed(3), +to.toFixed(3)] }; };
function readBoard(o) {
  const step = s => ({
    note: String(s.note || ""), ...(s.drill && typeof s.drill === "object" ? { drill: { ...s.drill } } : {}), ...(+s.pace ? { pace: clamp(+s.pace, .25, 4) } : {}),
    markers: (s.markers || []).map(m => ({
      id: String(m.id || uid()), kind: ["home", "away", "ball", "text", ...Object.keys(GEAR)].includes(m.kind) ? m.kind : "cone", rot: +m.rot || 0, ...(m.photo ? { photo: String(m.photo) } : {}), ...(m.pid ? { pid: String(m.pid) } : {}), ...(m.size ? { size: clamp(+m.size || 1, .3, 3) } : {}), ...(m.nick ? { nick: String(m.nick).slice(0, 14) } : {}), ...(/^#[0-9a-f]{6}$/i.test(m.bib || "") ? { bib: m.bib } : {}), ...(/^#[0-9a-f]{6}$/i.test(m.glow || "") ? { glow: m.glow } : {}), ...(m.trail ? { trail: true } : {}), ...(m.lent && m.bib ? { lent: true } : {}), ...(m.role ? { role: String(m.role).slice(0, 18) } : {}), ...(Array.isArray(m.go) ? { go: goOf(+m.go[0], +m.go[1]).go || [0, 1] } : {}),
      x: clamp(+m.x || 0, -.12, 1.12), y: clamp(+m.y || 0, -.2, 1.2),
      number: String(m.number ?? ""), name: String(m.name ?? ""), gk: "gk" in m ? !!m.gk : String(m.number) === "1"
    })),
    marks: (s.marks || []).map(k => ({ ...k, id: k.id || uid() }))
  });
  if (o.v === 3) { const { pace, ...rest } = o; return { ...newBoard(""), ...rest, ...(+pace ? { pace: clamp(+pace, .25, 3) } : {}), ...(o.hold !== undefined ? { hold: clamp(+o.hold || 0, 0, 1) } : {}), steps: o.steps.map(step) }; }
  const b = newBoard(o.title || "לוח טקטי"), sceneKey = s => JSON.stringify([s.markers, s.marks]);
  const frames = o.frames || [];
  b.id = o.id || b.id;
  b.steps = frames.map(step);
  if (o.scene && !frames.some(f => sceneKey(f) === sceneKey(o.scene))) b.steps.push(step(o.scene));
  if (!b.steps.length) b.steps = newBoard("").steps;
  return b;
}

/* השלב הבא: כל מי שיצא ממנו חץ כבר נמצא בקצה החץ */
function advance(s) {
  const next = clone(s), ball = s.markers.find(m => m.kind === "ball");
  next.note = ""; delete next.pace; for (const m of next.markers) delete m.go;
  next.marks = next.marks.filter(k => k.kind === "ZONE" || k.kind === "LINK").map(k => k.kind === "LINK" ? k : { ...k, id: uid() });
  for (const k of s.marks) {
    const from = { x: k.x1, y: k.y1 }, to = { x: k.x2, y: k.y2 };
    if (k.kind === "RUN" || k.kind === "DRIBBLE") {
      const who = s.markers.find(m => m.id === k.who && isPlayer(m));
      if (!who) continue;
      Object.assign(next.markers.find(m => m.id === who.id), to);
      if (k.kind === "DRIBBLE" && ball && metres(ball, who) < 5)
        Object.assign(next.markers.find(m => m.id === ball.id), beside(to));
    } else if (k.kind === "PASS" && ball && metres(ball, from) < 5)
      Object.assign(next.markers.find(m => m.id === ball.id), beside(to));
  }
  return next;
}
const beside = p => ({ x: clamp(p.x - 1.9 / L, .01, .99), y: clamp(p.y + 2.9 / W, .01, .99) });

/* ---------- אנימציה ---------- */
/* מהירות: לכל המהלך, ובנוסף לכל מעבר בין שני שלבים. 1 היא הרגילה. השמות הם מגרסאות קודמות */
const HOLD = 900, MOVE = 1700, SPEEDS = { slow: .65, normal: 1, fast: 1.7 };
const rateOf = s => SPEEDS[s] || +s || 1;
/* b.hold: כמה עוצרים בין השלבים. 1 עצירה רגילה, 0 תנועה רציפה. בתחילה ובסוף תמיד יש רגע לראות */
const holdMs = (b, i, s) => HOLD / Math.max(1, rateOf(s)) * (i === 0 ? Math.max(.6, b.hold ?? 1) : i >= b.steps.length - 1 ? 1 : b.hold ?? 1), moveMs = (b, i, s) => MOVE / rateOf(s) / (b.steps[i].pace || 1);
const stepStart = (b, i, s) => { let ms = 0; for (let k = 0; k < i; k++) ms += holdMs(b, k, s) + (k < b.steps.length - 1 ? moveMs(b, k, s) : 0); return ms; };
const duration = (b, s) => stepStart(b, b.steps.length, s);
function sceneAt(b, ms, s) {
  const last = b.steps.length - 1; let i = 0; while (i < last && ms >= stepStart(b, i + 1, s)) i++;
  const t = i === last ? 0 : clamp((ms - stepStart(b, i, s) - holdMs(b, i, s)) / moveMs(b, i, s), 0, 1);
  const flows = (b.hold ?? 1) < .2; /* בתנועה רציפה גם הרגע שבין השלבים מצויר כתנועה, אחרת השובל מהבהב */
  return !t && !(flows && i && i < last) ? { scene: b.steps[i], i, t: 0 } : { scene: between(b.steps[i], b.steps[i + 1], t, flows ? { prev: b.steps[i - 1], next: b.steps[i + 2] } : null), i, t };
}
const curve = (k, t) => {
  const c = control(k), u = 1 - t;
  return { x: u * u * k.x1 + 2 * u * t * c.x + t * t * k.x2, y: u * u * k.y1 + 2 * u * t * c.y + t * t * k.y2 };
};
const control = k => k.cx == null ? { x: (k.x1 + k.x2) / 2, y: (k.y1 + k.y2) / 2 } : { x: k.cx, y: k.cy };
/* כדור שמוביל אותו שחקן זז איתו, אלא אם קבעו לו זמן משלו */
const carrier = (a, m) => { if (m.kind !== "ball" || m.go) return null; const k = a.marks.find(k => k.kind === "DRIBBLE" && a.markers.some(p => p.id === k.who && metres(p, m) < 5)); return k ? a.markers.find(p => p.id === k.who) : null; };
const timeOf = (a, m) => m.go || carrier(a, m)?.go || [0, 1];
const movers = (a, b) => a.markers.filter(m => { const n = b?.markers.find(q => q.id === m.id); return n && metres(m, n) > .4; });
/* flow: בתנועה רציפה מי שממשיך לזוז גם בשלב הבא לא מאט באמצע, ומסירה עפה במהירות קבועה */
function posAt(a, m, n, e) {
  const k = a.marks.find(k => k.cx != null && ["RUN", "PASS", "DRIBBLE"].includes(k.kind) && metres(m, { x: k.x1, y: k.y1 }) < 5 && metres(n, { x: k.x2, y: k.y2 }) < 5);
  if (!k) return [m.x + (n.x - m.x) * e, m.y + (n.y - m.y) * e];
  const p = curve(k, e), u = 1 - e; return [p.x + (m.x - k.x1) * u + (n.x - k.x2) * e, p.y + (m.y - k.y1) * u + (n.y - k.y2) * e];
}
function between(a, b, t, flow) {
  const at = (m, v = t) => { const [s, f] = timeOf(a, m); return clamp((v - s) / (f - s), 0, 1); }, ease = u => u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2, markers = [], ball = a.markers.find(m => m.kind === "ball");
  const owner = k => k.kind === "PASS" ? (ball && metres(ball, { x: k.x1, y: k.y1 }) < 5 ? ball : null) : a.markers.find(m => m.id === k.who);
  const gait = (m, n) => {
    if (!flow) return ease;
    const lead = carrier(a, m); if (m.kind === "ball" && !lead) return u => u;
    const who = lead || m, to = b.markers.find(q => q.id === who.id) || n, here = metres(who, to), [s, f] = timeOf(a, who); if (here < .4) return ease;
    const side = (p, q, early) => { const x = p?.markers.find(k => k.id === who.id), y = q?.markers.find(k => k.id === who.id), d = x && y ? metres(x, y) : 0; if (d < .4) return 0; const [ps, pf] = timeOf(p, x); return (early ? pf > .98 && s < .02 : ps < .02 && f > .98) ? Math.min(1, d / here) : 0; };
    const v0 = side(flow.prev, a, true), v1 = side(b, flow.next, false); return v0 || v1 ? u => (v0 + v1 - 2) * u ** 3 + (3 - 2 * v0 - v1) * u ** 2 + v0 * u : ease;
  };
  for (const m of a.markers) {
    const n = b.markers.find(q => q.id === m.id);
    if (!n) { if (t < .5) markers.push({ ...m, alpha: 1 - 2 * t }); continue; }
    const go = gait(m, n), [x, y] = posAt(a, m, n, go(at(m))), out = { ...n, x, y };
    if (m.glow || n.glow) { out.glow = n.glow || m.glow; if (!m.glow || !n.glow) out.glowA = n.glow ? t : 1 - t; }
    /* כיוון ומרחק, כדי שדמות גוף מלא תרוץ */
    if (isPlayer(m) && metres(m, n) > .4) { const e = go(at(m)); if (e > 0 && e < 1) { const [px, py] = posAt(a, m, n, Math.min(1, e + .02)), still = (p, q) => { const u = p?.markers.find(k => k.id === m.id), w = q?.markers.find(k => k.id === m.id); return !u || !w || metres(u, w) < .4; }; out.mv = { dx: px - x || (n.x - m.x) * .02, dy: py - y || (n.y - m.y) * .02, d: metres(m, n) * e, amp: Math.min(1, (flow && !still(flow.prev, a) ? 1 : e * 9), (flow && !still(b, flow.next) ? 1 : (1 - e) * 9)) }; } }
    /* שובל: החלק האחרון של הדרך. בתנועה רציפה הוא ממשיך גם מהשלב הקודם */
    if (m.trail) { const pm = flow?.prev?.markers.find(q => q.id === m.id); out.path = []; for (let i = 0; i <= 18; i++) { const v = t - .6 * (1 - i / 18); if (v >= 0) out.path.push(posAt(a, m, n, go(at(m, v)))); else if (pm?.trail) out.path.push(posAt(flow.prev, pm, m, 1 + v)); } if (!flow || !flow.next) out.pathA = clamp((1 - t) * 5, 0, 1); }
    markers.push(out);
  }
  if (t >= .5) for (const n of b.markers) if (!a.markers.some(m => m.id === n.id)) markers.push({ ...n, alpha: 2 * t - 1 });
  return {
    note: t < .5 ? a.note : b.note, markers,
    marks: [...a.marks.filter(k => k.kind === "LINK").map(k => b.marks.some(q => q.id === k.id) ? k : { ...k, alpha: 1 - t }), ...b.marks.filter(k => k.kind === "LINK" && !a.marks.some(q => q.id === k.id)).map(k => ({ ...k, alpha: t })), ...a.marks.filter(k => k.kind !== "LINK").map(k => { const m = owner(k); return { ...k, alpha: clamp((1 - (m ? at(m) : t)) * 1.6, 0, 1) }; }),
      ...b.marks.filter(k => k.kind !== "LINK").map(k => ({ ...k, alpha: clamp(t * 4 - 3, 0, 1) }))].filter(k => k.alpha !== 0)
  };
}

/* ---------- ציור ---------- */
const LOOKS = {
  grass: { a: "#22593F", b: "#1F5239", line: "#F3F8F5", text: "#FFFFFF", run: "#FFFFFF", pass: "#FFE27A", halo: "rgba(5,30,20,.75)", grain: .16 },
  night: { a: "#114634", b: "#0F4030", line: "#CDEBDA", text: "#EFFFF6", run: "#FFFFFF", pass: "#FFE27A", halo: "rgba(2,22,15,.85)", grain: .35 },
  paper: { a: "#F3F3F1", b: "#EEEEEB", line: "#141A17", text: "#0A2A1F", run: "#141A17", pass: "#D9480F", halo: "rgba(255,255,255,.92)", name: "#0A2A1F", pick: "#1B6B45", grain: 0 },
  white: { a: "#FFFFFF", b: "#F3F7F4", line: "#2A8A58", text: "#06281B", run: "#06281B", pass: "#D9480F", halo: "rgba(255,255,255,.92)", name: "#0A2A1F", pick: "#1B6B45", grain: 0 }
};
const inkOn = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return r * .299 + g * .587 + b * .114 > 160 ? "#06281B" : "#FFFFFF";
};
const shade = (hex, f) => "#" + [1, 3, 5].map(i => Math.round(clamp(parseInt(hex.slice(i, i + 2), 16) * f, 0, 255)).toString(16).padStart(2, "0")).join("");

/* מיפוי מהמגרש למסך. במבט יציע זו הטלה פרספקטיבית אמיתית, עם היפוך לצורך גרירה */
function layout(w, h, o) {
  const own = o.view === "own", xe = own ? L / 2 + 10.5 : L, x0 = o.view === "half" ? L / 2 - 1 : o.view === "third" ? L - 37 : 0, len = xe - x0, pad = o.inset || { t: 0, r: 0, b: 0, l: 0 }, m = o.roomy ? 8 : 3.4, K = .5;
  const iw = Math.max(20, w - pad.l - pad.r), ih = Math.max(20, h - pad.t - pad.b);
  const gw = o.vertical ? W : len, gh = o.vertical ? len : W, tilt = !!o.tilt;
  const s0 = Math.min(iw / (gw + 2 * m), ih / ((gh + 2 * m) * (tilt ? .56 : 1)));
  const flat = tilt ? Math.min(.8, ih / ((gh + 2 * m) * s0)) : 1, A = gh * s0 * flat;
  const ox = pad.l + (iw - gw * s0) / 2, oy = pad.t + (ih - A) / 2, cx = pad.l + iw / 2, base = oy + A;
  const depth = v => 1 / (1 + K * (1 - v / gh));
  const put0 = (u, v) => { if (!tilt) return [ox + u * s0, oy + v * s0]; const q = depth(v); return [cx + (u - gw / 2) * s0 * q, base - A * (1 + K) * (1 - v / gh) * q]; };
  const uv = (x, y) => o.vertical ? [y * W, xe - x * L] : [x * L - x0, y * W];
  const from0 = (px, py) => {
    let u, v;
    if (tilt) { const t = (base - py) / A, d = t / Math.max(.05, 1 + K - K * t); v = (1 - d) * gh; u = (px - cx) * (1 + K * d) / s0 + gw / 2; }
    else { u = (px - ox) / s0; v = (py - oy) / s0; }
    return o.vertical ? { x: (xe - v) / L, y: u / W } : { x: (u + x0) / L, y: v / W };
  };
  /* cam: כמה מקרבים (z) ולאיזו נקודה במגרש */
  const z = o.cam?.z || 1, mid = [pad.l + iw / 2, pad.t + ih / 2], f = z !== 1 ? put0(...uv(o.cam.x, o.cam.y)) : mid, s = s0 * z;
  const put = (u, v) => { const p = put0(u, v); return z === 1 ? p : [(p[0] - f[0]) * z + mid[0], (p[1] - f[1]) * z + mid[1]]; };
  const g = {
    s, tilt, r: s * (o.view === "half" && !o.vertical ? 2.2 : 2.8) * (o.big || 1), flat,
    at: (x, y) => put(...uv(x, y)),
    q: (x, y) => tilt ? depth(uv(x, y)[1]) : 1,
    up: (x, y, metres) => tilt ? metres * s * g.q(x, y) * .8 : 0,
    mid, base: { at: (x, y) => put0(...uv(x, y)), from: from0 },
    from: (px, py) => z === 1 ? from0(px, py) : from0((px - mid[0]) / z + f[0], (py - mid[1]) / z + f[1]),
    /* מרכז האסימון וגודלו; במבט יציע הוא עומד על הדשא */
    spot(m) { let [x, y] = g.at(m.x, m.y); const r = g.r * g.q(m.x, m.y) * (tilt ? 1.15 : 1) * (m.size || 1);
      /* כדור אצל שחקן נצמד לפינה שלו, כדי לא להסתיר את המספר */
      if (m.kind === "ball") for (const p of g.near || []) { const [a, b] = g.at(p.x, p.y), d = Math.hypot(a - x, b - y), R = r * 2.1; if (d < R) { const k = 1 - d / R; if (o.token === "figure") { x += r * .95 * k; y += r * (tilt ? .1 : 1.1) * k; break; } x += r * .8 * k; y -= r * (tilt ? 1.6 : .95) * k; break; } }
      return { x, y: y - (tilt && isPlayer(m) ? r * .8 : 0), r, ground: y }; }
  };
  return g;
}

function drawBoard(c, w, h, board, scene, o) {
  const k = LOOKS[o.look], g = layout(w, h, o); o = { ...o, teams: board }; g.near = scene.markers.filter(isPlayer);
  c.save(); c.lineJoin = c.lineCap = "round";
  if (o.lite || o.live) drawPitch(c, w, h, g, k, o); else c.drawImage(pitchImage(w, h, c.getTransform().a, g, k, o), 0, 0, w, h);
  if (o.ghost) drawGhost(c, g, o.ghost, scene, k);
  for (const m of [...scene.marks].sort((a, b) => (b.kind === "ZONE") - (a.kind === "ZONE"))) m.kind === "LINK" ? drawLink(c, g, m, k, o.selected === m.id, o, scene.markers) : drawMark(c, g, m, k, o.selected === m.id, o);
  for (const m of scene.markers) if (m.path?.length > 1) drawTrail(c, g, m, k);
  o.labels = o.tidy ? [] : null;
  const order = m => m.kind === "ball" ? 3 : m.kind === "home" ? 2 : m.kind === "away" ? 1 : m.kind === "text" ? 4 : 0;
  const rank = m => g.tilt && isPlayer(m) ? 1 : order(m);
  for (const m of [...scene.markers].sort((a, b) => rank(a) - rank(b) || (g.tilt ? g.at(a.x, a.y)[1] - g.at(b.x, b.y)[1] : 0))) drawMarker(c, g, m, board, k, o);
  for (const m of scene.marks) if (m.kind === "LINK" && m.dim) drawLink(c, g, m, k, false, o, scene.markers, true); /* המרחקים מעל השחקנים */
  c.restore();
  return g;
}

/* המגרש מצויר פעם אחת ונשמר, כך שהאנימציה נשארת חלקה */
const pitchCache = new Map();
function pitchImage(w, h, d, g, k, o) {
  const key = JSON.stringify([w, h, d, o.look, o.view, o.vertical, !!o.tilt, o.inset, o.cam, !!o.roomy]);
  let img = pitchCache.get(key);
  if (!img) {
    img = document.createElement("canvas"); img.width = Math.round(w * d); img.height = Math.round(h * d);
    const c = img.getContext("2d"); c.scale(d, d); c.lineJoin = c.lineCap = "round"; drawPitch(c, w, h, g, k, o);
    if (pitchCache.size > 5) pitchCache.delete(pitchCache.keys().next().value);
    pitchCache.set(key, img);
  }
  return img;
}
/* גבעולי דשא אקראיים (אבל קבועים) על אריח שחוזר על עצמו */
let grassTile = null;
function grass() {
  if (grassTile) return grassTile;
  const N = 256, t = document.createElement("canvas"); t.width = t.height = N;
  const c = t.getContext("2d"); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.lineWidth = 1; c.lineCap = "round";
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * N, y = rnd() * N, l = 2 + rnd() * 5, a = (rnd() - .5) * 3;
    c.strokeStyle = rnd() < .5 ? `rgba(225,255,170,${.05 + rnd() * .1})` : `rgba(0,40,8,${.06 + rnd() * .12})`;
    for (const dx of [0, -N]) for (const dy of [0, N]) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + a, y + dy - l); c.stroke(); }
  }
  return grassTile = t;
}
function drawPitch(c, w, h, g, k, o) {
  const P = (X, Y) => g.at(X / L, Y / W), band = L / 18;
  const poly = (...pts) => { c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.closePath(); };
  c.fillStyle = k.a; c.fillRect(0, 0, w, h); c.fillStyle = k.b;
  const [lo, hi] = g.tilt ? [-10, 34] : [-40, 60], [n, f] = g.tilt ? [-90, 130] : [-300, 370];
  for (let i = lo; i < hi; i += 2) { poly(P(i * band, n), P((i + 1) * band, n), P((i + 1) * band, f), P(i * band, f)); c.fill(); }
  if (k.grain && !o.lite) {
    c.save(); c.globalAlpha = k.grain; c.fillStyle = c.createPattern(grass(), "repeat"); c.fillRect(0, 0, w, h); c.restore();
    /* אור מלמעלה והצללה בשוליים */
    const [mx, my] = P(o.view === "own" ? L * .28 : o.view !== "full" ? L * .8 : L / 2, W / 2), R = Math.hypot(w, h) * .62, light = c.createRadialGradient(mx, my, R * .1, mx, my, R);
    light.addColorStop(0, "rgba(235,255,235,.09)"); light.addColorStop(.5, "rgba(235,255,235,0)"); light.addColorStop(.5, "rgba(0,20,12,0)"); light.addColorStop(1, "rgba(0,20,12,.5)");
    c.fillStyle = light; c.fillRect(0, 0, w, h);
  }
  c.strokeStyle = c.fillStyle = k.line; c.lineWidth = Math.max(1, g.s * (o.look === "paper" ? .21 : .15)); c.globalAlpha = o.look === "paper" ? .95 : .72;
  const box = (x1, y1, x2, y2) => { poly(P(x1, y1), P(x2, y1), P(x2, y2), P(x1, y2)); c.stroke(); };
  const dot = (x, y) => { const [a, b] = P(x, y), r = Math.max(1.6, g.s * .4); c.beginPath(); c.ellipse(a, b, r, r * g.flat, 0, 0, 7); c.fill(); };
  const arc = (x, y, rad, a0, a1) => { c.beginPath(); for (let i = 0; i <= 48; i++) { const a = a0 + (a1 - a0) * i / 48; c.lineTo(...P(x + rad * Math.cos(a), y + rad * Math.sin(a))); } c.stroke(); };
  const half = o.view !== "full" && o.view !== "own", H = L / 2, T = 2 * Math.PI, d = Math.acos(5.5 / 9.15), q = Math.PI / 2;
  box(half ? H : 0, 0, L, W);
  if (half) arc(H, W / 2, 9.15, -q, q); else { box(H, 0, L, W); arc(H, W / 2, 9.15, 0, T); }
  dot(H, W / 2);
  for (const side of half ? [1] : [0, 1]) {
    const X = v => side ? L - v : v;
    box(X(0), W / 2 - 20.16, X(16.5), W / 2 + 20.16); box(X(0), W / 2 - 9.16, X(5.5), W / 2 + 9.16); dot(X(11), W / 2);
    arc(X(11), W / 2, 9.15, side ? Math.PI - d : -d, side ? Math.PI + d : d);
    arc(X(0), 0, 1.2, side ? q : 0, side ? 2 * q : q); arc(X(0), W, 1.2, side ? 2 * q : 3 * q, side ? 3 * q : 4 * q);
    drawGoal(c, g, k, X, o.lite);
  }
  c.globalAlpha = 1;
}
/* שער עם רשת. במבט יציע הוא מקבל גובה */
function drawGoal(c, g, k, X, lite) {
  const at = (v, y, z) => { const x = X(v) / L, [a, b] = g.at(x, y / W); return [a, b - g.up(x, y / W, z)]; };
  const Z = 2.44, y1 = W / 2 - 3.66, y2 = W / 2 + 3.66, back = -2.3;
  const line = (...p) => { c.beginPath(); p.forEach(q => c.lineTo(...q)); c.stroke(); };
  c.save(); c.fillStyle = "rgba(255,255,255,.2)"; if (k.grain === 0) c.fillStyle = "rgba(42,138,88,.16)";
  c.beginPath(); [at(0, y1, 0), at(back, y1, 0), at(back, y2, 0), at(0, y2, 0)].forEach(p => c.lineTo(...p)); c.fill();
  if (!lite) {
    c.lineWidth = Math.max(.6, g.s * .07); c.globalAlpha = .7;
    for (let i = 1; i < 10; i++) { const y = y1 + (y2 - y1) * i / 10; line(at(0, y, Z), at(back, y, g.tilt ? Z * .75 : 0), at(back, y, 0)); }
    for (let i = 1; i < 5; i++) { const v = back * i / 5; line(at(v, y1, Z * .9), at(v, y2, Z * .9)); if (g.tilt) line(at(back, y1, Z * .75 * i / 5), at(back, y2, Z * .75 * i / 5)); }
  }
  c.globalAlpha = 1; c.lineWidth = Math.max(1.2, g.s * .22); line(at(0, y1, 0), at(back, y1, 0), at(back, y2, 0), at(0, y2, 0));
  c.lineWidth = Math.max(2, g.s * .5); line(at(0, y1, 0), at(0, y1, Z), at(0, y2, Z), at(0, y2, 0)); c.restore();
}

/* עקבות מהשלב הקודם */
function drawGhost(c, g, prev, scene, k) {
  c.save(); c.strokeStyle = k.line; c.globalAlpha = .6; c.lineWidth = Math.max(1.2, g.r * .11); c.setLineDash([g.r * .1, g.r * .34]);
  for (const m of scene.markers) {
    const p = prev.markers.find(q => q.id === m.id);
    if (!p || metres(p, m) < 1.5) continue;
    const a = g.at(p.x, p.y), b = g.at(m.x, m.y), R = g.r * g.q(p.x, p.y) * (m.kind === "ball" ? .45 : .8), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    c.beginPath(); c.ellipse(...a, R, R * g.flat, 0, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(a[0] + R * Math.cos(ang), a[1] + R * g.flat * Math.sin(ang)); c.lineTo(...b); c.stroke();
  }
  c.restore();
}

function zonePath(c, g, m) {
  const x1 = Math.min(m.x1, m.x2), x2 = Math.max(m.x1, m.x2), y1 = Math.min(m.y1, m.y2), y2 = Math.max(m.y1, m.y2), pts = [];
  if (m.oval) for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI; pts.push(g.at((x1 + x2) / 2 + Math.cos(a) * (x2 - x1) / 2, (y1 + y2) / 2 + Math.sin(a) * (y2 - y1) / 2)); }
  else pts.push(g.at(x1, y1), g.at(x2, y1), g.at(x2, y2), g.at(x1, y2));
  c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.closePath(); return pts;
}
function drawMark(c, g, m, k, selected, o = {}) {
  const r = g.r, w = Math.max(2, r * .2), color = m.color || (m.kind === "PASS" || m.kind === "ZONE" || m.kind === "PEN" ? k.pass : k.run);
  c.save(); c.globalAlpha = m.alpha ?? 1; c.strokeStyle = c.fillStyle = color;
  if (m.kind === "ZONE") {
    const pts = zonePath(c, g, m), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), [l, t, R, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    c.save(); c.globalAlpha *= .2; c.fill(); c.clip(); c.globalAlpha *= 2.2; c.lineWidth = r * .13; c.beginPath();
    for (let x = l - (b - t); x < R; x += r * .8) { c.moveTo(x, b); c.lineTo(x + b - t, t); }
    c.stroke(); c.restore();
    zonePath(c, g, m); c.lineWidth = selected ? r * .22 : r * .12; c.stroke();
    if ((m.dim || selected) && !o.lite && !o.bare) { /* מידות השטח במטרים, על הקו הקרוב */
      const t = `${Math.round(Math.abs(m.x2 - m.x1) * L)}×${Math.round(Math.abs(m.y2 - m.y1) * W)} מ׳`, z = Math.max(o.unit || 11, r * .72); c.globalAlpha = m.alpha ?? 1; c.font = `500 ${z}px "Plex Hebrew", sans-serif`; c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "alphabetic";
      const w = c.measureText(t).width + z, X = m.oval ? (l + R) / 2 : Math.min(...pts.filter(p => p[1] > b - 3).map(p => p[0])) + w / 2; c.fillStyle = "#fff"; c.beginPath(); c.roundRect(X - w / 2, b - z * .8, w, z * 1.6, z * .4); c.fill(); c.lineWidth = Math.max(1, z * .09); c.stroke(); c.fillStyle = "#06281B"; c.fillText(t, X, b + z * .36);
    }
    if (selected) { c.fillStyle = "#fff"; c.strokeStyle = "#0A2E22"; c.lineWidth = 1.5; c.beginPath(); c.arc(...g.at(m.x2, m.y2), 9, 0, 7); c.fill(); c.stroke(); }
    c.restore(); return;
  }
  if (m.kind === "PEN") {
    const pts = m.pts.map(p => g.at(p[0], p[1]));
    const trace = () => { c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(...pts[pts.length - 1]); c.stroke(); };
    if (selected) { c.save(); c.globalAlpha = .35; c.strokeStyle = "#FFFFFF"; c.lineWidth = w * 3.6; trace(); c.restore(); }
    c.lineWidth = w * 1.15; trace(); c.restore(); return;
  }
  const a = g.at(m.x1, m.y1), b = g.at(m.x2, m.y2), ctl = control(m), q = g.at(ctl.x, ctl.y);
  const at = t => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], u * u * a[1] + 2 * u * t * q[1] + t * t * b[1]]; };
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang = Math.atan2(b[1] - q[1], b[0] - q[0]), head = m.kind === "LINE" ? 0 : Math.min(r * .95, len * .5);
  if (selected) { c.save(); c.globalAlpha = .35; c.strokeStyle = k.pick || "#FFFFFF"; c.lineWidth = w * 3.4; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...q, ...b); c.stroke(); c.restore(); }
  const stop = 1 - head * .7 / Math.max(len, head), body = () => {
    c.beginPath(); c.moveTo(...a);
    if (m.kind === "DRIBBLE") {
      const waves = Math.max(2, Math.round(len / (r * 1.1))), M = waves * 12;
      for (let i = 1; i <= M; i++) {
        const t = stop * i / M, p = at(t), n = at(Math.min(1, t + .01)), d = Math.atan2(n[1] - p[1], n[0] - p[0]);
        const amp = Math.sin(i / M * waves * 2 * Math.PI) * r * .3 * Math.min(1, (M - i) / 8);
        c.lineTo(p[0] - Math.sin(d) * amp, p[1] + Math.cos(d) * amp);
      }
    } else for (let i = 1; i <= 60; i++) c.lineTo(...at(stop * i / 60));
    c.stroke();
    if (head) { c.save(); c.setLineDash([]); c.beginPath(); c.moveTo(...b); c.lineTo(b[0] - head * Math.cos(ang - .46), b[1] - head * Math.sin(ang - .46)); c.lineTo(b[0] - head * Math.cos(ang + .46), b[1] - head * Math.sin(ang + .46)); c.closePath(); c.fill(); c.restore(); }
  };
  c.lineWidth = w; c.setLineDash(m.kind === (o.dash === "run" ? "RUN" : "PASS") ? [r * .5, r * .5] : []);
  if (k.grain) { c.save(); c.translate(0, r * .13); c.globalAlpha *= .28; c.strokeStyle = c.fillStyle = "#04240F"; body(); c.restore(); }
  body(); c.setLineDash([]);
  if (selected) {
    c.fillStyle = "#FFFFFF"; c.strokeStyle = "#0A2E22"; c.lineWidth = 1.5;
    for (const p of [at(.5), b]) { c.beginPath(); c.arc(...p, 8, 0, 7); c.fill(); c.stroke(); }
  }
  c.restore();
}

const SHIRT = [[-.42, -.92], [-1.12, -.5], [-.86, .06], [-.62, -.08], [-.62, .9], [.62, .9], [.62, -.08], [.86, .06], [1.12, -.5], [.42, -.92]];
const KITS = [["plain", "חלק"], ["stripes", "פסים"], ["hoops", "רוחב"], ["half", "חצוי"], ["sash", "אלכסון"]];
function kitFill(c, r, team, color) {
  c.fillStyle = color; c.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  const kit = team.kit || "plain"; if (kit === "plain") return;
  c.fillStyle = team.second || "#FFFFFF";
  if (kit === "stripes") for (const x of [-.98, -.2, .58]) c.fillRect(x * r, -r * 1.3, r * .4, r * 2.6);
  else if (kit === "hoops") for (const y of [-.98, -.2, .58]) c.fillRect(-r * 1.3, y * r, r * 2.6, r * .4);
  else if (kit === "half") c.fillRect(0, -r * 1.3, r * 1.3, r * 2.6);
  else { c.beginPath(); c.moveTo(-r * 1.2, -r * .75); c.lineTo(-r * .6, -r * 1.2); c.lineTo(r * 1.2, r * .75); c.lineTo(r * .6, r * 1.2); c.fill(); }
}
/* ציוד אימון. כל ציור ביחידות של r סביב המרכז */
const GEAR = {
  cone(c) {
    c.fillStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.ellipse(.12, .62, .85, .28, 0, 0, 7); c.fill();
    c.fillStyle = "#D85A10"; c.beginPath(); c.roundRect(-.75, .42, 1.5, .28, .1); c.fill();
    const f = c.createLinearGradient(-.5, 0, .5, 0); f.addColorStop(0, "#FFA24A"); f.addColorStop(.5, "#FF7A1A"); f.addColorStop(1, "#C94F08"); c.fillStyle = f;
    c.beginPath(); c.moveTo(-.12, -.95); c.lineTo(.12, -.95); c.lineTo(.52, .5); c.lineTo(-.52, .5); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.moveTo(-.24, -.4); c.lineTo(.24, -.4); c.lineTo(.35, -.02); c.lineTo(-.35, -.02); c.fill();
  },
  disc(c) {
    c.fillStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.ellipse(.06, .14, .66, .52, 0, 0, 7); c.fill();
    c.fillStyle = "#F5C400"; c.beginPath(); c.ellipse(0, 0, .64, .5, 0, 0, 7); c.fill(); c.fillStyle = "#FFE45C"; c.beginPath(); c.ellipse(0, -.06, .46, .34, 0, 0, 7); c.fill();
    c.fillStyle = "#8F7200"; c.beginPath(); c.ellipse(0, -.06, .18, .12, 0, 0, 7); c.fill();
  },
  pole(c) {
    c.fillStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.ellipse(.1, .98, .5, .18, 0, 0, 7); c.fill();
    c.lineCap = "round"; c.lineWidth = .24; c.strokeStyle = "#E5432D"; c.beginPath(); c.moveTo(0, .92); c.lineTo(0, -1.3); c.stroke();
    c.lineCap = "butt"; c.strokeStyle = "#fff"; for (const y of [-.9, -.1]) { c.beginPath(); c.moveTo(0, y); c.lineTo(0, y + .4); c.stroke(); }
  },
  dummy(c) {
    c.fillStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.ellipse(.1, 1.05, .75, .22, 0, 0, 7); c.fill();
    const f = c.createLinearGradient(-.6, 0, .6, 0); f.addColorStop(0, "#5EC1F2"); f.addColorStop(1, "#1757C2"); c.fillStyle = f; c.strokeStyle = "#fff"; c.lineWidth = .1;
    c.beginPath(); c.arc(0, -.98, .3, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-.62, -.42); c.quadraticCurveTo(-.6, -.68, -.2, -.68); c.lineTo(.2, -.68); c.quadraticCurveTo(.6, -.68, .62, -.42); c.lineTo(.4, 1); c.lineTo(-.4, 1); c.closePath(); c.fill(); c.stroke();
  },
  goal(c) {
    c.fillStyle = "rgba(4,36,15,.3)"; c.fillRect(-1.2, -.42, 2.6, 1.2); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(-1.3, -.55, 2.6, 1.15);
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = .05; c.beginPath();
    for (let x = -1.04; x < 1.3; x += .26) { c.moveTo(x, -.55); c.lineTo(x, .6); } for (let y = -.32; y < .6; y += .23) { c.moveTo(-1.3, y); c.lineTo(1.3, y); } c.stroke();
    c.strokeStyle = "#fff"; c.lineWidth = .1; c.strokeRect(-1.3, -.55, 2.6, 1.15); c.lineWidth = .24; c.strokeStyle = "#E5432D"; c.beginPath(); c.moveTo(-1.3, .6); c.lineTo(1.3, .6); c.stroke();
  },
  gate(c) { /* שער בגודל אמיתי: 7.32 מטר */
    c.fillStyle = "rgba(4,36,15,.18)"; c.fillRect(-1.3, -.72, 2.6, .8); c.strokeStyle = "rgba(120,140,130,.8)"; c.lineWidth = .03; c.beginPath();
    for (let x = -1.17; x < 1.3; x += .13) { c.moveTo(x, -.72); c.lineTo(x, .08); } for (let y = -.59; y < .08; y += .13) { c.moveTo(-1.3, y); c.lineTo(1.3, y); } c.stroke();
    c.lineCap = "butt"; c.strokeStyle = "#16211C"; c.lineWidth = .13; c.beginPath(); c.moveTo(-1.3, -.72); c.lineTo(-1.3, .1); c.lineTo(1.3, .1); c.lineTo(1.3, -.72); c.stroke(); c.strokeStyle = "#fff"; c.lineWidth = .085; c.stroke();
  },
  coach(c) {
    c.fillStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.arc(.05, .16, 1, 0, 7); c.fill(); c.fillStyle = "#16211C"; c.strokeStyle = "#FFD84A"; c.lineWidth = .1; c.beginPath(); c.arc(0, 0, .95, 0, 7); c.fill(); c.stroke();
    c.lineWidth = .2; c.beginPath(); c.arc(.06, 0, .42, .8, 5.48); c.stroke();
  },
  hurdle(c) {
    c.strokeStyle = "rgba(4,36,15,.35)"; c.lineWidth = .2; c.beginPath(); c.moveTo(-.85, .5); c.lineTo(1.05, .5); c.stroke();
    c.strokeStyle = "#FFD21F"; c.lineWidth = .2; c.beginPath(); c.moveTo(-1, .45); c.lineTo(-1, -.45); c.lineTo(1, -.45); c.lineTo(1, .45); c.stroke();
    c.lineCap = "butt"; c.strokeStyle = "#06281B"; for (const x of [-.6, 0, .6]) { c.beginPath(); c.moveTo(x - .13, -.45); c.lineTo(x + .13, -.45); c.stroke(); }
  },
  ladder(c) {
    c.fillStyle = "rgba(4,36,15,.25)"; c.fillRect(-1.95, -.35, 4.1, 1);
    c.strokeStyle = "#06281B"; c.lineWidth = .09; c.beginPath(); c.moveTo(-2, -.45); c.lineTo(2, -.45); c.moveTo(-2, .45); c.lineTo(2, .45); c.stroke();
    c.strokeStyle = "#FFE14A"; c.lineWidth = .16; for (let i = 0; i < 7; i++) { const x = -2 + i * 4 / 6; c.beginPath(); c.moveTo(x, -.45); c.lineTo(x, .45); c.stroke(); }
  },
  ring(c) {
    c.lineWidth = .2; c.strokeStyle = "rgba(4,36,15,.35)"; c.beginPath(); c.arc(.05, .12, .72, 0, 7); c.stroke();
    c.strokeStyle = "#E83E8C"; c.beginPath(); c.arc(0, 0, .72, 0, 7); c.stroke(); c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = .06; c.beginPath(); c.arc(0, -.02, .76, 3.6, 5.4); c.stroke();
  }
};
/* הממשק מחליף את הפונקציה הזאת ומחזיר תמונה טעונה, או null */
let photoOf = () => null, cutOut = () => null; // cutOut: ציור גזור בלי רקע, false אם אי אפשר, null אם רוצים עיגול
const TURNS = ["goal", "gate", "hurdle", "ladder"], STANDS = ["cone", "pole", "dummy", "coach"];
function drawMarker(c, g, m, board, k, o) {
  if (o.lite && m.kind === "text") return;
  const { x, y, r, ground } = g.spot(m); o.at = { x, y };
  c.save(); c.globalAlpha = m.alpha ?? 1; c.lineJoin = "round"; c.translate(x, y);
  const fig = o.token === "figure" && !o.lite && isPlayer(m);
  if (m.glow && isPlayer(m)) { const im = !o.lite && !fig && photoOf(m), feet = fig || im && cutOut(im); drawGlow(c, m, r, g.tilt ? ground - y : feet ? r * 1.14 : 0, g.tilt || feet); }
  if (o.selected && o.selected === m.id || o.group?.includes(m.id)) {
    const im = isPlayer(m) && !fig && photoOf(m), feet = fig || im && cutOut(im);
    c.fillStyle = k.pick ? "rgba(27,107,69,.14)" : "rgba(255,255,255,.22)"; c.strokeStyle = k.pick || "#FFFFFF"; c.lineWidth = Math.max(1.5, r * .09);
    c.beginPath(); if (feet) c.ellipse(0, r * 1.14, r * 1.75, r * .6, 0, 0, 7); else c.arc(0, 0, r * (m.kind === "ladder" ? 2.3 : 1.65), 0, 7); c.fill(); c.stroke();
  }
  if (GEAR[m.kind]) {
    c.rotate((m.rot || 0) * Math.PI / 180); if (g.tilt && !STANDS.includes(m.kind)) c.scale(1, .7);
    const z = m.kind === "gate" && g.s ? g.s * g.q(m.x, m.y) * 7.32 / 2.6 * (m.size || 1) : r * .82; c.scale(z, z); c.lineCap = "round"; GEAR[m.kind](c);
  } else if (m.kind === "text") {
    c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 ${Math.max(13, r * 1.25)}px "Plex Hebrew", sans-serif`;
    c.strokeStyle = k.halo; c.lineWidth = Math.max(3, r * .3); c.fillStyle = k.name || "#fff"; c.strokeText(m.name || "טקסט", 0, 0); c.fillText(m.name || "טקסט", 0, 0);
  } else if (m.kind === "ball") {
    const R = r * .54;
    c.fillStyle = "rgba(4,36,15,.4)"; c.beginPath(); c.ellipse(R * .22, R * .42, R * 1.05, R * .8, 0, 0, 7); c.fill();
    const f = c.createRadialGradient(-R * .35, -R * .4, R * .1, 0, 0, R); f.addColorStop(0, "#fff"); f.addColorStop(.65, "#F1F4F2"); f.addColorStop(1, "#B9C4BE");
    c.beginPath(); c.arc(0, 0, R, 0, 7); c.fillStyle = f; c.fill(); c.save(); c.clip(); c.fillStyle = "#14211B"; c.strokeStyle = "#14211B"; c.lineWidth = R * .1;
    for (let j = 0; j < 6; j++) {
      const a0 = -Math.PI / 2 + (j - 1) * Math.PI * .4, px = j ? Math.cos(a0) * R * .98 : 0, py = j ? Math.sin(a0) * R * .98 : 0;
      if (j) { c.beginPath(); c.moveTo(px * .4, py * .4); c.lineTo(px, py); c.stroke(); }
      c.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * .4 + (j ? Math.PI : 0); c.lineTo(px + Math.cos(a) * R * (j ? .3 : .36), py + Math.sin(a) * R * (j ? .3 : .36)); } c.fill();
    }
    c.restore(); c.strokeStyle = "rgba(10,30,20,.75)"; c.lineWidth = R * .08; c.stroke();
  } else {
    const face = o.lite || fig ? null : photoOf(m);
    if (face) { drawPhoto(c, g, m, board, k, o, face, r, ground - y); c.restore(); return; }
    const team = m.bib ? { color: m.bib } : board[m.kind], color = m.bib || (m.gk ? (m.kind === "home" ? "#FFD21F" : "#7B5CFA") : team.color), plain = m.gk || !team.kit || team.kit === "plain";
    if (fig) { /* כפות הרגליים על המקום במגרש */
      const down = g.tilt ? ground - y : r * 1.25; c.save(); c.translate(0, down); c.fillStyle = "rgba(4,36,15,.36)"; c.beginPath(); c.ellipse(r * .1, -r * .02, r * .72, r * .24, 0, 0, 7); c.fill(); drawFigure(c, g, m, team, color, r); c.restore();
      drawLabel(c, m, k, o, r, down + r * 1.05); c.restore(); return;
    }
    if (g.tilt) { c.fillStyle = "rgba(4,36,15,.42)"; c.beginPath(); c.ellipse(r * .12, ground - y + r * .1, r * .85, r * .3, 0, 0, 7); c.fill(); }
    const shape = q => { c.beginPath(); if (o.token === "shirt") { SHIRT.forEach(p => c.lineTo(p[0] * q, p[1] * q)); c.quadraticCurveTo(0, -q * .5, -.42 * q, -.92 * q); c.closePath(); } else c.arc(0, 0, q, 0, 7); };
    if (o.token === "shirt") {
      if (!g.tilt) { c.save(); c.translate(r * .05, r * .18); c.fillStyle = "rgba(4,36,15,.38)"; shape(r * 1.06); c.fill(); c.restore(); }
      shape(r); c.strokeStyle = "#fff"; c.lineWidth = r * .18; c.stroke();
    } else {
      /* מגנט: צל, דופן, שפה לבנה ופנים */
      if (!g.tilt) { c.fillStyle = "rgba(4,36,20,.26)"; c.beginPath(); c.ellipse(0, r * .24, r * 1.1, r * 1.06, 0, 0, 7); c.fill(); }
      c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, r * 1.06, 0, 7); c.fill();
      if (k.grain === 0) { c.strokeStyle = m.gk ? "#0A2A1F" : board_({ teams: board }, m); c.lineWidth = Math.max(.9, r * .11); c.stroke(); }
    }
    const q = o.token === "shirt" ? r : r * .94;
    c.save(); shape(q); c.clip(); m.gk ? kitFill(c, r, {}, color) : kitFill(c, r, team, color);
    if (!o.lite) { const f = c.createLinearGradient(0, -r, 0, r); f.addColorStop(0, "rgba(255,255,255,.12)"); f.addColorStop(1, "rgba(0,0,0,.1)"); c.fillStyle = f; c.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); }
    c.restore();
    c.textAlign = "center"; c.textBaseline = "alphabetic"; c.direction = "ltr"; c.font = `600 ${r * (m.number.length > 1 ? 1.08 : 1.24)}px "Plex Hebrew", sans-serif`;
    if (!plain) { c.strokeStyle = color; c.lineWidth = r * (team.kit === "half" ? .17 : .36); c.strokeText(m.number, 0, r * .42); }
    c.fillStyle = inkOn(color); c.fillText(m.number, 0, r * .42);
    drawLabel(c, m, k, o, r, r * 2.1);
  }
  c.restore();
}
/* שם, ומתחתיו התפקיד בנייח */
/* צבע המסגרת של תווית השם: הצבע הכהה מבין שני צבעי הקבוצה */
const board_ = (o, m) => { if (m.bib) return m.bib; const t = o.teams?.[m.kind]; return !t ? "#0A2A1F" : inkOn(t.color) === "#FFFFFF" ? t.color : t.second && inkOn(t.second) === "#FFFFFF" ? t.second : "#0A2A1F"; };
function drawLabel(c, m, k, o, r, y) {
  if (!o.names || o.lite) return;
  const shown = m.nick || m.name;
  if (o.plate && shown) {
    const q = Math.max((o.unit || 9.5) * .92, r * .72), t = shown.length > 14 ? shown.slice(0, 13) + "…" : shown, edge = m.gk ? "#0A2A1F" : board_(o, m);
    c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.font = `600 ${q}px "Plex Hebrew", sans-serif`;
    const w = Math.max(c.measureText(t).width + q * .9, r * 2.1), h = q * 1.36, top = Math.max(y - q * .95, r * .92);
    c.fillStyle = "#fff"; c.strokeStyle = edge; c.lineWidth = Math.max(.9, r * .09); c.beginPath(); c.roundRect(-w / 2, top, w, h, q * .22); c.fill(); c.stroke();
    c.fillStyle = "#0A2A1F"; c.fillText(t, 0, top + q * 1.02); y = top + h + q * .9;
    if (m.role) { c.font = `500 ${q * .88}px "Plex Hebrew", sans-serif`; c.strokeStyle = k.halo; c.lineWidth = q * .25; c.fillStyle = k.name ? "#1B6B45" : "#CFF3DF"; c.strokeText(m.role, 0, y); c.fillText(m.role, 0, y); }
    return;
  }
  const z = Math.max(o.unit || 9.5, r * .8), cut = t => t.length > 14 ? t.slice(0, 13) + "…" : t;
  c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.strokeStyle = k.halo; c.lineWidth = Math.max(2.5, z * .25);
  const put = (t, w, color, q) => { c.font = `${w} ${q}px "Plex Hebrew", sans-serif`; c.fillStyle = color; const max = Math.max(r * 4.5, 62 * q / 10);
    if (o.labels) { const { x, y: cy } = o.at, w = Math.min(max, c.measureText(t).width) / 2 + 1, box = [x - w, cy + y - q * .8, x + w, cy + y + q * .2]; if (o.labels.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return; o.labels.push(box); }
    c.strokeText(t, 0, y, max); c.fillText(t, 0, y, max); y += q * 1.12; };
  y = Math.max(y, r * 1.2 + z * .8); if (shown) put(cut(shown), 500, k.name || "#fff", z); if (m.role) put(m.role, 500, k.name ? "#1B6B45" : "#CFF3DF", shown ? z * .92 : z);
}
/* אסימון עם תמונה: טבעת בצבעי הקבוצה ותג מספר */
function drawPhoto(c, g, m, board, k, o, img, r, drop) {
  const color = m.bib || (m.gk ? (m.kind === "home" ? "#FFD21F" : "#7B5CFA") : board[m.kind].color), R = r * 1.24, disc = (x, y, q) => { c.beginPath(); c.arc(x, y, q, 0, 7); };
  const cut = cutOut(img), Z = R * .86 * 1.36;
  c.imageSmoothingQuality = "high"; c.fillStyle = "rgba(4,36,15,.42)"; c.beginPath();
  if (cut) {
    const S = r * 3.7; c.fillStyle = "rgba(4,36,20,.24)"; c.ellipse(0, r * 1.2, r * 1.15, r * .26, 0, 0, 7); c.fill(); c.drawImage(cut, -S / 2, r * 1.28 - S, S, S);
  } else {
    if (g.tilt) c.ellipse(r * .12, drop + r * .15, R * .85, R * .3, 0, 0, 7); else { c.fillStyle = "rgba(4,36,20,.24)"; c.ellipse(0, r * .2, R * 1.05, R * 1.02, 0, 0, 7); }
    c.fill();
    if (cut === null) {
      c.fillStyle = "#fff"; disc(0, 0, R * 1.04); c.fill();
      c.save(); disc(0, 0, R * .98); c.clip(); kitFill(c, R, m.gk || m.bib ? {} : board[m.kind], color); c.restore();
    }
    const q = cut === null ? R * .86 : R; c.save(); disc(0, 0, q); c.fillStyle = "#DCE8E1"; c.fill(); c.clip(); c.drawImage(img, -Z * q / R / .86, -Z * q / R / .86 * .86, 2 * Z * q / R / .86, 2 * Z * q / R / .86); c.restore();
  }
  if (m.number) {
    c.fillStyle = color; c.strokeStyle = "#fff"; c.lineWidth = r * .13; disc(R * .68, R * .66, r * .56); c.fill(); c.stroke();
    c.fillStyle = inkOn(color); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.direction = "ltr"; c.font = `600 ${r * (m.number.length > 1 ? .72 : .84)}px "Plex Hebrew", sans-serif`; c.fillText(m.number, R * .68, R * .66 + r * .27);
  }
  drawLabel(c, m, k, o, r, r * 2.45);
}
/* דמות שלמה, מהראש עד הנעליים, בתוך ריבוע קטן */
const figSpot = size => ({ x: size / 2, y: size * .95 - size * .215 * 1.25, r: size * .215, ground: size / 2 });
function drawTile(c, size, kind, board, token) {
  const fig = token === "figure" && isPlayer({ kind }), r = fig ? size * .215 : size * (kind === "ladder" ? .24 : kind === "goal" || kind === "gate" ? .34 : isPlayer({ kind }) ? .36 : kind === "ball" ? .62 : .4), m = { id: "tile", kind, x: 0, y: 0, number: "", name: "א", gk: false };
  drawMarker(c, { tilt: false, spot: () => ({ x: size / 2, y: fig ? size * .95 - r * 1.25 : size / 2 + (kind === "pole" ? size * .05 : 0), r, ground: size / 2 }) }, m, board, LOOKS.grass, { token });
}

/* תמונה לייצוא: כותרת למעלה, הסבר השלב למטה */
function drawPoster(c, w, h, board, scene, o) {
  const u = Math.min(w, h) / 100, k = LOOKS[o.look], notes = wrap(c, scene.note, w - 12 * u, `600 ${4.3 * u}px "Plex Hebrew", sans-serif`);
  drawBoard(c, w, h, board, scene, { ...o, inset: { t: (o.sub ? 17 : 13) * u, r: 2 * u, l: 2 * u, b: 15 * u } });
  if (o.crest) { const z = 9 * u, q = Math.min(z / o.crest.naturalWidth, z / o.crest.naturalHeight); c.drawImage(o.crest, 4 * u, 2.500 * u, o.crest.naturalWidth * q, o.crest.naturalHeight * q); }
  c.save(); c.direction = "rtl"; c.textAlign = "right"; c.fillStyle = k.text;
  const size = Math.min(7 * u, 7 * u * (w - (o.crest ? 24 : 10) * u) / measure(c, board.title, `500 ${7 * u}px "Plex Hebrew"`));
  c.font = `500 ${size}px "Plex Hebrew", sans-serif`; c.fillText(board.title, w - 5 * u, 10 * u);
  if (o.sub) { c.font = `400 ${3.6 * u}px "Plex Hebrew", sans-serif`; c.fillText(o.sub, w - 5 * u, 15 * u); }
  if (scene.note) {
    const bh = notes.length * 5.6 * u + 4 * u;
    c.fillStyle = "#fff"; c.beginPath(); c.roundRect(3 * u, h - bh - 2.5 * u, w - 6 * u, bh, 2.5 * u); c.fill();
    c.fillStyle = "#06281B"; c.textAlign = "center"; c.font = `600 ${4.3 * u}px "Plex Hebrew", sans-serif`;
    notes.forEach((t, i) => c.fillText(t, w / 2, h - bh - 2.5 * u + (6.2 + i * 5.6) * u));
  }
  c.restore();
}
/* כרזת הרכב למשחק: כותרת, מגרש, ספסל */
function drawLineup(c, w, h, board, o, info) {
  const u = Math.min(w, h) / 100, tall = h > w, F = (n, z, f) => `${f ? 400 : n > 600 ? 500 : n} ${z * u}px "Plex Hebrew", sans-serif`;
  const side = tall ? 0 : w * .36, lines = wrapAll(c, info.bench.map(t => t.replace(/ /g, "\u00a0")).join(" | "), (tall ? w : side) - 12 * u, F(600, 3.9, "A")).slice(0, tall ? 4 : 6), bh = tall && lines.length ? lines.length * 5.4 * u + 13 * u : 0;
  drawBoard(c, w, h, board, board.steps[0], { ...o, vertical: tall, big: (tall ? 1.5 : 1.08) * (o.size || 1), cam: null, inset: tall ? { t: 40 * u, r: 2 * u, l: 2 * u, b: bh + 3 * u } : { t: 3 * u, b: 3 * u, l: 2 * u, r: side } });
  c.save(); c.fillStyle = "#0A2E22"; c.beginPath();
  if (tall) { c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, 36 * u); c.lineTo(0, 36 * u); } else { c.moveTo(w, 0); c.lineTo(w - side, 0); c.lineTo(w - side, h); c.lineTo(w, h); }
  c.fill();
  c.direction = "rtl"; c.textAlign = "right"; const X = w - 6 * u, fit = (t, z, max) => { const m = measure(c, t, F(300, z)); return F(300, Math.min(z, z * max / m)); };
  const max = (tall ? w - 40 * u : side - 12 * u), D = !tall && info.crest ? 13 * u : 0;
  c.fillStyle = "#B9D8C8"; c.font = F(700, 4.6, "A"); c.fillText(info.club, X, 9 * u + D);
  c.fillStyle = "#fff"; c.font = fit(info.vs ? "מול " + info.vs : "ההרכב", 12.5, max); c.fillText(info.vs ? "מול " + info.vs : "ההרכב", X, 23 * u + D);
  c.fillStyle = "#B9D8C8"; c.font = F(700, 4.6, "A"); if (tall) c.fillText(info.when, X, 30.5 * u); else wrapAll(c, info.when, max, F(700, 4.6, "A")).forEach((t, i) => c.fillText(t, X, (30 + i * 5.6) * u + D));
  if (info.crest) { const z = (tall ? 22 : 13) * u, k = Math.min(z / info.crest.naturalWidth, z / info.crest.naturalHeight), iw = info.crest.naturalWidth * k, ih = info.crest.naturalHeight * k; c.drawImage(info.crest, tall ? 6 * u + (z - iw) / 2 : X - iw, tall ? 5 * u + (z - ih) / 2 : 4 * u, iw, ih); }
  if (lines.length) {
    if (tall) { c.fillStyle = "#0A2E22"; c.fillRect(0, h - bh, w, bh); }
    const y = tall ? h - bh : 40 * u + D; c.fillStyle = "#B9D8C8"; c.font = F(400, 4.6); c.fillText("ספסל", X, y + 9 * u); c.fillStyle = "#fff"; c.font = F(600, 3.9, "A"); lines.forEach((t, i) => c.fillText(t, X, y + (15 + i * 5.4) * u));
  }
  c.restore();
}
function wrapAll(c, text, max, font) {
  c.font = font; const out = []; let line = "";
  for (const word of (text || "").split(/ +/)) { const next = line ? line + " " + word : word; if (line && c.measureText(next).width > max) { out.push(line.replace(/\s*\|$/, "")); line = word === "|" ? "" : word; } else line = next; }
  if (line) out.push(line); return out;
}
function measure(c, t, font) { c.font = font; return Math.max(1, c.measureText(t).width); }
function wrap(c, text, max, font) {
  c.font = font; const out = []; let line = "";
  for (const word of (text || "").split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (line && c.measureText(next).width > max) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out.length > 2 ? [out[0], out[1] + "…"] : out;
}

/* ---------- מהלכים מוכנים (במטרים) ---------- */
const P_ = (kind, number, X, Y, gk) => ({ id: uid(), kind, number: String(number), name: "", gk: !!gk, x: X / L, y: Y / W });
const near = (m, dx = -1.9, dy = 2.9) => ({ id: uid(), kind: "ball", number: "", name: "", gk: false, x: m.x + dx / L, y: m.y + dy / W });
function script(title, view, markers, beats) {
  const b = newBoard(title, { markers, marks: [], note: "" }); b.view = view;
  beats.forEach((beat, i) => {
    if (i) {
      const s = advance(b.steps[i - 1]); b.steps.push(s);
      for (const [key, X, Y] of beat.shift || []) { const m = s.markers.find(m => m.kind + m.number === key); m.x = X / L; m.y = Y / W; }
    }
    const s = b.steps[i]; s.note = beat.note;
    for (const [kind, key, X, Y, CX, CY] of beat.marks || []) {
      const m = s.markers.find(m => m.kind + m.number === key);
      s.marks.push({ id: uid(), kind, who: m.id, x1: m.x, y1: m.y, x2: X / L, y2: Y / W, ...(CX ? { cx: CX / L, cy: CY / W } : {}) });
    }
  });
  return b;
}
const PLAYS = [
  { name: "חפיפה באגף ימין", info: "5 שלבים, מגרש מלא", make() {
    const h = [["1", 12, 34, 1], [3, 50, 9], [5, 40, 25], [4, 41, 43], [2, 52, 60], [6, 53, 34], [8, 62, 20], [10, 66, 43], [11, 78, 8], [9, 82, 33], [7, 76, 60]];
    const a = [["1", 101, 34, 1], [2, 87, 11], [4, 89, 27], [5, 89, 41], [3, 85, 56], [7, 73, 14], [6, 72, 28], [8, 73, 40], [11, 69, 53], [9, 58, 27], [10, 58, 40]];
    const m = [...a.map(p => P_("away", ...p)), ...h.map(p => P_("home", ...p))]; m.push(near(m.find(q => q.kind + q.number === "home6")));
    return script("חפיפה באגף ימין", "full", m, [
      { note: "6 מוציא את הכדור לאגף, אל 7 שצמוד לקו", marks: [["PASS", "home6", 75, 59]] },
      { note: "7 חותך פנימה ומושך את המגן, 2 יוצא לחפיפה מבחוץ", marks: [["DRIBBLE", "home7", 82, 50], ["RUN", "home2", 90, 63, 72, 68]], shift: [["away3", 85, 58]] },
      { note: "7 משחרר לעומק, 2 מקבל בתנועה", marks: [["PASS", "home7", 93, 62], ["RUN", "home9", 94, 31], ["RUN", "home11", 95, 22]], shift: [["away3", 86, 54], ["away5", 91, 42]] },
      { note: "הגבהה לעמוד הקרוב: 9 תוקף ראשון, 11 סוגר מאחור", marks: [["PASS", "home2", 97, 32, 99, 47], ["RUN", "home9", 98, 32]], shift: [["home2", 93, 61], ["away3", 91, 55]] },
      { note: "9 מסיים מקרוב. 10 נשאר לכדור השני בקשת", shift: [["home10", 83, 40]] }
    ]);
  } },
  { name: "קרן לעמוד הקרוב", info: "3 שלבים, חצי מגרש", make() {
    const h = [[7, 104, 67], [9, 89, 41], [5, 88, 33], [4, 88, 25], [6, 81, 44], [8, 79, 24], [2, 60, 45]];
    const a = [["1", 102.5, 33, 1], [2, 101.5, 40], [5, 95, 37], [4, 95, 29], [3, 95, 21], [6, 88, 50], [9, 70, 34]];
    const m = [...a.map(p => P_("away", ...p)), ...h.map(p => P_("home", ...p))]; m.push(near(m.find(q => q.kind + q.number === "home7"), -2.8, -2.6));
    return script("קרן לעמוד הקרוב", "half", m, [
      { note: "9 רץ לעמוד הקרוב, 5 ו־4 תוקפים את המרכז והעמוד הרחוק", marks: [["PASS", "home7", 98.5, 44, 100, 57], ["RUN", "home9", 98.5, 44, 93, 45], ["RUN", "home5", 99, 32], ["RUN", "home4", 99.5, 25]] },
      { note: "9 מאריך בנגיחה אל העמוד הרחוק", marks: [["PASS", "home9", 101, 30, 99, 38]], shift: [["away5", 97, 40], ["away4", 96, 33]] },
      { note: "5 מסיים. 6 ו־8 שומרים על הקשת, 2 על המתפרצת" }
    ]);
  } },
  { name: "רונדו 4 על 2", info: "4 שלבים, תרגיל חימום", make() {
    const m = [P_("home", 6, 66, 34), P_("home", 8, 76, 24), P_("home", 10, 86, 34), P_("home", 7, 76, 44), P_("away", 4, 72, 35), P_("away", 5, 78, 33),
      ...[[66, 24], [86, 24], [66, 44], [86, 44]].map(p => ({ ...P_("cone", "", ...p) }))]; m.push(near(m[0]));
    return script("רונדו 4 על 2", "half", m, [
      { note: "ריבוע 20 על 20. שתי נגיעות לכל היותר", marks: [["PASS", "home6", 76, 25], ["RUN", "away4", 73, 28]] },
      { note: "8 מחזיר מהר לפני שהלחץ מגיע", marks: [["PASS", "home8", 84.5, 34], ["RUN", "away5", 82, 32]] },
      { note: "10 מוצא את 7 בצד הפנוי", marks: [["PASS", "home10", 76, 43], ["RUN", "away4", 75, 38]] },
      { note: "מי שמאבד את הכדור מתחלף עם מי שבאמצע" }
    ]);
  } }
];

/* ---------- נייחים ----------
   תמיד על השער הימני. def=true: מכבי מגינה. כל שחקן: מספר, x, y, תפקיד, שוער */
const wallAt = (x, y, ball, n, kind, from = 21, gap = 2.2) => { const a = Math.atan2(ball.y * W - y, ball.x * L - x); return Array.from({ length: n }, (_, i) => { const d = (i - (n - 1) / 2) * gap; return P_(kind, from + i, x - Math.sin(a) * d, y + Math.cos(a) * d); }); };
function setPiece(o) {
  const us = o.def ? "away" : "home", them = o.def ? "home" : "away", put = kind => ([n, x, y, role, gk]) => ({ ...P_(kind, n, x, y, gk), role: role || "" });
  const ball = { id: uid(), kind: "ball", number: "", name: "", gk: false, x: o.ball[0] / L, y: o.ball[1] / W };
  const wall = o.wall ? wallAt(o.wall[0], o.wall[1], ball, o.wall[2], them, o.def ? 2 : 21).map((m, i) => ({ ...m, number: String(o.wall[3][i]), size: .7, role: "" })) : [];
  const markers = [...o.d.map(put(them)), ...wall, ...o.a.map(put(us)), ball], b = newBoard(o.name, { markers, marks: [], note: o.note || "" });
  b.view = "third"; b.set = o.def ? "def" : "att"; b.size = .55;
  for (const m of markers) m.x = Math.max(m.x, 71 / L);
  for (const [kind, n, x, y, cx, cy] of o.m || []) {
    const s = kind === "PASS" ? ball : markers.find(m => m.kind === us && m.number === String(n));
    b.steps[0].marks.push({ id: uid(), kind, who: kind === "PASS" ? undefined : s.id, x1: s.x, y1: s.y, x2: x / L, y2: y / W, ...(cx ? { cx: cx / L, cy: cy / W } : {}) });
  }
  for (const [x1, y1, x2, y2] of o.z || []) b.steps[0].marks.unshift({ id: uid(), kind: "ZONE", x1: x1 / L, y1: y1 / W, x2: x2 / L, y2: y2 / W });
  return b;
}
/* היפוך צד: ימין לשמאל, בכל השלבים */
function mirror(b) {
  const f = v => 1 - v;
  for (const s of b.steps) {
    for (const m of s.markers) { m.y = f(m.y); if (m.rot) m.rot = (360 - m.rot) % 360; }
    for (const k of s.marks) { if (k.kind === "LINK") continue; k.y1 = f(k.y1); k.y2 = f(k.y2); if (k.cy != null) k.cy = f(k.cy); if (k.pts) k.pts = k.pts.map(p => [p[0], f(p[1])]); }
  }
  if (b.cam) b.cam.y = f(b.cam.y);
}
const CORNER_D = [[1, 103.4, 33.5, "", 1], [2, 102, 39.5], [5, 97.5, 37], [4, 97.5, 32.5], [3, 98.5, 27], [6, 93, 41], [8, 95, 29.8], [7, 95, 54], [10, 87.5, 45], [9, 68, 34]];
const SETS = [
  { name: "קרן בהתקפה", info: "4 תוקפים, חוסם וכדור שני", ball: [104.6, 67.5], note: "כדור פנימה לעמוד הקרוב. 10 חוסם את השוער, 6 ו־8 על הכדור השני",
    a: [[7, 103.2, 66, "מרים"], [9, 92.5, 37.5, "עמוד קרוב"], [5, 91, 33, "מרכז"], [4, 91.5, 28, "עמוד רחוק"], [10, 101, 34.5, "חוסם"], [11, 96, 60, "קצר"], [6, 84, 41, "כדור שני"], [8, 84, 28, "כדור שני"], [2, 64, 44, "חיפוי"], [3, 64, 26, "חיפוי"]],
    d: CORNER_D, m: [["PASS", 0, 99.5, 39.5, 104, 52], ["RUN", 9, 100, 41], ["RUN", 5, 99.5, 34.5], ["RUN", 4, 100, 27.5]] },
  { name: "קרן בהגנה", info: "הגנה אזורית על השער שלנו", def: true, ball: [104.6, 67.5], note: "ארבעה באזור על קו ה־5, שניים שוברים ריצות, 9 נשאר למתפרצת",
    a: [[7, 103.2, 66], [9, 92.5, 38], [5, 91, 33], [4, 92, 28], [10, 101.5, 35.5], [6, 84, 40], [8, 84, 28], [2, 66, 42], [3, 66, 28]],
    d: [[1, 103.4, 34, "", 1], [2, 103, 39, "עמוד קרוב"], [5, 98.8, 41, "אזור 1"], [4, 98.8, 36.5, "אזור 2"], [6, 98.8, 32, "אזור 3"], [3, 98.8, 27.5, "אזור 4"], [8, 94, 39, "שובר ריצה"], [10, 94, 32.5, "שובר ריצה"], [7, 95.5, 56, "לקצר"], [11, 86, 35, "כדור שני"], [9, 70, 35, "מתפרצת"]],
    z: [[97, 25.5, 101, 43]], m: [["PASS", 0, 99.5, 38, 104, 52]] },
  { name: "בעיטה חופשית מהצד", info: "הרמה לרחבה", ball: [84, 59], note: "7 מרים לשטח שבין השוער להגנה. כולם יוצאים לריצה יחד",
    a: [[7, 82.2, 60.3, "מרים"], [11, 83.5, 56.5, "הטעיה"], [9, 87.5, 40, "עמוד קרוב"], [5, 87.5, 34, "מרכז"], [4, 87.5, 28.5, "עמוד רחוק"], [10, 87.5, 23, "עמוד רחוק"], [6, 78, 36, "כדור שני"], [2, 62, 44, "חיפוי"], [3, 62, 26, "חיפוי"]],
    d: [[1, 102.5, 34, "", 1], [5, 89.5, 38], [4, 89.5, 33], [3, 89.5, 27.5], [6, 89.5, 43], [11, 89.5, 22.5], [9, 70, 34]], wall: [92.2, 55.2, 2, [7, 10]],
    m: [["PASS", 0, 99, 32, 96, 52], ["RUN", 9, 98.5, 38], ["RUN", 5, 99, 33], ["RUN", 4, 99, 27]] },
  { name: "בעיטה חופשית מול השער", info: "חומה של 4 ובעיטה מעליה", ball: [81, 39], note: "11 רץ מעל הכדור, 10 בועט מעל החומה לפינה הקרובה",
    a: [[10, 79, 40.6, "בועט"], [11, 79.6, 36.8, "הטעיה"], [9, 90.5, 45, "ליד החומה"], [5, 90.5, 29.5, "ריבאונד"], [7, 87.5, 51.5, "ריבאונד"], [6, 74, 34, "כדור שני"], [2, 62, 44, "חיפוי"], [3, 62, 26, "חיפוי"]],
    d: [[1, 103.5, 32.3, "", 1], [3, 92, 28.5], [2, 91, 50], [5, 93.3, 46.5], [11, 82, 33]], wall: [90, 37.4, 4, [4, 6, 8, 10]], m: [["PASS", 0, 105, 37.2, 94, 42]] },
  { name: "הגנה על בעיטה חופשית", info: "החומה שלנו והקו", def: true, ball: [81, 39], note: "השוער מסדר את החומה לפי העמוד הקרוב. 11 יוצא לכדור",
    a: [[10, 79, 40.6], [11, 79.6, 36.8], [9, 90.5, 45], [5, 90, 27], [7, 87.5, 51.5], [6, 74, 34]],
    d: [[1, 103.5, 32.3, "", 1], [3, 92, 28.5, "שומר"], [2, 91, 50, "שומר"], [5, 93.3, 46.5, "שומר"], [11, 82, 33, "יוצא לכדור"], [7, 88, 31, "ריבאונד"], [9, 68, 36, "מתפרצת"]], wall: [90, 37.4, 4, [4, 6, 8, 10]], m: [["PASS", 0, 105, 37.2, 94, 42]] },
  { name: "פנדל", info: "סידור לריבאונד", ball: [94, 34], note: "אף אחד לא נכנס לפני הבעיטה. 9 ו־11 ראשונים לריבאונד",
    a: [[10, 88, 32, "בועט"], [9, 87.6, 42.5, "ריבאונד"], [11, 87.6, 25, "ריבאונד"], [7, 87.6, 48.8, "ריבאונד"], [8, 83, 34, "כדור שני"], [5, 68, 38, "חיפוי"], [4, 68, 30, "חיפוי"]],
    d: [[1, 104.6, 34, "", 1], [4, 87.4, 45.6], [5, 87.4, 28.2], [3, 87.4, 21.8], [2, 87.4, 52], [6, 82, 38]], m: [["PASS", 0, 105, 31.2]] },
  { name: "השלכת חוץ ארוכה", info: "נגיחה לעמוד הקרוב", ball: [92, 68], note: "2 משליך לעמוד הקרוב, 5 מאריך, 9 ו־10 מסיימים",
    a: [[2, 92, 67.2, "משליך"], [5, 95, 47, "מאריך"], [9, 93, 37, "מסיים"], [10, 93, 30, "עמוד רחוק"], [7, 86, 57, "קצר"], [8, 84, 38, "כדור שני"], [4, 66, 38, "חיפוי"], [3, 66, 28, "חיפוי"]],
    d: [[1, 103, 35, "", 1], [5, 97, 45], [4, 96, 37.5], [3, 96, 31], [7, 89, 55], [6, 90, 42], [9, 72, 34]], m: [["PASS", 0, 97.5, 46.5, 95, 57], ["RUN", 5, 97.5, 46.5], ["RUN", 9, 100, 36], ["RUN", 10, 100, 29]] }
].map(o => ({ name: o.name, info: o.info, make: () => setPiece(o) }));
