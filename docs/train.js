"use strict";
/* אימונים: לוח מסוג train, שכל שלב בו הוא תרגיל עם שטח, זמן ודגשים משלו. השחקנים עוברים מתרגיל לתרגיל */
const isTrain = b => b.mode === "train";
/* לכל תרגיל מבט וזום משלו. board.view ו־board.cam מפנים לתרגיל הפתוח ולא נשמרים בלוח עצמו */
function wire(b) {
  if (!isTrain(b) || Object.getOwnPropertyDescriptor(b, "view")?.get) return false;
  const d = () => (b.steps[step] || b.steps[0]).drill ||= {};
  Object.defineProperty(b, "view", { configurable: true, enumerable: false, get: () => d().view || "own", set: v => d().view = v });
  Object.defineProperty(b, "cam", { configurable: true, enumerable: false, get: () => d().cam || null, set: v => { if (v) d().cam = v; else delete d().cam; } });
  return true;
}
const viewOf = (b, s) => isTrain(b) ? s.drill?.view || "own" : b.view;
/* בתרגיל מוגדל השחקנים בתמונה הקטנה לא גדלים עם המגרש, כדי שלא יכסו זה את זה */
const drillBig = s => .85 / (s.drill?.cam?.z || 1) ** .65;
const drillName = (s, i) => s.drill?.name || `תרגיל ${i + 1}`;
const mins = b => b.steps.reduce((n, s) => n + (+s.drill?.min || 0), 0);
const drills_ = n => n === 1 ? "תרגיל אחד" : n + " תרגילים";
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const dayOf = v => v ? new Date(v + "T12:00").toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" }) : "";
const planLine = b => [dayOf(b.plan?.date), b.plan?.time, b.plan?.place].filter(Boolean).join(", ");
const trainInfo = b => [drills_(b.steps.length), mins(b) ? mins(b) + " דק׳" : ""].filter(Boolean).join(", ");
const sideOf = m => m.bib ? "joker" : m.kind;
const JOKER = "#F2822B";
const GEAR_NAMES = { cone: ["קונוס", "קונוסים"], disc: ["צלחת", "צלחות"], pole: ["מוט", "מוטות"], dummy: ["בובה", "בובות"], goal: ["שער קטן", "שערים קטנים"], gate: ["שער גדול נייד", "שערים גדולים ניידים"], hurdle: ["משוכה", "משוכות"], ladder: ["סולם", "סולמות"], ring: ["חישוק", "חישוקים"] };
/* כמה צריך להביא: הכמות הגדולה ביותר שמופיעה בתרגיל אחד */
const gearList = b => Object.entries(GEAR_NAMES).map(([k, [one, many]]) => { const n = Math.max(...b.steps.map(s => s.markers.filter(m => m.kind === k).length)); return n ? n === 1 ? one : `${n} ${many}` : ""; }).filter(Boolean);

