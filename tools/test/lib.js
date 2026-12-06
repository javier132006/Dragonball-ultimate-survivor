/* Utilidades comunes de las pruebas automáticas (Playwright).
   - URL del juego: variable GAME_URL (por defecto http://localhost:8765/index.html, con `python3 -m http.server 8765` en la raíz).
   - THREE_LOCAL=/ruta/three.min.js sirve Three.js desde el disco (para máquinas sin acceso al CDN). */
const { chromium } = require('playwright');

const URL = process.env.GAME_URL || 'http://localhost:8765/index.html';
const VIEWS = {
  movil: { viewport: { width: 1206, height: 540 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  pc: { viewport: { width: 1280, height: 720 } },
  vertical: { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};

async function launch() {
  return chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
}

/** Abre el juego, espera a que cargue y entra en el menú. Devuelve { pg, errs } (errs: errores de la página y de consola) */
async function boot(browser, view = 'pc', { locale = 'es-ES', save = null, noSW = true } = {}) {
  const ctx = await browser.newContext({ ...VIEWS[view], locale });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|supabase/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 300)); });
  if (process.env.THREE_LOCAL) await pg.route(/three\.min\.js/, (r) => r.fulfill({ path: process.env.THREE_LOCAL, contentType: 'text/javascript' }));
  await pg.route(/supabase\.co|fonts\.g/, (r) => r.abort());
  if (save) await pg.addInitScript((s) => { try { localStorage.setItem('dbus_save_v1', JSON.stringify(s)); } catch (e) {} }, save);
  await pg.goto(URL + (noSW ? '?nosw' : ''));
  await pg.waitForFunction(() => document.getElementById('loading').classList.contains('ready'), null, { timeout: 120000 });
  if (VIEWS[view].hasTouch) await pg.touchscreen.tap(VIEWS[view].viewport.width / 2, VIEWS[view].viewport.height / 2);
  else await pg.keyboard.press('Enter');
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const m = document.getElementById('modal'); if (m) m.classList.remove('show'); });
  return { pg, errs, ctx };
}

/** Elementos visibles que se salen de la pantalla o cuyo texto no cabe en su caja (dentro de `sel`) */
async function layoutProblems(pg, sel = 'body') {
  return pg.evaluate((sel) => {
    const out = [], W = innerWidth, H = innerHeight, root = document.querySelector(sel);
    if (!root) return out;
    const scrollerOf = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) return p; } return null; };
    const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    for (const e of root.querySelectorAll('*')) {
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      const txt = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1);
      // Fuera de la pantalla (sin contar lo que está dentro de una zona con scroll)
      if (txt && !scrollerOf(e) && (r.right > W + 2 || r.left < -2 || r.bottom > H + 2 || r.top < -2)) out.push('fuera de pantalla: ' + name(e) + ' «' + e.textContent.trim().slice(0, 40) + '» ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
      // Texto cortado: la caja recorta y el contenido es más ancho
      if (txt && /(hidden|clip)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 3 && cs.textOverflow !== 'ellipsis') out.push('texto cortado: ' + name(e) + ' «' + e.textContent.trim().slice(0, 40) + '» ' + e.scrollWidth + '>' + e.clientWidth);
    }
    return [...new Set(out)];
  }, sel);
}

module.exports = { launch, boot, layoutProblems, VIEWS, URL };
