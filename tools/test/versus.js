/* Modo Versus: combates contra la CPU pulsando botones al azar (varios luchadores y la Historia del Versus).
   Falla si hay errores de JavaScript o si un combate no llega a empezar. */
const { launch, boot } = require('./lib');
const fs = require('fs');
const OUT = process.env.OUT || require('path').join(require('os').tmpdir(), 'dbus-test'); fs.mkdirSync(OUT, { recursive: true });
const SECS = +(process.env.SECS || 25);
const KEYS = ['KeyJ', 'KeyJ', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyI', 'KeyO', 'Space', 'KeyH'];
const MOVE = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];

async function fight(pg, tag, secs) {
  const t0 = Date.now(); let held = null, seen = new Set();
  while (Date.now() - t0 < secs * 1000) {
    const st = await pg.evaluate(() => { const v = game.versus, s = v.sim; return { ph: s ? s.phase : '-', dlg: !!(v.story && v.story.dlg), act: v.active }; });
    seen.add(st.ph);
    if (!st.act) break;
    if (st.dlg) { await pg.keyboard.press('KeyJ'); await pg.waitForTimeout(250); continue; }
    if (st.ph === 'end') break;
    if (held) await pg.keyboard.up(held); held = MOVE[(Math.random() * 4) | 0]; await pg.keyboard.down(held);
    await pg.keyboard.press(KEYS[(Math.random() * KEYS.length) | 0]);
    await pg.waitForTimeout(150);
  }
  if (held) await pg.keyboard.up(held);
  await pg.screenshot({ path: OUT + '/vs_' + tag + '.png' });
  return [...seen];
}

(async () => {
  const b = await launch(); let fails = 0;
  const { pg, errs } = await boot(b, process.env.VIEW || 'pc');
  const pairs = await pg.evaluate(() => { game.ui.hideMenu && game.ui.hideMenu(); game.versus.open(); const L = VS_ROSTER.filter((r) => !r.soon).map((r) => r.id); const o = []; for (let i = 0; i < 3; i++) o.push([L[(Math.random() * L.length) | 0], L[(Math.random() * L.length) | 0]]); game.versus.close(); return o; }).catch(() => [['zl_goku', 'zl_freezer']]);
  for (const [a, c] of pairs) {
    const before = errs.length;
    await pg.evaluate(([a, c]) => { const v = game.versus; game.ui.hideMenu && game.ui.hideMenu(); v.open(); v.cmd('set', 'mode:cpu'); v.cfg.pick[0] = { id: a, f: 0 }; v.cfg.pick[1] = { id: c, f: 0 }; v.cmd('fight'); }, [a, c]);
    const ph = await fight(pg, a + '_' + c, SECS);
    const e = errs.slice(before), ok = ph.includes('fight') && !e.length;
    console.log((ok ? '✓ ' : '✗ ') + a + ' contra ' + c + ' · fases: ' + ph.join(',') + (e.length ? '\n   ' + [...new Set(e)].slice(0, 8).join('\n   ') : ''));
    if (!ok) fails++;
    await pg.evaluate(() => { const v = game.versus; v.close ? v.close() : v.cmd('exit'); }).catch(() => {});
    await pg.waitForTimeout(600);
  }
  // Historia del Versus: primer combate (diálogos incluidos)
  const before = errs.length;
  await pg.evaluate(() => { game.ui.hideMenu && game.ui.hideMenu(); game.versus.storyFight(0, 0); });
  const ph = await fight(pg, 'historia', SECS + 10), e = errs.slice(before), ok = ph.includes('fight') && !e.length;
  console.log((ok ? '✓ ' : '✗ ') + 'Historia del Versus · fases: ' + ph.join(',') + (e.length ? '\n   ' + [...new Set(e)].slice(0, 8).join('\n   ') : ''));
  if (!ok) fails++;
  await b.close();
  process.exit(fails ? 1 : 0);
})();
