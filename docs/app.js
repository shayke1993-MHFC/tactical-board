"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* ---------- אחסון: האפליקציה באנדרואיד, או הדפדפן ---------- */
const native = window.Android;
/* האפליקציה של אפל: אותו דף, עם חלון שיתוף, מסך דולק וצבע שורת המצב */
const ios = window.webkit?.messageHandlers?.app, tell = (act, on) => ios?.postMessage({ act, on }).catch(() => {});
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); });
/* הסגל, תמונותיו והסמל משותפים לכל מי שנכנס במכשיר לא מחובר */
const inSpace = k => LOCAL && ["v3_squad", "v3_photos", "v3_crest"].includes(k) ? k : space + k;
const store = { get: k => raw.get(inSpace(k)), set: (k, v) => leaving || raw.set(inSpace(k), v) };
const prefs = { look: "grass", orient: "auto", token: "magnet", tilt: false, names: true, photos: true, face: "cut", size: 1, club: "מכבי חיפה", team: "", ghost: true, speed: "normal", plate: false, mine: null, me: null, dash: "run", ...store.get("v3_prefs") };
let squad = store.get("v3_squad") || [];
let boards = [];
(function load() {
  const saved = store.get("v3_boards");
  if (saved && saved.length) { boards = saved.map(readBoard); return; }
  /* מעבר חד־פעמי מגרסה 2. הנתונים הישנים נשארים במקומם */
  const old = cloud.session ? [] : [store.get("current"), ...(store.get("library") || [])].filter(Boolean);
  const seen = new Set();
  for (const o of old) try { if (!seen.has(o.id)) { seen.add(o.id); boards.push(readBoard(o)); } } catch { /* לוח פגום, מדלגים */ }
  if (!boards.length) { boards = [PLAYS[0].make()]; store.set("v3_demo", { id: boards[0].id, sig: signature(boards[0]) }); }
})();
/* תמונות שחקנים נשמרות בנפרד מהלוחות, כדי שהלוחות והביטול יישארו קלים */
const photos = store.get("v3_photos") || {}, faces = {};
if (!LOCAL || crew().length < 2) { const used = new Set([...squad, ...[...boards, ...[store.get("v3_draft")].filter(d => d?.steps)].flatMap(b => b.steps.flatMap(s => s.markers))].map(p => p.photo)); for (const id in photos) if (!used.has(id)) delete photos[id]; }
const inSquad = m => m.kind === "home" ? squad.find(p => p.id === m.pid) || (m.name && (squad.find(p => p.number === m.number && p.name === m.name) || (m.pid && squad.find(p => p.name === m.name)))) || null : m.kind === "away" && m.pid ? squad.find(p => p.id === m.pid) || null : null;
const photoId = m => m.photo || inSquad(m)?.photo || null;
let crest = null;
function loadCrest() { const src = store.get("v3_crest"); crest = null; if (src) { const i = new Image(); i.onload = () => { crest = i; facesReady(); if (!lobbyOpen()) render(); }; i.src = src; } }
/* מסיר רקע אחיד: מתפשטים מהשוליים פנימה כל עוד הצבע דומה לפינות */
function dropBackdrop(x, P, N) {
  const im = x.getImageData(P, P, N, N), d = im.data, at = (i, j) => (j * N + i) * 4, A = at(3, 3), B = at(N - 4, 3), far = (p, q) => Math.hypot(d[p] - d[q], d[p + 1] - d[q + 1], d[p + 2] - d[q + 2]);
  if (far(A, B) > 34) return false;
  const bg = [0, 1, 2].map(i => (d[A + i] + d[B + i]) / 2), like = p => Math.hypot(d[p] - bg[0], d[p + 1] - bg[1], d[p + 2] - bg[2]) < 36, out = new Uint8Array(N * N), todo = [];
  const add = (i, j) => { const k = j * N + i; if (i >= 0 && j >= 0 && i < N && j < N && !out[k] && like(k * 4)) { out[k] = 1; todo.push(k); } };
  for (let i = 0; i < N; i++) { add(i, 0); add(0, i); add(N - 1, i); }
  let n = 0; while (todo.length) { const k = todo.pop(), i = k % N, j = (k - i) / N; n++; add(i + 1, j); add(i - 1, j); add(i, j + 1); add(i, j - 1); }
  if (n < N * N * .1 || n > N * N * .85) return false;
  /* קצה רך, ופיקסל אחד פנימה כדי שלא יישאר שובל מהרקע */
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let sum = 0, c = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const q = i + a, w = j + b; if (q >= 0 && w >= 0 && q < N && w < N) { c++; sum += 1 - out[w * N + q]; } } const p = at(i, j), v = clamp((sum / c - .7) / .27, 0, 1); d[p + 3] *= v;
    /* בקצה הצבע עדיין מעורבב ברקע הבהיר, אז מחסירים אותו. בלי זה נשאר קו לבן סביב הראש */
    if (sum < c && v) for (let q = 0; q < 3; q++) d[p + q] = clamp((d[p + q] - bg[q] * (1 - (.55 + .45 * v))) / (.55 + .45 * v), 0, 255); }
  x.putImageData(im, P, P); return true;
}
/* גוזרים סביב הדמות: צללית לבנה דקה כמו מדבקה. ברקע מורכב נשארת התמונה עצמה */
const stickers = new WeakMap();
function sticker(img) {
  if (stickers.has(img)) return stickers.get(img);
  const N = 256, P = 10, make = () => { const c = document.createElement("canvas"); c.width = c.height = N + P * 2; return c; }, a = make(), x = a.getContext("2d", { willReadFrequently: true });
  x.beginPath(); x.roundRect(P, P - 60, N, N + 60, [0, 0, 84, 84]); x.clip(); x.drawImage(img, P, P, N, N);
  const corner = (i, j) => x.getImageData(i, j, 1, 1).data, clear = [[P + 4, P + 4], [P + N - 5, P + 4]].every(([i, j]) => corner(i, j)[3] < 60) || dropBackdrop(x, P, N);
  const out = make(), z = out.getContext("2d"), mask = make(), y = mask.getContext("2d");
  if (clear) {
    y.drawImage(a, 0, 0); y.globalCompositeOperation = "source-in"; y.fillStyle = "#fff"; y.fillRect(0, 0, 300, 300);
    for (let i = 0; i < 20; i++) z.drawImage(mask, Math.cos(i * Math.PI / 10) * 2.6, Math.sin(i * Math.PI / 10) * 2.6);
    z.drawImage(a, 0, 0);
    /* גרסה לשער: בלי קו, ונעלמת בעדינות למטה */
    y.globalCompositeOperation = "source-over"; y.clearRect(0, 0, 300, 300); y.drawImage(a, 0, 0); y.globalCompositeOperation = "destination-out"; const f = y.createLinearGradient(0, N * .72, 0, N + P); f.addColorStop(0, "rgba(0,0,0,0)"); f.addColorStop(1, "#000"); y.fillStyle = f; y.fillRect(0, 0, 300, 300); out.soft = mask; out.whole = a;
  } else { /* רקע מורכב: התמונה עצמה, מלבן עם פינות רכות */
    z.beginPath(); z.roundRect(P + 14, P, N - 28, N, 26); z.save(); z.clip(); z.drawImage(img, P, P, N, N); z.restore(); z.strokeStyle = "#fff"; z.lineWidth = 5; z.stroke();
  }
  stickers.set(img, out); return out;
}
cutOut = img => prefs.face === "cut" ? sticker(img) : null;
photoOf = m => {
  if (!prefs.photos) return null;
  const id = photoId(m); if (!id) return null;
  return photoOfId(id);
};
const photoOfId = id => {
  const src = id && photos[id]; if (!src) return null;
  if (!faces[id]) { faces[id] = new Image(); faces[id].onload = () => { clearTimeout(photoOf.t); photoOf.t = setTimeout(facesReady, 30); }; faces[id].src = src; }
  return faces[id].complete && faces[id].naturalWidth ? faces[id] : null;
};
/* עובדים תמיד על עותק. הלוח השמור משתנה רק כשלוחצים שמירה.
   שינויים שלא נשמרו נרשמים בצד במכשיר, כדי שסגירה פתאומית לא תמחק עבודה. base הוא התוכן כמו שנשמר או נפתח */
const twin = b => JSON.parse(JSON.stringify(b));
const core = () => { const { updated, cam, by, to, dir, ...r } = board; return JSON.stringify(r); };
let board = twin(boards.find(b => b.id === prefs.open) || boards[0]), base = core(), clash = false;
{ const d = store.get("v3_draft"); if (d) try { board = readBoard(d); base = ""; } catch { /* טיוטה פגומה */ } }
const stored = () => boards.find(b => b.id === board.id);
const touched = () => !board.ro && core() !== base;
const isDraft = () => !board.ro && (!stored() || touched());
const rebase = () => { base = core(); last = JSON.stringify(board); };
const everyBoard = () => board.ro ? boards : [board, ...boards];
const swapBoard = b => { board = b; };
let step = 0, tool = "move", add = "home", draw = "RUN", ink = "", selected = null, playing = null, drag = null;
let undo = [], redo = [], last = JSON.stringify(board), saveTimer = 0, saveFailed = false;
const cur = () => board.steps[step];
const marker = id => cur().markers.find(m => m.id === id);
const mark = id => cur().marks.find(m => m.id === id);

function flush() {
  clearTimeout(saveTimer); saveTimer = 0; if (stored()) prefs.open = board.id;
  const ok = store.set("v3_boards", boards) & store.set("v3_draft", touched() ? board : null) & store.set("v3_prefs", prefs) & store.set("v3_squad", squad);
  if (!ok && !saveFailed) toast("השמירה נכשלה. כדאי לפנות מקום במכשיר");
  saveFailed = !ok; syncSoon();
}
const save = () => { if (!saveTimer) saveTimer = setTimeout(flush, 250); };
document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); flush(); } });
addEventListener("pagehide", flush);

/* כל שינוי בלוח, כולל שלבים והסברים, נכנס לביטול */
let lastStep = 0;
function commit() {
  if (board.ro) { render(); return; }
  wire(board);
  const now = JSON.stringify(board);
  if (now !== last) {
    undo.push([last, lastStep]); if (undo.length > 80) undo.shift();
    redo = []; board.updated = Date.now(); last = JSON.stringify(board); save();
  }
  lastStep = step; render();
}
function travel(from, to) {
  if (!from.length) return;
  to.push([last, step]);
  const [json, s] = from.pop(), b = JSON.parse(json);
  swapBoard(b); last = json; step = lastStep = clamp(s, 0, b.steps.length - 1); selected = null;
  save(); render();
}
function keepBoard(title) {
  if (!isDraft()) return; if (title) board.title = title; board.updated = Date.now();
  if (clash) { board.id = uid(); board.title = board.title.slice(0, 40) + " (מהמכשיר הזה)"; delete board.to; clash = false; toast("הלוח השתנה גם במכשיר אחר. שמרתי את שתי הגרסאות"); }
  const i = boards.findIndex(b => b.id === board.id), b = twin(board); if (i >= 0) { for (const k of ["by", "to", "dir"]) if (boards[i][k]) b[k] = boards[i][k]; else delete b[k]; boards[i] = b; } else boards.unshift(b);
  rebase(); save(); flush(); render();
}
/* kept: העתקה או המרה שהמאמן ביקש במפורש נשמרת מיד */
function open(b, kept) {
  if (kept && !b.ro && !boards.includes(b)) { boards.unshift(b); save(); }
  if (touched()) return leave(() => open(boards.find(x => x.id === b.id) || b));
  clash = false; if (into && !b.ro && !boards.some(x => x.id === b.id)) joinDir(b); into = null; board = b.ro ? b : twin(b); step = lastStep = 0; undo = []; redo = []; selected = null; tool = "move"; wire(board); rebase(); save(); if (lobbyOpen()) closeLobby(); else render(); $("strip").scrollLeft = 0; warnOut(b);
}

