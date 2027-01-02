// Objetivo 2027: hace que la app funcione sin conexión.
// Solo toca cachés propias (prefijo "hierro-"): en este mismo dominio viven otras webs.
const CACHE = 'hierro-v10';
const FONTS = 'hierro-fuentes';
const BASE = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable.png', './apple-touch-icon.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Saira+Extra+Condensed:wght@700;800&display=swap';

// Guarda lo que falte. Se repite en cada apertura por si el navegador (u otra web del dominio) vació la caché.
async function completar(fuerza) {
  const c = await caches.open(CACHE);
  for (const u of BASE) {
    if (!fuerza && await c.match(u)) continue;
    const r = await fetch(u, { cache: 'reload' });
    if (!r.ok) throw new Error(u);
    await c.put(u, r);
  }
}
async function fuentes() {
  try {
    const c = await caches.open(FONTS);
    if (await c.match(FONT_CSS)) return;
    const r = await fetch(FONT_CSS);
    if (!r.ok) return;
    const css = await r.clone().text();
    const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map(m => m[1]);
    await Promise.all(urls.map(async u => { const f = await fetch(u); if (f.ok) await c.put(u, f); }));
    await c.put(FONT_CSS, r);
  } catch (e) { /* sin conexión: se usará la letra del sistema */ }
}
self.addEventListener('install', e => { e.waitUntil(completar(true).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('hierro-') && k !== CACHE && k !== FONTS) await caches.delete(k);
    await self.clients.claim();
    await fuentes();
  })());
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r.url)).then(h => h || fetch(r)));
    return;
  }
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    // Abre al instante desde el móvil y busca la versión nueva por detrás: se verá la próxima vez.
    const nueva = fetch('./index.html', { cache: 'no-cache' }).then(async x => {
      if (x.ok) await (await caches.open(CACHE)).put('./index.html', x.clone());
      return x;
    });
    e.waitUntil(nueva.catch(() => {}).then(() => completar(false)).then(fuentes).catch(() => {}));
    e.respondWith(caches.open(CACHE).then(c => c.match('./index.html')).then(h => h || nueva));
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true })).then(h => h || fetch(r)));
});
