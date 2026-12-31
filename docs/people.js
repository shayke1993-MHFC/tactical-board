"use strict";
/* כניסה אחת לכל הצוות, ובתוכה משתמש לכל איש צוות: תמונה ושם, בלי סיסמה. לכל אחד הלוחות וההגדרות שלו, ומשתפים בנגיעה.
   כל איש צוות הוא שורה בשרת (me_...), וכל לוח רשום על שמו (by). מי שהיה כאן לפני החלוקה הוא "first" */
const FACE_OK = /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/, FIRST = "first";
/* בלי חיבור לענן האפליקציה עובדת לבד במכשיר: אותם משתמשים בנגיעה, והכול נשמר כאן. דבר מהענן לא נראה עד שמתחברים */
const LOCAL = !raw.get("cloud_session")?.user?.id && (/^https?:/.test(window.CLOUD?.url || "") || !!window.claude);
const acct = raw.get("cloud_session")?.user?.id || (LOCAL ? "local" : ""), pidKey = "v3_pid_" + acct, crewKey = "v3_crew_" + acct;
/* מכשיר שכבר היה בשימוש לפני החלוקה ממשיך כמשתמש הראשון */
const pid = !acct ? "" : LOCAL ? raw.get(pidKey) || FIRST : raw.get(pidKey) || (raw.get(`u_${acct}_v3_sync`) ? FIRST : "");
if (pid && !LOCAL && !raw.get(pidKey)) raw.set(pidKey, pid);
const crew = () => { const l = raw.get(crewKey); return Array.isArray(l) ? l.filter(p => !p.gone) : []; }, others = () => crew().filter(p => p.id !== pid);
const callName = p => p?.name || "בלי שם";
/* כשיש כמה אנשי צוות, כל פתיחה של האפליקציה מתחילה בבחירה מי נכנס */
const inside = { get: () => { try { return sessionStorage.getItem("v3_in"); } catch { return "1"; } }, set: id => { try { id ? sessionStorage.setItem("v3_in", id) : sessionStorage.removeItem("v3_in"); } catch { /* בלי אחסון */ } } };
let choosing = false;
const mustPick = () => LOCAL ? choosing || !inside.get() : !pid || choosing || crew().length > 1 && !inside.get();
const faceOf = p => FACE_OK.test(p?.face || "") ? `<img src="${p.face}" alt="">` : `<i>${esc([...callName(p)][0] || "?")}</i>`;
/* קו תחתון ב-like הוא "כל תו", ולכן מבריחים אותו. אחרת לוח שהמזהה שלו מתחיל במקרה ב-me נעלם */
const ROWS = "me%5C_*", byWho = () => pid === FIRST ? `id=not.like.${ROWS}&or=(data->>by.is.null,data->>by.eq.first)` : `data->>by=eq.${enc(pid)}`;