/* ---------- תרגילים מוכנים ---------- */
const G_ = (kind, x, y, rot = 0) => ({ ...P_(kind, "", x, y), rot });
const Z_ = (x1, y1, x2, y2) => ({ id: uid(), kind: "ZONE", x1: x1 / L, y1: y1 / W, x2: x2 / L, y2: y2 / W, dim: true });
const drillOf = (name, min, area, note, markers, marks = [], view = "own") => ({ markers, marks, note, drill: { name, min, area, view } });
const halfGame = () => ["home", "away"].flatMap(k => formationSpots("4-3-3", "home").map(s => { const d = s.gk ? 2 : (k === "home" ? [10, 23, 36] : [9, 25, 38])[clamp(Math.round((s.x - .17) / .145), 0, 2)], y = s.y * W; return P_(k, String(s.n), k === "home" ? d : 54 - d, k === "home" ? y : W - y + (s.gk ? 0 : 3), s.gk); }));
const DRILLS = [
  { k: "game", make: () => drillOf("משחק על חצי מגרש", 20, "חצי מגרש", "", [...halfGame(), G_("gate", 55, 34), P_("ball", "", 26, 34)]) },
  { k: "rondo", make: () => drillOf("רונדו 4 על 2", 12, "שני ריבועים, 14 על 14", "שתי נגיעות. מי שמאבד נכנס לאמצע", [18, 50].flatMap((y, i) => [P_("home", String(2 + i * 4), 15, y), P_("home", String(3 + i * 4), 22, y - 7), P_("home", String(4 + i * 4), 29, y), P_("home", String(5 + i * 4), 22, y + 7), P_("away", String(2 + i * 2), 21, y - 2.4), P_("away", String(3 + i * 2), 24.5, y + 2.4)]).concat(P_("ball", "", 18, 18), P_("ball", "", 18, 50)), [Z_(15, 11, 29, 25), Z_(15, 43, 29, 57)]) },
  { k: "keep", make: () => drillOf("שמירה על הכדור 8 על 8", 15, "36 על 32 מטר", "שש מסירות רצופות הן נקודה", [...[[14, 20], [14, 48], [22, 34], [28, 21], [28, 47], [36, 34], [42, 22], [42, 46]].map(([x, y], i) => P_("home", String(i + 2), x, y)), ...[[17, 27], [18, 41], [25, 28], [25, 41], [32, 26], [32, 42], [39, 29], [39, 39]].map(([x, y], i) => P_("away", String(i + 2), x, y)), P_("ball", "", 21, 35)], [Z_(10, 18, 46, 50)]) },
  { k: "mini", make: () => drillOf("משחקון 4 על 4, ארבעה שערים", 16, "30 על 24 מטר", "ארבעה סבבים של שלוש דקות", [...[[16, 34], [22, 26], [22, 42], [27, 34]].map(([x, y], i) => P_("home", String(i + 2), x, y)), ...[[38, 34], [33, 26], [33, 42], [30, 37]].map(([x, y], i) => P_("away", String(i + 2), x, y)), G_("goal", 11, 27, 180), G_("goal", 11, 41, 180), G_("goal", 43, 27), G_("goal", 43, 41), P_("ball", "", 19, 33)], [Z_(12, 22, 42, 46)]) },
  { k: "finish", make: () => { const m = [P_("away", "1", 1.5, 34, 1), P_("home", "9", 26, 34), P_("home", "7", 27, 54), P_("home", "11", 27, 14), P_("home", "8", 36, 34), P_("ball", "", 34.5, 36), G_("dummy", 19, 30), G_("dummy", 19, 38), G_("cone", 27, 57), G_("cone", 27, 11)], w = n => m.find(q => q.kind === "home" && q.number === n), k = (kind, who, x1, y1, x2, y2) => ({ id: uid(), kind, ...(who ? { who } : {}), x1: x1 / L, y1: y1 / W, x2: x2 / L, y2: y2 / W });
    return drillOf("סיומות מהאגף", 15, "רחבה ואגפים", "כניסה לרחבה בזמן, סיום בנגיעה אחת", m, [k("PASS", null, 36, 34, 15, 56), k("RUN", w("7").id, 27, 54, 13, 57), k("PASS", null, 13, 57, 9, 34), k("RUN", w("9").id, 26, 34, 9, 33), k("RUN", w("11").id, 27, 14, 9, 26)]); } },
  { k: "shape", make: () => drillOf("עבודה טקטית 11 על 11", 20, "מגרש מלא", "", [...formationMarkers("4-3-3", "home"), ...formationMarkers("4-4-2", "away"), P_("ball", "", 30, 34)], [], "full") }
];
/* התאמת תרגיל לשחקנים שכבר באימון: כל אחד מקבל מקום, קודם לפי המספר. מי שנשאר בלי מקום מחכה מחוץ לקו */
function fitDrill(src, roster) {
  const s = clone(src), swap = {}, out = s.markers.filter(m => !isPlayer(m)).map(m => { const id = uid(); swap[m.id] = id; return { ...m, id }; });
  for (const kind of ["home", "away"]) {
    const spots = s.markers.filter(m => m.kind === kind), free = roster.filter(m => m.kind === kind), put = (m, q) => { spots.splice(spots.indexOf(q), 1); free.splice(free.indexOf(m), 1); swap[q.id] = m.id; const { go, role, ...rest } = m; if (rest.lent) { delete rest.bib; delete rest.lent; } if (q.bib && !rest.bib) { rest.bib = q.bib; rest.lent = true; } out.push({ ...rest, x: q.x, y: q.y }); };
    for (const f of [(m, q) => q.pid && m.pid === q.pid, (m, q) => m.gk && q.gk, (m, q) => m.bib && !m.lent && q.bib, (m, q) => m.number === q.number && m.gk === q.gk, (m, q) => !m.gk && !q.gk]) for (const q of [...spots]) { const m = free.find(m => f(m, q)); if (m) put(m, q); }
    if (!roster.some(m => m.pid)) for (const q of spots) { const id = uid(); swap[q.id] = id; const { pid, name, nick, photo, ...rest } = q; out.push({ ...rest, name: "", id }); }
    free.forEach((m, i) => { const { go, role, ...rest } = m; if (rest.lent) { delete rest.bib; delete rest.lent; } out.push({ ...rest, x: (3 + i % 11 * 5.4) / L, y: (kind === "home" ? -5.5 - 5 * Math.floor(i / 11) : W + 5.5 + 5 * Math.floor(i / 11)) / W }); });
  }
  return { ...s, markers: out, marks: s.marks.filter(k => !k.who || swap[k.who]).map(k => ({ ...k, id: uid(), ...(k.who ? { who: swap[k.who] } : {}), ...(k.ids ? { ids: k.ids.map(i => swap[i]).filter(Boolean) } : {}) })) };
}
const playersOnly = s => ({ note: "", markers: s.markers.filter(m => isPlayer(m)).map(({ go, role, glow, trail, lent, ...m }) => { if (lent) delete m.bib; return m; }), marks: [], drill: { name: "", min: 15, area: "", view: s.drill?.view || "own" } });
const lastTraining = () => boards.filter(b => isTrain(b) && !b.ro).sort((a, b) => (b.plan?.date || "").localeCompare(a.plan?.date || "") || b.updated - a.updated)[0];
function trainStart(k) {
  const old = lastTraining(), b = newBoard("אימון " + new Date().toLocaleDateString("he-IL", { day: "numeric", month: "numeric" }));
  b.mode = "train"; b.size = .62; b.plan = { date: today() };
  b.home = { name: "כחולים", color: "#1B3FD0", second: "#FFFFFF", kit: "plain" }; b.away = { name: "ירוקים", color: "#0B5A2A", second: "#16181D", kit: "hoops" };
  if (k === "tlast" && old) { b.home = clone(old.home); b.away = clone(old.away); b.size = old.size || b.size; b.steps = [playersOnly(old.steps[0])]; b.steps[0].drill.name = "חימום"; if (old.plan?.place) b.plan.place = old.plan.place; if (old.plan?.time) b.plan.time = old.plan.time; }
  else if (k === "tfull") b.steps = ["rondo", "keep", "finish", "game"].map((q, i, all) => DRILLS.find(d => d.k === q).make());
  else b.steps = [DRILLS[0].make()];
  if (k === "tfull") { const all = b.steps[3].markers.filter(isPlayer); b.steps = b.steps.map(s => fitDrill(s, all)); }
  return b;
}
const trainStarts = () => [...(lastTraining() ? [["tlast", "כמו האימון האחרון", "אותם שחקנים וקבוצות, בלי הציוד והחצים"]] : []), ["tnew", "אימון חדש", "שתי קבוצות, תרגיל ראשון"], ["tfull", "אימון לדוגמה", "ארבעה תרגילים, 62 דקות"]];

