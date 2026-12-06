/* Inglés: recorre las pantallas con el juego en inglés y lista los textos que se han quedado en español. */
const { launch, boot } = require('./lib');
const SCREENS = ['home', 'play', 'legend', 'vslegend', 'shop', 'missions', 'records', 'summon', 'stats', 'options', 'account', 'pass', 'credits'];
const SP = /[áíóúñ¿¡]|\b(de|del|los|las|con|para|que|una|por|en|hoy|tus?|monedas|cristales|conseguid[oa]s|uso|semana|jefes?)\b/i;

(async () => {
  const b = await launch();
  const { pg, errs } = await boot(b, 'movil', { locale: 'en-US' });
  const left = new Set();
  const grab = async () => (await pg.evaluate((src) => {
    const sp = new RegExp(src, 'i'), o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const p = n.parentElement; if (!p || /SCRIPT|STYLE/.test(p.tagName) || !p.offsetParent) continue; const t = n.data.trim().replace(/Rosé|Andrés|Sôkidan|Español/g, ''); if (t.length > 2 && sp.test(t)) o.push(n.data.trim()); }
    for (const e of document.querySelectorAll('[title],[aria-label]')) { if (!e.offsetParent) continue; for (const a of ['title', 'aria-label']) { const t = e.getAttribute(a); if (t && sp.test(t.replace(/Rosé|Español/g, ''))) o.push('[' + a + '] ' + t); } }
    return o;
  }, SP.source)).forEach((t) => left.add(t));
  // Bestiario completo (todas las fichas vistas) para revisar también sus textos
  await pg.evaluate(() => { const B = Bestiary.data(); for (const x of BEAST_ENEMIES) B.e[x[0]] = 5; for (const k in BOSSES) B.b[k] = 3; });
  for (const sc of SCREENS) {
    await pg.evaluate((sc) => { game.ui.screen = sc; game.ui.renderMenu(); }, sc); await pg.waitForTimeout(400); await grab();
    const nt = await pg.evaluate(() => document.querySelectorAll('#menu button.tab').length);
    for (let i = 0; i < nt; i++) {
      await pg.evaluate((i) => document.querySelectorAll('#menu button.tab')[i].click(), i); await pg.waitForTimeout(300); await grab();
      const nb = await pg.evaluate(() => document.querySelectorAll('#menu [data-bsel]').length);   // fichas del bestiario
      for (let j = 0; j < nb; j++) { await pg.evaluate((j) => document.querySelectorAll('#menu [data-bsel]')[j].click(), j); await pg.waitForTimeout(60); await grab(); }
    }
  }
  console.log([...left].join('\n')); console.log(left.size + ' textos en español' + (errs.length ? ' · errores: ' + errs.join(' | ') : ''));
  await b.close();
})();
