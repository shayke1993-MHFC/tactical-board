"use strict";
/* סגל אחד לכל הצוות: כל שחקן הוא שורה משותפת בשרת. לפני שמוסיפים את הטבלה לשרת, כל משתמש ממשיך עם הסגל שלו */
const teamOn = () => !!readMeta().team;
const FIELDS = ["number", "name", "gk", "pos", "nick", "out", "back", "photo"];
const cardOf = p => { const o = { number: String(p.number || ""), name: String(p.name || "").slice(0, 26), gk: !!p.gk }; if (!p.gk && cleanPos(p.pos)) o.pos = p.pos; if (p.nick) o.nick = String(p.nick).slice(0, 14); if (p.out) { o.out = String(p.out).slice(0, 20); if (/^\d{4}-\d\d-\d\d$/.test(p.back || "")) o.back = p.back; } if (p.photo) o.photo = String(p.photo); return o; };
const sameCard = (a, b) => FIELDS.every(k => (a[k] || "") === (b[k] || ""));
function wearCard(p, c) { for (const k of FIELDS) if (c[k]) p[k] = c[k]; else if (k === "number") p.number = ""; else if (k === "gk") p.gk = false; else delete p[k]; }
/* אותו שחקן אצל שני משתמשים מקבל מזהה אחד, גם בלוחות */
function renameId(from, to) {
  const was = touched();
  for (const b of everyBoard()) { for (const s of b.steps) for (const m of s.markers) if (m.pid === from) m.pid = to; if (b.bench) b.bench = b.bench.map(i => i === from ? to : i); }
  for (const x of prefs.mine?.xi || []) if (x.pid === from) x.pid = to; squad.find(p => p.id === from).id = to; undo = []; redo = []; last = JSON.stringify(board); if (!was) rebase();
}
async function syncTeam() {
  let rows; try { rows = await list("/rest/v1/team_players?select=id,data,deleted,updated_at", "id"); } catch (e) { if (e.status === 404) return false; throw e; }
  /* מכאן ועד השליחה בלי המתנות */
  const meta = readMeta(), fresh = !meta.team; if (fresh && !rows.length && !squad.length) return false;
  const base = meta.team || {}, send = [], byId = new Set(rows.map(r => r.id)), before = JSON.stringify(squad.map(p => [p.id, p.photo, p.name])), was = JSON.stringify(squad), lost = !squad.length;
  for (const r of rows) {
    let p = squad.find(p => p.id === r.id); const b = base[r.id], moved = !b || b.rev !== r.updated_at, R = cardOf(r.data || {});
    if (r.deleted) {
      if (p && b?.gone && !moved) { send.push({ id: r.id, rev: r.updated_at }); continue; } /* הוחזר כאן אחרי מחיקה */
      if (p) squad = squad.filter(q => q !== p); base[r.id] = { rev: r.updated_at, gone: true }; continue;
    }
    if (!p) { const q = squad.find(q => q.name === R.name && !byId.has(q.id)); if (q) { renameId(q.id, r.id); p = q; } }
    if (!p) { if (b && !b.gone && !lost) { send.push({ id: r.id, rev: r.updated_at, gone: true }); continue; } squad.push(p = { id: r.id }); wearCard(p, R); base[r.id] = { rev: r.updated_at, data: R }; continue; }
    const mine_ = cardOf(p), old = b && !b.gone ? b.data : null, next = { ...R };
    if (!photosOn()) { if (old?.photo) mine_.photo = old.photo; else delete mine_.photo; }
    if (old) { for (const k of FIELDS) if ((mine_[k] || "") !== (old[k] || "")) next[k] = mine_[k]; if (["out", "back"].some(k => (mine_[k] || "") !== (old[k] || ""))) { next.out = mine_.out; next.back = mine_.back; } }
    else if (!R.photo && mine_.photo) next.photo = mine_.photo;
    const keep = p.photo; wearCard(p, next); if (!p.photo && keep && !photosOn()) p.photo = keep;
    base[r.id] = { rev: r.updated_at, data: R }; if (!sameCard(next, R)) send.push({ id: r.id, rev: r.updated_at });
  }
  for (const p of squad) if (!byId.has(p.id)) send.push({ id: p.id });
  meta.team = base; store.set("v3_sync", meta);
  if (JSON.stringify(squad) !== was) { sortSquad(); flush(); teamCame(JSON.stringify(squad.map(p => [p.id, p.photo, p.name])) === before); }
  let again = false;
  for (const s of send) {
    const p = squad.find(p => p.id === s.id), gone = !p; if (gone && !s.gone) continue; const data = gone ? { name: "" } : cardOf(p); if (!gone && !photosOn()) { const o = readMeta().team[s.id]?.data?.photo; if (o) data.photo = o; else delete data.photo; }
    let r; try { r = s.rev ? await call(`/rest/v1/team_players?id=eq.${enc(s.id)}&updated_at=eq.${enc(s.rev)}&select=updated_at`, { method: "PATCH", body: { data, deleted: gone }, headers: back1 }) : await call("/rest/v1/team_players?select=updated_at", { method: "POST", body: { id: s.id, data }, headers: back1 }); }
    catch (e) { if (e.status !== 409) throw e; r = []; }
    const now = readMeta(); if (r[0]) { now.team[s.id] = gone ? { rev: r[0].updated_at, gone: true } : { rev: r[0].updated_at, data }; store.set("v3_sync", now); } else again = true;
  }
  return again;
}
async function syncTeamPhotos() {
  if (!teamOn()) return;
  const there = await list("/rest/v1/team_photos?select=id,created_at", "id"), have = new Set(there.map(p => p.id)), used = new Set(squad.map(p => p.photo).filter(Boolean));
  if (photosOn()) for (const id of used) if (photos[id] && !have.has(id)) try { await call("/rest/v1/team_photos", { method: "POST", body: { id, data: photos[id] } }); } catch (e) { if (e.status !== 409 && e.status !== 400) throw e; }
  const down = [...used].filter(id => !photos[id] && have.has(id));
  for (let i = 0; i < down.length; i += 10) for (const p of await call(`/rest/v1/team_photos?id=in.(${down.slice(i, i + 10).map(x => enc(`"${x}"`)).join()})&select=id,data`)) if (/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(p.data)) photos[p.id] = p.data;
  if (down.length) { savePhotos(); refreshUi(); }
  const known = new Set(Object.values(readMeta().team || {}).map(b => b.data?.photo).filter(Boolean)), old = there.filter(p => !known.has(p.id) && !used.has(p.id) && Date.now() - Date.parse(p.created_at) > 864e5).map(p => p.id);
  for (let i = 0; i < old.length; i += 20) await call(`/rest/v1/team_photos?id=in.(${old.slice(i, i + 20).map(x => enc(`"${x}"`)).join()})`, { method: "DELETE" });
}
/* הגיע שינוי מחבר צוות: מעדכנים את מה שפתוח, בלי לסגור כלום */
function teamCame(light) {
  if ($("sheet").open) { if ([fitSheet, mateSheet, groupSheet].includes(sheetFn) && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) refreshSheet(); homeAgain(); return; }
  if (light && gateOpen()) homeAgain(); else refreshUi();
}
const teamNote = () => teamOn() ? "משותף לכל הצוות. שינוי של אחד מכם מתעדכן אצל כולם." : "";
