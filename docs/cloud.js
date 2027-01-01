"use strict";
/* משתמשים וסנכרון. העבודה נשמרת קודם במכשיר, ומסתנכרנת כשיש רשת */
const cloud = {
  url: (window.CLOUD?.url || "").replace(/\/+$/, ""), key: window.CLOUD?.key || "",
  session: null, state: "", at: 0, sharedIn: [], sharesOut: [], busy: false, timer: 0, wait: 0
};
cloud.ready = /^https?:\/\/.+/.test(cloud.url) && !!cloud.key && !/^sb_secret_/.test(cloud.key);
if (cloud.ready) { const s = raw.get("cloud_session"); if (s?.user?.id && s.refresh_token) cloud.session = s; }
/* לכל משתמש מרחב אחסון נפרד במכשיר */
const DATA_KEYS = ["v3_boards", "v3_prefs", "v3_squad", "v3_photos", "v3_crest", "v3_sync", "v3_shared", "v3_demo", "v3_draft"];
const spaceOf = id => id ? `u_${id}_` : "";
/* במכשיר לא מחובר המשתמש הראשון יושב במרחב הפתוח, והאחרים לידו */
const spaceFor = (id, p) => p && p !== FIRST ? spaceOf((id || "local") + "_p" + p) : spaceOf(id);
const space = cloud.session || LOCAL ? spaceFor(cloud.session?.user.id, pid) : "";