/* ---------- תצוגה ---------- */
const canvas = $("pitch"), ctx = canvas.getContext("2d");
let geo = null, queued = false;
const upright = b => !!b.set || b.view === "own";
const vertical = () => upright(board) && prefs.orient !== "wide" ? true : prefs.orient === "auto" ? $("stage").clientHeight * 1.05 > $("stage").clientWidth : prefs.orient === "tall";
/* הגודל נשמר לכל לוח בנפרד */
const sizeNow = () => board.size || prefs.size;
const kindOf = b => b.set ? "set" : b.mode;
const look = extra => ({ look: prefs.look, token: prefs.token, tilt: prefs.tilt, names: prefs.names, plate: prefs.plate, dash: prefs.dash, roomy: isTrain(board), tidy: !!board.set, view: board.view, vertical: vertical(), cam: board.cam, big: (board.mode === "lineup" ? (vertical() ? 1.45 : 1.1) : 1) * sizeNow(), ...extra });
function paint() {
  if (queued) return; queued = true;
  requestAnimationFrame(() => { queued = false; paintNow(); });
}
function paintNow() {
  const w = innerWidth, h = innerHeight, d = Math.min(3, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const s = $("stage").getBoundingClientRect();
  const inset = { t: s.top, l: s.left, r: w - s.right, b: h - s.bottom }, live = !!pinch;
  if (playing) { const f = sceneAt(reel(), playing.ms, pace()); geo = drawBoard(ctx, w, h, board, f.scene, look({ inset, live })); return; }
  const scene = drag?.preview ? { ...cur(), marks: [...cur().marks, drag.preview] } : cur();
  geo = drawBoard(ctx, w, h, board, scene, look({ inset, live, selected, group: picked().map(m => m.id), ghost: prefs.ghost && step && !isTrain(board) ? board.steps[step - 1] : null }));
  drawOver(ctx);
}
new ResizeObserver(paint).observe($("stage")); addEventListener("resize", paint);

const TOOLS = [["move", "הזזה"], ["add", "הוספה", "plus"], ["draw", "ציור"], ["erase", "מחיקה"], ["team", "קבוצות"]];
const ROLES = { att: ["מרים", "בועט", "עמוד קרוב", "מרכז", "עמוד רחוק", "חוסם", "קצר", "הטעיה", "כדור שני", "ריבאונד", "חיפוי"], def: ["עמוד קרוב", "עמוד רחוק", "אזור 1", "אזור 2", "אזור 3", "אזור 4", "חומה", "שומר", "שובר ריצה", "לקצר", "יוצא לכדור", "כדור שני", "מתפרצת"] };
const ADD = [["home"], ["away"], ["wall", "חומה"], ["ball", "כדור"], ["cone", "קונוס"], ["disc", "צלחת"], ["pole", "מוט"], ["dummy", "בובה"], ["goal", "שער קטן"], ["gate", "שער גדול"], ["coach", "מאמן"], ["hurdle", "משוכה"], ["ladder", "סולם"], ["ring", "חישוק"], ["text", "טקסט"]];
const INKS = { "": "אוטומטי", "#FFFFFF": "לבן", "#FFE27A": "צהוב", "#FF9F1C": "כתום", "#F0674C": "אדום", "#EC4899": "ורוד", "#8B5CF6": "סגול", "#2F7BFF": "כחול", "#38C6F4": "תכלת", "#0B2A6B": "כחול כהה", "#2FD07A": "ירוק", "#06281B": "שחור" };
const DRAW = [["RUN", "תנועה"], ["PASS", "מסירה"], ["DRIBBLE", "כדרור", "dribble"], ["PEN", "חופשי", "pen"], ["LINE", "קו", "line"], ["ZONE", "אזור", "zone"], ["OVAL", "עיגול", "oval"]];
function render() {
  if (wire(board)) last = JSON.stringify(board);
  const train = isTrain(board); $("note").maxLength = train ? 240 : 140;
  document.body.dataset.look = LOOKS[prefs.look].grain ? prefs.look : "white"; document.body.dataset.mode = board.mode; document.body.classList.toggle("ro", !!board.ro); document.body.classList.toggle("draft", isDraft()); $("note").readOnly = !!board.ro;
  const L_ = LOOKS[prefs.look], css = document.documentElement.style;
  css.setProperty("--on", L_.text); document.body.style.background = L_.a;
  native?.lightBars(false); tell("darkText", false);
  $("meta").textContent = train && !board.ro ? `${trainInfo(board)}, ${drillName(cur(), step)}` : board.ro ? `לצפייה, מ־${board.ro.from}` : board.mode === "lineup" ? matchLine() || "הרכב למשחק" : board.mode === "still" ? "תמונה טקטית" : board.set ? `${board.set === "def" ? "נייח בהגנה" : "נייח בהתקפה"}, ${steps_(board.steps.length)}` : `${steps_(board.steps.length)}, ${{ full: "מגרש מלא", half: "חצי מגרש", own: "החצי שלנו", third: "שליש התקפי" }[board.view]}`;
  $("title").textContent = board.title;
  $("undo").disabled = !undo.length; $("redo").disabled = !redo.length;
  $("note").placeholder = train ? "דגשים לתרגיל" : board.mode === "still" ? "הסבר לתמונה" : "מה קורה בשלב הזה?";
  if (document.activeElement !== $("note")) $("note").value = cur().note;
  $("tools").innerHTML = TOOLS.map(([k, t, i]) => `<button data-act="tool" data-k="${k}" class="${k === tool ? "on" : ""}" ${k === "team" ? "" : `aria-pressed="${k === tool}"`}><i>${icon(i || k)}</i>${t}</button>`).join("");
  document.body.classList.toggle("sided", !!prefs.side);
  renderCtx(); renderStrip(); renderScore(); renderBench(); renderSide(); syncZoom(); paint();
}
const face = (c, kind, m, r, size) => { c.width = c.height = size * 3; const x = c.getContext("2d"); x.scale(3, 3); const im = photoOf({ ...m, kind }), cut = im && cutOut(im); drawMarker(x, { tilt: false, spot: () => isPlayer({ kind }) && prefs.token === "figure" ? figSpot(size) : ({ x: size / 2, y: size * (cut ? .62 : .46), r: cut ? r * .7 : r, ground: size / 2 }) }, { number: "", name: "", ...m, kind, id: "face" }, board, LOOKS.grass, { token: prefs.token }); };
function renderScore() {
  $("score").innerHTML = ["home", "away"].map(k => `<button data-act="team" data-k="${k}" aria-label="${esc(board[k].name)}, הגדרות קבוצה"><canvas></canvas><b>${esc(board[k].name)}</b><i>${board.mode === "lineup" && k === "away" ? "" : cur().markers.filter(m => m.kind === k && !m.bib).length}</i></button>`).join("");
  $("score").querySelectorAll("canvas").forEach((c, i) => face(c, i ? "away" : "home", {}, 9.5, 26));
}
function facesReady() { if (gateOpen()) { /* הלולאה של השער תצייר בעצמה */ } else if (lobbyOpen()) { if (!$("lobby").scrollTop && !$("sheet").open) openLobby(); } else { paint(); renderSide(); } drawAvatars(); }
function drawAvatars() {
  /* ברשימות תמיד רואים את הפנים, גם כשהתמונות מוסתרות על המגרש */
  const was = [prefs.photos, prefs.token]; prefs.photos = true; if (prefs.token === "figure") prefs.token = "magnet";
  document.querySelectorAll("canvas[data-ava]").forEach(c => { const p = squad.find(p => p.id === c.dataset.ava); if (p) face(c, "home", p, 17, 46); });
  [prefs.photos, prefs.token] = was;
  const c = $("shot"), m = marker(selected); if (c && m) face(c, m.kind, { ...m, name: m.name }, 26, 84);
}
/* פאנל הצד במסך רחב: השלב הנוכחי, או השחקן שנבחר */
const chip = m => { const c = m.bib ? m.bib : m.gk ? (m.kind === "away" ? "#7B5CFA" : "#FFD21F") : board[m.kind || "home"].color; return `<b class="n" style="background:${esc(c)};color:${inkOn(c)}">${esc(m.number)}</b>`; };
const bench = () => squad.filter(p => !onPitch(p));
let sideKey = "";
function renderSide() {
  if (calm) return;
  const el = $("side"); if (!el.offsetParent && getComputedStyle(el).display === "none") return;
  const m = marker(selected), key = [board.id, step, m?.id].join(), typing = el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (typing && key === sideKey) return;
  const y = key === sideKey ? el.scrollTop : 0; sideKey = key;
  if (m && isPlayer(m)) {
    const b = m.kind === "home" || isTrain(board) ? bench().filter(p => !outHere(p)) : [];
    el.innerHTML = `<div class="cap"><h2>${esc(m.name || "שחקן " + m.number)}</h2><button class="sq" data-act="unpick" aria-label="חזרה לשלב">${icon("x")}</button></div><canvas id="face"></canvas><div class="hist" style="margin:0 0 14px"><button data-act="photo">${photoId(m) ? "החלפת תמונה" : "הוספת תמונה"}</button>${photoId(m) ? `<button data-act="photoOff">הסרת התמונה</button>` : ""}</div>
      <div class="f"><label class="num">מספר<input type="text" id="s-num" inputmode="numeric" maxlength="2" value="${esc(m.number)}"></label><label>שם<input type="text" id="s-name" maxlength="26" placeholder="שם השחקן" value="${esc(m.name)}"></label></div>
      ${board.set || m.role ? `<div class="f"><label>תפקיד<input type="text" id="s-role" maxlength="18" list="roles" placeholder="למשל: עמוד קרוב" value="${esc(m.role || "")}"></label></div><datalist id="roles">${ROLES[board.set === "def" ? "def" : "att"].map(t => `<option value="${t}">`).join("")}</datalist>` : ""}
      <div class="seg"><button data-act="gkSide" data-v="0" class="${m.gk ? "" : "on"}">שחקן שדה</button><button data-act="gkSide" data-v="1" class="${m.gk ? "on" : ""}">שוער</button></div>
      ${isTrain(board) ? `<h3>קבוצה</h3><div class="hist"><button data-act="side">${esc(teamName(sideOf(m)))}</button><button data-act="sub">חילוף</button></div>` : ""}${m.kind === "home" && !isTrain(board) ? `<h3>חילוף</h3>${b.length ? `${b.length > 5 ? `<div class="hist"><button data-act="sub">חיפוש ומיון</button></div>` : ""}<ul>${inOrder(b).map(p => `<li>${avatar(p)}<span>${esc(p.name)}${tagOf(p)}</span><button data-act="subIn" data-k="${esc(p.id)}">כניסה</button></li>`).join("")}</ul>` : `<div class="hist"><button data-act="team" data-k="squad">${squad.length ? "כל הזמינים על המגרש" : "הוספת שחקנים לסגל"}</button></div>`}` : ""}
      <h3>פעולות</h3><div class="hist"><button data-act="remove" style="color:var(--red)">הסרה מהמגרש</button></div>`;
    face($("face"), m.kind, m, 44, 130);
    const put = f => { eachMarker(m.id, f); commit(); if (marker(m.id)) { face($("face"), m.kind, marker(m.id), 44, 130); el.querySelector("h2").textContent = marker(m.id).name || "שחקן " + marker(m.id).number; } };
    drawAvatars(); $("s-num").onchange = e => { const v = e.target.value.replace(/\D/g, ""); put(q => q.number = v); };
    if ($("s-role")) $("s-role").onchange = e => { const v = e.target.value.trim(); put(q => { if (v) q.role = v; else delete q.role; }); };
    $("s-name").onchange = e => { const v = e.target.value.trim(); put(q => { q.name = v; delete q.nick; }); };
  } else {
    const list = k => { const p = cur().markers.filter(q => q.kind === k).sort((a, b) => a.number - b.number); const named = p.filter(q => q.name), bare = p.filter(q => !q.name); return `<div><h3>${esc(board[k].name)}</h3>${named.map(q => `<button class="p" data-act="pick" data-k="${esc(q.id)}">${chip(q)}<span>${esc(q.name)}</span></button>`).join("")}${p.length ? `<div class="chips">${bare.map(q => `<button data-act="pick" data-k="${esc(q.id)}" aria-label="שחקן ${esc(q.number)}">${chip(q)}</button>`).join("")}</div>` : `<div class="hist"><button data-act="team" data-k="${k}">בחירת מערך</button></div>`}</div>`; };
    if (isTrain(board)) { el.innerHTML = trainSide() + `<div class="two">${list("home")}${list("away")}</div>`; wireDrill(el); el.scrollTop = y; return; }
    el.innerHTML = `<div class="cap"><h2>${board.mode === "anim" ? `שלב ${step + 1} מתוך ${board.steps.length}` : board.mode === "lineup" ? "הרכב למשחק" : "תמונה טקטית"}</h2></div><label style="font-size:14px;color:var(--soft)">הסבר לשחקנים<textarea id="s-note" maxlength="140" placeholder="${board.mode === "anim" ? "מה קורה בשלב הזה?" : "מה חשוב לזכור?"}">${esc(cur().note)}</textarea></label>
      <div class="hist only-anim"><button data-act="dupStep">שכפול</button><button data-act="stepBack" ${step ? "" : "disabled"}>הקדמה</button><button data-act="stepFwd" ${step < board.steps.length - 1 ? "" : "disabled"}>דחייה</button><button data-act="delStep" ${board.steps.length > 1 ? "" : "disabled"} style="color:var(--red)">מחיקה</button></div>${board.steps.length > 1 ? `<button class="only-anim timing" data-act="times">${icon("clock")}תזמון השחקנים</button>` : ""}
      ${board.set ? `<div class="hist"><button data-act="flip">היפוך צד</button><button data-act="view" data-k="players">תצוגה</button></div>` : ""}
      <div class="two">${list("home")}${list("away")}</div>`;
    $("s-note").oninput = e => { cur().note = e.target.value; }; $("s-note").onblur = commit;
  }
  el.scrollTop = y;
}
addEventListener("resize", () => { sideKey = ""; if (!lobbyOpen()) renderSide(); });
let extraFor = null;
function renderCtx() {
  const m = marker(selected), k = mark(selected);
  const b = (act, i, t, cls = "", key = "") => `<button data-act="${act}" data-k="${key}" class="${cls}">${i && icon(i)}${esc(t)}</button>`;
  const inks = on => `<div class="inks">${Object.entries(INKS).map(([c, t]) => `<button data-act="ink" data-k="${c}" class="${c === on ? "on" : ""} ${c ? "" : "auto"}" style="--c:${c || "none"}" aria-label="צבע ${t}" title="${t}"></button>`).join("")}</div>`;
  const tile = (act, key, on, pic, t) => `<button class="tile ${on ? "on" : ""}" data-act="${act}" data-k="${key}">${pic}<span>${esc(t)}</span></button>`;
  let h = "", panel = false;
  const many = !m && !k && (picked().length || picking());
  if (many) h = groupBar(b);
  else if (tool === "add") { panel = true; h = `<div class="tiles gear">${ADD.map(([k, t]) => tile("add", k, add === k, k === "text" ? icon("text") : k === "wall" ? icon("wall") : `<canvas data-gear="${k}"></canvas>`, t || board[k].name)).join("")}</div>`; }
  else if (tool === "draw") { panel = true; h = `<div class="tiles">${DRAW.map(([k, t, i]) => tile("draw", k, draw === k, icon(i || ((k === "RUN") === (prefs.dash === "run") ? "pass" : "run")), t)).join("")}</div>${inks(ink)}`; }
  else if (tool === "erase") h = cur().marks.length ? b("clearMarks", "erase", "ניקוי כל הציורים בשלב") : "";
  else if (m) {
    /* קודם מה שצריך כל הזמן. השאר מאחורי שלוש נקודות */
    const rest = (isPlayer(m) ? b("glow", "glow", "הדגשה") : "") + (board.mode === "anim" && movers(cur(), board.steps[step + 1]).includes(m) ? b("times", "clock", "תזמון") : "") + (isPlayer(m) && board.set ? b("role", "flag", m.role || "תפקיד") : "") + (isPlayer(m) && isTrain(board) ? b("side", "team", "קבוצה") : "") + b("more", "plus", "בחירת עוד"), bare = (act, i, t, cls = "") => `<button data-act="${act}" class="only ${cls}" aria-label="${t}" title="${t}">${icon(i)}</button>`;
    if (extraFor !== m.id) extraFor = null;
    h = extraFor ? bare("extra", "prev", "חזרה") + rest : (isPlayer(m) ? b("editPlayer", "edit", m.name || `שחקן ${m.number}`) + (m.kind === "home" || isTrain(board) ? (inSquad(m) ? b("sub", "swap", "חילוף") : b("sub", "team", "שיבוץ")) : "") : "") + (m.kind === "text" ? b("editText", "edit", "עריכה") : "") + (TURNS.includes(m.kind) ? b("turn", "turn", "סיבוב") : "")
      + `<span class="grow"><button data-act="grow" data-k="-1" aria-label="הקטנה">−</button><button data-act="grow" data-k="1" aria-label="הגדלה">+</button></span>` + bare("extra", "more", "עוד אפשרויות") + bare("remove", "erase", "הסרה", "danger");
  }
  else if (k) h = inks(k.color || "") + (k.cx != null ? b("straight", "straight", "יישור") : "") + (k.kind === "LINK" ? linkBar(b, k) : "") + (k.kind === "ZONE" ? b("dim", "size", k.dim ? "בלי מידות" : "מידות") : "") + b("remove", "erase", "הסרה", "danger");
  /* הכפתורים צפים מעל המגרש, בצד שרחוק ממה שנבחר, כדי שהמגרש לא יזוז תוך כדי גרירה */
  const s = $("stage").getBoundingClientRect(), y = !geo || playing ? 0 : many || k?.kind === "LINK" ? Math.max(0, ...(many ? picked() : linkEnds(k, cur().markers)).map(m => geo.spot(m).y)) : m ? geo.spot(m).y : k ? Math.max(geo.at(k.x1, k.y1)[1], geo.at(k.x2, k.y2)[1]) : 0;
  $("ctx").className = panel ? "panel" : y > s.bottom - 110 - (geo?.r || 0) * 2 ? "up" : ""; $("app").classList.toggle("tooling", panel);
  if (board.ro) h = b("dupBoard", "copy", "שמירת עותק אצלי"); else if (!h && tool === "move" && board.set) { h = b("flip", "swap", "היפוך צד"); $("ctx").classList.add("aside"); }
  $("ctx").innerHTML = h;
  $("ctx").querySelectorAll("canvas").forEach(c => { const n = 34; c.width = c.height = n * 3; const x = c.getContext("2d"); x.scale(3, 3); drawTile(x, n, c.dataset.gear, board, prefs.token); });
}
function thumb(c, b, s) {
  const w = c.clientWidth || 82, h = c.clientHeight || 58;
  c.width = w * 2; c.height = h * 2; const x = c.getContext("2d"); x.scale(2, 2);
  const view = viewOf(b, s); drawBoard(x, w, h, b, s, { look: prefs.look, lite: true, names: false, dash: prefs.dash, view, cam: isTrain(b) ? s.drill?.cam : null, roomy: isTrain(b), big: isTrain(b) ? drillBig(s) : 1, vertical: !!b.set || view === "own" });
}
function renderStrip() {
  const el = $("strip"), n = board.steps.length;
  if (el.querySelectorAll("canvas").length !== n || el.dataset.mode !== board.mode && (el.dataset.mode = board.mode))
    el.innerHTML = board.steps.map((_, i) => `<button data-act="go" data-k="${i}" aria-label="שלב ${i + 1}"><span class="pic"><canvas></canvas></span><b>${i + 1}</b><em></em></button>`).join("")
      + `<button class="add" data-act="addStep">${icon("plus")}<span>${isTrain(board) ? "תרגיל" : "שלב"}</span></button>`;
  el.querySelectorAll("canvas").forEach((c, i) => {
    const key = JSON.stringify([board.steps[i], board.home, board.away, viewOf(board, board.steps[i]), prefs.look, prefs.dash]);
    if (c._k !== key) { c._k = key; thumb(c, board, board.steps[i]); }
    const card = c.closest("button"); card.classList.toggle("on", i === step); card.querySelector("em").textContent = isTrain(board) ? drillName(board.steps[i], i) : board.steps[i].note;
  });
  if (isTrain(board)) { $("play").disabled = !canRun(cur()); $("secs").textContent = ""; return; }
  $("play").disabled = n < 2; $("secs").textContent = n < 2 ? "" : Math.round(duration(board, pace()) / 1000) + " שנ׳"; $("pace").textContent = times(pace()); $("pace").disabled = n < 2;
}
const showStep = () => $("strip").children[step]?.scrollIntoView({ inline: "center", block: "nearest" });
let toastTimer;
function toast(text, act, label = "ביטול") {
  $("toast").innerHTML = esc(text) + (act ? `<button data-act="${act}">${label}</button>` : "");
  if ($("sheet").open) $("sheet").append($("toast")); else document.body.append($("toast"));
  $("toast").classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("on"), act ? 5000 : 2600);
}

/* ---------- מגע במגרש ---------- */
const px = e => [e.clientX, e.clientY];
/* באימון אפשר להניח שחקנים וציוד גם מחוץ לקו */
const rim = (x, y) => isTrain(board) ? { x: clamp(x, -.07, 1.07), y: clamp(y, -.16, 1.16) } : { x: clamp(x, .005, .995), y: clamp(y, .005, .995) };
const toField = (x, y) => { const p = geo.from(x, y); return rim(p.x, p.y); };
function hitMarker(x, y, min = 24) {
  let best = null, d = 1e9;
  for (const m of cur().markers) {
    const s = geo.spot(m), q = Math.hypot(s.x - x, s.y - y) - (m.kind === "ball" ? 4 : 0);
    if (q < d && q < Math.max(min, s.r * 1.35)) { d = q; best = m; }
  }
  return best;
}
function hitMark(x, y) {
  let best = null, d = 20;
  for (const k of cur().marks) {
    if (k.kind === "LINK") continue;
    if (k.kind === "ZONE") {
      const a = geo.at(k.x1, k.y1), b = geo.at(k.x2, k.y2);
      if (!best && x > Math.min(a[0], b[0]) - 8 && x < Math.max(a[0], b[0]) + 8 && y > Math.min(a[1], b[1]) - 8 && y < Math.max(a[1], b[1]) + 8) best = k;
      continue;
    }
    if (k.kind === "PEN") { for (const p of k.pts) { const [a, b] = geo.at(...p), q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = k; } } continue; }
    for (let i = 0; i <= 24; i++) { const p = curve(k, i / 24), [a, b] = geo.at(p.x, p.y), q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = k; } }
  }
  return best && best.kind !== "ZONE" ? best : hitLink(x, y) || best;
}
/* ---------- זום ---------- */
let pinch = null; const fingers = new Map();
function setCam(z, P, at) {
  z = clamp(z, 1, 5); const b = geo.base.at(P.x, P.y), c = geo.base.from(b[0] - (at[0] - geo.mid[0]) / z, b[1] - (at[1] - geo.mid[1]) / z);
  board.cam = z < 1.03 ? null : { z, x: clamp(c.x, 0, 1), y: clamp(c.y, 0, 1) }; camDone(); paint();
}
let camTimer; const camDone = () => { clearTimeout(camTimer); camTimer = setTimeout(() => { last = JSON.stringify(board); if (stored()) stored().cam = board.cam; save(); syncZoom(); }, 120); };
function zoomBy(f) { const at = geo.mid, P = geo.from(...at); setCam((board.cam?.z || 1) * f, P, at); syncZoom(); }
function syncZoom() { const z = board.cam?.z || 1; $("zfit").hidden = z === 1; if ($("z-pitch")) { $("z-pitch").value = z; $("z-pitch-v").textContent = Math.round(z * 100) + "%"; } }
canvas.addEventListener("wheel", e => { e.preventDefault(); if (!geo || playing) return; setCam((board.cam?.z || 1) * Math.exp(-e.deltaY * .0016), geo.from(e.clientX, e.clientY), [e.clientX, e.clientY]); }, { passive: false });
/* הוספה, הסרה ועריכה חלות מהשלב הנוכחי והלאה. הזזה חלה רק על השלב הנוכחי */
const onward = f => board.steps.slice(step).forEach(f);
canvas.addEventListener("pointerdown", e => {
  if (playing) { togglePlay(); return; }
  if (!geo || e.button) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) { /* אצבע שנייה: מבטלים את הפעולה ועוברים לזום */
    if (drag) { const b = JSON.parse(last); swapBoard(b); drag = null; }
    const [a, b] = [...fingers.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: board.cam?.z || 1, P: geo.from(...m) }; canvas.setPointerCapture(e.pointerId); render(); return;
  }
  if (drag || pinch) return;
  if (board.ro) { if (board.cam) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, p: { x: 0, y: 0 }, pan: geo.from(e.clientX, e.clientY) }; canvas.setPointerCapture(e.pointerId); } return; }
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) document.activeElement.blur();
  const [x, y] = px(e), p = toField(x, y);
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x, y, p, moved: false };
  if (tool === "move") {
    const k = mark(selected);
    if (k && k.kind !== "PEN" && k.kind !== "LINK") {
      const mid = curve(k, .5), near = q => { const [a, b] = geo.at(q.x, q.y); return Math.hypot(a - x, b - y) < 22; };
      if (k.kind !== "ZONE" && near(mid)) drag.bend = k; else if (near({ x: k.x2, y: k.y2 })) drag.end = k;
    }
    if (!drag.bend && !drag.end) {
      const m = hitMarker(x, y), q = !m && hitMark(x, y);
      if (groupDown(e, m, q, x, y)) { paint(); return; }
      selected = (m || q)?.id || null; drag.item = m; drag.mark = q || null; drag.pan = !m && !q && board.cam ? geo.from(x, y) : null; drag.from = clone(m || q || {});
      renderCtx(); renderSide();
    }
  } else if (tool === "draw") {
    const m = ["ZONE", "OVAL", "LINE", "PEN"].includes(draw) ? null : cur().markers.filter(isPlayer).find(m => { const s = geo.spot(m); return Math.hypot(s.x - x, s.y - y) < Math.max(24, geo.r * 1.4); });
    drag.start = m ? { x: m.x, y: m.y } : p; drag.who = m?.id;
  }
  paint();
});
canvas.addEventListener("pointermove", e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && fingers.size > 1) { const [a, b] = [...fingers.values()]; setCam(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, pinch.P, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); return; }
  if (!drag || drag.id !== e.pointerId) return;
  const [x, y] = px(e), p = toField(x, y);
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 5) return;
  drag.moved = true;
  if (drag.pan) { setCam(board.cam?.z || 1, drag.pan, [x, y]); return; }
  if (groupMove(x, y, p)) return;
  const dx = p.x - drag.p.x, dy = p.y - drag.p.y, f = drag.from;
  if (drag.bend) {
    const k = drag.bend; k.cx = 2 * p.x - (k.x1 + k.x2) / 2; k.cy = 2 * p.y - (k.y1 + k.y2) / 2;
  } else if (drag.end) {
    const k = drag.end; if (k.cx != null) { k.cx += (p.x - k.x2) / 2; k.cy += (p.y - k.y2) / 2; } k.x2 = p.x; k.y2 = p.y;
  } else if (drag.item) {
    const m = drag.item, at = rim(f.x + dx, f.y + dy), [nx, ny] = e.altKey ? [at.x, at.y] : snap(m, at.x, at.y);
    for (const k of cur().marks) if (k.who === m.id) { k.x1 = nx; k.y1 = ny; }
    m.x = nx; m.y = ny;
  } else if (drag.mark) {
    const k = drag.mark; delete k.who;
    for (const q of ["x1", "x2", "cx"]) if (f[q] != null) k[q] = f[q] + dx;
    for (const q of ["y1", "y2", "cy"]) if (f[q] != null) k[q] = f[q] + dy;
    if (f.pts) k.pts = f.pts.map(p => [p[0] + dx, p[1] + dy]);
  } else if (tool === "draw") {
    const pts = draw === "PEN" ? [...(drag.preview?.pts || [[drag.start.x, drag.start.y]]), [p.x, p.y]] : undefined;
    drag.preview = { id: drag.preview?.id || uid(), kind: draw === "OVAL" ? "ZONE" : draw, who: drag.who, x1: drag.start.x, y1: drag.start.y, x2: p.x, y2: p.y,
      ...(draw === "OVAL" ? { oval: true } : {}), ...(pts ? { pts } : {}), ...(ink ? { color: ink } : {}) };
  }
  paint();
});
function endDrag(e) {
  fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) { pinch = null; paint(); } return; }
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag; drag = null;
  if (e.type === "pointercancel") { const b = JSON.parse(last); swapBoard(b); render(); return; }
  if (groupUp(d)) return;
  const [x, y] = px(e), p = toField(x, y);
  if (tool === "add") {
    if (add === "wall") { /* ארבעה שחקנים, פונים לכדור או לשער, במספרים פנויים */
      const kind = board.set === "def" ? "home" : "away", ball = cur().markers.find(m => m.kind === "ball") || { x: .5, y: .5 }, taken = new Set(cur().markers.filter(m => m.kind === kind).map(m => m.number));
      const four = wallAt(p.x * L, p.y * W, ball, 4, kind, 2, Math.max(1.6, 4.1 * sizeNow())).map(m => ({ ...m, size: .7 })); let n = 2; for (const m of four) { while (taken.has(String(n))) n++; m.number = String(n); taken.add(m.number); }
      onward(s => s.markers.push(...clone(four))); commit(); return;
    }
    const used = new Set(cur().markers.filter(m => m.kind === add).map(m => m.number));
    let number = ""; if (add === "home" || add === "away") { number = 1; while (used.has(String(number))) number++; }
    const m = { id: uid(), kind: add, number: String(number), name: add === "text" ? "טקסט" : "", gk: number === 1, ...p };
    if (add === "ball") { const old = cur().markers.find(q => q.kind === "ball"); if (old && !isTrain(board)) { Object.assign(old, p); commit(); return; } }
    onward(s => s.markers.push({ ...m }));
    if (add === "text") { tool = "move"; selected = m.id; commit(); acts.editText(); return; }
  } else if (tool === "draw" && d.preview) {
    const a = geo.at(d.preview.x1, d.preview.y1), b = geo.at(d.preview.x2, d.preview.y2);
    if (d.preview.pts || Math.hypot(a[0] - b[0], a[1] - b[1]) > 14) cur().marks.push(d.preview);
  } else if (tool === "erase") {
    const m = hitMarker(x, y, 18), k = !m && hitMark(x, y);
    if (m) removeItem(m.id); else if (k) removeItem(k.id);
    return;
  }
  commit();
}
canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("dblclick", () => { if (tool === "move" && isPlayer(marker(selected) || {})) acts.editPlayer(); });
function removeItem(id) {
  if (marker(id)) { onward(s => { s.markers = s.markers.filter(m => m.id !== id); s.marks = s.marks.filter(k => k.who !== id); }); if (step < board.steps.length - 1) toast(isTrain(board) ? "הוסר מהתרגיל הזה והלאה" : "הוסר מהשלב הזה והלאה", "undo"); }
  else if (mark(id)?.kind === "LINK") forth(s => { s.marks = s.marks.filter(k => k.id !== id); }); else cur().marks = cur().marks.filter(k => k.id !== id);
  selected = null; commit();
}

