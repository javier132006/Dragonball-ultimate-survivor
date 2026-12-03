'use strict';
/* =====================================================================
   versus/vsel.js · Selección de luchadores del Versus: lo que se mueve
   - VsPed: la peana de cada jugador. El luchador con su animación de quieto (de su paquete de Z Legends 3);
     al confirmarlo hace su pose de victoria. Al pasar el ratón por la rejilla se ve el que está debajo.
   - vsArenaShot: foto del escenario (se hace con la propia escena 3D, una vez por arena) para su tarjeta.
   - VsSplash: la pantalla «VS» de antes del combate.
   Lo usa VsGame.renderSelect() (versus.js).
   ===================================================================== */
const VS_PC = ['#2aa8ff', '#ff3b4e'];                                   // color de cada jugador (como --p1 / --p2)

/** Dibuja el fotograma de una animación del paquete de un luchador (o null si aún no está) */
function vsZDraw(g, cid, name, t, loop, cx, fy, H, flip, href) {
  const F = typeof ZMoves !== 'undefined' && ZMoves.ready(cid) && ZMoves.partFrame(cid, name, t, loop); if (!F) return false;
  const im = ZMoves.img[cid] && ZMoves.img[cid][F.pg]; if (!im) return false;
  const k = H / href;                                                  // la escala sale de la pose quieta: no cambia al animar
  g.save(); g.translate(cx, fy); if (flip) g.scale(-1, 1);
  g.drawImage(im, F.x, F.y, F.w, F.h, -F.ax * k, -F.ay * k, F.w * k, F.h * k); g.restore();
  return true;
}
/** Alto (px del paquete) de la pose quieta de un luchador: la referencia de su tamaño */
function vsZRef(cid) {
  const A = ZMoves.D[cid] && ZMoves.D[cid].a.Parado; if (!A || !A.f.length) return 60;
  return Math.max.apply(null, A.f.map((f) => f[6]));                   // del ancla (pies) hacia arriba
}