/* ---------- הנגשת החצים: תרגיל נע לפי הסדר שבו ציירו ---------- */
function chain(s) {
  const goes = k => ["RUN", "PASS", "DRIBBLE"].includes(k.kind), withBall = k => k.kind !== "RUN", rest = s.marks.filter(k => !goes(k)), parts = [];
  for (const k of s.marks.filter(goes)) { const p = parts.at(-1); if (!p || (withBall(k) && p.some(withBall)) || (k.who && !k.kind.startsWith("P") && p.some(q => q.who === k.who))) parts.push([k]); else p.push(k); }
  const steps = []; let at = { ...clone(s), marks: rest };
  for (const p of parts) {
    const marks = p.map(k => {
      const from = { x: k.x1, y: k.y1 }, near = (l, max) => l.map(m => [metres(m, from), m]).filter(q => q[0] < max).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (k.kind !== "PASS") { const who = at.markers.find(m => m.id === k.who) || near(at.markers.filter(isPlayer), 6); return { ...k, who: who?.id }; }
      const ball = near(at.markers.filter(m => m.kind === "ball"), 10); if (!ball) return k;
      at.markers = [ball, ...at.markers.filter(m => m !== ball)]; return metres(ball, from) < 4.5 ? k : { ...k, x1: ball.x, y1: ball.y };
    });
    const now = { ...at, marks: [...rest, ...marks] }; steps.push(now); at = { ...advance(now), marks: rest, note: s.note };
  }
  return [...steps, at];
}
const canRun = s => s.marks.some(k => ["RUN", "PASS", "DRIBBLE"].includes(k.kind));
/* מה מתנגן: בלוח רגיל כל השלבים, באימון התרגיל הפתוח */
const reelOf = () => isTrain(board) ? { ...board, steps: chain(cur()), hold: 0 } : board;
const reel = () => playing?.reel || board;

