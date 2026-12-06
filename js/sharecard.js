'use strict';
/* =====================================================================
   sharecard.js · Imagen para compartir el resultado de una partida.
   En la pantalla de victoria o derrota sale el botón «Compartir»: dibuja
   una tarjeta de 1200×675 (guerrero, resultado, puntuación, rango y datos)
   y la comparte con el menú del sistema (móvil) o la descarga en PNG.
   ===================================================================== */
const ShareCard = {
  W: 1200, H: 675,

  /** game.runSummary guarda aquí los datos de la partida que acaba de terminar */
  set(o) { this.d = o; this.url = null; this.blob = null; },
  /** Marca para el resumen: la pantalla de resultados enseña entonces el botón de compartir (#scrS, junto a los otros dos) */
  button() { return '<i data-share hidden></i>'; },

  /** Texto traducido (el canvas traduce solo al dibujar, pero para medir hace falta el texto final) */
  T(s) { return typeof I18N !== 'undefined' && I18N.dict ? I18N.t(s) : s; },
  img(src) { return new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = window.av ? av(src) : src; }); },

  /** Dibuja la tarjeta. Devuelve el canvas */
  async draw(ui) {
    const d = this.d, { W, H } = this, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d'), T = (s) => this.T(s);
    try { await Promise.all(['110px Bangers', '800 24px "Baloo 2"', '700 18px "Baloo 2"'].map((f) => document.fonts.load(f))); } catch (e) { /* sin fuentes web: las de reserva */ }
    const medal = d.rank ? await this.img('assets/ui/' + d.rank.r.img + '.png') : null;
    const HERO = 'Bangers, Impact, "Arial Black", sans-serif', BODY = '"Baloo 2", "Segoe UI", system-ui, sans-serif';
    // Fondo: victoria en naranja y oro, derrota en azul noche; rayos que salen del guerrero
    const C = d.win ? ['#ffcf4a', '#ff7a12', '#7a2a00', '#2a0c00'] : ['#5f86ff', '#2742b8', '#101a5c', '#050822'];
    const cx = 330, cy = 400, bg = g.createRadialGradient(cx, cy, 30, cx, cy, 900);
    bg.addColorStop(0, C[0]); bg.addColorStop(0.3, C[1]); bg.addColorStop(0.7, C[2]); bg.addColorStop(1, C[3]);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(cx, cy); g.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1400, a, a + Math.PI / 28); g.closePath(); g.fill(); }
    g.restore();
    // Trama de puntos (como los paneles del juego)
    const dot = document.createElement('canvas'); dot.width = dot.height = 9;
    const dg = dot.getContext('2d'); dg.fillStyle = 'rgba(255,255,255,.07)'; dg.beginPath(); dg.arc(4.5, 4.5, 1.1, 0, 6.3); dg.fill();
    g.fillStyle = g.createPattern(dot, 'repeat'); g.fillRect(0, 0, W, H);
    // Panel oscuro de la derecha
    g.save(); g.fillStyle = 'rgba(5,8,24,.62)'; g.beginPath(); g.moveTo(640, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(590, H); g.closePath(); g.fill();
    g.fillStyle = d.win ? '#ffd23a' : '#ff4d5e'; g.beginPath(); g.moveTo(628, 0); g.lineTo(640, 0); g.lineTo(590, H); g.lineTo(578, H); g.closePath(); g.fill(); g.restore();
    // Guerrero: su sprite en grande (pixel art sin suavizar), de pie sobre un brillo
    const glow = g.createRadialGradient(cx, 612, 10, cx, 612, 220); glow.addColorStop(0, 'rgba(255,240,180,.55)'); glow.addColorStop(1, 'rgba(255,240,180,0)');
    g.save(); g.scale(1, 0.22); g.fillStyle = glow; g.beginPath(); g.arc(cx, 612 / 0.22, 220, 0, 6.3); g.fill(); g.restore();
    const sp = document.createElement('canvas'); sp.width = sp.height = 512;
    const pic = d.pic;
    if (pic && ui.sheets && ui.sheets[pic.sheet]) ui.drawFrame(sp, pic.sheet, pic.frame, pic.tint || 0);
    g.save(); g.imageSmoothingEnabled = false; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowOffsetX = 10; g.shadowOffsetY = 8;
    g.drawImage(sp, cx - 270, 615 - 540, 540, 540); g.restore();
    // Título del resultado (se encoge si no cabe: depende del idioma y de la fuente)
    const x0 = 668, fit = (txt, px, font, max) => { g.font = px + 'px ' + font; const w = g.measureText(T(txt)).width; return w > max ? Math.floor(px * max / w) : px; };
    g.save(); g.textBaseline = 'alphabetic'; g.font = fit(d.title, 108, HERO, W - x0 - 28) + 'px ' + HERO; g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = '#05070f'; g.strokeText(d.title, x0, 128);
    g.fillStyle = d.win ? '#ffd23a' : '#ffffff'; g.fillText(d.title, x0, 128); g.restore();
    // Guerrero y forma
    g.font = '800 ' + fit(d.name, 30, BODY, W - x0 - 32) + 'px ' + BODY; g.fillStyle = '#fff'; g.fillText(d.name, x0 + 4, 174);
    g.font = '700 ' + fit(d.sub, 20, BODY, W - x0 - 32) + 'px ' + BODY; g.fillStyle = 'rgba(220,228,255,.85)'; g.fillText(d.sub, x0 + 4, 204);
    // Puntuación y rango
    let y = 268;
    if (d.score) {
      g.font = '700 18px ' + BODY; g.fillStyle = 'rgba(200,210,255,.8)'; g.fillText(d.record ? '¡NUEVO RÉCORD!' : 'PUNTUACIÓN', x0 + 4, y - 30);
      g.font = '74px ' + HERO; g.lineWidth = 8; g.strokeStyle = '#05070f'; g.strokeText(d.score.toLocaleString('es-ES'), x0, y + 40); g.fillStyle = '#ffd23a'; g.fillText(d.score.toLocaleString('es-ES'), x0, y + 40);
    } else if (d.extra) {
      g.font = '700 18px ' + BODY; g.fillStyle = 'rgba(200,210,255,.8)'; g.fillText(d.extra[0], x0 + 4, y - 30);
      g.font = '64px ' + HERO; g.lineWidth = 8; g.strokeStyle = '#05070f'; g.strokeText(d.extra[1], x0, y + 36); g.fillStyle = '#7fe0ff'; g.fillText(d.extra[1], x0, y + 36);
    }
    if (d.rank) {
      const mx = 1040, my = y + 8;
      if (medal) g.drawImage(medal, mx - 58, my - 70, 116, 116);
      g.save(); g.textAlign = 'center'; g.font = '30px ' + HERO; g.lineWidth = 6; g.strokeStyle = '#05070f'; g.strokeText(d.rank.r.name, mx, my + 72); g.fillStyle = '#fff'; g.fillText(d.rank.r.name, mx, my + 72); g.restore();
    }
    // Datos: dos columnas
    y = 400;
    d.rows.forEach(([k, v, col], i) => {
      const x = x0 + 4 + (i % 2) * 250, yy = y + ((i / 2) | 0) * 72;
      g.font = '700 17px ' + BODY; g.fillStyle = 'rgba(190,202,255,.85)'; g.fillText(k, x, yy);
      g.font = '40px ' + HERO; g.fillStyle = col || '#fff'; g.fillText(String(v), x, yy + 40);
    });
    // Pie: nombre del juego y fecha
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(590, H - 44, W - 590, 44);
    g.font = '24px ' + HERO; g.fillStyle = '#ffd23a'; g.fillText('DRAGON BALL: ULTIMATE SURVIVOR', x0 - 18, H - 14);
    g.save(); g.textAlign = 'right'; g.font = '700 16px ' + BODY; g.fillStyle = 'rgba(220,228,255,.8)'; g.fillText(d.date, W - 22, H - 16); g.restore();
    return c;
  },

  /** Abre la vista previa con los botones de compartir y descargar */
  async open(ui) {
    if (!this.d) return;
    const M = ui.el.modal;
    M.innerHTML = '<div class="mbox shbox"><small>COMPARTIR RESULTADO</small><div class="shwait">Preparando la imagen…</div></div>';
    M.classList.add('show');
    let c;
    try { c = await this.draw(ui); } catch (e) { console.warn(e); M.innerHTML = '<div class="mbox shbox"><small>COMPARTIR RESULTADO</small><p class="dim">No se ha podido preparar la imagen.</p><button class="abtn alt" data-close>Cerrar</button></div>'; return; }
    this.blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(this.blob);
    const file = this.file(), can = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    M.innerHTML = '<div class="mbox shbox"><small>COMPARTIR RESULTADO</small><img class="shimg" src="' + this.url + '" alt="Resumen de la partida">' +
      '<div class="shbtns">' + (can ? '<button class="abtn" data-shgo>Compartir</button>' : '') + '<button class="abtn' + (can ? ' alt' : '') + '" data-shdl>Descargar imagen</button><button class="abtn alt" data-close>Cerrar</button></div></div>';
    const box = M.querySelector('.shbox');
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-shgo]')) this.share();
      else if (e.target.closest('[data-shdl]')) this.download();
    });
    // Escape cierra la vista previa (y no llega a la pantalla de resultados, que con Escape volvería al menú)
    const esc = (e) => {
      if (!M.classList.contains('show') || !M.querySelector('.shbox')) { removeEventListener('keydown', esc, true); return; }
      if (e.key === 'Escape') { e.stopImmediatePropagation(); e.stopPropagation(); ui.hideModal(); removeEventListener('keydown', esc, true); }
    };
    addEventListener('keydown', esc, true);
    ui.focusModal();
  },
  file() {
    if (!this.blob || typeof File === 'undefined') return null;
    return new File([this.blob], 'dragonball-survivor-' + todayStr() + '.png', { type: 'image/png' });
  },
  share() {
    const f = this.file();
    if (!f) return;
    navigator.share({ files: [f], title: 'DRAGON BALL: ULTIMATE SURVIVOR', text: this.T(this.d.title) + ' · ' + this.d.name }).catch(() => { /* cancelado */ });
  },
  download() {
    if (!this.url) return;
    const a = document.createElement('a'); a.href = this.url; a.download = 'dragonball-survivor-' + todayStr() + '.png';
    document.body.appendChild(a); a.click(); a.remove();
  }
};