/* השורה בנויה גם כלוח תקין וריק, כדי שמכשיר עם גרסה ישנה לא ידרוס אותה */
const asRow = (id, d) => ({ ...readBoard(JSON.parse(JSON.stringify(newBoard(d.name || "")))), id: "me_" + id, updated: 0, ...d, title: d.name || "" });
/* ---------- מסך הכניסה ---------- */
const localLinks = () => `<div class="doorlinks">${crew().length ? `<button data-act="crewNew">הוספת משתמש</button>` : ""}${crew().length < 2 ? `<button data-act="squadImport">טעינת קובץ צוות</button>` : ""}${cloud.ready ? `<button data-act="connect">חיבור לענן</button>` : ""}</div>`;
const crewDoor = () => { const l = crew(); return LOCAL ? `<div class="people">${l.map(p => `<button data-act="enterAs" data-k="${esc(p.id)}"><span class="pface">${faceOf(p)}</span><b>${esc(callName(p))}</b></button>`).join("")}${l.length ? "" : `<button data-act="crewNew" class="newp"><span class="pface">${icon("plus")}</span><b>יצירת משתמש</b></button>`}</div>${localLinks()}` : l.length || pid ? `<div class="people">${(l.length ? l : [{ id: pid, name: prefs.me?.name, face: prefs.me?.face }]).map(p => `<button data-act="enterAs" data-k="${esc(p.id)}"><span class="pface">${faceOf(p)}</span><b>${esc(callName(p))}</b></button>`).join("")}</div><p id="a-msg" role="alert"></p><div class="doorlinks"><button data-act="crewNew">הוספת משתמש</button></div>` : `<p class="club" id="a-msg" role="alert">טוען את אנשי הצוות</p><button type="button" class="backp" data-act="crewRetry" hidden>ניסיון נוסף</button>`; };
const doorAgain = () => { if ($("door") && !$("sheet").open) { $("door").remove(); openLogin(); } };
/* אנשי הצוות במכשיר לא מחובר */
const putCrew = l => { l.sort((a, b) => (b.id === FIRST) - (a.id === FIRST) || a.at - b.at); raw.set(crewKey, l); doorAgain(); };
function localAdd({ name, face = "", me }) {
  const l = raw.get(crewKey) || [], word = s => String(s).split(" ")[0]; let p = l.find(p => p.name === name) || me && l.find(p => p.id === FIRST && word(p.name) === word(name));
  if (!p) { if (crew().length >= 12) return false; l.push(p = { id: l.some(p => p.id === FIRST) ? uid() : FIRST, at: Date.now() + l.length }); }
  Object.assign(p, { name, face: face || p.face || "" }); delete p.gone; putCrew(l); if (p.id === pid) { prefs.me = { ...prefs.me, name, face: p.face }; save(); } return true;
}
const localShared = () => others().flatMap(p => (raw.get(spaceFor("", p.id) + "v3_boards") || []).filter(b => b.to?.includes(pid)).map(b => ({ owner: "crew_", crew: p.id, id: b.id, data: b, rev: b.updated, from: callName(p) })));
function startLocal() {
  const p = crew().find(p => p.id === pid); if (p) prefs.me = { ...prefs.me, name: p.name, face: p.face };
  if (pid !== FIRST && !store.get("v3_prefs")) { const f = raw.get("v3_prefs") || {}; if (f.club) prefs.club = f.club; if (f.team) prefs.team = f.team; }
  cloud.sharedIn = localShared();
}
/* בחיבור לענן: כל מי שנוצר במכשיר נמצא לפי השם או נוצר שם, והלוחות שלו עוברים איתו. המקור נמחק רק יחד עם השמירה החדשה */
async function carry(id) {
  const l = raw.get("v3_crew_local") || []; if (!LOCAL || !l.length) return;
  const rows = (await list(`/rest/v1/boards?${mine()}&id=like.${ROWS}&select=id,data,deleted`, "id")).filter(r => !r.deleted), to = {}, word = s => String(s || "").split(" ")[0];
  for (const p of l) {
    const first = rows.find(r => r.id === "me_" + FIRST), row = rows.find(r => r.data?.name === p.name) || p.id === FIRST && first && (!first.data?.name || word(first.data.name) === word(p.name)) && first;
    if (row) { to[p.id] = row.id.slice(3); continue; }
    const n = to[p.id] = p.id !== FIRST ? p.id : first ? uid() : FIRST, data = asRow(n, { kind: "profile", name: p.name, face: p.face || "", at: n === FIRST ? 0 : p.at, ...(p.gone ? { gone: true } : {}) });
    await call("/rest/v1/boards", { method: "POST", body: { id: "me_" + n, data } }); rows.push({ id: "me_" + n, data });
  }
  const pics = raw.get("v3_photos");
  for (const p of l) {
    const src = spaceFor("", p.id), dst = spaceFor(id, to[p.id]), demo = raw.get(src + "v3_demo"), have = raw.get(dst + "v3_boards") || [];
    const come = [raw.get(src + "v3_draft"), ...(raw.get(src + "v3_boards") || [])].filter(Boolean).filter(b => !(b.id === demo?.id && signature(b) === demo.sig) && !have.some(x => x.id === b.id)).map(b => { const c = { ...b }; delete c.by; delete c.to; if (to[p.id] !== FIRST) c.by = to[p.id]; const t = (b.to || []).map(i => to[i]).filter(Boolean); if (t.length) c.to = t; return c; });
    if (come.length) { raw.set(dst + "v3_boards", [...have, ...come]); if (pics) raw.set(dst + "v3_photos", { ...pics, ...raw.get(dst + "v3_photos") }); }
    if (!raw.get(dst + "v3_prefs") && raw.get(src + "v3_prefs")) raw.set(dst + "v3_prefs", raw.get(src + "v3_prefs"));
    for (const k of ["v3_boards", "v3_demo", "v3_prefs", "v3_draft"]) raw.set(src + k, null);
  }
  raw.set("v3_pid_" + id, to[pid] || FIRST); raw.set("v3_pid_local", null); raw.set("v3_crew_local", null);
}
async function loadCrew() {
  if (LOCAL) return [];
  const rows = await list(`/rest/v1/boards?${mine()}&id=like.${ROWS}&select=id,data,updated_at,deleted`, "id");
  const l = rows.filter(r => !r.deleted && !r.data?.gone).map(r => ({ id: r.id.slice(3), name: String(r.data?.name || "").slice(0, 20), face: FACE_OK.test(r.data?.face || "") ? r.data.face : "", at: +r.data?.at || 0 })).sort((a, b) => (b.id === FIRST) - (a.id === FIRST) || a.at - b.at);
  if (JSON.stringify(l) !== JSON.stringify(crew())) { raw.set(crewKey, l); doorAgain(); }
  return rows;
}
/* כניסה ראשונה במכשיר חדש: מביאים את הרשימה. אם אין בה אף אחד, זה המשתמש הראשון */
async function firstDoor() { try { const rows = await loadCrew(); if (!rows.length) await goAs(FIRST); } catch (e) { if (e.kind === "signed_out") return setState("signed_out"); say(problem(e)); const b = document.querySelector("[data-act=crewRetry]"); if (b) b.hidden = false; } }
/* מחליפים רק אחרי שהסנכרון של הקודם נעצר, כדי שלוחות לא יעברו בטעות בין אנשים */
async function quiet() { flush(); leaving = true; clearTimeout(cloud.timer); if (cloud.busy) await cloud.busy; if (refreshing) await refreshing.catch(() => {}); await raw.done(); }
async function goAs(id) { await quiet(); raw.set(pidKey, id); inside.set(id); await raw.done(); location.reload(); }
async function enterAs(id) {
  if (id === pid) { inside.set(id); choosing = false; $("door")?.remove(); return openGate(); }
  document.querySelector(`[data-act=enterAs][data-k="${CSS.escape(id)}"]`)?.classList.add("wait"); await goAs(id);
}
function switchUser() { keepDoor(); flush(); inside.set(null); choosing = true; closeSheet(); openLogin(); loadCrew().catch(() => {}); }
const crewNewSheet = () => ["איש צוות חדש", `<p>יהיו לו לוחות, אימונים והגדרות משלו. הסגל והזמינות משותפים לכולם. את התמונה הוא מוסיף כשהוא נכנס.</p><form data-act="crewAdd"><div class="f"><label>שם<input type="text" id="c-name" maxlength="20" required></label></div><p id="a-msg" role="alert"></p><button class="go">הוספה</button></form>`];
async function crewAdd(name) {
  if (LOCAL) return crew().some(p => p.name === name) ? "כבר יש משתמש בשם הזה" : localAdd({ name }) ? "" : "אפשר עד 12 אנשי צוות";
  const rows = await loadCrew(), same = rows.find(r => r.data?.name === name);
  if (same && !same.data.gone) return "כבר יש איש צוות בשם הזה"; if (crew().length >= 12) return "אפשר עד 12 אנשי צוות";
  const id = same ? same.id.slice(3) : uid(), data = same ? { ...same.data, gone: false } : asRow(id, { kind: "profile", name, face: "", at: Date.now() });
  if (same) { const r = await call(`/rest/v1/boards?${mine()}&id=eq.${enc(same.id)}&updated_at=eq.${enc(same.updated_at)}&select=id`, { method: "PATCH", body: { data }, headers: back1 }); if (!r[0]) return "נסו שוב"; }
  else await call("/rest/v1/boards", { method: "POST", body: { id: "me_" + id, data } });
  await loadCrew(); return "";
}
const crewSheet = () => ["אנשי הצוות", `<ul class="outs crew">${crew().map(p => `<li><span class="pface">${faceOf(p)}</span><span>${esc(callName(p))}${p.id === pid ? "<small>זה אתה</small>" : ""}</span>${p.id !== pid && p.id !== FIRST ? `<button data-act="crewDrop" data-k="${esc(p.id)}">הסרה</button>` : ""}</li>`).join("")}</ul><button class="go" data-act="crewNew">הוספת איש צוות</button><button class="go alt" data-act="squadImport">טעינת קובץ צוות</button><p style="margin-top:14px">הסרה מורידה את התמונה ממסך הכניסה. הלוחות שלו נשמרים, ואם מוסיפים שוב מישהו באותו שם הם חוזרים.</p>`];
/* קובץ צוות: שמות ותמונות בבת אחת. מי שמסומן me הוא המשתמש הראשון, מי שכבר קיים רק מתעדכן */
async function crewLoad(people) {
  let n = 0;
  for (const p of people.slice(0, 12)) {
    const name = String(p?.name || "").trim().slice(0, 20), face = FACE_OK.test(p?.face || "") && p.face.length < 200000 ? p.face : ""; if (!name) continue;
    if (LOCAL) { if (localAdd({ name, face, me: p.me })) n++; continue; }
    const rows = await loadCrew(), row = p.me ? rows.find(r => r.id === "me_" + FIRST) : rows.find(r => r.data?.name === name);
    if ((row ? row.id.slice(3) : p.me ? FIRST : "") === pid) { prefs.asked = true; setMe({ name, ...(face ? { face } : {}) }); await sync(true); n++; continue; }
    if (row) { const r = await call(`/rest/v1/boards?${mine()}&id=eq.${enc(row.id)}&updated_at=eq.${enc(row.updated_at)}&select=id`, { method: "PATCH", body: { deleted: false, data: { ...row.data, name, title: name, gone: false, ...(face ? { face } : {}) } }, headers: back1 }); if (r[0]) n++; continue; }
    if (crew().length >= 12) break;
    const id = p.me ? FIRST : uid(); await call("/rest/v1/boards", { method: "POST", body: { id: "me_" + id, data: asRow(id, { kind: "profile", name, face, at: Date.now() }) } }); n++;
  }
  await loadCrew(); return n;
}
async function crewDrop(id) { if (LOCAL) { const l = raw.get(crewKey) || []; l.find(p => p.id === id).gone = true; return putCrew(l); } const r = (await loadCrew()).find(r => r.id === "me_" + id); if (r) await call(`/rest/v1/boards?${mine()}&id=eq.${enc(r.id)}&updated_at=eq.${enc(r.updated_at)}`, { method: "PATCH", body: { data: { ...r.data, gone: true } } }); await loadCrew(); }