class CloudError extends Error { constructor(kind, status) { super(kind); this.kind = kind; this.status = status; } }
async function call(path, { method = "GET", body, headers = {}, auth = true, again = true } = {}) {
  if (auth) await freshToken();
  let r;
  try {
    r = await fetch(cloud.url + path, { method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body),
      headers: { apikey: cloud.key, ...(auth ? { Authorization: "Bearer " + cloud.session.access_token } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers } });
  } catch { throw new CloudError("offline"); }
  if (r.status === 401 && auth && again) { cloud.session.expires_at = 0; return call(path, { method, body, headers, auth, again: false }); }
  const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* תשובה בלי JSON */ }
  if (!r.ok) throw new CloudError(r.status === 401 ? "signed_out" : "server", r.status);
  return data;
}
/* השרת מחזיר עד 1000 שורות בכל פעם, אז רשימות נקראות בדפים */
async function list(path, order) { const all = [], n = 500; for (let at = 0; ; at += n) { const part = await call(`${path}&order=${order}&limit=${n}&offset=${at}`); all.push(...part); if (part.length < n) return all; } }
const packSession = s => ({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: Date.now() + (s.expires_in || 3600) * 1000, user: { id: s.user.id, email: s.user.email } });
function keepSession(s) { cloud.session = packSession(s); raw.set("cloud_session", cloud.session); }
let refreshing = null;
function freshToken() {
  if (cloud.session.expires_at - Date.now() > 60000) return;
  return refreshing ||= (async () => {
    try { keepSession(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", auth: false, body: { refresh_token: cloud.session.refresh_token } })); }
    catch (e) { if (e.status === 400 || e.status === 401 || e.status === 403) throw new CloudError("signed_out"); throw e; }
    finally { refreshing = null; }
  })();
}

/* ---------- כניסה ויציאה ---------- */
/* בלי משתמש לא נכנסים. מי שכבר מחובר נכנס גם בלי רשת. בתצוגה של Claude אין שרת, אז רק רואים את הדף */
const needLogin = () => LOCAL ? mustPick() : cloud.ready && (!cloud.session || !!cloud.session.expired || mustPick());
/* מה שדף הכניסה מציג לפני שיודעים מי המשתמש: שם המועדון, הסמל והאימייל האחרון */
function keepDoor() { if (cloud.session) raw.set("v3_door", { club: prefs.club, team: prefs.team, crest: store.get("v3_crest"), email: cloud.session.user.email }); }
const guestHas = () => { const b = raw.get("v3_boards") || [], d = raw.get("v3_demo"); return (raw.get("v3_squad") || []).length > 0 || b.some(x => x.id !== d?.id || signature(x) !== d.sig); };
async function signIn(email, password) {
  const s = await call("/auth/v1/token?grant_type=password", { method: "POST", auth: false, body: { email, password } });
  /* המשתמש החדש נכתב למכשיר ונכנס לתוקף בטעינה מחדש. עד אז הזיכרון נשאר של הקודם */
  await quiet(); const next = packSession(s);
  if (LOCAL) { cloud.session = next; try { await carry(next.user.id); if (!await raw.done()) throw new CloudError("full"); } catch (e) { cloud.session = null; leaving = false; throw e; } }
  raw.set("cloud_session", next); inside.set(null); raw.set("v3_people", null); await raw.done();
}
/* מה שנשמר במכשיר לפני הכניסה עובר למשתמש, בלי לדרוס כלום. נמחק מהמקום הקודם רק יחד עם השמירה החדשה */
function absorbGuest() {
  if (!cloud.session || !pid || !guestHas()) return false;
  const old = { ...raw.get("v3_photos") }, team = raw.get("v3_squad") || [], look = raw.get("v3_prefs") || {}, demo = raw.get("v3_demo"), own = store.get("v3_demo"), logo = raw.get("v3_crest");
  const come = [raw.get("v3_draft"), ...(raw.get("v3_boards") || [])].filter(Boolean).filter(b => b.id !== demo?.id || signature(b) !== demo.sig).map(readBoard).filter(b => !boards.some(x => x.id === b.id));
  if (come.length) boards = [...boards.filter(b => b.id !== own?.id || signature(b) !== own.sig), ...come];
  for (const id in old) photos[id] ||= old[id];
  for (const p of team) { const q = squad.find(q => q.id === p.id || q.name === p.name); if (!q) squad.push(p); else if (!q.photo && p.photo) q.photo = p.photo; }
  delete look.me; if (!store.get("v3_prefs")) Object.assign(prefs, look); else if (!prefs.team && look.team) prefs.team = look.team;
  sortSquad(); if (!touched()) { board = twin(boards.find(b => b.id === look.open) || boards.find(b => b.id === board.id) || boards[0]); rebase(); } step = lastStep = 0;
  if (!store.set("v3_photos", photos) || (logo && !store.get("v3_crest") && !store.set("v3_crest", logo))) return false;
  flush(); if (saveFailed) return false;
  for (const k of DATA_KEYS) raw.set(k, null);
  return true;
}
/* לוחות של איש צוות אחר במכשיר הזה שעוד לא עלו לענן */
const unsent = s => { const m = raw.get(s + "v3_sync")?.boards || {}, d = raw.get(s + "v3_demo"); return !!raw.get(s + "v3_draft") || (raw.get(s + "v3_boards") || []).some(b => signature(b) !== m[b.id]?.sig && !(b.id === d?.id && signature(b) === d.sig)); };
async function signOut(wipe) {
  const id = cloud.session.user.id, spaces = [...new Set(raw.keys().filter(k => k.startsWith(`u_${id}_`)).map(k => k.slice(0, k.indexOf("v3_"))))];
  if (wipe) { await sync(true); if (cloud.state !== "ok") throw new CloudError("offline"); for (const s of spaces) if (s !== space && unsent(s)) throw new CloudError("unsent"); }
  await quiet();
  try { await call("/auth/v1/logout?scope=local", { method: "POST" }); } catch { /* גם בלי רשת יוצאים מהמכשיר */ }
  if (wipe) { raw.set("v3_door", null); raw.set(pidKey, null); raw.set(crewKey, null); } else keepDoor(); inside.set(null);
  leaving = true; if (wipe) for (const s of new Set([...spaces, space])) for (const k of DATA_KEYS) raw.set(s + k, null);
  raw.set("cloud_session", null); await raw.done(); location.reload();
}
let leaving = false;

/* ---------- סנכרון ---------- */
const canon = v => Array.isArray(v) ? "[" + v.map(canon).join() + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().filter(k => v[k] != null).map(k => JSON.stringify(k) + ":" + canon(v[k])).join() + "}" : JSON.stringify(v);
const digest = v => { const s = canon(v); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };
const signed = new WeakMap();
const signature = b => { const s = JSON.stringify(b), was = signed.get(b); if (was?.[0] === s) return was[1]; const { updated, ro, ...rest } = readBoard(JSON.parse(s)), sig = digest(rest); signed.set(b, [s, sig]); return sig; };
const VIEW = ["look", "token", "face", "names", "photos", "ghost", "speed", "plate", "mine", "dash", "me"];
const photosOn = () => prefs.cloudPhotos !== false;
const profile = () => ({ squad: teamOn() ? [] : squad.map(p => ({ id: p.id, number: p.number, name: p.name, gk: !!p.gk, ...(p.pos ? { pos: p.pos } : {}), ...(p.nick ? { nick: p.nick } : {}), ...(p.out ? { out: p.out } : {}), ...(p.out && p.back ? { back: p.back } : {}), ...(photosOn() && p.photo ? { photo: p.photo } : {}) })), cloudPhotos: photosOn(), club: prefs.club, team: prefs.team, crest: store.get("v3_crest") });
const enc = encodeURIComponent, mine = () => `owner=eq.${cloud.session.user.id}`;
const working = () => (sheetFn === timesSheet && $("sheet").open) || show || drag || pinch || playing || exporting || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || "");
const back1 = { Prefer: "return=representation" };

function syncSoon(ms = 2500) { if (!cloud.session) return; clearTimeout(cloud.timer); cloud.timer = setTimeout(() => sync(), ms); }
function setState(s) { cloud.state = s; if (s === "signed_out" && cloud.session && !cloud.session.expired) { cloud.session.expired = true; raw.set("cloud_session", cloud.session); keepDoor(); if (gateOpen() && !$("sheet").open) setTimeout(openGate); } if (s === "ok") { cloud.at = Date.now(); setTimeout(askMe, 500); } const el = document.querySelector("[data-cloud]"); if (el) el.textContent = cloudLine(); }
const cloudLine = () => LOCAL ? "נשמר במכשיר הזה" : !cloud.session ? "התחברות" : cloud.state === "ok" ? "הכול שמור בענן" : cloud.state === "sync" ? "מסנכרן" : cloud.state === "offline" ? "אין רשת, נשמר במכשיר" : cloud.state === "signed_out" ? "צריך להיכנס מחדש" : cloud.state === "error" ? "הסנכרון נכשל, ננסה שוב" : cloud.session.user.email;

async function sync(force) {
  if (!cloud.session || leaving || !pid) return;
  if (cloud.busy) { await cloud.busy; if (!force) return; }
  if (!force && working()) return syncSoon(3000);
  cloud.busy = (async () => {
    setState("sync");
    try {
      onlyMine(); let again = true; for (let i = 0; again && i < 4; i++) again = await syncBoards();
      for (let i = 0, more = true; more && i < 4; i++) more = await syncTeam();
      await syncProfile(); await syncMe(); await syncPhotos(); await syncTeamPhotos(); await syncShared(); setState("ok"); cloud.wait = 0;
    } catch (e) {
      if (!(e instanceof CloudError)) console.error(e);
      setState(e.kind === "offline" || e.kind === "signed_out" ? e.kind : "error");
      if (e.kind !== "signed_out") { cloud.wait = Math.min(300000, (cloud.wait || 10000) * 2); syncSoon(cloud.wait); }
    }
  })();
  await cloud.busy; cloud.busy = false;
}
const readMeta = () => store.get("v3_sync") || { boards: {}, user: null };

async function syncBoards() {
  const heads = await list(`/rest/v1/boards?${mine()}&${byWho()}&select=id,updated_at,deleted`, "id"), start = readMeta();
  const need = heads.filter(h => !h.deleted && start.boards[h.id]?.rev !== h.updated_at).map(h => h.id), rows = {};
  for (let i = 0; i < need.length; i += 20) for (const r of await call(`/rest/v1/boards?${mine()}&id=in.(${need.slice(i, i + 20).map(x => enc(`"${x}"`)).join()})&select=id,data,updated_at,deleted`)) rows[r.id] = r;
  /* מכאן ועד השליחה בלי המתנות, כדי לא לדרוס עריכה שנעשתה בינתיים */
  const meta = readMeta(), demo = store.get("v3_demo"), send = [], live = heads.filter(h => !h.deleted); let changed = false, copies = 0, again = false;
  for (const h of heads) {
    const local = boards.find(b => b.id === h.id), m = meta.boards[h.id], dirty = local && signature(local) !== m?.sig, moved = m?.rev !== h.updated_at;
    if (h.deleted) {
      if (local && m && !dirty) { dropLocal(h.id); delete meta.boards[h.id]; changed = true; }
      else if (local) send.push({ id: h.id, rev: h.updated_at });
      else delete meta.boards[h.id];
      continue;
    }
    if (moved) {
      const row = rows[h.id]; if (!row || row.deleted) { again = true; continue; }
      const remote = readBoard(row.data), sig = signature(remote); remote.id = h.id;
      if (local && dirty && signature(local) !== sig) { /* שני מכשירים ערכו את אותו לוח: שומרים את שתי הגרסאות */
        const c = copyBoard(local); c.title = (local.title.slice(0, 40) + " (מהמכשיר הזה)"); boards.push(c); send.push({ id: c.id }); copies++;
      }
      if (!local && m) { send.push({ id: h.id, rev: h.updated_at, gone: true }); continue; }
      if (!local || signature(local) !== sig) { putLocal(remote); changed = true; }
      meta.boards[h.id] = { rev: row.updated_at, sig };
    } else if (!local) send.push({ id: h.id, rev: h.updated_at, gone: true });
    else if (dirty) send.push({ id: h.id, rev: h.updated_at });
  }
  const known = new Set(heads.map(h => h.id));
  for (const b of [...boards]) if (!known.has(b.id) && !send.some(s => s.id === b.id)) {
    if (demo?.id === b.id && signature(b) === demo.sig) { if (live.length) { dropLocal(b.id); changed = true; } continue; }
    send.push({ id: b.id });
  }
  store.set("v3_sync", meta); if (changed || copies) { flush(); refreshUi(); }
  if (copies) toast("לוח נערך בשני מכשירים. שמרתי את שתי הגרסאות");
  for (const s of send) {
    if (saveTimer) flush();
    const b = boards.find(b => b.id === s.id), gone = s.gone && !b; if (!b && !gone) continue; if (b && pid !== FIRST && b.by !== pid) { b.by = pid; if (b.id === board.id && !board.ro) { board.by = pid; last = JSON.stringify(board); } }
    const sig = gone ? null : signature(b), body = gone ? { deleted: true, data: pid === FIRST ? {} : { by: pid } } : { deleted: false, data: JSON.parse(JSON.stringify(b)) };
    let r;
    if (s.rev) r = await call(`/rest/v1/boards?${mine()}&id=eq.${enc(s.id)}&updated_at=eq.${enc(s.rev)}&select=updated_at`, { method: "PATCH", body, headers: back1 });
    else try { r = await call("/rest/v1/boards?select=updated_at", { method: "POST", body: { id: s.id, ...body }, headers: back1 }); } catch (e) { if (e.status === 409) r = []; else throw e; }
    const now = readMeta(); if (r[0]) { if (gone) delete now.boards[s.id]; else now.boards[s.id] = { rev: r[0].updated_at, sig }; store.set("v3_sync", now); } else again = true;
  }
  return again;
}
function putLocal(b) {
  const i = boards.findIndex(x => x.id === b.id);
  if (i < 0) { boards.push(b); return; }
  const open = b.id === board.id && !board.ro; boards[i] = b;
  if (open && touched()) clash = true;
  else if (open) { board = twin(b); rebase(); step = lastStep = Math.min(step, b.steps.length - 1); selected = null; undo = []; redo = []; last = JSON.stringify(b); }
}
function dropLocal(id) {
  const i = boards.findIndex(b => b.id === id), gone = boards[i]; boards.splice(i, 1);
  if (!boards.length) { const b = newBoard("לוח חדש"); boards.push(b); store.set("v3_demo", { id: b.id, sig: signature(b) }); }
  if (gone?.id === board.id && !board.ro && !touched()) { board = twin(boards[0]); rebase(); step = lastStep = 0; selected = null; undo = []; redo = []; last = JSON.stringify(board); }
}
function refreshUi() { if ($("sheet").open) return render(); if (gateOpen()) openGate(); else if (lobbyOpen()) openLobby(); else render(); }

async function syncProfile() {
  let row = (await call(`/rest/v1/userdata?${mine()}&select=updated_at`))[0];
  if (row && row.updated_at !== readMeta().user?.rev) row = (await call(`/rest/v1/userdata?${mine()}&select=data,updated_at`))[0];
  const meta = readMeta(), m = meta.user;
  const local = profile(), sig = digest(local), blank = !local.squad.length && !local.team && !local.crest;
  if (row && row.updated_at !== m?.rev) {
    const d = row.data || {}, dirty = m ? sig !== m.sig : !blank, base = Array.isArray(d.squad) ? d.squad : [];
    /* שחקן בלי תמונה בענן שומר על זו שבמכשיר. אם שני הצדדים השתנו, מאחדים את הסגל */
    const photoFor_ = p => squad.find(q => q.id === p.id)?.photo || squad.find(q => q.name === p.name)?.photo;
    const next = base.map(p => ({ id: String(p.id), number: String(p.number ?? ""), name: String(p.name ?? "").slice(0, 26), gk: !!p.gk, ...(!p.gk && cleanPos(p.pos) ? { pos: p.pos } : {}), ...(p.nick ? { nick: String(p.nick).slice(0, 14) } : {}), ...(p.out ? { out: String(p.out).slice(0, 20) } : {}), ...(p.out && /^\d{4}-\d\d-\d\d$/.test(p.back || "") ? { back: p.back } : {}), ...(p.photo || photoFor_(p) ? { photo: String(p.photo || photoFor_(p)) } : {}) }));
    if (!dirty || !m) { prefs.cloudPhotos = d.cloudPhotos !== false; if (pid === FIRST && !meta.me) for (const k of VIEW) if (d.view && typeof d.view[k] === typeof prefs[k]) prefs[k] = d.view[k]; if (!LOOKS[prefs.look]) prefs.look = "grass"; if (!SPEEDS[prefs.speed]) prefs.speed = "normal"; }
    if (dirty) { /* מיזוג מול הסגל מהסנכרון האחרון: מה ששונה או נמחק כאן נשמר, וכך גם מה ששונה שם */
      const was = new Map((m?.squad || []).map(p => [p.id, p]));
      for (const p of squad) {
        const q = next.find(q => q.id === p.id) || (!was.has(p.id) && next.find(q => q.name === p.name)), w = was.get(p.id);
        if (q) { if (w) for (const k of ["number", "name", "gk", "pos", "photo", "nick", "out", "back"]) if ((p[k] || "") !== (w[k] || "")) q[k] = p[k]; }
        else if (!w || ["number", "name", "gk", "pos", "nick", "out", "back"].some(k => (p[k] || "") !== (w[k] || ""))) next.push(p);
      }
      const here = new Set(squad.map(p => p.id)); for (const id of was.keys()) if (!here.has(id)) { const i = next.findIndex(q => q.id === id); if (i >= 0) next.splice(i, 1); }
    }
    if (!teamOn()) { squad = next; sortSquad(); } if (typeof d.club === "string") prefs.club = d.club || prefs.club; prefs.team = String(d.team || (dirty ? prefs.team : ""));
    if (/^data:image\/png;base64,/.test(d.crest || "")) { store.set("v3_crest", d.crest); loadCrest(); } else if (!dirty) { store.set("v3_crest", null); crest = null; }
    meta.user = { rev: row.updated_at, sig: digest({ ...profile(), ...(dirty ? { stale: 1 } : {}) }), squad: profile().squad }; store.set("v3_sync", meta); flush(); refreshUi();
    if (dirty) return syncProfile(); return;
  }
  if (row ? sig === m.sig : blank) return;
  const r = row ? await call(`/rest/v1/userdata?${mine()}&updated_at=eq.${enc(row.updated_at)}&select=updated_at`, { method: "PATCH", body: { data: local }, headers: back1 })
    : await call("/rest/v1/userdata?select=updated_at", { method: "POST", body: { data: local }, headers: back1 });
  if (r[0]) { const now = readMeta(); now.user = { rev: r[0].updated_at, sig, squad: local.squad }; store.set("v3_sync", now); }
}

/* תמונות: לכל תמונה מזהה קבוע, אז רק מוסיפים, מורידים ומנקים את מה שכבר לא בשימוש */
async function syncPhotos() {
  const there = await list(`/rest/v1/photos?${mine()}&select=id,created_at`, "id"), have = new Set(there.map(p => p.id));
  if (!photosOn()) { if (there.length) await call(`/rest/v1/photos?${mine()}`, { method: "DELETE" }); return; }
  const used = new Set([...(teamOn() ? [] : squad), ...[...boards, board, ...cloud.sharedIn.map(s => s.data)].flatMap(b => (b.steps || []).flatMap(s => s.markers || []))].map(p => p.photo).filter(Boolean));
  const up = [...used].filter(id => photos[id] && !have.has(id)), down = [...used].filter(id => !photos[id] && have.has(id));
  for (const id of up) try { await call("/rest/v1/photos", { method: "POST", body: { id, data: photos[id] } }); } catch (e) { if (e.status !== 409 && e.status !== 400) throw e; }
  for (let i = 0; i < down.length; i += 10) for (const p of await call(`/rest/v1/photos?${mine()}&id=in.(${down.slice(i, i + 10).map(x => enc(`"${x}"`)).join()})&select=id,data`)) if (/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(p.data)) photos[p.id] = p.data;
  if (down.length) { savePhotos(); refreshUi(); }
  /* תמונה לא בשימוש נמחקת מהענן רק אחרי יום, כדי לא למחוק מה שמכשיר אחר בדיוק העלה */
  if (crew().length > 1) return; /* אולי בשימוש אצל איש צוות אחר */
  const old = there.filter(p => !used.has(p.id) && Date.now() - Date.parse(p.created_at) > 864e5).map(p => p.id);
  for (let i = 0; i < old.length; i += 20) await call(`/rest/v1/photos?${mine()}&id=in.(${old.slice(i, i + 20).map(x => enc(`"${x}"`)).join()})`, { method: "DELETE" });
}

/* ---------- שיתוף ---------- */
async function syncShared() {
  const id = cloud.session.user.id, all = await list("/rest/v1/shares?select=owner,board_id,with_user,owner_email,with_email", "owner,board_id,with_user");
  cloud.sharesOut = all.filter(s => s.owner === id);
  const inbox = all.filter(s => s.with_user === id), heads = inbox.length ? await list(`/rest/v1/boards?owner=neq.${id}&select=owner,id,updated_at`, "owner,id") : [], out = [];
  /* מורידים רק לוח משותף שהשתנה */
  for (const h of heads) {
    const s = inbox.find(s => s.owner === h.owner && s.board_id === h.id), have = cloud.sharedIn.find(x => x.owner === h.owner && x.id === h.id); if (!s?.owner_email) continue;
    if (have && have.rev === h.updated_at) { out.push(have); continue; }
    const r = (await call(`/rest/v1/boards?owner=eq.${h.owner}&id=eq.${enc(h.id)}&select=data,updated_at`))[0];
    if (r) out.push({ owner: h.owner, id: h.id, data: r.data, rev: r.updated_at, from: s.owner_email });
  }
  const seen = store.get("v3_shared"), team = await crewShared(), fresh = seen ? team.filter(s => !seen.some(x => x.crew && x.id === s.id)) : [];
  const same = digest(seen || []) === digest([...team, ...out]); cloud.sharedIn = [...team, ...out]; store.set("v3_shared", cloud.sharedIn);
  if (!same && !working()) refreshUi(); if (fresh.length) toast(fresh.length === 1 ? `${fresh[0].from} שיתף איתך: ${fresh[0].data.title}` : `${fresh.length} לוחות חדשים שותפו איתך`);
}
async function shareWith(email) {
  flush(); await sync(true); if (cloud.state !== "ok") throw new CloudError(cloud.state);
  const r = await call("/rest/v1/rpc/share_board", { method: "POST", body: { p_board: board.id, p_email: email } });
  if (r === "ok") await syncShared(); return r;
}
async function unshare(owner, boardId, user) { await call(`/rest/v1/shares?owner=eq.${owner}&board_id=eq.${enc(boardId)}&with_user=eq.${user}`, { method: "DELETE" }); await syncShared(); }

/* ---------- מסכים ---------- */
const problem = e => ({ offline: "אין חיבור לאינטרנט", signed_out: "צריך להיכנס מחדש" })[e.kind] || "השרת לא ענה כמו שצריך. נסו שוב";
const connectSheet = () => ["חיבור לענן", `<p>רק אם רוצים שהלוחות, הסגל והזמינות יהיו משותפים לכל מכשירי הצוות. מתחברים פעם אחת, ומה שיש כאן עובר איתכם.</p><form data-act="signIn"><div class="f"><label>אימייל<input type="email" id="a-email" autocomplete="username" dir="ltr" required value="${esc(raw.get("v3_door")?.email || "")}"></label></div><div class="f"><label>סיסמה<input type="password" id="a-pass" autocomplete="current-password" dir="ltr" required></label></div><label class="eye"><input type="checkbox" onchange="document.getElementById('a-pass').type=this.checked?'text':'password'">הצגת הסיסמה</label><p id="a-msg" role="alert"></p><button class="go">התחברות</button></form>`];
const localSheet = () => ["המשתמש שלי", `<div class="me"><span class="pface">${faceOf(prefs.me)}</span><span><b>${esc(callName(prefs.me))}</b><small>${cloudLine()}</small></span></div>
  ${rows([["me", "השם והתמונה שלי", "מה שמופיע במסך הכניסה", "photo"], ["switchUser", "החלפת משתמש", "נגיעה בתמונה, בלי סיסמה", "swap"], ["crew", "אנשי הצוות", crew().length > 1 ? crew().map(callName).join(", ") : "הוספה והסרה", "team"], ...(cloud.ready ? [["connect", "חיבור לענן", "כדי לראות את אותם לוחות וסגל בכל המכשירים", "share"]] : [])])}`];
const accountSheet = () => {
  if (LOCAL) return localSheet();
  if (!cloud.ready) return ["המשתמש שלי", `<p>${window.claude ? "זו תצוגה לעיצוב ולניסיון, בלי חיבור לענן. ההתחברות עובדת באפליקציה עצמה." : "הכניסה עם משתמש תיפתח אחרי שמחברים את האפליקציה לשרת. עד אז הכול נשמר במכשיר הזה."}</p>`];
  if (!cloud.session || cloud.state === "signed_out") return ["התחברות", `${crest ? `<img class="logo" src="${crest.src}" alt="">` : ""}<p>הלוחות והסגל שלך נשמרים במשתמש ומחכים לך בכל מכשיר.</p><form data-act="signIn"><div class="f"><label>אימייל<input type="email" id="a-email" autocomplete="username" dir="ltr" required value="${esc(cloud.session?.user.email || "")}"></label></div><div class="f"><label>סיסמה<input type="password" id="a-pass" autocomplete="current-password" dir="ltr" required></label></div><label class="eye"><input type="checkbox" id="a-show" onchange="document.getElementById('a-pass').type=this.checked?'text':'password'">הצגת הסיסמה</label><p id="a-msg" role="alert"></p><button class="go">התחברות</button></form><p style="margin-top:14px">אין לך משתמש? מנהל הצוות פותח אותו.</p>`];
  return ["המשתמש שלי", `<div class="me"><span class="pface">${faceOf(prefs.me)}</span><span><b>${esc(callName(prefs.me))}</b><small data-cloud>${esc(cloudLine())}</small></span></div>
    ${rows([["me", "השם והתמונה שלי", "מה שמופיע במסך הכניסה", "photo"], ["switchUser", "החלפת משתמש", "נגיעה בתמונה, בלי סיסמה", "swap"], ["crew", "אנשי הצוות", crew().length > 1 ? crew().map(callName).join(", ") : "הוספה והסרה", "team"], ["syncNow", "סנכרון עכשיו", "לוחות, סגל, תמונות והגדרות", "turn"], ["passForm", "סיסמת הצוות", "אחת לכולם, צריך אותה רק במכשיר חדש", "edit"], ["signOut", "ניתוק המכשיר", "הלוחות שבענן יחכו לחיבור הבא", "next"], ["signOutWipe", "ניתוק ומחיקה מהמכשיר", "למכשיר שעוזב את הצוות. העותק בענן נשאר", "erase"]])}
    <h3>תמונות השחקנים בענן</h3><div class="seg"><button data-act="photoCloud" data-k="1" class="${photosOn() ? "on" : ""}">שמורות בענן</button><button data-act="photoCloud" data-k="" class="${photosOn() ? "" : "on"}">רק במכשיר</button></div><p style="margin-top:12px">${teamOn() ? "תמונות הסגל משותפות לכל הצוות. ב\"רק במכשיר\" תמונות חדשות מהמכשיר הזה לא עולות." : "רק המשתמש שלך רואה אותן, גם כשלוח משותף. מעבר ל\"רק במכשיר\" מוחק אותן מהענן."}</p>`];
};
const inviteSheet = () => { const out = cloud.sharesOut.filter(s => s.board_id === board.id); return ["שיתוף עם חבר צוות", `<p>מי שמקבל רואה את "${esc(board.title)}" ואת העדכונים שלך, ויכול לשמור עותק משלו. רק לך מותר לערוך.</p>
  <form data-act="invite"><div class="f"><label>האימייל של המשתמש<input type="email" id="i-email" dir="ltr" required list="i-known"></label></div><datalist id="i-known">${[...new Set(cloud.sharesOut.map(s => s.with_email))].map(e => `<option value="${esc(e)}">`).join("")}</datalist><p id="a-msg" role="alert"></p><button class="go">שיתוף</button></form>
  ${out.length ? `<h3>משותף עם</h3><ul>${out.map(s => `<li><span dir="ltr" style="text-align:right">${esc(s.with_email)}</span><button data-act="uninvite" data-k="${esc(s.with_user)}">הפסקה</button></li>`).join("")}</ul>` : ""}`]; };
const say = t => { if ($("a-msg")) $("a-msg").textContent = t; };
async function during(f) { const b = document.querySelector("form .go"); if (b) b.disabled = true; try { return await f(); } finally { if (b?.isConnected) b.disabled = false; } }

function startCloud() {
  Object.assign(acts, {
    connect: () => sheet(connectSheet), account: () => { if (cloud.session?.expired) return openGate(); sheet(accountSheet); }, passForm: () => sheet(() => ["שינוי סיסמה", `<form data-act="savePass"><div class="f"><label>סיסמה חדשה, לפחות 8 תווים<input type="password" id="p-new" minlength="8" autocomplete="new-password" dir="ltr" required></label></div><p id="a-msg" role="alert"></p><button class="go">שמירה</button></form>`]),
    signIn: () => during(async () => {
      try { await signIn($("a-email").value.trim(), $("a-pass").value); location.reload(); }
      catch (e) { say(e.status === 400 || e.status === 401 ? "האימייל או הסיסמה לא נכונים" : problem(e)); }
    }),
    async photoCloud(k) { prefs.cloudPhotos = !!k; flush(); await sync(true); if ($("sheet").open) refreshSheet(); toast(cloud.state !== "ok" ? cloudLine() : k ? "התמונות שמורות בענן" : teamOn() ? "תמונות חדשות יישארו במכשיר" : "התמונות נמחקו מהענן ונשארו במכשיר"); },
    async syncNow() { await sync(true); if ($("sheet").open) refreshSheet(); toast(cloud.state === "ok" ? "הכול מסונכרן" : cloudLine()); },
    savePass: () => during(async () => { try { await call("/auth/v1/user", { method: "PUT", body: { password: $("p-new").value } }); closeSheet(); toast("הסיסמה הוחלפה"); } catch (e) { say(e.status === 422 || e.status === 400 ? "הסיסמה לא התקבלה. נסו סיסמה ארוכה יותר ושונה מהקודמת" : problem(e)); } }),
    async signOut() { flush(); await signOut(false); },
    async signOutWipe() { flush(); try { await signOut(true); } catch (e) { toast(e.kind === "unsent" ? "לאיש צוות אחר יש כאן לוחות שעוד לא עלו לענן. צריך להיכנס אליו פעם אחת" : "אי אפשר למחוק לפני שהכול מסונכרן. התחברו לאינטרנט ונסו שוב"); } },
    invitePage: () => { if (cloud.session || LOCAL) acts.shareCrew(); else sheet(accountSheet); },
    invite: () => during(async () => { const mail = $("i-email").value.trim(); try { const r = await shareWith(mail); if (r === "ok") { refreshSheet(); toast(`הלוח משותף עם ${mail}`); } else say(r === "self" ? "זה האימייל שלך" : r === "not_found" ? "אין משתמש עם האימייל הזה" : "הלוח עוד לא הסתנכרן. נסו שוב"); } catch (e) { say(problem(e)); } }),
    async uninvite(k) { try { await unshare(cloud.session.user.id, board.id, k); refreshSheet(); toast("השיתוף הופסק"); } catch (e) { toast(problem(e)); } },
    openShared(k) { const s = cloud.sharedIn.find(s => s.owner + s.id === k); if (!s) return; const b = readBoard(s.data); b.ro = { from: s.from, owner: s.owner }; open(b); },
    async leaveShare(k) { const s = cloud.sharedIn.find(s => s.owner + s.id === k); try { await unshare(s.owner, s.id, cloud.session.user.id); openLobby(); } catch (e) { toast(problem(e)); } }
  });
  if (LOCAL) return startLocal();
  if (!cloud.session) return;
  if (!pid) { if (!cloud.session.expired) firstDoor(); return; }
  if (!mustPick()) inside.set(pid);
  setTimeout(keepDoor, 4000); /* הסמל ושם הקבוצה נשמרים לדף הכניסה של המכשיר הזה */
  if (absorbGuest()) setTimeout(() => toast("הלוחות והסגל מהמכשיר עברו למשתמש שלך"), 900);
  cloud.sharedIn = store.get("v3_shared") || [];
  addEventListener("online", () => syncSoon(300)); document.addEventListener("visibilitychange", () => { if (!document.hidden) syncSoon(300); });
  setInterval(() => { if (!document.hidden && cloud.state === "ok") syncSoon(0); }, 60000); syncSoon(400);
}