/* ---------- חלוניות ---------- */
const teamName = k => k === "joker" ? "ג׳וקר" : board[k].name;
const SIDES = () => [["home", board.home.color], ["away", board.away.color], ["joker", JOKER]];
const groupSheet = () => {
  const here = new Map(cur().markers.filter(isPlayer).map(m => [inSquad(m), m])), count = k => cur().markers.filter(m => isPlayer(m) && sideOf(m) === k).length;
  return ["מי באימון", `<div class="seg">${["home", "away"].map(k => `<button data-act="team" data-k="${k}">${esc(board[k].name)}, ${count(k)}</button>`).join("")}</div><p style="margin-top:10px">לחיצה על קבוצה משנה צבע, שם ומערך.${count("joker") ? ` ג׳וקרים: ${count("joker")}.` : ""}</p>
  ${squad.length ? `<div class="hist"><button data-act="assignAll">חלוקת כל הזמינים</button><button data-act="fitList">מי זמין, ${squad.filter(p => !outHere(p)).length} מתוך ${squad.length}</button></div><h3>חלוקה מהסגל</h3><p>השינוי חל מהתרגיל הזה והלאה.</p>${pickBar()}${pickList(squad.filter(p => !outHere(p) || here.has(p)), p => { const m = here.get(p), on = m ? sideOf(m) : ""; return `<li ${seekOf(p)}>${avatar(p)}<span>${esc(p.nick || p.name)}${tagOf(p)}${outHere(p) ? `<small class="warn">${esc(p.out)}</small>` : ""}</span><div class="sides">${SIDES().map(([k, c]) => `<button data-act="assign" data-k="${esc(p.id)}" data-v="${k}" class="${on === k ? "on" : ""}" style="--c:${esc(c)}" aria-pressed="${on === k}" aria-label="${esc(p.name)}, ${esc(teamName(k))}"></button>`).join("")}</div></li>`; }, "roster")}
    <p>לחיצה נוספת על אותו צבע מוציאה את השחקן מהאימון.</p>${outList(squad.filter(p => outHere(p) && !here.has(p)))}` : `<p>כדי לחלק לקבוצות צריך קודם סגל.</p><button class="go" data-act="team" data-k="squad">לסגל</button>`}`, () => { drawAvatars(); wirePick(); }];
};
/* באיזה מספר השחקן שיחק באימון קודם, כדי לשבץ אותו שוב באותה עמדה */
const oldNumber = p => { for (const b of [board, ...boards.filter(b => isTrain(b)).sort((a, b) => b.updated - a.updated)]) for (const s of b.steps) { const m = s.markers.find(m => m.pid === p.id); if (m?.number) return m.number; } return ""; };
function assign(pid, side) {
  const p = squad.find(p => p.id === pid), m = cur().markers.find(m => isPlayer(m) && inSquad(m) === p), kind = side === "away" ? "away" : "home";
  if (m && sideOf(m) === side) { onward(s => { s.markers = s.markers.filter(q => q.id !== m.id); s.marks = s.marks.filter(k => k.who !== m.id); }); return; }
  if (m) { setSide(m.id, side); return; }
  const n = oldNumber(p), empty = side === "joker" ? [] : cur().markers.filter(q => q.kind === kind && !q.bib && !q.pid && !q.name && q.gk === !!p.gk), spot = empty.find(q => q.number === n) || (n && empty.length ? empty.at(-1) : empty[0]);
  if (spot) { eachMarker(spot.id, q => enter(q, p), step); return; }
  const taken = new Set(cur().markers.filter(q => q.kind === kind).map(q => q.number)); let next = 12; while (taken.has(String(next))) next++;
  const used = cur().markers.filter(q => isPlayer(q) && (q.y < 0 || q.y > 1)).length, made = { id: uid(), kind, pid: p.id, number: n || p.number || String(next), name: p.name, ...(p.nick ? { nick: p.nick } : {}), ...(side === "joker" ? { bib: JOKER } : {}), gk: !!p.gk, x: (3 + used % 11 * 5.4) / L, y: (kind === "home" ? -5 : W + 5) / W };
  onward(s => s.markers.push({ ...made }));
}
const setSide = (id, side) => eachMarker(id, m => { m.kind = side === "away" ? "away" : "home"; delete m.lent; if (side === "joker") m.bib = JOKER; else delete m.bib; }, step);
const sideSheet = () => { const m = marker(selected); return [m.nick || m.name || `שחקן ${m.number}`, `<p>לאיזו קבוצה, מהתרגיל הזה והלאה?</p>${SIDES().map(([k, c]) => `<button class="row" data-act="sideTo" data-k="${k}"><i style="background:${esc(c)}"></i><span>${esc(teamName(k))}${sideOf(m) === k ? "<small>כאן עכשיו</small>" : ""}</span></button>`).join("")}`]; };
function tradePlaces(id, p) {
  const a = marker(id), b = cur().markers.find(m => isPlayer(m) && inSquad(m) === p), who = m => { const { pid, name, nick, photo, number } = m; return { pid, name, nick, photo, ...(isTrain(board) ? {} : { number }) }; }, A = who(a), B = who(b);
  const wear = (id, w) => eachMarker(id, m => { for (const k in w) if (w[k] === undefined) delete m[k]; else m[k] = w[k]; }, step); wear(a.id, B); wear(b.id, A);
}
const drillFields = s => `<div class="f"><label>שם התרגיל<input type="text" data-d="name" maxlength="40" placeholder="למשל: רונדו" value="${esc(s.drill?.name || "")}"></label><label class="num">דקות<input type="text" inputmode="numeric" data-d="min" maxlength="3" value="${esc(s.drill?.min || "")}"></label></div>
  <div class="f"><label>שטח<input type="text" data-d="area" maxlength="40" placeholder="למשל: 30 על 20 מטר" value="${esc(s.drill?.area || "")}"></label></div><label class="lab">דגשים וחוקים<textarea data-d="note" maxlength="240" placeholder="מה חשוב בתרגיל הזה?">${esc(s.note)}</textarea></label>`;