/* ---------- השם, התמונה וההגדרות שלי ---------- */
const mineRow = () => ({ kind: "profile", name: String(prefs.me?.name || "").slice(0, 20), face: FACE_OK.test(prefs.me?.face || "") ? prefs.me.face : "", set: Object.fromEntries(VIEW.map(k => [k, prefs[k]])) });
async function syncMe() {
  const row = (await loadCrew()).find(r => r.id === "me_" + pid), meta = readMeta(), m = meta.me, local = mineRow(), sig = digest(local);
  if (row && m?.rev !== row.updated_at && (!m || sig === m.sig)) {
    const d = row.data || {}; prefs.me = { ...prefs.me, name: String(d.name || prefs.me?.name || "").slice(0, 20), face: FACE_OK.test(d.face || "") ? d.face : "" };
    for (const k of VIEW) if (d.set && typeof d.set[k] === typeof prefs[k]) prefs[k] = d.set[k]; if (!LOOKS[prefs.look]) prefs.look = "grass"; if (!SPEEDS[prefs.speed]) prefs.speed = "normal";
    meta.me = { rev: row.updated_at, sig: digest(mineRow()) }; store.set("v3_sync", meta); flush(); refreshUi(); return;
  }
  if (row && sig === m?.sig) return;
  const data = asRow(pid, { ...local, at: row?.data?.at || (pid === FIRST ? 0 : Date.now()) });
  let r; try { r = row ? await call(`/rest/v1/boards?${mine()}&id=eq.${enc(row.id)}&updated_at=eq.${enc(row.updated_at)}&select=updated_at`, { method: "PATCH", body: { data, deleted: false }, headers: back1 }) : await call("/rest/v1/boards?select=updated_at", { method: "POST", body: { id: "me_" + pid, data }, headers: back1 }); } catch (e) { if (e.status !== 409) throw e; r = []; }
  if (r[0]) { const now = readMeta(); now.me = { rev: r[0].updated_at, sig }; store.set("v3_sync", now); await loadCrew(); }
}
/* גרסה קודמת, לפני החלוקה, הורידה את כל הלוחות של החשבון. מה שלא שלי יורד מהמכשיר, לא מהענן */
function onlyMine() {
  const alien = boards.filter(b => String(b.id).startsWith("me_") || (b.by || FIRST) !== pid && (b.by || readMeta().boards[b.id])); if (!alien.length) return;
  const meta = readMeta(); for (const b of alien) { delete meta.boards[b.id]; dropLocal(b.id); } store.set("v3_sync", meta); flush();
}
/* פעם אחת, אחרי שהנתונים ירדו ועוד אין שם או תמונה */
function askMe() { if (!cloud.session || prefs.asked || prefs.me?.name && prefs.me.face || needLogin() || !gateOpen() || $("sheet").open || working()) return; prefs.asked = true; save(); sheet(meSheet); }
const smallFace = (img, v) => { const c = document.createElement("canvas"); c.width = c.height = 200; cut(c.getContext("2d"), 200, img, v); return c.toDataURL("image/jpeg", .86); };
const meSheet = () => ["השם והתמונה שלי", `<p>ככה תופיע במסך הכניסה${LOCAL ? "" : ", בכל המכשירים של הצוות"}.</p><div class="mybig"><span class="pface">${faceOf(prefs.me)}</span><div><button data-act="mePhoto">${prefs.me?.face ? "החלפת תמונה" : "בחירת תמונה"}</button>${prefs.me?.face ? `<button data-act="meNoPhoto">הסרה</button>` : ""}</div></div>
  <form data-act="saveMe"><div class="f"><label>שם<input type="text" id="me-name" maxlength="20" placeholder="איך קוראים לך?" value="${esc(prefs.me?.name || "")}"></label></div><button class="go">שמירה</button></form>`];