/** Lista de técnicas de un luchador en la forma fi: sus 4 especiales (con su entrada), las del aire y su Ultimate */
function vsTechHtml(ch, fi) {
  const d0 = vsChain(ch, fi)[0], T = d0 && vsZTab(d0), SN = ['Especial', '→ + Especial', '↑ + Especial', '↓ + Especial']; if (!T) return '';
  return '<h4>Técnicas</h4><ul class="tq">' + (T.S || []).slice(0, 4).map((m, k) => m ? '<li><kbd>' + SN[k] + '</kbd><b>' + nice(m.n) + '</b></li>' : '').join('') +
    ((T.S || []).length > 4 ? '<li class="air"><kbd>En el aire</kbd><b>+' + (T.S.length - 4) + ' técnicas</b></li>' : '') +
    (T.U ? '<li class="ul"><kbd>Ultimate</kbd><b>' + nice(T.U.n === 'ULTIMATE' ? 'Ultimate' : T.U.n) + '</b></li>' : '') + '</ul>';
}
/** Lista de movimientos de la pausa: las técnicas de la forma que lleva el jugador p en este momento, con sus teclas */
function vsMoveList(f, p) {
  const T = vsZTab(f.def), K = VS_KEYS[p], k = (a) => '<b>' + vsKeyName(K[a]) + '</b>', S = (T && T.S) || [], cK = VS.SPEC.cost;
  const DIR = [k('SPEC'), 'mover + ' + k('SPEC'), k('UP') + ' + ' + k('SPEC'), k('DOWN') + ' + ' + k('SPEC')];
  const row = (keys, name, note, cls) => '<li' + (cls ? ' class="' + cls + '"' : '') + '><kbd>' + keys + '</kbd><span>' + name + (note ? '<small>' + note + '</small>' : '') + '</span></li>';
  const spec = (m) => row(DIR[S.indexOf(m) % 4], nice(m.n), (m.k === 'buff' ? VS.SPEC.buff : cK) + ' de ki');
  let h = '<h4>Técnicas</h4><ul class="ml">' + S.slice(0, 4).filter(Boolean).map(spec).join('');
  if (S.length > 4) h += '</ul><h4>En el aire</h4><ul class="ml">' + S.slice(4).filter(Boolean).map(spec).join('');
  if (!S.length) h += row(k('SPEC'), 'Disparo cargado', (VS.CSHOT.cost + VS.CSHOT.costK) + ' de ki');
  h += '</ul>' + (T && T.U ? '<h4>Ultimate</h4><ul class="ml">' + row(k('ULT'), nice(T.U.n === 'ULTIMATE' ? 'Ultimate' : T.U.n), 'con la barra de ki llena', 'ul') + '</ul>' : '');
  h += '<h4>Básicos</h4><ul class="ml two">' + [
    [k('ATK'), 'Combo de golpes'], [k('HEAVY'), 'Golpe fuerte'], [k('KI'), 'Ráfaga de ki', 'mantén para cargarla'],
    [k('GUARD'), 'Guardia'], [k('DASH'), 'Dash'], [k('TP'), 'Teletransporte'], [k('CHARGE'), 'Cargar ki', 'mantener'],
    [k('CTR'), 'Contraataque', VS.CTR.cost + ' de ki'], [k('DR'), 'Dragon Rush', VS.DR.cost + ' de ki'],
  ].concat(f.fi < f.chain.length - 1 ? [[k('TRANS'), 'Transformarse', 'barra de transformación llena']] : [])
   .concat(f.team && f.team.length > 1 ? [[k('SWAP'), 'Cambiar de luchador']] : [])
   .map(([a, b, c]) => row(a, b, c)).join('') + '</ul>';
  return h;
}
class VsPed {
  constructor(i) { this.i = i; this.id = null; this.hov = null; this.win = -1; this.t = 0; this.cv = null; }
  /** Luchador elegido en este lado (si cambia, celebra) */
  pick(id, celebrate) { if (id !== this.id) { this.id = id; this.t = 0; this.win = celebrate ? 0 : -1; } this.load(id); }
  /** El que está bajo el ratón (null: vuelve al elegido) */
  hover(id) { if (id !== this.hov) { this.hov = id; this.t = 0; } if (id) this.load(id); }
  load(id) { const c = id && vsCharById(id), cid = c && c.zl; if (cid && typeof ZMoves !== 'undefined' && ZMoves.has(cid)) ZMoves.load(cid); }
  step(dt) { this.t += dt; if (this.win >= 0) this.win += dt; }
  draw() {
    const cv = this.cv; if (!cv || !cv.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
    const col = VS_PC[this.i], cx = W / 2, fy = H * 0.86, rx = Math.min(W * 0.42, H * 0.5), ry = rx * 0.22, t = this.t;
    // resplandor y peana
    let gr = g.createRadialGradient(cx, fy - H * 0.36, 4, cx, fy - H * 0.36, H * 0.62);
    gr.addColorStop(0, col + '66'); gr.addColorStop(0.5, col + '1c'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0a0e22'; g.beginPath(); g.ellipse(cx, fy + 8, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, fy); g.ellipse(cx, fy, rx, ry, 0, Math.PI, 0, true); g.fill();
    gr = g.createRadialGradient(cx, fy, 2, cx, fy, rx); gr.addColorStop(0, '#2a3358'); gr.addColorStop(1, '#141a36'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, fy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = col; g.lineWidth = 2.5; g.shadowColor = col; g.shadowBlur = 12; g.beginPath(); g.ellipse(cx, fy, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.shadowBlur = 0;
    g.strokeStyle = col + '88'; g.lineWidth = 1.2;
    for (let n = 0; n < 24; n++) { const q = n / 24 * Math.PI * 2 + t * (this.i ? -0.35 : 0.35), x = Math.cos(q), y = Math.sin(q); if (y < 0) continue; g.beginPath(); g.moveTo(cx + x * rx * 0.8, fy + y * ry * 0.8); g.lineTo(cx + x * rx * 0.93, fy + y * ry * 0.93); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(cx, fy, rx * 0.38, ry * 0.5, 0, 0, Math.PI * 2); g.fill();
    // luchador: el de debajo del ratón o el elegido. Al elegirlo hace su pose de victoria y vuelve a estar quieto
    const id = this.hov || this.id, c = id && vsCharById(id); if (!c) return;
    const cid = c.zl, flip = this.i === 1, h = H * 0.6, T = cid && window.ZMOVE_T && ZMOVE_T[cid];
    let ok = false;
    if (cid && ZMoves.ready(cid)) {
      const ref = vsZRef(cid);
      if (!this.hov && this.win >= 0 && T && T.V) {                       // victoria: sus partes una tras otra
        const seq = T.V, tot = seq.reduce((a, p) => a + p[1], 0);
        if (this.win < tot + 0.6) { let tt = Math.min(this.win, tot - 1e-3), k = 0; while (k < seq.length - 1 && tt >= seq[k][1]) { tt -= seq[k][1]; k++; } ok = vsZDraw(g, cid, seq[k][0], tt, !!seq[k][2], cx, fy, h, flip, ref); }
        else this.win = -1;
      }
      if (!ok) ok = vsZDraw(g, cid, 'Parado', t, true, cx, fy, h, flip, ref);
    }
    if (!ok) {                                                            // mientras carga su paquete: el primer fotograma de su hoja
      const s = vsTexSync(c.forms[0].sheet); if (!s) return;
      const d = s.d, k = h / (d.h * (1 - (d.anc || 0)) * 0.95);
      g.save(); g.translate(cx, fy); if (flip) g.scale(-1, 1); g.drawImage(s.tex.image, 0, 0, d.w, d.h, -d.w * k / 2, -d.h * (1 - (d.anc || 0)) * k, d.w * k, d.h * k); g.restore();
    }
  }
}
/** Hoja ya cargada (o null, y la pide) */
const VS_TEXC = {};
function vsTexSync(sheet) { if (sheet in VS_TEXC) return VS_TEXC[sheet]; VS_TEXC[sheet] = null; vsTexture(sheet).then((s) => { VS_TEXC[sheet] = s || null; }); return null; }

/* ---------- Foto de cada arena (para su tarjeta): la escena 3D, renderizada una vez y guardada ---------- */
const VS_ASHOT = {};
function vsArenaShot(g, key) {
  if (VS_ASHOT[key]) return VS_ASHOT[key];
  const r = g && g.renderer; if (!r || typeof VsArena === 'undefined' || !VS_ARENAS[key]) return null;
  const W = 320, H = 180, scene = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(W, H), cam = new THREE.PerspectiveCamera(46, W / H, 0.5, 900);
  let url = null;
  try {
    const A = new VsArena(scene, key, true); A.update(0.016, 0, 0, 0);
    cam.position.set(0, 7.5, 30); cam.lookAt(0, 4, 0);
    const prev = r.getRenderTarget(), pr = r.getPixelRatio(); r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(prev); r.setPixelRatio(pr);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // WebGL lee de abajo arriba
    x.putImageData(im, 0, 0); url = cv.toDataURL('image/jpeg', 0.8);
  } catch (e) { console.warn('vista previa de arena', key, e); }
  scene.traverse((o) => { if (o.geometry && (typeof VS_QUAD === 'undefined' || o.geometry !== VS_QUAD)) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  rt.dispose(); if (g.shadowDirty !== undefined) g.shadowDirty = true;
  return (VS_ASHOT[key] = url);
}

/* ---------- Pantalla «VS» ---------- */
const VsSplash = {
  el: null, t0: 0,
  /** Saca la pantalla con los dos luchadores (ids), el nombre del rival (p2) y la arena; devuelve cuándo se puede quitar */
  show(root, ids, p2, arena) {
    this.hide(true);
    const C = ids.map((id) => vsCharById(id)), el = this.el = document.createElement('div'); el.className = 'vssp';
    el.innerHTML = C.map((c, i) => '<div class="vsp-half ' + (i ? 'vsp-r' : 'vsp-l') + '"><canvas></canvas><div class="vsp-name"><small>' + (i ? p2 : 'Jugador 1') + '</small><b>' + nice(c.name) + '</b><em>' + nice(c.forms[0].name) + '</em></div></div>').join('') +
      '<div class="vsp-vs">VS</div>' + (arena ? '<div class="vsp-ar">' + arena + '</div>' : '');
    root.appendChild(el); this.t0 = performance.now();
    el.querySelectorAll('canvas').forEach((cv, i) => {                   // cada luchador, grande, en su pose quieta
      const p = new VsPed(i); p.id = ids[i]; p.load(ids[i]); p.cv = cv; p.t = 0.2;
      const loop = () => { if (!cv.isConnected) return; p.step(1 / 60); p.draw(); requestAnimationFrame(loop); };
      setTimeout(loop, 30);
    });
    if (typeof SFX !== 'undefined') SFX.play('stinger');
    requestAnimationFrame(() => el.classList.add('shw'));
  },
  /** Espera a que lleve min ms en pantalla */
  wait(min) { const w = Math.max(0, min - (performance.now() - this.t0)); return new Promise((ok) => setTimeout(ok, w)); },
  /** La quita (al menos min ms después de salir) */
  hide(now, min) {
    const el = this.el; if (!el) return Promise.resolve();
    const wait = now ? 0 : Math.max(0, (min || 1500) - (performance.now() - this.t0));
    return new Promise((ok) => setTimeout(() => { if (this.el === el) this.el = null; el.classList.add('out'); setTimeout(() => { el.remove(); ok(); }, now ? 0 : 320); }, wait));
  }
};