/* ---------- נגן ---------- */
const pace = () => board.pace || SPEEDS[prefs.speed] || 1, times = v => "×" + +(+v).toFixed(2), RATES = [.25, .5, .75, 1, 1.5, 2], sec = ms => (Math.round(ms / 100) / 10).toLocaleString("he-IL") + " שניות";
const rateChips = () => $("rates").innerHTML = RATES.map(v => `<button data-act="rate" data-k="${v}" class="${Math.abs(pace() - v) < .01 ? "on" : ""}" aria-label="מהירות ${v}">${times(v)}</button>`).join("");
/* ---------- תזמון לכל שחקן ---------- */
let hop = 0;
const hopSteps = () => [board.steps[hop], board.steps[hop + 1]];
function setGo(m, from, to) { delete m.go; Object.assign(m, goOf(from, to)); }
const timesSheet = () => {
  hop = clamp(hop, 0, board.steps.length - 2); const [a, b] = hopSteps(), all = movers(a, b), ball = all.find(m => m.kind === "ball"), led = ball && carrier(a, ball);
  const order = all.sort((p, q) => timeOf(a, p)[0] - timeOf(a, q)[0] || (p.kind === "away") - (q.kind === "away"));
  const who = m => m.kind === "ball" ? (carrier(a, m) ? "כדור, עם " + (carrier(a, m).name || carrier(a, m).number) : "כדור") : m.name || (isPlayer(m) ? `${board[m.kind].name} ${m.number}` : "ציוד");
  return ["תזמון השחקנים", `${board.steps.length > 2 ? `<div class="hops">${board.steps.slice(0, -1).map((_, i) => `<button data-act="hopTo" data-k="${i}" class="${i === hop ? "on" : ""}">${i + 1} ל־${i + 2}</button>`).join("")}</div>` : ""}
    <canvas id="t-view" aria-label="תצוגה של המעבר"></canvas>
    ${order.length ? `<div class="chips"><button data-act="timeAs" data-k="same">כולם ביחד</button><button data-act="timeAs" data-k="chain">אחד אחרי השני</button>${ball && !led ? `<button data-act="timeAs" data-k="ball1">הכדור ראשון</button><button data-act="timeAs" data-k="ball2">הכדור אחרון</button>` : ""}</div>
    <p class="hint">גוררים את הפס כדי לשנות מתי יוצאים, ואת הקצוות כדי לשנות כמה זמן זזים. פס קצר הוא תנועה מהירה.</p>
    <div id="t-rows">${order.map(m => `<div class="tr" data-id="${esc(m.id)}"><canvas data-tok="${esc(m.id)}"></canvas><div><small>${esc(who(m))}</small><div class="lane"><div class="span" tabindex="0" role="slider" aria-label="תזמון ${esc(who(m))}" aria-valuemin="0" aria-valuemax="100"><i></i><i></i></div><u></u></div></div></div>`).join("")}</div>
    <div class="ends"><span>יציאה</span><span>${sec(moveMs(board, hop, pace()))}</span></div>` : `<p>במעבר הזה אף אחד לא זז. מזיזים שחקן בשלב ${hop + 2} או מציירים לו חץ, וחוזרים לכאן.</p>`}`, wireTimes];
};
function wireTimes() {
  const [a, b] = hopSteps(), find = id => a.markers.find(m => m.id === id), view = $("t-view");
  const place = el => { const m = find(el.dataset.id), [s, f] = timeOf(a, m), bar = el.querySelector(".span"); bar.style.insetInlineStart = s * 100 + "%"; bar.style.width = (f - s) * 100 + "%"; bar.setAttribute("aria-valuenow", Math.round(s * 100)); bar.setAttribute("aria-valuetext", `יוצא ב־${Math.round(s * 100)} אחוז, מגיע ב־${Math.round(f * 100)} אחוז`); };
  const lines = [...$("body").querySelectorAll(".tr")], redo_ = () => lines.forEach(place); redo_();
  for (const el of lines) {
    const c = el.querySelector("canvas"), x = c.getContext("2d"); c.width = c.height = 80; drawMarker(x, { tilt: false, spot: () => isPlayer(find(el.dataset.id)) && prefs.token === "figure" ? figSpot(80) : ({ x: 40, y: 40, r: find(el.dataset.id).kind === "ball" ? 20 : 28, ground: 0 }) }, { ...find(el.dataset.id), name: "", role: "", size: 1 }, board, LOOKS.grass, { token: prefs.token });
    const bar = el.querySelector(".span"), lane = el.querySelector(".lane"); let d = null;
    bar.onpointerdown = e => { e.preventDefault(); bar.setPointerCapture(e.pointerId); const [s, f] = timeOf(a, find(el.dataset.id)), r = bar.getBoundingClientRect(), edge = Math.min(22, r.width / 3); d = { x: e.clientX, s, f, w: lane.clientWidth, part: r.right - e.clientX < edge ? "s" : e.clientX - r.left < edge ? "f" : "all" }; bar.classList.add("held"); };
    bar.onpointermove = e => { if (!d) return; const by = Math.round((d.x - e.clientX) / d.w * 40) / 40, m = find(el.dataset.id); let { s, f } = d;
      if (d.part === "s") s = clamp(s + by, 0, f - .15); else if (d.part === "f") f = clamp(f + by, s + .15, 1); else { const g = clamp(by, -s, 1 - f); s += g; f += g; }
      setGo(m, s, f); if (m.kind === "ball" && !m.go && carrier(a, m)?.go) m.go = [0, 1]; redo_(); };
    bar.onpointerup = bar.onpointercancel = () => { if (!d) return; d = null; bar.classList.remove("held"); commit(); };
    bar.onkeydown = e => { const by = { ArrowLeft: .05, ArrowRight: -.05 }[e.key]; if (!by) return; e.preventDefault(); const m = find(el.dataset.id), [s, f] = timeOf(a, m), g = clamp(by, -s, 1 - f); setGo(m, s + g, f + g); redo_(); commit(); };
  }
  /* הדגמה חיה: המעבר רץ בלופ, וקו הזמן מתקדם על כל הפסים */
  const t0 = performance.now(), quiet = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const loop = now => {
    if (!view.isConnected || !$("sheet").open) return;
    const w = view.clientWidth, h = view.clientHeight, len = moveMs(board, hop, pace()), q = (now - t0) % (len + 1100), t = quiet ? .5 : clamp((q - 400) / len, 0, 1);
    if (view.width !== w * 2) { view.width = w * 2; view.height = h * 2; } const x = view.getContext("2d"); x.setTransform(2, 0, 0, 2, 0, 0);
    drawBoard(x, w, h, board, t >= 1 ? b : between(a, b, t, (board.hold ?? 1) < .2 ? { prev: board.steps[hop - 1], next: board.steps[hop + 2] } : null), { look: prefs.look, token: prefs.token, names: false, view: board.view, vertical: upright(board), big: board.set ? .62 : board.size || 1 });
    for (const el of lines) el.querySelector("u").style.insetInlineStart = t * 100 + "%";
    if (!quiet) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function timeAs(k) {
  const [a, b] = hopSteps(), all = movers(a, b), ball = all.find(m => m.kind === "ball" && !carrier(a, m)); for (const m of all) delete m.go;
  if (k === "chain") {
    /* רק מי שצויר לו חץ והכדור, לפי סדר הציור. השאר זזים לאורך כל המעבר */
    const ours = [...new Set(a.marks.filter(m => m.kind !== "ZONE").map(m => m.kind === "PASS" ? ball : all.find(p => p.id === m.who)).filter(Boolean))], line = ours.length > 1 ? ours : all.filter(m => m.kind !== "away" && !(m.kind === "ball" && !ball));
    const n = line.length, len = n < 2 ? 1 : Math.max(.3, 1 / (n * .75 + .25)); line.forEach((m, i) => setGo(m, n < 2 ? 0 : i * (1 - len) / (n - 1), n < 2 ? 1 : i * (1 - len) / (n - 1) + len));
  } else if (k === "ball1") for (const m of all) m === ball ? setGo(m, 0, .5) : setGo(m, .3, 1);
  else if (k === "ball2") for (const m of all) m === ball ? setGo(m, .5, 1) : setGo(m, 0, .75);
  commit(); refreshSheet();
}
const paceSheet = () => ["מהירות", `<label class="sl"><span>כל המהלך<b id="p-v">${times(pace())}</b></span><input type="range" id="p-all" min="0.25" max="3" step="0.05" value="${pace()}"></label>
  <div class="seg">${[["0.5", "איטי מאוד"], ["0.75", "איטי"], ["1", "רגיל"], ["1.5", "מהיר"], ["2", "מהיר מאוד"]].map(([v, t]) => `<button data-act="paceTo" data-k="${v}" class="${Math.abs(pace() - v) < .01 ? "on" : ""}">${t}</button>`).join("")}</div>${board.steps.length > 1 ? `<h3>בין השלבים</h3><div class="seg">${[["0", "רציף"], ["0.4", "עצירה קצרה"], ["1", "עצירה"]].map(([v, t]) => `<button data-act="holdTo" data-k="${v}" class="${(board.hold ?? 1) === +v ? "on" : ""}">${t}</button>`).join("")}</div>` : ""}<p id="p-sum">אורך המהלך: ${sec(duration(board, pace()))}</p>
  ${board.steps.length > 1 ? `<h3>כל מעבר בנפרד</h3>${board.steps.slice(0, -1).map((s, i) => `<div class="hop"><span>שלב ${i + 1} ל־${i + 2}</span><div class="seg">${[["0.5", "איטי"], ["1", "רגיל"], ["2", "מהיר"]].map(([v, t]) => `<button data-act="paceStep" data-k="${i}" data-v="${v}" class="${(s.pace || 1) === +v ? "on" : ""}">${t}</button>`).join("")}</div></div>`).join("")}<button class="go" data-act="paceTry">הפעלה מההתחלה</button><button class="go alt" data-act="times">תזמון לכל שחקן</button>` : ""}`,
  () => { const el = $("p-all"); el.oninput = () => { $("p-v").textContent = times(el.value); $("p-sum").textContent = "אורך המהלך: " + sec(duration(board, +el.value)); }; el.onchange = () => acts.paceTo(el.value); }];
function startPlay() {
  const film = reelOf(); if (film.steps.length < 2) return;
  selected = null; playing = { reel: film, ms: film === board && step < board.steps.length - 1 ? stepStart(board, step, pace()) : 0, on: true, at: performance.now(), shown: -1 };
  document.body.classList.add("playing"); $("rates").hidden = true; rateChips();
  $("segs").innerHTML = reel().steps.map((_, i) => `<button data-act="seek" data-k="${i}" aria-label="שלב ${i + 1}"><span><i></i></span></button>`).join("");
  native?.keepAwake(true); native?.lightBars(!LOOKS[prefs.look].grain); tell("awake", true); tell("darkText", !LOOKS[prefs.look].grain); requestAnimationFrame(tick);
}
function tick(now) {
  if (!playing) return;
  const total = duration(reel(), pace());
  if (playing.on) { playing.ms = Math.min(total, playing.ms + Math.min(100, Math.max(0, now - playing.at))); if (playing.ms >= total) playing.on = false; }
  playing.at = now;
  const f = sceneAt(reel(), playing.ms, pace()), i = f.t < .5 ? f.i : f.i + 1;
  if (playing.shown !== i) { playing.shown = i; $("caption").textContent = reel().steps[i].note; $("stepno").textContent = i + 1; }
  $("segs").querySelectorAll("i").forEach((el, j) => { el.style.width = 100 * clamp((playing.ms - stepStart(reel(), j, pace())) / (stepStart(reel(), j + 1, pace()) - stepStart(reel(), j, pace()) || 1), 0, 1) + "%"; if (j === reel().steps.length - 1 && playing.ms >= total) el.style.width = "100%"; });
  $("toggle").innerHTML = icon(playing.on ? "pause" : "play"); $("speed").textContent = times(pace());
  paintNow();
  if (playing.on) requestAnimationFrame(tick);
}
const redrawPlayer = () => { if (playing && !playing.on) requestAnimationFrame(tick); };
function togglePlay() {
  if (playing.on) { playing.on = false; return; }
  if (playing.ms >= duration(reel(), pace())) playing.ms = 0;
  playing.on = true; playing.at = performance.now(); requestAnimationFrame(tick);
}
function pause() { if (playing) playing.on = false; }
function stopPlay() {
  if (!playing) return;
  if (playing.reel === board) step = lastStep = sceneAt(board, playing.ms, pace()).i; playing = null;
  document.body.classList.remove("playing"); native?.keepAwake(false); tell("awake", false); commit(); render(); showStep();
}
function seek(i) { playing.on = false; playing.ms = stepStart(reel(), clamp(i, 0, reel().steps.length - 1), pace()); redrawPlayer(); }

/* ---------- חלוניות ---------- */
let sheetFn = null, sheetArg;
function sheet(fn, arg) {
  sheetFn = fn; sheetArg = arg; const [title, html, after] = fn(arg);
  $("body").innerHTML = `<div class="top"><h2>${esc(title)}</h2><button data-act="close" aria-label="סגירה">${icon("x")}</button></div>${html}`;
  if (!$("sheet").open) { $("sheet").showModal(); $("sheet").scrollTop = 0; document.activeElement?.blur(); }
  after?.();
}
const refreshSheet = () => { const y = $("sheet").scrollTop, adds = $("body").querySelector(".adds"), open = adds ? adds.open : !!$("f-squad"); sheet(sheetFn, sheetArg); if (open && $("body").querySelector(".adds")) $("body").querySelector(".adds").open = true; $("sheet").scrollTop = y; };
const closeSheet = () => { seekText = ""; if ($("sheet").open) $("sheet").close(); };
$("sheet").addEventListener("close", () => { document.body.append($("toast")); seekText = ""; if (exporting) exporting.cancel = true; if (stale) { stale = false; if (lobbyOpen() && !gateOpen()) { const on = $("toast").classList.contains("on"); openLobby(); if (on) $("toast").classList.add("on"); } } });
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) closeSheet(); });
const rows = items => items.map(([act, title, info, ic, key]) => `<button class="row" data-act="${act}" data-k="${key ?? ""}">${ic ? `<i>${icon(ic)}</i>` : ""}<span>${esc(title)}${info ? `<small>${esc(info)}</small>` : ""}</span></button>`).join("");
const isOn = (key, v) => String(key === "view" ? board.view : prefs[key]) === v ? "on" : "";
const seg = (key, options) => `<div class="seg">${options.map(([v, t]) => `<button data-act="pref" data-k="${key}" data-v="${v}" class="${isOn(key, v)}">${t}</button>`).join("")}</div>`;
/* כל אפשרות מוצגת על הלוח של המשתמש עצמו */
const pics = (key, options) => `<div class="pics">${options.map(([v, t]) => `<button data-act="pref" data-k="${key}" data-v="${v}" class="${isOn(key, v)}"><canvas data-demo="${key}" data-v="${v}"></canvas>${t}</button>`).join("")}</div>`;
function demo(c) {
  const w = c.clientWidth || 110, h = c.clientHeight || 74, x = c.getContext("2d"), k = c.dataset.demo, v = c.dataset.v; c.width = w * 2; c.height = h * 2; x.scale(2, 2);
  if (k === "area") { drawBoard(x, w, h, board, cur(), { look: prefs.look, token: prefs.token, names: false, vertical: !!board.set || v === "own", view: v === "box" ? "half" : v, cam: v === "box" ? { z: 1.65, x: .9, y: .5 } : null, big: sizeNow() }); return; }
  if (k === "guise") {
    const p = squad.find(p => photoOfId(p.photo)), was = photoOf, body = v === "body" || v === "both", bare = v === "face"; x.fillStyle = "#22603F"; x.fillRect(0, 0, w, h); photoOf = m => prefs.photos ? p ? photoOfId(p.photo) : someone() : null;
    try { wearing(v, () => drawMarker(x, { tilt: false, at: () => [0, 0], spot: () => ({ x: w / 2, y: h * (body ? .65 : bare ? .56 : .5), r: h * (body ? .212 : bare ? .25 : .27), ground: 0 }) }, { id: "d", kind: "home", number: p?.number || "10", name: "" }, board, LOOKS.grass, { token: prefs.token })); } finally { photoOf = was; } return;
  }
  if (k === "token") { x.fillStyle = "#22603F"; x.fillRect(0, 0, w, h); ["home", "away"].forEach((t, i) => drawMarker(x, { tilt: false, spot: () => ({ x: w * (.3 + i * .4), y: h * .48, r: h * .23, ground: 0 }) }, { id: "d", kind: t, number: i ? "9" : "10", name: "" }, board, LOOKS.grass, { token: v })); return; }
  drawBoard(x, w, h, board, cur(), { look: prefs.look, token: prefs.token, tilt: prefs.tilt, view: board.view, names: false, vertical: upright(board), [k === "tilt" ? "tilt" : k]: k === "tilt" ? v === "true" : v });
}
/* מראה השחקנים: בחירה אחת במקום שילוב של אסימון, תמונות וסגנון תמונה */
const GUISES = { dot: ["עיגול", "magnet", false], shirt: ["חולצה", "shirt", false], body: ["גוף מלא", "figure", false], face: ["פנים", "magnet", true, "cut"], ring: ["פנים בעיגול", "magnet", true, "ring"], both: ["גוף עם פנים", "figure", true] };
const guiseNow = () => !prefs.photos ? { shirt: "shirt", figure: "body" }[prefs.token] || "dot" : prefs.token === "figure" ? "both" : prefs.face === "ring" ? "ring" : "face";
const wearing = (k, f) => { const was = [prefs.token, prefs.photos, prefs.face], [, t, p, c] = GUISES[k]; prefs.token = t; prefs.photos = p; if (c) prefs.face = c; try { return f(); } finally { [prefs.token, prefs.photos, prefs.face] = was; } };
let nobody = null; /* צללית לדוגמה, כשעוד אין תמונות בסגל */
const someone = () => { if (nobody) return nobody; const c = nobody = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 256; x.fillStyle = "#EDF3EF"; x.fillRect(0, 0, 256, 256); x.fillStyle = "#1B5540"; x.beginPath(); x.ellipse(128, 250, 92, 70, 0, 0, 7); x.fill(); x.fillStyle = "#D9A882"; x.beginPath(); x.roundRect(106, 150, 44, 50, 16); x.fill(); x.beginPath(); x.ellipse(128, 108, 50, 62, 0, 0, 7); x.fill(); x.fillStyle = "#1D2A24"; x.beginPath(); x.ellipse(128, 84, 54, 46, 0, Math.PI, 0); x.fill(); return c; };
const guiseGrid = l => `<div class="pics guise">${l.map(k => `<button data-act="guise" data-k="${k}" class="${guiseNow() === k ? "on" : ""}" aria-pressed="${guiseNow() === k}"><canvas data-demo="guise" data-v="${k}"></canvas>${GUISES[k][0]}</button>`).join("")}</div>`;
function guisePart() {
  const l = cur().markers.filter(m => m.kind === "home"), none = l.filter(m => !photoId(m)).length;
  const why = !prefs.photos || !none ? "" : !squad.some(p => p.photo) ? "עוד אין תמונות בסגל, לכן כולם מופיעים בלי פנים." : none === 1 ? "לשחקן אחד בלוח אין פנים. נוגעים בו ובוחרים \"שיבוץ שחקן\"." : `${none === 2 ? "לשני" : "ל־" + none} שחקנים בלוח אין פנים. נוגעים בכל אחד ובוחרים "שיבוץ שחקן".`;
  return `<h3>עם מספר</h3>${guiseGrid(["dot", "shirt", "body"])}<h3>עם הפנים מהסגל</h3>${guiseGrid(["face", "ring", "both"])}${why ? `<p class="hint">${why}</p>${squad.some(p => p.photo) ? "" : `<div class="hist"><button data-act="team" data-k="squad">לסגל</button></div>`}` : ""}`;
}
/* מקום אחד לכל מה שקשור לאיך הלוח נראה */
let viewTab = "players";
const VIEWS = { players: "שחקנים", pitch: "מגרש", style: "סגנון" };
const tabs = (act, list, on) => `<div class="seg tabs" role="tablist">${list.map(([k, t]) => `<button role="tab" data-act="${act}" data-k="${k}" class="${k === on ? "on" : ""}" aria-selected="${k === on}">${esc(t)}</button>`).join("")}</div>`;
const naming = () => !prefs.names ? "off" : prefs.plate ? "plate" : "text";
const viewSheet = () => ["תצוגה", tabs("view", Object.entries(VIEWS), viewTab) + ({
  players: () => `${guisePart()}
  <h3>גודל</h3><div class="seg">${[[.4, "קטן מאוד"], [.6, "קטן"], [1, "רגיל"], [1.5, "גדול"]].map(([v, t]) => `<button data-act="sizeTo" data-k="${v}" class="${Math.abs(sizeNow() - v) < .03 ? "on" : ""}">${t}</button>`).join("")}</div>
  <label class="sl fine"><span>כוונון<b id="z-size-v">${Math.round(sizeNow() * 100)}%</b></span><input type="range" id="z-size" min="0.25" max="2.4" step="0.05" value="${sizeNow()}"></label>
  <h3>שמות</h3><div class="seg">${[["text", "כיתוב"], ["plate", "תווית לבנה"], ["off", "בלי"]].map(([k, t]) => `<button data-act="naming" data-k="${k}" class="${naming() === k ? "on" : ""}">${t}</button>`).join("")}</div>`,
  pitch: () => `<h3>מה רואים</h3>${areaPics()}<label class="sl fine"><span>זום<b id="z-pitch-v">${Math.round((board.cam?.z || 1) * 100)}%</b></span><input type="range" id="z-pitch" min="1" max="5" step="0.05" value="${board.cam?.z || 1}"></label>
  <h3>מבט</h3>${pics("tilt", [["false", "מלמעלה"], ["true", "מהיציע"]])}
  <h3>צבע</h3>${pics("look", [["grass", "דשא"], ["night", "לילה"], ["paper", "אפור"], ["white", "לבן"]]).replace("pics", "pics small4")}
  <h3>כיוון</h3>${seg("orient", [["auto", "אוטומטי"], ["tall", "לאורך"], ["wide", "לרוחב"]])}`,
  style: () => `${board.mode !== "lineup" && !isTrain(board) && !board.ro ? `<h3>סגנון מוכן</h3>${rows([["house", "כמו הסרטונים שלנו", "לוח אפור, תוויות ותנועה רציפה", "play"], ["mine", prefs.mine ? "עדכון הסגנון הקבוע" : "לפתוח ככה כל לוח חדש", "הצבעים, הגודל והשחקנים מהלוח הזה", "copy"], ...(prefs.mine ? [["mineOff", "ביטול הסגנון הקבוע", "", "x"]] : [])])}` : ""}
  <h3>קו מקווקו מסמן</h3>${seg("dash", [["run", "תנועה"], ["pass", "מסירה"]])}<h3>עקבות מהשלב הקודם</h3>${seg("ghost", [["true", "מוצגות"], ["false", "מוסתרות"]])}`
})[viewTab](), () => {
  $("body").querySelectorAll("canvas[data-demo]").forEach(demo);
  if ($("z-size")) $("z-size").oninput = e => { setSize(+e.target.value); $("z-size-v").textContent = Math.round(sizeNow() * 100) + "%"; };
  if ($("z-pitch")) $("z-pitch").oninput = e => { const z = +e.target.value; setCam(z, geo.from(...geo.mid), geo.mid); $("z-pitch-v").textContent = Math.round(z * 100) + "%"; };
}];
/* פעולות על הלוח הזה, בלי הגדרות מראה */
const menuSheet = () => [board.title, rows([...(board.ro ? [] : isTrain(board) ? [["plan", "פרטי האימון", "תאריך, נושא וסדר התרגילים", "list"]] : [["rename", "שינוי שם", "", "edit"]]), ["showNow", "הצגה לשחקנים", "מסך מלא", "screen"], ["dupBoard", isTrain(board) ? "שכפול האימון" : "שכפול הלוח", "", "copy"], ...(board.ro ? [] : [dirRow(board), ["flip", "היפוך צד", isTrain(board) ? "רק התרגיל הזה" : "ימין לשמאל, כולל החצים", "swap"], ...(board.mode === "still" ? [["toAnim", "הפיכה לאנימציה", "מוסיפים שלבים", "play"]] : []), ...(board.mode === "anim" ? [["toStill", "שמירת השלב כתמונה", "לוח נפרד, בלי אנימציה", "photo"]] : [])]), ...(innerWidth >= 1080 && innerHeight >= 600 && !board.ro ? [["panel", prefs.side ? "סגירת לוח הפרטים" : "לוח פרטים בצד", "כל השחקנים והשלבים ליד המגרש", "panel"]] : []), ["club", "המועדון שלי", "סמל, שם המועדון והקבוצה", "home"], ["home", "דף הבית", "", "house"]])];
const boardMenuSheet = id => { const b = boards.find(b => b.id === id); return [b.title, rows([["openBoard", "פתיחה", "", "edit", id], ["dupBoard", "שכפול", "", "copy", id], ...(cloud.session || LOCAL ? [["shareCrew", "שיתוף עם הצוות", (b.to || []).length ? "משותף עם " + (b.to || []).map(i => callName(crew().find(p => p.id === i))).join(", ") : "", "share", id]] : []), dirRow(b), ["delBoard", "מחיקה", "", "erase", id]])]; };

