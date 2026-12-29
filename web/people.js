"use strict";
/* המשתמשים של המכשיר. אחרי כניסה אחת עם סיסמה כל אחד נשמר כאן עם שם ותמונה, ונכנס בנגיעה.
   נטען לפני cloud.js. בלי סיסמאות: נשמר רק אישור הכניסה שהשרת נתן למכשיר הזה */
const FACE_OK = /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/;
const people = () => { const l = raw.get("v3_people"); return Array.isArray(l) ? l.filter(p => p?.id && p.email) : []; };
const setPeople = l => raw.set("v3_people", l);
function person(id, patch) { const l = people(), p = l.find(p => p.id === id); if (p) Object.assign(p, patch); else if (patch.email) l.push({ id, ...patch }); else return; setPeople(l); }
const dropPerson = id => setPeople(people().filter(p => p.id !== id));
const callName = p => p.name || p.email.split("@")[0];
/* כשיש כמה משתמשים, כל פתיחה של האפליקציה מתחילה בבחירה מי נכנס */
const inside = { get: () => { try { return sessionStorage.getItem("v3_in"); } catch { return "1"; } }, set: id => { try { id ? sessionStorage.setItem("v3_in", id) : sessionStorage.removeItem("v3_in"); } catch { /* בלי אחסון */ } } };
const mustPick = () => people().length > 1 && !inside.get();
let doorFor = null; /* null: רשימת המשתמשים. "": טופס למשתמש חדש. מזהה: סיסמה למשתמש הזה */
const faceOf = p => FACE_OK.test(p.face || "") ? `<img src="${p.face}" alt="">` : `<i>${esc([...callName(p)][0]?.toUpperCase() || "?")}</i>`;
const peopleRow = l => `<div class="people">${l.map(p => `<button data-act="enterAs" data-k="${esc(p.id)}"><span class="pface">${faceOf(p)}</span><b>${esc(callName(p))}</b>${p.session ? "" : "<small>עם סיסמה</small>"}</button>`).join("")}<button data-act="enterNew" class="newp"><span class="pface">${icon("plus")}</span><b>משתמש אחר</b></button></div>`;
/* מחליפים משתמש רק אחרי שהסנכרון של הקודם נעצר, כדי שלוחות לא יעברו בטעות בין משתמשים */
async function quiet() { flush(); leaving = true; clearTimeout(cloud.timer); if (cloud.busy) await cloud.busy; if (refreshing) await refreshing.catch(() => {}); await raw.done(); }
async function enterAs(id) {
  const p = people().find(p => p.id === id); if (!p) return;
  if (cloud.session?.user.id === id && !cloud.session.expired) { inside.set(id); doorFor = null; choosing = false; $("door")?.remove(); return openGate(); }
  if (!p.session) { doorFor = id; $("door")?.remove(); openLogin(); $("a-pass")?.focus(); return; }
  document.querySelector(`[data-act=enterAs][data-k="${CSS.escape(id)}"]`)?.classList.add("wait");
  await quiet(); raw.set("cloud_session", p.session); inside.set(id); location.reload();
}
let choosing = false;
function switchUser() { keepMe(); keepDoor(); flush(); inside.set(null); doorFor = null; choosing = true; closeSheet(); openLogin(); }
/* פעם אחת, אחרי שהנתונים ירדו ועוד אין שם */
function askMe() { if (!cloud.session || prefs.asked || prefs.me?.name || needLogin() || !gateOpen() || $("sheet").open || working()) return; prefs.asked = true; save(); sheet(meSheet); }
const smallFace = (img, v) => { const c = document.createElement("canvas"); c.width = c.height = 200; cut(c.getContext("2d"), 200, img, v); return c.toDataURL("image/jpeg", .86); };
/* השם והתמונה שלי: נשמרים במשתמש בענן, והעותק שבמכשיר מופיע במסך הכניסה */
function keepMe() { if (!cloud.session) return; const id = cloud.session.user.id, p = people().find(p => p.id === id), n = { email: cloud.session.user.email, name: String(prefs.me?.name || "").slice(0, 20), face: FACE_OK.test(prefs.me?.face || "") ? prefs.me.face : "" }; if (!p || p.name !== n.name || p.face !== n.face) person(id, n); }
const meSheet = () => ["השם והתמונה שלי", `<p>ככה תופיע במסך הכניסה של המכשיר הזה.</p><div class="mybig"><span class="pface">${faceOf({ ...prefs.me, email: cloud.session.user.email })}</span><div><button data-act="mePhoto">${prefs.me?.face ? "החלפת תמונה" : "בחירת תמונה"}</button>${prefs.me?.face ? `<button data-act="meNoPhoto">הסרה</button>` : ""}</div></div>
  <form data-act="saveMe"><div class="f"><label>שם<input type="text" id="me-name" maxlength="20" placeholder="איך קוראים לך?" value="${esc(prefs.me?.name || "")}"></label></div><button class="go">שמירה</button></form>`];
const setMe = v => { const t = $("me-name")?.value.trim(); prefs.me = { ...prefs.me, ...(t ? { name: t } : {}), ...v }; save(); keepMe(); };
const peopleActs = {
  enterAs, enterNew() { doorFor = ""; $("door")?.remove(); openLogin(); $("a-email")?.focus(); }, doorBack() { doorFor = null; $("door")?.remove(); openLogin(); }, switchUser,
  me: () => sheet(meSheet), mePhoto() { setMe({}); choosePhoto({ me: true }); }, meNoPhoto() { setMe({ face: "" }); refreshSheet(); },
  saveMe() { setMe({ name: $("me-name").value.trim() }); closeSheet(); if (gateOpen()) openGate(); toast("נשמר. ככה תופיע במסך הכניסה"); }
};
