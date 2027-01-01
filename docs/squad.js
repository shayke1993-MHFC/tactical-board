"use strict";
/* זמינות שחקנים. p.out היא הסיבה, p.back התאריך שבו חוזרים. מי שהגיע יום החזרה שלו זמין שוב לבד */
const WHY = ["פצוע", "חולה", "מושעה", "בנבחרת", "סיבה אישית"], NOT = "לא זמין";
const dayFor = b => (isTrain(b) ? b.plan?.date : b.mode === "lineup" ? b.match?.date : "") || today();
const isOut = (p, day = today()) => !!p?.out && !(p.back && p.back <= day);
const outHere = p => isOut(p, lobbyOpen() ? today() : dayFor(board));
const shortDay = v => new Date(v + "T12:00").toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
/* בדף הבית: הסיבה מתחת לשם, ומי שסומן בלי סיבה מזמין להוסיף */
const whyLine = p => (p.out === NOT ? p.back ? "" : "להוסיף סיבה" : p.out) + (p.back ? `${p.out === NOT ? "" : ", "}עד ${shortDay(p.back)}` : "");
const outText = p => p.out + (p.back ? `, חוזר ב־${shortDay(p.back)}` : "");
const fit = () => squad.filter(p => !isOut(p)).length;
/* קודם הזמינים, ואחריהם מי שלא, עם הסיבה */
const byFit = list => [list.filter(p => !outHere(p)), list.filter(outHere)];
const outList = list => list.length ? `<h3>לא זמינים</h3><ul class="outs">${inOrder(list).map(p => `<li ${seekOf(p)}>${avatar(p)}<span>${esc(p.name)}<small>${esc(outText(p))}</small></span><button data-act="fitAgain" data-k="${esc(p.id)}">חזר</button></li>`).join("")}</ul>` : "";
function setOut(p, why, back) { if (why) p.out = why; else { delete p.out; delete p.back; } if (back !== undefined) { if (back) p.back = back; else delete p.back; } save(); }
/* פנים גדולות בכרטיס. גודל הראש דומה אצל כולם, ותמונה שנחתכה צמוד לפנים יורדת עד תחתית הכרטיס במקום לגדול */
function drawBust(x, w, h, img) {
  const b = bust(img), tall = Math.max(60, b.end - b.top), k = clamp(h * .86 / tall, w * .58 / b.head, Math.max(w * .58 / b.head, Math.min(w * .7 / b.head, h * .86 / tall))), y = Math.max(h * .12 - b.top * k, h + 1 - b.end * k);
  x.drawImage(b.c, w / 2 - b.cx * k, y, 276 * k, 276 * k);
}
/* בחירת סיבה: מהרשימה, או במילים שלך */
let asking = null;
const whyPick = p => `<div class="roles">${WHY.map(w => `<button data-act="why" data-k="${esc(p.id)}" data-v="${w}" class="${p.out === w ? "on" : ""}" aria-pressed="${p.out === w}">${w}</button>`).join("")}<input type="text" class="ownwhy" data-why="${esc(p.id)}" maxlength="20" placeholder="סיבה אחרת" aria-label="סיבה אחרת" enterkeyhint="done" autocomplete="off" value="${[NOT, ...WHY].includes(p.out) ? "" : esc(p.out)}"></div>`;
function wireWhy() {
  $("body").querySelectorAll("[data-why]").forEach(f => {
    const p = squad.find(p => p.id === f.dataset.why);
    /* לא בונים את החלונית מחדש תוך כדי הקלדה, כדי שלחיצה על כפתור אחר לא תלך לאיבוד */
    f.oninput = () => { const v = f.value.trim(); if (!v && WHY.includes(p.out)) return; setOut(p, v || NOT); f.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === p.out)); document.querySelectorAll(`[data-whyof="${CSS.escape(p.id)}"]`).forEach(el => el.textContent = outText(p)); homeAgain(); };
    f.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); f.blur(); asking = null; refreshSheet(); } };
  });
}
const mateSheet = id => {
  const p = squad.find(p => p.id === id); if (!p) return ["שחקן", ""]; const out = isOut(p);
  return [p.name, `<div class="mateface ${out ? "out" : ""}"><canvas id="mface"></canvas><div>${p.number ? `<b dir="ltr">${esc(p.number)}</b>` : ""}<span data-whyof="${esc(id)}">${out ? esc(outText(p)) : "זמין"}</span></div></div>
  <div class="f three3"><label>מספר<input type="text" inputmode="numeric" maxlength="2" data-num="${esc(id)}" value="${esc(p.number)}"></label><label>שם<input type="text" maxlength="26" data-name="${esc(id)}" value="${esc(p.name)}"></label><label>כינוי על המגרש<input type="text" maxlength="14" data-nick="${esc(id)}" value="${esc(p.nick || "")}"></label></div>
  <div class="f"><label>עמדה${posSelect(p)}</label></div>
  <div class="seg"><button data-act="fitSet" data-k="${esc(id)}" data-v="1" class="${out ? "" : "on"}">זמין</button><button data-act="fitSet" data-k="${esc(id)}" data-v="0" class="${out ? "on" : ""}">לא זמין</button></div>
  ${out ? `<h3>סיבה</h3>${whyPick(p)}<div class="f" style="margin-top:18px"><label>חוזר בתאריך (לא חובה)<input type="date" id="m-back" value="${esc(p.back || "")}"></label></div><p>ביום הזה הוא יחזור להיות זמין לבד. ${teamOn() ? "כל הצוות רואה את הזמינות ואת הסיבה." : "הסיבה רשומה רק אצלך."} היא מופיעה בדף הבית ובסגל, ולא בתמונות, בדף האימון או בלוחות ששולחים.</p>` : ""}
  <h3>פעולות</h3>${rows([["photoSquad", photos[p.photo] ? "החלפת תמונה" : "הוספת תמונה", "", "photo", id], ...(lobbyOpen() || isTrain(board) || board.ro || onPitch(p) ? [] : [["squadIn", "הכנסה ללוח", "", "plus", id]]), ["team", "כל הסגל", `${fit()} מתוך ${squad.length} זמינים`, "team", "squad"], ["squadDel", "הסרה מהסגל", "", "erase", id]])}`,
  () => { teamWire("squad")(); wireWhy(); const c = $("mface"), img = photoOfId(p.photo), x = c.getContext("2d"); c.width = 264; c.height = 296; if (img) drawBust(x, 264, 296, img); else face(c, "home", p, 34, 100); if ($("m-back")) $("m-back").onchange = e => { setOut(p, p.out, e.target.value); refreshSheet(); homeAgain(); }; }];
};
const fitSheet = () => { const n = fit(); return ["מי זמין", squad.length ? `<p class="fitsum"><b>${n}</b> זמינים${squad.length - n ? `, <b>${squad.length - n}</b> לא` : ""}. לחיצה על שחקן משנה, ואז בוחרים סיבה. ${teamNote()}</p>
  ${pickBar()}${pickList(squad, p => { const o = isOut(p); return `<li ${seekOf(p)} class="${o ? "out" : ""}"><button class="who" data-act="fitFlip" data-k="${esc(p.id)}" aria-pressed="${!o}">${avatar(p)}<span>${esc(p.name)}${tagOf(p)}</span><i>${o ? "" : icon("check")}</i></button>${o ? `<button class="why" data-act="whyAsk" data-k="${esc(p.id)}" data-whyof="${esc(p.id)}" aria-expanded="${asking === p.id}">${esc(p.out === NOT && asking !== p.id ? whyLine(p) : outText(p))}</button>${asking === p.id ? `<div class="ask">${whyPick(p)}<button class="more" data-act="mate" data-k="${esc(p.id)}">תאריך חזרה ועוד פרטים</button></div>` : ""}` : ""}</li>`; }, "fits")}${squad.length - n ? `<button class="go alt" data-act="fitAll">כולם זמינים</button>` : ""}` : `<p>קודם צריך סגל.</p><button class="go" data-act="team" data-k="squad">לסגל</button>`, () => { drawAvatars(); wirePick(); wireWhy(); }]; };
