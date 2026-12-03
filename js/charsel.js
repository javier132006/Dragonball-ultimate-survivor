'use strict';
/* =====================================================================
   charsel.js · Peana de «Elige guerrero»
   El guerrero en el centro sobre una peana que gira arrastrando (ratón o dedo, y flechas con el foco),
   con su aura, su reflejo y líneas que unen cada dato de los paneles con su cuerpo.
   Los sprites son planos: al girar la cámara el guerrero se ve de canto y se da la vuelta, como una carta.
   Lo monta ui.renderMenu() en la pantalla 'play' (ui.renderPlay) y se para al salir de ella.
   ===================================================================== */
const CharStage = {
  root: null, cv: null, raf: 0, last: 0,
  // estado que sobrevive a cada renderMenu (el HTML se rehace en cada clic)
  st: { id: null, fi: 0, anim: 'idle', a: 0, va: 0, t: 0, idle: 9, drag: null, dragged: false, sx: null, parts: [] },
  ANIMS: [['idle', 'Quieto'], ['walk', 'Andar'], ['atk', 'Golpe'], ['chg', 'Cargar ki']],
  FPS: { idle: 6, walk: 9, atk: 11, chg: 10 },

  /** Monta la peana en el HTML recién generado (root = .csel) para el guerrero ch */
  mount(root, ui, ch) {
    this.unmount();
    const S = this.st;
    if (S.id !== ch.id) {                                             // guerrero nuevo: entra girando hacia el frente
      S.id = ch.id; S.fi = 0; S.anim = 'idle'; S.t = 0; S.parts.length = 0;
      S.a = this.reduce() ? 0 : -Math.PI * 0.9; S.va = 0; S.idle = 9; S.sx = null;
    }
    this.root = root; this.ui = ui; this.ch = ch;
    this.cv = root.querySelector('#cselStage'); this.stage = root.querySelector('.cstage');
    this.hint = root.querySelector('.chint'); if (this.hint && S.dragged) this.hint.classList.add('off');
    // lista de guerreros: conserva el desplazamiento y centra el elegido si cambia
    const strip = root.querySelector('.cstrip'), cur = strip && strip.querySelector('.ch.view');
    if (strip) {
      if (S.sx !== null) strip.scrollLeft = S.sx;
      else if (cur) strip.scrollLeft = cur.offsetLeft - (strip.clientWidth - cur.offsetWidth) / 2;
      S.sx = strip.scrollLeft;
      strip.addEventListener('scroll', () => { S.sx = strip.scrollLeft; }, { passive: true });
      strip.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    }
    // botones propios (animación, forma, ficha completa): no pasan por el manejador general de game.js
    root.addEventListener('click', this.onClick = (e) => {
      const b = e.target.closest('[data-csanim],[data-csform],[data-csfull]'); if (!b) return;
      if (b.dataset.csanim) { S.anim = b.dataset.csanim; S.t = 0; this.needSheet(); }
      else if (b.dataset.csform !== undefined) { S.fi = +b.dataset.csform; S.t = 0; S.va += this.reduce() ? 0 : 7; this.needSheet(); }
      else { root.classList.toggle('full'); const F = root.querySelector('.cfull'); if (F) F.scrollTop = 0; }
      this.sync(); if (typeof SFX !== 'undefined') SFX.play('click');
    });
    this.sync(); this.needSheet();
    if (this.cv) this.input(this.cv);
    this.last = performance.now();
    const loop = () => {
      if (!this.root || !this.root.isConnected) { this.unmount(); return; }
      const now = performance.now(), dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;   // (la hora que pasa requestAnimationFrame puede ir por detrás: daría tiempos negativos)
      if (this.root.offsetParent !== null) { this.step(dt); this.draw(); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  unmount() { cancelAnimationFrame(this.raf); this.raf = 0; if (this.root && this.onClick) this.root.removeEventListener('click', this.onClick); this.root = this.cv = null; },
  reduce() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); },

  /** Marca los botones activos (animación y forma) */
  sync() {
    const S = this.st, r = this.root; if (!r) return;
    for (const b of r.querySelectorAll('[data-csanim]')) b.classList.toggle('on', b.dataset.csanim === S.anim);
    for (const b of r.querySelectorAll('[data-csform]')) b.classList.toggle('on', +b.dataset.csform === S.fi);
    const f = this.form(); if (!f) return;
    const n = r.querySelector('.cfname'); if (n) n.textContent = nice(f.name) + (S.fi ? ' · NV ' + f.lvl : '');
    r.style.setProperty('--kic', '#' + (f.ki || 0xffd84a).toString(16).padStart(6, '0'));
  },
  form() { const c = this.ch; return c && c.forms ? c.forms[Math.min(this.st.fi, c.forms.length - 1)] : null; },
  /** La hoja de la forma vista (si aún no está cargada, se carga) */
  needSheet() {
    const f = this.form(), U = this.ui; if (!f || !U || !U.sheets || typeof loadSheet !== 'function') return;
    const c = this.st.anim === 'chg' ? this.chgSrc(f) : null;            // al cargar ki también hace falta su hoja de carga
    for (const n of [f.sheet, c && c.sheet]) {
      if (!n || U.sheets[n] || this.loading === n) continue;
      this.loading = n; loadSheet(n).then((s) => { if (s) U.sheets[n] = s; this.loading = null; }); return;
    }
  },
  /** De dónde sale la pose de cargar ki cuando la hoja de la forma no la trae (chgSeq): la hoja de carga con aura
      de la forma (altar o personaje); si no hay, null y se queda quieto (antes caía en el golpe fuerte y el rayo) */
  chgSrc(f) {
    const m = window.SPRITE_DATA && SPRITE_DATA[f.sheet], an = (m && m.anim) || A_HD; if (an.chgSeq) return null;
    if (f.chgS && SPRITE_DATA[f.chgS]) return { sheet: f.chgS, list: Array.from({ length: f.chgN || 1 }, (_, i) => i) };
    const ch = this.ch, cs = ch.chgSheet || ch.id + '_chg', cf = typeof formChg === 'function' ? formChg(ch, this.st.fi) : null;
    if (cf && SPRITE_DATA[cs]) return { sheet: cs, list: Array.from({ length: cf[1] }, (_, i) => cf[0] + i) };
    return null;
  },

  /* ---------- Entrada: arrastrar para girar ---------- */
  input(cv) {
    const S = this.st;
    cv.addEventListener('pointerdown', (e) => {
      S.drag = { x: e.clientX, t: performance.now(), v: 0 }; S.idle = 0; cv.setPointerCapture(e.pointerId); cv.classList.add('grab');
      if (!S.dragged) { S.dragged = true; if (this.hint) this.hint.classList.add('off'); }
    });
    cv.addEventListener('pointermove', (e) => {
      const D = S.drag; if (!D) return;
      const now = performance.now(), dx = e.clientX - D.x, d = dx * 0.011;
      S.a += d; D.v = d / Math.max(0.008, (now - D.t) / 1000); D.x = e.clientX; D.t = now;
    });
    const up = () => { const D = S.drag; if (!D) return; S.va = Math.max(-14, Math.min(14, D.v * 0.6)); S.drag = null; S.idle = 0; cv.classList.remove('grab'); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { S.va += e.code === 'ArrowLeft' ? -3.2 : 3.2; S.idle = 0; e.preventDefault(); e.stopPropagation(); }
    });
  },

  /* ---------- Movimiento ---------- */
  step(dt) {
    const S = this.st;
    S.t += dt; S.idle += dt;
    if (!S.drag) {
      S.a += S.va * dt; S.va *= Math.pow(0.12, dt);                   // inercia que se va frenando
      if (S.idle > 2.2 && Math.abs(S.va) < 0.8) {                     // quieto un rato: vuelve a mirar de frente
        const T = Math.round(S.a / (Math.PI * 2)) * Math.PI * 2; S.a += (T - S.a) * Math.min(1, dt * 2.2);
      }
    }
    // partículas de ki al cargar
    const P = S.parts, chg = S.anim === 'chg' && !this.reduce();
    if (chg) for (let i = 0; i < 2; i++) P.push({ x: (Math.random() - 0.5) * 1.3, y: Math.random() * 0.2, v: 0.35 + Math.random() * 0.5, l: 0, L: 0.9 + Math.random() * 0.8, s: 1 + Math.random() * 2 });
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.l += dt; p.y += p.v * dt; if (p.l > p.L) P.splice(i, 1); }
  },

  /** Fotogramas de cada animación (según la tabla de la hoja; las de 16 casillas usan A_HD) */
  frames(sheet) {
    const m = (window.SPRITE_DATA && SPRITE_DATA[sheet]) || {}, an = m.anim || A_HD, n = (m.cols || 4) * (m.rows || 4);
    const ok = (L) => (L || []).filter((x) => x !== undefined && x !== null && x < n);
    const idle = ok(an.idleSeq || [an.idle || 0]), walk = ok([].concat(an.walk || []));
    const atk = ok(an.atkSeq ? an.atkSeq.concat([an.crit]) : [an.atk, an.atk2, an.crit]);
    const chg = ok(an.chgSeq || []);                                 // sin pose de carga en la hoja: chgSrc() o quieto
    return { idle: idle.length ? idle : [0], walk: walk.length ? walk : idle, atk: atk.length ? atk : idle, chg: chg.length ? chg : idle };
  },

  /* ---------- Dibujo ---------- */
  draw() {
    const cv = this.cv, st = this.stage, S = this.st; if (!cv || !st) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cb = cv.getBoundingClientRect(), sb = st.getBoundingClientRect();
    const SX = sb.left - cb.left, SY = sb.top - cb.top, SW = sb.width, SH = sb.height;
    const f = this.form(), col = f ? f.ki || 0xffd84a : 0xffd84a, rgb = [(col >> 16) & 255, (col >> 8) & 255, col & 255];
    const C = (a) => 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
    const cx = SX + SW / 2, floorY = SY + SH * 0.8, rx = Math.min(SW * 0.36, SH * 0.42), ry = rx * 0.24, cosA = Math.cos(S.a), sinA = Math.sin(S.a);

    // suelo: rejilla en perspectiva que se desplaza con el giro de la cámara
    g.save(); g.globalAlpha = 0.55; g.strokeStyle = C(0.14); g.lineWidth = 1;
    const hz = SY + SH * 0.5;
    for (let i = -14; i <= 14; i++) { const u = i * 0.12 + ((S.a / (Math.PI * 2)) % 1) * 0.12 * 6; g.beginPath(); g.moveTo(cx + u * SW * 0.18, hz); g.lineTo(cx + u * SW * 2.6, SY + SH + 40); g.stroke(); }
    for (let k = 1; k < 7; k++) { const y = hz + (SY + SH - hz) * Math.pow(k / 7, 1.8); g.beginPath(); g.moveTo(SX - 40, y); g.lineTo(SX + SW + 40, y); g.stroke(); }
    g.restore();
    // resplandor del ki detrás
    const pulse = 0.85 + Math.sin(S.t * 2.2) * 0.08 + (S.anim === 'chg' ? 0.35 : 0);
    let gr = g.createRadialGradient(cx, floorY - SH * 0.32, 4, cx, floorY - SH * 0.32, SH * 0.55 * pulse);
    gr.addColorStop(0, C(0.42)); gr.addColorStop(0.45, C(0.13)); gr.addColorStop(1, C(0));
    g.fillStyle = gr; g.fillRect(SX - 60, SY - 20, SW + 120, SH + 40);

    // peana: cilindro bajo con anillos y marcas que giran con la cámara
    const th = Math.max(8, ry * 0.55);
    g.fillStyle = '#0b1024'; g.beginPath(); g.ellipse(cx, floorY + th, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, floorY); g.ellipse(cx, floorY, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill();
    g.strokeStyle = C(0.5); g.lineWidth = 2; g.beginPath(); g.ellipse(cx, floorY + th, rx, ry, 0, 0, Math.PI); g.stroke();
    gr = g.createRadialGradient(cx, floorY - ry * 0.3, 2, cx, floorY, rx);
    gr.addColorStop(0, '#2a3358'); gr.addColorStop(1, '#141a36');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, floorY, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = C(0.85); g.lineWidth = 2.5; g.shadowColor = C(0.9); g.shadowBlur = 14; g.beginPath(); g.ellipse(cx, floorY, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.shadowBlur = 0;
    g.strokeStyle = C(0.35); g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, floorY, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 36; i++) {                                    // marcas del borde: giran con la cámara (las de delante, más vivas)
      const q = i / 36 * Math.PI * 2 + S.a, x = Math.cos(q), y = Math.sin(q), big = i % 9 === 0;
      g.strokeStyle = C(y > 0 ? (big ? 0.95 : 0.55) : 0.18); g.lineWidth = big ? 2.4 : 1.2;
      g.beginPath(); g.moveTo(cx + x * rx * 0.8, floorY + y * ry * 0.8); g.lineTo(cx + x * rx * (big ? 0.96 : 0.9), floorY + y * ry * (big ? 0.96 : 0.9)); g.stroke();
    }

    // guerrero
    const fig = this.figure(g, f, cx, floorY, SH, cosA);
    // partículas de ki
    for (const p of S.parts) { const a = Math.sin(p.l / p.L * Math.PI); g.fillStyle = C(0.75 * a); g.fillRect(cx + p.x * (fig ? fig.w : 60), floorY - p.y * SH * 0.6, p.s, p.s * 3); }

    // líneas de datos: de cada panel que esté al lado de la peana hasta su punto del cuerpo
    if (fig && this.root) {
      g.lineWidth = 1; g.font = '600 10px system-ui, sans-serif';
      for (const el of this.root.querySelectorAll('[data-pt]')) {
        const r = el.getBoundingClientRect(), left = r.right < sb.left + 8, right = r.left > sb.right - 8;
        if (!left && !right) continue;
        const [px, py] = fig.pt(el.dataset.pt), ex = (left ? r.right + 6 : r.left - 6) - cb.left, ey = r.top + r.height / 2 - cb.top;
        const kx = ex + (left ? 26 : -26);
        g.strokeStyle = C(0.45); g.beginPath(); g.moveTo(ex, ey); g.lineTo(kx, ey); g.lineTo(px, py); g.stroke();
        g.fillStyle = C(0.9); g.beginPath(); g.arc(px, py, 2.6, 0, Math.PI * 2); g.fill();
        g.strokeStyle = C(0.6); g.beginPath(); g.arc(px, py, 6 + Math.sin(S.t * 3 + py) * 1.2, 0, Math.PI * 2); g.stroke();
      }
    }
  },

  /** Dibuja el sprite de la forma (girado como una carta) con su sombra y su reflejo en la peana. Devuelve su caja y sus puntos */
  figure(g, f, cx, floorY, SH, cosA) {
    const U = this.ui, S = this.st; let s = f && U && U.sheets && U.sheets[f.sheet];
    if (!s) {                                                         // sin hoja (próximamente) o cargándose
      g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '700 ' + Math.round(SH * 0.22) + 'px ' + getComputedStyle(document.body).getPropertyValue('--hero');
      g.textAlign = 'center'; g.fillText('?', cx, floorY - SH * 0.18); g.textAlign = 'start';
      return null;
    }
    const s0 = s, F = this.frames(f.sheet), ib = U.frameBox(s.tex.image, s, F.idle[0] % s.cols, (F.idle[0] / s.cols) | 0);   // la escala sale de la pose quieta: no cambia de tamaño al animar
    let k = (SH * 0.6) / ib.h, L = F[S.anim] || F.idle;
    const cs = S.anim === 'chg' ? this.chgSrc(f) : null, s2 = cs && U.sheets[cs.sheet];
    if (s2) { k *= ((s2.hs || 1) / s2.h) / ((s.hs || 1) / s.h); s = s2; L = cs.list; }   // hoja de carga con aura: misma escala de mundo que la forma
    const img = s.tex.image, fps = this.FPS[S.anim] || 8;
    const fr = L[((Math.floor(S.t * fps) % L.length) + L.length) % L.length] || 0, c = fr % s.cols, r = (fr / s.cols) | 0;
    const anc = s.anc !== undefined ? s.anc : 0.04;
    const cw = s.w * k, ch = s.h * k, top = floorY + ch * anc - ch;     // la casilla con los pies en el suelo
    const sx = Math.sign(cosA || 1) * Math.max(0.05, Math.abs(cosA)), back = cosA < 0;
    // sombra
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(cx, floorY, ib.w * k * 0.55 * Math.max(0.5, Math.abs(sx)), ib.w * k * 0.12, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.imageSmoothingEnabled = false;
    // reflejo en la peana (invertido y tenue)
    g.save(); g.beginPath(); g.ellipse(cx, floorY, cw, ch * 0.12 + 20, 0, 0, Math.PI); g.clip();
    g.globalAlpha = 0.16; g.translate(cx, floorY); g.scale(sx, -0.45); g.drawImage(img, c * s.w, r * s.h, s.w, s.h, -cw / 2, -ch * (1 - anc), cw, ch); g.restore();
    // el guerrero: de canto se oscurece un poco (luz de lado)
    g.translate(cx, 0); g.scale(sx, 1);
    g.drawImage(img, c * s.w, r * s.h, s.w, s.h, -cw / 2, top, cw, ch);
    const edge = 1 - Math.abs(cosA);
    if (edge > 0.25) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,10,30,' + (edge * 0.45).toFixed(3) + ')'; g.fillRect(-cw / 2, top, cw, ch); g.globalCompositeOperation = 'source-over'; }
    g.restore();
    const k0 = (SH * 0.6) / ib.h, fx = cx - (s0.w / 2 - ib.x - ib.w / 2) * k0 * sx * (back ? 1 : 1), a0 = s0.anc !== undefined ? s0.anc : 0.04, fy0 = floorY + s0.h * k0 * a0 - s0.h * k0 + ib.y * k0, fh = ib.h * k0, fw = ib.w * k0 * Math.abs(sx);
    // puntos del cuerpo para las líneas (cabeza, pecho, puño delantero, mano de atrás, pies)
    const P = { head: [0, 0.12], chest: [0, 0.38], fist: [0.42, 0.45], hand: [-0.38, 0.5], feet: [0.12, 0.94], core: [0, 0.58] };
    return { w: fw, pt: (n) => { const q = P[n] || P.core; return [fx + q[0] * ib.w * k0 * sx, fy0 + q[1] * fh]; } };
  }
};