/* ---------- מסך פתיחה ---------- */
const lobbyOpen = () => document.body.classList.contains("lobby");
const when = t => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? "עודכן היום" : d === 1 ? "עודכן אתמול" : `עודכן ב־${new Date(t).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" })}`; };
const steps_ = n => n === 1 ? "שלב אחד" : n + " שלבים";
const STARTS = { anim: [["empty", "מגרש ריק", "מתחילים לצייר"], ["433", "מכבי ב־4-3-3", "קבוצה אחת"], ["both", "11 על 11", "שתי קבוצות מסודרות"], ["own", "יציאה מאחור", "החצי שלנו, מול לחץ"]],
  still: [["empty", "מגרש ריק", "ציור חופשי ושחקנים"], ["433", "מכבי ב־4-3-3", "קבוצה אחת"], ["both", "11 על 11", "שתי קבוצות מסודרות"], ["own", "יציאה מאחור", "החצי שלנו, מול לחץ"]], lineup: [["433", "4-3-3", "הרכב חדש"], ["4231", "4-2-3-1", "הרכב חדש"], ["442", "4-4-2", "הרכב חדש"], ["352", "3-5-2", "הרכב חדש"]] };
const ROOMS = { all: "הלוחות שלי", train: "אימונים", set: "נייחים", anim: "אנימציות", still: "תמונות טקטיות", lineup: "הרכבים" };
const MODES = { train: "אימון", set: "נייח", anim: "אנימציה", still: "תמונה", lineup: "הרכב" };
let room = "all", heroRun = 0;
const place = i => document.body.classList.toggle("lobby", i);
/* מסך עם רשימות: כל כניסה בשער מובילה לחדר שלה */
/* "הלוחות שלי" מסודר בתיקיות: אחת לכל קטגוריה, ואחת למה ששותף איתי */
const FOLDERS = ["train", "anim", "set", "still", "lineup"], inFolder = k => boards.filter(b => kindOf(b) === k), count_ = (n, one, many) => n === 1 ? one : `${n} ${many}`;
function folderCards() {
  const all = [...FOLDERS.map(k => [k, ROOMS[k], inFolder(k).sort((a, b) => b.updated - a.updated)]), ["shared", "שותפו איתי", cloud.sharedIn.map(s => readBoard(s.data))]].filter(f => f[2].length);
  return { all, html: `<div class="cards folders" id="c-folders">${all.map(([k, t, l]) => `<div class="card folder"><button data-act="enter" data-k="all/${k}"><span class="pile n${Math.min(3, l.length)}">${l.slice(0, 3).map(() => "<canvas></canvas>").join("")}</span><strong>${t}</strong><small>${k === "train" ? count_(l.length, "אימון אחד", "אימונים") : count_(l.length, "לוח אחד", "לוחות")}</small></button></div>`).join("")}</div>` };
}
function openLobby(to = room) {
  into = null; const [base, sub] = to.split("/"); if (sub?.startsWith("d_")) { const d = dirOf(sub.slice(2)); if (d) return openDir(d); to = "all"; } else if (sub && !(sub === "shared" ? cloud.sharedIn : inFolder(sub)).length) to = "all"; const folder = to === "all" ? "" : sub || ""; if (folder) return openFolder(folder);
  room = to; stopPlay(); stale = false; closeSheet(); place(true); document.body.classList.remove("gate", "going"); heroRun++;
  const list = boards.filter(b => to === "all" || kindOf(b) === to).sort((a, b) => b.updated - a.updated), starts = to === "train" ? trainStarts() : STARTS[to] || STARTS.anim, sm = to === "train" || STARTS[to] ? to : "anim";
  const card = (act, k, title, info, more, v = "") => `<div class="card"><button data-act="${act}" data-k="${esc(k)}" data-v="${v}"><canvas></canvas><strong><bdi>${esc(title)}</bdi></strong><small>${esc(info)}</small></button>${more ? `<button class="more" data-act="boardMenu" data-k="${esc(k)}" aria-label="פעולות ללוח ${esc(title)}">${icon("more")}</button>` : ""}</div>`;
  const mine = list.length ? `${to === "all" ? `<div id="c-piles">${dirCards()}<h2>לפי סוג</h2>${folderCards().html}</div>` : "<h2>השמורים שלי</h2>"}<p id="none" hidden>לא נמצא לוח בשם הזה.</p><div class="cards" id="c-mine" ${to === "all" ? "hidden" : ""}>${list.map(b => card("openBoard", b.id, b.title, `${to === "all" ? MODES[kindOf(b)] + ", " : b.mode === "anim" ? steps_(b.steps.length) + ", " : ""}${isTrain(b) ? trainInfo(b) + (b.plan?.date ? ", " + dayOf(b.plan.date) : "") : when(b.updated)}`, true)).join("")}</div>` : "";
  const fresh = to === "all" ? "" : to === "set" ? `<h2>נייח חדש</h2><div class="cards" id="c-sets">${SETS.map((p, i) => card("make", "s" + i, p.name, p.info)).join("")}${card("make", "sx", "נייח מאפס", "שליש התקפי וכדור")}</div>` : `<h2>${to === "lineup" ? "הרכב חדש" : to === "train" ? "אימון חדש" : "מתחילים חדש"}</h2><div class="cards" id="c-start">${starts.map(([k, t, i]) => card("make", k, t, i, false, sm)).join("")}</div>`;
  $("lobby").innerHTML = `<div class="bar2"><button class="backto" data-act="back">${icon("prev")}דף הבית</button><h1>${ROOMS[to]}</h1>${to === "all" ? `<button class="present" data-act="showMany">${icon("screen")}הצגה</button>` : to === "train" ? `<button class="present" data-act="lib">${icon("list")}מאגר תרגילים</button>` : ""}${list.length > 8 ? `<input type="search" id="find" placeholder="חיפוש לפי שם" aria-label="חיפוש לוח לפי שם" autocomplete="off">` : ""}</div><div class="wrap">${fresh}${mine}${to === "anim" ? `<h2>מהלכים מוכנים</h2><div class="cards" id="c-plays">${PLAYS.map((p, i) => card("make", i, p.name, p.info)).join("")}</div>` : ""}<div class="end"></div></div>`;
  shots.disconnect(); const fill = (id, bs, i) => $(id)?.querySelectorAll("canvas").forEach((c, j) => { c._shot = [bs[j], i]; shots.observe(c); });
  fill("c-mine", list, 1); if (to === "train") $("c-mine")?.querySelectorAll("canvas").forEach(c => c._shot[1] = 0); if (to === "all") fillDirs(); if (to === "all") folderCards().all.forEach(([, , l], i) => $("c-folders").children[i].querySelectorAll("canvas").forEach((c, j) => { c._shot = [l[j], isTrain(l[j]) ? 0 : 1]; shots.observe(c); })); if (to === "set") fill("c-sets", [...SETS, { make: blankSet }].map(p => p.make()), 0); else fill("c-start", starts.map(([k]) => starter(k, sm)), 0); if (to === "anim") fill("c-plays", PLAYS.map(p => p.make()), 1);
  if ($("find")) $("find").oninput = e => { const q = e.target.value.trim().toLowerCase(); let n = 0; [...$("c-mine").children].forEach((c, i) => { const on = `${list[i].title} ${list[i].dir?.name || ""}`.toLowerCase().includes(q); c.hidden = !on; n += on; }); $("none").hidden = n > 0; if (to === "all") { $("c-piles").hidden = $("c-folders").hidden = !!q; $("c-mine").hidden = !q; $("none").hidden = !q || n > 0; } $("lobby").scrollTop = $("none").offsetTop > 400 ? $("lobby").scrollTop : 0; };
  $("lobby").scrollTop = 0;
}
function openFolder(k) {
  room = "all/" + k; stopPlay(); stale = false; closeSheet(); place(true); document.body.classList.remove("gate", "going"); heroRun++;
  const shared = k === "shared", list = shared ? cloud.sharedIn.map(s => readBoard(s.data)) : inFolder(k).sort((a, b) => k === "train" ? (b.plan?.date || "").localeCompare(a.plan?.date || "") || b.updated - a.updated : b.updated - a.updated);
  const info = (b, i) => shared ? `${MODES[kindOf(b)]}, ${cloud.sharedIn[i].from}` : isTrain(b) ? trainInfo(b) + (b.plan?.date ? ", " + dayOf(b.plan.date) : "") : (b.mode === "anim" && !b.set ? steps_(b.steps.length) + ", " : "") + when(b.updated);
  const id = (b, i) => shared ? cloud.sharedIn[i].owner + cloud.sharedIn[i].id : b.id;
  $("lobby").innerHTML = `<div class="bar2"><button class="backto" data-act="back">${icon("prev")}חזרה</button><h1>${shared ? "שותפו איתי" : ROOMS[k]}</h1>${list.length > 8 ? `<input type="search" id="find" placeholder="חיפוש לפי שם" aria-label="חיפוש לוח לפי שם" autocomplete="off">` : ""}</div><div class="wrap"><p id="none" hidden>לא נמצא לוח בשם הזה.</p><div class="cards" id="${shared ? "c-shared" : "c-mine"}">${shared ? "" : `<div class="card new"><button data-act="enter" data-k="${k}"><span>${icon("plus")}</span><strong>${{ train: "אימון חדש", anim: "אנימציה חדשה", set: "נייח חדש", still: "תמונה חדשה", lineup: "הרכב חדש" }[k]}</strong></button></div>`}${list.map((b, i) => `<div class="card" data-t="${esc(b.title.toLowerCase())}"><button data-act="${shared ? "openShared" : "openBoard"}" data-k="${esc(id(b, i))}"><canvas></canvas><strong><bdi>${esc(b.title)}</bdi></strong><small>${esc(info(b, i))}</small></button><button class="more" ${shared && cloud.sharedIn[i].crew ? "hidden" : ""} data-act="${shared ? "leaveShare" : "boardMenu"}" data-k="${esc(id(b, i))}" aria-label="${shared ? "הסרת" : "פעולות ללוח"} ${esc(b.title)}">${icon(shared ? "x" : "more")}</button></div>`).join("")}</div><div class="end"></div></div>`;
  shots.disconnect(); $("lobby").querySelectorAll(".card canvas").forEach((c, i) => { c._shot = [list[i], isTrain(list[i]) ? 0 : 1]; shots.observe(c); });
  if ($("find")) $("find").oninput = e => { const q = e.target.value.trim().toLowerCase(); let n = 0; $("lobby").querySelectorAll("[data-t]").forEach(c => { c.hidden = !c.dataset.t.includes(q); n += !c.hidden; }); const add = $("lobby").querySelector(".card.new"); if (add) add.hidden = !!q; $("none").hidden = n > 0; };
  $("lobby").scrollTop = 0;
}
/* מציירים רק מה שקרוב למסך, ומשחררים את מה שנגלל. בלי זה מאות לוחות גומרים את הזיכרון באייפד */
const shots = new IntersectionObserver(es => es.forEach(({ target: c, isIntersecting: on }) => { if (on) shotOf(c, ...c._shot); else if (c.width > 1) c.width = c.height = 1; }), { rootMargin: "500px 0px" });
function shotOf(c, b, i) {
  const w = c.clientWidth, h = c.clientHeight, x = c.getContext("2d"), d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; x.scale(d, d);
  const s = b.steps[Math.min(i, b.steps.length - 1)], view = viewOf(b, s);
  drawBoard(x, w, h, b, s, { bare: true, dash: prefs.dash, cam: isTrain(b) ? s.drill?.cam : null, roomy: isTrain(b), look: prefs.look, token: prefs.token, tilt: b.mode !== "still" && !b.set, big: b.mode === "lineup" ? 1.15 : b.set ? .62 : isTrain(b) ? drillBig(s) : 1, names: false, view, vertical: !!b.set || view === "own" });
}

