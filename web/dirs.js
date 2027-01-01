"use strict";
/* תיקיות שהמאמן יוצר, למשל תיקייה לכל משחק. הלוח נושא את פרטי התיקייה שלו, ולכן הם מסתנכרנים איתו.
   תיקייה שעוד אין בה כלום רשומה רק במכשיר הזה (prefs.dirs) */
const cleanDir = d => d && typeof d === "object" && d.id && d.name ? { id: String(d.id).slice(0, 40), name: String(d.name).slice(0, 40), ...(/^\d{4}-\d\d-\d\d$/.test(d.date || "") ? { date: d.date } : {}), at: +d.at || 0 } : null;
function dirs() {
  const all = new Map();
  for (const d of [...(prefs.dirs || []), ...boards.map(b => b.dir)].map(cleanDir)) if (d && (!all.has(d.id) || all.get(d.id).at < d.at)) all.set(d.id, d);
  return [...all.values()].sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.at - a.at);
}
const dirOf = id => dirs().find(d => d.id === id), ORDER = ["lineup", "still", "set", "anim", "train"];
const inDir = id => boards.filter(b => b.dir?.id === id).sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)) || b.updated - a.updated);
const dirDay = d => d.date ? new Date(d.date + "T12:00").toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" }) : "";
/* into: התיקייה שלוח חדש ייכנס אליה. stale: הרשימה שמאחורי החלונית השתנתה */
let into = null, stale = false, undir = null;
const keepDir = d => { prefs.dirs = [...(prefs.dirs || []).filter(x => x.id !== d.id), d]; };
/* שיוך הוא סדר, לא עריכה: הוא נשמר מיד ולא נחשב לשינוי בלוח */
function setDir(id, d) {
  for (const b of new Set([boards.find(b => b.id === id), board.id === id && !board.ro ? board : null])) if (b) { if (d) b.dir = { ...d }; else delete b.dir; }
  if (board.id === id) last = JSON.stringify(board);
  stale = true; save();
}
const dirCards = () => `<h2>התיקיות שלי</h2><div class="cards folders" id="c-dirs"><div class="card folder new"><button data-act="dirNew"><span>${icon("plus")}</span><strong>תיקייה חדשה</strong><small>למשל, תיקייה לכל משחק</small></button></div>${dirs().map(d => { const l = inDir(d.id); return `<div class="card folder"><button data-act="enter" data-k="all/d_${esc(d.id)}"><span class="pile n${Math.min(3, l.length)}">${l.slice(0, 3).map(() => "<canvas></canvas>").join("")}</span><strong><bdi>${esc(d.name)}</bdi></strong><small>${[dirDay(d), l.length ? count_(l.length, "לוח אחד", "לוחות") : "ריקה"].filter(Boolean).join(", ")}</small></button></div>`; }).join("")}</div>`;
function fillDirs() { const el = $("c-dirs"); if (!el) return; dirs().forEach((d, i) => { const l = inDir(d.id); el.children[i + 1].querySelectorAll("canvas").forEach((c, j) => { c._shot = [l[j], isTrain(l[j]) ? 0 : 1]; shots.observe(c); }); }); }
function openDir(d) {
  room = "all/d_" + d.id; stopPlay(); stale = false; closeSheet(); place(true); document.body.classList.remove("gate", "going"); heroRun++;
  const list = inDir(d.id), info = b => MODES[kindOf(b)] + (isTrain(b) ? ", " + trainInfo(b) : b.mode === "anim" && !b.set ? ", " + steps_(b.steps.length) : "");
  $("lobby").innerHTML = `<div class="bar2 dirbar"><button class="backto" data-act="back">${icon("prev")}חזרה</button><h1><bdi>${esc(d.name)}</bdi></h1>${list.some(b => !isTrain(b)) ? `<button class="present" data-act="dirShow" data-k="${esc(d.id)}">${icon("screen")}הצגה</button>` : ""}<button class="backto dirmore" data-act="dirMenu" data-k="${esc(d.id)}" aria-label="פעולות לתיקייה">${icon("more")}</button></div>
  <div class="wrap">${d.date ? `<p class="dirday">${dirDay(d)}</p>` : ""}<div class="cards" id="c-mine"><div class="card new"><button data-act="dirAdd" data-k="${esc(d.id)}"><span>${icon("plus")}</span><strong>הוספה לתיקייה</strong><small>לוח חדש או לוח קיים</small></button></div>${list.map(b => `<div class="card"><button data-act="openBoard" data-k="${esc(b.id)}"><canvas></canvas><strong><bdi>${esc(b.title)}</bdi></strong><small>${esc(info(b))}</small></button><button class="more" data-act="boardMenu" data-k="${esc(b.id)}" aria-label="פעולות ללוח ${esc(b.title)}">${icon("more")}</button></div>`).join("")}</div><div class="end"></div></div>`;
  shots.disconnect(); $("lobby").querySelectorAll(".card canvas").forEach((c, i) => { c._shot = [list[i], isTrain(list[i]) ? 0 : 1]; shots.observe(c); }); $("lobby").scrollTop = 0;
}
/* arg: { id } לעריכה, { move } ליצירה בשביל לוח מסוים */
const dirForm = (arg = {}) => { const d = arg.id ? dirOf(arg.id) : null; return [d ? "פרטי התיקייה" : "תיקייה חדשה", `<form data-act="saveDir"><div class="f"><label>שם התיקייה<input type="text" id="d-name" maxlength="40" required placeholder="למשל: מול הפועל חיפה" value="${esc(d?.name || "")}" autocomplete="off"></label></div><div class="f"><label>תאריך המשחק (לא חובה)<input type="date" id="d-date" value="${esc(d?.date || "")}"></label></div><button class="go">${d ? "שמירה" : "יצירת התיקייה"}</button></form>`, () => { if (matchMedia("(pointer:fine)").matches) setTimeout(() => $("d-name")?.focus(), 60); }]; };
const dirAddSheet = id => ["הוספה לתיקייה", rows([["dirFrom", "לוחות שכבר שמרתי", "בוחרים כמה שרוצים", "copy", id]]) + `<h3>לוח חדש</h3>` + rows(ORDER.map(k => [["dirMake", { lineup: "הרכב", still: "תמונה טקטית", set: "נייח", anim: "אנימציה", train: "אימון" }[k], "", { lineup: "list", still: "photo", set: "flag", anim: "play", train: "team" }[k], k + "|" + id]][0]))];
const dirFromSheet = id => { const l = [...boards].sort((a, b) => b.updated - a.updated); return ["לוחות שכבר שמרתי", `<p>לחיצה מכניסה או מוציאה. לוח נמצא בתיקייה אחת בכל פעם.</p><ul class="fits">${l.map(b => { const on = b.dir?.id === id, other = !on && b.dir && dirOf(b.dir.id); return `<li class="${on ? "" : "out"}"><button class="who" data-act="dirFlip" data-k="${esc(b.id)}" aria-pressed="${on}"><span><bdi>${esc(b.title)}</bdi><small>${MODES[kindOf(b)]}${other ? `, עכשיו ב"${esc(other.name)}"` : ""}</small></span><i>${on ? icon("check") : ""}</i></button></li>`; }).join("")}</ul><button class="go" data-act="close">סיום</button>`]; };
const dirMenuSheet = id => [dirOf(id).name, rows([["dirEdit", "שינוי שם ותאריך", "", "edit", id], ["dirFrom", "הוספת לוחות ששמרתי", "", "plus", id], ["dirDel", "מחיקת התיקייה", "הלוחות עצמם נשארים", "erase", id]])];
const dirPickSheet = id => { const b = boards.find(b => b.id === id) || board, l = dirs(); return ["לאיזו תיקייה?", `${l.length ? `<ul class="fits">${l.map(d => { const on = b.dir?.id === d.id; return `<li><button class="who" data-act="dirPut" data-k="${esc(d.id)}" aria-pressed="${on}"><span><bdi>${esc(d.name)}</bdi>${d.date ? `<small>${dirDay(d)}</small>` : ""}</span><i>${on ? icon("check") : ""}</i></button></li>`; }).join("")}</ul>` : "<p>עוד אין תיקיות.</p>"}${rows([["dirNew", "תיקייה חדשה", "", "plus", id], ...(b.dir ? [["dirPut", "הוצאה מהתיקייה", "", "x", ""]] : [])])}`]; };
const dirRow = b => ["dirPick", "תיקייה", b.dir ? dirOf(b.dir.id)?.name || b.dir.name : "שמירה בתיקייה של משחק", "folder", b.id];
/* בשמירה הראשונה של לוח אפשר לבחור גם תיקייה */
const dirField = () => { const l = dirs(); if (board.dir && !l.some(d => d.id === board.dir.id)) l.unshift(board.dir); return l.length ? `<div class="f"><label>תיקייה<select id="f-dir"><option value="">בלי תיקייה</option>${l.map(d => `<option value="${esc(d.id)}" ${board.dir?.id === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label></div>` : ""; };
/* לוח חדש שנפתח מתוך תיקייה. הרכב מקבל ממנה גם את היריבה והתאריך */
function joinDir(b) {
  const d = into && dirOf(into); into = null; if (!d) return; b.dir = d; room = "all/d_" + d.id;
  if (b.mode === "lineup") { const opp = d.name.replace(/^(מול|נגד)\s+/, ""); b.match = { ...b.match, ...(opp !== d.name ? { opp: opp.slice(0, 24) } : {}), ...(d.date ? { date: d.date } : {}) }; if (b.match.opp) { b.away.name = b.match.opp; b.title = "הרכב מול " + b.match.opp; } }
}
let moving = null, filling = null;
const dirActs = {
  dirNew(k) { moving = k || null; sheet(dirForm, {}); }, dirEdit(k) { sheet(dirForm, { id: k }); }, dirMenu: k => sheet(dirMenuSheet, k), dirAdd: k => sheet(dirAddSheet, k),
  saveDir() {
    const name = $("d-name").value.trim(), date = $("d-date").value; if (!name) return $("d-name").focus();
    const old = sheetArg?.id, d = { id: old || uid(), name, ...(date ? { date } : {}), at: Date.now() }; keepDir(d);
    if (old) { for (const b of boards) if (b.dir?.id === old) setDir(b.id, d); save(); return openLobby("all/d_" + old); }
    if (moving) { const m = moving; moving = null; setDir(m, d); closeSheet(); return toast(boards.some(b => b.id === m) ? `עבר ל"${name}"` : `ייכנס ל"${name}" כשתשמור`); }
    save(); openLobby("all/d_" + d.id);
  },
  dirPick(k) { moving = k; sheet(dirPickSheet, k); },
  dirPut(k) { const d = k ? dirOf(k) : null, m = moving; moving = null; setDir(m, d); closeSheet(); toast(!d ? "יצא מהתיקייה" : boards.some(b => b.id === m) ? `עבר ל"${d.name}"` : `ייכנס ל"${d.name}" כשתשמור`); },
  dirFrom(k) { filling = k; sheet(dirFromSheet, k); }, dirFlip(k) { const b = boards.find(b => b.id === k); setDir(k, b.dir?.id === filling ? null : dirOf(filling)); refreshSheet(); },
  dirMake(k) { const [kind, id] = k.split("|"); openLobby(kind); into = id; const d = dirOf(id); $("lobby").querySelector(".wrap").insertAdjacentHTML("afterbegin", `<p class="dirday">הלוח החדש ייכנס לתיקייה "${esc(d.name)}"</p>`); },
  dirDel(k) { const d = dirOf(k); undir = [d, inDir(k).map(b => b.id)]; for (const i of undir[1]) setDir(i, null); if (board.dir?.id === k) delete board.dir; last = JSON.stringify(board); prefs.dirs = (prefs.dirs || []).filter(x => x.id !== k); save(); openLobby("all"); toast("התיקייה נמחקה. הלוחות נשארו", "undir"); },
  undir() { if (!undir) return; keepDir(undir[0]); for (const i of undir[1]) setDir(i, undir[0]); undir = null; $("toast").classList.remove("on"); openLobby("all"); },
  dirShow(k) { openShow(inDir(k).filter(b => !isTrain(b))); }
};
