/* Partidas de Supervivencia automáticas con varios guerreros: moverse, elegir cartas, transformarse, Ultimate,
   jefe y final. Falla si hay errores de JavaScript. CHARS=goku,vegeta… elige los guerreros (por defecto unos al azar). */
const { launch, boot } = require('./lib');
const fs = require('fs');
const OUT = process.env.OUT || '/tmp/dbus-test'; fs.mkdirSync(OUT, { recursive: true });
const SECS = +(process.env.SECS || 35);

(async () => {
  const b = await launch(); let fails = 0;
  const { pg, errs } = await boot(b, process.env.VIEW || 'pc');
  const ids = process.env.CHARS ? process.env.CHARS.split(',') : await pg.evaluate((n) => {
    const all = CHARACTERS.filter((c) => !c.soon).map((c) => c.id); const o = [];
    while (o.length < n && all.length) o.push(all.splice((Math.random() * all.length) | 0, 1)[0]); return o;
  }, +(process.env.N || 6));
  for (const id of ids) {
    const before = errs.length, t0 = Date.now();
    await pg.evaluate((id) => {
      if (!Save.d.unlocked.includes(id)) Save.d.unlocked.push(id); Save.d.sel = id; Save.d.opt.shake = 0;
      game.ui.hideMenu && game.ui.hideMenu(); game.saga = null; game.startLoad(false);
    }, id);
    await pg.waitForFunction(() => /^(wish|play|intro|talk)$/.test(game.state), null, { timeout: 60000 }).catch(() => {});
    const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD']; let held = null, boss = false, tf = false, ul = false, last = '';
    while (Date.now() - t0 < SECS * 1000) {
      const st = await pg.evaluate(() => game.state);
      if (st !== last) last = st;
      if (st === 'wish' || st === 'levelup') { await pg.keyboard.press('1'); await pg.waitForTimeout(250); continue; }
      if (st === 'talk' || st === 'intro' || st === 'chapcard') { await pg.mouse.click(640, 360); await pg.keyboard.press('Space'); await pg.waitForTimeout(300); continue; }
      if (st === 'over') break;
      if (st === 'play') {
        if (held) await pg.keyboard.up(held); held = KEYS[(Math.random() * 4) | 0]; await pg.keyboard.down(held);
        const el = (Date.now() - t0) / 1000;
        if (el > 8 && !tf) { tf = true; await pg.evaluate(() => { const p = game.player; p.ki = p.kiMax; if (p.tfBar !== undefined) p.tfBar = 1; }); await pg.keyboard.press('KeyG'); }
        if (el > 12 && !ul) { ul = true; await pg.evaluate(() => { const p = game.player; if (p.ultD) p.ult = p.ultD.cost; p.ki = p.kiMax; }); await pg.keyboard.press('KeyQ'); }
        if (el > 16 && !boss) { boss = true; await pg.evaluate(() => { const p = game.player; game.spawnBoss(); }); }
        if (Math.random() < 0.2) await pg.keyboard.press('Space');
        if (Math.random() < 0.1) await pg.keyboard.press('KeyF');
      }
      await pg.waitForTimeout(400);
    }
    if (held) await pg.keyboard.up(held);
    await pg.screenshot({ path: OUT + '/play_' + id + '.png' });
    const info = await pg.evaluate(() => ({ st: game.state, lv: game.player.level, kills: game.kills, en: game.horde.count !== undefined ? game.horde.count : (game.horde.alive || 0) }));
    await pg.evaluate(() => { if (game.state !== 'over') game.gameOver(); }); await pg.waitForTimeout(1200);
    await pg.screenshot({ path: OUT + '/over_' + id + '.png' });
    await pg.evaluate(() => { game.toMenu ? game.toMenu() : game.ui.showMenu(); }).catch(() => {});
    await pg.waitForTimeout(800);
    const e = errs.slice(before);
    console.log((e.length ? '✗ ' : '✓ ') + id + ' · nivel ' + info.lv + ' · ' + JSON.stringify(info) + (e.length ? '\n   ' + [...new Set(e)].slice(0, 8).join('\n   ') : ''));
    fails += e.length;
  }
  await b.close();
  process.exit(fails ? 1 : 0);
})();