/* ---------- מסך הפתיחה: העיגול המרכזי ----------
   הסמל על נקודת האמצע, השחקנים סביב העיגול כמו לפני פתיחת משחק, והתפריט לצידם */
const gateOpen = () => document.body.classList.contains("gate");
function nextMatch() {
  const d = new Date(), today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  return boards.filter(b => b.mode === "lineup" && b.match?.date >= today).sort((a, b) => (a.match.date + (a.match.time || "")).localeCompare(b.match.date + (b.match.time || "")))[0];
}
/* דף הכניסה. שתי הנקודות של ה־i הן שני שחקנים, והכדור עובר ביניהן מעל השם */
const MARK = "M314 -645V0H254V-645H20V-698H548V-645ZM943 0Q910 0 895 -17Q880 -34 878 -63V-81H873Q856 -38 817 -13Q778 12 718 12Q637 12 593 -28Q549 -67 549 -139Q549 -207 598 -247Q646 -287 757 -287H875V-347Q875 -474 744 -474Q693 -474 659 -452Q625 -431 604 -391L568 -421Q589 -466 632 -495Q676 -524 746 -524Q836 -524 884 -479Q932 -434 932 -353V-50H1001V0ZM726 -37Q757 -37 784 -45Q811 -53 832 -68Q852 -82 864 -102Q875 -123 875 -149V-244H755Q678 -244 644 -220Q609 -195 609 -152V-128Q609 -83 641 -60Q673 -37 726 -37ZM1298 12Q1192 12 1134 -58Q1077 -128 1077 -256Q1077 -384 1134 -454Q1192 -524 1298 -524Q1369 -524 1413 -493Q1457 -462 1480 -411L1432 -387Q1414 -429 1382 -451Q1349 -473 1298 -473Q1220 -473 1179 -423Q1138 -373 1138 -292V-220Q1138 -139 1179 -89Q1220 -39 1298 -39Q1351 -39 1387 -62Q1423 -85 1445 -128L1487 -100Q1462 -49 1416 -18Q1369 12 1298 12ZM1702 0Q1671 0 1655 -17Q1639 -34 1639 -63V-462H1550V-512H1608Q1629 -512 1636 -520Q1644 -529 1644 -551V-655H1696V-512H1812V-462H1696V-50H1804V0ZM1949 -512H2006V0H1949ZM2641 -328H2258V0H2198V-698H2258V-381H2641V-698H2701V0H2641ZM3245 0Q3212 0 3197 -17Q3182 -34 3180 -63V-81H3175Q3158 -38 3119 -13Q3080 12 3020 12Q2939 12 2895 -28Q2851 -67 2851 -139Q2851 -207 2900 -247Q2948 -287 3059 -287H3177V-347Q3177 -474 3046 -474Q2995 -474 2961 -452Q2927 -431 2906 -391L2870 -421Q2891 -466 2934 -495Q2978 -524 3048 -524Q3138 -524 3186 -479Q3234 -434 3234 -353V-50H3303V0ZM3028 -37Q3059 -37 3086 -45Q3113 -53 3134 -68Q3154 -82 3166 -102Q3177 -123 3177 -149V-244H3057Q2980 -244 2946 -220Q2911 -195 2911 -152V-128Q2911 -83 2943 -60Q2975 -37 3028 -37ZM3420 -512H3477V0H3420ZM3687 -462H3599V-512H3687V-655Q3687 -694 3706 -717Q3726 -740 3767 -740H3857V-690H3744V-512H3857V-462H3744V0H3687ZM4324 0Q4291 0 4276 -17Q4261 -34 4259 -63V-81H4254Q4237 -38 4198 -13Q4159 12 4099 12Q4018 12 3974 -28Q3930 -67 3930 -139Q3930 -207 3978 -247Q4027 -287 4138 -287H4256V-347Q4256 -474 4125 -474Q4074 -474 4040 -452Q4006 -431 3985 -391L3949 -421Q3970 -466 4014 -495Q4057 -524 4127 -524Q4217 -524 4265 -479Q4313 -434 4313 -353V-50H4382V0ZM4107 -37Q4138 -37 4165 -45Q4192 -53 4212 -68Q4233 -82 4244 -102Q4256 -123 4256 -149V-244H4136Q4059 -244 4024 -220Q3990 -195 3990 -152V-128Q3990 -83 4022 -60Q4054 -37 4107 -37Z", DOTS = [[1977, -692], [3448, -692]], PEAK = [2712, -1430];
const wordmark = () => `<svg id="mark" viewBox="-20 -1130 4446 1150" role="img" aria-label="TactiHaifa"><path d="${MARK}"/><path class="pass"/>${DOTS.map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="54"/>`).join("")}<circle class="ball" r="66"/></svg>`;
/* רענון: מסנכרן, בודק אם יש גרסה חדשה, ואם יש עובר אליה מיד */
const redoButton = () => `<button class="redo" data-act="refresh" aria-label="רענון" title="רענון"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 5v5h-5"/><path d="M19.4 10A8 8 0 1 0 20 13.500"/></svg></button>`;
let redoing = false;
async function newVersion() {
  const r = await Promise.resolve().then(() => navigator.serviceWorker?.getRegistration()).catch(() => null); if (!r) return false;
  try { await r.update(); } catch { return null; }
  const w = r.installing || r.waiting; if (!w) return false;
  return new Promise(ok => { const t = setTimeout(() => ok(null), 40000), see = () => { if (w.state === "activated" || w.state === "redundant") { clearTimeout(t); ok(w.state === "activated" || null); } }; w.addEventListener("statechange", see); see(); });
}
async function refreshAll() {
  if (redoing) return; redoing = true;
  const spin = on => document.querySelectorAll(".redo").forEach(b => { b.classList.toggle("wait", on); b.setAttribute("aria-busy", on); }), t = setInterval(() => spin(true), 300); spin(true);
  try {
    const door = !!$("door"), live = cloud.session && !cloud.session.expired;
    if (live && door) await loadCrew().catch(() => {}); else if (live) await sync(true);
    const v = await newVersion(); if (v) return toast("נכנסת גרסה חדשה");
    if (navigator.onLine === false || v === null || live && !door && cloud.state !== "ok") return toast(live && !door && cloud.state !== "ok" ? cloudLine() : "אין חיבור כרגע. נסו שוב עוד מעט");
    if (live && !door && gateOpen() && !$("sheet").open) openGate(); toast("הכול מעודכן");
  } finally { clearInterval(t); spin(false); redoing = false; }
}
const topColor = c => document.querySelector("meta[name=theme-color]")?.setAttribute("content", c);
function openLogin() {
  if ($("door")) return;
  topColor("#17573F");
  stopPlay(); closeSheet(); place(true); document.body.classList.add("gate"); document.body.classList.remove("going");
  const d = raw.get("v3_door") || {}, logo = [d.crest, store.get("v3_crest")].find(c => /^data:image\/png;base64,[\w+/=]+$/.test(c || "")) || "", need = "required", list = LOCAL || cloud.session && !cloud.session.expired;
  $("lobby").innerHTML = `<div class="gatein portal" id="door"><div class="tops">${redoButton()}</div>
    <div class="stack">${logo ? `<img class="badge" src="${logo}" alt="סמל המועדון">` : ""}<h1>${wordmark()}</h1><p class="club">${esc(((c, t) => t && t.includes(c) ? t : [c, t].filter(Boolean).join(", "))(d.club || prefs.club || "", d.team || prefs.team || ""))}</p>
      ${list ? crewDoor() : `<form data-act="signIn" id="login">
        <div class="bar"><label><span>אימייל</span><input type="email" id="a-email" inputmode="email" autocapitalize="off" autocomplete="username" dir="ltr" ${need} value="${esc(cloud.session?.user.email || d.email || "")}"></label>
          <label><span>סיסמה</span><input type="password" id="a-pass" autocomplete="current-password" dir="ltr" ${need}><button type="button" id="a-eye" aria-label="הצגת הסיסמה" aria-pressed="false">הצגה</button></label>
          <button class="go">התחברות</button></div>
        <p id="a-msg" role="alert">${cloud.session?.expired ? "החיבור פג. התחברו שוב, העבודה שלכם שמורה." : ""}</p>
        <small>אין לך משתמש או ששכחת סיסמה? פנה למנהל הצוות.</small></form>`}</div></div>`;
  if ($("a-eye")) $("a-eye").onclick = () => { const p = $("a-pass"), on = p.type === "password"; p.type = on ? "text" : "password"; $("a-eye").textContent = on ? "הסתרה" : "הצגה"; $("a-eye").setAttribute("aria-pressed", on); };
  $("lobby").scrollTop = 0; runDoor(++heroRun);
}
function runDoor(run) {
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches, t0 = performance.now(), svg = $("mark"), pass = svg.querySelector(".pass"), ball = svg.querySelector(".ball"), dots = svg.querySelectorAll(".dot");
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], smooth = u => u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
  /* כמה מהקשת כבר עבר הכדור, מ־from אל to */
  const fly = (from, to, u, fade) => { const c = mix(from, PEAK, u), at = mix(c, mix(PEAK, to, u), u); pass.setAttribute("d", `M${from}Q${c} ${at}`); pass.style.opacity = fade; ball.setAttribute("cx", at[0]); ball.setAttribute("cy", at[1]); };
  const frame = now => {
    if (run !== heroRun || !$("door")) return;
    if (still) return fly(DOTS[0], DOTS[1], 1, .9);
    const t = (now - t0 - 500) % 5200, side = t > 2600 ? 1 : 0, q = Math.max(0, t - side * 2600), u = clamp(q / 1250, 0, 1);
    fly(DOTS[side], DOTS[1 - side], smooth(u), 1 - clamp((q - 1350) / 700, 0, 1));
    dots.forEach((c, i) => { const hit = i === side ? clamp(1 - q / 320, 0, 1) : clamp(1 - Math.abs(q - 1290) / 260, 0, 1); c.setAttribute("r", 54 + 26 * hit); });
    requestAnimationFrame(frame);
  };
  frame(performance.now());
}
function openGate() { into = null;
  if (needLogin()) return openLogin();
  topColor("#0B100E");
  stopPlay(); closeSheet(); place(true); document.body.classList.add("gate"); document.body.classList.remove("going");
  const n = m => boards.filter(b => kindOf(b) === m).length, game = nextMatch();
  const pick = (k, t, info) => `<button class="pick" data-act="enter" data-k="${k}"><b>${t}</b><small>${info}</small></button>`;
  const line = (act, k, i, t, info) => `<button class="way" data-act="${act}" data-k="${esc(k)}">${icon(i)}<b>${t}</b><small>${esc(info)}</small></button>`;
  $("lobby").innerHTML = `<div class="gatein home"><canvas id="field"></canvas><div class="shade"></div>
    <div class="tops"><button id="who" data-act="account" class="${cloud.session || LOCAL ? "in" : ""}">${cloud.session || LOCAL ? `<span class="pface">${faceOf(prefs.me)}</span><span><b>${esc(prefs.me?.name || "המשתמש שלי")}</b><small data-cloud>${esc(cloudLine())}</small></span>` : `${icon("user")}<b>התחברות</b>`}</button>${redoButton()}</div>
    <div class="gmain"><div class="brand"><button id="crest" class="${crest ? "has" : ""}" data-act="club" aria-label="סמל ושם המועדון">${crest ? `<img src="${crest.src}" alt="סמל המועדון">` : icon("plus")}</button><button id="clubname" data-act="club"><h1>${esc(prefs.club)}</h1><span>${esc(prefs.team || "TactiHaifa")}</span></button></div>
      <div class="picks">${pick("train", "אימונים", "תרגילים, קבוצות ודף להדפסה")}${pick("anim", "אנימציה", "מהלך שזז, שלב אחרי שלב")}${pick("set", "נייחים", "קרנות, חופשיות ופנדל")}${pick("still", "תמונה טקטית", "מגרש אחד, בלי תנועה")}</div>
      <button class="resume" data-act="resume"><b>המשך</b><span>${esc(board.title)}${touched() ? ", לא נשמר" : ""}</span>${icon("next")}</button>
      <div class="ways">${line("enter", "lineup", "list", "הרכב", n("lineup") ? (n("lineup") === 1 ? "הרכב אחד" : n("lineup") + " הרכבים") : "ספסל וכרזה")}${line("team", "squad", "team", "הסגל", squad.length ? squad.length + " שחקנים" : "טעינת שחקנים")}${line("enter", "all", "home", "הלוחות שלי", (boards.length === 1 ? "לוח אחד" : boards.length + " לוחות") + (cloud.sharedIn.length ? `, ${cloud.sharedIn.length} שותפו איתי` : ""))}${game ? line("openBoard", game.id, "ball", "המשחק הבא", matchLine(game)) : ""}</div></div>
    <div id="hole"></div>
    ${squad.some(p => photos[p.photo]) ? `<div id="crowd" aria-label="הסגל"><button class="mate fitcard" data-act="fitList" style="--i:0"><span class="fitbox"><b id="fitn">${fit()}</b><i>מתוך ${squad.length}<br>זמינים</i></span><span>סימון זמינות</span></button>${squad.filter(p => photos[p.photo]).map((p, i) => `<button class="mate ${isOut(p) ? "out" : ""}" data-act="mate" data-k="${esc(p.id)}" style="--i:${Math.min(i + 1, 16)}"><canvas data-mate="${esc(p.photo)}"></canvas><small>${NOT}</small><span>${esc(p.name)}</span><em>${isOut(p) ? esc(whyLine(p)) : ""}</em></button>`).join("")}</div>` : ""}</div>`;
  $("lobby").scrollTop = 0; if ($("crowd")) $("crowd").onwheel = e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $("crowd").scrollLeft -= e.deltaY; };
  runGate(++heroRun);
}
/* הדף הראשי: המהלך האחרון רץ על המגרש, והסגל בשורת כרטיסים למטה */
function gatePlay() {
  const own = [board, ...boards].find(b => b.mode === "anim" && b.steps.length > 1); if (own) return own;
  return PLAYS[0].make();
}
function runGate(run) {
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches, play = gatePlay(), rate = play.pace || 1, t0 = performance.now(), base = { look: "night", token: prefs.token, names: false, dash: prefs.dash, vertical: false, tilt: true, view: play.view };
  const size = (c, top = 2) => { const w = c.clientWidth, h = c.clientHeight, d = Math.min(top, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); return [x, w, h]; };
  /* כרטיסי השחקנים מצוירים פעם אחת, כשהתמונה מוכנה */
  const waiting = new Set($("lobby").querySelectorAll("[data-mate]"));
  const mates = () => { for (const c of waiting) { const img = photoOfId(c.dataset.mate); if (!img || !c.clientWidth) continue; waiting.delete(c); const [x, w, h] = size(c); drawBust(x, w, h, img); } };
  let prev = -99;
  const frame = now => {
    if (run !== heroRun || !gateOpen()) return;
    if (now - prev > 32 && !document.hidden) {
      prev = now; const t = Math.max(0, now - t0), f = $("field"), [x, w, h] = size(f, 1.5), a = f.getBoundingClientRect(), b = $("hole").getBoundingClientRect(), inset = { t: Math.round(b.top - a.top), l: Math.round(b.left - a.left), r: Math.round(a.right - b.right), b: Math.round(a.bottom - b.bottom) };
      drawBoard(x, w, h, play, sceneAt(play, still ? 1500 : t % (duration(play, rate) + 1400), rate).scene, { ...base, inset });
      if (waiting.size) mates();
    }
    if (!still) requestAnimationFrame(frame);
  };
  frame(performance.now()); if (still) setTimeout(() => { if (run === heroRun) mates(); }, 400);
}
/* גוזרים כל תמונה לפי רוחב הראש, כדי שכולם ייראו באותו גודל */
const busts = new WeakMap();
function bust(img) {
  if (busts.has(img)) return busts.get(img);
  const N = 276, c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), soft = sticker(img).whole; c.width = c.height = N;
  if (soft) x.drawImage(soft, 0, 0);
  else { /* רקע מורכב: משאירים רק את אזור הפנים, עם קצה רך */ x.drawImage(img, 0, 0, N, N); x.globalCompositeOperation = "destination-in"; x.setTransform(N * .36, 0, 0, N * .5, N / 2, N * .5); const g = x.createRadialGradient(0, 0, .78, 0, 0, 1); g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(-2, -2, 4, 4); x.setTransform(1, 0, 0, 1, 0, 0); }
  x.globalCompositeOperation = "source-atop"; x.fillStyle = "rgba(6,40,28,.1)"; x.fillRect(0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data, rows = [], solid = y => { let n = 0; for (let i = 0; i < N; i += 2) if (d[(y * N + i) * 4 + 3] > 240) n++; return n > 8; }; for (let y = 0; y < N; y += 2) { let l = -1, r = -1; for (let i = 0; i < N; i += 2) if (d[(y * N + i) * 4 + 3] > 120) { if (l < 0) l = i; r = i; } if (r > l) rows.push([y, l, r]); }
  const mid = rows.slice(Math.floor(rows.length * .15), Math.max(1, Math.floor(rows.length * .5))), med = f => mid.map(f).sort((p, q) => p - q)[mid.length >> 1] || 0;
  let end = N - 1; while (end > 60 && !solid(end)) end--;
  const out = { c, end, top: rows[0]?.[0] || 0, head: Math.max(60, med(q => q[2] - q[1])), cx: med(q => (q[1] + q[2]) / 2) || N / 2 };
  busts.set(img, out); return out;
}
/* נכנסים דרך העיגול אל המגרש */
function through(f) {
  if (!gateOpen() || matchMedia("(prefers-reduced-motion:reduce)").matches) { document.body.classList.remove("gate"); f(); return; }
  document.body.classList.add("going"); setTimeout(() => { document.body.classList.remove("gate", "going"); f(); }, 420);
}
function closeLobby() { document.body.classList.remove("lobby", "gate", "going"); heroRun++; $("lobby").innerHTML = ""; sideKey = ""; render(); }
const blankSet = () => { const b = newBoard("נייח חדש"); b.view = "third"; b.set = "att"; b.size = .55; b.steps[0].markers.push(P_("ball", "", 94, 34)); return b; };
const stretch = m => { m.x = .07 + (m.x - .05) * 1.85; return m; };
/* יציאה מאחור: 4-2-3-1 מול לחץ גבוה, מבט על החצי שלנו */
const BUILD = { home: [[1, 2, 34], [6, 6, 21], [5, 6, 47], [4, 14, 9], [2, 14, 59], [8, 23, 25], [7, 22, 41], [10, 38, 34], [11, 50.5, 18], [9, 51, 35], [3, 50.5, 49]], away: [[1, 101, 34], [9, 17, 33], [7, 18.5, 13], [11, 22, 53], [8, 30, 28], [10, 30, 42], [6, 42.5, 34], [2, 45, 11], [3, 45, 57], [4, 50, 24], [5, 50.5, 43]] };
/* הסגנון הקבוע של המשתמש: צבעים, גודל, קצב, ומי משחק איפה */
function dress(b) {
  const s = prefs.mine; if (!s || b.mode === "lineup") return b;
  for (const k of ["home", "away"]) if (s[k]) b[k] = { ...b[k], ...s[k] };
  if (s.hold !== undefined && b.mode === "anim") b.hold = s.hold; if (!b.set && s.size) b.size = b.view === "full" ? s.size : +(s.size * .85).toFixed(2);
  const spots = b.steps[0].markers.filter(m => m.kind === "home"), pairs = (s.xi || []).filter(p => squad.some(q => q.id === p.pid && !isOut(q))).flatMap(p => spots.map(m => ({ p, m, d: metres(p, m) + (!!p.gk !== !!m.gk ? 99 : 0) }))).sort((a, b) => a.d - b.d), done = new Set();
  if (spots.length >= 10) for (const { p, m } of pairs) if (!done.has(p) && !done.has(m)) { done.add(p); done.add(m); enter(m, squad.find(q => q.id === p.pid)); }
  return b;
}
const starter = (k, mode) => mode === "train" ? withoutOut(trainStart(k)) : dress(starterOf(k, mode));
function starterOf(k, mode = "anim") {
  const b = newBoard(mode === "lineup" ? "הרכב למשחק" : mode === "still" ? "תמונה טקטית" : "לוח חדש"), f = { 4231: "4-2-3-1", 442: "4-4-2", 352: "3-5-2" }[k] || "4-3-3"; b.mode = mode;
  if (k !== "empty") b.steps[0].markers = formationMarkers(f, "home"); if (k === "both") b.steps[0].markers.push(...formationMarkers("4-4-2", "away"));
  if (mode === "anim") b.hold = 0;
  if (k === "own") { b.title = "יציאה מאחור"; b.view = "own"; b.size = .7; b.steps[0].markers = ["home", "away"].flatMap(q => BUILD[q].map(([n, x, y]) => P_(q, String(n), x, y))); b.steps[0].markers.push(P_("ball", "", 6, 33)); }
  if (mode === "lineup") { b.steps[0].markers.forEach(stretch); b.bench = []; b.match = {}; for (const m of b.steps[0].markers) { const p = squad.find(p => p.number === m.number); if (p && !isOut(p)) enter(m, p); } }
  return b;
}
/* ---------- הרכב למשחק ---------- */
const matchLine = (b = board) => { const m = b.match || {}, d = m.date ? new Date(m.date + "T12:00") : null; return [m.opp && "מול " + m.opp, d && d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" }), m.time, m.place].filter(Boolean).join(", "); };
const benchList = () => (board.bench || []).map(i => squad.find(p => p.id === i)).filter(p => p && !onPitch(p));
function renderBench() {
  if (board.mode !== "lineup") { $("bench").innerHTML = ""; return; }
  $("bench").innerHTML = `<button class="info" data-act="match">${icon("edit")}<span>פרטי המשחק</span></button><div class="subs">${benchList().map(p => `<button data-act="benchEdit">${avatar(p)}<span>${esc(p.name)}</span></button>`).join("")}<button class="add" data-act="benchEdit">${icon("plus")}<span>ספסל</span></button></div>`;
  drawAvatars();
}
const matchSheet = () => { const m = board.match || {}; return ["פרטי המשחק", `<form data-act="saveMatch"><div class="f"><label>היריבה<input type="text" id="m-opp" maxlength="24" value="${esc(m.opp || "")}"></label></div><div class="f"><label>תאריך<input type="date" id="m-date" value="${esc(m.date || "")}"></label><label>שעה<input type="time" id="m-time" value="${esc(m.time || "")}"></label></div><div class="f"><label>מגרש<input type="text" id="m-place" maxlength="30" value="${esc(m.place || "")}"></label></div><button class="go">שמירה</button></form>`]; };
const benchSheet = () => { const [free, away] = byFit(squad.filter(p => !onPitch(p))), on = new Set(board.bench || []); return ["ספסל", squad.length ? `<p>מסמנים מי על הספסל. שחקנים שבהרכב לא מופיעים כאן.</p>${pickBar()}${pickList(free, p => `<li ${seekOf(p)}>${avatar(p)}<span>${esc(p.name)}${tagOf(p)}</span><button data-act="benchToggle" data-k="${esc(p.id)}" class="${on.has(p.id) ? "yes" : ""}">${on.has(p.id) ? "על הספסל" : "הוספה"}</button></li>`)}${outList(away)}` : `<p>כדי לבחור ספסל צריך קודם סגל.</p><button class="go" data-act="team" data-k="squad">לסגל</button>`, () => { drawAvatars(); wirePick(); }]; };
const areaNow = () => board.view === "own" ? (board.cam ? "" : "own") : board.view === "third" ? (board.cam ? "" : "third") : board.view === "full" ? (board.cam ? "" : "full") : !board.cam ? "half" : board.cam.x > .82 ? "box" : "";
const areaPics = () => `<div class="pics three">${[["full", "מגרש מלא"], ["half", "חצי התקפי"], ["own", "החצי שלנו"], ["third", "שליש התקפי"], ["box", "רחבה"]].map(([v, t]) => `<button data-act="area" data-k="${v}" class="${areaNow() === v ? "on" : ""}"><canvas data-demo="area" data-v="${v}"></canvas>${t}</button>`).join("")}</div>`;
const setSize = v => { board.size = v; last = JSON.stringify(board); save(); paint(); document.body.classList.toggle("draft", isDraft()); };
const lineupInfo = () => { const m = board.match || {}; return { club: [prefs.club, prefs.team].filter(Boolean).join(", "), vs: m.opp || "", when: matchLine().replace(/^מול [^,]*(, )?/, m.opp ? "" : "$&"), crest, bench: benchList().map(p => [p.number, p.name].filter(Boolean).join(" ")) }; };
const poster = (c, w, h, scene) => isTrain(board) ? drawPoster(c, w, h, { ...board, title: drillName(cur(), step) }, scene, drillLook()) : board.mode === "lineup" ? drawLineup(c, w, h, board, posterLook(), lineupInfo()) : drawPoster(c, w, h, board, scene, posterLook());
const drillLook = () => ({ ...posterLook(), sub: [cur().drill?.min ? cur().drill.min + " דקות" : "", cur().drill?.area].filter(Boolean).join(", ") || board.title });
const clubSheet = () => ["המועדון שלי", `<div class="shot"><span id="crestbox">${crest ? `<img src="${crest.src}" alt="">` : icon("plus")}</span><div><button data-act="crestPick">${crest ? "החלפת הסמל" : "הוספת סמל המועדון"}</button>${crest ? `<button data-act="crestOff">הסרת הסמל</button>` : ""}</div></div><p>הסמל יופיע בשער, בסרגל העליון ובכל תמונה וסרטון. עדיף קובץ PNG עם רקע שקוף.</p>
  <form data-act="saveClub"><div class="f"><label>שם המועדון<input type="text" id="c-club" maxlength="24" value="${esc(prefs.club)}"></label></div><div class="f"><label>שם הקבוצה<input type="text" id="c-team" maxlength="24" placeholder="למשל: נערים א׳" value="${esc(prefs.team)}"></label></div><button class="go">שמירה</button></form>`];
/* why: leave יוצאים, share רוצים לשתף, בלי ערך זו לחיצה על שמירה */
const keepSheet = why => { const had = !!stored(); return [why === "leave" ? "לשמור את השינויים?" : "שמירת הלוח", `${why === "leave" ? `<p>${had ? `שינית את "${esc(board.title)}" ועוד לא שמרת.` : "הלוח החדש עוד לא נשמר."}</p>` : why === "share" ? "<p>כדי לשתף, צריך קודם לשמור.</p>" : ""}<form data-act="saveKeep">${had ? "" : `<div class="f"><label>שם הלוח<input type="text" id="f-keep" maxlength="60" value="${esc(board.title)}"></label></div>${dirField()}`}<button class="go">שמירה</button></form>${why === "leave" ? `<button class="go alt" data-act="dropKeep">יציאה בלי לשמור</button>` : ""}`, () => { if ($("f-keep") && matchMedia("(pointer:fine)").matches) setTimeout(() => { $("f-keep")?.focus(); $("f-keep")?.select(); }, 60); }]; };
const renameSheet = () => ["שם הלוח", `<form data-act="saveTitle"><input type="text" id="f-title" maxlength="60" value="${esc(board.title)}" aria-label="שם הלוח"><button class="go">שמירה</button></form>`, () => $("f-title").select()];
const stepSheet = () => [`שלב ${step + 1}`, rows([...(board.steps.length > 1 ? [["times", "תזמון השחקנים", "מי יוצא קודם ומי אחריו", "clock"], ["pace", "מהירות", "של כל המהלך או של מעבר אחד", "play"]] : []), ["dupStep", "שכפול השלב", "אותם מיקומים וציורים"], ...(step ? [["stepBack", "הקדמה במקום אחד"]] : []), ...(step < board.steps.length - 1 ? [["stepFwd", "דחייה במקום אחד"]] : []), ...(board.steps.length > 1 ? [["delStep", "מחיקת השלב"]] : [])])];
const playerSheet = () => { const m = marker(selected); return ["פרטי שחקן", `<div class="shot"><canvas id="shot"></canvas><div><button data-act="photo">${photoId(m) ? "החלפת תמונה" : "הוספת תמונה"}</button>${photoId(m) ? `<button data-act="photoOff">הסרת התמונה</button>` : ""}</div></div><form data-act="savePlayer"><div class="f"><label class="num">מספר<input type="text" inputmode="numeric" id="f-num" maxlength="2" value="${esc(m.number)}"></label><label>שם<input type="text" id="f-name" maxlength="26" value="${esc(m.name)}"></label></div>
  <div class="seg"><button type="button" data-act="gk" data-v="0" class="${m.gk ? "" : "on"}">שחקן שדה</button><button type="button" data-act="gk" data-v="1" class="${m.gk ? "on" : ""}">שוער</button></div><button class="go">שמירה</button></form>`, drawAvatars]; };
const onPitch = p => cur().markers.some(m => inSquad(m) === p);
const freeSpot = () => { const half = board.view !== "full", mid = board.view === "own" ? .3 : half ? .74 : .5, gap = half ? .115 : .165, xs = half ? [0, 1, -1] : [0, 1, -1, 2, -2]; for (const y of [.82, .58, .34, .12]) for (const i of xs) { const q = { x: mid + i * gap, y }; if (!cur().markers.some(m => metres(m, q) < 10)) return q; } return { x: .5, y: .5 }; };
const enter = (m, p) => { Object.assign(m, { pid: p.id, number: isTrain(board) && m.number || p.number || m.number, name: p.name, gk: m.gk || !!p.gk }); delete m.photo; delete m.nick; if (p.nick) m.nick = p.nick; };
const avatar = p => `<span class="ava"><canvas data-ava="${esc(p.id)}"></canvas></span>`;
const subSheet = () => {
  const m = marker(selected), [bench, away] = byFit(squad.filter(p => !onPitch(p))), bare = !inSquad(m), others = cur().markers.filter(q => isPlayer(q) && q !== m && inSquad(q)).map(inSquad);
  if (!squad.length) return ["שיבוץ שחקן", `<p>עוד אין סגל. הוסיפו את השחקנים פעם אחת, והם יהיו זמינים בכל לוח.</p><button class="go" data-act="team" data-k="squad">לסגל</button>`];
  const line = (p, t) => `<li ${seekOf(p)}>${avatar(p)}<span>${esc(p.name)}${tagOf(p)}</span><button data-act="subIn" data-k="${esc(p.id)}">${t}</button></li>`;
  return [bare ? `מי ב${m.gk ? "שער" : `מספר ${m.number || "הזה"}`}${m.role ? ", " + m.role : ""}?` : `מי נכנס במקום ${m.name || m.number}?`,
    `${bare && !isTrain(board) && nextBare() ? `<div class="hist"><button data-act="skipBare">דילוג לשחקן הבא</button></div>` : ""}${pickBar()}${bench.length ? pickList(bench, p => line(p, "כניסה"), "", m.gk ? "first" : true) : `<p>כל הזמינים כבר על המגרש.</p>`}${others.length && !bare ? `<h3>החלפת מקומות עם</h3>${pickList(others, p => line(p, "החלפה"))}` : ""}${outList(away)}<p>${bare ? "השיבוץ" : "החילוף"} חל ${isTrain(board) ? "מהתרגיל הזה" : "מהשלב הזה"} והלאה.</p>`, () => { drawAvatars(); wirePick(); }];
};
const COLORS = ["#00633A", "#FFFFFF", "#E5432D", "#FFD21F", "#1757C2", "#5EC1F2", "#16181D", "#8B1E3F", "#F2822B", "#7B5CFA"];
const teamTabs = k => tabs("team", [["home", board.home.name], ["away", board.away.name], ["squad", "הסגל"]], k);
const teamWire = k => { const t = board[k]; return () => { drawAvatars(); wirePick(); wirePos(); $("body").querySelectorAll("canvas[data-demo]").forEach(demo);
    $("body").querySelectorAll("[data-nick]").forEach(el => el.onchange = () => {
      const p = squad.find(p => p.id === el.dataset.nick), v = el.value = el.value.trim(); if (v) p.nick = v; else delete p.nick;
      const was = touched(); for (const m of everyBoard().flatMap(b => b.steps.flatMap(s => s.markers.filter(m => inSquad(m) === p)))) { m.pid = p.id; if (v) m.nick = v; else delete m.nick; } if (!was) rebase(); commit(); save();
    });
    $("body").querySelectorAll("[data-num],[data-name]").forEach(el => el.onchange = () => {
      const p = squad.find(p => p.id === (el.dataset.num || el.dataset.name)), num = "num" in el.dataset, v = num ? el.value.replace(/\D/g, "") : el.value.trim();
      if (!num && !v) { el.value = p.name; return; }
      const taken = num && v && squad.find(q => q !== p && q.number === v);
      if (taken) { el.value = p.number; toast(`${v} כבר שייך ל${taken.name}`); return; }
      const was = touched(), linked = everyBoard().filter(b => !num || !isTrain(b)).flatMap(b => b.steps.flatMap(s => s.markers.filter(m => inSquad(m) === p)));
      p[num ? "number" : "name"] = el.value = v; if (num && v === "1") p.gk = true; for (const m of linked) { m.pid = p.id; if (v) m[num ? "number" : "name"] = v; }
      if (!was) rebase(); commit(); save(); drawAvatars();
    });
    if (!t) return; $("body").querySelectorAll(".kits canvas").forEach((c, i) => { c.width = c.height = 150; const x = c.getContext("2d"); x.scale(3, 3); drawMarker(x, { tilt: false, spot: () => ({ x: 25, y: 24, r: 19, ground: 24 }) }, { kind: k, number: "10", name: "" }, { [k]: { ...t, kit: KITS[i][0] } }, LOOKS.grass, { token: prefs.token }); });
    $("f-team").addEventListener("change", e => { t.name = e.target.value.trim() || (k === "home" ? "מכבי" : "יריבה"); commit(); refreshSheet(); }); }; };
const squadPart = () => {
  const adding = `<button class="go ${squad.length ? "alt" : ""}" data-act="squadImport">טעינת קובץ סגל</button><button class="go alt" data-act="photoMany">הוספה מתמונות</button><p style="margin-top:8px">שם הקובץ הוא שם השחקן, ואפשר להוסיף מספר: 10 ישראל ישראלי.jpg</p>
  <form data-act="squadAdd"><h3>או הקלדה, שורה לכל שחקן</h3><textarea id="f-squad" placeholder="1 שם השוער&#10;10 שם הקשר" aria-label="רשימת שחקנים"></textarea><button class="go alt">הוספה לסגל</button></form>`;
  if (!squad.length) return `<p class="hint">עוד אין שחקנים. מוסיפים פעם אחת, והם זמינים בכל הלוחות.</p>${adding}`;
  return `<div class="hist two2"><button data-act="fitList">מי זמין, ${fit()} מתוך ${squad.length}</button><button data-act="squadAll">שיבוץ לפי מספרים</button></div>
  ${pickBar()}${pickList(squad, p => `<li ${seekOf(p)} class="${outHere(p) ? "out" : ""}"><button class="who" data-act="mate" data-k="${esc(p.id)}">${avatar(p)}<span>${esc(p.name)}${p.nick || tagOf(p) ? `<small>${[p.nick, p.number, POS[posOf(p)]].filter(Boolean).map(esc).join(", ")}</small>` : ""}</span><em>${outHere(p) ? esc(p.out) : onPitch(p) ? "במגרש" : ""}</em></button></li>`, "squad mates")}
  <details class="adds"><summary>הוספת שחקנים</summary>${adding}<div class="hist"><button data-act="posAll">קביעת עמדות</button><button data-act="squadExport">שמירת הסגל לקובץ</button></div></details>`;
};
const teamSheet = k => {
  if (k === "squad") return ["קבוצות", teamTabs(k) + squadPart(), teamWire(k)];
  const t = board[k];
  return ["קבוצות", `${teamTabs(k)}
  <h3>מערך</h3><div class="forms">${Object.keys(FORMATIONS).map(f => `<button data-act="formation" data-k="${f}"><svg viewBox="0 0 60 44">${formationSpots(f, "home").map(s => `<circle cx="${4 + s.y * 52}" cy="${42 - s.x * 74}" r="2.700"/>`).join("")}</svg><bdi>${f}</bdi></button>`).join("")}</div>
  <h3>צבע חולצה</h3><div class="colors">${COLORS.map(c => `<button data-act="color" data-k="${c}" class="${c === t.color ? "on" : ""}" style="background:${c}" aria-label="צבע ${c}"></button>`).join("")}</div>
  <h3>דוגמה</h3><div class="kits">${KITS.map(([id, n]) => `<button data-act="kit" data-k="${id}" class="${(t.kit || "plain") === id ? "on" : ""}"><canvas></canvas>${n}</button>`).join("")}</div>
  ${(t.kit || "plain") === "plain" ? "" : `<h3>צבע שני</h3><div class="colors">${COLORS.map(c => `<button data-act="color2" data-k="${c}" class="${c === t.second ? "on" : ""}" style="background:${c}" aria-label="צבע שני ${c}"></button>`).join("")}</div>`}
  <h3>שם הקבוצה</h3><input type="text" id="f-team" maxlength="20" value="${esc(t.name)}" aria-label="שם הקבוצה">`,
  teamWire(k)];
};
let shareTall = null;
const shareSheet = () => {
  if (shareTall === null) shareTall = vertical();
  const n = board.steps.length;
  return ["שיתוף", `${rows([["showNow", "מצב הצגה", "מסך מלא לחדר ההלבשה", "screen"]])}<div style="height:12px"></div><div class="seg"><button data-act="shape" data-v="1" class="${shareTall ? "on" : ""}">לאורך</button><button data-act="shape" data-v="0" class="${shareTall ? "" : "on"}">לרוחב</button></div><canvas id="poster" style="display:block;margin:16px auto 6px;border-radius:14px;max-width:100%;height:${shareTall ? 300 : 210}px"></canvas>
  ${isTrain(board) ? `<button class="go" data-act="planFile">דף אימון, PDF</button><button class="go alt" data-act="drillFiles">כל התרגילים כתמונות</button><button class="go alt" data-act="image">תמונה של התרגיל הזה</button>${canRun(cur()) ? `<button class="go alt" data-act="video">סרטון של התרגיל הזה</button>` : ""}` : board.mode === "anim" ? `<button class="go" data-act="video" ${n < 2 ? "disabled" : ""}>${n < 2 ? "לסרטון צריך לפחות שני שלבים" : `סרטון, ${Math.round(duration(board, pace()) / 1000)} שניות`}</button><button class="go alt" data-act="image">תמונה של שלב ${step + 1}</button>` : `<button class="go" data-act="image">${board.mode === "lineup" ? "כרזת ההרכב" : "שמירה כתמונה"}</button>`}${cloud.ready && !board.ro ? `<button class="go alt" data-act="invitePage">שיתוף עם חבר צוות</button>` : ""}`,
  () => { const c = $("poster"), [w, h] = shareTall ? [720, 1280] : [1280, 720]; c.width = w; c.height = h; poster(c.getContext("2d"), w, h, cur()); }];
};
const posterLook = () => ({ look: prefs.look, token: prefs.token, tilt: prefs.tilt, names: prefs.names, plate: prefs.plate, dash: prefs.dash, roomy: isTrain(board), view: board.view, crest, cam: board.cam, big: sizeNow(), size: sizeNow(), unit: 15, tidy: !!board.set, vertical: upright(board) || shareTall });

/* ---------- תמונות שחקנים ---------- */
const sortSquad = () => squad.sort((a, b) => (a.number || 100) - (b.number || 100) || a.name.localeCompare(b.name, "he"));
let photoFor = null, back = null;
/* קו תחתון הוא רווח; אות בודדת לפני קו תחתון היא גרש: ג_רוס הופך לג'רוס */
const nameFrom = f => f.replace(/\.[^.]+$/, "").normalize("NFC").replace(/(^|[ _])([גזצת])_(?=[א-ת])/g, "$1$2'").replace(/_/g, " ").replace(/\s+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "");
const PHOTO = 256;
const readImage = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 60000); }; i.onerror = no; i.src = u; });
/* z=1 ממלא את העיגול; cx,cy הם מרכז החיתוך ביחס לתמונה */
function cut(c, size, img, v, bare) {
  const s = size / Math.min(img.naturalWidth, img.naturalHeight) * v.z, w = img.naturalWidth * s, h = img.naturalHeight * s;
  v.cx = clamp(v.cx, size / 2 / w, 1 - size / 2 / w); v.cy = clamp(v.cy, size / 2 / h, 1 - size / 2 / h);
  c.imageSmoothingQuality = "high"; if (bare) c.clearRect(0, 0, size, size); else { c.fillStyle = "#DCE8E1"; c.fillRect(0, 0, size, size); } c.drawImage(img, size / 2 - v.cx * w, size / 2 - v.cy * h, w, h); return [w, h];
}
/* תמונה עם רקע שקוף: מוצאים את קצה השיער ואת הצוואר לפי רוחב הדמות. אחרת מניחים שהפנים בחלק העליון */
function firstCut(img) {
  const W0 = img.naturalWidth, H0 = img.naturalHeight, plain = { z: 1, cx: .5, cy: H0 > W0 ? .5 * W0 / H0 + .04 : .5 };
  const w = 120, h = Math.round(w * H0 / W0), c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, rows = [];
  for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3] > 200) { if (a < 0) a = i; b = i; } rows.push(a < 0 ? null : [a, b]); }
  const top = rows.findIndex(r => r && r[1] - r[0] > 5); if (top < 0) return plain;
  const wide = y => rows[y] ? rows[y][1] - rows[y][0] + 1 : 0; if (wide(top) > w * .7) return plain;
  let max = 0, peak = top, neck = 0;
  for (let y = top; y < h; y++) {
    const v = wide(y);
    if (!neck) { if (v > max) { max = v; peak = y; } else if (v < max * .8 && y > peak + 2) neck = y; }
    else if (v < wide(neck)) neck = y; else if (v > wide(neck) * 1.25) break;
  }
  if (!neck || max > w * .75) return plain;
  const mid = rows.slice(top, neck).filter(Boolean).map(r => (r[0] + r[1]) / 2).sort((a, b) => a - b), side = (neck - top) * 1.62;
  return { z: clamp(Math.min(w, h) / side, 1, 4), cx: mid[mid.length >> 1] / w, cy: (top + (neck - top) * .66) / h };
}
const toData = (img, v) => { const c = document.createElement("canvas"); c.width = c.height = PHOTO; cut(c.getContext("2d"), PHOTO, img, v, true); return c.toDataURL("image/webp", .88); };
function savePhotos() { if (!store.set("v3_photos", photos)) { toast("אין מספיק מקום לתמונות. כדאי להסיר כמה"); return false; } return true; }
function setPhoto(target, data) {
  const id = data ? uid() : null; if (id) { photos[id] = data; if (!savePhotos()) { delete photos[id]; return false; } }
  const put = p => { if (id) p.photo = id; else delete p.photo; };
  if (target.squad) put(target.squad);
  else {
    /* שחקן מהסגל מקבל את התמונה בסגל, וכך היא מופיעה בכל הלוחות */
    const m = marker(target.marker), p = inSquad(m);
    if (p) { put(p); eachMarker(m.id, m => delete m.photo); } else eachMarker(m.id, put);
  }
  save(); sideKey = ""; commit(); return true;
}
function choosePhoto(target) { photoFor = target; back = $("sheet").open ? [sheetFn, sheetArg] : null; $("pick").value = ""; $("pick").click(); }
$("pick").addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file || !photoFor) return;
  let img; try { img = await readImage(file); } catch { toast("לא הצלחתי לפתוח את התמונה. נסו JPG או PNG"); return; }
  const v = firstCut(img), done = () => { if (back) sheet(...back); else closeSheet(); };
  sheet(() => ["מיקום התמונה", `<canvas class="crop" id="crop"></canvas><label class="zoom">הגדלה<input type="range" id="zoom" min="1" max="4" step="0.01" value="1"></label><p style="text-align:center">גררו את התמונה כך שהפנים יהיו במרכז.</p><button class="go" data-act="photoSave">שמירה</button>`], null);
  const c = $("crop"), S = 280; c.width = c.height = S * 2; const x = c.getContext("2d"); x.scale(2, 2);
  let size = cut(x, S, img, v), p = null; const redraw = () => size = cut(x, S, img, v);
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); p = [e.clientX, e.clientY]; };
  c.onpointermove = e => { if (!p) return; v.cx -= (e.clientX - p[0]) / size[0]; v.cy -= (e.clientY - p[1]) / size[1]; p = [e.clientX, e.clientY]; redraw(); };
  c.onpointerup = c.onpointercancel = () => p = null;
  $("zoom").oninput = e => { v.z = +e.target.value; redraw(); };
  c.onwheel = e => { e.preventDefault(); v.z = clamp(v.z * (e.deltaY < 0 ? 1.08 : .93), 1, 4); $("zoom").value = v.z; redraw(); };
  acts.photoSave = () => { if (photoFor.me) { setMe({ face: smallFace(img, v) }); return done(); } if (setPhoto(photoFor, toData(img, v))) { done(); toast("התמונה נשמרה"); } };
});
$("pickMany").addEventListener("change", async e => {
  let ok = 0; const missed = [];
  for (const file of e.target.files) {
    const base = nameFrom(file.name), n = base.match(/\d{1,2}(?!\d)/)?.[0], p = squad.find(p => p.name === base) || squad.find(p => p.name.length > 2 && base.includes(p.name)) || (n && squad.find(p => +p.number === +n));
    const name = base.replace(/\d+/g, "").trim();
    if (!p && !name) { missed.push(file.name); continue; }
    try { const img = await readImage(file), id = uid(); photos[id] = toData(img, firstCut(img)); if (p) p.photo = id; else squad.push({ id: uid(), number: n && !squad.some(q => q.number === String(+n)) ? String(+n) : "", name: name.slice(0, 26), gk: n === "1", photo: id }); ok++; } catch { missed.push(file.name); }
  }
  if (!savePhotos()) return; sortSquad(); save(); sideKey = ""; render(); refreshSheet();
  toast(missed.length ? `${ok} תמונות נוספו. בלי שחקן מתאים: ${missed.slice(0, 2).join(", ")}${missed.length > 2 ? ` ועוד ${missed.length - 2}` : ""}` : `${ok} תמונות נוספו`);
});

