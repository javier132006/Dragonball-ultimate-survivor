'use strict';
/* =====================================================================
   versus/versus.js · Controlador del MODO VERSUS.
   Módulo independiente: tiene su escena, su cámara, su HUD y su menú. El
   juego principal solo hace tres cosas: crear `new Versus(game)`, cederle
   el fotograma mientras está activo y ofrecer un botón para abrirlo.
     input.js  quién pulsa (teclado, mando, IA, red)  →  órdenes
     sim.js    reglas del combate a paso fijo          →  eventos
     view.js   sprites, arena, efectos, cámara, post
     versus.js une las tres capas, pinta el HUD y lleva los menús
   Los luchadores salen de los guerreros que ya tiene el juego (CHARACTERS):
   cada ficha es una hoja de sprites + su mapa de animaciones.
   ===================================================================== */
/* La hoja de estilos (VS_CSS) está en versus/estilo.js */
/** Ayuda de teclas en combate y pestaña Controles: salen de las teclas que tenga puestas cada jugador */
const vsK = (p, a) => '<b>' + vsKeyName(VS_KEYS[p][a]) + '</b>';
const vsHint = () => { const k = (a) => vsK(0, a); return ['f', 'l', 'k', 'r'].map((a) => vsKeyName(VS_KEYS[0][a])).join('').replace(/^(.*)$/, '<b>$1</b>') + ' mover · ' + k('UP') + '/' + k('DOWN') + ' subir/bajar · ' + k('ATK') + ' golpe · ' + k('HEAVY') + ' fuerte · ' + k('KI') + ' ki · ' + k('GUARD') + ' guardia · ' + k('DASH') + ' dash · ' + k('TP') + ' teletransporte · ' + k('CHARGE') + ' cargar · ' + k('ULT') + ' Ultimate · ' + k('TRANS') + ' transformarse · <b>Esc</b> pausa'; };
const VS_KEYS_TIPS = '' +
  '<h4>MANDO</h4><b>X</b> golpe · <b>Y</b> fuerte · <b>B</b> ki · <b>A</b> dash · <b>LB</b> guardia · <b>RB</b> teletransporte · <b>LT</b> cargar · <b>RT</b> Ultimate · <b>pulsar un stick</b> transformarse · cruceta ↑↓ subir/bajar<br>El primer mando es del jugador 1; el segundo, del jugador 2.' +
  '<h4>COMBO</h4>Cada pulsación de <b>golpe</b> es un golpe. Si conectas los 4, pulsa una vez más: sale sola una <b>ráfaga</b> de golpes rápidos que manda al rival volando. Tras cualquier golpe puedes cortar con el <b>golpe fuerte</b>.' +
  '<h4>TÉCNICAS</h4><b>Agarre</b>: guardia + golpe. Rompe la guardia; si te agarran, pulsa golpe al instante para soltarte. <b>Gancho</b>: golpe fuerte con «subir» pulsado; levanta al rival para seguir pegándole en el aire, y un golpe fuerte en el aire lo <b>estrella</b> contra el suelo. <b>Esquiva perfecta</b>: haz dash justo cuando llega el golpe y tu siguiente ataque aparece a su espalda y pega más. <b>Ki cargado</b>: mantén el botón de ki. Los disparos de los dos <b>chocan</b> entre sí: gana el más fuerte.' +
  '<h4>TRANSFORMACIÓN</h4>Como en Z Legends 3, solo se transforman en combate Goku (base → Super Saiyan → Blue) y Bardock (→ Super Saiyan). La barra naranja se llena sola con el tiempo. Llena, <b>transfórmate</b>: la nueva forma trae sus técnicas y su Ultimate.' +
  '<h4>SPARKING</h4>Mientras <b>cargas ki</b>, tira <b>hacia atrás</b>. Una vez por combate: durante 14 segundos pegas más y la barra de transformación sube el doble de rápido.' +
  '<h4>TRUCOS</h4>Guardia justo antes del golpe: <b>contraataque</b>. Dash cuando el rival sale volando: <b>persecución</b>. Teletransporte mientras te pegan: <b>escapas</b> (30 de ki).';

/** Ficha de un luchador a partir de un guerrero del juego y una de sus formas. k = transformaciones hechas en el combate hasta llegar a ella */
function vsDef(ch, fi, k) {
  k = k || 0; const f = ch.forms[fi] || ch.forms[0];
  // Luchador de Z Legends 3 (versus/roster.js): voces, entradas e intros salen del guerrero del juego (bid, y su número de forma)
  const zl = !!ch.zl, B = (zl && ch.base) || ch, id = zl ? ch.bid : ch.id, ix = zl ? ch.ix[ch.forms.indexOf(f)] : ch.forms.indexOf(f);
  return { id, zl: zl ? ch.id : null, name: nice(ch.name), form: f.name, form0: f.on || f.name, sheet: f.sheet, anim: f.anim, tint: f.tint === undefined ? 0xffffff : f.tint, col: f.ki || 0x8ad8ff,
    hp: Math.round(1000 * Math.max(0.88, Math.min(1.22, (ch.hp || 110) / 112))), spd: Math.max(0.94, Math.min(1.12, 0.9 + (ch.spd || 1) * 0.1 + fi * 0.01)) * (1 + 0.02 * Math.min(4, k)), pow: (1 + Math.min(4, fi) * 0.015) * (1 + 0.08 * Math.min(4, k) + 0.02 * Math.max(0, k - 4)),
    ult: vsUlt(B, f, ix < 0 ? fi : ix, k), pas: zl ? null : vsPas(ch),    // cada forma tiene su propia Ultimate (versus/ults.js; las de Z Legends 3, de su tabla) · sin pasivas inventadas en el plantel del original
    ix,                                                                     // número de la forma (para su intro, assets/intros.js)
    trX: typeof FormIntros !== 'undefined' && ix >= 0 && FormIntros.has(id, ix) ? Math.max(0, FORM_INTRO_T + 0.05 - (VS.TR_CINE - VS.TR_SWAP)) : 0 };   // con intro, la transformación dura lo que ella
}
/** Entrada de Z Legends 3 de una forma: animación (A s, acelerada k) y paneles (P s, acelerados kp), y lo que ocupa en la presentación */
function vsZIntro(sheet) {
  const z = /^z_/.test(sheet || '') ? sheet.slice(2) : null, T = z && window.ZMOVE_T && ZMOVE_T[z];
  if (!T || !T.I) return null;
  const a = T.I.reduce((s, p) => s + p[1], 0), k = Math.max(1, a / 6), C = T.C && T.C.I, pm = C ? C.reduce((s, q) => s + q[4], 0) / 1000 : 0, kp = Math.max(1, pm / 4);
  const A = a / k, P = pm / kp;
  return { z, A, k, P, kp, at: (T.C && T.C.at) || 0, len: Math.max(VS_INTRO_SLOT, A + P + 0.5) };
}
/** Qué hace cada tipo de Ultimate de Z Legends 3 (assets/zl3/m/list.js) */
const VS_ZULT_INFO = { beam: 'Rayo de energía', rush: 'Ataque cuerpo a cuerpo', proj: 'Esfera de energía', area: 'Explosión a su alrededor', warp: 'Aparece junto al rival' };
/** Formas que se presentan fusionándose (Gogeta, Vegetto): si el combate empieza antes de ellas, empieza en ellas */
const VS_FUSION_START = ['z_gogetablue', 'z_gogetassj4', 'z_vegettoblue'];
/** Cadena de formas de un combate: de la forma inicial elegida a la última que tenga sprites */
function vsChain(ch, fi) {
  const out = []; for (let i = fi; i < ch.forms.length; i++) if (SPRITE_DATA[ch.forms[i].sheet]) out.push(vsDef(ch, i, out.length));
  return out.length ? out : [vsDef(ch, 0, 0)];
}

