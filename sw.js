'use strict';
/* =====================================================================
   sw.js · Service worker: el juego se puede instalar como app y abrir sin conexión.
   - Archivos con huella (ruta?v=xxxx, ver tools/version.py): de la caché primero. Si cambia el archivo
     cambia su dirección, así que nunca se queda uno viejo; al guardar uno nuevo se borra la versión anterior.
   - La página (index.html) y lo que no lleva huella: de la red primero y, sin conexión, de la caché.
   - Three.js y las fuentes (CDN): de la caché, actualizándose en segundo plano.
   ===================================================================== */
const CACHE = 'dbus-v1';
const SW_REV = 2;   // cambiar esto hace que el navegador instale el service worker nuevo

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

/** Guarda la respuesta y, si es un archivo con huella, borra sus versiones anteriores */
async function put(c, req, res) {
  const u = new URL(req.url);
  if (u.searchParams.has('v')) for (const k of await c.keys()) { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) await c.delete(k); }
  await c.put(req, res);
}

/** La primera visita se descarga antes de que este service worker mande: la página le pasa la lista de lo que ya cargó
    (y luego lo que vaya cargando) para guardarlo también */
self.addEventListener('message', (e) => {
  const L = e.data && e.data.cache; if (!Array.isArray(L)) return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const url of L) {
      try {
        const u = new URL(url); if (u.pathname.includes('/assets/local/') || await c.match(url)) continue;
        const r = await fetch(url, { mode: u.origin === self.location.origin ? 'same-origin' : 'no-cors' });
        if (r.ok || r.type === 'opaque') await put(c, new Request(url), r);
      } catch (err) { /* sin conexión o archivo que ya no existe: se intentará la próxima vez */ }
    }
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
  const same = u.origin === self.location.origin, cdn = /cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(u.host);
  if (!same && !cdn) return;                                            // el ranking (Supabase) y el resto, siempre por la red
  if (same && u.pathname.includes('/assets/local/')) return;
  if (u.searchParams.has('vchk')) return;                               // comprobación de versión nueva (index.html): siempre a la red, sin guardar            // música y voces propias de cada jugador: fuera
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (cdn || (same && u.searchParams.has('v'))) {                     // caché primero
      const hit = await c.match(req);
      if (hit) { if (cdn) fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r); }).catch(() => {}); return hit; }
      const r = await fetch(req); if (r.ok || r.type === 'opaque') put(c, req, r.clone()); return r;
    }
    try {                                                               // red primero
      const r = await fetch(req, { cache: 'no-cache' }); if (r.ok) put(c, req, r.clone()); return r;   // no-cache: pregunta siempre al servidor (si no, la caché del navegador da la página vieja unos minutos)
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }); if (hit) return hit;
      if (req.mode === 'navigate') { const idx = await c.match(new URL('index.html', self.registration.scope).href, { ignoreSearch: true }); if (idx) return idx; }
      throw err;
    }
  })());
});