$("pickCrest").addEventListener("change", async e => {
  try {
    const img = await readImage(e.target.files[0]), k = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = img.naturalWidth * k; c.height = img.naturalHeight * k;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); if (!store.set("v3_crest", c.toDataURL("image/png"))) throw 0;
    crest = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = store.get("v3_crest"); });
    if (gateOpen()) openGate(); else render(); sheet(clubSheet); toast("הסמל נשמר");
  } catch { toast("לא הצלחתי לפתוח את הסמל. נסו PNG או JPG"); }
});
$("pickSquad").addEventListener("change", async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (data.kind === "tactihaifa-crew" && Array.isArray(data.people)) {
      if (!cloud.session && !LOCAL || !pid) return toast("קודם נכנסים, ואז טוענים את קובץ הצוות");
      toast("טוען את אנשי הצוות"); try { const n = await crewLoad(data.people); if (!$("door")) sheet(crewSheet); toast(`${n} אנשי צוות נטענו`); } catch (err) { toast(problem(err)); } return;
    }
    if (data.type !== "tactical-squad" || !Array.isArray(data.players)) throw 0;
    let n = 0; const was = touched();
    for (const q of data.players.slice(0, 99)) {
      const name = String(q.name || "").trim().slice(0, 26), number = String(q.number ?? "").replace(/\D/g, "").slice(0, 2); if (!name) continue;
      let p = squad.find(p => p.name === name); if (!p) squad.push(p = { id: uid(), name, number: "", gk: false });
      if (number && !squad.some(o => o !== p && o.number === number)) p.number = number; p.gk ||= !!q.gk; if (!p.gk && cleanPos(q.pos)) p.pos = q.pos; if (q.nick) p.nick = String(q.nick).trim().slice(0, 14);
      for (const b of everyBoard()) for (const m of b.steps.flatMap(s => s.markers.filter(m => m.pid === p.id))) { if (p.number && !isTrain(b)) m.number = p.number; if (p.nick) m.nick = p.nick; }
      if (/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(q.photo || "")) { const id = uid(); photos[id] = q.photo; p.photo = id; } n++;
    }
    if (!was) rebase(); if (!savePhotos()) return; sortSquad(); save(); sideKey = ""; render(); if (data.team && !prefs.team) prefs.team = String(data.team).slice(0, 24); save(); refreshSheet(); if (gateOpen()) { const a = [sheetFn, sheetArg]; openGate(); sheet(...a); } toast(`${n} שחקנים נטענו`);
  } catch { toast("זה לא קובץ סגל של הלוח"); }
});

