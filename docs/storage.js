"use strict";
/* אחסון במכשיר. באנדרואיד דרך האפליקציה, ובדפדפן במסד הנתונים שלו, כי localStorage מוגבל לכ־5MB.
   הכול מוחזק גם בזיכרון, אז קוראים מיד. כל כתיבה נכתבת ברקע, ועד שהיא נשמרת יש ממנה עותק קטן ב־localStorage */
const raw = (() => {
  const BIG = /^(u_[\w-]+_)?v3_(boards|squad|photos|crest|sync|shared|demo)$/, J = "j:", OPEN = "v3_idb";
  const mem = new Map(), pending = new Map(); let db = null, busy = null, fails = 0, old = [];
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch { /* אין אחסון */ } } };
  const parse = s => { try { return JSON.parse(s || "null"); } catch { return null; } };
  const open = () => new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error("timeout")), 4000), r = indexedDB.open("tactical-board", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => { clearTimeout(t); r.result.onversionchange = r.result.onclose = () => { db = null; }; ok(r.result); };
    r.onerror = () => { clearTimeout(t); no(r.error); };
  });
  const put = (k, s) => {
    if (s === null ? !mem.has(k) : mem.get(k) === s) return;
    if (s === null) mem.delete(k); else mem.set(k, s);
    pending.set(k, s);
    /* מצב הסנכרון לא נכנס לעותק הזמני: מצב ישן רק גורם לבדיקה חוזרת, ומצב חדש מדי עלול לדרוס */
    if (s !== null && /v3_sync$/.test(k) || !ls.set(J + k, s === null ? "0" : "1" + s)) ls.del(J + k);
  };
  /* כל מה שנכתב באותו רגע נשמר יחד, או לא נשמר בכלל */
  const pump = () => busy ||= (async () => {
    await null;
    for (let tries = 0; pending.size;) {
      const batch = [...pending];
      try {
        db ||= await open();
        await new Promise((ok, no) => {
          const t = db.transaction("kv", "readwrite"), o = t.objectStore("kv");
          t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error || new Error("abort"));
          for (const [k, s] of batch) s === null ? o.delete(k) : o.put(s, k);
        });
        for (const [k, s] of batch) if (pending.get(k) === s) { pending.delete(k); ls.del(J + k); }
        for (const k of old.splice(0)) ls.del(k);
        ls.set(OPEN, "1"); fails = 0; tries = 0;
      } catch (e) { try { db?.close(); } catch { /* כבר סגור */ } db = null; if (++tries > 2) { fails++; console.error(e); break; } await new Promise(r => setTimeout(r, 200 * tries)); }
    }
  })().finally(() => { busy = null; });

  const plain = {
    get: k => parse(window.Android ? Android.load(k) : ls.get(k)),
    set(k, v) { const s = JSON.stringify(v); if (!window.Android) return ls.set(k, s); try { Android.save(k, s); return true; } catch { return false; } }
  };
  let big = false;
  return {
    async start() {
      if (window.Android || !window.indexedDB) return true;
      for (let i = 0; !db && i < 3; i++) try { db = await open(); } catch { await new Promise(r => setTimeout(r, 300)); }
      if (!db) return !ls.get(OPEN); /* כבר יש שם נתונים: לא פותחים אפליקציה ריקה מעליהם */
      try {
        await new Promise((ok, no) => { const t = db.transaction("kv"), o = t.objectStore("kv"), ks = o.getAllKeys(), vs = o.getAll(); t.onabort = t.onerror = () => no(t.error); t.oncomplete = () => { ks.result.forEach((k, i) => mem.set(k, vs.result[i])); ok(); }; });
      } catch { return !ls.get(OPEN); }
      big = true;
      for (const k of Object.keys(localStorage)) if (k.startsWith(J)) { const s = ls.get(k); put(k.slice(J.length), s[0] === "1" ? s.slice(1) : null); if (!pending.has(k.slice(J.length))) ls.del(k); }
      /* מעבר חד־פעמי מהאחסון הקודם. המקור נמחק רק אחרי שהעותק נשמר */
      for (const k of Object.keys(localStorage)) if (BIG.test(k)) { if (!mem.has(k)) { const v = parse(ls.get(k)); if (v !== null) this.set(k, v); } old.push(k); }
      if (pending.size) await pump(); else for (const k of old.splice(0)) ls.del(k);
      return true;
    },
    get(k) {
      if (!big || !BIG.test(k)) return plain.get(k);
      const v = parse(mem.get(k));
      return /v3_boards$/.test(k) && v ? v.map(n => parse(mem.get(k + "#" + n))).filter(Boolean) : v;
    },
    set(k, v) {
      if (!big || !BIG.test(k)) return plain.set(k, v);
      if (/v3_boards$/.test(k)) { /* כל לוח נשמר לבד, אז עריכה כותבת רק את הלוח שהשתנה */
        const was = parse(mem.get(k)) || [], names = new Set();
        for (const b of v || []) { let n = String(b.id); while (names.has(n)) n += "~"; names.add(n); put(k + "#" + n, JSON.stringify(b)); }
        put(k, v ? JSON.stringify([...names]) : null);
        for (const n of was) if (!names.has(n)) put(k + "#" + n, null);
      } else put(k, v === null || v === undefined ? null : JSON.stringify(v));
      if (pending.size) pump();
      return !fails;
    },
    async done() { while (busy) await busy; return !pending.size; },
    keys: () => big ? [...mem.keys()] : Object.keys(localStorage)
  };
})();
raw.start().catch(e => { console.error(e); return true; }).then(ok => {
  if (ok) for (const f of ["board.js", "people.js", "cloud.js", "team.js", "train.js", "drills.js", "dirs.js", "pick.js", "squad.js", "focus.js", "show.js", "app.js"]) { const s = document.createElement("script"); s.src = f; s.async = false; document.body.append(s); }
  else { const d = document.createElement("div"); d.setAttribute("role", "alert"); d.style.cssText = "position:fixed;inset:0;z-index:99;display:grid;place-content:center;justify-items:center;gap:16px;padding:24px;text-align:center;background:#0A2E22;color:#fff;font:400 18px/1.6 'Plex Hebrew',sans-serif";
    d.innerHTML = '<p style="margin:0">לא הצלחתי לפתוח את מה ששמור במכשיר.<br>הנתונים לא נמחקו. סגרו את האפליקציה ופתחו שוב.</p><button style="font:inherit;padding:10px 22px;border:0;border-radius:12px;background:#fff;color:#0A2E22">ניסיון נוסף</button>'; d.querySelector("button").onclick = () => location.reload(); document.body.append(d); }
});
