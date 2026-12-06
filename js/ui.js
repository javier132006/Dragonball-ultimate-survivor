'use strict';
/* =====================================================================
   ui.js · HUD, minimapa, cartas de mejora, menú principal
   (personajes / tienda), pausa y fin de partida. Solo DOM, sin Three.js.
   ===================================================================== */

const $ = (id) => document.getElementById(id);
/** Nombre en mayúsculas → «Tipo Título» para el menú (SON GOKU → Son Goku) */
const NICE_LOW = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en', 'a', 'al']);
const nice = (t) => String(t).toLowerCase().replace(/(^|[\s\-·(«/])(\p{L}[\p{L}']*)/gu, (m, a, w, i) => a + (i > 0 && NICE_LOW.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
const fmtTime = (s) => { s = Math.floor(s); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

/* Iconos de la barra del inicio: todos con el mismo trazo, para que no dependan de los emojis de cada sistema */
const WI = (() => {
  const p = { trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7', rank: 'M3 20h18M5 20v-6h4v6M10 20V8h4v12M15 20v-9h4v9',
    stats: 'M4 20V11M10 20V4M16 20v-6M21 20H3', bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 20.5a2 2 0 0 0 4 0', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1', star: 'm12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8L12 3Z',
    power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0', flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9Z', swap: 'M4 8h13l-3-3M20 16H7l3 3' };
  const o = {}; for (const k in p) o[k] = '<svg class="wsv" viewBox="0 0 24 24" aria-hidden="true"><path d="' + p[k] + '"/></svg>';
  return o;
})();
/* Color de cada lugar del mapa (borde de su tarjeta y brillo al pasar por encima) */
const PLACE_COL = { paoz: '#ff8a1a', altar: '#3fd45e', lookout: '#ffc531', karin: '#6fd0ff', kaio: '#c77dff', cc: '#3d9bff', kame: '#ff6a9a', tenka: '#ff4a5a' };
/** Matriz 3×3 de daltonización: I + E·(I − S) */
function accessMatrix(S, E) {
  const D = S.map((v, i) => (i % 4 === 0 ? 1 : 0) - v), M = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { let v = r === c ? 1 : 0; for (let k = 0; k < 3; k++) v += E[r * 3 + k] * D[k * 3 + c]; M.push(v); }
  return M;
}
/** Número con la fuente de sprites (assets/ui/digits.png: 0-9 amarillos, 0-9 rojos, x, +). red = cifras rojas */
function digHtml(n, red) {
  return '<span class="dgs">' + String(n).split('').map((c) => '<i class="dg" style="--g:' + (c === 'x' ? 20 : c === '+' ? 21 : (+c) + (red ? 10 : 0)) + '"></i>').join('') + '</span>';
}
/** Icono (assets/ui) de cada dato del resumen de fin de partida */
const SUM_IC = { 'ENEMIGOS DERROTADOS': 'swords', 'ENEMIGOS': 'swords', 'NIVEL ALCANZADO': 'star', 'NIVEL': 'star', 'TIEMPO': 'clock', 'CÁPSULAS ABIERTAS': 'chest_open',
  'MAPA ALCANZADO': 'crown', 'DAÑO TOTAL': 'bolt', 'GOLPE MÁS FUERTE': 'trophy', 'DAÑO RECIBIDO': 'shield', 'DASHES': 'bolt', 'DIFICULTAD': 'skull' };
/** Radar: color y tamaño del punto de cada tipo de enemigo (mismo orden que ENEMY_TYPES) */
const MM_EC = ['#ff3a3a', '#7fe0ff', '#ff9a5a', '#ff2050', '#ffc83a', '#6aff3a', '#8ab0ff', '#ff8af0', '#4ad07a', '#9ac0ff',
  '#c890ff', '#ff8ad8', '#6ad8ff', '#9aff4a', '#9a7aff', '#ff6ac8', '#ff5a5a', '#a8e8ff', '#d8f08a', '#7affd0'];
const MM_ES = [6, 6, 9, 12, 11, 7, 8, 7, 9, 5, 7, 9, 7, 9, 7, 7, 8, 6, 6, 9];

class UIManager {
  constructor() {
    const ids = ['hpBar', 'hpTxt', 'kiBar', 'kiTxt', 'xpBar', 'xpTxt', 'lvl', 'formName', 'chName', 'kills', 'time', 'horde', 'fps', 'zeniHud', 'balls', 'goal', 'diffName',
      'biome', 'combo', 'comboN', 'comboBar', 'storm', 'power', 'tfBtn', 'tfName', 'tfSub', 'goalL', 'trait', 'pactTag', 'abTp', 'tpFill', 'abUlt', 'ultFill', 'stageName', 'zoneBox', 'zoneBar', 'zoneTxt', 'trade', 'bigmap', 'bigmapc', 'fade', 'controls', 'abDash', 'dashFill', 'abCharge', 'vignette', 'toast', 'feed', 'wstrip', 'bossBox', 'bossBar', 'bossName', 'mm', 'portrait', 'prompt', 'itemPop',
      'screen', 'scrBox', 'scrTitle', 'scrSub', 'scrStats', 'scrA', 'scrB', 'cards', 'cardTitle', 'cardSub', 'cardRow', 'cardFoot', 'menu', 'menuNav', 'menuBody', 'zeniMenu', 'cryMenu', 'exit', 'modal', 'fatal', 'hud'];
    this.el = {};
    for (const id of ids) this.el[id] = $(id);
    this.map = new WorldMap(this);                    // mapa del mundo del inicio
    this.mfx = new MenuFx();                          // transiciones al viajar entre lugares
    this.flash = 0; this.fpsAcc = 0; this.fpsN = 0; this.fpsT = 0; this.wKey = ''; this.mmT = 0; this.lastBiome = -1;
    this.tab = 'upgrades'; this.mtab = 'missions'; this.rtab = 'all'; this.otab = 'global'; this.atab = 'login'; this.screen = 'home'; this.view = 'goku'; this.sheets = null; this.game = null; this.toastTimer = 0;
    this.cardHandlers = []; this.cardFocus = 0; this.cardAt = 0; this.hudT = 0; this.optMsg = ''; this.impArmed = false;
    this.mmCtx = this.el.mm && this.el.mm.getContext ? this.el.mm.getContext('2d') : null;
  }

  /* ---------- Utilidades ---------- */
  /** Dibuja un fotograma de una hoja en un canvas (retrato) */
  drawFrame(canvas, sheetName, frame, tint) {
    const s = this.sheets && this.sheets[sheetName], g = canvas.getContext && canvas.getContext('2d');
    if (!s || !g) return;
    const img = s.tex.image, c = frame % s.cols, r = (frame / s.cols) | 0, W = canvas.width, H = canvas.height;
    g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    // pixel art: se recorta al sprite (sin el hueco de la celda), se escala sin deformar y los pies van abajo
    const bb = this.frameBox(img, s, c, r), k = Math.min(W / bb.w, H / bb.h) * 0.94;
    const sx = c * s.w + bb.x, sy = r * s.h + bb.y, dw = bb.w * k, dh = bb.h * k, dx = (W - dw) / 2, dy = H - dh;
    g.drawImage(img, sx, sy, bb.w, bb.h, dx, dy, dw, dh);
    if (tint && tint !== 0xffffff) {                      // tinte (sprites provisionales recoloreados)
      g.globalCompositeOperation = 'multiply'; g.fillStyle = '#' + tint.toString(16).padStart(6, '0'); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(img, sx, sy, bb.w, bb.h, dx, dy, dw, dh);
      g.globalCompositeOperation = 'source-over';
    }
  }
  /** Caja ocupada por el sprite dentro de su celda (se calcula una vez por fotograma y se guarda) */
  frameBox(img, s, c, r) {
    const key = c + ',' + r, cache = (s.boxes = s.boxes || {});
    if (cache[key]) return cache[key];
    let box = { x: 0, y: 0, w: s.w, h: s.h };
    try {
      const cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h;
      const x = cv.getContext('2d'); x.drawImage(img, c * s.w, r * s.h, s.w, s.h, 0, 0, s.w, s.h);
      const d = x.getImageData(0, 0, s.w, s.h).data; let x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
      for (let y = 0; y < s.h; y++) for (let i = 0; i < s.w; i++) if (d[(y * s.w + i) * 4 + 3] > 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= 0) box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    } catch (e) { /* lienzo bloqueado: se usa la celda entera */ }
    return (cache[key] = box);
  }
  /** Escribe texto/estilo solo si cambia (tocar el DOM en cada fotograma sin necesidad cuesta rendimiento) */
  setT(el, v) { if (el._t !== v) { el._t = v; el.textContent = v; } }
  setD(el, v) { if (el._d !== v) { el._d = v; el.style.display = v; } }
  setC(el, v) { if (el._c !== v) { el._c = v; el.className = v; } }
  setV(el, k, v) { const key = '_v' + k; if (el[key] !== v) { el[key] = v; el.style.setProperty(k, v); } }
  fatal(msg) { this.el.fatal.textContent = msg; this.el.fatal.style.display = 'flex'; }

  toast(text, small) {
    if (small) {
      // Avisos pequeños: lista discreta a un lado. Si se repite el último aviso, se suma (×2, ×3...) en vez de apilarlo
      const f = this.el.feed, last = f.lastChild;
      if (last && last._t === text) {
        last._n = (last._n || 1) + 1; last.textContent = text + '  ×' + last._n;
        last.classList.toggle('r');   // otra animación igual: vuelve a empezar sin forzar un reflow
        clearTimeout(last._k); last._k = setTimeout(() => { if (last.parentNode) last.parentNode.removeChild(last); }, 2200);
        return;
      }
      if (f.children.length > 3) f.removeChild(f.firstChild);          // como mucho 4 avisos a la vez
      const d = document.createElement('div');
      d._t = text; d.textContent = text; f.appendChild(d);
      d._k = setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 2200);
      return;
    }
    const t = this.el.toast, u = String(text).toUpperCase();
    // Cartel según el tipo de aviso (sprites assets/ui/ban_*): peligro rojo, logro verde, especial morado y el resto amarillo
    const k = /ERUPCI|JEFE|RING!|PIERDE|PELIGRO|CUIDADO|ÚLTIMO COMBATE|SE AGOTA|SE DESHACE|SEGUNDOS/.test(u) ? 'dg'
      : /CUMPLIDO|LLUVIA DE SENZU|LOGRO|CONSEGUID|COMPLETAD|¡NIVEL|DESBLOQUE/.test(u) ? 'ok'
      : /GRIETA|FUSI|TORMENTA|SHENRON|DESEO|TRANSFORM|PORTAL|DIMENSI/.test(u) ? 'sp' : 'ev';
    t.textContent = text; t.className = 'b-' + k + ((t._g2 = !t._g2) ? ' go2' : ' go');   // go y go2 se alternan: reinicia la animación sin forzar un reflow
    if (typeof SFX !== 'undefined') SFX.play('banner', k);
  }

  /* ---------- HUD ---------- */
  showHud(on) { this.el.hud.style.display = on ? 'block' : 'none'; }
  /** Marcador de los modos de cristales (dentro del HUD): cristales ganados y reloj o número de jefe */
  modeHud(g) {
    let el = document.getElementById('modeHud');
    if (!g.mode) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'modeHud'; this.el.hud.appendChild(el); }
    const t = g.mode === 'rush' ? '⏳ ' + fmtTime(Math.max(0, Math.ceil(g.modeT))) : '♛ JEFE ' + (g.gN + (g.bossSpawned ? 1 : 0)) + (g.bossSpawned ? '' : ' · llega en ' + Math.max(0, Math.ceil(g.gNext)) + ' s');
    const h = '<b>' + MODES[g.mode].name + '</b><span class="crys"></span><em>' + g.modeCry + '</em><small>' + t + '</small>';
    if (el._h !== h) { el._h = h; el.innerHTML = h; }
  }

  /** Texto flotante sobre un punto del mundo (avisos de eficacia): un pequeño grupo de etiquetas que se reciclan */
  floatText(x, y, z, text, color, big) {
    if (!this.fl) {
      this.fl = []; this.flV = new THREE.Vector3();
      for (let k = 0; k < 6; k++) { const d = document.createElement('div'); d.className = 'ftxt'; this.el.hud.appendChild(d); this.fl.push({ d, t: 0, x: 0, y: 0, z: 0 }); }
    }
    let o = this.fl[0];
    for (const f of this.fl) if (f.t < o.t) o = f;                          // la más vieja (o una libre)
    o.t = 0.8; o.x = x; o.y = y; o.z = z;
    o.d.textContent = text; o.d.style.color = color; o.d.classList.toggle('fbig', !!big); o.d.style.display = 'block';
  }
  updateFloat(game, dt) {
    if (!this.fl) return;
    const W = window.innerWidth, H = window.innerHeight, v = this.flV;
    for (const f of this.fl) {
      if (f.t <= 0) continue;
      f.t -= dt;
      if (f.t <= 0) { f.d.style.display = 'none'; continue; }
      v.set(f.x, f.y + (0.8 - f.t) * 1.5, f.z).project(game.camera);           // sube poco a poco
      if (v.z > 1) { f.d.style.display = 'none'; continue; }
      f.d.style.transform = 'translate(' + ((v.x + 1) * 0.5 * W).toFixed(0) + 'px,' + ((1 - v.y) * 0.5 * H).toFixed(0) + 'px) translate(-50%,-50%)';
      f.d.style.opacity = Math.min(1, f.t * 3).toFixed(2);
    }
  }

  update(game, dt) {
    const p = game.player, e = this.el, T = this.setT.bind(this), D = this.setD.bind(this);
    this.updateFloat(game, dt);
    const sc = (el, v) => { const k = clamp(v, 0, 1).toFixed(3); if (el._s !== k) { el._s = k; el.style.transform = 'scaleX(' + k + ')'; } };
    sc(e.hpBar, p.hp / p.maxHp); sc(e.kiBar, p.ki / p.maxKi); sc(e.xpBar, p.xp / p.xpNext);
    { const hv = clamp(p.hp / p.maxHp, 0, 1), g = this.ghost || (this.ghost = { v: hv, w: 0 });   // vida perdida: se queda un momento y luego baja
      if (hv >= g.v) { g.v = hv; g.w = 0; } else if ((g.w += dt) > 0.45) g.v = Math.max(hv, g.v - dt * 0.6);
      if (!e.hpGh) e.hpGh = document.getElementById('hpGh'); if (e.hpGh) sc(e.hpGh, g.v); }
    { const hb = e.hpBar.parentNode, lo = p.hp < p.maxHp * 0.3; if (hb._lo !== lo) { hb._lo = lo; hb.classList.toggle('low', lo); } }   // vida baja: relleno rojo
    T(e.hpTxt, Math.max(0, Math.ceil(p.hp)) + ' / ' + Math.ceil(p.maxHp));
    T(e.kiTxt, p.exhaustT > 0 ? 'AGOTADO · ' + Math.ceil(p.exhaustT) + ' s' : Math.floor(p.ki) + ' / ' + Math.round(p.maxKi));
    { const kb = e.kiBar.parentNode, lo = p.formIdx > 0 && p.ki < p.maxKi * 0.25, ex = p.exhaustT > 0;   // Ki bajo transformado: parpadea · agotado: gris
      if (kb._lo !== lo) { kb._lo = lo; kb.classList.toggle('low', lo); } if (kb._ex !== ex) { kb._ex = ex; kb.classList.toggle('exh', ex); } }
    T(e.xpTxt, Math.floor(p.xp) + ' / ' + p.xpNext);
    T(e.lvl, String(p.level));
    // Fusionado: nombre de la fusión y segundos que le quedan
    if (p.fusion) { T(e.formName, 'FUSIÓN · ' + Math.ceil(p.fusion.t) + ' S'); T(e.chName, p.fusion.ch.name); }
    else { T(e.formName, p.form.name); T(e.chName, p.ch.name); }
    this.setV(e.formName, '--fc', '#' + (p.form.aura || 0xffe14a).toString(16).padStart(6, '0'));
    T(e.trait, p.trait ? p.trait.name.toUpperCase() + ' · ✚ ' + p.trait.good + ' · ✖ ' + p.trait.bad : '');
    if (e.trait._t !== e.trait.title) e.trait.title = e.trait._t;
    const PK = p.pact && PACTS.find((x) => x.id === p.pact);                    // pacto de Kami de esta partida
    T(e.pactTag, PK ? PK.icon + ' ' + PK.name.toUpperCase() + ' · ✚ ' + PK.good + ' · ✖ ' + PK.bad : '');
    // El resto del texto del HUD cambia poco: se refresca 10 veces por segundo
    this.hudT -= dt;
    const slow = this.hudT <= 0;
    if (slow) {
      this.hudT = 0.1;
      // Nivel de poder (lectura del scouter): vida, ki, daño y nivel
      T(e.power, Math.round((p.maxHp * 2 + p.maxKi) * p.damageMul() * (1 + p.level * 0.25) * 3).toLocaleString('es-ES'));
      T(e.kills, String(game.kills)); T(e.time, fmtTime(game.stageTime)); T(e.horde, String(game.horde.n));
      T(e.zeniHud, String(Math.floor(game.cash)));
      const S = game.stage;
      T(e.stageName, game.saga ? S.name : (game.step + 1) + '/' + ROUTE_LEN + ' · ' + S.name);
      let gl, gv, gc = '';
      if (game.saga && game.sagaBegun) { gl = 'CAP. ' + (game.saga.idx + 1); gv = game.sagaProg(); gc = '#ffc531'; }
      else if (game.practice) { gl = 'MODO'; gv = 'ENTRENAMIENTO'; gc = '#7fe07a'; }
      else if (S.final) { gl = 'OBJETIVO'; gv = 'DERROTA AL JEFE'; gc = '#ff6a8a'; }
      else if (S.bossAt && !game.bossSpawned) { gl = 'JEFE EN'; gv = fmtTime(Math.max(0, S.bossAt - game.stageTime)); gc = '#ff9ad8'; }
      else if (game.swarm) { gl = 'ENJAMBRE'; gv = '¡ACTIVO! +' + fmtTime(game.stageTime - game.swarmAt()); gc = '#ff4d5e'; }
      else { gl = 'ENJAMBRE EN'; gv = fmtTime(Math.max(0, game.swarmAt() - game.stageTime)); }
      T(e.goalL, gl); T(e.goal, gv); this.setV(e.goal, 'color', gc);
      T(e.diffName, (game.daily ? 'DESAFÍO DIARIO · ' : '') + game.diff.name + (game.chal ? ' · DESAFÍO ' + game.chal : '')); this.setV(e.diffName, 'color', game.diff.color);
      T(e.balls, game.pickups.collected + '/7' + (game.ballDist < 1e8 ? ' · ' + Math.round(game.ballDist) + ' m' : ''));   // Radar del Dragón: distancia a la esfera más cercana
      // Bioma actual (y si es de noche)
      const b = biomeAt(p.x, p.z);
      if (b !== this.lastBiome) { this.lastBiome = b; if (game.state === 'play' && game.time > 1) this.toast(BIOME_NAMES[b], true); }
      T(e.biome, (game.night > 0.5 ? '☾ ' : '') + BIOME_NAMES[b]);
    }
    // Aviso de transformación disponible (o de que puedes cambiar de forma)
    const nf = p.formReady >= 0 ? p.ch.forms[p.formReady] : null, can = game.canTransform();
    const nx = p.formOptions()[0];
    if (game.state === 'play' && nx !== undefined) {
      D(e.tfBtn, 'flex');
      const cost = p.tfCost(nx);
      T(e.tfSub, p.tfCd > 0 ? 'RECUPERANDO EL ALIENTO · ' + Math.ceil(p.tfCd) + ' s' : p.ki < cost ? 'CARGA KI [C] · ' + Math.floor(p.ki) + ' / ' + cost : can ? 'PUEDES TRANSFORMARTE [G]' : 'TRANSFORMACIÓN DISPONIBLE');
      e.tfBtn.classList.toggle('wait', !can);
      const f = p.ch.forms[nx];
      T(e.tfName, f.name); this.setV(e.tfBtn, '--fc', '#' + (f.aura || 0xffe14a).toString(16).padStart(6, '0'));
    } else D(e.tfBtn, 'none');
    // Racha de combo
    if (game.combo >= 5) {
      D(e.combo, 'block');
      if (e.comboN._n !== game.combo) { e.comboN._n = game.combo; e.comboN.innerHTML = digHtml(game.combo, game.combo >= 100); const b2 = e.combo._b2 = !e.combo._b2; e.combo.classList.toggle('bump', !b2); e.combo.classList.toggle('bump2', b2); }   // alterna dos animaciones iguales: sin leer offsetWidth (forzaba un reflow en cada golpe)
      sc(e.comboBar, game.comboT / 3);
      this.setV(e.combo, '--cc', game.combo >= 100 ? '#ff4a3a' : game.combo >= 50 ? '#ff9a00' : '#ffe14a');
      { const big = game.combo >= 50; if (e.combo._big !== big) { e.combo._big = big; e.combo.classList.toggle('big', big); } }   // placa grande del combo
    } else D(e.combo, 'none');
    // Barra de la Habitación del Tiempo
    const z = game.zoneBusy;
    if (z && game.state === 'play') { D(e.zoneBox, 'block'); sc(e.zoneBar, z.charge); T(e.zoneTxt, Math.floor(z.charge * 100) + '%'); } else D(e.zoneBox, 'none');
    this.updatePrompt(game);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    const lowHp = p.hp / p.maxHp < 0.3 ? 0.35 + Math.sin(game.time * 8) * 0.15 : 0;
    this.setV(e.vignette, 'opacity', Math.max(this.flash * 0.9, lowHp).toFixed(2));
    sc(e.dashFill, 1 - p.dashCd / (CFG.DASH_CD * p.dashMul || 1));
    this.setC(e.abDash, 'ab' + (p.ki < CFG.DASH_COST * p.dashCost ? ' low' : ''));
    this.setC(e.abCharge, 'ab' + (p.charging ? ' on' : ''));
    sc(e.tpFill, 1 - p.tpCd / p.tpMax);
    this.setC(e.abTp, 'ab' + (p.tpCd > 0 || p.ki < 35 ? ' low' : ''));
    // Ultimate: solo para los personajes que la tienen; se ilumina cuando está cargada
    if (p.ultD) {
      if (e.abUlt.style.display !== '') e.abUlt.style.display = '';
      sc(e.ultFill, p.ult / p.ultD.cost);
      this.setC(e.abUlt, 'ab' + (p.ult >= p.ultD.cost && p.ki >= Math.round(p.maxKi * ULT_KI * p.kiUse) ? ' on' : ''));
    } else if (e.abUlt.style.display !== 'none') e.abUlt.style.display = 'none';
    // FPS suavizado
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 0.5) { T(e.fps, String(Math.round(this.fpsN / this.fpsAcc))); this.fpsAcc = 0; this.fpsN = 0; }
    // Barra del jefe
    const bi = game.bossUid ? game.horde.indexOfUid(game.bossUid) : -1;
    if (bi >= 0) { D(e.bossBox, 'block'); BossEpic.hud(game, bi, this);   // barra por capas (js/bossepic.js)
      T(e.bossName, game.stage.boss.name); this.bossTicks(game, bi); }   // la forma va en la píldora de debajo de la barra
    else { D(e.bossBox, 'none'); this.tickUid = 0; }
    this.updateStrip(game);
    this.mmT -= dt;
    if (this.mmT <= 0) { this.mmT = 0.05; this.drawMinimap(game, bi); if (game.showMap) this.paintMap(this.el.bigmapc.getContext('2d'), this.el.bigmapc.width, game, bi, true); }
    // La ayuda de controles se desvanece a los 20 s de partida (deja la pantalla limpia)
    this.setC(e.controls, game.time > 20 ? 'off' : '');
  }

  /** Aviso "[E] abrir cápsula" con su precio cuando estás cerca de una */
  updatePrompt(game) {
    const e = this.el.prompt, info = game.state === 'play' ? game.promptInfo() : null;
    if (!info) { this.setD(e, 'none'); return; }
    this.setD(e, 'block'); this.setC(e, info.ok ? '' : 'no');
    this.setT(e, info.t);
  }

  /** Iconos de armas y vitaminas equipadas (solo se reconstruye si cambian) */
  updateStrip(game) {
    const p = game.player;
    let key = '';
    for (const w of game.weapons.list) key += w.id + w.lv + ',';
    for (const id in p.stacks) key += id + p.stacks[id] + ',';
    for (const id in p.items) key += id + p.items[id] + ',';
    if (key === this.wKey) return;
    this.wKey = key;
    // Técnicas: casillas grandes con su nivel (las fusiones brillan en rojo)
    let h = '<div class="wrow tech">';
    for (const w of game.weapons.list) {
      const W = WEAPONS[w.id];
      let pips = ''; if (!W.fusion) for (let k = 1; k <= MAX_WEAPON_LEVEL; k++) pips += '<s class="' + (k <= w.lv ? 'on' : '') + '"></s>';
      h += '<div class="wt' + (W.fusion ? ' fu' : W.unique ? ' uq' : '') + '" title="' + W.name + (W.fusion ? ' (fusión)' : ' · nv ' + w.lv) + '"><i>' + W.icon + '</i><u>' + (W.fusion ? '<s class="on" style="width:20px"></s>' : pips) + '</u></div>';
    }
    h += '</div>';
    // Pasivas (vitaminas y objetos): pequeñas y como mucho 2 filas; el resto se resume en «+N»
    const pas = [];
    for (const st of STATS) if (p.stacks[st.id]) pas.push('<div class="wp" title="' + st.name + ' x' + p.stacks[st.id] + '">' + st.icon + '<b>' + p.stacks[st.id] + '</b></div>');
    for (const id in p.items) { const it = itemById(id), c = RARITIES[it.rarity].color; pas.push('<div class="wp" style="border-color:' + c + ';color:' + c + '" title="' + it.name + ' x' + p.items[id] + '">' + it.icon + (p.items[id] > 1 ? '<b>' + p.items[id] + '</b>' : '') + '</div>'); }
    const MAXP = 15;
    if (pas.length) h += '<div class="wrow pas">' + pas.slice(0, pas.length > MAXP + 1 ? MAXP : MAXP + 1).join('') + (pas.length > MAXP + 1 ? '<div class="wp more" title="Mira la lista completa en la pausa (TAB)">+' + (pas.length - MAXP) + '</div>' : '') + '</div>';
    this.el.wstrip.innerHTML = h;
  }

  /** Radar local: zona de unos 50 m alrededor del jugador, girado con la cámara (arriba = hacia donde miras).
      Muestra enemigos, cápsulas, semillas, esferas, puntos de interés, disparos y avisos; lo lejano se marca en el borde */
  /** Icono de marcador (assets/ui/mk.png, casillas de 64 px): 0 altar, 1 sala del tiempo, 2 templo, 3 Bulma, 4 Roshi, 5 gachapón,
      6 esfera, 7 grieta, 8 jefe, 9 rival, 10 aliado, 11 cápsula, 12 jugador, 13 norte, 14 flecha de borde. rot = giro en radianes */
  mkIco(g, i, x, y, sz, rot) {
    const im = this.mkImg || (this.mkImg = Object.assign(new Image(), { src: 'assets/ui/mk.png' }));
    if (!im.complete || !im.naturalWidth) return false;
    if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(im, i * 64, 0, 64, 64, -sz / 2, -sz / 2, sz, sz); g.restore(); }
    else g.drawImage(im, i * 64, 0, 64, 64, x - sz / 2, y - sz / 2, sz, sz);
    return true;
  }
  drawMinimap(game, bossIdx) {
    const g = this.mmCtx;
    if (!g) return;
    const N = this.el.mm.width, C = N / 2, R0 = 42, S = C / R0, p = game.player, w = game.world, R = CFG.ARENA, t = game.time;
    const c = Math.cos(game.camYaw), s = Math.sin(game.camYaw), px = p.x, pz = p.z, lim = R0 * 1.45;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0a0f1e'; g.fillRect(0, 0, N, N);
    // Terreno: la imagen del mapa entero, girada y ampliada alrededor del jugador
    if (w.mini) {
      const k = (2 * R) / w.mini.width, a = S * k;
      g.imageSmoothingEnabled = true;
      g.setTransform(a * c, a * s, -a * s, a * c, C + S * ((-R - px) * c - (-R - pz) * s), C + S * ((-R - px) * s + (-R - pz) * c));
      g.drawImage(w.mini, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.fillStyle = 'rgba(4,8,24,.38)'; g.fillRect(0, 0, N, N);       // oscurece el terreno para que resalten los puntos
    // Borde del mapa
    g.strokeStyle = 'rgba(255,60,60,.7)'; g.lineWidth = 2; g.beginPath();
    for (const [ax, az] of [[-R, -R], [R, -R], [R, R], [-R, R], [-R, -R]]) { const dx = ax - px, dz = az - pz; g.lineTo(C + (dx * c - dz * s) * S, C + (dx * s + dz * c) * S); }
    g.stroke();
    if (game.night > 0.05) { g.fillStyle = 'rgba(5,8,40,' + (0.45 * game.night).toFixed(2) + ')'; g.fillRect(0, 0, N, N); }
    // Anillos de distancia (15 y 30 m)
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
    for (const r of [15, 30]) { g.beginPath(); g.arc(C, C, r * S, 0, 6.2832); g.stroke(); }
    const pos = (x, z) => { const dx = x - px, dz = z - pz; this._mx = C + (dx * c - dz * s) * S; this._my = C + (dx * s + dz * c) * S; return Math.abs(dx) < lim && Math.abs(dz) < lim; };
    const inBox = () => Math.hypot(this._mx - C, this._my - C) < C - 34;   // el radar es redondo
    const dot = (x, z, sz, col) => { if (pos(x, z) && inBox()) { g.fillStyle = col; g.fillRect(this._mx - sz / 2, this._my - sz / 2, sz, sz); } };
    // Lleva al borde del radar lo que está fuera (jefes, grietas, esferas y puntos de interés)
    const edge = (x, z, col, label, size, ic) => {
      const dx = x - px, dz = z - pz, sx = (dx * c - dz * s) * S, sy = (dx * s + dz * c) * S, m = C - (ic !== undefined ? 56 : 9), f = Math.hypot(sx, sy) / m;
      const ex = C + (f > 1 ? sx / f : sx), ey = C + (f > 1 ? sy / f : sy);
      if (ic !== undefined && this.mkIco(g, ic, ex, ey, (size || 6) * 5.2)) {   // icono de sprite; fuera de alcance, con una flecha hacia fuera
        if (f > 1) { const a = Math.atan2(sy, sx); this.mkIco(g, 14, ex + Math.cos(a) * size * 2.9, ey + Math.sin(a) * size * 2.9, size * 1.9, a); }
        return;
      }
      g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(ex, ey, size || 6, 0, 6.2832); g.fill(); g.stroke();
      if (label) { g.fillStyle = '#000'; g.font = 'bold ' + Math.round((size || 6) * 1.4) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, ex, ey + 0.5); }
    };
    // Muchos puntos del mismo color (orbes, semillas, enemigos de un tipo): un solo trazado y un solo relleno,
    // sin funciones intermedias ni Math.hypot (con la horda llena son cientos de puntos 20 veces por segundo)
    const RB2 = (C - 34) * (C - 34);
    const dots = (xs, zs, n, sz, col, tys, ty) => {
      const h2 = sz / 2; let any = false;
      for (let i = 0; i < n; i++) {
        if (tys && tys[i] !== ty) continue;
        const dx = xs[i] - px, dz = zs[i] - pz;
        if (dx >= lim || dx <= -lim || dz >= lim || dz <= -lim) continue;
        const mx = (dx * c - dz * s) * S, my = (dx * s + dz * c) * S;
        if (mx * mx + my * my >= RB2) continue;
        if (!any) { any = true; g.beginPath(); }
        g.rect(C + mx - h2, C + my - h2, sz, sz);
      }
      if (any) { g.fillStyle = col; g.fill(); }
    };
    // Recogibles: orbes de experiencia, semillas y cápsulas
    const o = game.orbs;
    dots(o.x, o.z, o.n, 4, '#57f0ff');
    const pk = game.pickups;
    dots(pk.sx, pk.sz, pk.sn, 5, '#9cff6a');
    const CC = ['#ff7ad0', '#ffd24a', '#b050ff', '#ff9a2a'], cp = game.capsules;
    for (let i = 0; i < cp.n; i++) if (pos(cp.x[i], cp.z[i]) && inBox()) { g.fillStyle = CC[cp.gold[i]]; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.arc(this._mx, this._my, cp.gold[i] ? 6 : 5, 0, 6.2832); g.fill(); g.stroke(); }
    // Enemigos por tipo (un color y un tamaño por cada uno de los ENEMY_TYPES; el jefe va aparte, en el borde)
    const h = game.horde;
    for (let ty = 0; ty < MM_EC.length; ty++) if (ty !== T_BOSS) dots(h.x, h.z, h.n, MM_ES[ty], MM_EC[ty], h.type, ty);
    // Disparos enemigos y zonas marcadas (peligro)
    for (const sh of game.shots.s) if (sh.on) dot(sh.x, sh.z, 3, '#ff4070');
    for (const m of game.shots.marks) if (m.on && pos(m.x, m.z)) { g.strokeStyle = '#ff3050'; g.lineWidth = 2; g.beginPath(); g.arc(this._mx, this._my, m.r * S, 0, 6.2832); g.stroke(); }
    // Compañeros
    for (const a of game.allies.list) if (!(pos(a.x, a.z) && inBox() && this.mkIco(g, 10, this._mx, this._my, 22))) dot(a.x, a.z, 7, '#7fe07a');
    // Puntos de interés (se ven también en el borde si están lejos)
    const PC = { boss: '#ff3050', time: '#6fd0ff', temple: '#5be07a', merchant: '#ffd24a', swapper: '#ff9a3a', gacha: '#ff7a1a' }, PL = { boss: '!', time: '⧗', temple: '▲', merchant: 'B', swapper: 'R', gacha: '★' };
    const PI = { boss: 0, time: 1, temple: 2, merchant: 3, swapper: 4, gacha: 5 };
    for (const q of game.points.list) {
      if (q.used && !POI_REUSE.has(q.type)) continue;
      edge(q.x, q.z, PC[q.type], PL[q.type], 7, PI[q.type]);
    }
    for (let i = 0; i < 7; i++) if (!pk.got[i] && (p.ballSight || Math.hypot(pk.bx[i] - p.x, pk.bz[i] - p.z) < BALL_SEE)) edge(pk.bx[i], pk.bz[i], '#ffb030', '★', 6, 6);   // esferas: solo de cerca
    for (const r of game.points.rifts) edge(r.x, r.z, '#' + r.col.toString(16).padStart(6, '0'), '◎', 8 + Math.sin(t * 6), 7);
    const ri = game.rivalUid ? h.indexOfUid(game.rivalUid) : -1;
    if (ri >= 0) edge(h.x[ri], h.z[ri], '#ff9a00', '⚔', 7, 9);
    if (bossIdx >= 0) edge(h.x[bossIdx], h.z[bossIdx], '#ff2050', '☠', 9 + Math.sin(t * 8) * 1.5, 8);
    // Jugador (flecha hacia arriba = hacia donde mira la cámara) y norte
    if (!this.mkIco(g, 12, C, C, 30)) {
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(C, C - 9); g.lineTo(C + 7, C + 7); g.lineTo(C, C + 3); g.lineTo(C - 7, C + 7); g.closePath(); g.stroke(); g.fill();
    }
    if (!this.mkIco(g, 13, C + s * (C - 62), C - c * (C - 62), 30)) {
      g.fillStyle = '#ff5a5a'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('N', C + s * (C - 12), C - c * (C - 12));
    }
  }

  /** Dibuja el mapa (minimapa o mapa grande): cápsulas (normal/dorada/maldita), santuarios, comerciantes, altar, grieta y jefe */
  paintMap(g, N, game, bossIdx, big) {
    if (!g) return;
    const w = game.world, p = game.player, R = CFG.ARENA, X = (v) => ((v / R + 1) / 2) * N, k = big ? 2 : 1, t = game.time;
    g.clearRect(0, 0, N, N);
    if (w.mini) g.drawImage(w.mini, 0, 0, N, N);
    const sq = (x, z, s, c) => { g.fillStyle = c; g.fillRect(X(x) - s / 2, X(z) - s / 2, s, s); };
    for (let i = 0; i < 7; i++) if (!game.pickups.got[i] && (p.ballSight || Math.hypot(game.pickups.bx[i] - p.x, game.pickups.bz[i] - p.z) < BALL_SEE)) sq(game.pickups.bx[i], game.pickups.bz[i], 3 * k, '#ffd84a');
    const CC = ['#ff7ad0', '#ffd24a', '#b050ff', '#ff9a2a'];
    for (let i = 0; i < game.capsules.n; i++) sq(game.capsules.x[i], game.capsules.z[i], (game.capsules.gold[i] ? 3 : 2) * k, CC[game.capsules.gold[i]]);
    const PC = { boss: '#ff3050', time: '#6fd0ff', temple: '#5be07a', merchant: '#ffd24a', swapper: '#ff9a3a', gacha: '#ff7a1a' };
    for (const o of game.points.list) {
      const used = o.used && !POI_REUSE.has(o.type), s = 5 * k, c = used ? '#667' : PC[o.type];
      g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1;
      const cx = X(o.x), cy = X(o.z);
      const PIc = { boss: 0, time: 1, temple: 2, merchant: 3, swapper: 4, gacha: 5 }[o.type];
      if (PIc !== undefined && (g.globalAlpha = used ? 0.4 : 1) && this.mkIco(g, PIc, cx, cy, 11 * k + 4)) {
        g.globalAlpha = 1;
        if (big) { g.fillStyle = '#fff'; g.font = '800 12px "Baloo 2",sans-serif'; g.fillText(o.type === 'merchant' ? 'BULMA' : o.type === 'swapper' ? 'ROSHI' : o.type === 'gacha' ? 'GACHAPÓN' : o.type === 'boss' ? 'ALTAR' : o.type === 'time' ? 'TIEMPO' : 'TEMPLO', cx + 7 * k + 4, cy + 4); }
        continue;
      }
      g.globalAlpha = 1;
      g.beginPath();
      if (o.type === 'boss') { g.moveTo(cx, cy - s); g.lineTo(cx + s, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s, cy); g.closePath(); }
      else if (o.type === 'time') g.arc(cx, cy, s * 0.8, 0, 6.3);
      else if (o.type === 'temple') { g.moveTo(cx, cy - s); g.lineTo(cx + s, cy + s * 0.8); g.lineTo(cx - s, cy + s * 0.8); g.closePath(); }
      else g.rect(cx - s * 0.7, cy - s * 0.7, s * 1.4, s * 1.4);
      g.fill(); g.stroke();
      if (big) { g.fillStyle = '#fff'; g.font = '800 12px "Baloo 2",sans-serif'; g.fillText(o.type === 'merchant' ? 'BULMA' : o.type === 'swapper' ? 'ROSHI' : o.type === 'gacha' ? 'GACHAPÓN' : o.type === 'boss' ? 'ALTAR' : o.type === 'time' ? 'TIEMPO' : 'TEMPLO', cx + s + 3, cy + 3); }
    }
    for (const r of game.points.rifts) {
      const pulse = 5 * k + Math.sin(t * 6) * 2;
      if (this.mkIco(g, 7, X(r.x), X(r.z), pulse * 2.6 + 4)) { if (big) { g.fillStyle = '#fff'; g.font = '800 13px "Baloo 2",sans-serif'; g.fillText('GRIETA · ' + STAGES[r.to].name, X(r.x) + pulse + 6, X(r.z) + 3); } continue; }
      g.fillStyle = '#' + r.col.toString(16).padStart(6, '0'); g.strokeStyle = '#fff'; g.beginPath(); g.arc(X(r.x), X(r.z), pulse, 0, 6.3); g.fill(); g.stroke();
      if (big) { g.fillStyle = '#fff'; g.font = '800 13px "Baloo 2",sans-serif'; g.fillText('GRIETA · ' + STAGES[r.to].name, X(r.x) + pulse + 3, X(r.z) + 3); }
    }
    if (bossIdx >= 0 && !this.mkIco(g, 8, X(game.horde.x[bossIdx]), X(game.horde.z[bossIdx]), 13 * k + 4)) sq(game.horde.x[bossIdx], game.horde.z[bossIdx], 7 * k, '#ff3050');
    const ri = game.rivalUid ? game.horde.indexOfUid(game.rivalUid) : -1;
    if (ri >= 0 && !this.mkIco(g, 9, X(game.horde.x[ri]), X(game.horde.z[ri]), 11 * k + 4)) sq(game.horde.x[ri], game.horde.z[ri], 6 * k, '#ff9a00');
    for (const a of game.allies.list) if (!this.mkIco(g, 10, X(a.x), X(a.z), 9 * k + 3)) sq(a.x, a.z, 4 * k, '#7fe07a');
    if (this.mkIco(g, 12, X(p.x), X(p.z), 13 * k + 4, -game.camYaw)) return;   // flecha del jugador girada hacia donde mira
    sq(p.x, p.z, 5 * k, '#fff');
    g.strokeStyle = '#35e0ff'; g.beginPath(); g.moveTo(X(p.x), X(p.z)); g.lineTo(X(p.x) - Math.sin(game.camYaw) * 12 * k, X(p.z) - Math.cos(game.camYaw) * 12 * k); g.stroke();
  }

  /** Aviso al abrir una cápsula: nombre, rareza y efecto del objeto */
  itemPopup(it, rar) {
    const e = this.el.itemPop;
    e.style.borderColor = rar.color; e.style.boxShadow = '0 0 24px ' + rar.color;
    e.innerHTML = '<div class="ip-i" style="color:' + rar.color + '">' + it.icon + '</div><div><small style="color:' + rar.color + '">' + rar.name + '</small><b>' + it.name + '</b><p>' + it.text + '</p></div>';
    e.classList.remove('go'); void e.offsetWidth; e.classList.add('go');
  }

  /* ---------- Comercio (Bulma / Roshi) ---------- */
  showTrade(html) { this.el.trade.innerHTML = '<div class="tb">' + html + '</div>'; this.el.trade.classList.add('show'); }
  hideTrade() { this.el.trade.classList.remove('show'); }

  /* ---------- Pantallas de pausa / derrota ---------- */
  showScreen(title, sub, html, aText, bText, kind) {
    const e = this.el;
    e.scrBox.className = 'box ' + (kind || '');
    e.scrTitle.textContent = title; e.scrSub.textContent = sub; e.scrStats.innerHTML = html;
    e.scrA.textContent = aText; e.scrB.textContent = bText || ''; e.scrB.style.display = bText ? '' : 'none';
    const pz = /\bpause\b/.test(kind || '');                           // en la pausa, botones con los sprites de interfaz (assets/ui)
    const end = /\b(win|lose)\b/.test(kind || ''), st = /\bstory\b/.test(kind || '');   // victoria/derrota: mismos botones con su icono
    e.scrA.className = pz ? 'uib go ic-play' : end ? 'uib go ' + (st ? 'ic-play' : 'ic-retry') : ''; e.scrB.className = pz || end ? 'uib ic-exit' : '';
    { const rk = end && e.scrStats.querySelector('.rank'); if (rk) setTimeout(() => SFX.play('medal', +(rk.className.match(/rk(\d)/) || [0, 0])[1]), 330); }   // medalla: suena cuando cae
    if (end) for (const sp of e.scrStats.querySelectorAll('.sum span')) {    // icono de cada dato del resumen
      const k = SUM_IC[sp.textContent]; if (k) sp.insertAdjacentHTML('afterbegin', '<i class="sic ic-' + k + '"></i>');
    }
    { const sb = document.getElementById('scrS'); if (sb) { sb.hidden = !e.scrStats.querySelector('[data-share]'); sb.onclick = () => { sb.blur(); ShareCard.open(this); }; } }   // «Compartir resultado» (js/sharecard.js)
    e.screen.classList.add('show');
  }
  hideScreen() { this.el.screen.classList.remove('show'); }

  /* ---------- Cartas (subida de nivel y deseo de Shenron) ---------- */
  showCards(title, sub, cards, onPick, foot) {
    const e = this.el;
    e.cardFoot.innerHTML = foot || '';
    e.cardTitle.textContent = title; e.cardSub.textContent = sub;
    let h = '';
    cards.forEach((c, i) => {
      let pips = '';
      if (c.max) for (let k = 1; k <= c.max; k++) pips += '<u class="' + (k <= c.lv ? 'on' : '') + '"></u>';
      const fr = c.tier || (c.tag === 'PACTO' ? 3 : c.tag === 'RECHAZAR' ? 0 : c.type === 'fusion' ? 5 : c.type === 'form' ? 4 : /curse/.test(c.type) ? 3 : c.type === 'wish' ? 2 : 0);   // marco de la carta (assets/ui/card0-5)
      h += '<button class="card cf f' + fr + ' ' + c.type + (c.tier ? ' r' + c.tier : '') + '" data-i="' + i + '" style="--d:' + (i * 0.12).toFixed(2) + 's' + (c.tier ? ';--rc:' + CARD_TIERS[c.tier].col : '') + '">' +
        (fr >= 4 ? '<i class="caura"></i><i class="cbeam"></i>' : fr === 3 ? '<i class="cbeam"></i>' : '') + '<i class="csel"></i><i class="cgem" style="background-image:url(assets/ui/gem' + fr + '.png)"></i><em>' + (i + 1) + '</em><span class="ci">' + c.icon + '</span><small>' + c.tag + '</small><b>' + c.title + '</b><p>' + c.text + '</p><div class="pips">' + pips + '</div></button>';
    });
    e.cardRow.innerHTML = h;
    cards.forEach((_, i) => setTimeout(() => SFX.play('flip'), 180 + i * 120));   // cada carta suena al darse la vuelta (animación cback)
    this.cardHandlers = cards.map((c, i) => () => onPick(c, i));
    e.cards.classList.add('show');
    this.cardAt = performance.now(); this.cardFocus = 0; this.focusCard(0);
  }
  /** Mueve el foco entre las cartas (flechas o mando) */
  focusCard(d) {
    const list = this.el.cardRow.children, n = list.length;
    if (!n) return;
    this.cardFocus = (this.cardFocus + d + n) % n;
    for (let i = 0; i < n; i++) list[i].classList.toggle('focus', i === this.cardFocus);
  }
  pickCard(i) { const f = this.cardHandlers[i]; if (f) f(); }
  hideCards() { this.el.cards.classList.remove('show'); this.cardHandlers = []; }

  /* ---------- Menú principal (estilo PokéBonk: cabecera de color, paneles azul noche y el mundo 3D detrás) ---------- */
  showMenu(game) {
    this.game = game;
    this.view = Save.d.sel;
    this.el.menu.classList.add('show');
    this.showHud(false);
    this.renderMenu();
  }
  hideMenu() { this.el.menu.classList.remove('show'); if (typeof CharStage !== 'undefined') CharStage.unmount(); if (this.map) this.map.unmount(); }
  /** Destello de la Teletransportación al cambiar de pantalla */
  itFlash() {
    const f = document.getElementById('itfx');
    if (!f) return;
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }
  claimable() {
    let n = 0;
    for (const m of MISSIONS) {
      if (m.daily && !Save.d.daily.ids.includes(m.id)) continue;
      if (!Save.isClaimed(m) && Save.progress(m) >= m.goal) n++;
    }
    return n;
  }

  /** Cada pantalla rellena this.hdr = { t: título, s: subtítulo, c: color de la cabecera, tabs: pestañas } y su cuerpo */
  /** Al cambiar de pantalla del menú, la nueva entra con un fundido corto (CSS #menu.mfade; ojo: .wp ya es otra clase) */
  wipe() {
    const m = this.el.menu;
    m.classList.remove('mfade'); void m.offsetWidth; m.classList.add('mfade');
    clearTimeout(this._wpT); this._wpT = setTimeout(() => m.classList.remove('mfade'), 320);
  }
  renderMenu() {
    const e = this.el, s = this.screen;
    if (this._lastScr !== undefined && this._lastScr !== s && e.menu.style.display !== 'none') this.wipe();
    this._lastScr = s;
    e.zeniMenu.textContent = Save.d.zeni.toLocaleString('es-ES');
    e.cryMenu.textContent = (Save.d.crystals || 0).toLocaleString('es-ES');
    e.menu.classList.toggle('ishome', s === 'home');
    this.hdr = { t: '', s: '', c: '', tabs: '' };
    const R = { home: this.renderHome, legend: this.renderLegend, vslegend: this.renderVsLegend, play: this.renderPlay, shop: this.renderShopScreen, stats: this.renderStatsScreen, options: this.renderOptions,
      records: this.renderRecords, summon: this.renderSummon, account: this.renderAccount, pass: this.renderPass, credits: this.renderCredits, missions: this.renderMissions };
    (R[s] || this.renderMissions).call(this);
    const H = this.hdr;
    const KJ = { play: '戦', legend: '龍', shop: '店', missions: '亀', records: '武', summon: '願', stats: '計', options: '設', account: '名', pass: '道', credits: '謝' };
    e.menu.dataset.kj = s === 'home' ? '' : (this.hdr.k || KJ[s] || '気');
    e.menu.dataset.loc = SCREEN_LOC[s] || '';                         // ilustración del lugar de fondo (assets/menu)
    e.menuNav.innerHTML = s === 'home' ? this.homeBar()
      : '<button class="back" ' + (H.back || 'data-go="home"') + '><i>◀</i>' + (H.back ? 'Volver' : 'Mapa') + '</button><div class="bnr ' + H.c + '"' + (H.st ? ' style="' + H.st + '"' : '') + '><i class="kj">' + (H.k || KJ[s] || '気') + '</i><h3>' + H.t + '</h3>' + (H.s ? '<span>' + H.s + '</span>' : '') + '</div>' + (H.tabs ? '<div class="seg nav">' + H.tabs + '</div>' : '');
    // Retratos: se dibujan después de generar el HTML
    for (const cv of e.menu.querySelectorAll('canvas[data-sheet]')) this.drawFrame(cv, cv.dataset.sheet, +cv.dataset.frame, +(cv.dataset.tint || 0));
    // Animación de entrada del guerrero de la ficha (vuelve a empezar cada vez que se entra en «Elige guerrero»)
    if (s === 'play' && this.prevScr !== 'play') EntryFx.seen.menu = null;
    this.prevScr = s;
    for (const cv of e.menu.querySelectorAll('canvas[data-entry]')) EntryFx.play(cv, cv.dataset.entry, 'menu');
    this.drawFaces(e.menu);                                           // fotos de perfil (js/profile.js)
    if (s === 'account') this.profileRank();
    // El mapa del inicio tiene su propia animación (solo mientras se ve)
    const cs = s === 'play' && e.menuBody.querySelector('.csel');    // peana de «Elige guerrero» (js/charsel.js)
    if (cs) CharStage.mount(cs, this, charById(this.view)); else CharStage.unmount();
    const wm = s === 'home' && e.menuBody.querySelector('.wm');
    if (wm) this.map.mount(wm); else this.map.unmount();
  }
  /** Botones de pestaña dentro de un selector .seg */
  segTabs(list, cur, attr) { return list.map((x) => '<button class="tab' + (cur === x[0] ? ' on' : '') + '" data-' + attr + '="' + x[0] + '">' + x[1] + '</button>').join(''); }
  /** Canvas con el retrato de un personaje (se dibuja en renderMenu) */
  pic(c, w, h) { return c && c.portrait ? '<canvas width="' + (w || 108) + '" height="' + (h || 79) + '" data-sheet="' + c.portrait.sheet + '" data-frame="' + c.portrait.frame + '" data-tint="' + (c.portrait.tint || 0) + '"></canvas>' : ''; }
  /** Tiempo que falta para que se renueven las misiones diarias (medianoche) */
  untilReset() {
    const now = new Date(), m = new Date(now); m.setHours(24, 0, 0, 0);
    const min = Math.max(0, Math.round((m - now) / 60000));
    return Math.floor(min / 60) + ' h ' + (min % 60) + ' min';
  }
  /** Tipo de combate del personaje según su ataque físico y de ki: 'f' físico, 'k' ki, 'e' equilibrado */
  charType(c) { const f = c.atkF || 1, k = c.atkK || 1; return f > k + 0.04 ? 'f' : k > f + 0.04 ? 'k' : 'e'; }
  /** Barra superior del inicio (sobre el mapa): logo y accesos rápidos */
  homeBar() {
    const info = this.homeInfo || {}, pend = PLACES.filter((p) => info[p.id] && info[p.id][1]);
    const on = this.game && this.game.online, logged = !!(on && on.logged);
    const PS = Profile.pass(), npass = Profile.pending().length, nprof = Profile.freshAll(), PC = Profile.cur(), ntot = pend.length + (npass ? 1 : 0) + (nprof ? 1 : 0);
    // Avisos que no son de un lugar del mapa: premios del pase y cosas nuevas del perfil
    const extra = (npass ? '<button data-go="pass" style="--pc:#a487ff"><i class="nic">' + WI.pass + '</i><span><b>Pase de batalla</b><small>' + npass + (npass > 1 ? ' recompensas' : ' recompensa') + ' por recoger</small></span></button>' : '') +
      (nprof ? '<button data-go="account" style="--pc:#62a0ff"><i class="nic">' + WI.user + '</i><span><b>Perfil</b><small>' + nprof + (nprof > 1 ? ' novedades desbloqueadas' : ' novedad desbloqueada') + '</small></span></button>' : '');
    return '<div class="wlogo"><b>DRAGON BALL</b><span>ULTIMATE SURVIVOR</span></div>' +
      // Progreso: lo que el jugador consulta
      '<nav class="wnav" aria-label="Tu progreso"><button class="wib" data-go="records" title="Récords: tus mejores partidas">' + WI.trophy + '<span>Récords</span></button>' +
      '<button class="wib" data-rtab-go="online" title="Ranking mundial">' + WI.rank + '<span>Ranking</span></button>' +
      (() => { const nm = Mastery.pending(), nb = Bestiary.pending();   // medallas de maestría y recompensas del bestiario por cobrar
        return '<button class="wib wmast" data-go="stats" title="Rastreador: tus estadísticas y el bestiario' + (nm ? ' · ' + nm + ' medallas de maestría por cobrar' : '') + (nb ? ' · ' + nb + (nb === 1 ? ' recompensa del bestiario por cobrar' : ' recompensas del bestiario por cobrar') : '') + '">' + WI.stats + '<span>Rastreador</span>' + (nm + nb ? '<u>' + (nm + nb) + '</u>' : '') + '</button>'; })() +
      '<button class="wib wpass' + (npass ? ' has' : '') + '" data-go="pass" title="Pase de batalla: nivel ' + PS.lv + ' de ' + PASS_MAX + '">' + WI.pass + '<span>Pase <b>' + PS.lv + '</b></span>' + (npass ? '<u>' + npass + '</u>' : '') + '</button></nav>' +
      // Sistema: avisos, cuenta y ajustes
      '<div class="wsys"><button class="wic wbell' + (ntot ? ' has' : '') + '" data-notif title="Avisos" aria-label="Avisos' + (ntot ? ': ' + ntot + ' pendientes' : '') + '">' + WI.bell + (ntot ? '<b>' + ntot + '</b>' : '') + '</button>' +
      '<button class="wacc' + (logged ? ' in' : '') + '" data-go="account" title="Perfil y cuenta">' + this.pfa(PC.av, PC.fr, 30, 'mini') + '<span>' + this.accountLabel() + '</span>' + (nprof ? '<u>' + nprof + '</u>' : '') + '</button>' +
      '<button class="wic" data-go="options" title="Ajustes" aria-label="Ajustes">' + WI.gear + '</button>' +
      '<button class="wic sm" data-go="credits" title="Créditos" aria-label="Créditos">' + WI.star + '</button><button class="wic sm" data-exit title="Salir" aria-label="Salir">' + WI.power + '</button></div>' +
      '<span class="wchip" title="Días seguidos entrando">' + WI.flame + Save.d.login.streak + '</span>' +
      // Avisos: lo que hay pendiente en cada lugar (tocar uno te lleva allí)
      '<div class="wnot" role="dialog" aria-label="Avisos"><h4>Avisos</h4>' + (ntot ? extra + pend.map((p) => '<button data-place="' + p.id + '" style="--pc:' + PLACE_COL[p.id] + '"><i style="background-image:url(' + av('assets/menu/th_' + p.id + '.jpg') + ')"></i><span><b>' + p.name + '</b><small>' + info[p.id][0] + '</small></span></button>').join('')
        : '<p>No hay nada pendiente. Todo al día.</p>') + '</div>';
  }
  /** Fila de clasificación: puesto, retrato, nombre (con etiqueta) y puntuación */
  rankRow(i, c, name, sub, score, me, chip, pf) {
    const pfh = pf ? this.pfaIds(pf.avatar, pf.frame, 34) : '';       // ranking mundial: foto y marco que eligió ese jugador
    return '<div class="rr' + (i < 3 ? ' top' + i : '') + (me ? ' me' : '') + '"><em>' + (i + 1) + '</em><div class="rav">' + this.pic(c, 72, 72) + '</div>' +
      '<div class="rn"><b>' + pfh + (chip || '') + name + '</b><small>' + sub + '</small></div><b>' + score + '</b></div>';
  }

  /* ---------- Inicio: el mapa del mundo ---------- */
  renderHome() {
    const sel = charById(Save.d.sel), d = diffById(Save.d.diff), n = this.claimable(), mods = dailyMods(), rank = Save.d.rank;
    const D = Save.d.day && Save.d.day.date === todayStr() ? Save.d.day : null;
    const own = CHARACTERS.filter((c) => !c.soon && Save.d.unlocked.includes(c.id)).length, tot = CHARACTERS.filter((c) => !c.soon).length;
    const stars = BOOKS.reduce((sum, B) => sum + bookStars(B.idx), 0);
    // Lo que se ve en el cartel de cada lugar (dato útil + aviso)
    const info = {
      lookout: [storyDone() + ' / ' + BOOKS.length + ' libros · ★ ' + stars, 0],
      kaio: ['Practica sin presión', 0],
      karin: [mods[0].icon + ' ' + mods[0].name + (D ? ' · Hoy ' + D.best.toLocaleString('es-ES') : ' · +300'), D ? 0 : '!', D ? 'done' : ''],
      paoz: [own + ' / ' + tot + ' guerreros', 0],
      kame: [n ? n + ' premio' + (n > 1 ? 's' : '') + ' por cobrar' : 'Encargos de Roshi', n],
      cc: ['Objetos y técnicas', 0],
      tenka: [(() => { const v = Save.d.vs || {}; return v.fights ? (v.wins || 0) + ' victorias de ' + v.fights + (v.towerBest ? ' · torre ' + v.towerBest + '/8' : '') : 'CPU, torre y práctica'; })(), 0],
      altar: [(gachaFree() ? 'Invocación gratis · ' : '') + '◆ ' + (Save.d.crystals || 0).toLocaleString('es-ES') + ' · cambia en ' + Math.ceil(bannerNow().left / 864e5) + ' d', (Save.d.crystals || 0) >= GACHA_COST10 || gachaFree() ? '!' : 0]
    };
    this.homeInfo = info;
    // Tarjeta de cada lugar: ilustración, kanji, nombre, función y dato del momento. Mismo diseño para todas; cambia el color
    const pins = PLACES.map((p) => { const I = info[p.id]; return '<button class="wpin' + (I[2] ? ' ' + I[2] : '') + (I[1] ? ' hot' : '') + '" data-place="' + p.id + '" style="--pc:' + PLACE_COL[p.id] + '">' +
      '<span class="wth" style="background-image:url(' + av('assets/menu/th_' + p.id + '.jpg') + ')"><i class="wk">' + p.kanji + '</i></span>' +
      '<span class="wtx"><b>' + p.name + '</b><em>' + p.sub + '</em><small>' + (I[2] === 'done' ? '<u>✓ Hecho hoy</u> ' : '') + I[0] + '</small></span>' +
      (I[1] ? '<span class="badge">' + I[1] + '</span>' : '') + '</button>'; }).join('');
    this.el.menuBody.innerHTML = '<div class="wm"><canvas class="wmc"></canvas>' + pins +
      '<div class="wav" aria-hidden="true"><i class="aur"></i>' + this.pic(sel, 84, 84) + '</div>' +
      '<div class="wbot"><button class="wme" data-go="play" title="Cambiar de guerrero"><span class="wpt">' + this.pic(sel, 96, 96) + '</span>' +
      '<span class="wmt"><small>Tu guerrero</small><b>' + nice(sel.name) + '</b><em><u>✓ Seleccionado</u>' + nice(d.name) + '</em></span><span class="wchg">' + WI.swap + 'Cambiar</span></button>' +
      '<button class="wgo" data-start><i class="wgs" aria-hidden="true"></i><span class="dball"></span><span class="wgt"><b>¡A luchar!</b><small>' + nice(sel.name) + ' · ' + nice(d.name) + '</small></span></button>' +
      '<p class="whint">Toca un lugar del mapa para viajar hasta él</p></div></div>';
    if (this.mfx) this.mfx.preload();
  }

  /* ---------- Modo Leyenda: biblioteca de libros (sagas) y cada libro con sus capítulos ---------- */
  /** Retrato de un personaje para el Modo Leyenda (canvas cuadrado; la forma puede ser otra hoja) */
  storyPic(c, sheet, w) { if (c && !sheet && !c.portrait) sheet = c.forms && c.forms[0].sheet; return c ? '<canvas width="' + (w || 96) + '" height="' + (w || 96) + '" data-sheet="' + (sheet || c.portrait.sheet) + '" data-frame="' + (sheet ? 0 : c.portrait.frame) + '"></canvas>' : ''; }   // (luchadores de Z Legends 3 sin retrato: su hoja)
  /** Retrato de un rival: luchador (hoja de su forma) o jefe (su fila de la hoja de jefes) */
  bossPic(B, w) {
    if (!B) return '';
    if (B.fighter) return this.storyPic(charById(B.fighter), B.sheet, w);
    const s = this.sheets && this.sheets[B.sheet];
    return s ? '<canvas width="' + (w || 96) + '" height="' + (w || 96) + '" data-sheet="' + B.sheet + '" data-frame="' + ((B.rows ? B.rows[0] : B.row) * s.cols) + '"></canvas>' : '';
  }
  drawPics(el) { for (const cv of el.querySelectorAll('canvas[data-sheet]')) this.drawFrame(cv, cv.dataset.sheet, +cv.dataset.frame, +(cv.dataset.tint || 0)); }
  starsHtml(n, max) { let h = ''; for (let i = 0; i < (max || 3); i++) h += '<i class="' + (i < n ? 'on' : '') + '">★</i>'; return h; }
  renderLegend() {
    if (this.book != null && BOOKS[this.book] && bookOpen(this.book)) return this.renderBook(BOOKS[this.book]);
    this.book = null;
    const all = STORY_CHAPTERS.length, st = BOOKS.reduce((s, B) => s + bookStars(B.idx), 0);
    this.hdr = { t: 'Modo Leyenda', s: storyDone() + ' de ' + BOOKS.length + ' libros · ★ ' + st + ' / ' + all * 3, c: 'c-pur' };
    const covers = BOOKS.map((B, i) => {
      const open = bookOpen(i), done = bookDone(i), n = B.chapters.length, nd = B.chapters.filter(chapDone).length, s = bookStars(i);
      return '<button class="bk' + (open ? '' : ' lk') + (done ? ' dn' : '') + '" data-book="' + i + '" style="--b1:' + B.col + ';--b2:' + B.col2 + '"' + (open ? '' : ' disabled') + '>' +
        '<span class="bkn">Libro ' + (i + 1) + '</span>' +
        '<span class="bkart"><span class="bkh">' + this.storyPic(charById(B.cover[0])) + '</span><span class="bkv">' + this.storyPic(charById(B.cover[1])) + '</span></span>' +
        '<span class="bkt"><b>' + nice(B.name) + '</b><small>' + B.sub + '</small></span>' +
        '<span class="bkp"><i style="width:' + (nd / n * 100) + '%"></i></span>' +
        '<span class="bkf"><span>' + nd + '/' + n + ' capítulos</span><span class="bks">★ ' + s + '/' + n * 3 + '</span></span>' +
        (done ? '<span class="bkr">Completado</span>' : '') + (open ? '' : '<span class="bkl">🔒<small>Completa el libro ' + i + '</small></span>') + '</button>';
    }).join('');
    this.el.menuBody.innerHTML = '<div class="lib"><div class="shelf">' + covers + '</div></div>';
  }
  /** Un libro abierto: portada, premio y capítulos a la izquierda; el capítulo elegido a la derecha con su «VS» */
  renderBook(B) {
    const n = B.chapters.length, nd = B.chapters.filter(chapDone).length;
    if (this.lchap == null || !B.chapters[this.lchap] || !chapOpen(B.chapters[this.lchap])) {
      const k = B.chapters.findIndex((C) => chapOpen(C) && !chapDone(C)); this.lchap = k < 0 ? 0 : k;
    }
    const C = B.chapters[this.lchap], hero = charById(C.ch), boss = chapBoss(C), sv = chapSave(C), mask = sv ? sv.mask || 0 : 0, prize = charById(B.prize);
    const dark = (hx) => '#' + hx.slice(1).match(/../g).map((x) => Math.round(parseInt(x, 16) * 0.62).toString(16).padStart(2, '0')).join('');
    this.hdr = { t: nice(B.name), s: B.sub, c: '', st: '--bg:linear-gradient(100deg,' + B.col + ',' + B.col2 + ');--be:' + dark(B.col), back: 'data-book="-1"' };
    const GI = { kills: '☠', survive: '⏱', balls: '<span class="dball"></span>', hunt: '◎', level: '⬆', tourney: '♛', boss: '⚔', hold: '⏱' };
    const rows = B.chapters.map((X, j) => {
      const o = chapOpen(X), d = chapDone(X);
      return '<button class="chr' + (j === this.lchap ? ' on' : '') + (d ? ' dn' : '') + (o ? '' : ' lk') + '" data-lchap="' + j + '"' + (o ? '' : ' disabled') + '><em>' + (d ? '✓' : j + 1) + '</em>' +
        '<span class="chp">' + (o ? this.storyPic(charById(X.ch), null, 72) : '🔒') + '</span><span class="cht"><b>' + (o ? X.name : '???') + '</b><small>' + (o ? GI[X.goal.type] + ' ' + X.goal.text : 'Completa el capítulo anterior') + '</small></span>' +
        '<span class="chs">' + this.starsHtml(chapStars(X)) + '</span></button>';
    }).join('');
    const vsR = boss ? this.bossPic(boss, 160) : '<u class="vsh">' + GI[C.goal.type] + '</u>';
    const vsRn = boss ? nice(boss.name) : { kills: 'La horda', survive: 'Supervivencia', balls: 'Las esferas', hunt: 'Cacería', level: 'Entrenamiento', tourney: 'El torneo' }[C.goal.type];
    const conds = starTexts(C).map((t, i) => '<div class="' + (mask & (1 << i) ? 'ok' : '') + '"><i>★</i>' + t + '</div>').join('');
    this.el.menuBody.innerHTML = '<div class="bv" style="--b1:' + B.col + ';--b2:' + B.col2 + '">' +
      '<div class="pnl bvl"><div class="bvh"><span class="bkart"><span class="bkh">' + this.storyPic(charById(B.cover[0])) + '</span><span class="bkv">' + this.storyPic(charById(B.cover[1])) + '</span></span>' +
        '<div class="bvi"><span class="k2">Libro ' + (B.idx + 1) + ' de ' + BOOKS.length + '</span><b>' + nd + ' / ' + n + ' capítulos</b><span class="bkp"><i style="width:' + (nd / n * 100) + '%"></i></span><span class="bks">★ ' + bookStars(B.idx) + ' / ' + n * 3 + '</span></div></div>' +
        '<p class="bvd">' + B.desc + '</p>' +
        '<div class="bvz"><span class="bzp">' + this.storyPic(prize, null, 72) + '</span><div><span class="k2">Premio del libro</span><b>' + (bookDone(B.idx) ? '✓ Conseguido' : 'Desbloquea a ' + nice(prize.name)) + '</b><small>' + (Save.d.unlocked.includes(prize.id) && !bookDone(B.idx) ? 'Ya lo tienes: te darán 1500 monedas' : 'Completa todos los capítulos') + '</small></div></div>' +
        '<div class="chl">' + rows + '</div></div>' +
      '<div class="pnl bvr"><div class="vs"><div class="vsl">' + this.storyPic(hero, null, 160) + '<b>' + nice(hero.name) + '</b></div><div class="vsx">VS</div><div class="vsr">' + vsR + '<b>' + vsRn + '</b></div></div>' +
        '<div class="cdt"><span class="k2">Capítulo ' + (C.idx + 1) + ' de ' + n + ' · ' + nice(STAGES[C.stage].name) + '</span><h2>' + C.name + '</h2><p>' + C.story + '</p>' +
        '<div class="cch"><span class="chip p">' + GI[C.goal.type] + ' ' + C.goal.text + '</span>' + (C.lvl > 1 ? '<span class="chip b">Empiezas en NV ' + C.lvl + '</span>' : '') + '<span class="chip y"><span class="coin"></span> ' + (sv ? 'Completado' : '+' + C.reward) + '</span>' + (Save.d.unlocked.includes(hero.id) ? '' : '<span class="chip o">Solo en este capítulo</span>') + '</div>' +
        '<div class="cst">' + conds + '</div>' +
        '<div class="cgo"><button class="go" data-start="chap:' + C.id + '"><span class="dball"></span>' + (sv ? 'Volver a jugar' : 'Jugar capítulo') + '</button><span>' + (sv && sv.best ? 'Mejor tiempo ' + fmtTime(sv.best) : '+50 monedas por cada estrella nueva') + '</span></div></div></div></div>';
  }
  /* ---------- Historia del Versus: el mismo aspecto que el Modo Leyenda (versus/story.js tiene los datos) ----------
     Cada saga es un libro; dentro, sus capítulos y el cara a cara. Al jugar, el combate se abre en el Versus. */
  vsSagaCols(S) {
    const L = VS_STORY_LOOK[S.id] || {}, c1 = L.c1 || '#ffb347';
    const lite = '#' + c1.slice(1).match(/../g).map((x) => Math.round(parseInt(x, 16) + (255 - parseInt(x, 16)) * 0.35).toString(16).padStart(2, '0')).join('');
    return { L, b1: c1, b2: lite };
  }
  /** Héroe y villano de la portada: el primer luchador de la saga y el último rival */
  vsSagaCover(S) { return this.storyPic(vsCharById(S.ch[0].p[0])) + '|' + this.storyPic(vsCharById(S.ch[S.ch.length - 1].r[0])); }
  vsSagaArt(S) { const [h, v] = this.vsSagaCover(S).split('|'); return '<span class="bkart"><span class="bkh">' + h + '</span><span class="bkv">' + v + '</span></span>'; }
  renderVsLegend() {
    const D = VsStoryData;
    if (this.vbook != null && VS_STORY[this.vbook] && D.open(this.vbook, 0)) return this.renderVsBook(this.vbook);
    this.vbook = null;
    const done = VS_STORY.filter((S, i) => D.sagaDone(i)).length;
    this.hdr = { t: 'Historia del Versus', s: done + ' de ' + VS_STORY.length + ' libros · ★ ' + D.total() + ' / ' + D.list().length * 3, c: 'c-pur', k: '物', back: 'data-vsback' };
    const covers = VS_STORY.map((S, i) => {
      const { L, b1, b2 } = this.vsSagaCols(S), open = D.open(i, 0), dn = D.sagaDone(i), n = S.ch.length, nd = S.ch.filter((C, j) => D.stars(i, j) > 0).length, s = S.ch.reduce((a, C, j) => a + D.stars(i, j), 0);
      return '<button class="bk' + (open ? '' : ' lk') + (dn ? ' dn' : '') + '" data-vbook="' + i + '" style="--b1:' + b1 + ';--b2:' + b2 + '"' + (open ? '' : ' disabled') + '>' +
        '<span class="bkn">Libro ' + (i + 1) + '</span>' + this.vsSagaArt(S) +
        '<span class="bkt"><b>' + S.t + '</b><small>' + (L.n ? L.kj + ' · ' + n + ' combates' : n + ' combates') + '</small></span>' +
        '<span class="bkp"><i style="width:' + (nd / n * 100) + '%"></i></span>' +
        '<span class="bkf"><span>' + nd + '/' + n + ' capítulos</span><span class="bks">★ ' + s + '/' + n * 3 + '</span></span>' +
        (dn ? '<span class="bkr">Completado</span>' : '') + (open ? '' : '<span class="bkl">🔒<small>Completa el libro ' + i + '</small></span>') + '</button>';
    }).join('');
    this.el.menuBody.innerHTML = '<div class="lib"><div class="shelf">' + covers + '</div></div>';
  }
  /** Un libro (saga) abierto: portada, premio y capítulos a la izquierda; el capítulo elegido a la derecha con su «VS» */
  renderVsBook(si) {
    const D = VsStoryData, S = VS_STORY[si], { L, b1, b2 } = this.vsSagaCols(S), n = S.ch.length, nd = S.ch.filter((C, j) => D.stars(si, j) > 0).length, P = VS_STORY_PAY;
    if (this.vchap == null || !S.ch[this.vchap] || !D.open(si, this.vchap)) { const k = S.ch.findIndex((C, j) => D.open(si, j) && !D.stars(si, j)); this.vchap = k < 0 ? 0 : k; }
    const ci = this.vchap, C = S.ch[ci], st = D.stars(si, ci), key = D.key(si, ci);
    const pd = vsChain(vsCharById(C.p[0]), C.p[1])[0], rd = vsChain(vsCharById(C.r[0]), C.r[1])[0], hero = vsCharById(C.p[0]), riv = vsCharById(C.r[0]);
    const goal = (X) => X.goal === 'survive' ? '⏱ Resiste ' + X.sec + ' s ante ' + nice(vsCharById(X.r[0]).name) : '⚔ Gana a ' + nice(vsCharById(X.r[0]).name);
    const dark = (hx) => '#' + hx.slice(1).match(/../g).map((x) => Math.round(parseInt(x, 16) * 0.62).toString(16).padStart(2, '0')).join('');
    this.hdr = { t: S.t, s: L.d ? L.kj + ' · Historia del Versus' : 'Historia del Versus', c: '', k: '物', st: '--bg:linear-gradient(100deg,' + b1 + ',' + b2 + ');--be:' + dark(b1), back: 'data-vbook="-1"' };
    const rows = S.ch.map((X, j) => {
      const o = D.open(si, j), s2 = D.stars(si, j);
      return '<button class="chr' + (j === ci ? ' on' : '') + (s2 ? ' dn' : '') + (o ? '' : ' lk') + '" data-vchap="' + j + '"' + (o ? '' : ' disabled') + '><em>' + (s2 ? '✓' : j + 1) + '</em>' +
        '<span class="chp">' + (o ? this.storyPic(vsCharById(X.p[0]), vsChain(vsCharById(X.p[0]), X.p[1])[0].sheet, 72) : '🔒') + '</span><span class="cht"><b>' + (o ? X.t : '???') + '</b><small>' + (o ? goal(X) : 'Completa el capítulo anterior') + '</small></span>' +
        '<span class="chs">' + this.starsHtml(s2) + '</span></button>';
    }).join('');
    // Premio del libro: los guerreros que desbloquea y los cristales de la saga
    const U = (S.unlock || []).map(charById).filter(Boolean), sdn = D.sagaDone(si), has = U.length && U.every((c) => Save.d.unlocked.includes(c.id));
    const prize = '<div class="bvz"><span class="bzp">' + (U[0] ? this.storyPic(U[0], null, 72) : '') + '</span><div><span class="k2">Premio del libro</span><b>' +
      (sdn ? '✓ Conseguido' : U.length ? 'Desbloquea a ' + U.map((c) => nice(c.name)).join(' y ') : '+' + P.sagaCry + ' cristales') + '</b><small>' +
      (sdn ? 'Has completado la saga' : (has ? 'Ya los tienes · ' : '') + '+' + P.sagaCry + ' cristales al completar todos los capítulos') + '</small></div></div>';
    // Ficha del capítulo
    const intro = (C.pre || []).find((l) => l[0] === 'n') || (C.pre || [])[0], lvl = C.lvl < 0.7 ? 'Fácil' : C.lvl < 1.3 ? 'Normal' : C.lvl < 1.8 ? 'Difícil' : 'Muy difícil';
    const chips = ['<span class="chip p">' + goal(C) + '</span>', '<span class="chip b">Rival: ' + lvl + (C.hp > 1.05 ? ' · vida ×' + C.hp : '') + '</span>'];
    if (C.mid && C.mid.some((m) => m.tr)) chips.push('<span class="chip o">⚡ El rival se transforma</span>');
    if (C.mid && C.mid.some((m) => m.pt)) chips.push('<span class="chip o">✦ Te transformarás a mitad</span>');
    chips.push('<span class="chip y"><span class="coin"></span> ' + (st ? 'Completado' : '+' + P.first) + '</span>');
    if (!hero.zl && !Save.d.unlocked.includes(hero.id)) chips.push('<span class="chip o">Solo en este capítulo</span>');
    const B = C.bonus, ok = [st > 0, !!D.d().st[key + ':b'], !!D.d().st[key + ':h']];
    const conds = [C.goal === 'survive' ? 'Resiste ' + C.sec + ' segundos' : 'Gana el combate', B ? VS_STORY_BONUS[B.k](B.v) : 'Reto especial', 'Acaba con más de media vida']
      .map((t, i) => '<div class="' + (ok[i] ? 'ok' : '') + '"><i>★</i>' + t + '</div>').join('');
    const fm = (d, c) => d.form && d.form !== c.forms[0].name ? '<small class="vfm">' + nice(d.form) + '</small>' : '';
    this.el.menuBody.innerHTML = '<div class="bv" style="--b1:' + b1 + ';--b2:' + b2 + '">' +
      '<div class="pnl bvl"><div class="bvh">' + this.vsSagaArt(S) +
        '<div class="bvi"><span class="k2">Libro ' + (si + 1) + ' de ' + VS_STORY.length + '</span><b>' + nd + ' / ' + n + ' capítulos</b><span class="bkp"><i style="width:' + (nd / n * 100) + '%"></i></span><span class="bks">★ ' + S.ch.reduce((a, X, j) => a + D.stars(si, j), 0) + ' / ' + n * 3 + '</span></div></div>' +
        '<p class="bvd">' + (L.d || '') + '</p>' + prize +
        '<div class="chl">' + rows + '</div></div>' +
      '<div class="pnl bvr"><div class="vs"><div class="vsl">' + this.storyPic(hero, pd.sheet, 160) + '<b>' + nice(hero.name) + fm(pd, hero) + '</b></div><div class="vsx">VS</div><div class="vsr">' + this.storyPic(riv, rd.sheet, 160) + '<b>' + nice(riv.name) + fm(rd, riv) + '</b></div></div>' +
        '<div class="cdt"><span class="k2">Capítulo ' + (ci + 1) + ' de ' + n + ' · ' + ((VS_ARENAS[C.ar] || {}).name || 'Arena') + '</span><h2>' + C.t + '</h2><p>' + (intro ? intro[1] : '') + '</p>' +
        '<div class="cch">' + chips.join('') + '</div>' +
        '<div class="cst">' + conds + '</div>' +
        '<div class="cgo"><button class="go" data-vstory="' + si + ':' + ci + '"><span class="dball"></span>' + (st ? 'Volver a jugar' : 'Jugar capítulo') + '</button><span>' +
          (st ? '+' + P.starCry + ' cristales por cada estrella nueva' : 'Primera vez: +' + P.first + ' monedas y +' + P.firstCry + ' cristales') + '</span></div></div></div></div>';
  }
  /** Tarjeta del desafío diario: modificadores de hoy, tu mejor puntuación y botón para jugar */
  dailyCard() {
    const mods = dailyMods(), D = Save.d.day && Save.d.day.date === todayStr() ? Save.d.day : null, sel = charById(Save.d.sel);
    return '<div class="hcard"><h4>☀ Desafío diario · ' + todayStr().split('-').reverse().join('/') + '</h4>' +
      mods.map((m) => '<div class="mod"><i>' + m.icon + '</i><div><b>' + m.name + '</b><small>' + m.text + '</small></div></div>').join('') +
      '<p class="dim">Mapa del día, dificultad NORMAL. ' + (D ? 'Tu mejor marca hoy: <b>' + D.best.toLocaleString('es-ES') + '</b> (' + D.tries + ' intento' + (D.tries > 1 ? 's' : '') + ')' : 'Termínalo hoy: +300 monedas') + '</p>' +
      '<button class="start c-yel" data-start="daily" style="width:100%;margin-top:10px">Jugar con ' + nice(sel.name) + '</button></div>';
  }

  /** Créditos: autores de los sprites (pack «Dragon Ball Sagas») */
  renderCredits() {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    this.hdr = { t: 'Créditos', s: 'Gracias a quienes hicieron los sprites', c: 'c-pur' };
    this.el.menuBody.innerHTML = '<div class="pnl cpnl"><h4 class="sec">Sprites de personajes</h4><p class="dim" style="margin-bottom:12px">Sprites del pack «Dragon Ball Sagas», hechos por la comunidad. Gracias a sus autores:</p>' +
      '<div class="mod"><i>★</i><div><b>Pack de Sprites V3, V4 y V5</b><small>Guerreros y transformaciones del Altar de Shenron (Yamcha, Gohan niño, Ginyu, Dabura, Gohan del Futuro, Super Androide 35, Super 17, Vegetto SSJB3, Super Buu…). Goku Ultra Instinto, Super Baby y Vegetto Ego hechos por Black Vinas; Kamba SSJ4 editado por Black Vinas</small></div></div>' +
      '<div class="mod"><i>★</i><div><b>pixelfx · Patch y Hugo Duprez (MIT)</b><small>Efectos de pixel art: rayos que caen, críticos, esquiva, escudo de la Barrera de Ki, Transmisión Instantánea, portal de los jefes, curación, fuegos artificiales y el círculo y resplandor del Altar.</small></div></div>' +
      '<div class="mod"><i>★</i><div><b>threejs-game-skills · Majid Manzarpour (MIT)</b><small>Técnicas de «game feel»: temblor por trauma², golpe de FOV, squash &amp; stretch, vibración del mando y tono variado de los efectos.</small></div></div>' +
      '<div class="mod"><i>★</i><div><b>threejs-gamedev-template · SahilK-027 (Apache-2.0)</b><small>Idea del monitor de rendimiento (FPS, dibujos y triángulos).</small></div></div>' +
      '<div class="mod"><i>★</i><div><b>Z Legends 3 · Geneildo Santos</b><small>Sprites y animaciones de los luchadores y jefes, escenarios de fondo, paneles de cinemática de las Ultimates y voces. Uso con fines de aprendizaje y sin ánimo de lucro.</small></div></div>' +
      SPRITE_CREDITS.map((c) => '<div class="mod"><i>★</i><div><b>' + esc(c.author) + '</b><small>' + c.what.map(esc).join(' · ') + '</small></div></div>').join('') +
      '<h4 class="sec" style="margin-top:16px">Dragon Ball</h4><p class="dim">Dragon Ball es una obra de Akira Toriyama. Juego de fans sin ánimo de lucro.</p></div>';
  }

  /* ---------- Elige guerrero (como «La Liga»): ficha a la izquierda y lista a la derecha ---------- */
  renderPlay() {
    const v = charById(this.view), owned = Save.d.unlocked.includes(v.id), d = Save.d.diff;
    const real = CHARACTERS.filter((c) => !c.soon), own = real.filter((c) => Save.d.unlocked.includes(c.id)).length;
    this.hdr = { t: 'Elige guerrero', s: own + ' de ' + real.length + ' desbloqueados', c: '' };
    const COL = { f: '#ff7a2a', k: '#3f7cf5', e: '#22b86f' };
    // Tira de guerreros (con filtro), abajo
    const ct = this.ctab || 'all';
    let grid = '';
    for (const c of CHARACTERS) {
      const has = Save.d.unlocked.includes(c.id);
      if ((ct === 'own' && !has) || (ct === 'lock' && (has || c.soon))) continue;
      const cls = 'ch' + (Save.d.sel === c.id ? ' sel' : '') + (has ? '' : ' locked') + (c.soon ? ' soon' : '') + (this.view === c.id ? ' view' : '');
      grid += '<div class="' + cls + '" data-ch="' + c.id + '" style="--cc:' + COL[this.charType(c)] + '" title="' + nice(c.name) + '">' + (c.portrait ? this.pic(c) : '<div class="qm">?</div>') +
        (c.soon ? '<span class="lk">PRONTO</span>' : has ? '' : '<span class="lk">🔒 ' + (c.summon ? 'Altar' : c.req ? 'Reto' : c.cost) + '</span>') + '<b>' + nice(c.name) + '</b></div>';
    }
    const strip = '<div class="cbot"><div class="seg dk">' + this.segTabs([['all', 'Todos'], ['own', 'Tuyos'], ['lock', 'Por desbloquear']], ct, 'ctab') + '</div>' +
      '<span class="ccount">' + own + ' / ' + real.length + '</span><div class="cstrip">' + (grid || '<p class="dim">No hay guerreros en esta lista.</p>') + '</div></div>';
    const stage = '<canvas id="cselStage" tabindex="0" aria-label="Guerrero en la peana: arrastra o usa las flechas para girarlo"></canvas>';
    if (v.soon) {
      this.el.menuBody.innerHTML = '<div class="csel"><div class="cmain">' + stage + '<div class="cside cl"><span class="k2">' + v.role + '</span><h3 class="cname">' + nice(v.name) + '</h3><p class="dim">Este guerrero llegará en una próxima actualización.</p></div>' +
        '<div class="cstage"></div><div class="cside cr"></div></div>' + strip + '</div>';
      return;
    }
    const t = this.charType(v), hex = (n) => '#' + (n || 0xffd84a).toString(16).padStart(6, '0'), best = Save.d.best[v.id], idx = real.indexOf(v) + 1;
    const bar = (n, val, max, cls, pt) => '<div class="sb' + (cls ? ' ' + cls : '') + '" data-pt="' + pt + '"><span>' + n + '</span><div><i style="width:' + Math.min(100, (val / max) * 100) + '%"></i></div><b>' + val + '</b></div>';
    const chip = (id) => WEAPONS[id].cat === 'fis' ? '<span class="tcat tf">✊ FÍS</span>' : '<span class="tcat tk">✺ KI</span>';
    const techs = v.unique.filter((id) => id !== v.start[0]).concat(Object.keys(WEAPONS).filter((id) => WEAPONS[id].shop && !WEAPONS[id].unique)).filter((id) => !WEAPONS[id].unique || WEAPONS[id].unique === v.id);
    // transformaciones: cada una se puede ver en la peana
    const evo = v.forms.map((f, i) => (i ? '<div class="ar">NV ' + f.lvl + '<i>›</i></div>' : '') + '<button class="ev" data-csform="' + i + '" style="--ec:' + hex(f.ki) + '" title="Ver ' + nice(f.name) + '"><div class="eci"><canvas width="72" height="72" data-sheet="' + f.sheet + '" data-frame="0"></canvas></div><small>' + nice(f.name) + '</small></button>').join('');
    const fF = Math.round(v.atkF * 100), fK = Math.round(v.atkK * 100);
    const typs = (fF >= fK ? ['f', 'k'] : ['k', 'f']).map((x) => '<span class="typ ' + x + '">' + (x === 'f' ? 'Físico' : 'Ki') + '<small>' + (x === 'f' ? fF : fK) + '</small></span>').join('') + (t === 'e' ? '<span class="typ e">Equilibrado</span>' : '');
    const diffs = DIFFS.map((x) => '<button class="dbtn' + (x.id === d ? ' on' : '') + '" style="--c:' + x.color + '" data-diff="' + x.id + '" title="x' + x.coins + ' monedas · +' + x.reward + ' al ganar">' + nice(x.name) + '</button>').join('');
    const W0 = WEAPONS[v.start[0]];
    const state = '<span class="chip ' + (Save.d.sel === v.id ? 'g' : owned ? 'd' : 'y') + '">' + (Save.d.sel === v.id ? 'Equipado' : owned ? 'Desbloqueado' : 'Bloqueado') + '</span>';
    const left = '<div class="cside cl"><div class="cid"><span class="cnum">#' + String(idx).padStart(2, '0') + '</span><span class="crole">' + v.role + '</span>' + state + '</div>' +
      '<h3 class="cname">' + nice(v.name) + '</h3><div class="typs">' + typs + '</div>' +
      '<div class="cbox"><span class="k2">Estadísticas</span>' + bar('Vida', v.hp, 160, '', 'chest') + bar('Ki', v.ki, 160, '', 'head') + bar('Velocidad', Math.round(v.spd * 100), 150, '', 'feet') + bar('Atq. físico', fF, 140, 'sf', 'fist') + bar('Atq. ki', fK, 140, 'sk', 'hand') + '</div>' +
      '<div class="cbox cdf"><span class="k2">Dificultad</span><div class="dfs">' + diffs + '</div></div></div>';
    const act = owned ? '<button class="pill" data-start="practice">' + iconHtml('power') + 'Entrenar</button><button class="pill" data-start="daily">☀ Diario</button><button class="go" data-start><span class="dball"></span>¡A luchar!<small>ENTER</small></button>'
      : v.summon ? '<div class="reqb"><span class="k2">Guerrero del Altar de Shenron</span><b>Consíguelo invocando con Cristales del Dragón (' + GRARE[gformById(v.id).r].name + ')</b></div><button class="buy c-grn" data-place="altar">Ir al altar</button>'
      : v.req ? (() => { const P = reqProgress(v), ok = P[0] >= P[1];           // personaje de reto: barra de progreso o botón de reclamar
          return '<div class="reqb"><span class="k2">Reto para desbloquearlo</span><b>' + v.req.text + '</b><div class="mb"><i style="width:' + (P[0] / P[1] * 100) + '%"></i><em>' + fmtK(P[0]) + ' / ' + fmtK(P[1]) + '</em></div></div>' +
            '<button class="buy c-grn" data-claimch="' + v.id + '"' + (ok ? '' : ' disabled') + '>' + (ok ? '¡Reclamar!' : 'Reto pendiente') + '</button>'; })()
      : '<button class="buy c-yel" data-buy="' + v.id + '"' + (Save.d.zeni < v.cost ? ' disabled' : '') + '>Desbloquear · <span class="coin"></span> ' + v.cost.toLocaleString('es-ES') + '</button>';
    const ACTS = '<div class="lact cact">' + act + '</div>';
    const kv = (k, val, pt) => '<div class="kv"' + (pt ? ' data-pt="' + pt + '"' : '') + '><span>' + k + '</span><b>' + val + '</b></div>';
    const right = '<div class="cside cr"><div class="cbox cpas" data-pt="head"><span class="k2">Pasiva</span><b>' + v.passive.name + '</b><p>' + v.passive.desc + '</p></div>' +
      (v.ult ? '<div class="cbox cpas" data-pt="core"><span class="k2">' + (v.ult.icon || '') + ' Ultimate [Q]</span><b>' + nice(v.ult.name) + '</b></div>' : '') +
      '<div class="cbox">' + kv('Ataque básico', W0.name, 'fist') + kv('Técnicas', techs.length) + kv('Transformaciones', v.forms.length - 1) +
        kv('Mejor partida', best ? fmtTime(best.time) + ' · ' + best.kills + ' bajas' : '—') + kv('Récord', best ? 'NV ' + best.level : owned ? 'Sin jugar' : '—') + kv('Maestría', Mastery.pips(v.id)) + '</div>' +
      '<button class="cfbtn" data-csfull>Ficha completa<small>técnicas, fusiones y transformaciones</small></button></div>';
    // centro: peana (el lienzo va detrás de todo para unir los paneles con el guerrero), animaciones y transformaciones
    const center = '<div class="cmid"><div class="cstage"><span class="chint">⟲ Arrastra para girar</span></div>' +
      '<div class="canim">' + CharStage.ANIMS.map(([k, n]) => '<button data-csanim="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div class="cforms"><span class="k2">Transformaciones · <em class="cfname"></em></span><div class="evo">' + evo + '</div></div></div>';
    // ficha completa (se abre encima)
    const full = '<div class="cfull"><button class="cfx" data-csfull aria-label="Cerrar">✕</button><h3 class="cname">' + nice(v.name) + '</h3>' +
      '<div class="lsec"><span class="k2">Pasiva · ' + v.passive.name + '</span><p>' + v.passive.desc + '</p></div>' +
      (v.ult ? '<div class="lsec"><span class="k2">' + (v.ult.icon || '') + ' Ultimate [Q] · ' + v.ult.name + '</span><p>Se carga derrotando enemigos. ' + ULT_DESC[v.ult.type || 'rift'] + ' Cuesta un ' + Math.round(ULT_KI * 100) + '% del Ki máximo.' + (v.ult.debuff ? '<br><span class="trb">✖ Después: ' + v.ult.debuff.name.toLowerCase() + ', ' + v.ult.debuff.text + '.</span>' : '') + '</p></div>' : '') +
      '<div class="lsec"><span class="k2">Ataque básico</span><div class="tli"><p><i>' + W0.icon + '</i><span><b>' + W0.name + '</b> ' + chip(v.start[0]) + '<br>' + W0.lv[0] + '</span></p></div></div>' +
      '<div class="lsec"><span class="k2">Técnicas (al subir de nivel)</span><div class="tli">' + techs.map((id) => { const W = WEAPONS[id], lock = W.shop && !Save.d.techs.includes(id); return '<p class="' + (lock ? 'lockt' : '') + '"><i>' + W.icon + '</i><span><b>' + W.name + '</b> ' + chip(id) + '<br>NV ' + (W.minLv || 2) + (lock ? ' · 🔒 en la tienda' : '') + '</span></p>'; }).join('') + '</div></div>' +
      '<div class="lsec"><span class="k2">Fusiones (las dos técnicas al nivel 5)</span><div class="tli">' + fusionsFor(v.id).map((f) => { const F = WEAPONS[f], lock = F.fusion.some((x) => !techOwned(x)); return '<p class="' + (lock ? 'lockt' : '') + '"><i>⚭</i><span><b>' + F.name + '</b><br>' + F.fusion.map((x) => WEAPONS[x].name).join(' + ') + (lock ? ' · 🔒 requiere técnica de la tienda' : '') + (F.down ? ' · <span class="trb">✖ ' + F.down.text + '</span>' : '') + '</span></p>'; }).join('') + '</div></div>' +
      '<div class="lsec"><span class="k2">Transformaciones</span><div class="forms ftl">' + v.forms.map((f, i) => { const T = traitOf(v, i); return '<span>' + nice(f.name) + ' <em>NV ' + f.lvl + '</em>' + (T ? '<small class="trg">✚ ' + T.good + '</small><small class="trb">✖ ' + T.bad + '</small>' : '') + '</span>'; }).join('') + '</div></div></div>';
    this.el.menuBody.innerHTML = '<div class="csel"><div class="cmain">' + stage + left + center + right + full + '</div>' + strip.replace('<div class="cstrip">', ACTS + '<div class="cstrip">') + '</div>';
  }

  /* ---------- Tienda: mejoras permanentes, objetos y técnicas ---------- */
  renderShopScreen() {
    this.hdr = { t: 'Tienda', s: 'Gasta tus monedas entre partidas', c: 'c-grn', tabs: this.segTabs([['upgrades', 'Mejoras'], ['items', 'Objetos'], ['techs', 'Técnicas']], this.tab, 'tab') };
    this.el.menuBody.innerHTML = this.tab === 'items' ? this.htmlItems() : this.tab === 'techs' ? this.htmlTechs() : this.htmlUpgrades();
  }
  price(n) { return '<span class="coin"></span> ' + n.toLocaleString('es-ES'); }
  htmlUpgrades() {
    let h = '<div class="shop"><div class="item info" style="grid-column:1/-1"><div><b>Mejoras permanentes</b><p>Se aplican solas al personaje al empezar cada partida.</p></div></div>';
    for (const l of LAB) {
      const lvl = Save.lab(l.id), maxed = lvl >= l.max, cost = labCost(l, lvl);
      let pips = ''; for (let k = 0; k < l.max; k++) pips += '<u class="' + (k < lvl ? 'on' : '') + '"></u>';
      h += '<div class="item"><div><b>' + l.name + '</b><p>' + l.desc + '</p><div class="pips" style="justify-content:flex-start">' + pips + '</div></div>' +
        '<button class="c-grn" data-lab="' + l.id + '"' + (maxed || Save.d.zeni < cost ? ' disabled' : '') + '>' + (maxed ? 'Máximo' : this.price(cost)) + '</button></div>';
    }
    return h + '</div>';
  }
  htmlItems() {
    let h = '<div class="shop"><div class="item info" style="grid-column:1/-1"><div><b>Objetos de las cápsulas</b><p>Las cápsulas del mapa dan un objeto aleatorio que dura solo esa partida. Aquí desbloqueas cuáles pueden tocarte: los más raros solo aparecen si los compras.</p></div></div>';
    for (let r = 0; r < 6; r++) {
      for (const it of ITEMS) {
        if (it.rarity !== r) continue;
        const rar = RARITIES[r], own = itemAvailable(it);
        h += '<div class="item" style="box-shadow:inset 5px 0 0 ' + rar.color + ',var(--sh)"><div class="ic" style="color:' + rar.color + ';box-shadow:inset 0 0 0 3px ' + rar.color + '">' + it.icon + '</div><div><span class="chip" style="background:' + rar.color + ';color:#141826">' + nice(rar.name) + '</span><br><b>' + it.name + '</b><p>' + it.text + '</p></div>' +
          (own ? '<button disabled>' + (rar.cost ? 'Tuyo' : 'Disponible') + '</button>' : '<button class="c-grn" data-item="' + it.id + '"' + (Save.d.zeni < rar.cost ? ' disabled' : '') + '>' + this.price(rar.cost) + '</button>') + '</div>';
      }
    }
    return h + '</div>';
  }
  htmlTechs() {
    let h = '<div class="shop"><div class="item info" style="grid-column:1/-1"><div><b>Técnicas de Dragon Ball</b><p>Una vez compradas, pueden aparecer como carta al subir de nivel (a partir de su nivel mínimo). Las exclusivas solo salen con su personaje.</p></div></div>';
    // Técnicas propias de cada personaje: no se compran, vienen incluidas
    for (const c of CHARACTERS) for (const id of c.unique || []) {               // los personajes «próximamente» no tienen técnicas
      const W = WEAPONS[id];
      if (!W || W.shop || W.fusion || id === (c.start || [])[0]) continue;
      h += '<div class="item"><div class="ic" style="color:#' + W.color.toString(16).padStart(6, '0') + '">' + W.icon + '</div><div><span class="chip p">' + nice(c.name) + ' · NV ' + (W.minLv || 2) + '</span><br><b>' + W.name + '</b><p>' + W.lv[0] + ' Sale seguro la primera vez que llegas a su nivel.</p></div><button disabled>Incluida</button></div>';
    }
    for (const id in WEAPONS) {
      const W = WEAPONS[id];
      if (!W.shop) continue;
      const own = Save.d.techs.includes(id), who = W.unique ? nice(charById(W.unique).name) : 'Todos';
      h += '<div class="item"><div class="ic" style="color:#' + W.color.toString(16).padStart(6, '0') + '">' + W.icon + '</div><div><span class="chip b">' + who + ' · NV ' + W.minLv + '</span><br><b>' + W.name + '</b><p>' + W.lv[0] + '</p></div>' +
        (own ? '<button disabled>Comprada</button>' : '<button class="c-grn" data-tech="' + id + '"' + (Save.d.zeni < W.shop ? ' disabled' : '') + '>' + this.price(W.shop) + '</button>') + '</div>';
    }
    return h + '</div>';
  }

  /* ---------- Opciones: volumen ---------- */
  renderOptions() {
    this.hdr = { t: 'Opciones', s: 'Sonido, gráficos y copia de seguridad', c: 'c-blu' };
    const v = Save.d.vol || { mus: 0.5, sfx: 0.75 }, O = Save.d.opt, sl = (k, name, val) => '<div class="item opt"><div><b>' + name + '</b><input type="range" min="0" max="100" value="' + Math.round(val * 100) + '" data-vol="' + k + '"></div><b>' + Math.round(val * 100) + '%</b></div>';
    const qb = [['auto', 'Auto'], ['high', 'Alta'], ['medium', 'Media'], ['low', 'Baja']].map((q) => '<button class="qb' + (O.quality === q[0] ? ' on' : '') + '" data-q="' + q[0] + '">' + q[1] + '</button>').join('');
    const pr = this.game && this.game.perf ? this.game.perf.pr : 1;
    this.el.menuBody.innerHTML = '<div class="shop">' +
      '<div class="item opt wide"><div><b>Idioma · Language</b><div class="qbs">' + [['es', 'Español'], ['en', 'English']].map((q) => '<button class="qb' + ((O.lang || I18N.lang) === q[0] ? ' on' : '') + '" data-lang="' + q[0] + '">' + q[1] + '</button>').join('') + '</div></div></div>' +
      sl('mus', 'Música', v.mus) + sl('sfx', 'Efectos de sonido', v.sfx) +
      '<div class="item opt wide"><div><b>Calidad gráfica</b><div class="qbs">' + qb + '</div><p>AUTO ajusta la resolución sola para mantener 60 FPS y quita las sombras si hace falta. BAJA: sin sombras, menos partículas y sin suavizado de bordes (este último, al recargar la página). Resolución actual: x' + pr.toFixed(2) + '</p></div></div>' +
      '<div class="item opt wide"><div><b>Teclas</b><p>' + (this.bindWait ? 'Pulsa la tecla nueva para «' + BIND_ACTS.find((x) => x[0] === this.bindWait)[1] + '». ESC para cancelar.' : 'Toca una acción y pulsa la tecla que quieras. Si esa tecla ya era de otra acción, se intercambian. Las flechas también mueven siempre.') + (this.bindMsg ? ' <span class="omsg">' + this.bindMsg + '</span>' : '') + '</p>' +
      '<div class="kgrid">' + BIND_ACTS.map((x) => '<button class="kbtn' + (this.bindWait === x[0] ? ' on' : '') + '" data-bind="' + x[0] + '"><span>' + x[1] + '</span><kbd>' + (this.bindWait === x[0] ? '…' : Binds.label(x[0])) + '</kbd></button>').join('') + '</div>' +
      '<div class="qbs"><button class="qb" data-bindreset' + (Binds.changed() ? '' : ' disabled') + '>Restablecer teclas</button></div></div></div>' +
      '<div class="item opt wide"><div><b>Filtro para daltonismo</b><div class="qbs">' + [['off', 'Desactivado'], ['deut', 'Deuteranopía (verde)'], ['prot', 'Protanopía (rojo)'], ['trit', 'Tritanopía (azul)']].map((q) => '<button class="qb' + ((O.cb || 'off') === q[0] ? ' on' : '') + '" data-cb="' + q[0] + '">' + q[1] + '</button>').join('') + '</div>' +
      '<p>Corrige los colores de toda la pantalla (partida y menús) para separar mejor los tonos que se confunden: rarezas, enemigos en el radar, barras y avisos. Puede costar algo de rendimiento en móviles modestos.</p></div></div>' +
      '<div class="item opt"><div><b>Cargar ki con un toque</b><p>Pulsa la tecla una vez para empezar a cargar y otra para parar, sin tener que mantenerla.</p></div><button class="tgl' + (O.chargeToggle ? ' on' : '') + '" data-chtg>' + (O.chargeToggle ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Contraste alto</b><p>Fondo opaco y letra más grande en la ficha, los datos de la partida, las habilidades y los consejos.</p></div><button class="tgl' + (O.hc ? ' on' : '') + '" data-hc>' + (O.hc ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Reducir destellos</b><p>Quita los fogonazos blancos/negros y los negativos de los impact frames.</p></div><button class="tgl' + (O.flash ? ' on' : '') + '" data-flash>' + (O.flash ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Efectos de Z Legends 3</b><p>Ráfagas, rayos, explosiones, impactos y llamas de aura con el pixel art de Z Legends 3. Desactívalo para volver a los efectos de siempre.</p></div><button class="tgl' + (O.z3fx !== false ? ' on' : '') + '" data-z3fx>' + (O.z3fx !== false ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Consejos</b><p>Un consejo corto la primera vez que pasa algo: tu primer jefe, la Ultimate lista, un enemigo nuevo… No pausa el juego.</p></div><button class="tgl' + (O.tips !== false ? ' on' : '') + '" data-tips>' + (O.tips !== false ? 'Activado' : 'Desactivado') + '</button><button class="qb" data-tipsreset>Ver otra vez</button></div>' +
      '<div class="item opt"><div><b>Mostrar FPS</b><p>Contador de rendimiento en la esquina: FPS, milisegundos por cuadro, dibujos y triángulos. Útil para ver cómo va el juego en tu PC o móvil.</p></div><button class="tgl' + (O.fps ? ' on' : '') + '" data-fps>' + (O.fps ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt wide"><div><b>Distancia de la cámara</b>' + (this.game ? this.game.camHtml() : '') + '<p>Aleja la cámara para ver más mapa a tu alrededor (en el ordenador también con la rueda del ratón). También se cambia desde la pausa.</p></div></div>' +
      '<div class="item opt wide"><div><b>Tamaño del texto</b><div class="qbs">' + [[0.9, '90 %'], [1, '100 %'], [1.15, '115 %'], [1.3, '130 %']].map((q) => '<button class="qb' + ((O.tz || 1) === q[0] ? ' on' : '') + '" data-tz="' + q[0] + '">' + q[1] + '</button>').join('') + '</div>' +
      '<p>Agranda o achica los menús y los datos de la partida de Supervivencia. Los carteles grandes y el Versus ya se ajustan solos al tamaño de la pantalla.</p></div></div>' +
      '<div class="item opt"><div><b>Sensibilidad de la cámara</b><input type="range" min="30" max="200" value="' + Math.round((O.cam || 1) * 100) + '" data-cams></div><b>' + Math.round((O.cam || 1) * 100) + '%</b></div>' +
      '<div class="item opt"><div><b>Invertir el eje vertical</b><p>Al subir el ratón, el stick derecho o el dedo, la cámara baja (y al revés).</p></div><button class="tgl' + (O.invY ? ' on' : '') + '" data-invy>' + (O.invY ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Avisos sin parpadeo</b><p>Los avisos (ki bajo, jefe a punto de transformarse, vida baja en el Versus…) se quedan fijos en su color en vez de parpadear.</p></div><button class="tgl' + (O.noblink ? ' on' : '') + '" data-noblink>' + (O.noblink ? 'Activado' : 'Desactivado') + '</button></div>' +
      '<div class="item opt"><div><b>Temblor de pantalla</b><input type="range" min="0" max="100" value="' + Math.round(O.shake * 100) + '" data-shake></div><b>' + Math.round(O.shake * 100) + '%</b></div>' +
      '<div class="item opt wide"><div><b>Copia de seguridad</b><p>Exporta tu progreso (se descarga un archivo y se copia el texto) o importa una copia pegando el texto o eligiendo el archivo.</p>' +
      '<textarea id="saveTxt" spellcheck="false" placeholder="Aquí aparecerá el texto de la copia, o pega aquí una copia para importarla"></textarea>' +
      '<div class="qbs"><button class="qb" data-exp>Exportar</button><button class="qb" data-imp>Importar' + (this.impArmed ? ' (confirmar)' : '') + '</button><button class="qb" data-impfile>Elegir archivo…</button><input type="file" id="impFile" accept=".json,.txt,application/json" style="display:none"></div>' +
      (this.optMsg ? '<p class="omsg">' + this.optMsg + '</p>' : '') + '</div></div>' +
      '<div class="item info wide"><div><b>Controles</b><p>TECLADO: ' + ['up', 'left', 'down', 'right'].map((k) => Binds.label(k)).join(' ') + ' mover · ' + Binds.label('dash') + ' dash · ' + Binds.label('charge') + ' cargar Ki · ' + Binds.label('tp') + ' Transmisión Instantánea · ' + Binds.label('transform') + ' transformarse (sube de una en una: cuesta Ki, y mantener la forma también) · ' + Binds.label('base') + ' volver a la forma base · ' + Binds.label('ult') + ' Ultimate · F11 o el botón de la esquina: pantalla completa · ' + Binds.label('interact') + ' interactuar · ' + Binds.label('map') + ' mapa · TAB estadísticas · ' + Binds.label('pause') + ' o ESC pausa.<br>' +
      'MANDO: stick izq. mover · stick der. cámara · A dash · B Transmisión Instantánea · X interactuar · Y transformarse · RB/RT cargar Ki · cruceta ↓ forma base · START pausa · SELECT mapa. En las cartas: cruceta o stick para elegir, A para confirmar y X para cambiar las cartas.</p></div></div>' +
      '<div class="item"><div><b>Sonido sintetizado</b><p>Toda la música y los efectos se generan en el momento con Web Audio (sin archivos). En el móvil, el sonido se activa al tocar la pantalla por primera vez.</p></div></div></div>';
    this.optMsg = '';
    const IC = { 'Música': 'mus', 'Efectos de sonido': 'sfx', 'Calidad gráfica': 'gfx', 'Teclas': 'kbd', 'Tamaño del texto': 'full', 'Copia de seguridad': 'save', 'Controles': 'pad', 'Sonido sintetizado': 'vol' };
    for (const it of this.el.menuBody.querySelectorAll('.item')) {       // icono de cada opción (sprites de assets/ui)
      const k = IC[(it.querySelector('b') || {}).textContent]; if (k) it.insertAdjacentHTML('afterbegin', '<i class="uii ic-' + k + '"></i>');
    }
    for (const r of this.el.menuBody.querySelectorAll('input[type=range]')) r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min));
  }

  /* ---------- Accesibilidad: teclas configurables, filtro de daltonismo y contraste alto ---------- */
  /** Vuelve a pintar una pantalla sin perder el punto de la lista en el que estaba el jugador */
  keepScroll(fn, sel) { const q = () => this.el.menuBody.querySelector(sel || '.shop'), a = q(), y = a ? a.scrollTop : 0; fn(); const b = q(); if (b) b.scrollTop = y; }
  /** Espera la siguiente tecla y la asigna a la acción (ESC cancela) */
  startBind(act) {
    if (this.bindOff) this.bindOff();
    this.bindWait = act; this.bindMsg = '';
    const on = (e) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') {
        if (!Binds.ok(e.code)) { this.bindMsg = 'Esa tecla no se puede usar.'; this.keepScroll(() => this.renderMenu()); return; }
        Binds.set(act, e.code); Save.write(); this.refreshKeys();
      }
      this.bindOff();
    };
    this.bindOff = () => { window.removeEventListener('keydown', on, true); this.bindOff = null; this.bindWait = null; this.bindMsg = ''; if (this.screen === 'options') this.keepScroll(() => this.renderMenu()); };
    window.addEventListener('keydown', on, true);
    this.keepScroll(() => this.renderMenu());
  }
  /** Pone en el HUD las teclas que tiene el jugador ahora mismo */
  refreshKeys() {
    for (const k of document.querySelectorAll('kbd[data-act]')) {
      const a = k.dataset.act;
      if (a === 'move') { const m = ['up', 'left', 'down', 'right'].map((x) => Binds.label(x)); k.textContent = m.every((x) => x.length === 1) ? m.join('') : m.join(' '); }
      else k.textContent = Binds.label(a);
    }
  }
  /** Filtro de color para daltonismo (daltonización: lo que el ojo no distingue se reparte en los canales que sí ve) y contraste alto */
  applyAccess() {
    const O = Save.d.opt, cb = O.cb || 'off', root = document.documentElement;
    root.classList.toggle('hc', !!O.hc);
    root.classList.toggle('nofx', !!O.flash);                         // «Reducir destellos» también para los marcos animados del perfil
    root.classList.toggle('noblink', !!O.noblink);                    // avisos fijos, sin parpadeo
    const tz = O.tz || 1; root.classList.toggle('txz', tz !== 1); root.style.setProperty('--tz', tz);   // tamaño del texto de la interfaz
    if (cb === 'off') { root.style.filter = ''; return; }
    // Matrices de simulación de Machado et al. (2009), severidad 1, en RGB lineal
    const SIM = {
      prot: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
      deut: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
      trit: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900] }[cb];
    // Adónde va el error (lo que no se ve): rojo/verde → verde y azul; azul → rojo (medido: es lo que mejor separa azul/verde y amarillo/rosa)
    const E = cb === 'trit' ? [1, 0, 0.7, 0, 1, 0, 0, 0, 0] : [0, 0, 0, 0.7, 1, 0, 0.7, 0, 1];
    const M = accessMatrix(SIM, E);
    let svg = document.getElementById('cbSvg');
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'cbSvg'; svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute'; document.body.appendChild(svg); }
    svg.innerHTML = '<filter id="cbf" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="' +
      [0, 1, 2].map((r) => M.slice(r * 3, r * 3 + 3).map((v) => v.toFixed(4)).join(' ') + ' 0 0').join(' ') + ' 0 0 0 1 0"/></filter>';
    root.style.filter = 'url(#cbf)';
  }

  /* ---------- Récords: ranking local y desafíos diarios ---------- */
  renderRecords() {
    this.hdr = { t: 'Récords', s: 'Tus mejores partidas y el ranking mundial', c: 'c-yel', tabs: this.segTabs([['all', 'Mejores'], ['log', 'Tus partidas'], ['daily', 'Diario'], ['online', 'Mundial']], this.rtab, 'rtab') };
    let h = '';
    if (this.rtab === 'log') h = this.runLogHtml();
    else if (this.rtab === 'daily') {
      const list = Save.d.rank.filter((r) => r.daily);
      h = '<div class="msplit"><div>' + this.dailyCard() + '</div><div class="pnl" style="padding:16px 18px;overflow-y:auto"><h4 class="sec">Historial (mejor marca de cada día)</h4>' +
        (Save.d.dayHist.length ? '<div class="rk">' + Save.d.dayHist.map((d, i) => '<div class="rr"><em>☀</em><div class="rav"></div><div class="rn"><b>' + d.date.split('-').reverse().join('/') + '</b><small>' + (d.mods || []).join(' · ') + '</small></div><b>' + d.best.toLocaleString('es-ES') + '</b></div>').join('') + '</div>' : '<p class="dim">Aún no has jugado ningún desafío diario.</p>') +
        (list.length ? '<h4 class="sec" style="margin-top:14px">Tus mejores desafíos</h4>' + this.rankTable(list) : '') + '</div></div>';
    } else if (this.rtab === 'online') {
      h = '<div class="pnl" style="flex:1;min-height:0;display:flex;flex-direction:column;padding:14px 16px;gap:10px"><div class="seg dk" style="align-self:flex-start">' + this.segTabs([['global', 'General'], ['daily', 'Desafío de hoy']], this.otab, 'otab') + '</div>' +
        '<div id="onRank" style="flex:1;min-height:0;overflow-y:auto"><p class="dim" style="text-align:center">Cargando ranking…</p></div></div>';
    } else h = Save.d.rank.length ? '<div class="pnl" style="min-height:0;overflow-y:auto;padding:14px 16px">' + this.rankTable(Save.d.rank) + '</div>' : '<div class="empty"><b>Aún no hay partidas</b><p>Tu mejor puntuación aparecerá aquí en cuanto termines una partida.</p><button data-go="play">Elegir guerrero</button></div>';
    this.el.menuBody.innerHTML = h;
    if (this.rtab === 'online') this.loadOnlineRank();
  }
  /** «Tus partidas»: resumen de las últimas partidas (Save.d.runLog) para ver dónde caes, qué rango sacas y qué objetos te funcionan */
  runLogHtml() {
    const L = Save.d.runLog || [];
    if (L.length < 1) return '<div class="empty"><b>Aún no hay datos</b><p>Juega unas partidas y aquí verás en qué mapa caes, tus medallas y qué objetos te funcionan mejor.</p></div>';
    const pc = (a, b) => (b ? Math.round((100 * a) / b) : 0) + ' %', lose = L.filter((r) => !r.win), bar = (v, mx, c) => '<span class="lgb"><s style="width:' + Math.round((100 * v) / Math.max(1, mx)) + '%;background:' + c + '"></s></span>';
    // Dónde caes: derrotas por mapa de la ruta y cuántas fueron con el jefe vivo
    const byStep = Array.from({ length: ROUTE_LEN }, (_, i) => lose.filter((r) => r.step === i + 1)), mxS = Math.max(...byStep.map((x) => x.length));
    let h = '<div class="lgw"><div class="pnl lgc"><h4 class="sec">Resumen · últimas ' + L.length + ' partidas</h4><div class="lgk">' +
      [['Partidas', L.length], ['Victorias', L.filter((r) => r.win).length + ' (' + pc(L.filter((r) => r.win).length, L.length) + ')'], ['Nota media', Math.round(L.reduce((a, r) => a + r.g, 0) / L.length) + ' %'], ['Duración media', fmtTime(Math.round(L.reduce((a, r) => a + r.time, 0) / L.length))]]
        .map(([a, b]) => '<div><small>' + a + '</small><b>' + b + '</b></div>').join('') + '</div>';
    h += '<h4 class="sec">Medallas</h4><div class="lgm">' + RANKS.map((R, i) => { const n = L.filter((r) => r.g >= R.min * 100 && (!RANKS[i + 1] || r.g < RANKS[i + 1].min * 100)).length;
      return '<div><i style="background-image:url(assets/ui/' + R.img + '.png)"></i><b>' + n + '</b><small>' + R.name + '</small></div>'; }).join('') + '</div>';
    h += '<h4 class="sec">Victorias por dificultad</h4>' + DIFFS.map((D) => { const a = L.filter((r) => r.diff === D.id); if (!a.length) return '';
      const w = a.filter((r) => r.win).length; return '<div class="lgr"><span>' + nice(D.name) + '</span>' + bar(w, a.length, '#3ee08a') + '<em>' + w + ' / ' + a.length + '</em></div>'; }).join('') + '</div>';
    h += '<div class="pnl lgc"><h4 class="sec">Dónde caes</h4>' + (lose.length ? byStep.map((a, i) => '<div class="lgr"><span>Mapa ' + (i + 1) + (a[0] ? ' · ' + a[0].stage : '') + '</span>' + bar(a.length, mxS, '#ff3a4a') +
      '<em>' + a.length + (a.length ? ' · ' + pc(a.filter((r) => r.boss).length, a.length) + ' con el jefe' : '') + '</em></div>').join('') : '<p class="dim">No has perdido ninguna partida. ¡Así se hace!</p>');
    // Objetos que más eliges y cuántas veces ganas con ellos (solo con 2 partidas o más)
    const IT = {}; for (const r of L) for (const id of r.items || []) { const o = IT[id] || (IT[id] = { n: 0, w: 0, g: 0 }); o.n++; o.g += r.g; if (r.win) o.w++; }
    const top = Object.entries(IT).filter(([, o]) => o.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
    if (top.length) h += '<h4 class="sec">Objetos que más eliges</h4>' + top.map(([id, o]) => { const it = itemById(id); return it ? '<div class="lgr lgi">' + it.icon + '<span>' + it.name + '</span>' + bar(o.g / o.n, 100, '#ffd43b') + '<em>nota ' + Math.round(o.g / o.n) + ' % · ' + o.n + ' partidas</em></div>' : ''; }).join('');
    // Un consejo sacado de los datos
    const early = lose.filter((r) => r.step === 1).length, bossL = lose.filter((r) => r.boss).length;
    const tip = lose.length >= 3 && early / lose.length > 0.6 ? 'Caes sobre todo en el primer mapa: prueba a coger mejoras de vida y de armadura al principio, o a bajar la dificultad un tiempo.'
      : lose.length >= 3 && bossL / lose.length > 0.5 ? 'Más de la mitad de tus derrotas son contra el jefe: guarda la Ultimate y el ki para su aparición y esquiva su ataque definitivo con el dash.'
      : L.length >= 5 && L.filter((r) => r.win).length / L.length > 0.7 ? 'Ganas casi siempre: sube la dificultad para sacar más zeni y mejores medallas.' : '';
    if (tip) h += '<div class="lgt"><b>Consejo</b><p>' + tip + '</p></div>';
    return h + '</div></div>';
  }
  /** Rellena el ranking mundial (general o del desafío de hoy) cuando llegan los datos */
  async loadOnlineRank() {
    const on = this.game && this.game.online, tab = this.otab, box = () => document.getElementById('onRank');
    if (!on || !on.ready) { if (box()) box().innerHTML = '<p class="dim" style="text-align:center">El ranking mundial no está configurado todavía (mira la pantalla CUENTA).</p>'; return; }
    try {
      const list = tab === 'daily' ? await on.topDaily(50) : await on.topGlobal(50);
      if (this.screen !== 'records' || this.rtab !== 'online' || this.otab !== tab || !box()) return;   // el jugador ya cambió de pantalla
      const me = on.user ? on.user.id : '';
      box().innerHTML = (list.length ? '<div class="rk">' + list.map((r, i) => {
        const c = charById(r.ch);
        return this.rankRow(i, c, escHtml(r.name), (c ? nice(c.name) : escHtml(r.ch)) + ' · ' + r.kills + ' bajas · NV ' + r.level + ' · mapa ' + (r.step + 1) + '/' + ROUTE_LEN + ' · ' + fmtTime(r.time) + ' · ' + nice(diffById(r.diff).name), Number(r.score).toLocaleString('es-ES'), r.user_id === me, r.win ? '<span class="chip g">Victoria</span>' : '', r.avatar ? r : (r.user_id === me ? { avatar: Save.d.prof.av, frame: Save.d.prof.fr } : null));
      }).join('') + '</div>' : '<p class="dim" style="text-align:center">Todavía no hay partidas. ¡Sé el primero!</p>') +
        (on.logged ? '' : '<p class="dim" style="text-align:center;margin-top:10px">Inicia sesión en CUENTA para aparecer en el ranking.</p>');
      for (const cv of box().querySelectorAll('canvas[data-sheet]')) this.drawFrame(cv, cv.dataset.sheet, +cv.dataset.frame, +(cv.dataset.tint || 0));
      this.drawFaces(box());
    } catch (e) { if (box()) box().innerHTML = '<p class="dim" style="text-align:center">' + escHtml(on.errText(e)) + '</p>'; }
  }

  /* ---------- Cuenta: iniciar sesión / crear cuenta ---------- */
  accountLabel() {
    const on = this.game && this.game.online;
    if (!on || !on.ready) return 'Sin conectar';
    return on.logged ? escHtml(on.name || 'Conectado') : 'Iniciar sesión';
  }
  /* renderAccount, el perfil y el pase de batalla están en js/profile.js */
  rankTable(list) {
    return '<div class="rk">' + list.slice(0, 15).map((r, i) => {
      const c = charById(r.ch);
      return this.rankRow(i, c, c ? nice(c.name) : r.ch, r.date.split('-').reverse().join('/') + ' · ' + r.kills + ' bajas · NV ' + r.level + ' · mapa ' + r.step + '/' + ROUTE_LEN + ' · ' + fmtTime(r.time), r.score.toLocaleString('es-ES'), false,
        (r.win ? '<span class="chip g">Victoria</span>' : '') + (r.daily ? '<span class="chip y">☀ Diario</span>' : ''));
    }).join('') + '</div>';
  }

  /* ---------- Estadísticas acumuladas ---------- */
  renderStatsScreen() {
    const nb = Bestiary.pending(), tabs = this.segTabs([['stats', 'Estadísticas'], ['beast', 'Bestiario · ' + Bestiary.count() + '/' + Bestiary.total() + (nb ? '<u class="tbn">' + nb + '</u>' : '')]], this.sttab || 'stats', 'sttab');
    if (this.sttab === 'beast') {                                      // bestiario (js/bestiary.js)
      this.hdr = { t: 'Bestiario', s: 'Los enemigos y jefes que has derrotado', c: 'c-blu', k: '獣', tabs };
      this.el.menuBody.innerHTML = Bestiary.html(this);
      return;
    }
    this.hdr = { t: 'Estadísticas', s: 'Todo lo que has hecho hasta ahora', c: 'c-blu', tabs };
    const st = Save.d.stats, n = (k) => Math.floor(st[k] || 0), f = (k) => n(k).toLocaleString('es-ES');
    const rows = [['Partidas', f('runs')], ['Victorias', f('wins')], ['Tiempo jugado', fmtTime(n('time'))], ['Mapa más lejano', n('maxStage') + ' / ' + ROUTE_LEN], ['Nivel máximo', n('maxLevel')],
      ['Enemigos derrotados', f('kills')], ['Élites', f('elites')], ['Jefes', f('bosses')], ['Daño total', f('damage')], ['Daño recibido', f('taken')], ['Dashes', f('dashes')],
      ['Cápsulas abiertas', f('capsules')], ['Maldiciones', f('curses')], ['Desafíos aceptados', f('temples')], ['Habitaciones del Tiempo', f('rooms')], ['Deseos a Shenron', f('wishes')], ['Combo máximo', f('maxCombo')], ['Golpe más fuerte', f('bestHit')], ['Transformaciones', f('transforms')], ['Fusiones', f('fusions')], ['Eventos', f('events')], ['Rivales derrotados', f('rivals')], ['Teletransportes', f('tps')], ['Desafíos diarios', f('dailies')]];
    { const v = Save.d.vs; if (v && (v.fights || v.towerRuns)) rows.push(['Versus · combates', v.fights || 0], ['Versus · victorias', v.wins || 0], ['Versus · torre (récord)', (v.towerBest || 0) + ' / 8']); }   // Modo Versus
    // Guerrero elegido en la lista (por defecto, el primero que hayas jugado)
    const cs = Save.d.cs || {}, sel = this.stch && cs[this.stch] ? this.stch : ((CHARACTERS.find((c) => cs[c.id]) || {}).id || '');
    const best = CHARACTERS.filter((c) => Save.d.best[c.id]).sort((a, b) => Save.d.best[b.id].time - Save.d.best[a.id].time)
      .map((c, i) => { const b = Save.d.best[c.id]; return '<div class="stch' + (c.id === sel ? ' on' : '') + '" data-stch="' + c.id + '">' + this.rankRow(i, c, nice(c.name) + ' ' + Mastery.pips(c.id), b.kills + ' bajas · NV ' + b.level, fmtTime(b.time)) + '</div>'; }).join('') || '<p class="dim">Aún no has jugado ninguna partida.</p>';
    this.el.menuBody.innerHTML = '<div class="msplit"><div><div class="stt">' + rows.map((r) => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div></div>' +
      '<div class="pnl" style="padding:16px 18px;overflow-y:auto">' + this.charStatsHtml(sel) + '<h4 class="sec">Mejor partida de cada guerrero</h4><div class="rk">' + best + '</div></div></div>';
  }
  /** Barra del jefe: una marca por cada fase y un aviso (pulso + texto) justo antes de transformarse */
  bossTicks(game, bi) {
    const B = game.stage.boss, NP = B.pat.length, bar = this.el.bossBar.parentNode;
    if (this.tickUid !== game.bossUid) {                              // jefe nuevo: marcas nuevas
      this.tickUid = game.bossUid; this.warnPh = -1;
      bar.querySelectorAll('.btk').forEach((n) => n.remove());
      for (let k = 1; k < NP; k++) { const m = document.createElement('b'); m.className = 'btk'; m.style.left = (100 - k / NP * 100) + '%'; bar.appendChild(m); }
    }
    // Se transforma al bajar de 1 - nxt/NP de vida: el aviso salta un 7% antes
    const nxt = game.phase + 1, frac = game.horde.hp[bi] / game.horde.maxHp[bi], thr = 1 - nxt / NP;
    const near = nxt < NP && frac >= thr && frac < thr + 0.07;
    this.el.bossBox.classList.toggle('warn', near);
    if (near && this.warnPh !== nxt) { this.warnPh = nxt; this.toast('¡' + B.name + ' está a punto de transformarse!', true); }
  }
  /** Estadísticas de un guerrero (Rastreador): partidas, bajas, daño y récords */
  charStatsHtml(id) {
    const c = id && charById(id), v = id && Save.d.vs && Save.d.vs.ch && Save.d.vs.ch[id], s = id && ((Save.d.cs || {})[id] || (v && v.fights ? {} : null));   // v: sus combates del Modo Versus
    if (!c || !s) return '<h4 class="sec">Por guerrero</h4><p class="dim">Juega una partida con un guerrero para ver sus estadísticas aquí.</p>';
    const f = (k) => Math.floor(s[k] || 0).toLocaleString('es-ES');
    const rows = [['Partidas', f('runs')], ['Victorias', f('wins')], ['Tiempo jugado', fmtTime(s.time || 0)], ['Enemigos derrotados', f('kills')], ['Jefes', f('bosses')], ['Daño total', f('damage')],
      ['Daño recibido', f('taken')], ['Dashes', f('dashes')], ['Nivel máximo', f('maxLevel')], ['Mapa más lejano', (s.maxStage || 0) + ' / ' + ROUTE_LEN], ['Combo máximo', f('maxCombo')], ['Golpe más fuerte', f('bestHit')]];
    if (v && v.fights) rows.push(['Versus · combates', v.fights], ['Versus · victorias', v.wins], ['Versus · transformaciones', v.tr], ['Versus · Ultimates', v.ult]);   // Modo Versus
    return '<h4 class="sec">' + nice(c.name) + '</h4>' + Mastery.html(id) + '<div class="stt">' + rows.map((r) => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div>';
  }

  /* ---------- Misiones (como los «Encargos»): las del día y las permanentes ---------- */
  missionRow(m) {
    const pr = Math.min(m.goal, Save.progress(m)), done = Save.isClaimed(m), ok = pr >= m.goal;
    const T = m.weekly ? (m.cry <= 100 ? ['g', 'Fácil', '#22b86f'] : m.cry <= 150 ? ['b', 'Media', '#3f7cf5'] : ['r', 'Difícil', '#f0455d']) : m.daily ? (m.reward <= 100 ? ['g', 'Fácil', '#22b86f'] : m.reward <= 120 ? ['b', 'Media', '#3f7cf5'] : ['r', 'Difícil', '#f0455d'])
      : (m.reward < 400 ? ['t', 'Constancia', '#2a9d8f'] : m.reward < 900 ? ['b', 'Hazaña', '#3f7cf5'] : ['r', 'Reto', '#f0455d']);
    return '<div class="er" style="--ec:' + T[2] + '"><div class="eic">' + (m.daily ? '<span class="dball"></span>' : '★') + (done ? '<span class="ok">✓</span>' : '') + '</div>' +
      '<div class="et"><b><span class="chip ' + T[0] + '">' + T[1] + '</span>' + m.name + '</b><p>' + m.desc + '.</p>' +
      (done ? '<div class="done">Completada y cobrada</div>' : '<div class="mb"><i style="width:' + (pr / m.goal * 100) + '%"></i><em>' + fmtK(Math.floor(pr)) + ' / ' + fmtK(m.goal) + '</em></div>') + '</div>' +
      '<div class="ea">' + (done ? '<span class="hecho">¡Hecho!</span>' : (m.weekly ? '<span class="rwd cry"><span class="crys"></span>+' + m.cry + '</span>' : '<span class="rwd"><span class="coin"></span>+' + m.reward + '</span>') + (ok ? '<button class="c-grn" data-claim="' + m.id + '">Cobrar</button>' : '')) + '</div></div>';
  }
  /** Pestaña ◆ Cristales: misiones semanales y los modos que dan cristales */
  renderWeekly() {
    const wk = MISSIONS.filter((m) => m.weekly), done = wk.filter((m) => Save.isClaimed(m)).length, tot = wk.reduce((a, m) => a + m.cry, 0);
    const d = new Date(); const left = 7 - ((d.getDay() + 6) % 7);
    this.el.menuBody.innerHTML = '<div class="enc">' +
      '<div class="pnl ep"><div class="eh" style="--ehc:var(--blu)"><span class="k2">Misiones semanales</span><h4>Esta semana</h4><small>Se renuevan el lunes (' + (left === 1 ? 'mañana' : 'en ' + left + ' días') + ') · ' + done + ' de ' + wk.length + ' · hasta ' + tot.toLocaleString('es-ES') + ' cristales</small></div>' +
        '<div class="eb">' + wk.map((m) => this.missionRow(m)).join('') + '</div></div>' +
      '<div class="pnl ep"><div class="eh" style="--ehc:var(--grn)"><span class="k2">Modos de cristales</span><h4>Gana cristales jugando</h4><small>Con el guerrero que tengas elegido y tu dificultad</small></div>' +
        '<div class="eb">' + this.modeCards() + '</div></div></div>';
  }
  modeCards() {
    return Object.keys(MODES).map((k) => { const M = MODES[k], b = Save.d.best['mode_' + k];
      return '<div class="mcard"><i>' + M.icon + '</i><div><b>' + M.name + '</b><p>' + M.desc + '</p>' + (b ? '<small>Mejor: ' + b.cry + ' cristales' + (k === 'gauntlet' ? ' · ' + b.bosses + ' jefes' : '') + '</small>' : '') + '</div><button class="c-blu" data-start="' + k + '">Jugar</button></div>'; }).join('');
  }
  renderMissions() {
    const achN = ACHIEVEMENTS.filter((a) => Save.d.ach[a.id]).length;
    this.hdr = { t: 'Misiones', s: 'Vuelve cada día: se renuevan a las 00:00', c: '', tabs: this.segTabs([['missions', 'Misiones'], ['weekly', '◆ Cristales'], ['ach', 'Logros · ' + achN + '/' + ACHIEVEMENTS.length]], this.mtab, 'mtab') };
    Save.checkWeekly();
    if (this.mtab === 'weekly') { this.renderWeekly(); return; }
    if (this.mtab === 'ach') {
      const st = Save.d.stats;
      this.el.menuBody.innerHTML = '<div class="shop">' + ACHIEVEMENTS.map((a) => {
        const done = !!Save.d.ach[a.id], G = achGoal(a), pr = Math.min(G, achVal(a));
        return '<div class="item ach' + (done ? ' done' : '') + '"><div class="ic">' + a.icon + '</div><div><b>' + a.name + '</b><p>' + a.desc + '</p><div class="mb"><i style="width:' + (pr / G * 100) + '%"></i><em>' + fmtK(pr) + ' / ' + fmtK(G) + '</em></div></div><span class="arw">' + (done ? '✔' : '+' + a.reward) + '</span></div>';
      }).join('') + '</div>';
      return;
    }
    const l = Save.d.login, next = Save.checkLogin(), daily = Save.d.daily.ids.map((id) => missionById(id)), perm = MISSIONS.filter((m) => !m.daily);
    let trk = '';
    daily.forEach((m, i) => { const c = Save.isClaimed(m); trk += (i ? '<i class="' + (c ? 'on' : '') + '"></i>' : '') + '<u class="' + (c ? 'ok' : '') + '">' + (c ? '✓' : i + 1) + '</u>'; });
    trk += '<i class="' + (daily.every((m) => Save.isClaimed(m)) ? 'on' : '') + '"></i><u class="end"><span class="dball"></span></u>';
    let days = '';
    for (let i = 1; i <= 7; i++) days += '<span class="' + (i <= l.streak ? 'on' : '') + '"><b>' + i + '</b>+' + (100 + 50 * (i - 1)) + '</span>';
    const pDone = perm.filter((m) => Save.isClaimed(m)).length;
    this.el.menuBody.innerHTML = '<div class="enc">' +
      '<div class="pnl ep"><div class="eh" style="--ehc:var(--yel)"><span class="k2">Misiones del día</span><h4>Hoy</h4><small>Nuevas misiones en ' + this.untilReset() + '</small><span class="rch">Racha: ' + l.streak + ' día' + (l.streak === 1 ? '' : 's') + '</span><div class="etr">' + trk + '</div></div>' +
        '<div class="lgn" title="Recompensa diaria por entrar">' + days + '</div>' + (next ? '' : '<p class="dim" style="padding:2px 20px 0">Ya cobraste la recompensa de hoy. ¡Vuelve mañana!</p>') +
        '<div class="eb">' + daily.map((m) => this.missionRow(m)).join('') + '</div></div>' +
      '<div class="pnl ep"><div class="eh" style="--ehc:var(--pur)"><span class="k2">Misiones permanentes</span><h4>Para siempre</h4><small>' + pDone + ' de ' + perm.length + ' completadas</small></div>' +
        '<div class="eb">' + perm.map((m) => this.missionRow(m)).join('') + '</div></div></div>';
  }

  /* ---------- Ventana de recompensa diaria y salida ---------- */
  showLogin() {
    if (this.cloudData) { this.loginPending = true; return; }           // primero se elige la partida (nube o dispositivo); luego la recompensa
    const r = Save.checkLogin();
    if (!r) return;
    let days = '';
    for (let i = 1; i <= 7; i++) days += '<span class="' + (i < r.streak ? 'on' : i === r.streak ? 'now' : '') + '"><b>' + i + '</b>+' + (100 + 50 * (i - 1)) + '</span>';
    this.el.modal.innerHTML = '<div class="mbox"><small>RECOMPENSA DIARIA</small><h2>¡DÍA ' + r.streak + ' DE RACHA!</h2><div class="streak">' + days + '</div><div class="reward">+' + r.reward + ' MONEDAS</div><button data-login>COBRAR</button></div>';
    this.el.modal.classList.add('show'); this.focusModal();
  }
  focusModal() { setTimeout(() => { const b = this.el.modal.querySelector('button'); if (b) b.focus({ preventScroll: true }); }, 50); }
  hideModal() {
    this.el.modal.classList.remove('show');
    if (this.cloudPending) { const c = this.cloudPending; this.cloudPending = null; this.cloudAsk(c); }          // la pregunta de la nube esperaba su turno
    else if (this.loginPending && !this.cloudData) { this.loginPending = false; this.showLogin(); }
  }
  /** La nube tiene otra partida: se enseñan las dos y el jugador elige con cuál se queda */
  cloudAsk(cloud) {
    if (this.el.modal.classList.contains('show') && !this.cloudData) { this.cloudPending = cloud; return; }   // hay otra ventana abierta (recompensa diaria)
    this.cloudData = cloud; const A = Online.sum(cloud), B = Online.sum(Save.d), newer = (cloud.savedAt || 0) > (Save.d.savedAt || 0);
    const col = (t, S, k, tag) => '<div class="cldc"><small>' + t + (tag ? ' <u>MÁS NUEVA</u>' : '') + '</small><b>' + S.when + '</b><span>' + S.zeni + ' zeni · ' + S.cry + ' cristales</span><span>' + S.runs + ' partidas · ' + S.chars + ' guerreros</span>' +
      '<button class="abtn' + (k === 'cloud' ? '' : ' alt') + '" data-cloud="' + k + '">' + (k === 'cloud' ? 'Usar la de la nube' : 'Quedarme con esta') + '</button></div>';
    this.el.modal.innerHTML = '<div class="mbox cld"><small>GUARDADO EN LA NUBE</small><h2>¿Con qué partida sigues?</h2><p class="dim">Tu cuenta tiene una partida distinta a la de este dispositivo. La que no elijas se sustituye.</p>' +
      '<div class="cldr">' + col('En la nube', A, 'cloud', newer) + col('En este dispositivo', B, 'here', !newer) + '</div></div>';
    this.el.modal.classList.add('show'); this.focusModal();
  }
  showExit(on) { this.el.exit.classList[on ? 'add' : 'remove']('show'); }
}

/* Descripción de cada tipo de Ultimate (ficha del personaje) */
const ULT_DESC = {
  rift: 'Abre dos grietas en el espacio que cruzan el mapa.',
  bomb: 'Una esfera gigante cae sobre la horda y arrasa una zona enorme.',
  beam: 'Un rayo colosal que atraviesa todo lo que tienes delante.',
  storm: 'Rodea de granadas de ki a todos los enemigos cercanos y las hace estallar.',
  discs: 'Lanza una corona de discos gigantes que cortan todo a su paso.',
  slash: 'Tajos en todas direcciones y la explosión del Burning Attack.'
};