/** Parte visible de un luchador: sprite, aura y qué fotograma toca según su estado en la simulación */
class VsActor {
  constructor(stage, chain, sheets) {
    const def = chain[0]; this.chain = chain; this.sheets = sheets; this.fi = 0; this.pop = 0; this.intros = [];   // intros: hoja de intro de cada forma de la cadena (o null)
    this.def = def; this.spr = new VsSprite(stage.scene, true); this.spr.setSheet(sheets[0]); this.spr.u.uTint.value.setHex(def.tint);
    const U = { uSize: { value: new THREE.Vector2(7.4, 9.8) }, uAnchor: { value: new THREE.Vector2(0.5, 0.07) }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uRight: this.spr.u.uRight, uFlip: { value: 0 }, uRoll: { value: 0 },
      uCol: { value: new THREE.Color(def.col) }, uT: { value: 0 }, uPow: { value: 0 } };
    this.aura = new THREE.Mesh(VS_QUAD, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VSS_VS, fragmentShader: VSAURA_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.aura.frustumCulled = false; this.aura.renderOrder = -1; stage.scene.add(this.aura); this.au = U;
    this.pow = 0; this.t = 0; this.roll = 0; this.sq = 1; this.px = 0; this.py = 0; this.pz = 0; this.flip = false; this.gt = 0;
  }
  /** Cambia a otra forma de la cadena: hoja de sprites, tinte y color de la energía */
  /** Equipos: pasa a dibujar al miembro k (su cadena de formas, hojas, intros y paquetes de Z Legends 3) en la forma fi */
  setMember(k, fi) { const M = this.team && this.team[k]; if (!M) return; this.ti = k; this.chain = M.chain; this.sheets = M.sheets; this.intros = M.intros; this.zid = M.zid; this.zso = null; this.setForm(fi || 0); }
  setForm(fi) { this.fi = fi; this.def = this.chain[fi]; this.spr.setSheet(this.sheets[fi]); this.spr.u.uTint.value.setHex(this.def.tint); this.au.uCol.value.setHex(this.def.col); }
  frame(f, sim) {
    const A = this.def.anim, t = this.t, seq = (s, fps) => (Array.isArray(s) ? s[Math.floor(t * fps) % s.length] : s), last = (s) => (Array.isArray(s) ? s[s.length - 1] : s), first = (s) => (Array.isArray(s) ? s[0] : s);
    const chg = A.chgSeq ? seq(A.chgSeq, 10) : A.idle, u = sim.ult && sim.ult.who === f.i ? sim.ult : null;
    switch (f.st) {
      case 'move': return f.y < 0.15 && Math.hypot(f.vx, f.vz) > 1 ? seq(A.walk, 9) : Math.hypot(f.vx, f.vy, f.vz) > 5 ? A.dash : seq(A.idleSeq || A.idle, 6);
      case 'dash': return A.dash;
      case 'atk': return A.atkSeq ? A.atkSeq[f.c % A.atkSeq.length] : f.c & 1 ? A.atk2 : A.atk;
      case 'flurry': return f.done ? A.crit : A.atkSeq ? A.atkSeq[f.n % 2] : f.n & 1 ? A.atk2 : A.atk;
      case 'heavy': return f.t < 0.17 ? (A.atkSeq ? A.atkSeq[0] : A.atk) : A.crit;
      case 'shot': return !f.done && f.chg ? chg : A.atk2;
      case 'grab': return f.done ? A.atk : A.dash;
      case 'grabd': return A.hurt;
      case 'charge': case 'trans': return chg;
      case 'ctrw': return A.atk2;                                           // esperando el golpe para contraatacar
      case 'spec': return f.sp && f.sp.S.k === 'rush' && !f.sp.res ? A.dash : f.sp && f.sp.S.k === 'buff' ? chg : A.atk2;   // especial (sin sprites de Z Legends 3)
      case 'hurt': case 'stun': case 'held': return A.hurt;
      case 'launched': return first(A.death);
      case 'down': return last(A.death);
      case 'ko': return f.y > 0.05 || f.vy > 0 ? first(A.death) : last(A.death);
      case 'clash': return sim.clash && sim.clash.ph >= 1 ? A.atk2 : chg;   // choque de Ultimates: cargando y luego empujando con las manos
      case 'ult':
        if (!u || u.ph === 0) return chg;
        switch (u.type) {
          case 'beam': return A.atk2;
          case 'bomb': case 'storm': case 'rift': case 'wave': return A.crit;
          case 'spin': case 'drain': case 'cage': return A.atk2;
          case 'clone': return u.k >= 0 && u.cl && u.cl[u.k].s === 1 ? A.dash : u.fin ? A.crit : seq(A.idleSeq || A.idle, 6);
          case 'nova': return u.r > 0 ? A.crit : chg;
          case 'discs': case 'volley': return u.n & 1 ? A.atk2 : A.atk;
          case 'grab': return !u.lock ? (u.thrown ? A.atk2 : A.dash) : u.v === 2 ? A.atk2 : u.v === 0 && u.t > 0.55 ? A.crit : A.atk;
          case 'slash': if (u.lock && u.w2) return seq(A.idleSeq || A.idle, 6);   // de espaldas, esperando a que estallen los cortes
        }
        return u.lock ? (u.n % 3 === 2 ? A.crit : A.atkSeq ? A.atkSeq[u.n % A.atkSeq.length] : u.n % 2 ? A.atk : A.atk2) : A.dash;
      default: return seq(A.idleSeq || A.idle, 6);
    }
  }
}

class Versus {
  constructor(game) {
    this.g = game; this.active = false; this.cfg = { mode: 'cpu', level: 'normal', arena: 'dia', rounds: 2, pick: [null, null], side: 0, dummy: 'still', tki: '1', ttm: '1' }; this.tw = null;
    const st = document.createElement('style'); st.textContent = VS_CSS + VS_TUTO_CSS + VS_STORY_CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'vs';
    const side = (c) => '<div class="side ' + c + '"><canvas class="pt" width="74" height="74"></canvas><div class="inf"><div class="nm"><span></span><small></small></div><div class="hp"><i class="g"></i><i class="v"></i></div>' +
      '<div class="row"><b class="kj">気</b><div class="ki"><i></i></div><div class="gd"><i></i></div><div class="pips"></div></div><div class="row"><div class="tr"><i></i></div><span class="trl"></span></div><div class="mates"></div></div></div>';
    el.innerHTML = '<div class="bars"><i></i><i></i></div><div class="top">' + side('l') + '<div class="clock"><small>RONDA 1</small><span>99</span></div>' + side('r') + '</div>' +
      '<div class="cmb l"><b></b><small></small></div><div class="cmb r"><b></b><small></small></div><div class="big"></div><div class="tag"></div><div class="vq"><b></b><span></span></div><div class="ult"><b></b></div>' +
      '<div class="clh"><div class="cht">¡CHOQUE DE ULTIMATES!</div><div class="chb"><i class="a"></i><i class="b"></i><b></b></div><div class="chn l"><span></span><em></em></div><div class="chn r"><span></span><em></em></div><div class="chk"></div></div>' +
      '<div class="clw"><b>¡RESPONDE!</b><span></span><i></i></div><div class="hint">' + vsHint() + '</div><div class="trn"></div><div class="tut"></div>' +
      '<div class="sty" data-v="stnext"><canvas class="sdp" width="110" height="110"></canvas><div class="sdb"><div class="sdn"></div><div class="sdt"></div><div class="sdf"><span class="sdk"></span><span>Clic, Intro o Espacio para seguir</span><button data-v="stskip">Saltar ▶▶</button></div></div></div>' +
      '<div class="pnl pause"><div class="box pz uipanel"><div class="pzb"><h2>PAUSA</h2><p>Modo Versus</p><i class="uidiv"></i><button class="go uib ic-play" data-v="resume">Seguir</button><button class="uib ic-retry" data-v="reselect">Cambiar luchadores</button><button class="uib ic-exit" data-v="exit">Salir al menú</button></div><div class="pzm"></div></div></div>' +
      '<div class="pnl end"><div class="box"></div></div>' +
      '<div class="sel"></div>';
    document.body.appendChild(el);
    if (typeof IS_TOUCH !== 'undefined' && IS_TOUCH) { this.touch = new VsTouchPad(el, () => this.cmd('pause')); el.classList.add('touch'); }   // móvil y tableta: mandos en pantalla
    const q = (s) => el.querySelector(s), qa = (s) => [...el.querySelectorAll(s)];
    this.ui = { sides: qa('.side').map((s) => ({ pt: s.querySelector('.pt'), nm: s.querySelector('.nm span'), fm: s.querySelector('.nm small'), hp: s.querySelector('.hp'), g: s.querySelector('.hp .g'), v: s.querySelector('.hp .v'),
      ki: s.querySelector('.ki'), kiI: s.querySelector('.ki i'), gd: s.querySelector('.gd i'), pips: s.querySelector('.pips'), tr: s.querySelector('.tr'), trI: s.querySelector('.tr i'), trl: s.querySelector('.trl'), mates: s.querySelector('.mates'), ghost: 1 })), cmb: qa('.cmb'), big: q('.big'), tag: q('.tag'), ult: q('.ult b'), ultBox: q('.ult'), clh: q('.clh'), chb: q('.chb'), chm: q('.chb b'), cha: q('.chb .a'), chbb: q('.chb .b'), chn: qa('.chn'), chk: q('.chk'), clw: q('.clw'),
      vq: q('.vq'), clock: q('.clock span'), rnd: q('.clock small'), pause: q('.pause'), end: q('.end'), sel: q('.sel'), trn: q('.trn'), tut: q('.tut'), sty: q('.sty') };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { e.stopPropagation(); this.cmd(b.dataset.v, b.dataset.a); } });
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.repeat) return;
      if (this.story && this.story.dlg) {                               // diálogo del modo historia: Intro / Espacio / golpe siguen, Esc salta
        if (e.code === 'Escape') this.story.skipTalk(); else if (e.code === 'Enter' || e.code === 'Space' || e.code === VS_KEYS[0].ATK || e.code === 'NumpadEnter') this.story.nextLine(); else return;
        e.preventDefault(); return;
      }
      if (e.code === 'Escape') { if (this.sim && this.sim.phase !== 'end') this.cmd(this.paused ? 'resume' : 'pause'); else if (!this.sim) this.cmd('exit'); }
      else if (e.code === 'Enter' && !this.sim) this.cmd('fight');
      else if (this.trn && !this.paused) { const k = { Digit1: 'dummy', Digit2: 'ki', Digit3: 'tm', KeyR: 'pos', Digit4: 'base' }[e.code]; if (k) this.cmd('trn', k); }
    });
  }

  /* ---------------- Técnicas de Z Legends 3 (js/zmoves.js) ----------------
     Ultimate: en la presentación (mundo parado) la parte de carga, encajada en VS.ULT_CINE; al soltarla, el resto a su
     velocidad. Ki cargado: la carga de su técnica de energía, que se queda en el último fotograma. Solo se dibuja:
     la simulación no cambia (el online sigue igual en los dos lados). */
  /** Movimientos básicos con las animaciones de Z Legends 3 del luchador: quieto, andar, golpes (encajados en lo que dura
   *  cada golpe en la simulación), guardia, carga de ki, dash, golpeado, lanzado, en el suelo… Si un especial del original
   *  le ha puesto una pose concreta (Dano_Aereo3, SendoLancado_CIMA…), esa. null: no la tiene (se usa su hoja de siempre) */
  zBasic(a, f, zid, i) {
    const D = ZMoves.D[zid]; if (!D || !D.a.Parado) return null;
    const has = (n) => !!D.a[n];
    const dur = (n) => { const A = D.a[n]; let t = 0; for (const g of A.f) t += g[7] || 1; return t / (A.fps || 12); };
    const pf = (n, t, loop) => (has(n) ? ZMoves.partFrame(zid, n, Math.max(0, t), loop) : null);
    const fit = (n, t, T) => (has(n) ? ZMoves.partFrame(zid, n, Math.min(Math.max(0, t) / T, 0.999) * dur(n), false) : null);   // la animación entera en T segundos
    const sim = this.sim, foe = sim.f[1 - i], st = f.st, t = f.t, air = f.y > 0.6;
    const zs = foe.sp && foe.sp.z;
    if (zs && f.zc && zs.tva && has(zs.tva) && /^(hurt|launched|down|stun|guard)$/.test(st)) return pf(zs.tva, zs.tt - (zs.tvaT || 0), /^Caido|^Defesa|^SendoLancado_(CIMA|LADO|BAIXO)$/.test(zs.tva));   // desde que se la puso (sin reiniciarla); los golpes contra la pared no van en bucle
    const hn = a.hn || 0;
    switch (st) {
      case 'idle': return pf('Parado', t, true);
      case 'move': {
        const fw = f.vx * (foe.x - f.x) + f.vz * (foe.z - f.z) >= -0.5;
        return pf(fw ? 'MovimentoParaFrente' : 'MovimentoParaTras', t, true) || pf('Parado', t, true);
      }
      case 'atk': {
        const n = air ? (f.c >= 3 ? 'Attack_Medium_Aereo' : 'Attack_Light_Aereo') : ['Attack_Light_1', 'Attack_Light_2', 'Attack_Light_3', 'Attack_Medium'][f.c] || 'Attack_Medium';
        return fit(n, t, f.c >= VS.LIGHT.length - 1 ? 0.42 : 0.33);
      }
      case 'flurry': {
        const F = VS.FLURRY, T = F.n * F.every + 0.1;
        if (t < T) return fit(['Attack_Light_1', 'Attack_Light_2'][Math.floor(t / 0.13) % 2], t % 0.13, 0.13);
        return fit(air ? 'Attack_Heavy_Aereo' : 'Attack_Heavy', t - T, 0.32);
      }
      case 'heavy': return fit(air ? (foe.y < f.y - 0.5 && has('Attack_Heavy_Aereo_Baixo') ? 'Attack_Heavy_Aereo_Baixo' : 'Attack_Heavy_Aereo') : 'Attack_Heavy', t, 0.62);
      case 'grab': return fit('Attack_Medium', t, 0.5);
      case 'grabd': case 'held': return pf(air ? 'Dano_Aereo1' : 'Dano_Chao1', t, false);
      case 'guard': return pf(air ? 'Defesa_Ar' : 'Defesa_Chao', t, false);
      case 'tagout': return pf('Troca_De_Personagem', t, false) || pf('Teletransporte_Chao', t, false);   // equipos: se va (como en el original)
      case 'tagin': {                                                     // entra el relevo: Change_Pt1 > Pt2 > Pt3
        let q = t; for (const n of ['Change_Pt1', 'Change_Pt2', 'Change_Pt3']) { if (!has(n)) continue; const d = dur(n); if (q < d || n === 'Change_Pt3') return pf(n, q, false); q -= d; }
        return pf('Parado', t, true);
      }
      case 'sparking': if (has('Sparking')) ZSnd.seq(a.zso || (a.zso = {}), zid, [['Sparking', dur('Sparking'), 0]], t); return pf('Sparking', t, false) || pf('CarregandoKi_Stage3', t, true);   // Sparking de Z Legends 3 (con sus sonidos)
      case 'charge': { const d1 = has('CarregandoKi_Stage1') ? dur('CarregandoKi_Stage1') : 0; return t < d1 ? pf('CarregandoKi_Stage1', t, false) : pf('CarregandoKi_Stage2', t - d1, true); }   // carga en bucle (Stage3 es un estallido de 2 fotogramas, no un bucle)
      case 'dash': { const d0 = has('Dash_Start') ? dur('Dash_Start') : 0; return t < d0 ? pf('Dash_Start', t, false) : pf('Dash', t - d0, true); }
      case 'hurt': case 'stun': return air ? pf('Dano_Aereo' + (1 + hn % 4), t, false) : pf('Dano_Chao' + (1 + hn % 2), t, false);
      case 'launched':
        if (a.wallT && performance.now() - a.wallT < 450 && has('SendoLancado_BATENDO_NA_PAREDE')) return pf('SendoLancado_BATENDO_NA_PAREDE', (performance.now() - a.wallT) / 1000, false);
        return pf(f.vy > 2 ? 'SendoLancado_CIMA' : 'SendoLancado_LADO', t, true);
      case 'down': return pf(has('CaidoAposPulo') && t < dur('CaidoAposPulo') ? 'CaidoAposPulo' : 'Caido', t, false);
      case 'ko': return f.y > 0.3 ? pf('SendoLancado_LADO', t, true) : pf('Caido', t, false);
      case 'shot': return has('Ki_Blast') ? pf(air && has('Ki_Blast_Aereo') ? 'Ki_Blast_Aereo' : 'Ki_Blast', t, false) : null;   // disparos de ki (solo quien los trae: Goku Ultra Ego)
    }
    return null;
  }
  zPose(a, f, u, S, x, y, z, sx, sy, zi) {
    let zid = a.zid && a.zid[a.fi]; if (a.orb) a.orb.mesh.visible = false;
    const tr = this.sim && this.sim.tr, i = a === this.actors[0] ? 0 : 1;
    if (f.st === 'trans' && tr && tr.zx && !tr.sw && ZMoves.ready(tr.zx[0])) {   // transformación animada de Z Legends 3 (paquete propio: empieza en la forma de antes)
      const F = ZMoves.seqFrame(tr.zx[0], tr.zx[1], tr.t, false), T = F && ZMoves.tex(tr.zx[0], F.pg, 'v'); if (!T) return false;
      ZSnd.seq(a.zso || (a.zso = {}), tr.zx[0], tr.zx[1], tr.t);
      if (S.s !== T) S.setSheet(T); S.u.uTint.value.setHex(0xffffff); S.poseRect(F, a.flip, sx, sy); return true;
    }
    if (!zid || !ZMoves.ready(zid)) return false;
    const TM = window.ZMOVE_T && ZMOVE_T[zid];
    let F = null, orbU = -1;
    if (f.st === 'spec' && f.sp) {                                          // especial o contraataque: la parte y el instante que lleva la simulación
      const q = f.sp.seq[f.sp.si]; if (q) { F = ZMoves.partFrame(zid, q[0], f.sp.pt, !!q[2]); ZSnd.part(a.zso || (a.zso = {}), zid, 's' + f.sp.si + q[0], q[0], f.sp.pt); }
    } else if (f.st === 'ctrw' && TM && TM.K) {                             // esperando el golpe: primer fotograma de su contraataque
      F = ZMoves.partFrame(zid, TM.K.P[0][0], 0, false);
    } else if (zi !== undefined && TM && TM.I) {                                   // su entrada de Z Legends 3, con sus paneles de cinemática en medio
      const Q = vsZIntro(a.def.sheet), t0 = Q.at * Q.A; let ts = zi;
      if (Q.P && zi >= t0) { if (zi < t0 + Q.P) { ts = t0; this.zCut(zid, TM.C.I, (zi - t0) * Q.kp); } else ts = zi - Q.P; }
      F = ZMoves.seqFrame(zid, TM.I, ts * Q.k, false);
    } else if (this.vic && this.vic.w === i && TM && TM.V) {               // victoria: sus paneles y después la pose (la última parte se repite)
      const C = TM.C && TM.C.V, pm = C ? C.reduce((s, q) => s + q[4], 0) / 1000 : 0, kp = Math.max(1, pm / 3), P = pm / kp;
      if (P && this.vic.t < P) this.zCut(zid, C, this.vic.t * kp);
      F = ZMoves.seqFrame(zid, TM.V, Math.max(0, this.vic.t - P), true);
    } else if (f.st === 'ult' && u && u.type === 'zl3' && u.who === i) {   // su Ultimate: la parte y el instante que lleva la simulación
      const p = u.seq[u.si]; if (p) { F = ZMoves.partFrame(zid, p[0], u.pt, !!p[2]); if (!(u.cut > 0)) ZSnd.part(a.zso || (a.zso = {}), zid, 'u' + u.si + p[0], p[0], u.pt); }   // sus voces y efectos (tras los paneles)
      if (u.cut > 0 && TM && TM.C && TM.C.U) { const ms = TM.C.U.reduce((s, q) => s + q[4], 0) / 1000; this.zCut(zid, TM.C.U, (u.cut0 - u.cut) * ms / u.cut0); }   // paneles de su Ultimate
      if (u.Z.fx && u.Z.fx.orb && u.seq === u.Z.P && u.si === 0 && !u.res) orbU = Math.min(1, u.pt / Math.max(0.3, u.seq[0][1]));
    } else if (f.st === 'shot' && !f.done && f.chg) {                       // ki cargado: la carga de su técnica de energía
      const Z = a.zp || (a.zp = {}); if (Z[zid] === undefined) Z[zid] = ZMoves.beamPlan(zid);
      const P = Z[zid]; if (P) F = ZMoves.at(P, Math.min(f.t * 1.3, Math.max(0, P.relT - 0.01)));
    }
    if (this.dfx) { const D = this.dfx; F = D.frame(i); if (F) { zid = i === D.wi ? D.zw : D.zl; a.flip = D.pose(i).flip; } }   // Dramatic Finish: su animación del original
    if (!F && !(this.fin && this.fin.l === i)) F = this.zBasic(a, f, zid, i);   // movimientos básicos con sus animaciones de Z Legends 3
    if (!F) return false;
    const T = ZMoves.tex(zid, F.pg, 'v'); if (!T) return false;
    if (S.s !== T) S.setSheet(T);
    S.poseRect(F, a.flip, sx, sy);
    if (orbU >= 0) this.zOrb(a, S, x, y, z, 'esferadekigigante:Goku', 0.05 + 0.55 * orbU);
    return true;
  }
  /** Panel de cinemática de Z Legends 3 (160x90, pixel art) a pantalla completa con bandas: el de la lista L a los t segundos */
  zCut(cid, L, t) {
    const im = ZMoves.cimg[cid]; if (!im || !L || !L.length) return;
    let el = this.zc;
    if (!el) {
      el = this.zc = document.createElement('div');
      el.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#000;z-index:40;pointer-events:none';
      el.innerHTML = '<canvas width="160" height="90" style="width:min(100vw,177.8vh);height:auto;image-rendering:pixelated;image-rendering:crisp-edges"></canvas>';
      this.el.appendChild(el); this.zcc = el.firstChild.getContext('2d'); this.zcc.imageSmoothingEnabled = false;
    }
    let k = 0, ms = t * 1000; while (k < L.length - 1 && ms >= L[k][4]) { ms -= L[k][4]; k++; }
    const [x, y, w, h] = L[k], c = this.zcc, s = Math.max(1, Math.floor(Math.min(160 / w, 90 / h)));
    if (this.zcK !== cid + k) { this.zcK = cid + k; c.fillStyle = '#000'; c.fillRect(0, 0, 160, 90); c.drawImage(im, x, y, w, h, ((160 - w * s) / 2) | 0, ((90 - h * s) / 2) | 0, w * s, h * s); }
    el.style.display = 'flex'; this.zcOn = true;
  }
  zCutHide() { if (this.zc) this.zc.style.display = 'none'; this.zcK = null; }
  /** Esfera gigante sobre la cabeza (Genkidama) */
  zOrb(a, S, x, y, z, anim, k) {
    const Fo = ZMoves.fx(anim, a.t), To = Fo && ZMoves.tex('fx', Fo.pg, 'v'); if (!To) return;
    if (!a.orb) a.orb = this.zSprite();
    const R = Fo.h * VS_U * k * 0.5;
    a.orb.setSheet(To); a.orb.poseRect(Fo, false, 1, 1, k); a.orb.u.uRight.value.copy(S.u.uRight.value);
    a.orb.mesh.position.set(x, y + 3.1 + R - (Fo.ay - Fo.h / 2) * VS_U * k, z); a.orb.mesh.visible = true;
  }
  /** Sprite suelto para los efectos de Z Legends 3 (sin luces: los efectos ya traen su color) */
  zSprite() {
    const s = new VsSprite(this.scene, false); s.mat.blendDst = THREE.OneMinusSrcAlphaFactor; s.u.uGhost.value = 0; s.mesh.renderOrder = 3;
    s.u.uAmb.value.setRGB(1, 1, 1); s.u.uKey.value.setRGB(0, 0, 0); s.u.uRim.value.setRGB(0, 0, 0); return s;
  }
  /** Proyectiles y explosiones de las Ultimates de Z Legends 3 (eventos zProj / zBoom de la simulación) */
  zFx(kind, e) {
    const L = this.zfx || (this.zfx = []);
    if (kind === 'proj' && e.fx) L.push({ a: e.fx, t: 0, T: e.T, o: [e.ox, e.oy, e.oz], d: [e.tx, e.ty, e.tz], k: /esferadekigigante:Goku/.test(e.fx) ? 0.6 : /esferadekigigante/.test(e.fx) ? 0.9 : /^vegetaego:/.test(e.fx) ? 5 / 3.85 * 1.6 : 1.6, loop: true });   // la Hakai gigante: SetScale(5) en el original
    if (kind === 'boom') L.push({ a: e.fx || 'explosao:Explosao15', t: 0, T: ZMoves.fxDur(e.fx || 'explosao:Explosao15') || 0.6, o: [e.x, e.y - 1, e.z], d: null, k: 1.8, loop: false });
  }
  /**
   * Efectos que crean las técnicas de Z Legends 3 (sim.zef, versus/zchoreo.js): con su animación, su escala del original y,
   * si viajan, pegados a su proyectil. Se van al destruirlos, al acabar su animación o al chocar su proyectil
   */
  zEfStep(dt) {
    const sim = this.sim, L = sim && sim.zef, D = ZMoves.D.fxe, P = this.zePool || (this.zePool = []), on = this.zeOn || (this.zeOn = new Map());
    const seen = new Set();
    if (L && (D || L.some((e) => e.pk))) for (let n = L.length - 1; n >= 0; n--) {
      const e = L[n]; e.t += dt;
      const pk = e.pk || 'fxe', DD = e.pk ? ZMoves.D[e.pk] : D;                // pk: efecto del paquete del propio luchador (Goku Ultra Ego)
      const name = e.pk ? e.a : D ? e.k + ':' + (e.a && D.a[e.k + ':' + e.a] ? e.a : D.sc[e.k + '/0']) : '', A = DD && DD.a[name];
      const gone = e.shot ? !sim.shots.includes(e.shot) : false;
      let dur = 0; if (A) for (const g of A.f) dur += (g[7] || 1) / (A.fps || 12);
      if (e.dead || gone || !A || e.t > 6 || (!e.shot && !A.l && e.t > dur + 0.05)) { L.splice(n, 1); continue; }
      const F = ZMoves.partFrame(pk, name, e.t, !!A.l || !!e.shot), T = F && ZMoves.tex(pk, F.pg, 'v'); if (!T) continue;
      let s = on.get(e); if (!s) { s = P.pop() || this.zSprite(); on.set(e, s); } seen.add(e);
      const a = this.actors[e.who], k = e.sc / 3.85, flip = a ? a.flip !== !!e.mir : false;
      s.setSheet(T); s.poseRect(F, flip, 1, 1, k); s.u.uRight.value.copy(this.actors[0].spr.u.uRight.value);
      if (e.shot || e.mid) { const q = e.shot || e; s.mesh.position.set(q.x, q.y - (F.h / 2 - (F.h - F.ay)) * VS_U * k, q.z); } else s.mesh.position.set(e.x, e.y, e.z);
      s.mesh.visible = true;
    }
    // Instancias del motor de efectos (versus/zfx.js): su animación, tamaño, giro, reflejo y opacidad, en el plano de su técnica
    const R = this.actors[0] && this.actors[0].spr.u.uRight.value;
    if (sim && sim.zW && D && R) for (const w of sim.zW) {
      const z = w.z, sg = z.nx * R.x + z.nz * R.z >= 0 ? 1 : -1;
      for (const i of w.I) {
        if (i.dead || !i.vis || i.op <= 0.01) continue;
        const A = D.a[i.k.split('~')[0] + ':' + i.an]; if (!A) continue;   // los efectos genéricos (golpes, polvo...) los pone el Versus
        const g = A.f[Math.min(i.fi, A.f.length - 1)], T = ZMoves.tex('fxe', g[0], 'v'); if (!T) continue;
        let s = on.get(i); if (!s) { s = P.pop() || this.zSprite(); on.set(i, s); } seen.add(i);
        s.setSheet(T); s.poseRect({ pg: g[0], x: g[1], y: g[2], w: g[3], h: g[4], ax: g[5], ay: g[6] }, (sg < 0) !== !!i.mir, Math.abs(i.sx), Math.abs(i.sy), 1 / ZC.SPR);
        s.u.uRoll.value = (sg > 0 ? -1 : 1) * i.ang * Math.PI / 180; s.u.uPv.value = 1; s.u.uAlpha.value = i.op; s.u.uRight.value.copy(R);
        const a = (i.x - ZC.X0) * ZC.PX; s.mesh.position.set(z.ox + z.nx * a, (ZC.Y0 - i.y) * ZC.PX, z.oz + z.nz * a); s.mesh.visible = true;
      }
    }
    for (const [e, s] of on) if (!seen.has(e)) { s.mesh.visible = false; s.u.uRoll.value = 0; s.u.uPv.value = 0; s.u.uAlpha.value = 1; P.push(s); on.delete(e); }
  }
  zFxStep(dt) {
    const L = this.zfx; if (!L) return;
    for (let n = L.length - 1; n >= 0; n--) {
      const q = L[n]; q.t += dt;
      if (q.t >= q.T) { if (q.s) { q.s.mesh.visible = false; (this.zPool || (this.zPool = [])).push(q.s); } L.splice(n, 1); continue; }
      const F = q.loop ? ZMoves.fx(q.a, q.t) : ZMoves.fxAt(q.a, q.t), T = F && ZMoves.tex('fx', F.pg, 'v'); if (!T) continue;
      if (!q.s) q.s = (this.zPool && this.zPool.pop()) || this.zSprite();
      const k = q.d ? Math.min(1, q.t / q.T) : 0, p = q.d ? q.o.map((v, i) => v + (q.d[i] - v) * k) : q.o;
      q.s.setSheet(T); q.s.poseRect(F, false, 1, 1, q.k); q.s.u.uRight.value.copy(this.actors[0].spr.u.uRight.value);
      q.s.mesh.position.set(p[0], p[1] - (q.d ? (F.h / 2 - (F.h - F.ay)) * VS_U * q.k : 0), p[2]); q.s.mesh.visible = true;
    }
  }

  /* ---------------- Menú de selección ---------------- */
  roster() { return vsRoster(); }
  /** Equipos: solo contra la CPU, a dos jugadores y en el entrenamiento */
  teamOk() { return ['cpu', 'local', 'train'].includes(this.cfg.mode); }
  teamSize() { return this.teamOk() ? this.cfg.team || 1 : 1; }
  /** Rellena los huecos del equipo que falten con luchadores al azar (sin repetir) */
  fillMates() {
    const c = this.cfg, R = this.roster(); if (!c.mates) c.mates = [[], []];
    for (let i = 0; i < 2; i++) { const used = new Set([c.pick[i].id].concat(c.mates[i])); while (c.mates[i].length < 2) { const left = R.filter((x) => !used.has(x.id)), m = left[(Math.random() * left.length) | 0] || R[0]; c.mates[i].push(m.id); used.add(m.id); } }
  }                                     // los 37 de Z Legends 3, todos desde el principio (versus/roster.js)
  open() {
    const g = this.g; if (this.active) return;
    VsBinds.load(); this.refreshHint();
    this.active = true; this.prevState = g.state; g.state = 'versus'; g.releaseMouse && g.releaseMouse();
    g.ui.el.menu.style.display = 'none'; g.ui.el.hud.style.display = 'none';
    this.el.classList.add('on'); const R = this.roster(), c = this.cfg; if (!c.team) c.team = 1;
    if (!c.pick[0] || !R.some((x) => x.id === c.pick[0].id)) c.pick[0] = { id: (R.find((x) => x.bid === Save.d.sel) || R[0]).id, f: 0 };
    if (!c.pick[1] || !R.some((x) => x.id === c.pick[1].id)) c.pick[1] = { id: (R[1] || R[0]).id, f: 0 };
    if (c.mates) c.mates = c.mates.map((m) => m.filter((id) => R.some((x) => x.id === id))); this.fillMates();
    this.showSelect(); SFX.play('tp');
  }
  showSelect() {
    VsSplash.hide(true); this.clearFight(); this.sim = null; this.paused = false; this.ui.pause.classList.remove('on'); this.ui.end.classList.remove('on'); this.el.classList.remove('cine');
    for (const k of ['.top', '.hint', '.cmb.l', '.cmb.r', '.tc']) for (const n of this.el.querySelectorAll(k)) n.style.display = 'none';
    this.ui.trn.classList.remove('on'); this.trn = null; this.ui.tut.classList.remove('on'); this.tuto = null; this.ui.sty.classList.remove('on'); this.story = null; this.el.classList.remove('story'); if (this.touch) this.touch.clear(); this.ui.vq.classList.remove('on'); this.ui.end.classList.remove('win');
    this.ui.sel.classList.add('on'); EntryFx.seen.vs0 = EntryFx.seen.vs1 = null; this.renderSelect(); SFX.music('select'); if (typeof LocalAudio !== 'undefined') LocalAudio.preload();   // al entrar, las entradas vuelven a reproducirse
  }
  renderSelect() {
    if (this.cfg.mode === 'story') { if (!this.noSel) this.toStoryMenu(); return; }   // Historia: se elige en el menú de libros (ui.renderVsLegend)
    const c = this.cfg, R = this.roster(), lad = c.mode === 'ladder', trn = c.mode === 'train', tut = c.mode === 'tuto', sto = false, L = VS_TOWER.levels[c.level] || VS_TOWER.levels.normal, tab = c.tab || 'grid';
    const seg = (k, list) => '<div class="vseg">' + list.map(([v, t]) => '<button data-v="set" data-a="' + k + ':' + v + '"' + (String(c[k]) === String(v) ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</div>';
    this.stepL = {};                                                     // selector «‹ valor ›» de cada ajuste (cmd 'step')
    const step = (t, k, list) => { this.stepL[k] = list.map((x) => x[0]); const cur = list.find((x) => String(x[0]) === String(c[k])) || list[0];
      return '<div class="vstp"><span>' + t + '</span><button data-v="step" data-a="' + k + ':-1" aria-label="' + t + ': anterior">‹</button><b>' + cur[1] + '</b><button data-v="step" data-a="' + k + ':1" aria-label="' + t + ': siguiente">›</button></div>'; };
    const onl = c.mode === 'online', net = this.net || (this.net = new VsNet(this));
    if (onl) { c.side = 0; c.slot = 0; if (net.myPick && !net.live) { c.pick[0] = net.myPick; net.myPick = null; } if (net.peer) c.pick[1] = net.peer.pick; }
    else if (net.tr) net.close();                                        // al cambiar de modo se sale de la sala
    const p2 = c.mode === 'cpu' ? 'CPU' : trn ? 'Rival de práctica' : onl ? (net.peer ? escHtml(net.peer.name) : 'Rival en línea') : 'Jugador 2';
    // Ficha de un luchador: retrato, formas (se elige con cuál empieza), pasiva y la Ultimate de cada forma
    const panel = (i) => {
      const ts = this.teamSize(), sl = c.side === i ? c.slot || 0 : 0;
      const ch = sl ? vsCharById(c.mates[i][sl - 1]) : vsCharById(c.pick[i].id), fi = sl ? 0 : c.pick[i].f, f = ch.forms[fi] || ch.forms[0], pas = ch.zl ? null : vsPas(ch);
      const tm = ts > 1 ? '<div class="tms">' + [c.pick[i].id].concat(c.mates[i].slice(0, ts - 1)).map((id, k) => { const m = vsCharById(id); return '<button data-v="slot" data-a="' + i + ':' + k + '"' + (c.side === i && (c.slot || 0) === k ? ' class="on"' : '') + '><canvas width="40" height="40" data-pt="' + m.forms[0].sheet + '"></canvas><span>' + (k + 1) + '</span></button>'; }).join('') + '</div>' : '';
      // técnicas de la forma con la que empieza (sus 4 especiales y su Ultimate) y sus transformaciones como retratos
      const tq = '<div class="tqw">' + vsTechHtml(ch, fi) + '</div>';
      const fms = ch.forms.length > 1 ? '<h4>Transformaciones</h4><div class="fic">' + ch.forms.map((g, n) => '<span class="' + (n === fi ? 'on' : '') + '" title="' + nice(g.name) + '"><canvas width="44" height="44" data-pt="' + g.sheet + '"></canvas></span>' + (n < ch.forms.length - 1 ? '<i>›</i>' : '')).join('') + '</div>' : '';
      return '<section class="fp p' + i + (c.side === i ? ' on' : '') + '" data-v="side" data-a="' + i + '" tabindex="0"><span class="who">' + (i ? p2 : 'Jugador 1') + '</span>' + tm +
        '<canvas class="ped" data-ped="' + i + '"></canvas><div class="fpn"><h3>' + nice(ch.name) + '</h3><div class="zfm">' + nice(f.name) + '</div></div>' +
        (pas ? '<h4>Habilidad única</h4><div class="psv"><b>' + pas.name + '</b>' + pas.info + '</div>' : '') + tq + fms + '</section>';
    };
    const tower = '<section class="fp tw"><span class="who">La Torre</span><h3 style="margin-top:14px">' + VS_TOWER.n + ' rivales</h3><div class="twi">Rivales al azar, cada uno más duro que el anterior. El último es un <b>jefe</b> que ya llega transformado. Tienes una continuación.<br><br>Ganas zeni y cristales en cada victoria, y <b>' + L.cry + ' cristales</b> al superarla' +
      (VsStats.d().tower[c.level] ? '' : ' (<b>el doble</b> la primera vez)') + '.</div></section>';
    const inT = (i, id) => c.pick[i].id === id || (this.teamSize() > 1 && c.mates[i].slice(0, this.teamSize() - 1).includes(id));
    const grid = '<div class="grid">' + R.map((ch) => '<button data-v="char" data-a="' + ch.id + '" class="' + (inT(0, ch.id) ? 'p0 ' : '') + (!lad && inT(1, ch.id) ? 'p1' : '') + '" title="' + nice(ch.name) + (ch.zl ? ' · ' + nice(ch.forms[0].name) : '') + '"><canvas width="74" height="74" data-pt="' + ch.forms[0].sheet + '"></canvas><em>' +
      (inT(0, ch.id) ? 'J1' : '') + (!lad && inT(1, ch.id) ? (inT(0, ch.id) ? '+' : '') + (c.mode === 'cpu' ? 'CPU' : trn ? 'Rival' : 'J2') : '') + '</em></button>').join('') +
      '<button data-v="rnd" class="rnd" title="Luchador al azar"><b>?</b><em>Al azar</em></button></div>';
    const tutoCard = '<section class="fp tw"><span class="who">Tutorial</span><h3 style="margin-top:14px">' + VS_TUTO.length + ' lecciones</h3><div class="twi">Aprende paso a paso todo lo del Versus: moverte y volar, combos, ganchos, disparos cargados, <b>guardia perfecta</b>, <b>esquiva perfecta</b>, agarres, la Ultimate, cómo <b>desviar</b> una Ultimate rival y el <b>choque de Ultimates</b>.<br><br>Cada lección te dice qué hacer y con qué teclas, y se supera sola. Puedes saltar o repetir las que quieras.</div></section>';
    const opt = (t, h) => '<span>' + t + '</span>' + h;
    this.ui.sel.innerHTML = '<header><button class="back" data-v="exit">◀ Salir</button><h1>¡Modo Versus!</h1><nav class="vseg modes">' + [['story', 'Historia'], ['cpu', 'Contra la CPU'], ['local', '2 jugadores'], ['online', 'En línea'], ['ladder', 'Torre'], ['train', 'Entrenamiento'], ['tuto', 'Tutorial']].map(([v, t]) => '<button data-v="set" data-a="mode:' + v + '"' + (c.mode === v ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</nav></header>' +
      panel(0) +
      '<div class="mid"><div class="tabs">' + [['grid', sto ? 'Capítulos' : 'Luchadores'], ['keys', 'Controles'], ['stats', 'Historial']].map(([v, t]) => '<button data-v="tab" data-a="' + v + '"' + (tab === v ? ' class="on"' : '') + '>' + t + '</button>').join('') +
        (tab === 'grid' && !sto ? '<span>Eliges para ' + (c.side ? (c.mode === 'cpu' ? 'la CPU' : trn ? 'el rival de práctica' : 'el jugador 2') : 'el jugador 1') + '</span>' : '') + '</div>' +
        '<div class="pane">' + (tab === 'keys' ? this.keysPane() : tab === 'stats' ? VsStats.html(c.pick[0].id) : grid) + '</div>' +
        '<div class="opts">' + (onl ? this.lobbyBar() : '') + (onl && net.role === 1 ? '<p class="onh">El anfitrión elige las rondas y la arena.</p>' : '') + (this.teamOk() ? step('Combate', 'team', [[1, '1 contra 1'], [2, '2 contra 2'], [3, '3 contra 3']]) : '') + (sto ? '' : c.mode === 'cpu' || lad ? step('Dificultad', 'level', [['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']]) : '') +
          (trn ? step('El rival', 'dummy', Object.keys(VS_DUMMY).map((k) => [k, VS_DUMMY[k]])) + step('Ki', 'tki', [['1', 'Infinito'], ['0', 'Normal']]) + step('Barra de transformación', 'ttm', [['1', 'Llena'], ['0', 'Normal']]) : '') +
          (trn || tut || sto || this.teamSize() > 1 || (onl && net.role === 1) ? '' : step('Rondas para ganar', 'rounds', [[1, '1'], [2, '2'], [3, '3']])) +
          (lad || tut || sto || (onl && net.role === 1) ? '' : (() => { const k = c.arena, A = VS_ARENAS[k], url = A ? vsArenaShot(this.g, k) : null;   // la arena: tarjeta con su foto
            this.stepL.arena = Object.keys(VS_ARENAS).concat(['azar']);
            return '<div class="vac">' + (url ? '<img alt="" src="' + url + '">' : '<i>?</i>') + '<button data-v="step" data-a="arena:-1" aria-label="Arena anterior">‹</button><div><span>Arena</span><b>' + (A ? A.name : 'Al azar') + '</b></div><button data-v="step" data-a="arena:1" aria-label="Arena siguiente">›</button></div>'; })()) + '</div>' +
        '<button class="fight" data-v="fight"' + (onl && !(net.peer && net.role === 0) ? ' disabled' : '') + '>' + (onl ? (!net.peer ? 'Esperando a un rival…' : net.role ? 'Esperando al anfitrión…' : '¡A luchar en línea!') : lad ? '¡Subir a la Torre!' : trn ? '¡A entrenar!' : tut ? '¡Empezar el tutorial!' : sto ? '¡Jugar capítulo!' : '¡A luchar!') + '</button></div>' +
      (lad ? tower : tut ? tutoCard : onl && !net.peer ? this.lobbyCard() : panel(1));
    for (const cv of this.ui.sel.querySelectorAll('canvas[data-pt]')) this.portrait(cv, cv.dataset.pt);
    for (const cv of this.ui.sel.querySelectorAll('canvas[data-full]')) this.portrait(cv, cv.dataset.full, true);
    this.selMount();
  }
  /** Peanas de los dos lados (versus/vsel.js) y vista previa al pasar por la rejilla */
  selMount() {
    const c = this.cfg, el = this.ui.sel, P = this.peds || (this.peds = [new VsPed(0), new VsPed(1)]), first = !this.pedOn;
    for (const cv of el.querySelectorAll('canvas[data-ped]')) {
      const i = +cv.dataset.ped, ts = this.teamSize(), sl = c.side === i ? c.slot || 0 : 0, id = sl ? c.mates[i][sl - 1] : c.pick[i].id;
      P[i].cv = cv; P[i].hov = null; P[i].pick(id, !first);
    }
    this.pedOn = true;
    for (const b of el.querySelectorAll('.grid button[data-v="char"]')) {
      const sec = () => el.querySelector('.fp.p' + (c.side || 0)), h3 = () => sec() && sec().querySelector('.fpn h3'), zf = () => sec() && sec().querySelector('.fpn .zfm');
      const on = () => { P[c.side || 0].hover(b.dataset.a); const ch = vsCharById(b.dataset.a), H = h3(), Z = zf();   // el nombre del panel también cambia
        const Q = sec() && sec().querySelector('.tqw');
        if (H && ch) { if (H.dataset.k === undefined) { H.dataset.k = H.textContent; Z.dataset.k = Z.textContent; if (Q) Q.dataset.k = Q.innerHTML; } H.textContent = nice(ch.name); Z.textContent = nice(ch.forms[0].name); if (Q) Q.innerHTML = vsTechHtml(ch, 0); } };
      const off = () => { P[c.side || 0].hover(null); const H = h3(), Z = zf(), Q = sec() && sec().querySelector('.tqw');
        if (H && H.dataset.k !== undefined) { H.textContent = H.dataset.k; Z.textContent = Z.dataset.k; if (Q && Q.dataset.k !== undefined) Q.innerHTML = Q.dataset.k; delete H.dataset.k; delete Z.dataset.k; if (Q) delete Q.dataset.k; } };
      b.addEventListener('mouseenter', on); b.addEventListener('focus', on); b.addEventListener('mouseleave', off); b.addEventListener('blur', off);
    }
    if (this.pedRaf) return;
    let last = performance.now();
    const loop = () => {
      if (!this.active || !this.ui.sel.classList.contains('on')) { this.pedRaf = 0; this.pedOn = false; return; }
      const now = performance.now(), dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
      for (const p of P) { p.step(dt); p.draw(); }
      this.pedRaf = requestAnimationFrame(loop);
    };
    this.pedRaf = requestAnimationFrame(loop);
  }
  /** Retrato: el busto del primer fotograma de la hoja, ampliado sin suavizar */
  portrait(cv, sheet, full) {
    vsTexture(sheet).then((s) => {
      if (!s) return; const g = cv.getContext('2d'), d = s.d, w = full ? Math.min(d.w, d.h) * 0.94 : d.w * 0.62, h = w, x = (d.w - w) / 2, y = full ? Math.max(0, d.h * (1 - (d.anc || 0)) - h) : Math.max(0, d.h * (1 - (d.anc || 0)) - d.h * 0.82);   // full: cuerpo entero (ficha de selección)
      g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(s.tex.image, x, y, w, h, 0, 0, cv.width, cv.height);
    });
  }
  cmd(v, a) {
    const c = this.cfg;
    if (v === 'set') { const [k, val] = a.split(':'); c[k] = k === 'rounds' || k === 'team' ? +val : val; if (k === 'team') { c.slot = 0; this.fillMates(); } if (c.mode === 'ladder' || c.mode === 'tuto' || c.mode === 'story') c.side = 0; if (k === 'mode' && val === 'story') c.tab = 'grid'; this.renderSelect(); }
    else if (v === 'side') { c.side = +a; this.renderSelect(); }
    else if (v === 'step') { const [k, d] = a.split(':'), L = this.stepL && this.stepL[k]; if (!L) return; const n = L.length, at = Math.max(0, L.findIndex((x) => String(x) === String(c[k]))); this.cmd('set', k + ':' + L[(at + +d + n) % n]); }
    else if (v === 'rnd') { const R = this.roster(); this.cmd('char', R[(Math.random() * R.length) | 0].id); }
    else if (v === 'slot') { const [i, k] = a.split(':'); c.side = +i; c.slot = +k; SFX.play('ki'); this.renderSelect(); }
    else if (v === 'char') { if (this.teamSize() > 1 && c.slot > 0) c.mates[c.side][c.slot - 1] = a; else c.pick[c.side] = { id: a, f: 0 };
      if (c.mode === 'online' && this.net) this.net.pickChanged();
      if (this.teamSize() > 1) c.slot = Math.min(this.teamSize() - 1, (c.slot || 0) + 1);   /* pasa al siguiente hueco del equipo */ SFX.play('ki'); const pane = this.ui.sel.querySelector('.pane'), top = pane ? pane.scrollTop : 0; this.renderSelect(); const p2 = this.ui.sel.querySelector('.pane'); if (p2) p2.scrollTop = top; }   // sin perder el punto de la lista
    else if (v === 'form') { const [i, n] = a.split(':'); c.side = +i; c.pick[c.side].f = +n; this.renderSelect(); }
    else if (v === 'tab') { c.tab = a; this.renderSelect(); }
    else if (v === 'bind') this.startBind(+a[0], a.slice(2));
    else if (v === 'bindreset') { VsBinds.reset(); Save.write(); this.refreshHint(); this.renderSelect(); }
    else if (v === 'fight' && c.mode === 'story' && !this.sim && !VsStoryData.open(...this.storySel())) return;   // capítulo bloqueado
    else if (v === 'fight' && c.mode === 'online') {                    // en línea: el anfitrión fija semilla, arena y rondas y avisa al rival
      const N = this.net; if (!N || !N.peer || N.role !== 0 || this.loading) return; const AK = Object.keys(VS_ARENAS);
      const m = { k: 'start', seed: (Math.random() * 1e9) | 0, arena: c.arena === 'azar' || !VS_ARENAS[c.arena] ? AK[(Math.random() * AK.length) | 0] : c.arena, rounds: c.rounds, p: [c.pick[0], N.peer.pick] };
      N.send(m); this.netStart(m);
    }
    else if (v === 'fight') { if (c.mode === 'ladder') { this.tw = VS_TOWER.build(this.roster(), c.pick[0].id, VS_TOWER.levels[c.level] ? c.level : 'normal'); VsStats.d().towerRuns++; } this.splash(); this.start(); }
    else if (v === 'rematch') this.start();
    else if (v === 'next' && this.tw) { this.tw.i++; this.splash(); this.start(); }                    // Torre: siguiente rival
    else if (v === 'retry' && this.tw && this.tw.cont > 0) { this.tw.cont--; this.start(); }
    else if (v === 'trn' && this.trn && this.sim) {                                       // ajustes del entrenamiento, en caliente
      const s = this.sim, K = Object.keys(VS_DUMMY);
      if (a === 'dummy') { c.dummy = K[(K.indexOf(c.dummy) + 1) % K.length]; this.inputs[1] = new VsDummy(c.dummy); }
      else if (a === 'ki') c.tki = c.tki === '1' ? '0' : '1';
      else if (a === 'tm') c.ttm = c.ttm === '1' ? '0' : '1';
      else if (a === 'pos' && !s.ult && !s.tr) { s.f[0].reset(7); s.f[1].reset(-7); s.shots.length = 0; s.blasts.length = 0; }
      else if (a === 'base') { this.start(); return; }
      SFX.play('ki'); this.renderTrn();
    }
    else if (v === 'tuto' && this.tuto) this.tuto.cmd(a);
    else if (v === 'stnext' && this.story) this.story.nextLine();
    else if (v === 'stskip' && this.story) this.story.skipTalk();
    else if (v === 'stgo' && this.story) { const n = this.story.next(); if (n) { VsStoryData.d().sel = n; this.start(); } else this.showSelect(); }
    else if (v === 'reselect' || v === 'lobby') { if (this.net) this.net.live = false; this.showSelect(); }
    else if (v === 'nethost') this.net.host();
    else if (v === 'netjoin') { const i = this.ui.sel.querySelector('#netCode'); this.net.join(i ? i.value : ''); }
    else if (v === 'netleave') { this.net.close(); this.renderSelect(); }
    else if (v === 'pause') { if (!this.sim || this.sim.phase === 'end') return; this.paused = true; SFX.play('pause', true); this.mlP = 0; this.renderMoves(); this.ui.pause.classList.add('on'); if (this.touch) this.touch.clear(); }
    else if (v === 'mlp') { this.mlP = +a; this.renderMoves(); }
    else if (v === 'resume') { this.paused = false; SFX.play('pause', false); this.ui.pause.classList.remove('on'); }
    else if (v === 'exit') this.close();
  }
  /* ---------------- En línea (versus/net.js) ---------------- */
  /** Tarjeta de la sala (lado derecho) mientras no hay rival */
  lobbyCard() {
    const N = this.net;
    if (!N.ready) return '<section class="fp tw onl"><span class="who">En línea</span><h3 style="margin-top:14px">Sin conexión</h3><div class="twi">El modo en línea necesita internet y el servidor del juego. Revisa tu conexión y vuelve a entrar.</div></section>';
    if (N.st === 'wait') return '<section class="fp tw onl"><span class="who">' + (N.role ? 'Uniéndote…' : 'Tu sala') + '</span><div class="onc">' + N.room + '</div><div class="twi">' + (N.role ? 'Buscando la sala…' : 'Pásale este código a tu amigo. Cuando entre, aparecerá aquí su luchador.') + '</div><div class="vseg"><button data-v="netleave">Salir de la sala</button></div></section>';
    return '<section class="fp tw onl"><span class="who">En línea</span><h3 style="margin-top:14px">Lucha contra un amigo</h3><div class="twi">Uno crea la sala y le pasa el código al otro. El que la crea elige la arena y las rondas.</div>' +
      '<div class="vseg"><button data-v="nethost">Crear sala</button></div><div class="onj"><input id="netCode" maxlength="4" placeholder="CÓDIGO" autocomplete="off" aria-label="Código de la sala"><button data-v="netjoin">Unirme</button></div>' +
      (N.msg ? '<p class="onm" role="status">' + N.msg + '</p>' : '') + '</section>';
  }
  /** Franja de estado de la sala (encima de las opciones) */
  lobbyBar() {
    const N = this.net; if (!N.peer) return '';
    return '<div class="onb"><span>Sala <b>' + N.room + '</b> · ' + (N.role ? 'te has unido a la sala de ' : 'conectado con ') + '<b>' + escHtml(N.peer.name) + '</b></span><button data-v="netleave">Salir</button></div>';
  }
  /** Empieza un combate en línea con lo que ha fijado el anfitrión (m: semilla, arena, rondas y luchadores; índice 0 = anfitrión) */
  netStart(m) {
    const c = this.cfg, N = this.net; if (this.loading) return;
    N.myPick = c.pick[0]; N.peerReady = false; this.netM = m;
    c.pick = [m.p[0], m.p[1]]; c.arena = m.arena; c.rounds = m.rounds; c.team = 1;
    this.splash(); this.start();
  }
  /** El rival se ha desconectado en mitad del combate */
  netLost() { this.netStop('El rival se ha desconectado'); }
  netDesync() { this.netStop('La partida se ha desincronizado', 'Los dos juegos han dejado de ver lo mismo (suele pasar con navegadores distintos). Volved a la sala y empezad otra.'); }
  netStop(h2, p) {
    if (!this.sim) return; this.paused = true; if (this.net) this.net.live = false;
    this.ui.end.firstChild.innerHTML = '<h2>' + h2 + '</h2><p>' + (p || 'El combate se ha cortado.') + '</p><div class="bt"><button class="go" data-v="lobby">Volver a la sala</button><button data-v="exit">Salir al menú</button></div>';
    this.ui.end.classList.add('on');
  }
  /** Pantalla «VS» antes de empezar (contra la CPU, a dos jugadores y en la Torre) */
  splash() {
    const c = this.cfg; if (this.loading || !['cpu', 'local', 'ladder', 'online'].includes(c.mode)) return;
    const p2id = c.mode === 'ladder' ? this.tw && this.tw.foes[this.tw.i] && this.tw.foes[this.tw.i].id : c.pick[1].id; if (!p2id) return;
    const A = c.mode === 'ladder' ? 'La Torre · rival ' + (this.tw.i + 1) + ' de ' + this.tw.foes.length : c.arena === 'azar' ? 'Arena al azar' : VS_ARENAS[c.arena] ? VS_ARENAS[c.arena].name : '';
    VsSplash.show(this.el, [c.pick[0].id, p2id], c.mode === 'cpu' || c.mode === 'ladder' ? 'CPU' : c.mode === 'online' && this.net && this.net.peer ? escHtml(this.net.peer.name) : 'Jugador 2', A);
  }
  close() {
    if (this.bindOff) this.bindOff();
    if (this.net) this.net.close(); const g = this.g; this.clearFight(); this.sim = null; this.active = false; this.el.classList.remove('on', 'cine'); this.ui.sel.classList.remove('on');
    if (this.cfg.mode === 'story') this.cfg.mode = 'cpu';             // la historia se elige en el menú de libros: al volver al Versus, contra la CPU
    g.ui.el.menu.style.display = ''; g.ui.el.hud.style.display = ''; g.toMenu();
  }

  /* ---------------- Combate ---------------- */
  async start() {
    if (this.loading && performance.now() - this.loadT < 20000) return;   // (una carga colgada más de 20 s no bloquea el botón para siempre)
    this.loading = true; this.loadT = performance.now();
    const tok = this.stTok = {};                                         // solo sigue el último intento
    try { await this.start2(tok); } catch (e) {
      console.error('Versus: no se pudo empezar el combate', e); this.loading = false; VsSplash.hide(true);
      if (this.active && !this.sim) this.showSelect();
    }
  }
  async start2(tok) {
    const c = this.cfg, tw = c.mode === 'ladder' ? this.tw : null, tuto = c.mode === 'tuto', train = c.mode === 'train' || tuto, AK = Object.keys(VS_ARENAS);
    const sto = c.mode === 'story', SC = sto ? (() => { const [si, ci] = this.storySel(); return VS_STORY[si].ch[ci]; })() : null;
    let picks = sto ? [{ id: SC.p[0], f: SC.p[1] }, { id: SC.r[0], f: SC.r[1] }] : [c.pick[0], tw ? tw.foes[tw.i] : tuto ? { id: this.roster().some((x) => x.id === 'zl_goku') ? 'zl_goku' : c.pick[1].id, f: 0 } : c.pick[1]];   // tutorial: el rival es Goku (su Kamehameha se puede desviar)
    if (!train) picks = picks.map((p) => {                               // Gogeta y Vegetto entran fusionándose: empiezan en esa forma
      const ch = vsCharById(p.id); if (!ch || VS_FUSION_START.includes((ch.forms[p.f] || {}).sheet)) return p;
      const k = ch.forms.findIndex((f, i) => i > p.f && VS_FUSION_START.includes(f.sheet) && SPRITE_DATA[f.sheet]); return k > 0 ? { id: p.id, f: k } : p;
    });
    // Equipos (como en Z Legends 3): 2 o 3 por bando. Cada miembro con su cadena de formas, sus hojas y sus intros
    if (window.LATE_P && !window.LATE_OK) await Promise.race([window.LATE_P, new Promise((r) => setTimeout(r, 2500))]);   // intros e impact frames (segundo plano, index.html): son opcionales, no se esperan más de 2,5 s
    const onl = c.mode === 'online' && this.netM, tsz = !sto && !tw && !tuto && !onl && c.team > 1 ? c.team : 1;
    const teams = picks.map((p, i) => [vsChain(vsCharById(p.id), p.f)].concat(tsz > 1 ? ((c.mates && c.mates[i]) || []).slice(0, tsz - 1).filter((id) => vsCharById(id)).map((id) => vsChain(vsCharById(id), 0)) : []));
    const tSheets = await Promise.all(teams.map((T) => Promise.all(T.map((ch) => Promise.all(ch.map((d) => vsTexture(d.sheet)))))));
    const tIntros = await Promise.all(teams.map((T) => Promise.all(T.map((ch) => Promise.all(ch.map((d) => FormIntros.has(d.id, d.ix) ? vsTexture(FormIntros.name(d.id, d.ix)) : null))))));   // intro de cada forma (entrada y transformación)
    const chains = teams.map((T) => T[0]), sheets = tSheets.map((t) => t[0]), intros = tIntros.map((t) => t[0]);
    if (VsSplash.el) await VsSplash.wait(1600);                        // pantalla «VS»: se ve entera aunque todo esté ya cargado
    if (tok !== this.stTok) return;                                    // otro intento lo ha sustituido
    this.loading = false; if (!this.active || sheets.some((s) => !s[0])) { VsSplash.hide(true); return; }
    chains.forEach((ch, i) => { const n = sheets[i].findIndex((s) => !s); if (n > 0) { ch.length = n; sheets[i].length = n; } });   // si una hoja no carga, la cadena acaba antes
    if (sto && (SC.hp || SC.pow)) chains[1] = chains[1].map((d) => Object.assign({}, d, { hp: d.hp * (SC.hp || 1), pow: d.pow * (SC.pow || 1) }));   // historia: rival reforzado (también tras transformarse)
    const defs = chains.map((ch) => ch[0]);
    this.clearFight(); const g = this.g, r = g.renderer;
    // Estado del renderizador que tocamos: se guarda y se devuelve al salir
    this.saved = { auto: r.shadowMap.autoUpdate, clear: r.getClearColor(new THREE.Color()).getHex(), pr: r.getPixelRatio() }; r.shadowMap.autoUpdate = true;
    // Resolución propia: el versus solo dibuja dos luchadores, así que va a la del dispositivo (hasta 2,5×; en BAJA, 1,5×).
    // Con la de Supervivencia (1,5× como mucho en móvil, y la calidad automática la baja hasta 0,6×) los sprites salían borrosos
    { const dpr = window.devicePixelRatio || 1, pr = Math.max(1, Math.min(dpr, Save.d.opt.quality === 'low' ? 1.5 : 2.5)); r.setPixelRatio(pr); r.setSize(window.innerWidth, window.innerHeight, false); }
    const scene = this.scene = new THREE.Scene(), low = Save.d.opt.quality === 'low';
    // La Torre cambia de arena en cada combate
    this.arena = new VsArena(scene, sto && VS_ARENAS[SC.ar] ? SC.ar : tw || c.arena === 'azar' ? AK[(Math.random() * AK.length) | 0] : c.arena, low); this.cam = new VsCamera(); this.post = low ? null : new VsPost(r);
    this.fxA = new VsParticles(scene, 700, false, 3); this.fx = new VsParticles(scene, 1100, true, 9); this.beam = new VsBeam(scene); this.beam2 = new VsBeam(scene);
    this.actors = chains.map((ch, i) => new VsActor(this, ch, sheets[i]));
    this.actors.forEach((a, i) => { a.intros = intros[i].slice(0, a.chain.length); a.ti = 0;
      a.team = teams[i].map((ch, k) => ({ chain: ch, sheets: tSheets[i][k], intros: tIntros[i][k].slice(0, ch.length), zid: ch.map((d) => (/^z_/.test(d.sheet) ? d.sheet.slice(2) : null)) })); });
    {                                                                    // técnicas, entradas y victorias de Z Legends 3: se esperan (4 s como mucho) para que la entrada salga bien
      const L = []; this.actors.forEach((a, i) => { a.zid = a.chain.map((d) => (/^z_/.test(d.sheet) ? d.sheet.slice(2) : null)); a.zid.forEach((c) => { if (c) { L.push(ZMoves.load(c)); ZSnd.load(c); } }); a.chain.forEach((d) => { const X = window.ZMOVE_X && ZMOVE_X[d.id + '/' + d.form]; if (X) { L.push(ZMoves.load(X[0])); ZSnd.load(X[0]); } }); }); L.push(ZMoves.load('fx')); L.push(ZMoves.load('fxe')); L.push(zeLoad());   // fxe: efectos que crean las técnicas (bola de Hakai, portales...)
      { const z0 = this.actors[0].zid, z1 = this.actors[1].zid; if (z0.some((a) => z1.some((b) => a && b && ZDFL.pair(a, b)))) ZDFL.load().then(() => { for (const n in window.ZDF || {}) if (z0.includes(ZDF[n].w) && z1.includes(ZDF[n].l) || z1.includes(ZDF[n].w) && z0.includes(ZDF[n].l)) ZDFL.sounds(n); }); }   // Dramatic Finish posible: su guion y sus voces
      this.actors.forEach((a) => { a.team[0].zid = a.zid; for (const M of a.team.slice(1)) for (const cz of M.zid) if (cz) { L.push(ZMoves.load(cz)); ZSnd.load(cz); } });   // los compañeros, también
      await Promise.race([Promise.all(L), new Promise((r) => setTimeout(r, onl ? 15000 : 4000))]);   // en línea, los dos tienen que tener las mismas técnicas cargadas
      if (tok !== this.stTok) return;
    }
    teams.forEach((T) => T.forEach((ch) => ch.forEach((d) => ImpactArt.load(d.id, d.ix))));          // impact frames (transformación y Ultimate)
    this.ghosts = []; for (let i = 0; i < 14; i++) { const s = new VsSprite(scene, false); s.mesh.visible = false; s.life = 0; s.mesh.renderOrder = 2; this.ghosts.push(s); }
    this.iS = chains.map((ch) => { const z = vsZIntro(ch[0].sheet); return z ? z.len : VS_INTRO_SLOT; }); this.iEnd = this.iS[0] + this.iS[1];   // segundos de entrada de cada uno
    this.el.classList.toggle('team', tsz > 1);
    this.sim = new VsSim(tsz > 1 ? teams[0] : chains[0], tsz > 1 ? teams[1] : chains[1], { seed: onl ? this.netM.seed : (Math.random() * 1e9) | 0, rounds: train || sto || tsz > 1 ? 1 : c.rounds, noKO: train, noTime: train, intro: train ? 0 : this.iEnd + 2.3, time: sto && SC.goal === 'survive' ? SC.sec : undefined, survive: sto && SC.goal === 'survive' });
    this.intro = train ? null : { s: [{}, {}], q: -1 }; this.fin = null; if (this.dfx) { this.dfx.finish(); this.dfx = null; } this.vic = null; this.ui.vq.classList.remove('on'); this.ui.end.classList.remove('win'); this.ids = picks.map((p) => p.id);
    if (this.intro) { this.el.classList.add('cine'); this.ui.ultBox.classList.add('off'); }
    const p1 = new VsMulti([new VsKeyboard(VS_KEYS[0]), new VsGamepad(0)].concat(this.touch ? [this.touch] : []));
    // Repetición del golpe final: se guardan las órdenes de cada paso (CPU incluida) para volver a simular el combate al acabar.
    // Solo en combates normales (CPU, 2 jugadores, torre): en historia, tutorial y práctica hay ayudas que tocan la simulación por fuera
    this.rp = null; this.realSim = null;
    this.rec = !sto && !tuto && !train ? { A: tsz > 1 ? teams[0] : chains[0], B: tsz > 1 ? teams[1] : chains[1], opt: Object.assign({}, this.sim.o), cmds: [], px: [], ko: -1 } : null;
    this.sim.rng = vsRng(this.sim.o.seed);
    this.localIn = p1;
    if (onl) { const N = this.net; N.begin(); this.inputs = [{ read: () => N.cmd(0) }, { read: () => N.cmd(1) }]; } else
    this.inputs = [p1, sto ? new VsAI(vsAiMix(SC.lvl)) : tw ? VS_TOWER.ai(tw) : tuto ? new VsTutorDummy() : train ? new VsDummy(c.dummy) : c.mode === 'cpu' ? new VsAI(c.level) : new VsMulti([new VsKeyboard(VS_KEYS[1]), new VsGamepad(1)])];
    this.run = { tr: 0, ult: 0, sup: 0, parry: 0, maxCombo: 0, maxDmg: 0 };       // lo que hace el jugador 1 en este combate (estadísticas)
    this.trn = train && !tuto ? { cmb: 0, dmg: 0, max: 0 } : null; this.sfx2 = c.mode === 'local' ? '' : sto ? ' · HISTORIA' : tuto ? ' · TUTORIAL' : train ? ' · PRÁCTICA' : ' · CPU'; this.shownT = null;
    this.acc = 0; this.time = 0; this.scale = 1; this.slow = 0; this.dim = 0; this.dimCol = 0; this.blur = 0; this.chroma = 0; this.flash = 0; this.lines = 0; this.ax = [0, 0, 0, 0]; this.stone = null; this.paused = false; this.chargeSnd = 0; this.trCol = 0xffffff; this.p2cpu = c.mode !== 'local';
    this.prev = this.sim.f.map((f) => ({ x: f.x, y: f.y, z: f.z }));
    // HUD
    this.ui.sel.classList.remove('on'); this.ui.end.classList.remove('on'); this.ui.pause.classList.remove('on');
    for (const k of ['.top', '.hint', '.cmb.l', '.cmb.r', '.tc']) for (const n of this.el.querySelectorAll(k)) n.style.display = '';
    this.ui.trn.classList.toggle('on', !!this.trn); if (this.trn) this.renderTrn(); if (this.touch) this.touch.clear();
    this.tuto = tuto ? new VsTutorial(this) : null; this.ui.tut.classList.toggle('on', tuto);
    this.story = sto ? new VsStory(this, ...this.storySel()) : null; this.el.classList.toggle('story', sto);
    this.ui.sides.forEach((s, i) => { s.nm.textContent = defs[i].name; s.fm.textContent = nice(defs[i].form) + (i ? this.sfx2 : ''); s.ghost = 1; s.can = null; s.trl.textContent = ''; this.portrait(s.pt, defs[i].sheet);
      s.kiI.style.background = ''; s.pips.innerHTML = train ? '' : '<b></b>'.repeat(sto ? 1 : c.rounds); s.wins = -1; });
    this.cam.update(0.016, this.sim, true); VsNarr.begin(this);
    SFX.music('vs', { ids: defs.map((d) => /^z_/.test(d.sheet || '') ? d.sheet.slice(2) : d.id), torre: c.mode === 'ladder', key: defs.map((d) => d.sheet).join() + (c.mode === 'ladder' && this.tw ? this.tw.i : '') });   // música del combate (la del luchador si tiene tema propio, localaudio.js)
    if (this.story) this.story.begin();                                 // diálogo de antes del combate
    VsSplash.hide();
    if (onl) this.net.loaded();                                          // en línea: listo; empieza cuando el rival también lo esté
  }
  /** Capítulo elegido en el menú de la historia ([saga, capítulo]) */
  /** Va al menú de libros de la historia (menú principal), con la saga del capítulo elegido abierta */
  toStoryMenu() {
    const ui = this.g.ui, [si, ci] = this.storySel();
    this.cfg.mode = 'cpu'; if (this.active) this.close();
    ui.screen = 'vslegend'; ui.vbook = si; ui.vchap = ci; ui.renderMenu(); SFX.play('tp');
  }
  /** Juega un capítulo de la historia desde el menú de libros: abre el Versus y empieza el combate sin pasar por la selección */
  storyFight(si, ci) {
    VsStoryData.d().sel = [si, ci]; Save.write();
    this.cfg.mode = 'story'; this.cfg.side = 0;
    this.noSel = true; this.open(); this.noSel = false;
    this.start();
  }
  storySel() { const s = VsStoryData.d().sel; return Array.isArray(s) && VS_STORY[s[0]] && VS_STORY[s[0]].ch[s[1]] ? s : [0, 0]; }
  clearFight() {
    this.zCutHide && this.zCutHide();
    if (this.zfx) for (const q of this.zfx) if (q.s) q.s.mesh.visible = false; this.zfx = []; this.zPool = null; this.zePool = null; this.zeOn = null;   // los sprites sueltos son de la escena que se va
    if (!this.scene) return; const r = this.g.renderer;
    this.scene.traverse((o) => { if (o.geometry && o.geometry !== VS_QUAD) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.customDepthMaterial) o.customDepthMaterial.dispose(); });
    if (this.post) this.post.dispose(); r.setRenderTarget(null); r.shadowMap.autoUpdate = this.saved.auto; if (this.saved.pr) { r.setPixelRatio(this.saved.pr); r.setSize(window.innerWidth, window.innerHeight, false); } this.g.shadowDirty = true;
    this.scene = this.arena = this.post = this.fx = this.fxA = this.beam = this.beam2 = this.actors = this.ghosts = null;
  }

  /** Un fotograma: lo llama el bucle del juego mientras el modo está activo */
  frame(rawDt) {
    const g = this.g, r = g.renderer; g.pad.poll(rawDt);
    if (!this.sim || !this.scene) { r.setRenderTarget(null); r.setClearColor(0x0d1022, 1); r.clear(); return; }
    const sim = this.sim;
    if (this.story && this.story.dlg) {                                  // diálogo: letra a letra y botón del mando para seguir
      this.story.tickTalk(rawDt); this.stPad = this.stPad || new VsGamepad(0); const pb = this.stPad.read().b, B = VB.ATK | VB.DASH;
      if ((pb & B) && !(this.stPb & B)) this.story.nextLine(); this.stPb = pb;
    }
    if (!this.paused) {
      if (this.slow > 0) { this.slow -= rawDt; this.scale = this.slow > 0 ? 0.22 : this.rp ? 0.45 : 1; } else if (this.rp) this.scale = 0.45;
      const dt = rawDt * this.scale; this.time += dt; this.acc = Math.min(this.acc + dt, VS_DT * 5);
      while (this.acc >= VS_DT) {                                         // paso fijo: la lógica no depende de los FPS
        this.acc -= VS_DT; for (let i = 0; i < 2; i++) { const f = sim.f[i], p = this.prev[i]; p.x = f.x; p.y = f.y; p.z = f.z; }
        if (this.rp) {                                                     // repetición: órdenes grabadas; cualquier botón del jugador 1 la salta
          const q = this.rp.rec.cmds[this.rp.i++] || [VS_NOCMD, VS_NOCMD, 0], k = (this.localIn || this.inputs[0]).read(this.realSim, 0);
          if (q[2]) sim.pt = this.iEnd; vsStep(sim, q[0], q[1]);
          for (const e of sim.ev) this.onEvent(e); sim.ev.length = 0; this.simFx();
          if (this.rp.i >= this.rp.end || (k && (k.b & (VB.ATK | VB.DASH)) && this.rp.i > this.rp.i0 + 20)) { this.endReplay(); break; }
          continue;
        }
        const N = this.net && this.net.live ? this.net : null;
        if (N) {                                                           // en línea: solo se avanza con los botones de los dos
          if (!N.go || !N.can()) { N.flush(); N.wait += VS_DT; this.acc = Math.min(this.acc, VS_DT); if (N.wait > (N.go ? 10 : 30)) N.lost(); break; }   // 10 s sin noticias del rival: se da por perdida la conexión
          N.wait = 0; N.push(this.localIn.read(sim, N.side));
        }
        const c0 = this.inputs[0].read(sim, 0); let skip = 0;
        if (this.intro && sim.phase === 'intro' && sim.pt > 0.4 && sim.pt < this.iEnd && c0 && (c0.b & (VB.ATK | VB.HEAVY | VB.KI | VB.DASH))) { sim.pt = this.iEnd; skip = 1; }   // cualquier botón de ataque salta las entradas
        const c1 = this.inputs[1].read(sim, 1);
        vsStep(sim, c0, c1);
        if (N) N.after(sim);
        if (this.rec) { this.rec.cmds.push([vsCmdCopy(c0), vsCmdCopy(c1), skip]); this.rec.px.push(sim.f[0].x, sim.f[1].x, sim.f[0].hp, sim.f[1].hp); }
        for (const e of sim.ev) this.onEvent(e); sim.ev.length = 0;
        if (this.tuto) this.tuto.step();                                   // tutorial: ayudas y comprobación de la lección
        if (this.story) this.story.step();                                 // historia: sucesos en mitad del combate
        if (this.trn) {                                                    // entrenamiento: nadie muere y las ayudas rellenan las barras
          const a = sim.f[0], b = sim.f[1], c = this.cfg; a.hp = a.hpMax; if (a.cmb === 0 && b.st !== 'hurt' && b.st !== 'launched' && b.st !== 'held' && b.st !== 'down') b.hp = b.hpMax;
          if (c.tki === '1' && !sim.ult && !sim.clash) a.ki = 100;
          if (c.dummy === 'ult' && !sim.ult && !sim.clash) b.ki = 100;                 // rival «Solo Ultimates»: siempre con la barra llena if (c.ttm === '1' && a.fi < a.chain.length - 1) a.tm = 100;
        }
        this.simFx();
      }
      this.draw(dt, rawDt);
    }
    if (this.net) { const w = this.net.live && this.net.wait > 0.5; if (w !== this.netW) { this.netW = w; this.el.classList.toggle('netw', w); } }   // en línea: «esperando al rival»
    const cam = this.cam.cam, cv = r.domElement, asp = cv.width / Math.max(1, cv.height);
    if (Math.abs(cam.aspect - asp) > 0.001) { cam.aspect = asp; cam.updateProjectionMatrix(); }
    if (this.post) { const u = this.post.uC; u.uBlur.value = this.blur; u.uChroma.value = this.chroma; u.uFlash.value = this.flash; u.uSat.value = this.slow > 0 ? 0.55 : 1; u.uLines.value = this.lines; u.uLT.value = performance.now() / 55; u.uBloom.value = sim.tr ? 0.32 : sim.clash ? 0.26 : 0.5 + this.arena.dim * 0.2; this.post.render(this.scene, cam); }
    else { r.setRenderTarget(null); r.render(this.scene, cam); }
  }

  /* ---------------- Eventos de la simulación → efectos, sonido y cámara ---------------- */
  say(txt, dur) { const b = this.ui.big; b.textContent = txt; b.style.setProperty('--d', (dur || 1.2) + 's'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
  tag(txt) { const b = this.ui.tag; b.textContent = txt; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
  /** Presupuesto: n partículas de relleno, recortadas si el sistema va cargado (a partir de la mitad del tope) */
  few(n, P) { P = P || this.fx; const L = P.list.length / P.max; return L < 0.5 ? n : Math.max(1, Math.round(n * Math.max(0.2, 1 - (L - 0.5) * 2))); }
  burst(x, y, z, col, n, sp, size) {
    n = this.few(n);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = (Math.random() - 0.5) * 2, v = sp * (0.4 + Math.random() * 0.8), c = Math.cos(e);
      this.fx.add(2, x, y, z, size * (0.6 + Math.random() * 0.8), i % 3 ? col : 0xffffff, { vx: Math.cos(a) * c * v, vy: Math.sin(e) * v, vz: Math.sin(a) * c * v, drag: 3, life: 0.18 + Math.random() * 0.22, stretch: 3.2, s1: size * 0.2 }); }
  }
  /* ----- Efectos duros: borde nítido y sin difuminar; desaparecen encogiéndose ----- */
  /** Esquirlas afiladas en abanico hacia (dx, dy, dz) (0,0,0 = en todas direcciones) */
  sparks(x, y, z, col, n, sp, dx, dy, dz, size) {
    n = this.few(n); size = size || 1; const any = !dx && !dz && !dy;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = (Math.random() - 0.5) * 2, c = Math.cos(e), v = sp * (0.45 + Math.random() * 0.75); let vx = Math.cos(a) * c, vy = Math.sin(e), vz = Math.sin(a) * c;
      if (!any) { vx = vx * 0.75 + dx; vy = vy * 0.75 + dy; vz = vz * 0.75 + dz; const m = Math.hypot(vx, vy, vz) || 1; vx /= m; vy /= m; vz /= m; }
      this.fx.add(6, x, y, z, (0.34 + Math.random() * 0.3) * size, i % 3 ? col : 0xffffff, { vx: vx * v, vy: vy * v, vz: vz * v, g: 26, drag: 2.2, life: 0.2 + Math.random() * 0.2, stretch: 5.5, s1: 0.03, hard: true });
    }
  }
  /** Anillo de impacto: crece de r0 a r1 y se corta en seco. flat = tumbado en el suelo */
  ring(x, y, z, col, r0, r1, life, flat) { this.fx.add(7, x, y, z, r0, col, { s1: r1, life, flat: !!flat, hard: true, a: 0.8 }); }
  /** Escombros: trozos de piedra del color de la arena, con peso, que giran y rebotan */
  shards(x, y, z, n, sp) {
    n = this.few(n, this.fxA); const st = this.stone || (this.stone = [0.5, 0.36, 0.24].map((k) => new THREE.Color(this.arena.P.stone).multiplyScalar(k).getHex()));
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (0.35 + Math.random() * 0.8);
      this.fxA.add(8, x, y, z, 0.5 + Math.random() * 0.75, st[i % 3], { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: sp * (0.5 + Math.random() * 0.8), g: 34, life: 0.9 + Math.random() * 0.5, bounce: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 22, s1: 0.12, hard: true }); }
  }
  /** Cristales de ki: lo que salta de una guardia golpeada o rota */
  crystals(x, y, z, col, n, sp) {
    n = this.few(n);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 1.8, c = Math.cos(e), v = sp * (0.4 + Math.random() * 0.8);
      this.fx.add(9, x, y, z, 0.45 + Math.random() * 0.55, col, { vx: Math.cos(a) * c * v, vy: Math.sin(e) * v + 3, vz: Math.sin(a) * c * v, g: 30, drag: 1.2, life: 0.4 + Math.random() * 0.3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 26, s1: 0.05, hard: true, a: 0.9 }); }
  }
  /** Onda de choque por el suelo: anillo fino que se abre y grietas radiales que brillan un instante */
  shock(x, z, col, r, n) {
    this.ring(x, 0.11, z, 0xffffff, r * 0.12, r * 2, 0.24, true); this.ring(x, 0.1, z, col, r * 0.1, r * 1.5, 0.34, true); n = this.few(n);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * 0.5, L = r * (0.28 + Math.random() * 0.3), d = r * 0.1 + L / 2, cx = Math.cos(a), cz = Math.sin(a);
      this.fx.add(6, x + cx * d, 0.14, z + cz * d, 0.42, i & 1 ? col : 0xffffff, { vx: cx * 0.01, vz: cz * 0.01, life: 0.34 + Math.random() * 0.2, stretch: L / 0.42, s1: 0.04, hard: true, a: 0.9 }); }
  }
  dust(x, z, n, sp) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * 0.4, v = sp * (0.6 + Math.random() * 0.7);
      this.fxA.add(4, x + Math.cos(a) * 0.6, 0.35, z + Math.sin(a) * 0.6, 1.4, 0xd8cdb8, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random() * 1.5, drag: 2.6, life: 0.55 + Math.random() * 0.4, s1: 3.6, a: 0.5 }); }
  }
  boom(x, y, z, col, big) {
    const k = big === 2 ? 2.3 : big ? 1.5 : 1;
    this.fx.add(0, x, y, z, 3 * k, 0xffffff, { s1: 9 * k, life: 0.28, a: 0.8 }); this.fx.add(0, x, y, z, 4 * k, col, { s1: 14 * k, life: 0.5, a: 0.55 });
    this.fx.add(1, x, y, z, 2 * k, col, { s1: 14 * k, life: 0.4 }); this.fx.add(1, x, 0.08, z, 3 * k, 0xffffff, { s1: 24 * k, life: 0.5, flat: true, a: 0.8 });
    this.burst(x, y, z, col, 16, 30 * k, 2.2 * k); this.dust(x, z, 10, 13 * k); this.sparks(x, y, z, col, 12, 40 * k, 0, 0.5, 0, 1.5 * k); this.ring(x, y, z, 0xffffff, 3 * k, 15 * k, 0.2);
    if (y < 6) { this.shock(x, z, col, 15 * k, big ? 8 : 5); this.shards(x, Math.max(0.3, y), z, big === 2 ? 14 : 9, 12 * k); }   // cerca del suelo: onda de choque, grietas y escombros
    this.cam.shake(1.1); this.flash = Math.max(this.flash, 0.26 * Math.min(1.6, k)); this.chroma = 0.02; SFX.play('bigboom');
  }
  ghost(i, col, life) {
    const a = this.actors[i], g = this.ghosts.find((s) => s.life <= 0); if (!g) return;
    const lr = a.spr.lr; g.setSheet(a.spr.s); if (lr) g.poseRect(lr.f, lr.flip, lr.sx, lr.sy, lr.k); else g.pose(a.fr, a.flip, a.roll, 1, 1);   // con un fotograma de Z Legends 3, su recorte (si no, salía la página entera) g.u.uRight.value.copy(a.spr.u.uRight.value); g.mesh.position.set(a.px, a.py, a.pz); g.u.uTint.value.setHex(col); g.life = g.max = life || 0.24; g.mesh.visible = true;
  }
  /** Imagen del luchador i en otro punto (las copias de la Ultimate de imágenes múltiples) */
  ghostAt(i, x, y, z, col, life) { const a = this.actors[i], px = a.px, py = a.py, pz = a.pz; a.px = x; a.py = y; a.pz = z; this.ghost(i, col, life); a.px = px; a.py = py; a.pz = pz; }
  onEvent(e) {
    const sim = this.sim, cam = this.cam, fx = this.fx;
    if (this.tuto) this.tuto.onEvent(e);
    if (this.story) this.story.onEvent(e);
    if (!this.trn && !this.tuto) VsNarr.ev(e);                           // narrador (versus/narrador.js; solo si hay voces en assets/local)
    switch (e.t) {
      case 'round': { const tw = this.cfg.mode === 'ladder' && this.tw;
        this.rndTxt = this.trn ? 'ENTRENAMIENTO' : tw && e.n === 1 ? (tw.i === VS_TOWER.n - 1 ? 'JEFE FINAL' : 'RIVAL ' + (tw.i + 1) + ' DE ' + VS_TOWER.n) : 'RONDA ' + e.n; if (!(this.intro && e.n === 1)) this.say(this.rndTxt, 1.5);   // con entradas, el rótulo sale cuando acaban (draw)
        this.ui.rnd.textContent = this.trn ? 'PRÁCTICA' : tw ? 'TORRE ' + (tw.i + 1) + '/' + VS_TOWER.n + ' · R' + e.n : 'RONDA ' + e.n; } cam.update(0.016, sim, true); break;
      case 'fight': this.say('¡LUCHA!', 0.9); SFX.play('crit'); break;
      case 'swing': this.ghost(e.i, e.heavy ? 0xffffff : this.actors[e.i].def.col, e.heavy ? 0.2 : 0.14); if (e.heavy) SFX.play('slash'); break;
      case 'dodge': this.tag('¡ESQUIVA PERFECTA!'); this.slow = Math.max(this.slow, 0.22); this.ghost(e.i, 0xffffff, 0.4); fx.add(1, e.x, e.y, e.z, 1.5, 0xffffff, { s1: 8, life: 0.3 }); this.blur = Math.max(this.blur, 0.6); SFX.play('tp'); break;
      case 'counter': this.lines = Math.max(this.lines, 0.6); this.tag('¡CONTRAGOLPE!'); fx.add(3, e.x, e.y + 1.6, e.z, 2, 0xffffff, { s1: 6, life: 0.16 }); this.burst(e.x, e.y + 1.6, e.z, this.actors[e.i].def.col, 12, 18, 1.2); this.flash = Math.max(this.flash, 0.15); break;
      case 'juggle': this.tag('¡COMBO AÉREO!'); break;
      case 'spike': this.tag('¡REMATE!'); this.ring(e.x, e.y, e.z, 0xffffff, 2, 11, 0.2); this.lines = 1; fx.add(2, e.x, e.y, e.z, 2.2, 0xffffff, { vy: -60, life: 0.25, stretch: 8 }); this.blur = 1; cam.shake(0.7); SFX.play('slash'); break;
      case 'crater': this.fxA.add(1, e.x, 0.08, e.z, 3, 0x2a2430, { s1: 15, life: 1.2, flat: true, a: 0.8 }); fx.add(1, e.x, 0.1, e.z, 2, e.col, { s1: 20, life: 0.4, flat: true, a: 0.9 }); this.burst(e.x, 0.8, e.z, e.col, 8, 26, 1.6); this.dust(e.x, e.z, 14, 16);
        this.shock(e.x, e.z, e.col, 17, 8); this.shards(e.x, 0.4, e.z, 16, 19); this.sparks(e.x, 0.6, e.z, e.col, 10, 30, 0, 1, 0, 1.3); this.flash = Math.max(this.flash, 0.2); this.lines = Math.max(this.lines, 0.8); cam.shake(1.1, 2); cam.kick = 1; SFX.play('bigboom'); g_rumble(260, 1); break;
      case 'grabTry': SFX.play('dash'); break;
      case 'grab': this.tag('¡AGARRE!'); fx.add(1, e.x, e.y, e.z, 5, 0xffffff, { s1: 1, life: 0.18 }); cam.shake(0.3); SFX.play('hit'); break;
      case 'throw': this.blur = Math.max(this.blur, 0.7); SFX.play('slash'); break;
      case 'tech': this.tag('¡SE SUELTA!'); fx.add(3, e.x, e.y, e.z, 2, 0xffffff, { s1: 5, life: 0.18 }); fx.add(1, e.x, e.y, e.z, 1, 0xffe27a, { s1: 6, life: 0.25 }); this.burst(e.x, e.y, e.z, 0xffe27a, 10, 16, 1); cam.shake(0.4); SFX.play('guard'); break;
      case 'clash': { const k = e.big ? 1.8 : 1; fx.add(3, e.x, e.y, e.z, 2 * k, 0xffffff, { s1: 6 * k, life: 0.18, a: 0.9 }); fx.add(1, e.x, e.y, e.z, 1, e.col, { s1: 7 * k, life: 0.28 }); fx.add(1, e.x, e.y, e.z, 1, e.col2, { s1: 5 * k, life: 0.22 });
        this.burst(e.x, e.y, e.z, e.col, 8 * k, 20, 1.1); this.burst(e.x, e.y, e.z, e.col2, 8 * k, 20, 1.1); if (e.big) { this.flash = Math.max(this.flash, 0.18); cam.shake(0.5); this.tag('¡CHOQUE DE KI!'); } SFX.play(e.big ? 'boom' : 'guard'); break; }
      case 'kiCharge': SFX.play('pulse'); break;
      case 'clones': this.tag('¡IMÁGENES MÚLTIPLES!'); for (let k = 0; k < 14; k++) fx.add(2, e.x + (Math.random() - 0.5) * 2, e.y + Math.random() * 3, e.z + (Math.random() - 0.5) * 2, 1.3, 0xffffff, { vx: (Math.random() - 0.5) * 50, vz: (Math.random() - 0.5) * 50, life: 0.25, stretch: 5 }); SFX.play('tp'); break;
      case 'cloneGo': this.blur = Math.max(this.blur, 0.6); SFX.play('dash'); break;
      case 'cageOpen': SFX.play('pulse'); break;
      case 'cageShut': this.tag('¡ATRAPADO!'); fx.add(3, e.x, e.y, e.z, 4, 0xffffff, { s1: 9, life: 0.2 }); fx.add(1, e.x, e.y, e.z, 12, e.col, { s1: 6, life: 0.25 }); this.burst(e.x, e.y, e.z, e.col, 20, 16, 1.3); this.flash = Math.max(this.flash, 0.2); cam.shake(0.6); SFX.play('guard'); break;
      case 'drainOn': this.tag('¡ABSORCIÓN!'); SFX.play('pulse'); break;
      case 'drainMiss': this.tag('FALLO'); break;
      case 'drainTick': { const me = sim.f[e.i], dx = me.x - e.x, dy = me.y + 1.6 - e.y, dz = me.z - e.z; for (let k = 0; k < 3; k++) fx.add(0, e.x + (Math.random() - 0.5), e.y + (Math.random() - 0.5) * 2, e.z + (Math.random() - 0.5), 1.1, k ? e.col : 0xffffff, { vx: dx / 0.3, vy: dy / 0.3, vz: dz / 0.3, life: 0.3, s1: 0.4, a: 0.9 });
        fx.add(2, me.x + (Math.random() - 0.5) * 1.6, me.y + Math.random() * 2, me.z + (Math.random() - 0.5) * 1.6, 0.9, 0x7dffb0, { vy: 9, life: 0.4, stretch: 3 }); if (((this.dtk = (this.dtk || 0) + 1) & 1) === 0) SFX.play('ki'); break; }
      case 'waveGo': fx.add(1, e.x, 0.1, e.z, 2, 0xffffff, { s1: 16, life: 0.3, flat: true, a: 0.9 }); cam.shake(0.8); this.flash = Math.max(this.flash, 0.15); SFX.play(e.back ? 'pulse' : 'bigboom'); break;
      case 'spinGo': this.tag('¡BARRIDO!'); SFX.play('bigbeam'); break;
      case 'flurry': this.tag('¡RÁFAGA!'); this.blur = Math.max(this.blur, 0.5); SFX.play('dash'); break;
      case 'mark': {                                                    // aviso en el suelo de una explosión que está al caer
        this.fxA.add(1, e.x, 0.09, e.z, e.r * 2.3, e.col, { s1: e.r * 0.5, life: e.t, flat: true, a: 0.85 }); fx.add(1, e.x, 0.1, e.z, e.r * 0.4, 0xffffff, { s1: e.r * 2.1, life: e.t, flat: true, a: 0.5 });
        if (e.sky) { const h = 26, k = e.sky === 2 ? 2.6 : 1; fx.add(2, e.x, h, e.z, 2.2 * k, e.col, { vy: -h / e.t, life: e.t, stretch: 7, a: 0.9 }); fx.add(0, e.x, h, e.z, 2.4 * k, 0xffffff, { vy: -h / e.t, life: e.t, s1: 1.6 * k, a: 0.9 }); }
        if (e.pil) for (let k = 0; k < 6; k++) { const an = Math.random() * 6.283; this.fxA.add(5, e.x + Math.cos(an) * e.r * 0.6, 0.2, e.z + Math.sin(an) * e.r * 0.6, 0.3, 0x3a3038, { vy: 6 + Math.random() * 6, life: e.t + 0.3, s1: 0.1 }); }
        break; }
      case 'cut': {                                                     // tajo: línea de luz de lado a lado
        const w = e.w || 1; this.line(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, e.col, w, 0.2 + w * 0.05, true); this.flash = Math.max(this.flash, 0.05 * w); cam.shake(0.25 * w); SFX.play('slash'); break; }
      case 'crack': fx.add(1, e.x, 0.09, e.z, 1, e.col, { s1: 6.5, life: 0.4, flat: true, a: 0.9 }); fx.add(2, e.x, 0.3, e.z, 1.3, e.col, { vy: 15 + Math.random() * 9, life: 0.3, stretch: 4 }); this.dust(e.x, e.z, 3, 7);
        this.fxA.add(5, e.x, 0.3, e.z, 0.35, 0x2a2430, { vx: (Math.random() - 0.5) * 9, vz: (Math.random() - 0.5) * 9, vy: 8 + Math.random() * 7, g: 28, life: 1, bounce: true, s1: 0.2 }); cam.shake(0.22); break;
      case 'slam': this.dust(e.x, e.z, 12, 14); fx.add(1, e.x, 0.09, e.z, 2, e.col, { s1: 22, life: 0.45, flat: true, a: 0.9 }); this.shock(e.x, e.z, e.col, 20, 9); this.shards(e.x, 0.4, e.z, 10, 15); this.burst(e.x, 0.8, e.z, e.col, 8, 22, 1.4); cam.shake(0.9, 2); cam.kick = 1; SFX.play('boom'); break;
      case 'novaGo': { const k = e.big === 2 ? 1.5 : 1; fx.add(3, e.x, e.y, e.z, 6 * k, 0xffffff, { s1: 16 * k, life: 0.3, a: 0.9 }); for (let n = 0; n < 3; n++) fx.add(1, e.x, 0.1, e.z, 3, n ? e.col : 0xffffff, { s1: (34 + n * 16) * k, life: 0.5 + n * 0.15, flat: true, a: 0.6 });
        this.burst(e.x, e.y, e.z, e.col, 48, 46 * k, 1.8); this.dust(e.x, e.z, 22, 22 * k); this.flash = Math.max(this.flash, 0.55); this.chroma = 0.02; cam.shake(1.3); cam.kick = 1; SFX.play('bigboom'); g_rumble(400, 1); break; }
      case 'sheath': this.tag('...'); this.slow = 0.35; SFX.play('tp'); break;
      case 'stormShot': fx.add(2, e.x, e.y, e.z, 1.5, this.actors[e.i].def.col, { vy: 60, life: 0.22, stretch: 6 }); fx.add(3, e.x, e.y, e.z, 1.6, 0xffffff, { s1: 2.6, life: 0.1, a: 0.8 }); SFX.play('ki'); break;
      case 'hit': {
        { const A = this.actors && this.actors[e.i]; if (A) A.hn = (A.hn || 0) + 1; }   // golpes recibidos (para alternar sus animaciones de golpeado)
        const k = e.heavy ? 1.7 : e.rush ? 0.55 : 1;
        fx.add(3, e.x, e.y, e.z, 1.7 * k, 0xffffff, { s1: 3.4 * k, life: 0.12, rot: Math.random() * 3, a: 0.9 }); if (!e.rush) fx.add(0, e.x, e.y, e.z, 1.5 * k, e.col, { s1: 2.6 * k, life: 0.14, a: 0.4 });
        this.ring(e.x, e.y, e.z, 0xffffff, 0.6, 3.6 * k, 0.1); if (e.heavy) this.ring(e.x, e.y, e.z, e.col, 1, 8, 0.2);          // anillo de impacto: crece y se corta en seco
        this.sparks(e.x, e.y, e.z, e.col, e.heavy ? 14 : e.rush ? 3 : 6, e.heavy ? 34 : 22, e.nx || 0, e.up ? e.up * 0.9 : 0.25, e.nz || 0, k);
        this.burst(e.x, e.y, e.z, e.col, e.heavy ? 6 : 3, e.heavy ? 24 : 14, 0.95 * k);
        this.actors[e.i].hitW = e.heavy ? 0.075 : 0.035;                                                                             // fogonazo blanco del que recibe
        cam.shake(e.heavy ? 0.78 : e.rush ? 0.34 : 0.3, e.up ? 2 : e.heavy ? 0 : 1); if (e.heavy) { this.chroma = 0.018; cam.kick = 1; this.flash = Math.max(this.flash, 0.1); this.lines = Math.max(this.lines, 0.55); }
        SFX.play(e.heavy ? 'crit' : 'hit'); g_rumble(e.heavy ? 160 : 60, e.heavy ? 0.8 : 0.35); break;
      }
      case 'guard': this.ring(e.x, e.y, e.z, 0x9adcff, 1.2, 4.2, 0.12); this.crystals(e.x, e.y, e.z, 0x9adcff, 4, 9); cam.shake(0.16, 1); SFX.play('block'); break;
      case 'parry': if (e.i === 0) this.run.parry++; fx.add(3, e.x, e.y, e.z, 3, 0xffffff, { s1: 6, life: 0.22 }); this.ring(e.x, e.y, e.z, 0xffe27a, 1, 8, 0.2); this.ring(e.x, e.y, e.z, 0xffffff, 0.5, 5, 0.12); this.crystals(e.x, e.y, e.z, 0xffe27a, 9, 16); this.sparks(e.x, e.y, e.z, 0xffe27a, 8, 28, 0, 0.3, 0, 1.2); this.flash = 0.3; this.lines = Math.max(this.lines, 0.6); cam.shake(0.5); this.tag('¡CONTRAATAQUE!'); SFX.play('crit'); break;
      case 'break': this.crystals(e.x, e.y, e.z, 0x9adcff, 18, 20); this.burst(e.x, e.y, e.z, 0x9adcff, 6, 22, 1.2); this.ring(e.x, e.y, e.z, 0x9adcff, 1.5, 9, 0.22); this.ring(e.x, e.y, e.z, 0xffffff, 1, 6, 0.14); this.actors[e.i].hitW = 0.08; this.lines = Math.max(this.lines, 0.5); cam.shake(0.6); this.tag('¡GUARDIA ROTA!'); SFX.play('boom'); break;
      case 'shot': if (e.chg) { fx.add(3, e.x, e.y, e.z, 2.6 * e.chg, 0xffffff, { s1: 6 * e.chg, life: 0.16, a: 0.9 }); fx.add(1, e.x, e.y, e.z, 1, this.actors[e.i].def.col, { s1: 7 * e.chg, life: 0.25 }); cam.shake(0.3 * e.chg); SFX.play('boom'); break; }
        fx.add(3, e.x, e.y, e.z, e.disc ? 2.4 : 1.2, 0xffffff, { s1: e.disc ? 4 : 2.2, life: 0.1, a: 0.8 }); if (e.vol) fx.add(1, e.x, e.y, e.z, 0.6, this.actors[e.i].def.col, { s1: 3, life: 0.16, a: 0.7 }); SFX.play(e.disc ? 'slash' : 'ki'); break;
      case 'pop': fx.add(0, e.x, e.y, e.z, 1.6, e.col, { s1: 3.2, life: 0.18, a: 0.6 }); fx.add(1, e.x, e.y, e.z, 0.8, e.col, { s1: 3.4, life: 0.2 }); this.burst(e.x, e.y, e.z, e.col, 6, 12, 1); break;
      case 'dash': fx.add(1, e.x, e.y + 1.5, e.z, 1.2, 0xffffff, { s1: 6.5, life: 0.22 }); if (e.y < 0.4) this.dust(e.x, e.z, 7, 8); this.blur = Math.max(this.blur, 0.55); SFX.play('dash'); break;
      case 'vanish': this.ghost(e.i, 0xffffff, 0.3); for (let i = 0; i < 9; i++) fx.add(2, e.x + (Math.random() - 0.5) * 1.6, e.y + Math.random() * 3.2, e.z + (Math.random() - 0.5) * 1.6, 1.3, 0xffffff, { vy: 16 + Math.random() * 14, life: 0.2, stretch: 4 }); SFX.play('tp'); break;
      case 'appear': fx.add(3, e.x, e.y + 1.6, e.z, 3, 0xffffff, { s1: 7, life: 0.16 }); fx.add(1, e.x, e.y + 1.6, e.z, 6, 0xffffff, { s1: 1, life: 0.16 }); break;
      case 'pursue': this.blur = 0.8; fx.add(1, e.x, e.y + 1.6, e.z, 7, this.actors[e.i].def.col, { s1: 1, life: 0.2 }); this.tag('¡PERSECUCIÓN!'); SFX.play('dash'); break;
      case 'land': this.dust(e.x, e.z, e.hard ? 12 : 8, e.hard ? 11 : 6); if (e.hard) { this.fxA.add(1, e.x, 0.07, e.z, 2, 0x4a4038, { s1: 11, life: 0.5, flat: true, a: 0.7 }); this.ring(e.x, 0.1, e.z, 0xffffff, 2, 12, 0.16, true); this.shards(e.x, 0.3, e.z, 7, 11); cam.shake(0.62, 2); SFX.play('boom'); } break;
      case 'wall': if (this.sim) this.sim.f.forEach((g, j) => { if (g.st === 'launched' && Math.hypot(g.x - e.x, g.z - e.z) < 3 && this.actors[j]) this.actors[j].wallT = performance.now(); });
        this.burst(e.x, e.y, e.z, 0xffffff, 6, 20, 1.6); this.ring(e.x, e.y, e.z, 0xffffff, 2, 13, 0.2); this.sparks(e.x, e.y, e.z, 0xffffff, 12, 30, -e.x / VS.R, 0.2, -e.z / VS.R, 1.3); this.shards(e.x, Math.max(0.4, e.y - 1), e.z, 8, 14); cam.shake(0.8, 1); SFX.play('boom'); break;
      case 'dmg': { if (e.i === 1) { const r = this.run; r.maxCombo = Math.max(r.maxCombo, e.cmb); r.maxDmg = Math.max(r.maxDmg, e.tot); if (this.trn) { const t = this.trn; t.cmb = e.cmb; t.dmg = e.tot; t.max = Math.max(t.max, e.tot); this.renderTrn(true); } }
        const c = this.ui.cmb[1 - e.i]; if (e.cmb >= 2) { c.firstChild.innerHTML = digHtml(e.cmb, e.cmb >= 10) + '<span class="gl">GOLPES</span>'; c.lastChild.textContent = Math.round(e.tot) + ' DE DAÑO'; c.classList.add('on'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); c.t = 1.4; } break; }
      case 'memberKo': { const a = this.actors[e.i]; this.say('¡' + nice(a.def.name).toUpperCase() + ' CAE!', 1.6); this.slow = 0.9; this.flash = 0.22; cam.shake(1); this.boomLite(e); SFX.play('bigboom'); g_rumble(300, 0.8); break; }   // equipos: cae uno, entra el siguiente
      case 'tagOut': this.burst(e.x, e.y, e.z, 0xffffff, 8, 18, 1.2); SFX.play('tp'); break;
      case 'tagIn': { const a = this.actors[e.i]; this.burst(e.x, e.y, e.z, e.col, 12, 22, 1.5); this.ring(e.x, e.y, e.z, e.col, 1, 10, 0.25); if (e.ko) this.tag('¡ENTRA ' + nice(a.team[this.sim.f[e.i].ti].chain[0].name).toUpperCase() + '!'); SFX.play(e.ko ? 'stinger' : 'tp'); const z = a.team[this.sim.f[e.i].ti].zid[0]; if (z) ZL3.voice(z, 'intro'); break; }
      case 'ko': if (this.rec && !this.rp) this.rec.ko = this.rec.cmds.length; this.say('K.O.', 2.4); this.slow = 1.5; this.flash = 0.28; cam.shake(1.2); this.boomLite(e); SFX.play('bigboom'); g_rumble(400, 1);
        { const l = sim.f[1 - e.w]; cam.play(1.4, (k, P, L) => { const dx = P.x - l.x, dy = P.y - l.y - 1.6, dz = P.z - l.z, d = Math.hypot(dx, dy, dz) || 1, r = Math.max(10, d * 0.62);   // se acerca al derrotado sin atravesarlo
          L.set(l.x, l.y + 1.6, l.z); P.set(l.x + dx / d * r, l.y + 2.4 + dy / d * r, l.z + dz / d * r); return 34; }); } break;
      case 'timeup': this.say('¡TIEMPO!', 2); break;
      case 'final': if (!this.startDF(e)) this.startFinal(e); break;   // Dramatic Finish de Z Legends 3 si es uno de sus duelos; si no, el final destructivo
      case 'pas': this.onPas(e); break;
      case 'match': if (this.rp) break; if (!this.startReplay(e.w)) this.finish(e.w); break;
      case 'spark': { const a = this.actors[e.i]; this.tag('¡SPARKING!'); this.flash = Math.max(this.flash, 0.3); this.lines = 1; cam.shake(0.7); this.burst(e.x, e.y, e.z, 0xffe066, 18, 26, 1.8); this.ring(e.x, e.y, e.z, 0xffe066, 2, 14, 0.3); SFX.play('stinger'); g_rumble(250, 0.7); if (a.zid && a.zid[a.fi]) ZL3.voice(a.zid[a.fi], 'tf', 'ult'); break; }
      case 'sparkOn': this.sparks(e.x, e.y, e.z, 0xffe066, 14, 30, 0, 0.6, 0, 1.4); this.ring(e.x, e.y, e.z, 0xffffff, 1, 10, 0.2); SFX.play('ki'); break;
      case 'trStart': {                                                 // transformación: plano contrapicado que se cierra sobre el luchador
        this.el.classList.add('cine'); this.ui.ultBox.classList.add('off'); this.dim = 1; this.dimCol = e.col; this.trCol = e.col;
        const f = sim.f[e.i], a0 = cam.ang, s = e.i ? -1 : 1, D = e.dur || VS.TR_CINE, K = (e.sw || VS.TR_SWAP) / D;   // D: con intro de la forma nueva dura más
        cam.play(D, (k, P, L) => {
          if (k < K) { const q = k / K, a = a0 + s * (0.95 - q * 1.5), r = 12 - 4.5 * q * q; L.set(f.x, f.y + 1.8 + q * 0.3, f.z); P.set(f.x + Math.cos(a) * r, f.y + 3.2 - q * 2.5, f.z + Math.sin(a) * r); return 40 - 11 * q; }
          const q = (k - K) / (1 - K), a = a0 - s * (0.55 + q * 0.25), r = 8 + 9 * Math.min(1, q * 3.2);                       // tras el estallido: salto atrás
          L.set(f.x, f.y + 2.3, f.z); P.set(f.x + Math.cos(a) * r, f.y + 1.1 + q * 1.4, f.z + Math.sin(a) * r); return 52 - 9 * q;
        });
        this.flash = 0.3; SFX.play('charge'); if (SFX.scream) SFX.scream((e.sw || VS.TR_SWAP) + 0.3, 165); break;
      }
      case 'trSwap': {                                                  // estallido: nueva forma, onda expansiva y nombre
        if (e.i === 0) this.run.tr++; const a = this.actors[e.i], f = sim.f[e.i], h = this.ui.sides[e.i]; a.setForm(f.fi); a.pop = 1; const col = a.def.col, x = e.x, y = e.y + 1.7, z = e.z;
        h.fm.textContent = nice(a.def.form) + (e.i ? this.sfx2 : ''); this.portrait(h.pt, a.def.sheet); ImpactFlash.play(a.def.id, a.def.ix, col, 'WBWB', a.flip);
        this.ui.ult.textContent = nice(a.def.form); this.ui.ult.style.setProperty('--c', '#' + col.toString(16).padStart(6, '0')); this.ui.ultBox.classList.remove('off'); this.dimCol = col;
        fx.add(0, x, y, z, 4, 0xffffff, { s1: 11, life: 0.4, a: 0.6 }); fx.add(0, x, y, z, 6, col, { s1: 20, life: 0.8, a: 0.3 }); fx.add(3, x, y, z, 6, 0xffffff, { s1: 13, life: 0.3, a: 0.8 });
        for (let k = 0; k < 3; k++) { fx.add(1, x, 0.1, z, 2, k ? col : 0xffffff, { s1: 44 + k * 24, life: 0.55 + k * 0.22, flat: true, a: 0.5 }); fx.add(1, x, y, z, 2, k ? col : 0xffffff, { s1: 20 + k * 14, life: 0.4 + k * 0.15, a: 0.5 }); }
        this.burst(x, y, z, col, 56, 44, 1.7); this.dust(x, z, 28, 24);
        for (let k = 0; k < 26; k++) { const an = Math.random() * 6.283, v = 10 + Math.random() * 22; this.fxA.add(5, x + Math.cos(an) * 2, 0.3, z + Math.sin(an) * 2, 0.3 + Math.random() * 0.5, 0x2a2430, { vx: Math.cos(an) * v, vz: Math.sin(an) * v, vy: 9 + Math.random() * 14, g: 28, life: 1.5, bounce: true, s1: 0.2 }); }
        for (let k = 0; k < 9; k++) { const an = k * 0.698 + Math.random() * 0.4, r = 9 + Math.random() * 7; this.bolt(x, y, z, x + Math.cos(an) * r, Math.max(0.2, y + (Math.random() - 0.35) * 9), z + Math.sin(an) * r, k % 3 ? col : 0xffffff, 1.1, 0.22); }
        this.flash = 0.95; this.chroma = 0.02; this.blur = 0.8; cam.shake(1.3); cam.kick = 1; SFX.play('bigboom'); SFX.play('stinger'); g_rumble(600, 1); break;
      }
      case 'trEnd': this.el.classList.remove('cine'); this.dim = 0; break;
      case 'beamGnd': this.dust(e.x, e.z, 7, 12); fx.add(1, e.x, 0.1, e.z, 2, e.col, { s1: 13, life: 0.3, flat: true, a: 0.8 }); this.burst(e.x, 0.6, e.z, e.col, 8, 20, 1.5);
        for (let k = 0; k < 3; k++) { const an = Math.random() * 6.283, v = 6 + Math.random() * 10; this.fxA.add(5, e.x, 0.3, e.z, 0.3 + Math.random() * 0.3, 0x2a2430, { vx: Math.cos(an) * v, vz: Math.sin(an) * v, vy: 8 + Math.random() * 9, g: 28, life: 1.1, bounce: true, s1: 0.2 }); } break;
      case 'counterWin': {                                              // el rival tiene la barra llena: puede responder con su Ultimate
        if (!this.human(e.i)) break;
        const w = this.ui.clw; w.querySelector('span').innerHTML = 'Pulsa ' + this.keyOf(e.i, 'ULT') + ' para chocar tu Ultimate';
        w.style.setProperty('--d', e.dur + 's'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); SFX.play('ki'); break;
      }
      case 'counterOff': this.ui.clw.classList.remove('on'); break;
      case 'clashStart': this.clashStart(e); break;
      case 'ultParry': {                                                // Ultimate desviada con la guardia justa: impact frame del que la desvía
        const a = this.actors[e.i], now = this.time;
        if (!(now - (this.lastUP || -9) < 0.8)) { ImpactFlash.play(a.def.id, a.def.ix, a.def.col, 'BWB', a.flip); this.tag('¡ULTIMATE DESVIADA!'); this.slow = Math.max(this.slow, 0.35); this.lines = 1; this.blur = Math.max(this.blur, 0.6); g_rumble(350, 1); }
        this.lastUP = now; this.flash = Math.max(this.flash, 0.35); cam.shake(0.9, 2);
        fx.add(3, e.x, e.y, e.z, 4, 0xffffff, { s1: 9, life: 0.22 }); this.ring(e.x, e.y, e.z, 0x9adcff, 1.5, 12, 0.25); this.ring(e.x, e.y, e.z, 0xffffff, 1, 8, 0.16);
        this.crystals(e.x, e.y, e.z, 0x9adcff, 16, 20); this.sparks(e.x, e.y, e.z, e.col, 14, 34, 0, 0.6, 0, 1.4); this.burst(e.x, e.y, e.z, e.col, 16, 26, 1.4);
        if (e.i === 0 && this.run) this.run.parry++; SFX.play('crit'); SFX.play('guard'); break;
      }
      case 'clashPush': this.say('¡EMPUJA!', 0.8); this.ui.clh.classList.add('push'); this.flash = Math.max(this.flash, 0.25); cam.shake(0.8); SFX.play('bigbeam'); g_rumble(300, 0.8); break;
      case 'clashWin': {
        const w = e.w, sx = this.ui.clh; sx.classList.remove('push');
        if (w < 0) { this.tag('¡EMPATE! ¡ESTALLAN LAS DOS!'); this.flash = 0.6; cam.shake(1.3, 2); SFX.play('bigboom'); this.boom(e.x, e.y, e.z, 0xffffff, 2); }
        else {
          const a = this.actors[w]; this.tag('¡' + a.def.name.toUpperCase() + ' SE IMPONE!'); this.flash = 0.45; this.lines = 1; this.blur = 1; cam.shake(1.1, 2); SFX.play('bigbeam'); g_rumble(500, 1);
          ImpactFlash.play(a.def.id, a.def.ix, a.def.col, 'WBWB', a.flip);
        }
        this.burst(e.x, e.y, e.z, 0xffffff, 30, 34, 2); this.ring(e.x, e.y, e.z, 0xffffff, 3, 22, 0.35); break;
      }
      case 'clashEnd': this.el.classList.remove('clash'); this.ui.clh.classList.remove('on', 'push'); this.dim = 0; this.cam.cine = null; this.clashV = null; break;
      case 'ultStart': {
        if (e.i === 0) { this.run.ult++; if (e.sup) this.run.sup++; } this.ui.ultBox.classList.remove('off'); if (e.sup) { this.tag('¡ULTIMATE SUPERIOR!'); const f0 = sim.f[e.i]; for (let k = 0; k < 6; k++) { const an = k * 1.05; this.bolt(f0.x + Math.cos(an) * 7, f0.y + 13, f0.z + Math.sin(an) * 7, f0.x, f0.y + 1.5, f0.z, k & 1 ? e.col : 0xffffff, 1, 0.2); } }
        this.el.classList.add('cine'); this.ui.ult.textContent = e.name; this.ui.ult.style.setProperty('--c', '#' + e.col.toString(16).padStart(6, '0')); this.dim = 1; this.dimCol = e.col;
        const f = sim.f[e.i], a0 = cam.ang, s = e.i ? -1 : 1;
        cam.play(VS.ULT_CINE, (k, P, L) => { const a = a0 + s * (0.5 - k * 1.0), r = 8.4 - 3 * k; L.set(f.x, f.y + 1.9, f.z); P.set(f.x + Math.cos(a) * r, f.y + 2.6 - k * 1.1, f.z + Math.sin(a) * r); return 36 - 8 * k; });
        this.flash = 0.35; SFX.play('charge'); break;
      }
      case 'zProj': this.zFx('proj', e); SFX.play('bigbeam'); break;          // Ultimates de Z Legends 3
      case 'zBoom': this.zFx('boom', e); cam.shake(1); this.flash = Math.max(this.flash, 0.25); SFX.play('bigboom'); break;
      case 'zHit': { if (e.sp) { cam.shake(0.7); this.flash = Math.max(this.flash, 0.2); this.lines = 0.7; SFX.play('bigboom'); break; } /* sin el fotograma de impacto en negro: se veía como un parpadeo del sprite */ cam.shake(1.1); this.flash = 0.3; this.blur = 1; this.lines = 1; SFX.play('bigboom'); break; }
      case 'zMiss': SFX.play('tp'); break;
      case 'spec': { const sf = sim.f[e.i]; this.tag(e.name); SFX.play(e.k === 'buff' ? 'charge' : 'pulse'); fx.add(1, sf.x, sf.y + 1.6, sf.z, 2, e.col, { s1: 9, life: 0.3, a: 0.7 }); break; }   // especial de Z Legends 3
      case 'sBuff': this.burst(e.x, e.y, e.z, e.col, 22, 22, 1.3); fx.add(1, e.x, e.y, e.z, 2, e.col, { s1: 16, life: 0.5, a: 0.6 }); this.flash = Math.max(this.flash, 0.2); SFX.play('stinger'); this.tag('¡POTENCIADO!'); break;
      case 'ctrw': SFX.play('tp'); break;
      case 'ctrMiss': break;
      case 'clashDR': this.lines = 1; this.tag('¡CHOQUE!'); fx.add(3, e.x, e.y, e.z, 2.4, 0xffffff, { s1: 10, life: 0.25 }); this.burst(e.x, e.y, e.z, 0xffffff, 22, 26, 1.4); this.flash = Math.max(this.flash, 0.3); cam.shake(1); SFX.play('stinger'); break;   // los dos Dragon Rush chocan
      case 'ctr': this.lines = 1; this.tag('¡' + e.name + '!'); fx.add(3, e.x, e.y, e.z, 2, 0xffffff, { s1: 9, life: 0.2 }); this.burst(e.x, e.y, e.z, e.col, 18, 22, 1.3); this.flash = Math.max(this.flash, 0.35); cam.shake(0.8); SFX.play('stinger'); break;   // contraataque
      case 'ultGo': if (e.type !== 'zl3') { const ua = this.actors[e.i]; ImpactFlash.play(ua.def.id, ua.def.ix, e.col, 'WBW', ua.flip); } this.el.classList.remove('cine'); cam.shake(0.9); this.blur = 1; this.flash = 0.3; this.lines = 1; SFX.play(e.type === 'beam' ? 'bigbeam' : e.type === 'rush' || e.type === 'slash' || e.type === 'grab' || e.type === 'clone' ? 'dash' : 'pulse'); break;
      case 'beamHit': this.burst(e.x, e.y, e.z, e.col, 7, 22, 1.5); fx.add(0, e.x, e.y, e.z, 3, e.col, { s1: 5, life: 0.14, a: 0.5 }); cam.shake(0.42); SFX.play('hit'); break;
      case 'rushLock': { const f = sim.f[1 - e.i], a0 = cam.ang; cam.play(1.5, (k, P, L) => { const a = a0 + k * 2.6; L.set(f.x, f.y + 1.6, f.z); P.set(f.x + Math.cos(a) * 9, f.y + 2.2 + Math.sin(k * 3.1) * 1.4, f.z + Math.sin(a) * 9); return 34; }); break; }
      case 'rushUp': { const f = sim.f[e.i], foe = sim.f[1 - e.i], a0 = cam.ang;                       // remate superior: contrapicado que sigue al rival hasta el cielo y de vuelta al suelo
        cam.play(1.0, (k, P, L) => { const h = Math.max(0, foe.y - f.y), r = 13 + h * 0.55; L.set(foe.x, (f.y + foe.y) / 2 + 1.8, foe.z); P.set(foe.x + Math.cos(a0) * r, 1.1 + h * 0.12, foe.z + Math.sin(a0) * r); return 46; }); SFX.play('dash'); break; }
      case 'rushHit': if (e.n & 1) this.ghost(e.i, this.actors[e.i].def.col, 0.16); break;
      case 'bombGo': cam.shake(0.5); SFX.play('beam'); break;
      case 'boom':
        if (e.lite) { fx.add(0, e.x, e.y, e.z, 3, 0xffffff, { s1: 7, life: 0.22, a: 0.7 }); fx.add(0, e.x, e.y, e.z, 4, e.col, { s1: 10, life: 0.4, a: 0.5 }); fx.add(1, e.x, 0.08, e.z, 2, e.col, { s1: 13, life: 0.4, flat: true, a: 0.8 });   // impacto de la lluvia de ki: más ligero
          this.burst(e.x, e.y, e.z, e.col, 12, 22, 1.5); this.dust(e.x, e.z, 6, 9); cam.shake(0.45); SFX.play('boom'); break; }
        this.boom(e.x, e.y, e.z, e.col, e.big); g_rumble(300, 1);
        if (e.pil) { for (let k = 0; k < 22; k++) { const an = Math.random() * 6.283, r = Math.random() * 3.2; fx.add(2, e.x + Math.cos(an) * r, Math.random() * 3, e.z + Math.sin(an) * r, 2.4, k % 3 ? e.col : 0xffffff, { vy: 45 + Math.random() * 40, life: 0.5 + Math.random() * 0.3, stretch: 7, a: 0.85 }); }
          for (let k = 0; k < 5; k++) fx.add(0, e.x, 2 + k * 3.6, e.z, 8, e.col, { s1: 4, life: 0.6, a: 0.5 }); }                                       // pilar de energía
        break;
      case 'ultEnd': this.el.classList.remove('cine'); this.dim = 0; break;
    }
  }
  /** Relámpago: línea quebrada de chispas alargadas entre dos puntos */
  bolt(x0, y0, z0, x1, y1, z1, col, w, life) {
    const n = 7, d = Math.hypot(x1 - x0, y1 - y0, z1 - z0), j = d * 0.11; let px = x0, py = y0, pz = z0; w = w || 0.8;
    for (let i = 1; i <= n; i++) {
      const k = i / n, e = i < n ? 1 : 0, qx = x0 + (x1 - x0) * k + (Math.random() - 0.5) * j * e, qy = y0 + (y1 - y0) * k + (Math.random() - 0.5) * j * e, qz = z0 + (z1 - z0) * k + (Math.random() - 0.5) * j * e;
      const sx = qx - px, sy = qy - py, sz = qz - pz, L = Math.hypot(sx, sy, sz) || 1, o = { vx: sx / L * 0.01, vy: sy / L * 0.01, vz: sz / L * 0.01, life: life || 0.12, stretch: L * 1.25 / w };
      this.fx.add(2, (px + qx) / 2, (py + qy) / 2, (pz + qz) / 2, w, 0xffffff, o); o.stretch = L * 1.25 / (w * 2.6); this.fx.add(2, (px + qx) / 2, (py + qy) / 2, (pz + qz) / 2, w * 2.6, col, o);
      px = qx; py = qy; pz = qz;
    }
    this.fx.add(0, x1, y1, z1, 2.2 * w, col, { s1: 0.6, life: 0.14, a: 0.4 });
  }
  /** Línea recta de luz entre dos puntos (tajos, puños que atraviesan) */
  line(x0, y0, z0, x1, y1, z1, col, w, life, ink) {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0, L = Math.hypot(sx, sy, sz) || 1, o = { vx: sx / L * 0.01, vy: sy / L * 0.01, vz: sz / L * 0.01, life, stretch: L / (w * 0.5), a: 1 }, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2;
    if (ink) {                                                          // tajo de manga: hoja blanca afilada sobre un trazo de tinta, y esquirlas a lo largo del corte
      const d = { vx: o.vx, vy: o.vy, vz: o.vz, life: life * 1.15, hard: true, a: 0.92 }; this.fxA.add(6, mx, my, mz, w * 1.5, 0x000000, Object.assign({ stretch: L * 1.04 / (w * 1.5), s1: w * 0.5 }, d)); this.fx.add(6, mx, my, mz, w * 0.62, 0xffffff, Object.assign({}, d, { stretch: L / (w * 0.62), s1: 0.02, a: 1 }));
      for (let i = this.few(5); i > 0; i--) { const k = Math.random(); this.sparks(x0 + sx * k, y0 + sy * k, z0 + sz * k, col, 1, 16, sx / L, 0.4, sz / L, 0.9); }
    }
    this.fx.add(2, mx, my, mz, w * 0.5, 0xffffff, o); const o2 = Object.assign({}, o, { stretch: L / (w * 1.5), a: 0.7 }); this.fx.add(2, mx, my, mz, w * 1.5, col, o2);
    for (let i = 0; i < 6; i++) { const k = Math.random(); this.fx.add(2, x0 + sx * k, y0 + sy * k, z0 + sz * k, 0.8, i & 1 ? col : 0xffffff, { vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14, vz: (Math.random() - 0.5) * 14, life: 0.22, stretch: 3 }); }
  }
  /* ---------------- Entradas, final destructivo y pasivas ---------------- */
  quote(i, txt) {
    const q = this.ui.vq; if (txt == null) { q.classList.remove('on'); return; }
    q.className = 'vq on ' + (i ? 'r' : 'l'); q.style.setProperty('--c', '#' + new THREE.Color(this.actors[i].def.col).lerp(new THREE.Color(0xffffff), 0.35).getHexString());
    q.firstChild.textContent = this.actors[i].def.name; q.lastChild.textContent = txt;
  }
  /** Reparto de la presentación: cada luchador tiene VS_INTRO_SLOT segundos; después sale el rótulo de la ronda */
  stepIntro() {
    const sim = this.sim, I = this.intro, t = sim.pt, end = this.iEnd;
    if (sim.phase !== 'intro' || sim.round !== 1 || t >= end) {            // se acabó (o la han saltado)
      this.intro = null; this.quote(); this.el.classList.remove('cine'); this.ui.ultBox.classList.remove('off'); this.cam.cine = null;
      this.zCutHide(); if (sim.round === 1 && sim.phase === 'intro') this.say(this.rndTxt, 1.5); return;
    }
    const q = t >= this.iS[0] ? 1 : 0, SL = this.iS[q];
    if (q !== I.q) {                                                      // plano corto del que entra
      I.q = q; this.quote(); VsNarr.intro(q); const f = sim.f[q], sd = q ? -1 : 1, cam = this.cam;
      cam.play(SL, (k, P, L) => { L.set(f.x, 2.5, f.z); P.set(f.x + sd * (3.5 - 2.5 * k), 2.1 + 0.5 * k, f.z - 11.5 + 1.8 * k); return 34; });
      cam.pos.set(f.x + sd * 3.5, 2.1, f.z - 11.5); cam.look.set(f.x, 2.5, f.z);
    }
    if (!I.s[q].said && t - (q ? this.iS[0] : 0) > 1.0) { I.s[q].said = 1; this.quote(q, vsVoz(this.ids[q], 'i', this.ids[1 - q])); }
  }
  /** Dónde y cómo se dibuja el luchador i mientras duran las entradas. Devuelve {x, y, z (desplazamiento), hide, fr, pow, roll, sq} */
  introPose(i, a, x, z, T) {
    const sim = this.sim, I = this.intro, st = I.s[i], t = sim.pt - (i ? this.iS[0] : 0), kind = VS_INTRO[this.ids[i]] || 'fly', col = a.def.col, A = a.def.anim, fx = this.fx, o = { x: 0, y: 0, z: 0, hide: false };
    if (t < 0) { o.hide = true; return o; }
    const once = (k, at, fn) => { if (!st[k] && t >= at) { st[k] = 1; fn(); } };
    const zid = a.zid && a.zid[0];
    if (zid && window.ZMOVE_T && ZMOVE_T[zid] && ZMOVE_T[zid].I && ZMoves.ready(zid)) {   // su entrada de Z Legends 3 (la dibuja zPose)
      o.zi = t; once('s', 0.01, () => { SFX.play('charge'); fx.add(1, x, 0.1, z, 2, col, { s1: 10, life: 0.45, flat: true, a: 0.7 }); });
      return o;
    }
    if (a.intros[0]) {                                                    // intro dibujada de su forma (assets/intros.js): aparece, se enciende, su gesto y la pose
      o.isp = FormIntros.frame(t);
      once('s', 0.01, () => { SFX.play('charge'); fx.add(1, x, 0.1, z, 2, col, { s1: 10, life: 0.45, flat: true, a: 0.7 }); });
      once('a', FormIntros.at(7), () => { fx.add(1, x, 1.7, z, 2, col, { s1: 14, life: 0.4 }); fx.add(1, x, 0.1, z, 2, 0xffffff, { s1: 18, life: 0.45, flat: true, a: 0.7 }); this.burst(x, 1.6, z, col, 18, 16, 1.2); this.dust(x, z, 12, 10); this.cam.shake(0.6); SFX.play('impact'); });
      once('b', FormIntros.at(11), () => { this.burst(x, 1.8, z, 0xffffff, 10, 12, 0.9); this.cam.shake(0.35); });
      return o;
    }
    if (kind === 'tp') {                                                  // aparece de golpe
      o.hide = t < 0.45; once('a', 0.45, () => { fx.add(1, x, 1.7, z, 7, 0xffffff, { s1: 0.5, life: 0.2 }); fx.add(0, x, 1.7, z, 3, col, { s1: 8, life: 0.3, a: 0.7 }); this.burst(x, 1.7, z, col, 14, 14, 1.1); a.pop = 0.6; SFX.play('tp'); });
    } else if (kind === 'sky') {                                          // cae del cielo y agrieta el suelo
      const k = Math.min(1, t / 0.5); o.y = 46 * (1 - k) * (1 - k * 0.4); if (k < 1) { o.fr = A.dash; o.roll = -1.2; if ((sim.tick & 1) === 0) this.ghost(i, col, 0.2); }
      once('a', 0.5, () => { this.dust(x, z, 22, 14); this.fxA.add(1, x, 0.07, z, 2, 0x4a4038, { s1: 13, life: 0.9, flat: true, a: 0.75 }); fx.add(1, x, 0.1, z, 2, 0xffffff, { s1: 16, life: 0.35, flat: true, a: 0.8 }); this.cam.shake(0.9); SFX.play('boom'); g_rumble(160, 0.7); });
      if (t >= 0.5 && t < 0.72) o.sq = 0.22 * (1 - (t - 0.5) / 0.22);
    } else if (kind === 'fly') {                                          // llega volando desde fuera y frena en seco
      const k = Math.min(1, t / 0.65), e = (1 - k) * (1 - k), sd = i ? -1 : 1; o.x = sd * 42 * e; o.y = 9 * e; if (k < 1) { o.fr = A.dash; if ((sim.tick & 1) === 0) this.ghost(i, col, 0.2); }
      once('s', 0.01, () => SFX.play('dash')); once('a', 0.65, () => { this.dust(x, z, 12, 9); fx.add(1, x, 1.6, z, 1, col, { s1: 7, life: 0.3 }); });
    } else if (kind === 'float') {                                        // baja despacio, levitando
      const k = Math.min(1, t / 1.5), e = 1 - k * k * (3 - 2 * k); o.y = 8.5 * e; o.pow = k < 1 ? 0.3 : 0;
      if (k < 1 && (sim.tick % 5) === 0) fx.add(0, x + (Math.random() - 0.5) * 2, o.y + 0.2, z + (Math.random() - 0.5) * 2, 0.5, col, { vy: -3, life: 0.5, a: 0.7 });
      once('a', 1.5, () => { fx.add(1, x, 0.1, z, 1, col, { s1: 9, life: 0.5, flat: true, a: 0.7 }); });
    } else if (kind === 'rise') {                                         // surge del suelo
      const k = Math.min(1, t / 0.9); o.y = -7.5 * (1 - k) * (1 - k);
      if (k < 1 && (sim.tick % 3) === 0) { this.dust(x, z, 3, 5); fx.add(0, x + (Math.random() - 0.5) * 2.5, 0.3, z + (Math.random() - 0.5) * 2.5, 0.7, col, { vy: 9, life: 0.45, a: 0.8 }); }
      once('s', 0.01, () => { this.fxA.add(1, x, 0.07, z, 1, 0x2a2430, { s1: 8, life: 1.6, flat: true, a: 0.8 }); SFX.play('boom'); }); once('a', 0.9, () => { this.burst(x, 1.4, z, col, 16, 16, 1.2); a.pop = 0.5; });
    } else {                                                              // aura: ya está ahí, concentrado, y su energía estalla
      if (t < 0.7) { o.fr = A.chgSeq ? A.chgSeq[Math.floor(T * 10) % A.chgSeq.length] : A.idle; o.pow = 0.25 + t; }
      else o.pow = t < 1.6 ? 0.6 : 0;
      once('a', 0.7, () => { fx.add(1, x, 1.7, z, 2, col, { s1: 20, life: 0.45 }); fx.add(1, x, 0.1, z, 2, 0xffffff, { s1: 24, life: 0.5, flat: true, a: 0.8 }); this.burst(x, 1.7, z, col, 26, 24, 1.6); this.dust(x, z, 16, 12); this.cam.shake(0.8); a.pop = 0.8; this.flash = Math.max(this.flash, 0.14); SFX.play('bigboom'); });
    }
    return o;
  }
  /** DRAMATIC FINISH: si ganador y perdedor son uno de los duelos de Z Legends 3 que lo tienen, su escena (js/versus/zdf.js) */
  startDF(e) {
    if (!window.ZDF || this.dfx) return false;
    const wa = this.actors[e.w], la = this.actors[1 - e.w], n = ZDFL.scene(wa.zid[wa.fi], la.zid[la.fi]);
    if (!n || !ZMoves.ready(wa.zid[wa.fi]) || !ZMoves.ready(la.zid[la.fi])) return false;
    const A = ZMoves.D[wa.zid[wa.fi]].a; if (!Object.keys(A).some((k) => /^Dramatic/.test(k))) return false;
    this.sim.dfT = 600; this.ui.big.classList.remove('go'); this.el.classList.add('cine'); this.ui.ultBox.classList.add('off');
    this.dfx = new VsDramatic(this, n, e.w);
    const out = () => { if (this.dfx) return setTimeout(out, 200); this.el.classList.remove('cine'); this.ui.ultBox.classList.remove('off'); }; setTimeout(out, 500);
    return true;
  }
  /** FINAL DESTRUCTIVO: el K.O. que cierra el combate, con un golpe fuerte o una Ultimate, manda al perdedor contra una montaña */
  startFinal(e) {
    const sim = this.sim, l = sim.f[1 - e.w], M = this.arena.mts, cam = this.cam; let best = null, bd = 9;
    for (const m of M) {                                                  // la montaña alta que quede más en la dirección del golpe
      if (m.userData.h < 95 || m.userData.dead) continue; const a = Math.atan2(m.position.z - l.z, m.position.x - l.x); let d = Math.abs(a - Math.atan2(e.dz, e.dx)); if (d > Math.PI) d = 6.2832 - d;
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) return;
    const U = best.userData, iy = 16, rr = U.R * (1 - (iy + 62) / U.h) * 0.85, mx = best.position.x, mz = best.position.z, mh = Math.hypot(mx - l.x, mz - l.z) || 1, ux = (mx - l.x) / mh, uz = (mz - l.z) / mh;
    const F = this.fin = { t: 0, l: l.i, w: e.w, mt: best, x0: l.x, y0: l.y, z0: l.z, x1: mx - ux * rr, y1: iy, z1: mz - uz * rr, ux, uz, px: l.x, py: l.y, pz: l.z, gone: false, hit: false, cut: false, n: 0, col: this.actors[e.w].def.col };
    this.ui.big.classList.remove('go'); this.slow = 0.25; this.el.classList.add('cine'); this.ui.ultBox.classList.add('off'); SFX.play('stinger');
    cam.play(VS_FIN.end, (k, P, L) => {
      if (F.t < VS_FIN.cut) { L.set(F.px, F.py + 1.6, F.pz); P.set(F.x0 - ux * 15 - uz * 5, F.y0 + 5.5, F.z0 - uz * 15 + ux * 5); return 42; }           // desde detrás del que pega: lo ve alejarse
      P.set(F.x1 - ux * 62 - uz * 34, F.y1 + 14, F.z1 - uz * 62 + ux * 34); L.set(F.x1, F.y1 + 6, F.z1);                                                // corte: junto a la montaña
      if (!F.cut) { F.cut = true; cam.pos.copy(P); cam.look.copy(L); } return 46;
    });
  }
  stepFinal(dt) {
    const F = this.fin, fx = this.fx, fxA = this.fxA, V = VS_FIN, cam = this.cam, col = F.col; F.t += dt;
    if (!F.hit) {
      const k = Math.max(0, Math.min(1, (F.t - V.go) / (V.hit - V.go))), e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      F.px = F.x0 + (F.x1 - F.x0) * e; F.pz = F.z0 + (F.z1 - F.z0) * e; F.py = F.y0 + (F.y1 - F.y0) * e + Math.sin(k * Math.PI) * 9;
      if (k > 0 && k < 1) { this.ghost(F.l, 0xffffff, 0.3); fx.add(0, F.px, F.py + 1.6, F.pz, 3.5, col, { s1: 0.5, life: 0.35, a: 0.6 }); fx.add(2, F.px, F.py + 1.6, F.pz, 2.4, 0xffffff, { vx: -F.ux * 60, vz: -F.uz * 60, life: 0.22, stretch: 9 }); }
      if (k >= 1) {                                                       // impacto
        F.hit = true; F.gone = true; const x = F.x1, y = F.y1, z = F.z1; this.say('¡FINAL DESTRUCTIVO!', 2.4);
        fx.add(0, x, y, z, 20, 0xffffff, { s1: 90, life: 0.5, a: 0.9 }); fx.add(0, x, y, z, 30, col, { s1: 150, life: 1.1, a: 0.6 }); fx.add(1, x, y, z, 10, 0xffffff, { s1: 170, life: 0.8 }); fx.add(1, x, y, z, 10, col, { s1: 110, life: 1.1 });
        this.burst(x, y, z, col, 24, 190, 12); this.sparks(x, y, z, col, 22, 240, -F.ux, 0.5, -F.uz, 9); this.ring(x, y, z, 0xffffff, 12, 150, 0.4); this.lines = 1; this.flash = 0.75; this.chroma = 0.03; cam.shake(1.3); SFX.play('bigboom'); g_rumble(500, 1);
        for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, v = 30 + Math.random() * 70; fxA.add(5, x, y, z, 2.5 + Math.random() * 4, 0x2a2430, { vx: Math.cos(a) * v - F.ux * 25, vz: Math.sin(a) * v - F.uz * 25, vy: 25 + Math.random() * 60, g: 50, life: 2.6, s1: 1.5 }); }
      }
      return;
    }
    const m = F.mt, U = m.userData, k = Math.min(1, (F.t - V.hit) / 2.0);                  // la montaña se parte y se hunde
    if (!U.dead) { U.dead = 1; }
    m.scale.y = 1 - 0.55 * k * k; m.scale.x = m.scale.z = 1 + 0.18 * k; m.position.y = U.y - U.h * 0.3 * k * k; m.rotation.z = 0.1 * k;
    if (k < 1) {
      cam.shake(0.5 * (1 - k)); F.n++;
      if (F.n % 6 === 0) { const a = Math.random() * 6.283, r = Math.random() * U.R * 0.7; fxA.add(4, F.x1 + Math.cos(a) * r, F.y1 - 14 + Math.random() * 16 * (1 - k), F.z1 + Math.sin(a) * r, 12, 0xb8a898, { vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, vy: 4 + Math.random() * 6, drag: 0.8, life: 1.8, s1: 30, a: 0.28 }); }
      if (F.n % 14 === 5 && k < 0.6) { const a = Math.random() * 6.283, r = 10 + Math.random() * 22, x = F.x1 + Math.cos(a) * r, y = F.y1 + (Math.random() - 0.3) * 26, z = F.z1 + Math.sin(a) * r; fx.add(0, x, y, z, 8, 0xffffff, { s1: 40, life: 0.35, a: 0.8 }); fx.add(0, x, y, z, 12, col, { s1: 60, life: 0.6, a: 0.55 }); fx.add(1, x, y, z, 6, col, { s1: 70, life: 0.5 }); this.flash = Math.max(this.flash, 0.2); SFX.play('boom'); }
    }
    if (F.t > V.end && !F.out) { F.out = true; this.el.classList.remove('cine'); this.ui.ultBox.classList.remove('off'); }
  }
  /** Avisos y efectos de las pasivas */
  onPas(e) {
    const fx = this.fx, col = this.actors[e.i].def.col;
    switch (e.k) {
      case 'senzu': this.tag('¡JUDÍA SENZU!'); fx.add(1, e.x, e.y, e.z, 1, 0x7dffb0, { s1: 10, life: 0.5 }); this.burst(e.x, e.y, e.z, 0x7dffb0, 18, 12, 1.2); SFX.play('heal'); break;
      case 'zenkai': this.tag('¡ZENKAI! +' + this.sim.f[e.i].zk * 4 + ' % DE FUERZA'); fx.add(1, e.x, e.y, e.z, 1, col, { s1: 9, life: 0.4 }); this.burst(e.x, e.y, e.z, col, 12, 14, 1.1); this.actors[e.i].pop = 0.4; SFX.play('ki'); break;
      case 'armadura': fx.add(3, e.x, e.y, e.z, 1.5, 0xffe27a, { s1: 4.5, life: 0.16 }); fx.add(1, e.x, e.y, e.z, 3.6, 0xffe27a, { s1: 4.4, life: 0.2, a: 0.7 }); SFX.play('guard'); break;
      case 'absorbe': fx.add(1, e.x, e.y, e.z, 7, col, { s1: 0.5, life: 0.25 }); fx.add(0, e.x, e.y, e.z, 2.5, 0xffffff, { s1: 0.4, life: 0.25, a: 0.8 }); SFX.play('ki'); break;
      case 'kamikaze': this.tag('¡AUTODESTRUCCIÓN!'); this.boom(e.x, e.y, e.z, 0xb8ff5a, 2); break;
      case 'cambio': this.tag('¡CAMBIO DE CUERPO!'); this.flash = Math.max(this.flash, 0.4); for (const f of this.sim.f) { fx.add(1, f.x, f.y + 1.6, f.z, 1, 0xc88aff, { s1: 12, life: 0.45 }); this.burst(f.x, f.y + 1.6, f.z, 0xc88aff, 16, 16, 1.2); } this.cam.shake(0.6); SFX.play('tp'); break;
      // Pasivas propias de cada guerrero: un aviso corto y un destello de su color
      default: {
        const T = { portal: ['¡BRECHA DIMENSIONAL!', 0xc88aff, 'tp'], inmortal: ['¡INMORTAL!', 0xffe27a, 'heal'], caramelo: ['¡DEBILITADO!', 0xff8ad8, 'ki'], frio: ['¡CONGELADO!', 0x9fe6ff, 'guard'],
          vision: ['¡VISIÓN DEL FUTURO!', 0xd04aff, 'tp'], elite: ['¡GOLPE DE ÉLITE!', 0xffb347, 'ki'], aprendiz: ['+25 TRANSFORMACIÓN', 0xffd84a, 'ki'] }[e.k];
        if (!T) break;
        this.tag(T[0]); fx.add(1, e.x, e.y, e.z, 1, T[1], { s1: 9, life: 0.4 }); this.burst(e.x, e.y, e.z, T[1], 12, 12, 1.1); SFX.play(T[2]);
      }
    }
  }
  boomLite(e) { this.fx.add(0, e.x, e.y, e.z, 2, 0xffffff, { s1: 4.5, life: 0.3, a: 0.5 }); this.fx.add(1, e.x, e.y, e.z, 1.5, 0xffffff, { s1: 9, life: 0.4, a: 0.8 }); this.burst(e.x, e.y, e.z, 0xffffff, 22, 26, 1.1); }
  /** Vuelve a simular el combate en silencio hasta 2,2 s antes del K.O. final y lo reproduce a cámara lenta hasta 1,3 s después.
      Si la simulación no sale igual que la original (por ejemplo, porque algo cambió fuera de las órdenes), no se enseña */
  startReplay(w) {
    const R = this.rec; if (!R || R.ko < 0 || Save.d.opt.noReplay) return false;
    const i0 = Math.max(0, R.ko - 132), end = Math.min(R.cmds.length, R.ko + 78);
    let rs;
    try {
      rs = new VsSim(R.A, R.B, Object.assign({}, R.opt)); rs.rng = vsRng(R.opt.seed);
      for (let i = 0; i < i0; i++) { const q = R.cmds[i]; if (q[2]) rs.pt = this.iEnd; vsStep(rs, q[0], q[1]); rs.ev.length = 0; }
    } catch (err) { console.warn('Repetición: no se pudo simular', err); return false; }
    const P = R.px, j = 4 * (i0 - 1);                                  // comprueba posición y vida de los dos al empezar la repetición
    if (i0 > 0 && [rs.f[0].x, rs.f[1].x, rs.f[0].hp, rs.f[1].hp].some((v, k) => Math.abs(v - P[j + k]) > (k < 2 ? 0.05 : 0.5))) { console.warn('Repetición: la simulación no coincide'); return false; }
    this.realSim = this.sim; this.sim = rs; this.rp = { rec: R, i: i0, i0, end, w };
    for (let i = 0; i < 2; i++) { const f = rs.f[i], p = this.prev[i]; p.x = f.x; p.y = f.y; p.z = f.z; }
    this.acc = 0; this.slow = 0; this.el.classList.add('rpl');
    if (!this.el.querySelector('.rplL')) this.el.insertAdjacentHTML('beforeend', '<div class="rplL"><i></i>REPETICIÓN<small>' + vsKeyName(VS_KEYS[0].ATK) + ' para saltar</small></div>');
    return true;
  }
  endReplay() {
    const w = this.rp.w; this.sim = this.realSim; this.realSim = null; this.rp = null; this.rec = null;
    this.scale = 1; this.slow = 0; this.el.classList.remove('rpl'); this.finish(w);
  }
  finish(w) {
    const d = this.actors[w].def, c = this.cfg, sim = this.sim, tw = c.mode === 'ladder' ? this.tw : null, win = c.mode === 'online' && this.net ? w === this.net.side : w === 0, S = VsStats.d(), N = VS_TOWER.n;
    VsStats.fight(this.ids[0], win, win && sim.f[1].wins === 0, Math.round(sim.tick / 60), this.run, c.mode === 'local');
    let h2 = '¡GANA ' + d.name + '!', p = (win ? 'Jugador 1' : c.mode === 'local' ? 'Jugador 2' : 'CPU') + ' · ' + sim.f[0].wins + ' - ' + sim.f[1].wins, btn = [['rematch', 'Revancha'], ['reselect', 'Cambiar luchadores'], ['exit', 'Salir al menú']];
    if (tw) {                                                           // Torre: premio por victoria, siguiente rival o fin
      if (win) {
        const z = 100 * (tw.i + 1), cr = 15; tw.zeni += z; tw.cry += cr; Save.d.zeni += z; Save.d.crystals = (Save.d.crystals || 0) + cr; S.towerBest = Math.max(S.towerBest, tw.i + 1);
        if (tw.i >= N - 1) {
          const first = !S.tower[tw.level], bonus = VS_TOWER.levels[tw.level].cry * (first ? 2 : 1); S.tower[tw.level] = (S.tower[tw.level] || 0) + 1; Save.d.crystals += bonus; tw.cry += bonus;
          h2 = '¡TORRE SUPERADA!'; p = N + ' rivales derrotados · +' + tw.zeni + ' zeni · +' + tw.cry + ' cristales' + (first ? ' (primera vez: premio doble)' : ''); btn = [['reselect', 'Volver al Versus'], ['exit', 'Salir al menú']]; SFX.play('stinger');
        } else { h2 = '¡VICTORIA!'; p = 'Rival ' + (tw.i + 1) + ' de ' + N + ' superado · +' + z + ' zeni · +' + cr + ' cristales<br>Siguiente: <b>' + nice(vsCharById(tw.foes[tw.i + 1].id).name) + '</b>' + (tw.i + 1 === N - 1 ? ' · jefe final' : ''); btn = [['next', 'Siguiente combate'], ['reselect', 'Abandonar la torre']]; }
      } else { h2 = 'DERROTA'; p = 'Has caído ante ' + d.name + ' en el combate ' + (tw.i + 1) + ' de ' + N + '.'; btn = tw.cont > 0 ? [['retry', 'Reintentar (queda 1 continuación)'], ['reselect', 'Abandonar la torre']] : [['reselect', 'Volver al Versus'], ['exit', 'Salir al menú']]; }
      Save.write();
    }
    let quote = vsVoz(this.ids[w], 'w', this.ids[1 - w]);
    if (this.story) {                                                    // historia: estrellas, premios y el diálogo de después
      const R = this.story.result(w), nx = this.story.next(); h2 = R.h2; p = R.p;
      btn = R.win ? (nx ? [['stgo', 'Siguiente capítulo'], ['rematch', 'Repetir'], ['reselect', 'Volver a la historia']] : [['reselect', 'Volver a la historia'], ['exit', 'Salir al menú']]) : [['rematch', 'Reintentar'], ['reselect', 'Volver a la historia']];
      const post = R.win && this.story.C.post; if (post && post.length) quote = post.map(([who, t]) => (who === 'n' ? '' : this.actors[who].def.name + ': ') + t).join(' ');
    }
    if (c.mode === 'online' && this.net) {                                // en línea: el ganador por su nombre y vuelta a la sala
      const N = this.net, mine = w === N.side; N.live = false;
      h2 = mine ? '¡HAS GANADO!' : '¡GANA ' + escHtml(N.peer ? N.peer.name : 'EL RIVAL') + '!'; p = d.name + ' · ' + sim.f[N.side].wins + ' - ' + sim.f[1 - N.side].wins; btn = [['lobby', 'Volver a la sala'], ['exit', 'Salir al menú']];
    }
    if (VsStats.newMast && VsStats.newMast.length) p += '<br>' + VsStats.newMast.map((m) => m.icon + ' Maestría: <b>' + m.name + '</b>').join(' · ') + ' (cóbrala en el Rastreador)';
    // Pantalla de victoria: la cámara rodea al ganador, que suelta su frase (distinta según a quién haya vencido)
    const wf = sim.f[w], a0 = this.cam.ang;
    this.vic = { w, t: 0 }; this.el.classList.add('cine'); this.ui.ultBox.classList.add('off'); this.ui.end.classList.add('win');
    this.cam.play(1e6, (k, P, L) => { const t = this.vic ? this.vic.t : 0, a = a0 + 0.5 - Math.min(1, t / 2.2) * 0.5 + t * 0.07, r = 17 - 4 * Math.min(1, t / 1.6); L.set(wf.x, wf.y + 0.7, wf.z); P.set(wf.x + Math.cos(a) * r, wf.y + 0.9 + 0.8 * Math.min(1, t / 2), wf.z + Math.sin(a) * r); return 31; });   // el ganador queda en la mitad de arriba, sobre el panel
    this.ui.end.firstChild.innerHTML = '<h2>' + h2 + '</h2><p>' + p + '</p><q>' + quote + '</q><div class="bt">' + btn.map((b, i) => '<button' + (i ? '' : ' class="go"') + ' data-v="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>'; if (this.touch) this.touch.clear();
    setTimeout(() => { if (this.sim && this.sim.phase === 'end') this.ui.end.classList.add('on'); }, 1500); SFX.music('victory'); SFX.play('stinger'); if (!this.trn && !this.tuto) VsNarr.win(w, sim.f[w].hp >= sim.f[w].hpMax, c.mode !== 'local');
  }

  /** Pestaña Controles: teclas de los dos jugadores (se pueden cambiar) y la guía de mecánicas */
  keysPane() {
    const w = this.bindWait, col = (p) => '<div class="kcol p' + (p + 1) + '"><h4>JUGADOR ' + (p + 1) + ' · TECLADO</h4><div class="kg">' +
      VS_ACTS.map(([a, t]) => { const on = w && w.p === p && w.a === a; return '<button class="kb' + (on ? ' on' : '') + '" data-v="bind" data-a="' + p + ':' + a + '"><span>' + t + '</span><kbd>' + (on ? '…' : vsKeyName(VS_KEYS[p][a])) + '</kbd></button>'; }).join('') + '</div></div>';
    return '<div class="keys"><p class="kmsg">' + (w ? 'Pulsa la tecla nueva. <b>Esc</b> para cancelar.' : 'Toca una acción y pulsa la tecla que quieras. Si ya la usaba otra acción, se intercambian.') + (this.bindMsg ? ' <b>' + this.bindMsg + '</b>' : '') + '</p>' +
      '<div class="kcols">' + col(0) + col(1) + '</div><div class="vseg"><button data-v="bindreset"' + (VsBinds.changed() ? '' : ' disabled') + '>Restablecer teclas</button></div>' + VS_KEYS_TIPS + '</div>';
  }
  /** Espera la siguiente tecla y la asigna (Esc cancela). La pulsación no llega al resto del juego */
  startBind(p, a) {
    if (this.bindOff) this.bindOff();
    this.bindWait = { p, a }; this.bindMsg = '';
    const paint = () => { const q = () => this.ui.sel.querySelector('.pane'), y = q() ? q().scrollTop : 0; this.renderSelect(); if (q()) q().scrollTop = y; };
    const on = (e) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') {
        if (!VsBinds.ok(e.code)) { this.bindMsg = 'Esa tecla no se puede usar.'; paint(); return; }
        VsBinds.set(p, a, e.code); Save.write(); this.refreshHint();
      }
      this.bindOff();
    };
    this.bindOff = () => { window.removeEventListener('keydown', on, true); this.bindOff = null; this.bindWait = null; this.bindMsg = ''; if (this.active && !this.sim) paint(); };
    window.addEventListener('keydown', on, true);
    paint();
  }
  /** Actualiza la línea de teclas que se ve durante el combate */
  refreshHint() { const h = this.el.querySelector('.hint'); if (h) h.innerHTML = vsHint(); }
  /** Panel del entrenamiento: último combo, récord de la sesión y ajustes (también con las teclas 1-4 y R) */
  renderTrn(onlyNums) {
    const t = this.trn, c = this.cfg, el = this.ui.trn; if (!t) return;
    if (onlyNums && el.firstChild) { el.firstChild.innerHTML = this.trnNums(); return; }
    const b = (k, key, txt) => '<button data-v="trn" data-a="' + k + '"><kbd>' + key + '</kbd>' + txt + '</button>';
    el.innerHTML = '<div>' + this.trnNums() + '</div><div class="vseg">' + b('dummy', '1', 'Rival: ' + VS_DUMMY[c.dummy]) + b('ki', '2', 'Ki ' + (c.tki === '1' ? 'infinito' : 'normal')) + b('tm', '3', 'Barra ' + (c.ttm === '1' ? 'llena' : 'normal')) + b('pos', 'R', 'Recolocar') + b('base', '4', 'Volver a base') + '</div>';
  }
  /** Lista de movimientos de la pausa (vsMoveList, versus/vsel.js); con 2 jugadores, una pestaña para cada uno */
  renderMoves() {
    const el = this.ui.pause.querySelector('.pzm'), sim = this.sim; if (!el || !sim) return;
    const two = this.cfg.mode === 'local', p = two ? this.mlP || 0 : 0, f = sim.f[p], d = f.def;
    el.innerHTML = (two ? '<nav class="vseg">' + ['Jugador 1', 'Jugador 2'].map((t, i) => '<button data-v="mlp" data-a="' + i + '"' + (i === p ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</nav>' : '') +
      '<h3>' + nice(d.name || '') + (d.form ? ' <small>' + nice(d.form) + '</small>' : '') + '</h3>' + vsMoveList(f, p);
  }
  trnNums() { const t = this.trn; return 'Último combo: <b>' + t.cmb + ' golpes</b> · <b>' + Math.round(t.dmg) + '</b> de daño · Récord: <b>' + Math.round(t.max) + '</b>'; }

  /** Efectos que dependen del estado de cada paso (estelas, carga, chispas del rayo) */
  /** ¿Lo maneja una persona (teclado, mando o pantalla táctil)? */
  human(i) { const p = this.inputs && this.inputs[i]; return !!p && !(p instanceof VsAI) && !(typeof VsDummy !== 'undefined' && p instanceof VsDummy); }
  /** Tecla (o botón) de una acción para el jugador i, lista para el HUD */
  keyOf(i, act) {
    if (this.touch && i === 0) return '<b>' + ({ ULT: 'ULTI', ATK: 'GOLPE', CHARGE: 'CARGAR' }[act] || act) + '</b>';
    return '<b>' + vsKeyName(VS_KEYS[i][act]) + '</b>';
  }
  /** Empieza el choque: plano lateral, impact frame doble y el marcador del pulso */
  clashStart(e) {
    const sim = this.sim, ui = this.ui, A = this.actors;
    ui.clw.classList.remove('on'); this.el.classList.remove('cine'); this.el.classList.add('clash'); ui.ultBox.classList.add('off');
    const f0 = sim.f[0], f1 = sim.f[1], left = sim.screenX(f1.x - f0.x, f1.z - f0.z) >= 0 ? 0 : 1;      // quién sale a la izquierda de la pantalla
    this.clashV = { left, taps: [0, 0], hit: 0 };
    const css = (c) => '#' + c.toString(16).padStart(6, '0');
    ui.cha.style.background = css(A[left].def.col); ui.chbb.style.background = css(A[1 - left].def.col);
    [left, 1 - left].forEach((i, k) => { const n = ui.chn[k]; n.querySelector('span').textContent = e.names[i]; n.style.setProperty('--c', css(A[i].def.col)); });
    const hs = [0, 1].filter((i) => this.human(i));
    ui.chk.innerHTML = !hs.length ? '' : hs.length === 2 ? 'J1: machaca ' + this.keyOf(0, 'ATK') + ' · mantén ' + this.keyOf(0, 'CHARGE') + ' &nbsp;|&nbsp; J2: machaca ' + this.keyOf(1, 'ATK') + ' · mantén ' + this.keyOf(1, 'CHARGE')
      : 'Machaca ' + this.keyOf(hs[0], 'ATK') + ' para empujar · mantén ' + this.keyOf(hs[0], 'CHARGE') + ' para gastar ki y empujar el doble';
    ui.clh.classList.add('on'); this.say('¡CHOQUE!', 1.0); this.dim = 1; this.dimCol = A[e.by].def.col;
    this.flash = 0.5; this.cam.shake(1, 2); SFX.play('bigboom'); g_rumble(400, 1);
    ImpactFlash.playDuo({ cid: A[left].def.id, fi: A[left].def.ix, col: A[left].def.col }, { cid: A[1 - left].def.id, fi: A[1 - left].def.ix, col: A[1 - left].def.col }, 'CWBC');
    const C = VS.CLASH, cx = sim.cx, cz = sim.cz, k0 = sim.clash;
    this.cam.play(C.intro + C.push + C.out, (k, P, L) => {             // de lado, a media distancia, y se va cerrando sobre el punto del choque
      const q = sim.clash || k0, [px, py, pz] = sim.clash ? sim.clashPoint() : [q.mx, q.y + 1.7, q.mz], t = Math.min(1, k * 1.6), r = 24 - 5 * t, sw = Math.sin(k * 5) * 0.1;
      L.set(q.mx + (px - q.mx) * 0.3, py, q.mz + (pz - q.mz) * 0.3); P.set(q.mx + (cx * Math.cos(sw) - q.nx * Math.sin(sw)) * r, q.y + 3.4 - t * 1.2, q.mz + (cz * Math.cos(sw) - q.nz * Math.sin(sw)) * r); return 44 - 4 * t;
    });
  }
  /** Rayos, esferas, chispas y marcador del choque (cada fotograma) */
  drawClash(T, light) {
    const sim = this.sim, k = sim.clash, fx = this.fx, A = this.actors, R = Math.random, V = this.clashV; if (!k || !V) return;
    const [px, py, pz] = sim.clashPoint(), C = VS.CLASH;
    const grow = k.ph === 0 ? Math.min(1, k.t / 0.5) : 1, fade = k.ph === 2 && k.w < 0 ? Math.max(0, 1 - k.t / (C.out * 0.5)) : 1;
    const beams = [this.beam, this.beam2];
    for (let i = 0; i < 2; i++) {
      const f = sim.f[i], o = sim.f[1 - i], dx = o.x - f.x, dz = o.z - f.z, h = Math.hypot(dx, dz) || 1, ux = dx / h, uz = dz / h, col = A[i].def.col;
      const ox = f.x + ux * 1.3, oy = f.y + 1.7, oz = f.z + uz * 1.3, along = ((px - ox) * ux + (pz - oz) * uz) * grow;
      const sph = k.type[i] === 'bomb' || k.type[i] === 'nova', burn = k.burn[i], pulse = 1 + Math.sin(T * 34 + i * 2) * 0.06, bm = beams[i];
      const len = sph ? along - 2.6 : along + 0.6;
      bm.mesh.visible = len > 0.2 && fade > 0;
      if (bm.mesh.visible) { bm.u.uA.value.set(ox, oy, oz); bm.u.uDir.value.set(ux, 0, uz); bm.u.uLen.value = len; bm.u.uW.value = (sph ? 1.4 : 3.4) * (1 + 0.3 * burn) * pulse; bm.u.uCol.value.setHex(col); bm.u.uT.value = T; bm.u.uPow.value = (0.85 + 0.25 * burn) * fade; }
      if (sph && along > 0.5 && fade > 0) {                              // la bola gigante, empujada contra el punto del choque
        const r = 2.4 * pulse * (1 + 0.15 * burn), x = px - ux * r * 0.8, z = pz - uz * r * 0.8;
        fx.now(0, x, py, z, r * 2.6, col, 0.6 * fade); fx.now(0, x, py, z, r * 1.3, 0xffffff, 0.6 * fade); fx.now(3, x, py, z, r * 2.1, 0xffffff, 0.35 * fade, T * 2); light(x, py, z, col, 1.1);
      }
      fx.now(0, ox, oy, oz, 2.4 * pulse * fade, col, 0.55); fx.now(0, ox, oy, oz, 1.1 * fade, 0xffffff, 0.8);   // brillo en las manos
      if (burn && (sim.tick & 1)) for (let n = 0; n < 2; n++) { const a = R() * 6.283; fx.add(2, f.x + Math.cos(a) * 1.1, f.y + 0.2 + R() * 2.4, f.z + Math.sin(a) * 1.1, 1, n ? col : 0xffffff, { vy: 14 + R() * 8, life: 0.3, stretch: 4, a: 0.7 }); }   // gastando ki: llamas de aura
      if (k.taps[i] > V.taps[i]) { V.taps[i] = k.taps[i]; fx.add(1, ox, oy, oz, 1, col, { s1: 3.6 + burn * 2, life: 0.14, a: 0.8 }); if (R() < 0.5) fx.add(2, px, py, pz, 1.3, col, { vx: -ux * 30, vy: (R() - 0.5) * 20, vz: -uz * 30, life: 0.2, stretch: 4 }); }
    }
    if (grow >= 1 && fade > 0) {                                         // el punto del choque: dos colores peleando, núcleo blanco, chispas y rayos
      const c0 = A[0].def.col, c1 = A[1].def.col, p = 1 + Math.sin(T * 42) * 0.09, tug = Math.min(1, Math.abs(k.drv[0] - k.drv[1]) * 0.35);
      fx.now(0, px, py, pz, 4.4 * p * fade, c0, 0.4); fx.now(0, px, py, pz, 4 * (2 - p) * fade, c1, 0.4); fx.now(0, px, py, pz, 1.9 * p * fade, 0xffffff, 0.75);
      fx.now(3, px, py, pz, 4.6 * fade, 0xffffff, 0.35, T * 4); fx.now(3, px, py, pz, 3.6 * fade, k.p > 0 ? c0 : c1, 0.4, -T * 3); light(px, py, pz, k.p > 0 ? c0 : c1, 1.1 * fade);
      for (let n = 0; n < 2; n++) { const a = R() * 6.283, e = (R() - 0.5) * 2, v = 22 + R() * 26; fx.add(2, px, py, pz, 0.9, n & 1 ? c0 : c1, { vx: -k.nz * Math.cos(a) * v, vy: Math.sin(a) * v + e * 6, vz: k.nx * Math.cos(a) * v, life: 0.2, stretch: 5, a: 0.75 }); }
      if (sim.tick % 4 === 0) { const a = R() * 6.283; this.bolt(px, py, pz, px + Math.cos(a) * 5, py + (R() - 0.3) * 5, pz + Math.sin(a) * 5, R() < 0.5 ? c0 : c1, 0.45, 0.1); }
      if (sim.tick % 12 === 0) { fx.add(1, px, 0.1, pz, 1, sim.tick % 24 ? c0 : c1, { s1: 9 + tug * 5, life: 0.4, flat: true, a: 0.55 }); if (py < 9) this.dust(px, pz, 4, 12); }
      this.cam.shake(0.22 + tug * 0.4);
    }
    // Marcador: el punto blanco va hacia quien va perdiendo
    const lw = V.left === 0 ? k.p : -k.p, pc = 50 + lw * 50, ui = this.ui;
    ui.chm.style.left = pc.toFixed(1) + '%'; ui.cha.style.width = pc.toFixed(1) + '%'; ui.chbb.style.width = (100 - pc).toFixed(1) + '%';
    [V.left, 1 - V.left].forEach((i, n) => { const el = ui.chn[n]; el.classList.toggle('burn', !!k.burn[i]); el.querySelector('em').textContent = k.burn[i] ? '¡GASTANDO KI! ' + Math.round(sim.f[i].ki) : 'KI ' + Math.round(sim.f[i].ki); });
  }
  simFx() {
    const sim = this.sim, fx = this.fx, T = sim.tick;
    for (const f of sim.f) {
      const col = this.actors[f.i].def.col;
      if (f.st === 'dash' && (T & 1) === 0) this.ghost(f.i, col, 0.22);
      if (f.st === 'launched' && (T & 3) === 0) this.ghost(f.i, 0xffffff, 0.16);
      if (f.st === 'flurry' && (T & 1) === 0) this.ghost(f.i, col, 0.13);
      if (f.st === 'atk' && f.t < 0.14 && (T & 1) === 0) this.ghost(f.i, col, 0.1);                       // estela de los golpes rápidos
      if (f.st === 'heavy' && f.t > 0.08 && f.t < 0.3 && (T & 1) === 0) this.ghost(f.i, 0xffffff, 0.15);
      if (f.st === 'shot' && !f.done && f.chg && T % 2 === 0) { const a = Math.random() * 6.283, r = 3 + Math.random() * 2; fx.add(2, f.x + Math.cos(a) * r, f.y + 1.7 + (Math.random() - 0.5) * 3, f.z + Math.sin(a) * r, 0.8, T % 4 ? col : 0xffffff, { vx: -Math.cos(a) * r / 0.2, vz: -Math.sin(a) * r / 0.2, life: 0.18, stretch: 4 }); }   // ki cargándose
      if (f.ctr > 0 && T % 3 === 0) fx.add(0, f.x, f.y + 1.6, f.z, 3.2, 0xffffff, { s1: 1.5, life: 0.15, a: 0.35 });                        // ventana de contraataque
      if (f.st === 'charge' || (f.st === 'ult' && sim.ult && sim.ult.ph === 0)) {
        if ((T & 1) === 0) { const a = Math.random() * 6.283, r = 1 + Math.random() * 1.8; fx.add(2, f.x + Math.cos(a) * r, f.y + Math.random() * 1.5, f.z + Math.sin(a) * r, 0.9, T % 6 ? col : 0xffffff, { vy: 9 + Math.random() * 9, life: 0.4, stretch: 3 }); }
        if (T % 14 === 0 && f.y < 0.5) { fx.add(1, f.x, 0.09, f.z, 2, col, { s1: 10, life: 0.45, flat: true, a: 0.8 }); this.fxA.add(5, f.x + (Math.random() - 0.5) * 4, 0.2, f.z + (Math.random() - 0.5) * 4, 0.3, 0x3a3038, { vy: 5 + Math.random() * 4, life: 0.8, s1: 0.1 }); }
        if (f.st === 'charge' && (this.chargeSnd -= VS_DT) <= 0) { this.chargeSnd = 1.5; SFX.play('charge'); }
      }
      if (f.fi >= 2 && f.st !== 'ko' && (T + f.i * 7) % (f.fi >= 3 ? 9 : 16) === 0) {     // formas altas: chispas eléctricas alrededor del cuerpo
        const a = Math.random() * 6.283, r = 0.9 + Math.random() * 0.7, y0 = f.y + 0.4 + Math.random() * 2.6; this.bolt(f.x + Math.cos(a) * r, y0, f.z + Math.sin(a) * r, f.x + Math.cos(a + 1.3) * r, y0 + (Math.random() - 0.5) * 1.8, f.z + Math.sin(a + 1.3) * r, T % 2 ? col : 0xffffff, 0.28, 0.1);
      }
      if (f.st === 'stun' && T % 5 === 0) { const a = T * 0.2; fx.add(3, f.x + Math.cos(a) * 1.1, f.y + 3.5, f.z + Math.sin(a) * 1.1, 1.1, 0xffe27a, { life: 0.25 }); }
    }
    for (const s of sim.shots) if (!s.big && (T & 1) === 0) { if (s.disc) fx.add(1, s.x, s.y, s.z, s.r * 2.2, s.col, { s1: s.r * 0.6, life: 0.24, a: 0.6, flat: true }); else fx.add(0, s.x, s.y, s.z, 1.7, s.col, { s1: 0.3, life: 0.2, a: 0.7 }); }
    const am = this.arena.P.amb;                                        // ambiente de la arena: nieve, ascuas, polvo, motas...
    if (am && Math.random() < am.n / 60) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 38, up = am.vy > 0;
      (am.add ? fx : this.fxA).add(am.kind, Math.cos(a) * r, up ? Math.random() * 3 : 16 + Math.random() * 10, Math.sin(a) * r, am.s * (0.6 + Math.random() * 0.8), am.col, { vx: (am.vx || 0) + (Math.random() - 0.5) * 2, vy: am.vy * (0.7 + Math.random() * 0.6), vz: (Math.random() - 0.5) * 2, life: am.life || 4, a: am.a || 0.7, s1: am.s * 0.5 });
    }
    const tr = sim.tr;
    if (tr) {                                                           // transformación en marcha
      const f = sim.f[tr.who], col = this.trCol, x = f.x, y = f.y, z = f.z, R = Math.random;
      if (!tr.sw) {
        const q = Math.min(1, tr.t / tr.swapAt);
        for (let n = 0; n < 1 + ((q * 2) | 0); n++) {                     // la energía converge hacia el cuerpo
          const a = R() * 6.283, e = (R() - 0.3) * 1.6, r = 7 + R() * 5, ox = Math.cos(a) * Math.cos(e) * r, oy = Math.abs(Math.sin(e)) * r * 0.8, oz = Math.sin(a) * Math.cos(e) * r;
          fx.add(2, x + ox, y + 1.6 + oy, z + oz, 0.8, n & 1 ? 0xffffff : col, { vx: -ox / 0.3, vy: -oy / 0.3, vz: -oz / 0.3, life: 0.24, stretch: 4.5, a: 0.55 });
        }
        if (T % 3 === 0) this.fxA.add(5, x + (R() - 0.5) * 9, 0.15, z + (R() - 0.5) * 9, 0.22 + R() * 0.4, 0x3a3038, { vy: 3 + q * 11 + R() * 4, life: 0.9, s1: 0.12 });   // piedras que se elevan
        if (T % Math.max(4, 17 - ((q * 13) | 0)) === 0) { fx.add(1, x, 0.09, z, 1.5, col, { s1: 12 + q * 12, life: 0.4, flat: true, a: 0.85 }); this.dust(x, z, 6, 6 + q * 9); }
        if (T % Math.max(3, 13 - ((q * 10) | 0)) === 0) this.bolt(x + (R() - 0.5) * 11, y + 13 + R() * 6, z + (R() - 0.5) * 11, x + (R() - 0.5) * 1.6, y + R() * 3, z + (R() - 0.5) * 1.6, R() < 0.5 ? col : 0xffffff, 0.8 + q * 0.5, 0.13);
        if (T % 5 === 0) { const a = R() * 6.283; this.bolt(x, y + 1.6, z, x + Math.cos(a) * (3 + q * 5), Math.max(0.1, y + R() * 4), z + Math.sin(a) * (3 + q * 5), col, 0.4, 0.1); }
        this.cam.shake(0.22 + q * 0.6); this.chroma = Math.max(this.chroma, q * 0.008); if (q > 0.9) this.flash = Math.max(this.flash, (q - 0.9) / 0.1 * 0.8);
        if ((this.chargeSnd -= VS_DT) <= 0) { this.chargeSnd = 0.7; SFX.play('charge'); }
      } else {                                                          // recién transformado: columna de energía y rayos
        const c2 = this.actors[tr.who].def.col;
        for (let n = 0; n < 2; n++) { const a = R() * 6.283, r = 0.6 + R() * 1.8; fx.add(2, x + Math.cos(a) * r, y + R() * 2, z + Math.sin(a) * r, 1.0, n ? c2 : 0xffffff, { vy: 16 + R() * 16, life: 0.38, stretch: 4, a: 0.55 }); }
        if (T % 4 === 0) { const a = R() * 6.283, r = 2 + R() * 4; this.bolt(x, y + 1.5 + R() * 2, z, x + Math.cos(a) * r, Math.max(0.1, y + R() * 5), z + Math.sin(a) * r, T % 8 ? c2 : 0xffffff, 0.5, 0.1); }
        if (T % 10 === 0) fx.add(1, x, 0.09, z, 2, c2, { s1: 18, life: 0.5, flat: true, a: 0.7 });
        this.cam.shake(0.3);
      }
    }
    const u = sim.ult;
    if (u && u.ph === 1) {                                              // efectos propios de cada Ultimate mientras dura
      const uf = sim.f[u.who], uo = sim.f[1 - u.who], c = this.actors[u.who].def.col, R = Math.random;
      if (u.type === 'nova' && !u.r && u.t < 0.42) { for (let n = 0; n < 3; n++) { const a = R() * 6.283, e = (R() - 0.3) * 1.6, r = 9 + R() * 8, ox = Math.cos(a) * Math.cos(e) * r, oy = Math.abs(Math.sin(e)) * r, oz = Math.sin(a) * Math.cos(e) * r;   // aspira la energía
        fx.add(2, uf.x + ox, uf.y + 1.6 + oy, uf.z + oz, 0.9, n ? c : 0xffffff, { vx: -ox / 0.25, vy: -oy / 0.25, vz: -oz / 0.25, life: 0.2, stretch: 5, a: 0.7 }); } this.cam.shake(0.3); }
      if (u.type === 'nova' && u.r > 0) this.cam.shake(0.5);
      if (u.type === 'grab' && u.lock && u.v === 2 && T % 3 === 0) this.bolt(uf.x, uf.y + 2, uf.z, uo.x + (R() - 0.5) * 2, uo.y + 1 + R() * 2, uo.z + (R() - 0.5) * 2, T % 2 ? c : 0xffffff, 0.5, 0.1);
      if (u.type === 'grab' && u.lock && u.v === 0 && (T & 1) === 0) { this.ghost(u.who, c, 0.2); this.ghost(1 - u.who, 0xffffff, 0.2); }
      if (u.type === 'slash' && u.w2 && T % 4 === 0) { const a = R() * 6.283; this.bolt(uo.x, uo.y + 1.6, uo.z, uo.x + Math.cos(a) * 3, uo.y + 0.5 + R() * 2.5, uo.z + Math.sin(a) * 3, c, 0.35, 0.1); }
      if (u.type === 'clone' && u.cl && T % 3 === 0) for (const q of u.cl) if (q.s === 0 && (q !== u.cl[0] || u.k >= 0)) this.ghostAt(u.who, q.x, q.y, q.z, T % 6 ? c : 0xffffff, 0.12);   // las copias que esperan su turno
      if (u.type === 'clone' && u.k >= 0 && u.cl[u.k].s === 1) this.ghost(u.who, c, 0.2);
      if (u.type === 'cage' && u.cr > 0 && T % 2 === 0) { const a = R() * 6.283, e = (R() - 0.5) * 3, r = u.cr; this.bolt(u.cx + Math.cos(a) * r, u.cy + e, u.cz + Math.sin(a) * r, u.cx + Math.cos(a + 1.2) * r, u.cy - e, u.cz + Math.sin(a + 1.2) * r, T % 4 ? c : 0xffffff, 0.3, 0.1); }
      if (u.type === 'drain' && u.link && T % 2 === 0) this.bolt(uf.x, uf.y + 1.9, uf.z, uo.x, uo.y + 1.6, uo.z, T % 4 ? c : 0xffffff, 0.55, 0.09);
      if (u.type === 'wave' && u.rings) for (const g of u.rings) if (!g.done) for (let n = 0; n < 5; n++) { const a = R() * 6.283; fx.add(2, u.wx + Math.cos(a) * g.r, 0.2, u.wz + Math.sin(a) * g.r, 1.3, n % 3 ? c : 0xffffff, { vy: 14 + R() * 10, life: 0.18, stretch: 4, a: 0.45 }); }
      if (u.type === 'spin' && u.len) { const nb = u.v === 2 ? 2 : 1; for (let k = 0; k < nb; k++) { const a = u.ang + k * Math.PI, d = 4 + R() * Math.min(u.len, 30); fx.add(2, u.px + Math.cos(a) * d, u.py, u.pz + Math.sin(a) * d, 1.2, R() < 0.5 ? c : 0xffffff, { vx: (R() - 0.5) * 16, vy: (R() - 0.5) * 16, vz: (R() - 0.5) * 16, life: 0.2, stretch: 3 }); } this.cam.shake(0.25); }
      if (u.type === 'rift' && u.heads) for (const h of u.heads) if (!h.done && (T & 1) === 0) fx.add(0, h.x, 0.5, h.z, 3.4, c, { s1: 1, life: 0.2, a: 0.8 });
    }
    if (u && u.type === 'beam' && u.ph === 1 && u.t < 1.35 && u.len) {
      for (let i = 0; i < 3; i++) { const k = Math.random() * (u.blen || u.len), a = Math.random() * 6.283, c = this.actors[u.who].def.col;
        fx.add(2, u.ox + u.dx * k, u.oy + u.dy * k + Math.sin(a) * 2, u.oz + u.dz * k + Math.cos(a) * 2, 1.2, i ? c : 0xffffff, { vx: u.dx * 30, vy: u.dy * 30 + Math.sin(a) * 6, vz: u.dz * 30 + Math.cos(a) * 6, life: 0.25, stretch: 4 }); }
      this.cam.shake(0.3);
    }
  }

  /** Coloca sprites, luces y efectos de este fotograma y actualiza el HUD */
  draw(dt, rawDt) {
    const sim = this.sim, cam = this.cam, fx = this.fx, k = this.acc / VS_DT, T = this.time, R2 = Math.random;
    this.lines = Math.max(0, this.lines - rawDt * 2.8);
    this.blur = Math.max(0, this.blur - rawDt * 2.6); this.chroma = Math.max(0, this.chroma - rawDt * 0.07); this.flash = Math.max(0, this.flash - rawDt * (this.flash > 0.45 ? 6 : 2.2));   // los fundidos a blanco se abren rápido
    if (this.dfx) { this.dfx.update(rawDt); if (this.dfx.done) this.dfx = null; }
    if (this.intro) this.stepIntro(); if (this.fin) this.stepFinal(rawDt); if (this.vic) this.vic.t += rawDt;
    this.zFxStep(rawDt); this.zEfStep(rawDt);
    if (!this.zcOn) this.zCutHide(); this.zcOn = false;
    this.arena.update(dt, T, this.dim, this.dimCol); cam.update(rawDt, sim, false);
    const m = cam.cam.matrixWorld.elements, rx = m[0], rz = m[2], rl = Math.hypot(rx, rz) || 1, RX = rx / rl, RZ = rz / rl;       // derecha de la cámara, en horizontal
    const P = this.arena.P, sd = this.arena.sun.position, sl = Math.hypot(sd.x, sd.z) || 1, dim = this.arena.dim;
    const kx = sd.x * m[0] + sd.y * m[1] + sd.z * m[2], ky = sd.x * m[4] + sd.y * m[5] + sd.z * m[6], kl = Math.hypot(kx, ky) || 1;  // sol visto en pantalla
    const lights = this.arena.glow; let li = 0; for (const l of lights) l.intensity = 0;
    const light = (x, y, z, col, I) => { if (li < lights.length) { const l = lights[li++]; l.position.set(x, y, z); l.color.setHex(col); l.intensity = I; } };
    const u = sim.ult;
    // --- Proyectiles ---
    for (const s of sim.shots) {
      const x = s.x + s.vx * VS_DT * k, y = s.y + s.vy * VS_DT * k, z = s.z + s.vz * VS_DT * k;
      if (s.fx) { light(x, y, z, s.col, 1.2); continue; }               // lleva su propio dibujo (sim.zef)
      if (s.big) { const r = s.r, p = 1 + Math.sin(T * 30) * 0.05; fx.now(0, x, y, z, r * 3.1 * p, s.col, 0.7); fx.now(0, x, y, z, r * 1.7, 0xffffff, 0.8); fx.now(3, x, y, z, r * 2.3, 0xffffff, 0.4, T * 2);
        for (let i = 0; i < 4; i++) { const a = T * 5 + i * 1.57; fx.now(0, x + Math.cos(a) * r * 1.3, y + Math.sin(a * 1.3) * r * 0.7, z + Math.sin(a) * r * 1.3, r * 0.5, 0xffffff, 0.7); } light(x, y, z, s.col, 1.3 + r * 0.25); }
      else if (s.chg) { const r = s.r, p = 1 + Math.sin(T * 40) * 0.08; fx.now(0, x, y, z, r * 2.4 * p, s.col, 0.8); fx.now(0, x, y, z, r * 1.2, 0xffffff, 1); fx.now(3, x, y, z, r * 2, 0xffffff, 0.5, T * 9); fx.now(1, x, y, z, r * 1.7, s.col, 0.8); light(x, y, z, s.col, 1.2); }   // ki cargado
      else if (s.disc) { const r = s.r; fx.now(1, x, y, z, r * 2.5, s.col, 1, 0, VS_FLAT); fx.now(1, x, y, z, r * 1.6, 0xffffff, 0.9, 0, VS_FLAT); fx.now(0, x, y, z, r * 1.7, s.col, 0.55); fx.now(3, x, y, z, r * 1.9, 0xffffff, 0.55, T * 22); light(x, y, z, s.col, 0.9); }   // disco cortante
      else { const v = Math.hypot(s.vx, s.vy, s.vz) || 1, ax = this.ax; ax[0] = s.vx / v; ax[1] = s.vy / v; ax[2] = s.vz / v;                              // chorro de energía: cabeza brillante y cola afilada
        ax[3] = 5; fx.now(2, x - ax[0] * 2.6, y - ax[1] * 2.6, z - ax[2] * 2.6, 1.5, s.col, 0.8, 0, ax); ax[3] = 7; fx.now(6, x - ax[0] * 1.5, y - ax[1] * 1.5, z - ax[2] * 1.5, 0.5, 0xffffff, 0.95, 0, ax);
        fx.now(0, x, y, z, 1.9, s.col, 0.75); fx.now(0, x, y, z, 0.85, 0xffffff, 1); light(x, y, z, s.col, 0.8); }
    }
    // --- Rayo ---
    const bm = this.beam;
    if (u && u.type === 'beam' && u.ph === 1 && u.len) {
      const c = this.actors[u.who].def.col, pw = u.t < 1.35 ? 1 : Math.max(0, 1 - (u.t - 1.35) / 0.3);
      const bl = u.blen || u.len, D = u.defl;
      bm.mesh.visible = pw > 0; bm.u.uA.value.set(u.ox, u.oy, u.oz); bm.u.uDir.value.set(u.dx, u.dy, u.dz); bm.u.uLen.value = bl; bm.u.uW.value = [4.0, 6.4, 8.2][u.v]; bm.u.uCol.value.setHex(c); bm.u.uT.value = T; bm.u.uPow.value = pw;
      if (D && u.len > D.at) {                                          // desviado: el rayo dobla hacia el cielo en la guardia
        const b2 = this.beam2; b2.mesh.visible = pw > 0; b2.u.uA.value.set(D.x, D.y, D.z); b2.u.uDir.value.set(D.dx, D.dy, D.dz); b2.u.uLen.value = Math.min(70, u.len - D.at); b2.u.uW.value = [4.0, 6.4, 8.2][u.v] * 0.85; b2.u.uCol.value.setHex(c); b2.u.uT.value = T; b2.u.uPow.value = pw;
        fx.now(0, D.x, D.y, D.z, 4.2 * pw, 0x9adcff, 0.55); fx.now(0, D.x, D.y, D.z, 2 * pw, 0xffffff, 0.9); fx.now(3, D.x, D.y, D.z, 4.4 * pw, 0xffffff, 0.5, T * 7); light(D.x, D.y, D.z, 0x9adcff, 1.3 * pw);
        if (pw > 0 && (sim.tick & 1)) fx.add(2, D.x, D.y, D.z, 1, R2() < 0.5 ? c : 0xffffff, { vx: (R2() - 0.5) * 30, vy: (R2() - 0.2) * 30, vz: (R2() - 0.5) * 30, life: 0.2, stretch: 4 });
      }
      const hx = u.ox + u.dx * bl, hy = u.oy + u.dy * bl, hz = u.oz + u.dz * bl;
      fx.now(0, u.ox, u.oy, u.oz, 4.6 * pw, c, 0.6); fx.now(0, u.ox, u.oy, u.oz, 2.3 * pw, 0xffffff, 0.9); fx.now(3, u.ox, u.oy, u.oz, 4.6 * pw, 0xffffff, 0.45, T * 3); fx.now(0, hx, hy, hz, 5 * pw, c, 0.55);
      light(u.ox + u.dx * 6, u.oy, u.oz + u.dz * 6, c, 1.5 * pw); light(u.ox + u.dx * Math.min(u.len, 24), u.oy, u.oz + u.dz * Math.min(u.len, 24), c, 1.2 * pw);
    } else if (u && u.type === 'spin' && u.ph === 1 && u.len) {          // rayo giratorio (dos, opuestos, en la variante 2)
      const c = this.actors[u.who].def.col, b2 = this.beam2, bx = Math.cos(u.ang), bz = Math.sin(u.ang);
      for (const [m, k] of [[bm, 1], [b2, -1]]) {
        m.mesh.visible = k > 0 || u.v === 2; if (!m.mesh.visible) continue;
        m.u.uA.value.set(u.px + bx * k * 1.2, u.py, u.pz + bz * k * 1.2); m.u.uDir.value.set(bx * k, 0, bz * k); m.u.uLen.value = u.len; m.u.uW.value = 3.6; m.u.uCol.value.setHex(c); m.u.uT.value = T; m.u.uPow.value = 1;
        light(u.px + bx * k * 8, u.py, u.pz + bz * k * 8, c, 1.3);
      }
      fx.now(0, u.px, u.py, u.pz, 5, c, 0.6); fx.now(0, u.px, u.py, u.pz, 2.4, 0xffffff, 0.9); fx.now(3, u.px, u.py, u.pz, 5, 0xffffff, 0.5, T * 6);
    } else if (u && u.type === 'zl3' && u.Z && u.Z.fx && u.Z.fx.reach && u.res === 1 && u.si >= u.Z.rel[0] && u.seq === u.Z.P) {
      // Rayo que en Z Legends 3 es un objeto aparte (el sprite solo trae la mano): lo dibuja el rayo del Versus, de la mano al rival
      const fa = sim.f[u.who], fo = sim.f[1 - u.who], c = this.actors[u.who].def.col, ox = fa.x + u.hx * 1.3, oy = fa.y + 1.9, oz = fa.z + u.hz * 1.3;
      let dx = fo.x - ox, dy = fo.y + 1.5 - oy, dz = fo.z - oz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      const last = u.si === u.Z.P.length - 1, pw = last ? Math.max(0, 1 - u.pt / Math.max(0.1, u.Z.P[u.si][1])) : Math.min(1, (u.si - u.Z.rel[0]) + u.pt * 6);
      bm.mesh.visible = pw > 0; bm.u.uA.value.set(ox, oy, oz); bm.u.uDir.value.set(dx, dy, dz); bm.u.uLen.value = L + 2; bm.u.uW.value = 4.4; bm.u.uCol.value.setHex(c); bm.u.uT.value = T; bm.u.uPow.value = pw;
      fx.now(0, ox, oy, oz, 3.6 * pw, c, 0.6); fx.now(0, ox, oy, oz, 1.8 * pw, 0xffffff, 0.9); fx.now(0, fo.x, fo.y + 1.5, fo.z, 4.5 * pw, c, 0.55);
      light(ox + dx * 6, oy, oz + dz * 6, c, 1.4 * pw); light(fo.x, fo.y + 1.5, fo.z, c, 1.1 * pw);
    } else bm.mesh.visible = false;
    if (!(u && u.ph === 1 && u.len && ((u.type === 'spin' && u.v === 2) || (u.type === 'beam' && u.defl)))) this.beam2.mesh.visible = false;
    if (sim.clash) this.drawClash(T, light);                            // choque de Ultimates
    if (u && u.ph === 1 && u.type === 'cage' && u.cr > 0) {              // prisión de ki
      const c = this.actors[u.who].def.col, r = u.cr, p = 1 + Math.sin(T * 30) * 0.04, a = u.lock ? 1 : 0.55;
      fx.now(1, u.cx, u.cy, u.cz, r * 2.1 * p, c, a); fx.now(1, u.cx, u.cy, u.cz, r * 1.95, 0xffffff, a * 0.8); fx.now(0, u.cx, u.cy, u.cz, r * 2.5, c, 0.35 * a); fx.now(1, u.cx, Math.max(0.1, u.cy - r * 0.2), u.cz, r * 2.1, c, a * 0.8, 0, VS_FLAT); fx.now(1, u.cx, u.cy + r * 0.5, u.cz, r * 1.7, c, a * 0.6, 0, VS_FLAT);
      fx.now(1, u.cx, 0.1, u.cz, r * 2, c, 0.5 * a, 0, VS_FLAT); light(u.cx, u.cy, u.cz, c, 1.4 * a);
    }
    if (u && u.ph === 1 && u.type === 'wave' && u.rings) {               // onda por el suelo
      const c = this.actors[u.who].def.col;
      for (const g of u.rings) if (!g.done) { fx.now(1, u.wx, 0.12, u.wz, g.r * 2, c, 1, 0, VS_FLAT); fx.now(1, u.wx, 0.14, u.wz, g.r * 2 - 1.2, 0xffffff, 0.8, 0, VS_FLAT); fx.now(1, u.wx, 1.6, u.wz, g.r * 2 - 0.4, c, 0.55, 0, VS_FLAT); fx.now(1, u.wx, 3, u.wz, g.r * 2 - 1, c, 0.3, 0, VS_FLAT); }
    }
    if (u && u.ph === 1 && u.type === 'drain' && u.link) { const f = sim.f[u.who], o = sim.f[1 - u.who], c = this.actors[u.who].def.col; fx.now(0, o.x, o.y + 1.6, o.z, 3.4 + Math.sin(T * 30) * 0.5, c, 0.6); fx.now(0, f.x, f.y + 1.9, f.z, 2.2, 0x7dffb0, 0.7); light(o.x, o.y + 1.6, o.z, c, 1.2); }
    for (const f of sim.f) if (f.st === 'shot' && !f.done && f.chg) {     // esfera de ki creciendo en las manos
      const k = Math.min(1, (f.t - VS.CSHOT.t0) / (VS.CSHOT.max - VS.CSHOT.t0)), c = this.actors[f.i].def.col, o = sim.f[1 - f.i], dx = o.x - f.x, dz = o.z - f.z, h = Math.hypot(dx, dz) || 1, x = f.x + dx / h * 1.3, y = f.y + 1.7, z = f.z + dz / h * 1.3, r = 1 + 1.6 * k;
      fx.now(0, x, y, z, r * 2.2, c, 0.8); fx.now(0, x, y, z, r, 0xffffff, 1); fx.now(3, x, y, z, r * 2, 0xffffff, 0.5, T * 8); light(x, y, z, c, 0.8 + k);
    }
    if (u && u.type === 'nova' && u.ph === 1 && u.r > 0) {               // explosión corporal: cúpula de energía que crece
      const f = sim.f[u.who], c = this.actors[u.who].def.col, a = u.a === undefined ? 1 : u.a, y = f.y + 1.6, p = 1 + Math.sin(T * 40) * 0.03;
      fx.now(0, f.x, y, f.z, u.r * 2.9 * p, c, 0.6 * a); fx.now(0, f.x, y, f.z, u.r * 1.9, 0xffffff, 0.55 * a); fx.now(1, f.x, y, f.z, u.r * 2.15, 0xffffff, 0.9 * a); fx.now(1, f.x, 0.1, f.z, u.r * 2.3, c, 0.9 * a, 0, VS_FLAT);
      fx.now(3, f.x, y, f.z, u.r * 2.2, 0xffffff, 0.35 * a, T * 2); light(f.x, y, f.z, c, 2.2 * a);
    }
    // --- Luchadores ---
    for (let i = 0; i < 2; i++) {
      const f = sim.f[i], foe = sim.f[1 - i], a = this.actors[i], p = this.prev[i];
      if (a.team && a.ti !== f.ti) { a.setMember(f.ti, f.fi); const h = this.ui.sides[i]; h.nm.textContent = a.def.name; h.fm.textContent = nice(a.def.form) + (i ? this.sfx2 : ''); this.portrait(h.pt, a.def.sheet); h.can = null; h.mk = null; }   // equipos: ha cambiado de luchador
      const S = a.spr, U = S.u;
      let x = p.x + (f.x - p.x) * k, y = p.y + (f.y - p.y) * k, z = p.z + (f.z - p.z) * k;
      const dq = this.dfx && this.dfx.pose(i); if (dq) { x = dq.x; y = dq.y; z = dq.z; }   // Dramatic Finish: donde lo pone su guion
      a.t += dt; a.px = x; a.py = y; a.pz = z;
      // Mira al rival (en pantalla); en el dash mira hacia donde va
      let sxd = (foe.x - f.x) * RX + (foe.z - f.z) * RZ; if (f.st === 'dash') { const d = f.dx * RX + f.dz * RZ; if (Math.abs(d) > 0.35) sxd = d; }
      if (Math.abs(sxd) > 0.05) a.flip = sxd < 0;
      const dir = a.flip ? -1 : 1;
      let roll = 0, sx = 1, sy = 1;
      if (f.st === 'launched') roll = -dir * f.t * 11; else if (f.st === 'dash') { roll = -dir * 0.3; sx = 1.14; sy = 0.9; } else if (f.st === 'ko' && (f.y > 0.05 || f.vy > 0)) roll = -dir * f.t * 7;
      else if (f.st === 'move' && f.y > 0.2) roll = -dir * Math.min(0.26, Math.hypot(f.vx, f.vz) * 0.026) * Math.sign((f.vx * RX + f.vz * RZ) * dir || 1);
      else if (f.st === 'grabd') roll = dir * 0.35;
      else if (f.st === 'held' && u && u.type === 'grab') roll = u.v === 1 ? T * 22 : u.v === 0 && u.t > 0.55 ? Math.PI : dir * 0.3;     // agarrado: gira o cae de cabeza
      else if (f.st === 'hurt') roll = dir * 0.12; else if (f.st === 'charge') { sx = 1 + Math.sin(T * 40) * 0.015; }
      if (f.st === 'down' && f.t < 0.12) { sy = 0.8; sx = 1.15; }
      const tq = f.st === 'trans' && sim.tr && !sim.tr.sw ? Math.min(1, sim.tr.t / sim.tr.swapAt) * (sim.tr.zx ? 0.35 : 1) : 0;       // 0-1: cuánto lleva concentrando la transformación
      if (tq > 0) sx = sy = 1 + tq * 0.035 * Math.sin(T * 70);
      if (a.pop > 0) { a.pop = Math.max(0, a.pop - rawDt * 2.6); sx *= 1 + a.pop * 0.22; sy *= 1 + a.pop * 0.22; }   // al cambiar de forma «revienta» un instante
      a.roll = roll; a.fr = a.frame(f, sim);
      let ox = 0, oy = 0, oz = 0, hide = false, powMin = 0, isp = -1, zi;
      if (this.intro) { const o = this.introPose(i, a, x, z, T); if (o) { zi = o.zi; ox = o.x; oy = o.y; oz = o.z; hide = o.hide; powMin = o.pow || 0; if (o.fr !== undefined) a.fr = o.fr; if (o.roll) roll = a.roll = o.roll * dir; if (o.sq) { sy *= 1 - o.sq; sx *= 1 + o.sq; } if (o.isp !== undefined) isp = o.isp; } }
      if (f.st === 'trans' && sim.tr && sim.tr.sw && !sim.tr.zx && a.intros[a.fi]) isp = FormIntros.frame(sim.tr.t - sim.tr.swapAt);   // transformado: la forma nueva hace su intro
      // Con intro: su hoja en vez de la normal (mismo tamaño de píxel: wh es el alto de la celda en Supervivencia, 52,3 px = 3,6 u)
      const itx = isp >= 0 ? a.intros[a.fi] : null;
      if (itx) { if (S.s !== itx) { S.setSheet(itx); S.u.uTint.value.setHex(0xffffff); } a.fr = isp; roll = a.roll = 0; const r = itx.d.wh / itx.d.h / (3.6 / 52.3); sx *= r; sy *= r; }   // sin el tinte de la forma: la intro ya trae sus colores
      else if (S.s !== a.sheets[a.fi]) { S.setSheet(a.sheets[a.fi]); S.u.uTint.value.setHex(a.def.tint); }
      if (this.fin && this.fin.l === i) { const F = this.fin; ox = F.px - x; oy = F.py - y; oz = F.pz - z; hide = F.gone; roll = a.roll = -dir * F.t * 16; a.fr = Array.isArray(a.def.anim.death) ? a.def.anim.death[0] : a.def.anim.death; }
      if (this.vic && this.vic.w === i) powMin = 0.28;
      if (f.sb > 0 && f.st !== 'ko') powMin = Math.max(powMin, 0.55);     // potenciado por un especial (Kaioken...)
      a.px = x + ox; a.py = y + oy; a.pz = z + oz;
      S.pose(a.fr, a.flip, roll, sx, sy);
      if (!hide && this.zPose(a, f, u, S, x, y, z, sx, sy, zi)) { roll = a.roll = 0; a.pow = 0; }   // técnicas, entrada y victoria de Z Legends 3 (js/zmoves.js)
      const jit = f.st === 'held' || (f.st === 'hurt' && f.t < 0.1) ? (Math.random() - 0.5) * 0.22 : tq > 0 ? (Math.random() - 0.5) * 0.3 * tq : 0;
      S.mesh.position.set(x + ox + RX * jit, y + oy, z + oz + RZ * jit); S.mesh.visible = !hide; U.uRight.value.set(RX, 0, RZ); S.du.uRight.value.set(-sd.z / sl, 0, sd.x / sl);
      // Luz: ambiente y sol de la arena + la energía más cercana como luz de borde
      const amb = 0.78 * (1 - 0.5 * dim); U.uAmb.value.setRGB(amb, amb, amb * (1 + 0.06 * P.stars)); U.uKey.value.setHex(P.sun).multiplyScalar(0.5 * (1 - 0.7 * dim)); U.uKeyDir.value.set(kx / kl, ky / kl);
      let rI = 0, rc = a.def.col, rdx = 0, rdy = 1;
      const src = (lx, ly, lz, col, I) => { const d = Math.hypot(lx - x, ly - y - 1.6, lz - z), w = I / (1 + d * d * 0.03); if (w > rI) { rI = w; rc = col; rdx = (lx - x) * m[0] + (ly - y - 1.6) * m[1] + (lz - z) * m[2]; rdy = (lx - x) * m[4] + (ly - y - 1.6) * m[5] + (lz - z) * m[6]; } };
      for (const s of sim.shots) src(s.x, s.y, s.z, s.col, s.big ? 2.2 : 0.9);
      if (bm.mesh.visible && u && u.type === 'beam') { const al = Math.max(0, Math.min(u.len, (x - u.ox) * u.dx + (y + 1.6 - u.oy) * u.dy + (z - u.oz) * u.dz)); src(u.ox + u.dx * al, u.oy + u.dy * al, u.oz + u.dz * al, bm.u.uCol.value.getHex(), 1.8); }
      // Aura: al cargar, con el ki lleno y en la Ultimate
      const want = f.st === 'trans' ? 0.7 : f.st === 'charge' ? 1 : f.fi > 0 && f.st !== 'ko' && f.st !== 'ult' && f.ki < 100 && f.st !== 'dash' ? 0.3 : f.st === 'ult' ? (u && u.lock ? 0.3 : 0.95) : f.st === 'clash' ? 0.6 + 0.4 * ((sim.clash && sim.clash.burn[f.i]) || 0) : f.st === 'ko' ? 0 : f.ki >= 100 ? 0.5 : f.st === 'dash' ? 0.35 : 0;
      a.pow += (Math.max(want, powMin, f.st === 'sparking' ? 1 : f.spark > 0 ? 0.55 : 0) - a.pow) * Math.min(1, dt * 9); if (hide || itx) a.pow = 0;   // la intro ya trae su aura dibujada
      { const sc = f.spark > 0 || f.st === 'sparking' ? 0xffe066 : a.def.col; if (a.auc !== sc) { a.auc = sc; a.au.uCol.value.setHex(sc); } }   // Sparking: aura dorada
      if (a.pow > 0.02 && a.pow * 0.9 > rI) { rI = a.pow * 0.9; rc = a.def.col; rdx = 0; rdy = -1; }
      if (dim > 0.1 && rI < 0.35) { rI = 0.35 * dim; rc = this.dimCol; }
      const rl2 = Math.hypot(rdx, rdy) || 1; U.uRim.value.setHex(rc).multiplyScalar(Math.min(1.5, rI)); U.uRimDir.value.set(rdx / rl2, rdy / rl2);
      U.uFlash.value = f.flash > 0 ? Math.min(0.8, f.flash * 8) * (f.st === 'held' ? 0.45 : 1) : f.st === 'guard' ? 0.18 : 0; U.uFlashCol.value.setHex(f.st === 'guard' && f.flash <= 0 ? 0x9adcff : 0xffffff);
      if (a.hitW > 0) { a.hitW -= rawDt; U.uFlash.value = 1; U.uFlashCol.value.setHex(0xffffff); }
      if (tq > 0) { U.uFlash.value = tq > 0.72 ? (tq - 0.72) / 0.28 : Math.sin(T * 46) > 0.55 ? 0.3 * tq + 0.1 : 0; U.uFlashCol.value.setHex(tq > 0.72 ? 0xffffff : this.trCol); }
      else if (a.pop > 0) { U.uFlash.value = Math.max(U.uFlash.value, a.pop * a.pop); U.uFlashCol.value.setHex(0xffffff); }
      { const as = f.st === 'trans' ? 1 + 0.25 * (tq || 1) : f.fi > 0 ? 1.1 : 1; a.au.uSize.value.set(7.4 * as, 9.8 * as); }
      if (f.st === 'trans') light(x, y + 2, z, tq > 0 ? this.trCol : a.def.col, 0.7 + 0.9 * (tq || 1));
      U.uAlpha.value = f.inv > 0 && f.st !== 'ult' && f.st !== 'trans' && sim.phase === 'fight' && (sim.tick & 2) ? 0.55 : 1;
      if (f.spark > 0 && !hide && f.st !== 'ko') {                        // Sparking activo: el efecto del original encima del luchador
        const Fo = ZMoves.fx('sparking_ativo_effect_jogador:Default', T), To = Fo && ZMoves.tex('fx', Fo.pg, 'v');
        if (To) { if (!a.spkS) a.spkS = this.zSprite(); a.spkS.setSheet(To); a.spkS.poseRect(Fo, false, 1, 1, 1); a.spkS.u.uRight.value.copy(S.u.uRight.value); a.spkS.mesh.position.set(x, y, z); a.spkS.mesh.visible = true; }
      } else if (a.spkS) a.spkS.mesh.visible = false;
      a.aura.visible = a.pow > 0.02; a.au.uPow.value = a.pow; a.au.uT.value = T + i * 3.7; a.aura.position.set(x + ox - m[8] * -0.25, y + oy, z + oz - m[10] * -0.25);
      if (a.pow > 0.3) light(x, y + 1.6, z, a.def.col, 0.7 * a.pow);
      if (f.st === 'guard') fx.now(1, x + RX * dir * 1.0, y + 1.7, z + RZ * dir * 1.0, 4.2, 0x9adcff, 0.5 * (f.gm / 100) + 0.2);
      if (!hide && Math.abs(ox) + Math.abs(oz) < 30) this.fxA.now(5, x + ox, 0.05, z + oz, Math.max(1.4, 3.6 - (y + oy) * 0.1), 0x000000, 0.42 * Math.max(0.15, 1 - Math.max(0, y + oy) / 16), 0, VS_FLAT);   // sombra de contacto: «pega» el sprite al suelo
      // HUD de este lado
      const h = this.ui.sides[i], hp = f.hp / f.hpMax; h.ghost += (hp - h.ghost) * Math.min(1, rawDt * (hp < h.ghost ? 2.2 : 12));
      h.v.style.transform = 'scaleX(' + hp.toFixed(4) + ')'; h.g.style.transform = 'scaleX(' + Math.max(hp, h.ghost).toFixed(4) + ')'; h.hp.classList.toggle('low', hp < 0.3);
      h.kiI.style.transform = 'scaleX(' + (f.ki / 100).toFixed(3) + ')'; h.ki.classList.toggle('full', f.ki >= 100); h.gd.style.transform = 'scaleX(' + (f.gm / 100).toFixed(3) + ')';
      h.trI.style.transform = 'scaleX(' + (f.fi >= f.chain.length - 1 ? 1 : f.tm / 100).toFixed(3) + ')';
      { const can = f.fi >= f.chain.length - 1 ? 2 : f.canTrans ? 1 : 0;
        if (can !== h.can) { h.can = can; h.tr.classList.toggle('full', can === 1); h.tr.classList.toggle('max', can === 2);
          h.trl.innerHTML = can === 2 ? (f.chain.length > 1 ? 'FORMA MÁXIMA' : '') : can === 1 ? (i && this.p2cpu ? '¡LISTA!' : '¡TRANSFÓRMATE!<kbd>' + vsKeyName(VS_KEYS[i].TRANS) + '</kbd>') : '';
          if (can === 1) { SFX.play('ki'); fx.add(1, x, y + 1.6, z, 1, 0xffd75a, { s1: 9, life: 0.4, a: 0.9 }); } } }
      { const sk = f.spark > 0 ? Math.ceil(f.spark) : 0;                 // Sparking: el rótulo de la barra cuenta lo que le queda
        if (sk !== h.spk) { h.spk = sk; h.tr.classList.toggle('spk', sk > 0); if (sk) h.trl.innerHTML = 'SPARKING ' + sk; else { h.can = -1; } } }
      if (f.team.length > 1) {                                           // equipos: los compañeros, con su vida (gris si han caído) y la espera del cambio
        const key = f.ti + '|' + f.team.length;
        if (h.mk !== key) { h.mk = key; h.mates.innerHTML = f.team.map((M, k) => (k === f.ti ? '' : '<i data-k="' + k + '"><canvas width="44" height="44"></canvas><b><u></u></b></i>')).join('');
          for (const el of h.mates.children) { const M = f.team[+el.dataset.k]; this.portrait(el.querySelector('canvas'), M.chain[M.fi].sheet); } }
        for (const el of h.mates.children) { const M = f.team[+el.dataset.k]; el.querySelector('u').style.transform = 'scaleX(' + Math.max(0, M.hp / M.hpMax).toFixed(3) + ')'; el.classList.toggle('ko', M.hp <= 0); }
        h.mates.classList.toggle('cd', f.swCd > 0 || f.nextAlive() < 0);
      } else if (h.mk !== 'solo') { h.mk = 'solo'; h.mates.innerHTML = ''; }
      if (h.wins !== f.wins) { h.wins = f.wins; [...h.pips.children].forEach((b, n) => b.classList.toggle('w', n < f.wins)); }
      const c = this.ui.cmb[i]; if (c.t > 0 && (c.t -= rawDt) <= 0) c.classList.remove('on');
    }
    const tt = Math.ceil(sim.time); if (tt !== this.shownT) { this.shownT = tt; this.ui.clock.textContent = this.trn ? '∞' : tt; }
    if (this.touch) this.touch.ready(sim.f[0].ki >= 100 && sim.phase === 'fight', sim.f[0].canTrans && sim.phase === 'fight');
    for (const g of this.ghosts) if (g.life > 0) { g.life -= dt; g.u.uAlpha.value = Math.max(0, g.life / g.max) * 0.42; if (g.life <= 0) g.mesh.visible = false; }
    this.fx.update(dt); this.fxA.update(dt); this.fx.flush(); this.fxA.flush();
  }
}
const VS_FLAT = [0, 0, 0, -1];
const VS_INTRO_SLOT = 2.6, VS_INTRO_T = VS_INTRO_SLOT * 2 + 2.3;   // entradas: segundos por luchador + el rótulo de la ronda
const VS_FIN = { go: 0.3, cut: 0.95, hit: 1.5, end: 4.3 };            // final destructivo: sale despedido · corte de cámara · impacto · vuelta
/** Vibración del mando (si el juego la tiene) */
function g_rumble(ms, s) { try { if (window.game && game.pad && game.pad.rumble) game.pad.rumble(ms, s, s * 0.5); } catch (e) { /* sin mando */ } }