/* ---------- ייצוא ---------- */
let exporting = null;
const fileName = ext => `${board.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "לוח טקטי"}.${ext}`;
async function deliver(blob, name) {
  try {
    if (ios) return await ios.postMessage({ act: "share", name, data: await base64(blob) });
    const d = window.claude?.use ? await claude.use("downloads") : null;
    if (d) { await d.save({ filename: name, data: blob }); return true; }
    if (window.claude) { toast("הורדה לא זמינה בתצוגה הזאת"); return false; }
    /* באייפד ובאייפון: חלון השיתוף של המכשיר, ומשם לתמונות או לוואטסאפ */
    const file = new File([blob], name, { type: blob.type });
    if (/iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) if (navigator.canShare?.({ files: [file] }))
      try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === "AbortError") return false; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); return true;
  } catch { toast("הקובץ לא נשמר"); return false; }
}
async function exportImage() {
  const [w, h] = shareTall ? [1080, 1920] : [1920, 1080], c = document.createElement("canvas"); c.width = w; c.height = h;
  poster(c.getContext("2d"), w, h, cur());
  if (native) { native.shareImage(c.toDataURL("image/png").split(",")[1], fileName("png")); closeSheet(); return; }
  c.toBlob(b => deliver(b, fileName("png")), "image/png");
}
async function exportVideo() {
  const [w, h] = shareTall ? [720, 1280] : [1280, 720], c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"), fps = 30, film = reelOf(), total = duration(film, pace()) + 600, frames = Math.ceil(total / 1000 * fps), job = exporting = { cancel: false };
  const b = clone(film), o = isTrain(board) ? drillLook() : posterLook(), speed = pace();
  if (isTrain(board)) b.title = drillName(cur(), step);
  const frame = ms => { const f = sceneAt(b, ms, speed); drawPoster(x, w, h, b, f.scene, o); };
  sheet(() => ["מכין סרטון", `<div class="bar"><i id="bar"></i></div><p>אפשר לסגור את החלון כדי לבטל.</p>`]);
  const progress = v => { if ($("bar")) $("bar").style.width = v * 100 + "%"; };
  const pauseFor = ms => new Promise(r => setTimeout(r, ms));
  try {
    if (native) {
      if (!native.videoStart(w, h, fps)) throw Error("encoder");
      for (let i = 0; i < frames && !job.cancel; i++) {
        frame(i * 1000 / fps);
        if (!native.videoFrame(c.toDataURL("image/jpeg", .92).split(",")[1])) throw Error("frame");
        if (i % 3 === 0) { progress(i / frames); await pauseFor(0); }
      }
      if (job.cancel) { native.videoCancel(); toast("הסרטון בוטל"); return; }
      if (!native.videoFinish(fileName("mp4"))) throw Error("finish");
    } else {
      const type = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm"].find(t => window.MediaRecorder?.isTypeSupported(t));
      if (!type) throw Error("unsupported");
      frame(0); const rec = new MediaRecorder(c.captureStream(fps), { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
      rec.ondataavailable = e => parts.push(e.data);
      const done = new Promise(r => rec.onstop = r); rec.start(); const t0 = performance.now();
      while (!job.cancel) { const ms = performance.now() - t0; if (ms > total) break; frame(ms); progress(ms / total); await pauseFor(1000 / fps - 4); }
      rec.stop(); await done;
      if (job.cancel) { toast("הסרטון בוטל"); return; }
      const ext = type.includes("mp4") ? "mp4" : "webm", blob = new Blob(parts, { type: type.split(";")[0] });
      exporting = null;
      sheet(() => ["הסרטון מוכן", `<button class="go" data-act="saveVideo">הורדה</button>`]); acts.saveVideo = async () => { if (await deliver(blob, fileName(ext))) closeSheet(); };
      return;
    }
    exporting = null; closeSheet();
  } catch { native?.videoCancel(); exporting = null; closeSheet(); toast("לא הצלחתי ליצור סרטון במכשיר הזה. אפשר לשתף תמונה"); }
  finally { if (exporting === job) exporting = null; }
}

/* ---------- פעולות ---------- */
function applyFormation(name, kind) {
  /* שומרים על השחקנים הקיימים, עם השם והמספר, ורק מזיזים אותם */
  const free = cur().markers.filter(m => m.kind === kind), spots = formationSpots(name, kind);
  if (board.mode === "lineup" && kind === "home") spots.forEach(stretch);
  const take = (s, pool) => { let best = null, d = 1e9; for (const m of pool) { const q = metres(m, s); if (q < d) { d = q; best = m; } } if (best) free.splice(free.indexOf(best), 1); return best; };
  for (const s of spots) {
    const exact = free.filter(m => s.gk ? m.gk : !m.gk && m.number === String(s.n));
    s.m = take(s, exact);
  }
  const numbers = new Set(cur().markers.filter(m => m.kind === kind).map(m => m.number));
  for (const s of spots) {
    const m = s.m || take(s, free.filter(m => !m.gk));
    if (m) { m.x = s.x; m.y = s.y; for (const k of cur().marks) if (k.who === m.id) { k.x1 = m.x; k.y1 = m.y; } }
    else {
      let n = s.n; while (numbers.has(String(n))) n++; numbers.add(String(n));
      const made = { id: uid(), kind, x: s.x, y: s.y, number: String(n), name: "", gk: s.gk }; onward(q => q.markers.push({ ...made }));
    }
  }
}
const eachMarker = (id, f, from = 0) => board.steps.slice(from).forEach(s => s.markers.filter(m => m.id === id).forEach(f));
const copyBoard = b => { const c = clone(b); delete c.ro; delete c.by; delete c.to; c.id = uid(); c.updated = Date.now(); c.title = (b.title + " (עותק)").slice(0, 60); return c; };
let trashed = null, dropped = null;
function dropDraft() { dropped = board; board = twin(boards.find(b => b.id === prefs.open) || boards[0]); clash = false; step = lastStep = 0; selected = null; undo = []; redo = []; rebase(); flush(); }
/* יציאה מלוח: אם יש שינויים שואלים קודם, ואז ממשיכים לאן שרצו */
let after = null;
function leave(then) { if (touched()) { after = then; return sheet(keepSheet, "leave"); } if (!board.ro && !stored()) dropDraft(); then(); }
const acts = {
  undo: () => { travel(undo, redo); $("toast").classList.remove("on"); }, redo: () => travel(redo, undo),
  menu: () => sheet(menuSheet), view(k) { if (VIEWS[k]) viewTab = k; sheet(viewSheet); $("sheet").scrollTop = 0; }, naming(k) { prefs.names = k !== "off"; if (prefs.names) prefs.plate = k === "plate"; save(); render(); refreshSheet(); }, share: () => { shareTall = null; sheet(shareSheet); }, rename: () => { if (!board.ro) sheet(isTrain(board) ? planSheet : renameSheet); }, close: closeSheet,
  home: () => { closeSheet(); leave(openGate); },
  back() { if (!lobbyOpen()) { const k = board.ro ? "all" : board.dir && room === "all/d_" + board.dir.id ? room : kindOf(board); return leave(() => openLobby(k)); } if (into) { const d = into; into = null; return openLobby("all/d_" + d); } room.includes("/") ? openLobby("all") : openGate(); },
  keep() { after = null; if (!isDraft()) return; if (!stored()) return sheet(keepSheet); toast("השינויים נשמרו"); keepBoard(); },
  saveKeep() { const f = sheetArg ? after : null, name = $("f-keep")?.value.trim(), dir = $("f-dir"); if (dir) { const d = dir.value && (dirOf(dir.value) || board.dir); if (d) board.dir = d; else delete board.dir; } after = null; closeSheet(); toast("הלוח נשמר"); keepBoard(name); f?.(); },
  dropKeep() { const f = after; after = null; closeSheet(); dropDraft(); f?.(); toast("השינויים לא נשמרו", "undrop"); },
  undrop() { $("toast").classList.remove("on"); if (!dropped) return; const b = dropped; dropped = null; closeSheet(); open(b); base = ""; save(); render(); },
  enter: k => through(() => openLobby(k)), resume: () => through(closeLobby),
  grow(k) { eachMarker(selected, m => { m.size = clamp(Math.round(((m.size || 1) + .15 * k) * 100) / 100, .3, 3); if (m.size === 1) delete m.size; }); commit(); },
  zin: () => zoomBy(1.35), zout: () => zoomBy(1 / 1.35), zfit() { board.cam = null; camDone(); syncZoom(); paint(); if ($("sheet").open) refreshSheet(); },
  extra() { extraFor = extraFor ? null : selected; renderCtx(); },
  sizes: () => acts.view("players"), guise(k) { const [, t, p, c] = GUISES[k]; prefs.token = t; prefs.photos = p; if (c) prefs.face = c; save(); render(); refreshSheet(); }, sizeTo(k) { setSize(+k); refreshSheet(); },
  flip() { mirror(isTrain(board) ? { steps: [cur()], cam: board.cam } : board); selected = null; if ($("sheet").open) closeSheet(); commit(); toast("הלוח התהפך לצד השני"); },
  roleSet(k) { eachMarker(selected, m => { if (k) m.role = k; else delete m.role; }); commit(); if ($("sheet").open) closeSheet(); },
  role: () => sheet(() => { const m = marker(selected); return ["תפקיד בנייח", `<div class="roles">${ROLES[board.set === "def" ? "def" : "att"].map(t => `<button data-act="roleSet" data-k="${t}" class="${m.role === t ? "on" : ""}">${t}</button>`).join("")}</div><form data-act="saveRole"><div class="f" style="margin-top:18px"><label>תפקיד אחר<input type="text" id="f-role" maxlength="18" value="${esc(m.role || "")}"></label></div><button class="go">שמירה</button></form>${m.role ? `<button class="go alt" data-act="roleSet" data-k="">הסרת התפקיד</button>` : ""}`]; }),
  saveRole() { acts.roleSet($("f-role").value.trim()); },
  area(k) { board.view = k === "box" ? "half" : k; board.cam = k === "box" ? { z: 1.65, x: .9, y: .5 } : null; commit(); syncZoom(); refreshSheet(); },
  match: () => sheet(matchSheet), benchEdit: () => sheet(benchSheet), club: () => sheet(clubSheet),
  saveMatch() { const v = i => $("m-" + i).value.trim(); board.match = { opp: v("opp"), date: v("date"), time: v("time"), place: v("place") }; if (board.match.opp) { board.away.name = board.match.opp; board.title = "הרכב מול " + board.match.opp; } closeSheet(); commit(); },
  benchToggle(k) { const b = new Set(board.bench || []); b.has(k) ? b.delete(k) : b.add(k); board.bench = [...b]; commit(); refreshSheet(); },
  saveClub() { prefs.club = $("c-club").value.trim() || "מכבי חיפה"; prefs.team = $("c-team").value.trim(); save(); closeSheet(); if (gateOpen()) openGate(); },
  crestPick() { $("pickCrest").value = ""; $("pickCrest").click(); }, crestOff() { store.set("v3_crest", null); crest = null; if (gateOpen()) openGate(); else render(); sheet(clubSheet); },
  toAnim() { board.mode = "anim"; closeSheet(); commit(); toast("אפשר להוסיף שלבים למטה"); },
  toStill() { const b = copyBoard(board); b.mode = "still"; b.steps = [clone(cur())]; b.title = board.title.slice(0, 48) + ", תמונה"; closeSheet(); open(b, true); toast("נוצרה תמונה טקטית נפרדת"); }, pick(k) { tool = "move"; selected = k; render(); }, unpick() { selected = null; render(); },
  gkSide(_, v) { eachMarker(selected, m => m.gk = v === "1"); commit(); }, boardMenu: k => sheet(boardMenuSheet, k), stepMenu: () => sheet(isTrain(board) ? drillSheet : stepSheet),
  tool(k) { if (k === "team") return isTrain(board) ? acts.groups() : acts.team("home"); tool = k; selected = null; dropGroup(); render(); },
  add(k) { add = k; renderCtx(); }, draw(k) { draw = k; renderCtx(); },
  go(k) { step = lastStep = +k; selected = null; render(); showStep(); },
  addStep() {
    if (isTrain(board)) return acts.bank();
    if (board.steps.length >= 30) return toast("אפשר עד 30 שלבים בלוח");
    const moved = cur().marks.some(k => ["RUN", "PASS", "DRIBBLE"].includes(k.kind));
    board.steps.splice(step + 1, 0, advance(cur())); step++; selected = null; tool = "move"; commit(); showStep();
    if (moved) toast("השחקנים והכדור זזו לפי החצים");
  },
  dupStep() { if (board.steps.length >= 30) return toast("אפשר עד 30 בלוח אחד"); board.steps.splice(step + 1, 0, clone(cur())); step++; closeSheet(); commit(); showStep(); },
  delStep() { board.steps.splice(step, 1); step = Math.min(step, board.steps.length - 1); selected = null; closeSheet(); commit(); toast(isTrain(board) ? "התרגיל נמחק" : "השלב נמחק", "undo"); },
  stepBack() { const [s] = board.steps.splice(step, 1); board.steps.splice(--step, 0, s); closeSheet(); commit(); showStep(); },
  stepFwd() { const [s] = board.steps.splice(step, 1); board.steps.splice(++step, 0, s); closeSheet(); commit(); showStep(); },
  clearMarks() { cur().marks = []; commit(); }, remove: () => removeItem(selected),
  straight() { const k = mark(selected); delete k.cx; delete k.cy; commit(); },
  editPlayer: () => sheet(playerSheet), sub: () => sheet(subSheet),
  gk(_, v) { const n = $("f-num").value, t = $("f-name").value; eachMarker(selected, m => m.gk = v === "1"); commit(); refreshSheet(); $("f-num").value = n; $("f-name").value = t; },
  savePlayer() { const number = $("f-num").value.replace(/\D/g, ""), name = $("f-name").value.trim(); eachMarker(selected, m => Object.assign(m, { number, name })); closeSheet(); commit(); },
  subIn(k) { const bare = !inSquad(marker(selected)); if (onPitch(squad.find(p => p.id === k))) { tradePlaces(selected, squad.find(p => p.id === k)); closeSheet(); commit(); return toast("השניים התחלפו", "undo"); } const p = squad.find(p => p.id === k), out = inSquad(marker(selected)); if (board.mode === "lineup") board.bench = [...new Set([...(board.bench || []).filter(i => i !== k), ...(out ? [out.id] : [])])]; eachMarker(selected, m => enter(m, p), step); const next = bare && marker(selected).kind === "home" && !isTrain(board) && $("sheet").open && nextBare(); if (next) { selected = next.id; seekText = ""; commit(); refreshSheet(); $("sheet").scrollTop = 0; return; } closeSheet(); commit(); toast(`${p.name} נכנס`, "undo"); },
  team: k => sheet(teamSheet, k),
  formation(k) { applyFormation(k, sheetArg); closeSheet(); commit(); toast(`${board[sheetArg].name} ב־${k}`, "undo"); },
  color(k) { board[sheetArg].color = k; commit(); refreshSheet(); },
  color2(k) { board[sheetArg].second = k; commit(); refreshSheet(); }, kit(k) { board[sheetArg].kit = k; commit(); refreshSheet(); },
  tilt() { prefs.tilt = !prefs.tilt; save(); render(); },
  ink(k) { const m = mark(selected); if (m) { (m.kind === "LINK" ? f => linkEach(m.id, f) : f => f(m))(m => { if (k) m.color = k; else delete m.color; }); commit(); } else { ink = k; renderCtx(); } },
  turn() { const a = ((marker(selected).rot || 0) + 45) % 360; onward(s => s.markers.filter(m => m.id === selected).forEach(m => m.rot = a)); commit(); },
  editText: () => sheet(() => ["טקסט על המגרש", `<form data-act="saveText"><input type="text" id="f-text" maxlength="30" value="${esc(marker(selected).name)}" aria-label="טקסט"><button class="go">שמירה</button></form>`, () => $("f-text").select()]),
  saveText() { const t = $("f-text").value.trim(); closeSheet(); if (!t) return removeItem(selected); eachMarker(selected, m => m.name = t); commit(); },
  squadAdd() {
    const found = $("f-squad").value.split("\n").map(s => s.match(/^\s*(\d{1,2})[\s.,:)–-]*(.*\S)\s*$/)).filter(Boolean);
    if (!found.length) return toast("כתבו מספר ושם בכל שורה, למשל: 10 ישראל");
    for (const [, number, name] of found) { const old = squad.find(p => p.number === number); squad = squad.filter(p => p !== old); squad.push({ id: uid(), number, name: name.slice(0, 26), gk: number === "1", ...(old?.photo && old.name === name ? { photo: old.photo } : {}) }); }
    sortSquad(); save(); refreshSheet(); toast(found.length === 1 ? "השחקן נוסף לסגל" : `${found.length} שחקנים נוספו לסגל`);
  },
  photo: () => choosePhoto({ marker: selected }), photoSquad: k => choosePhoto({ squad: squad.find(p => p.id === k) }),
  photoOff() { setPhoto({ marker: selected }, null); if ($("sheet").open) refreshSheet(); },
  refresh: refreshAll,
  squadImport() { $("pickSquad").value = ""; $("pickSquad").click(); },
  squadExport() {
    const text = JSON.stringify({ type: "tactical-squad", v: 1, team: prefs.team, players: squad.map(p => ({ number: p.number, name: p.name, gk: !!p.gk, ...(p.pos ? { pos: p.pos } : {}), ...(p.nick ? { nick: p.nick } : {}), ...(photos[p.photo] ? { photo: photos[p.photo] } : {}) })) });
    if (native) native.shareFile(text, "סגל.json", "application/json"); else deliver(new Blob([text], { type: "application/json" }), "סגל.json");
  },
  photoMany() { $("pickMany").value = ""; $("pickMany").click(); },
  squadAll() {
    let n = 0; for (const p of squad.filter(p => p.number && !outHere(p))) for (const m of cur().markers.filter(m => m.kind === "home" && m.number === p.number && inSquad(m) !== p)) { n++; eachMarker(m.id, q => enter(q, p)); }
    commit(); refreshSheet(); toast(n ? `${n} שחקנים שובצו` : "אין על המגרש מספרים שמתאימים לסגל");
  },
  squadDel(k) { sacked = squad.find(p => p.id === k); squad = squad.filter(p => p.id !== k); save(); sheet(teamSheet, "squad"); toast(`${sacked.name} הוסר מהסגל${teamOn() ? " של כל הצוות" : ""}`, "squadBack"); },
  squadIn(k) {
    const p = squad.find(p => p.id === k), same = p.number && !isTrain(board) && cur().markers.find(m => m.kind === "home" && m.number === p.number);
    if (same) eachMarker(same.id, m => enter(m, p));
    else { const m = { id: uid(), kind: "home", pid: p.id, number: p.number, name: p.name, ...(p.nick ? { nick: p.nick } : {}), gk: !!p.gk, ...freeSpot() }; onward(s => s.markers.push({ ...m })); toast(`${p.name} נכנס למגרש`); }
    commit(); refreshSheet();
  },
  pref(k, v) {
    if (k === "view") { board.view = v; commit(); } else { prefs[k] = v === "true" ? true : v === "false" ? false : v; save(); render(); }
    refreshSheet();
  },
  make(k, v) {
    const b = PLAYS[k] ? PLAYS[k].make() : k === "sx" ? blankSet() : k[0] === "s" && SETS[k.slice(1)] ? SETS[k.slice(1)].make() : starter(k, v || "anim");
    if (b.set) b.size = innerWidth < 700 ? .6 : .42;
    closeSheet(); open(b);
  },
  openBoard(k) { closeSheet(); through(() => open(boards.find(b => b.id === k))); },
  dupBoard(k) { const b = copyBoard(boards.find(b => b.id === k) || board); closeSheet(); open(b, true); toast("נוצר עותק. המקור לא השתנה"); },
  delBoard(k) {
    const i = boards.findIndex(b => b.id === k), [b] = boards.splice(i, 1); trashed = [b, i];
    if (!boards.length) boards.push(newBoard("לוח חדש"));
    if (b.id === board.id) { board = twin(boards[0]); rebase(); step = lastStep = 0; undo = []; redo = []; last = JSON.stringify(board); } save(); openLobby(); toast("הלוח נמחק", "restore");
  },
  restore() { if (!trashed) return; boards.splice(trashed[1], 0, trashed[0]); trashed = null; save(); if (lobbyOpen() && !gateOpen()) openLobby(); $("toast").classList.remove("on"); },
  saveTitle() { board.title = $("f-title").value.trim() || "לוח טקטי"; closeSheet(); commit(); },
  play: startPlay, stop: stopPlay, toggle: togglePlay, seek: k => seek(+k),
  prev() { const f = sceneAt(reel(), playing.ms, pace()); seek(f.t || playing.ms - stepStart(reel(), f.i, pace()) > holdMs(reel(), f.i, pace()) * .9 + 1 ? f.i : f.i - 1); },
  next() { seek(sceneAt(reel(), playing.ms, pace()).i + 1); },
  speed() { $("rates").hidden = !$("rates").hidden; }, rate(k) { const f = sceneAt(reel(), playing.ms, pace()); board.pace = +k; playing.ms = stepStart(reel(), f.i, pace()) + (f.t ? holdMs(reel(), f.i, pace()) + f.t * moveMs(reel(), f.i, pace()) : 0); if (!board.ro) save(); rateChips(); redrawPlayer(); },
  times() { if (board.steps.length < 2) return toast("מוסיפים עוד שלב, ואז קובעים מי זז מתי"); hop = Math.min(step, board.steps.length - 2); sheet(timesSheet); }, hopTo(k) { hop = +k; refreshSheet(); }, timeAs,
  panel() { closeSheet(); prefs.side = !prefs.side; sideKey = ""; save(); render(); },
  holdTo(k) { if (+k === 1) delete board.hold; else board.hold = +k; commit(); refreshSheet(); },
  house() { Object.assign(prefs, { look: "paper", plate: true, photos: false, names: true, token: "magnet" }); Object.assign(board.home, { color: "#FFFFFF", second: "#00833E", kit: "half" }); Object.assign(board.away, { color: "#16181D", second: "#D3202A", kit: "stripes" }); if (board.mode === "anim") board.hold = 0; if (!board.set) board.size = board.view === "full" ? .75 : .65; commit(); save(); render(); refreshSheet(); toast("הלוח בסגנון הסרטונים שלכם"); },
  mine() { const c = k => { const { color, second, kit } = board[k]; return { color, second, kit }; }; prefs.mine = { home: c("home"), away: c("away"), hold: board.hold ?? 1, size: +(sizeNow() / (board.view === "full" ? 1 : .85)).toFixed(2), xi: board.steps[0].markers.filter(m => m.kind === "home" && inSquad(m)).map(m => ({ pid: inSquad(m).id, x: +m.x.toFixed(3), y: +m.y.toFixed(3), gk: !!m.gk })) }; save(); refreshSheet(); toast("כל לוח חדש ייפתח ככה"); },
  mineOff() { prefs.mine = null; save(); refreshSheet(); toast("לוח חדש ייפתח בסגנון הרגיל"); },
  pace: () => sheet(paceSheet), paceTo(k) { board.pace = +k; commit(); refreshSheet(); }, paceStep(k, v) { if (v === "1") delete board.steps[k].pace; else board.steps[k].pace = +v; commit(); refreshSheet(); }, paceTry() { closeSheet(); step = 0; startPlay(); },
  ...trainActs, ...libActs, ...dirActs, ...squadActs, ...pickActs, ...focusActs, ...showActs, ...peopleActs,
  shape(_, v) { shareTall = v === "1"; refreshSheet(); }, image: exportImage, video: exportVideo
};
document.addEventListener("click", e => { const b = e.target.closest("button[data-act]"); if (b && !b.disabled) acts[b.dataset.act]?.(b.dataset.k, b.dataset.v); });
document.addEventListener("submit", e => { e.preventDefault(); acts[e.target.dataset.act]?.(); });
$("note").addEventListener("input", e => { cur().note = e.target.value; paint(); });
$("note").addEventListener("blur", commit);
$("note").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
addEventListener("keydown", e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName) || $("sheet").open || lobbyOpen()) return;
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyS" && isDraft() && !lobbyOpen() && !playing) { e.preventDefault(); return acts.keep(); }
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); if (!playing) (e.shiftKey ? acts.redo : acts.undo)(); }
  else if (e.code === "Space" && e.target.tagName !== "BUTTON") { e.preventDefault(); playing ? togglePlay() : startPlay(); }
  else if (e.key === "Escape") { if (playing) stopPlay(); else { selected = null; dropGroup(); render(); } }
  else if ((e.key === "Delete" || e.key === "Backspace") && picked().length) acts.removeAll();
  else if ((e.key === "Delete" || e.key === "Backspace") && selected && !playing) removeItem(selected);
  else if (e.key === "ArrowLeft") playing ? acts.next() : step < board.steps.length - 1 && acts.go(step + 1);
  else if (e.key === "ArrowRight") playing ? acts.prev() : step && acts.go(step - 1);
});

