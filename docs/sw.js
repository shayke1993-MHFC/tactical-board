/* כל גרסה נשמרת בשלמותה ונפתחת מהמכשיר. גרסה חדשה מחליפה אותה רק אחרי שכל הקבצים ירדו. בקשות לשרת המשתמשים לא עוברות כאן */
const V = "0ed1326450", CACHE = "board-" + V, FILES = ["app.js", "board.js", "cloud.js", "config.js", "dirs.js", "drills.js", "focus.js", "fonts/frank-hebrew-400.woff2", "fonts/frank-hebrew-500.woff2", "fonts/frank-latin-400.woff2", "fonts/frank-latin-500.woff2", "fonts/plex-hebrew-300.woff2", "fonts/plex-hebrew-400.woff2", "fonts/plex-hebrew-500.woff2", "fonts/plex-hebrew-600.woff2", "fonts/plex-hebrew-700.woff2", "fonts/plex-latin-300.woff2", "fonts/plex-latin-400.woff2", "fonts/plex-latin-500.woff2", "fonts/plex-latin-600.woff2", "fonts/plex-latin-700.woff2", "icons/app2-192.png", "icons/app2-512.png", "icons/app2-mask.png", "icons/apple2.png", "index.html", "manifest.webmanifest", "people.js", "pick.js", "show.js", "squad.js", "storage.js", "style.css", "team.js", "train.js"];
const pull = async (c, f) => { const r = await fetch(new Request(f + "?v=" + V, { cache: "reload" })); if (!r.ok) throw new Error(f); await c.put(f, r); };
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(["./", ...FILES].map(f => pull(c, f)))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("board-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