/* שמירה של שדה בצד לא בונה את הצד מחדש, כדי שהמעבר לשדה הבא לא יאבד */
let calm = false;
function wireDrill(el, i = step) {
  el.querySelectorAll("[data-d]").forEach(q => q.onchange = () => { const s = board.steps[i], k = q.dataset.d, v = k === "min" ? Math.min(240, +q.value.replace(/\D/g, "") || 0) : q.value.trim(); if (!s) return; if (k === "note") s.note = v; else { s.drill ||= {}; if (v) s.drill[k] = v; else delete s.drill[k]; } calm = el === $("side"); commit(); calm = false; });
}
const drillSheet = () => [`תרגיל ${step + 1}`, `${drillFields(cur())}<button class="go" data-act="close">סיום</button>${libOf(cur()) ? libText(libOf(cur())) : ""}<h3>פעולות</h3>${rows([["dupStep", "שכפול התרגיל", "עם הציוד והחצים", "copy"], ...(step ? [["stepBack", "הקדמה במקום אחד", "", "next"]] : []), ...(step < board.steps.length - 1 ? [["stepFwd", "דחייה במקום אחד", "", "prev"]] : []), ["drillAnim", "פתיחה כאנימציה", "לוח נפרד, לפי החצים", "play"], ...(board.steps.length > 1 ? [["delStep", "מחיקת התרגיל", "", "erase"]] : [])])}`, () => wireDrill($("body"))];
const planSheet = () => { const p = board.plan || {}, gear = gearList(board); return ["האימון", `<form data-act="savePlan"><div class="f"><label>שם<input type="text" id="t-title" maxlength="60" value="${esc(board.title)}"></label></div><div class="f"><label>נושא<input type="text" id="t-topic" maxlength="60" placeholder="למשל: יציאה מלחץ" value="${esc(p.topic || "")}"></label></div><div class="f"><label>תאריך<input type="date" id="t-date" value="${esc(p.date || "")}"></label><label>שעה<input type="time" id="t-time" value="${esc(p.time || "")}"></label></div><div class="f"><label>מגרש<input type="text" id="t-place" maxlength="30" value="${esc(p.place || "")}"></label></div><button class="go">שמירה</button></form>
  <h3>${esc(trainInfo(board))}</h3>${rows(board.steps.map((s, i) => ["toDrill", drillName(s, i), [s.drill?.min ? s.drill.min + " דקות" : "", s.drill?.area].filter(Boolean).join(", "), null, i]))}${gear.length ? `<h3>ציוד להביא</h3><p>${esc(gear.join(", "))}</p>` : ""}`]; };
