/* Rendimiento: una partida con la horda al máximo y 6 técnicas al nivel 5. Mide el tiempo de JavaScript por
   fotograma (lógica y preparación del dibujo, sin la GPU) y lista las funciones que más tiempo se llevan.
   CHAR=goku elige el guerrero; SECS=5 la duración de la medida (con más, los perfiladores pueden agotar la memoria). */
const { launch, boot } = require('./lib');
const SECS = +(process.env.SECS || 5);

(async () => {
  const b = await launch();
  const { pg, errs } = await boot(b, 'pc');
  await pg.evaluate((id) => { if (!Save.d.unlocked.includes(id)) Save.d.unlocked.push(id); Save.d.sel = id; Save.d.opt.shake = 0; game.saga = null; game.startLoad(false); }, process.env.CHAR || 'goku');
  await pg.waitForFunction(() => /^(wish|play|intro|talk)$/.test(game.state), null, { timeout: 60000 });
  for (let i = 0; i < 30; i++) {
    const st = await pg.evaluate(() => game.state);
    if (st === 'play') break;
    if (st === 'wish' || st === 'levelup') await pg.keyboard.press('1'); else { await pg.mouse.click(640, 360); await pg.keyboard.press('Space'); }
    await pg.waitForTimeout(300);
  }
  // Escenario pesado: invencible, minuto 5, 6 técnicas al máximo y la horda llena
  await pg.evaluate(() => {
    const g = game, p = g.player; p.godT = 1e9; g.time = g.stageTime = 300; g.waveT = 1e9; g.eventT = 1e9;
    const want = ['kamehameha', 'orbit', 'mines', 'rain', 'nova', 'masenko'];
    for (const id of want) if (g.weapons.list.length < MAX_WEAPONS || g.weapons.get(id)) for (let k = 0; k < 5; k++) g.weapons.add(id);
    for (const w of g.weapons.list) w.lv = MAX_WEAPON_LEVEL;
    for (let i = 0; i < CFG.MAX_ENEMIES && g.horde.n < CFG.MAX_ENEMIES - 10; i++) g.spawnEnemy();
    // Cronómetros por parte del fotograma
    const T = window.__perf = { n: 0 };
    const wrap = (o, k, name) => { const f = o[k].bind(o); T[name] = 0; o[k] = (...a) => { const t = performance.now(), r = f(...a); T[name] += performance.now() - t; return r; }; };
    wrap(g, 'update', 'lógica');
    wrap(g.fx, 'update', 'partículas');
    wrap(g.ui, 'update', 'HUD');
    wrap(g, 'updateCamera', 'cámara');
    wrap(g.vfx, 'begin', 'vfx');
  });
  // Se para el bucle normal (en esta máquina la GPU es por software y marca el ritmo) y se ejecutan
  // fotogramas a mano a 60 FPS: así se mide solo el JavaScript, igual en cualquier ordenador
  const cdp = await pg.context().newCDPSession(pg);
  await pg.evaluate(() => { window.LOAD = window.LOAD || {}; LOAD.hold = true; });
  await pg.evaluate(() => {
    window.__frames = (frames) => {
      const g = game, dt = 1 / 60, T = window.__perf; let ang = window.__ang || 0;
      for (let f = 0; f < frames; f++) {
        ang += dt * 0.8;
        const p = g.player; p.x += Math.cos(ang) * 6 * dt; p.z += Math.sin(ang) * 6 * dt;   // da vueltas
        if (g.state === 'pause') g.togglePause();                                 // (sin ratón capturado la partida se pausa sola)
        if (/^(levelup|wish)$/.test(g.state)) g.ui.pickCard(0);
        if (g.state !== 'play') g.state = 'play';
        for (let i = 0; i < 6 && g.horde.n < CFG.MAX_ENEMIES - 10; i++) g.spawnEnemy();
        T.n++; const t = performance.now();
        g.vfx.begin(g.camera); g.updateUlt(dt); g.update(dt); g.tuto.update(dt); g.fx.update(dt); g.updateCamera(dt, dt, false); g.ui.update(g, dt);
        T.total = (T.total || 0) + performance.now() - t;
        if (f % 60 === 59) { const r = performance.now(); g.renderer.render(g.scene, g.camera); T.rn++; T.rms = (T.rms || 0) + performance.now() - r; }   // de vez en cuando se dibuja (la GPU por software es muy lenta)
      }
      window.__ang = ang;
    };
    window.__reset = () => { const T = window.__perf; for (const k in T) T[k] = 0; T.rn = 0; T.rms = 0; };
  });
  // Calentamiento: el navegador optimiza el código caliente tras unos segundos (como en una partida de verdad)
  await pg.evaluate((n) => window.__frames(n), +(process.env.WARM || 900));
  await pg.evaluate(() => window.__reset());
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  // Cambios en el DOM durante la medida (cada uno puede obligar al navegador a recalcular estilos)
  await pg.evaluate(() => { const M = window.__mut = { n: 0, by: {} }; window.__mo = new MutationObserver((rs) => { for (const r of rs) { M.n++; const t = r.target.nodeType === 3 ? r.target.parentElement : r.target, k = (t && (t.id || (t.className && String(t.className).split(' ')[0]) || t.tagName)) + ' ' + r.type + (r.attributeName ? ':' + r.attributeName : ''); M.by[k] = (M.by[k] || 0) + 1; } }); window.__mo.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true }); });
  await pg.evaluate((n) => window.__frames(n), SECS * 60);
  await pg.waitForTimeout(50);
  const mut = await pg.evaluate((fr) => { window.__mo.disconnect(); const M = window.__mut; return { porFotograma: +(M.n / fr).toFixed(1), top: Object.entries(M.by).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => (v / fr).toFixed(2) + ' ' + k) }; }, SECS * 60);
  console.log('Cambios del DOM:', JSON.stringify(mut, null, 1));
  const { profile } = await cdp.send('Profiler.stop');
  const heap = (await cdp.send('HeapProfiler.stopSampling')).profile;
  const r = await pg.evaluate(() => { const T = window.__perf, o = { fotogramas: T.n, renders: T.rn, kills: game.kills, enemigos: game.horde.n, balas: game.ki.b.filter((x) => x.active).length, orbes: game.orbs.n, estado: game.state }; for (const k in T) if (!/^(n|rn|rms)$/.test(k)) o[k] = +(T[k] / Math.max(1, T.n)).toFixed(2); o['dibujo (ms por llamada, GPU por software)'] = +(T.rms / Math.max(1, T.rn)).toFixed(1); const R = game.renderer.info.render; o['llamadas de dibujo'] = R.calls; o['triángulos'] = R.triangles; o['resolución'] = +game.renderer.getPixelRatio().toFixed(2); return o; });
  console.log('Media por fotograma (ms):', JSON.stringify(r, null, 1));
  const OUT = process.env.OUT || require('path').join(require('os').tmpdir(), 'dbus-test'); require('fs').mkdirSync(OUT, { recursive: true });
  await pg.evaluate(() => { if (game.state === 'pause') game.togglePause(); game.state = 'play'; game.ui.mmT = 0; game.ui.update(game, 1 / 60); game.renderer.render(game.scene, game.camera); });
  await pg.screenshot({ path: OUT + '/perf.png' });
  // Perfil de CPU: tiempo propio por función
  const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id), cf = n.callFrame, key = (cf.functionName || '(anónima)') + ' ' + (cf.url.split('/').pop().split('?')[0] || '') + ':' + (cf.lineNumber + 1); self.set(key, (self.get(key) || 0) + (profile.timeDeltas[i] || 0)); });
  const tot = [...self.values()].reduce((a, v) => a + v, 0);
  console.log('\nFunciones con más tiempo propio:');
  [...self.entries()].filter(([k]) => !/^\((idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, v]) => console.log((v / tot * 100).toFixed(1).padStart(5) + '%  ' + k));
  // Tiempo total (con lo que llama) de las funciones del juego
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map(), keyOf = (n) => { const cf = n.callFrame; return (cf.functionName || '(anónima)') + ' ' + (cf.url.split('/').pop().split('?')[0] || '') + ':' + (cf.lineNumber + 1); };
  profile.samples.forEach((id, i) => { const seen = new Set(); for (let c = id; c !== undefined; c = parent.get(c)) { const n = byId.get(c); if (!/\/js\//.test(n.callFrame.url)) continue; const k = keyOf(n); if (seen.has(k)) continue; seen.add(k); incl.set(k, (incl.get(k) || 0) + (profile.timeDeltas[i] || 0)); } });
  console.log('\nFunciones del juego con más tiempo total (ms):');
  [...incl.entries()].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 40)).forEach(([k, v]) => console.log(String(Math.round(v / 1000)).padStart(6) + '  ' + k));
  // CALLERS='get offsetWidth' muestra desde dónde se llama a una función (útil para lecturas que fuerzan un reflow)
  if (process.env.CALLERS) {
    const by = new Map();
    profile.samples.forEach((id, i) => { const n = byId.get(id); if (n.callFrame.functionName !== process.env.CALLERS) return; const pa = byId.get(parent.get(id)); const k = pa ? keyOf(pa) : '?'; by.set(k, (by.get(k) || 0) + (profile.timeDeltas[i] || 0)); });
    console.log('\nQuién llama a ' + process.env.CALLERS + ':'); [...by.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(String(Math.round(v / 1000)).padStart(6) + ' ms  ' + k));
  }
  // Memoria que se pide por fotograma (lo que luego tiene que limpiar el recolector de basura)
  const alloc = new Map(); let allocTot = 0;
  const walk = (n) => { const cf = n.callFrame, k = (cf.functionName || '(anónima)') + ' ' + (cf.url.split('/').pop().split('?')[0] || '') + ':' + (cf.lineNumber + 1); if (n.selfSize) { alloc.set(k, (alloc.get(k) || 0) + n.selfSize); allocTot += n.selfSize; } (n.children || []).forEach(walk); };
  walk(heap.head);
  console.log('\nMemoria pedida: ' + (allocTot / 1024 / (SECS * 60)).toFixed(1) + ' KB por fotograma. Quién más pide (KB en total):');
  [...alloc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(String(Math.round(v / 1024)).padStart(7) + '  ' + k));
  if (errs.length) console.log('\nErrores:\n' + [...new Set(errs)].join('\n'));
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
