/* Recorre todas las pantallas del menú y sus pestañas (móvil, PC y móvil en vertical):
   errores, elementos fuera de pantalla y textos cortados. Capturas en OUT (por defecto, dbus-test en la carpeta temporal). */
const { launch, boot, layoutProblems } = require('./lib');
const fs = require('fs');
const OUT = process.env.OUT || require('path').join(require('os').tmpdir(), 'dbus-test'); fs.mkdirSync(OUT, { recursive: true });
const SCREENS = ['home', 'play', 'legend', 'vslegend', 'shop', 'missions', 'records', 'summon', 'stats', 'options', 'account', 'pass', 'credits'];

(async () => {
  const b = await launch(); let fails = 0;
  for (const view of (process.env.VIEWS || 'movil,pc').split(',')) {
    const { pg, errs, ctx } = await boot(b, view, { locale: process.env.LANG_T || 'es-ES' });
    for (const sc of SCREENS) {
      await pg.evaluate((sc) => { game.ui.screen = sc; game.ui.renderMenu(); }, sc); await pg.waitForTimeout(450);
      const nt = await pg.evaluate(() => document.querySelectorAll('#menu button.tab').length);
      for (let i = 0; i < Math.max(1, nt); i++) {
        if (nt) { await pg.evaluate((i) => { const t = document.querySelectorAll('#menu button.tab')[i]; if (t) t.click(); }, i); await pg.waitForTimeout(350); }
        const tag = view + '_' + sc + (nt ? '_' + i : '');
        await pg.screenshot({ path: OUT + '/' + tag + '.png' });
        const p = await layoutProblems(pg, '#menu');
        if (p.length) { fails += p.length; console.log('✗ ' + tag + '\n   ' + p.slice(0, 12).join('\n   ')); }
      }
    }
    if (errs.length) { fails += errs.length; console.log('✗ errores (' + view + '):\n   ' + [...new Set(errs)].slice(0, 15).join('\n   ')); }
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' problemas' : '✓ menús sin problemas');
  process.exit(fails ? 1 : 0);
})();