/* מאגר: תרגילים מוכנים, תרגילים מאימונים קודמים ולוחות שמורים */
let bank = [];
const bankSheet = () => {
  const mine = boards.filter(b => !b.ro && b.id !== board.id).sort((a, b) => b.updated - a.updated).flatMap(b => isTrain(b) ? b.steps.map((s, i) => ({ t: drillName(s, i), i: b.title, b, s })) : b.mode === "lineup" ? [] : [{ t: b.title, i: MODES[kindOf(b)], b, s: b.steps[0] }]).slice(0, 80);
  bank = [...DRILLS.map(d => { const s = d.make(); return { t: s.drill.name, i: s.drill.area, b: board, s }; }), ...mine];
  const card = (q, i) => `<button data-act="takeDrill" data-k="${i}"><canvas data-bank="${i}"></canvas>${esc(q.t)}<small>${esc(q.i)}</small></button>`;
  return ["תרגיל נוסף", `${rows([["lib", "מאגר תרגילים", `${LIB.length} תרגילים עם דגשים למאמן, גם מהעולם`, "list"], ["cleanDrill", "רק השחקנים", "אותם מקומות, בלי ציוד וחצים", "team"], ["dupStep", "המשך מהתרגיל הזה", "הכול עובר, ומשנים מה שצריך", "copy"]])}
  <h3>תרגילים מוכנים</h3><div class="pics four bank">${bank.slice(0, DRILLS.length).map(card).join("")}</div>${mine.length ? `<h3>מהלוחות והאימונים שלי</h3>${mine.length > 8 ? `<input type="search" id="b-find" placeholder="חיפוש לפי שם" aria-label="חיפוש תרגיל" autocomplete="off">` : ""}<div class="pics four bank" id="b-mine">${mine.map((q, i) => card(q, i + DRILLS.length)).join("")}</div>` : ""}<p style="margin-top:14px">השחקנים שלך נכנסים לתרגיל לבד. מי שאין לו מקום מחכה מחוץ לקו.</p>`,
  () => { shots.disconnect(); $("body").querySelectorAll("[data-bank]").forEach(c => { const q = bank[c.dataset.bank]; c._shot = [{ ...q.b, view: viewOf(q.b, q.s), steps: [q.s] }, 0]; shots.observe(c); });
    if ($("b-find")) $("b-find").oninput = e => { const v = e.target.value.trim(); [...$("b-mine").children].forEach((el, i) => el.hidden = !(mine[i].t + " " + mine[i].i).includes(v)); }; }];
};
function addDrill(s) {
  if (board.steps.length >= 30) return toast("אפשר עד 30 תרגילים באימון");
  board.steps.splice(++step, 0, s); selected = null; tool = "move"; closeSheet(); commit(); showStep();
}
const trainSide = () => `<div class="cap"><h2>תרגיל ${step + 1} מתוך ${board.steps.length}</h2></div>${drillFields(cur())}
  <div class="hist"><button data-act="dupStep">שכפול</button><button data-act="stepBack" ${step ? "" : "disabled"}>הקדמה</button><button data-act="stepFwd" ${step < board.steps.length - 1 ? "" : "disabled"}>דחייה</button><button data-act="delStep" ${board.steps.length > 1 ? "" : "disabled"} style="color:var(--red)">מחיקה</button></div>${libOf(cur()) ? libText(libOf(cur())) : ""}`;