/* הסימון נראה מיד גם בדף הבית שמאחורי החלונית */
function homeAgain() { if (!gateOpen()) return renderSide(); document.querySelectorAll(".mate[data-k]").forEach(el => { const p = squad.find(p => p.id === el.dataset.k); if (!p) return; el.classList.toggle("out", isOut(p)); el.querySelector("em").textContent = isOut(p) ? whyLine(p) : ""; }); if ($("fitn")) $("fitn").textContent = fit(); }
/* שחקנים לא זמינים שכבר משובצים בלוח של היום או של מועד עתידי */
const wrongHere = b => dayFor(b) < today() ? [] : [...new Set(b.steps.flatMap(s => s.markers.map(inSquad)).filter(p => p && isOut(p, dayFor(b))))];
function warnOut(b) { if (b.ro || !(isTrain(b) || b.mode === "lineup")) return; const l = wrongHere(b); if (l.length) toast(l.length === 1 ? `${l[0].name} משובץ כאן, והוא ${NOT}` : `${l.length} שחקנים כאן לא זמינים: ${l.map(p => p.nick || p.name).slice(0, 3).join(", ")}${l.length > 3 ? " ועוד" : ""}`); }
/* חלוקה של כל הזמינים: קודם לפי הקבוצה באימון הקודם, ואחר כך לקבוצה הקטנה */
function assignAll() {
  const on = k => cur().markers.filter(m => m.kind === k && m.pid && !m.bib).length, keeper = k => cur().markers.some(m => m.kind === k && m.gk && m.pid), prev = boards.filter(b => isTrain(b) && b.id !== board.id).sort((a, b) => b.updated - a.updated)[0], half = Math.ceil(squad.filter(p => !outHere(p)).length / 2); let n = 0;
  for (const p of squad.filter(p => !outHere(p) && !onPitch(p)).sort((a, b) => !!b.gk - !!a.gk)) {
    const was = prev?.steps[0].markers.find(m => m.pid === p.id && !m.bib)?.kind, small = on("home") <= on("away") ? "home" : "away";
    assign(p.id, p.gk ? !keeper("home") ? "home" : !keeper("away") ? "away" : small : was && on(was) < half ? was : small); n++;
  }
  return n;
}
/* מי שלא זמין יוצא מאימון חדש, והמקום שלו נשאר פנוי עם המספר */
const withoutOut = b => { for (const s of b.steps) for (const m of s.markers) { const p = m.pid && squad.find(p => p.id === m.pid); if (p && isOut(p, dayFor(b))) { delete m.pid; delete m.nick; delete m.photo; m.name = ""; } } return b; };
let sacked = null;
const nextBare = () => { const l = cur().markers.filter(m => m.kind === "home" && !inSquad(m) && !m.name && m.id !== selected).sort((a, b) => !!b.gk - !!a.gk || a.number - b.number); return l[0]; };
const squadActs = {
  squadBack() { if (!sacked) return; squad.push(sacked); sacked = null; sortSquad(); save(); if ($("sheet").open) refreshSheet(); $("toast").classList.remove("on"); },
  mate: k => sheet(mateSheet, k), fitList() { asking = null; sheet(fitSheet); }, whyAsk(k) { asking = asking === k ? null : k; refreshSheet(); },
  fitSet(k, v) { const p = squad.find(p => p.id === k); setOut(p, v === "1" ? "" : isOut(p) ? p.out : NOT, v === "1" || !isOut(p) ? "" : undefined); refreshSheet(); homeAgain(); },
  why(k, v) { const p = squad.find(p => p.id === k); setOut(p, p.out === v ? NOT : v); asking = null; refreshSheet(); homeAgain(); },
  fitFlip(k) { const p = squad.find(p => p.id === k); setOut(p, isOut(p) ? "" : NOT, ""); asking = isOut(p) ? k : null; refreshSheet(); homeAgain(); }, fitAgain(k) { setOut(squad.find(p => p.id === k), ""); refreshSheet(); homeAgain(); },
  fitAll() { squad.forEach(p => setOut(p, "")); refreshSheet(); homeAgain(); },
  assignAll() { const n = assignAll(); commit(); refreshSheet(); toast(n ? `${n} שחקנים חולקו לשתי קבוצות` : "כל הזמינים כבר באימון", n ? "undo" : ""); },
  skipBare() { const m = nextBare(); selected = m ? m.id : null; m ? refreshSheet() : closeSheet(); render(); }
};