/* ---------- קריאות מהאפליקציה ---------- */
window.appBack = () => { if (show) { closeShow(); return true; } if ($("sheet").open) { closeSheet(); return true; } if (playing) { stopPlay(); return true; } if (selected || picked().length || picking()) { selected = null; dropGroup(); render(); return true; } if (gateOpen()) return false; if (lobbyOpen()) { acts.back(); return true; } if (tool !== "move") acts.tool("move"); else acts.back(); return true; };
window.appInsets = (t, r, b, l) => { for (const [k, v] of Object.entries({ t, r, b, l })) document.documentElement.style.setProperty("--" + k, v + "px"); paint();
  /* המקלדת נפתחה: מביאים את השדה למקום שרואים */
  if (b > 120 && /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) requestAnimationFrame(() => document.activeElement.scrollIntoView({ block: "center" })); };
window.appPause = () => { pause(); flush(); };
window.appToast = t => toast(t);

startCloud(); loadCrest(); render(); openGate();
/* כפתור החזרה של הטלפון: צעד אחד אחורה בתוך האפליקציה. רק מדף הבית הוא יוצא ממנה */
if (!native) try {
  const guard = () => { if (!history.state?.inside) history.pushState({ inside: true }, ""); };
  addEventListener("popstate", () => { if (!needLogin() && window.appBack()) guard(); });
  document.addEventListener("click", () => setTimeout(() => { if (!gateOpen() || $("sheet").open) guard(); }, 500));
} catch { /* מסגרת בלי היסטוריה */ }
Promise.all(['300', '400', '500', '600'].map(w => w + ' 16px "Plex Hebrew"').flatMap(f => [document.fonts.load(f, "אבג"), document.fonts.load(f, "123")])).then(() => { document.querySelectorAll("#strip canvas").forEach(c => c._k = ""); render(); if (gateOpen() && !$("sheet").open) openGate(); }).catch(() => {});
native?.ready();