const setMe = v => { const t = $("me-name")?.value.trim(); prefs.me = { ...prefs.me, ...(t ? { name: t } : {}), ...v }; save(); syncSoon(400); if (LOCAL && prefs.me.name) { const l = raw.get(crewKey) || []; let p = l.find(p => p.id === pid); if (!p) l.push(p = { id: pid, at: 0 }); Object.assign(p, { name: prefs.me.name, face: prefs.me.face || "" }); putCrew(l); } };

/* ---------- שיתוף בין אנשי הצוות ---------- */
let sharing = null;
const crewShareSheet = () => {
  const b = boards.find(b => b.id === sharing) || board, l = others(), to = b.to || [];
  return ["שיתוף עם הצוות", l.length ? `<p>מי שנבחר רואה את "${esc(b.title)}" תחת "שותפו איתי", עם כל עדכון שלך. הוא יכול לשמור עותק ולערוך אותו.</p><ul class="fits crew">${l.map(p => { const on = to.includes(p.id); return `<li class="${on ? "" : "out"}"><button class="who" data-act="shareTo" data-k="${esc(p.id)}" aria-pressed="${on}"><span class="pface">${faceOf(p)}</span><span>${esc(callName(p))}</span><i>${on ? icon("check") : ""}</i></button></li>`; }).join("")}</ul>${l.length > 1 ? `<button class="go alt" data-act="shareTo" data-k="*">${l.every(p => to.includes(p.id)) ? "הפסקת השיתוף" : "שיתוף עם כולם"}</button>` : ""}<button class="go" data-act="close">סיום</button>` : `<p>עוד אין אנשי צוות נוספים. מוסיפים אותם פעם אחת, והם יופיעו כאן ובמסך הכניסה.</p><button class="go" data-act="crewNew">הוספת איש צוות</button>`];
};
function shareTo(k) {
  const b = boards.find(b => b.id === sharing) || board, all = others().map(p => p.id), was = b.to || [], now = k === "*" ? all.every(i => was.includes(i)) ? [] : all : was.includes(k) ? was.filter(i => i !== k) : [...was, k];
  if (now.length) b.to = now; else delete b.to; b.updated = Date.now(); if (b.id === board.id) { if (b.to) board.to = b.to; else delete board.to; last = JSON.stringify(board); } save(); syncSoon(400); refreshSheet();
}
async function crewShared() {
  const heads = await list(`/rest/v1/boards?${mine()}&deleted=is.false&data->to=cs.${enc(JSON.stringify([pid]))}&select=id,updated_at`, "id"), out = [];
  for (const h of heads) {
    const have = cloud.sharedIn.find(x => x.crew && x.id === h.id); if (have?.rev === h.updated_at) { out.push({ ...have, from: callName(crew().find(p => p.id === have.crew)) }); continue; }
    const r = (await call(`/rest/v1/boards?${mine()}&id=eq.${enc(h.id)}&select=data,updated_at`))[0]; if (!r) continue;
    const by = r.data.by || FIRST; if (by !== pid) out.push({ owner: "crew_", crew: by, id: h.id, data: r.data, rev: r.updated_at, from: callName(crew().find(p => p.id === by)) });
  }
  return out;
}
const peopleActs = {
  enterAs, switchUser, crewRetry() { say("טוען את אנשי הצוות"); firstDoor(); }, crewNew: () => sheet(crewNewSheet), crew: () => sheet(crewSheet),
  crewAdd: () => during(async () => { const n = $("c-name").value.trim(); if (!n) return; try { const t = await crewAdd(n); if (t) return say(t); if ($("door")) { closeSheet(); doorAgain(); } else sheet(crewSheet); toast(`${n} נוסף לצוות`); } catch (e) { say(problem(e)); } }),
  async crewDrop(k) { const p = crew().find(p => p.id === k); try { await crewDrop(k); refreshSheet(); toast(`${callName(p)} הוסר ממסך הכניסה`); } catch (e) { toast(problem(e)); } },
  shareCrew(k) { if (!k && isDraft()) { after = () => acts.shareCrew(); return sheet(keepSheet, "share"); } sharing = k || board.id; sheet(crewShareSheet); }, shareTo,
  me: () => sheet(meSheet), mePhoto() { setMe({}); choosePhoto({ me: true }); }, meNoPhoto() { setMe({ face: "" }); refreshSheet(); },
  saveMe() { setMe({ name: $("me-name").value.trim() }); closeSheet(); if (gateOpen()) openGate(); toast("נשמר. ככה תופיע במסך הכניסה"); }
};