/* ---------- דף אימון להדפסה ---------- */
function drawPlan(b) {
  const PW = 1240, PH = 1754, M = 64, pages = [], F = (w, z) => `${w} ${z}px "Plex Hebrew", sans-serif`; let c, y;
  const page = () => { const e = document.createElement("canvas"); e.width = PW; e.height = PH; c = e.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, PW, PH); c.direction = "rtl"; c.textAlign = "right"; pages.push(e); y = M; };
  const text = (t, x, z, w, color, max, lines = 9) => { c.font = F(w, z); c.fillStyle = color; for (const l of wrapAll(c, t, max, F(w, z)).slice(0, lines)) { y += z * 1.32; c.fillText(l, x, y); } };
  page(); const X = PW - M, all = PW - 2 * M, top = y;
  if (crest) { const k = Math.min(110 / crest.naturalWidth, 110 / crest.naturalHeight); c.drawImage(crest, M, top, crest.naturalWidth * k, crest.naturalHeight * k); }
  text(b.title, X, 50, 500, "#06281B", all - 140, 1); const line = [prefs.club, prefs.team, planLine(b)].filter(Boolean).join(", "); text(line, X, 25, 400, "#3F5B50", all - 140, 2); if (b.plan?.topic) text("נושא: " + b.plan.topic, X, 27, 500, "#06281B", all - 140, 2);
  y = Math.max(y + 14, top + 120); c.fillStyle = "#1B5540"; c.fillRect(M, y, all, 3); y += 12;
  text(trainInfo(b) + (gearList(b).length ? ". ציוד: " + gearList(b).join(", ") : ""), X, 24, 500, "#06281B", all, 3);
  const team = k => b.steps[0].markers.filter(m => isPlayer(m) && sideOf(m) === k && (m.nick || m.name)).map(m => m.nick || m.name);
  for (const k of ["home", "away", "joker"]) { const t = team(k); if (t.length) text(`${k === "joker" ? "ג׳וקרים" : b[k].name} (${t.length}): ${t.join(", ")}`, X, 23, 400, "#1F3A30", all, 3); }
  y += 26; const BH = 404, IW = 560;
  b.steps.forEach((s, i) => {
    if (y + BH > PH - 40) page();
    const y0 = y, e = document.createElement("canvas"); e.width = IW * 2; e.height = (BH - 24) * 2; const x = e.getContext("2d"); x.scale(2, 2); const view = viewOf(b, s);
    drawBoard(x, IW, BH - 24, b, s, { look: "paper", token: prefs.token, tilt: prefs.tilt, names: true, plate: prefs.plate, dash: prefs.dash, view, cam: s.drill?.cam, vertical: view === "own", roomy: true, big: (b.size || 1) * 1.1, unit: 7.5 });
    c.drawImage(e, M, y0, IW, BH - 24); c.strokeStyle = "#C9D8D0"; c.lineWidth = 2; c.strokeRect(M, y0, IW, BH - 24);
    const max = all - IW - 34; y = y0 - 8; text(`${i + 1}. ${drillName(s, i)}`, X, 32, 500, "#06281B", max, 2); const sub = [s.drill?.min ? s.drill.min + " דקות" : "", s.drill?.area].filter(Boolean).join(", "); if (sub) text(sub, X, 24, 500, "#1B6B45", max, 2); if (s.note) { y += 8; text(s.note, X, 25, 400, "#1F3A30", max, 7); } if (libOf(s)) { y += 6; for (const t of libOf(s).points) text("– " + t, X, 23, 400, "#3F5B50", max, 2); }
    y = y0 + BH;
  });
  pages.forEach((p, i) => { const q = p.getContext("2d"); q.direction = "rtl"; q.textAlign = "center"; q.font = F(400, 18); q.fillStyle = "#6B8278"; if (pages.length > 1) q.fillText(`${i + 1} מתוך ${pages.length}`, PW / 2, PH - 16); });
  return pages;
}
/* קובץ PDF פשוט: כל עמוד הוא תמונה בגודל A4 */
async function toPdf(pages) {
  const enc = new TextEncoder(), parts = [], at = []; let size = 0; const push = d => { const u = typeof d === "string" ? enc.encode(d) : d; parts.push(u); size += u.length; }, obj = (n, f) => { at[n] = size; push(`${n} 0 obj\n`); f(); push("\nendobj\n"); };
  push("%PDF-1.4\n"); obj(1, () => push("<</Type/Catalog/Pages 2 0 R>>")); obj(2, () => push(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`));
  for (const [i, p] of pages.entries()) {
    const n = 3 + i * 3, jpg = new Uint8Array(await (await new Promise(r => p.toBlob(r, "image/jpeg", .9))).arrayBuffer()), draw = "q 595 0 0 842 0 0 cm /I Do Q";
    obj(n, () => push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { push(`<</Type/XObject/Subtype/Image/Width ${p.width}/Height ${p.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`); push(jpg); push("\nendstream"); });
    obj(n + 2, () => push(`<</Length ${draw.length}>>stream\n${draw}\nendstream`));
  }
  const n = 3 + pages.length * 3, start = size; push(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) push(String(at[i]).padStart(10, "0") + " 00000 n \n"); push(`trailer<</Size ${n}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
async function exportPlan() {
  const pages = drawPlan(board);
  if (native) { for (const p of pages) native.shareImage(p.toDataURL("image/png").split(",")[1], fileName("png")); closeSheet(); return; }
  await deliver(await toPdf(pages), fileName("pdf"));
}
/* כל התרגילים כתמונות נפרדות, לשליחה בוואטסאפ */
async function exportDrills() {
  const was = step, files = [], [w, h] = shareTall ? [1080, 1920] : [1920, 1080];
  for (let i = 0; i < board.steps.length; i++) { step = i; const c = document.createElement("canvas"); c.width = w; c.height = h; poster(c.getContext("2d"), w, h, cur()); files.push(new File([await new Promise(r => c.toBlob(r, "image/jpeg", .92))], `${i + 1} ${drillName(cur(), i).replace(/[^\p{L}\p{N} _-]/gu, "")}.jpg`, { type: "image/jpeg" })); }
  step = was; render();
  if (!window.claude && !ios && !native && matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); } catch (e) { if (e.name !== "AbortError") toast("השיתוף לא נפתח. אפשר לשלוח תרגיל אחד בכל פעם"); } return; }
  for (const f of files) { if (native) native.shareImage(await base64(f), f.name); else if (await deliver(f, f.name) === false) break; await new Promise(r => setTimeout(r, 350)); }
}
const trainActs = {
  assign(k, v) { assign(k, v); commit(); refreshSheet(); }, side: () => sheet(sideSheet), sideTo(k) { setSide(selected, k); closeSheet(); commit(); },
  drill: () => sheet(drillSheet), plan: () => sheet(planSheet), groups: () => sheet(groupSheet), bank: () => sheet(bankSheet), toDrill(k) { closeSheet(); step = lastStep = +k; selected = null; render(); showStep(); },
  savePlan() { const v = i => $("t-" + i).value.trim(); board.title = v("title") || "אימון"; board.plan = { topic: v("topic"), date: v("date"), time: v("time"), place: v("place") }; closeSheet(); commit(); },
  cleanDrill() { addDrill(playersOnly(cur())); }, takeDrill(k) { const q = bank[k], s = fitDrill(q.s, cur().markers.filter(isPlayer)); s.drill = { ...(q.s.drill || { name: q.t, view: viewOf(q.b, q.s) }) }; delete s.pace; addDrill(s); },
  drillAnim() { const b = copyBoard(board), s = cur(), v = viewOf(board, s); b.mode = "anim"; b.title = drillName(s, step); b.view = v; b.hold = 0; delete b.plan; const out = new Set(s.markers.filter(m => isPlayer(m) && (m.y < 0 || m.y > 1)).map(m => m.id)); b.steps = chain(s).map(({ drill, ...q }) => clone({ ...q, markers: q.markers.filter(m => !out.has(m.id)) })); closeSheet(); open(b, true); toast("נפתחה אנימציה נפרדת. האימון לא השתנה"); },
  planFile: exportPlan, drillFiles: exportDrills, dim() { const k = mark(selected), on = !k.dim, set = q => { if (on) q.dim = true; else delete q.dim; }; if (k.kind === "LINK") linkEach(k.id, set); else set(k); commit(); }
};
