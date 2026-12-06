'use strict';
/* =====================================================================
   bestiary.js · Bestiario (pestaña del Rastreador): los enemigos y jefes
   que has derrotado, cuántas veces, qué resisten y cómo pelean. Los que
   aún no has vencido salen como silueta, con una pista de dónde salen.
   Cada estrella de una ficha da cristales del Dragón (se cobran aquí, como
   la maestría), y registrar todos los enemigos o todos los jefes, un extra.
   Guardado: Save.d.beast = { e: { clave: bajas }, b: { jefe: bajas },
                              c: { 'e:clave': estrellas cobradas, 'b:jefe': …, allE: 1, allB: 1 } }
   ===================================================================== */

/** Enemigos: [clave, tipo de ENEMY_TYPES, fila de la hoja (null = la del tipo), nombre, cuándo sale, cómo pelea] */
const BEAST_ENEMIES = [
  ['saibai', 0, 0, 'Saibaiman', 'Desde el principio en la Tierra, la Isla Kame y la Cámara del Tiempo.', 'La tropa básica de esos mapas. Llega en masa: las técnicas de área y las que atraviesan son tu mejor arma.'],
  ['0', 0, 1, 'Soldado de Freezer', 'Desde el principio en Namek, el Planeta Vegeta, el Infierno, el Torneo y la Dimensión.', 'La tropa del ejército de Freezer. Es frágil, pero nunca viene solo.'],
  ['1', 1, null, 'Appule', 'Desde el primer minuto. De noche salen muchos más.', 'Rápido y frágil: te alcanza enseguida, pero cae de un golpe.'],
  ['2', 2, null, 'Nappa', 'A partir del minuto y medio.', 'Bruto y lento. Con su «Bomber DX» hace estallar el suelo bajo tus pies: apártate de la marca.'],
  ['4', 4, null, 'Capitán Ginyu', 'Desde el primer minuto, de vez en cuando.', 'Élite. Si su rayo te alcanza, tus controles se invierten unos segundos. Deja mucho zeni y a veces una cápsula.'],
  ['5', 5, null, 'Saibaiman kamikaze', 'A partir del primer minuto.', 'Corre hacia ti y explota. Si lo derribas antes, su explosión daña a los demás enemigos.'],
  ['6', 6, null, 'Metal Cooler', 'A partir del minuto 2.', 'Sus primeros golpes apenas le hacen daño: insiste hasta romper su coraza. La Big Gete Star se la repara al rato.'],
  ['7', 7, null, 'Androide 17', 'A partir del minuto 2 y medio.', 'Vuela, mantiene la distancia y te dispara ráfagas de energía.'],
  ['8', 8, null, 'Célula imperfecto', 'A partir del minuto 3.', 'Te roba vida al tocarte, se cura y se hace más grande. Mantenlo lejos.'],
  ['9', 9, null, 'Célula Jr.', 'Los llama Célula Perfecto en mitad del combate.', 'Pequeños, rápidos y en grupo. Acaba con ellos antes de que te rodeen.'],
  ['10', 10, null, 'Frost', 'A partir del minuto y medio.', 'Su aguja venenosa te envenena: pierdes vida durante unos segundos.'],
  ['11', 11, null, 'Majin Buu', 'A partir del minuto 4.', 'Su rayo de caramelo te ralentiza. Es grande, empuja fuerte y aguanta mucho.'],
  ['12', 12, null, 'Androide 18', 'A partir del minuto y medio.', 'Rápida. Cada golpe suyo te roba Ki.'],
  ['13', 13, null, 'Kale', 'A partir del minuto 2 y medio.', 'En plena furia embiste de golpe contra ti: esquívala con el dash.'],
  ['14', 14, null, 'Kyabe', 'A partir del minuto y medio.', 'Su ki de Sadala te debilita: haces menos daño durante unos segundos.'],
  ['15', 15, null, 'Caulifla', 'A partir del minuto 2 y medio.', 'Vuela y dispara. Sus ráfagas te dejan sin dash unos segundos.'],
  ['16', 16, null, 'Soldado élite', 'A partir del minuto y medio, entre los más rápidos.', 'Aguanta más que un soldado normal y dispara tres ráfagas en abanico.'],
  ['17', 17, null, 'Saibaiman de hielo', 'A partir del minuto y medio.', 'Rápido y frágil. Su ráfaga helada te ralentiza.'],
  ['18', 18, null, 'Saibaiman emboscado', 'Emboscadas a partir del minuto 2 y medio.', 'Brota del suelo justo a tu lado. Si ves la tierra moverse, ¡apártate!'],
  ['19', 19, null, 'Androide 17 · Barrera', 'A partir del minuto 4.', 'Protege a los enemigos cercanos con una barrera. Derríbalo primero.']
];
/** Estrellas de cada ficha según las bajas */
const BEAST_STARS = { e: [1, 100, 1000], b: [1, 5, 20] };
/** Cristales por la 1.ª, 2.ª y 3.ª estrella de cada ficha, y por registrar todos los enemigos (e) o todos los jefes (b) */
const BEAST_CRY = { e: [10, 20, 40], b: [25, 40, 80] }, BEAST_ALL = { e: 150, b: 250 };

const Bestiary = {
  data() { const d = Save.d.beast || (Save.d.beast = { e: {}, b: {} }); d.e = d.e || {}; d.b = d.b || {}; return d; },
  total() { return BEAST_ENEMIES.length + Object.keys(BOSSES).length; },
  count() { const D = this.data(); return BEAST_ENEMIES.filter((x) => D.e[x[0]]).length + Object.keys(BOSSES).filter((k) => D.b[k]).length; },

  /** Un enemigo derrotado (desde onEnemyKilled). La primera vez avisa de que hay ficha nueva */
  kill(g, type) {
    if (g.practice) return;
    const D = this.data();
    if (type === T_BOSS) {
      const id = g.stage.boss && g.stage.boss.id;
      if (!id || !BOSSES[id]) return;                                  // rivales de la historia que no son jefes del bestiario
      D.b[id] = (D.b[id] || 0) + 1;
      this.starUp(g, 'b', D.b[id], nice(BOSSES[id].name));
      return;
    }
    const k = type === T_BASIC && g.horde.rows[T_BASIC] === ENEMY_ROWS.saibai ? 'saibai' : String(type);
    const E = BEAST_ENEMIES.find((x) => x[0] === k);
    if (!E) return;
    D.e[k] = (D.e[k] || 0) + 1;
    this.starUp(g, 'e', D.e[k], E[3]);
  },
  /** Aviso al registrar una ficha o al ganar una estrella (la recompensa se cobra en el Rastreador) */
  starUp(g, kind, n, name) {
    const i = BEAST_STARS[kind].indexOf(n);
    if (i === 0) g.ui.toast('📖 Nuevo en el bestiario: ' + name, true);
    else if (i > 0) g.ui.toast('📖 ' + name + ' ' + '★'.repeat(i + 1) + ' · recompensa en el Rastreador', true);
  },

  /* ---------- Recompensas ---------- */
  /** Recompensas listas para cobrar: una por cada estrella aún sin cobrar y las dos de colección */
  ready() {
    const D = this.data(), C = D.c || {}, out = [];
    for (const x of BEAST_ENEMIES) { const k = 'e:' + x[0], s = this.stars('e', D.e[x[0]] || 0); for (let i = C[k] || 0; i < s; i++) out.push({ key: k, cry: BEAST_CRY.e[i] }); }
    for (const id in BOSSES) { const k = 'b:' + id, s = this.stars('b', D.b[id] || 0); for (let i = C[k] || 0; i < s; i++) out.push({ key: k, cry: BEAST_CRY.b[i] }); }
    if (!C.allE && BEAST_ENEMIES.every((x) => D.e[x[0]])) out.push({ key: 'allE', cry: BEAST_ALL.e });
    if (!C.allB && Object.keys(BOSSES).every((k) => D.b[k])) out.push({ key: 'allB', cry: BEAST_ALL.b });
    return out;
  },
  /** Cuántas hay por cobrar (aviso del botón del Rastreador y de la pestaña) */
  pending() { return this.ready().length; },
  /** Cobra todas. Devuelve { cry, n, all } (all: cuántas son de colección completa) */
  claim() {
    const D = this.data(), C = D.c || (D.c = {}), list = this.ready(); let cry = 0;
    for (const r of list) { if (r.key === 'allE' || r.key === 'allB') C[r.key] = 1; else C[r.key] = (C[r.key] || 0) + 1; cry += r.cry; }
    if (list.length) { Save.d.crystals = (Save.d.crystals || 0) + cry; Save.write(); }
    return { cry, n: list.length, all: list.filter((r) => r.key === 'allE' || r.key === 'allB').length };
  },
  /** Recompensas de una ficha: cobradas (✓), listas (verde) o por conseguir */
  rewardsHtml(kind, key, n) {
    const got = (this.data().c || {})[key] || 0, s = this.stars(kind, n);
    return '<h4 class="sec">Recompensas</h4><div class="brw">' + BEAST_STARS[kind].map((need, i) => {
      const st = i < got ? 'on' : i < s ? 'rd' : '';
      const what = kind === 'b' ? (need === 1 ? 'Derrotado 1 vez' : 'Derrotado ' + need + ' veces') : need === 1 ? 'Primera baja' : need.toLocaleString('es-ES') + ' bajas';
      return '<div class="' + st + '"><i>' + '★'.repeat(i + 1) + '</i><span>' + what + '</span><b>' + (st === 'on' ? '✓' : '+' + BEAST_CRY[kind][i] + '<span class="crys"></span>') + '</b></div>';
    }).join('') + '</div>';
  },

  /** Estrellas (0-3) de una ficha */
  stars(kind, n) { return BEAST_STARS[kind].filter((s) => n >= s).length; },
  starsHtml(kind, n) { const s = this.stars(kind, n); let h = ''; for (let i = 0; i < 3; i++) h += '<i class="' + (i < s ? 'on' : '') + '">★</i>'; return h; },

  /** Lo que falta para la siguiente estrella (o ficha completa) */
  nextHtml(kind, n) {
    if (!n) return '';
    const nx = BEAST_STARS[kind].find((s) => n < s);
    return '<small class="bnext">' + (nx === undefined ? '¡Ficha completa!' : kind === 'b' ? 'Siguiente estrella al derrotarlo ' + nx + ' veces' : 'Siguiente estrella con ' + nx.toLocaleString('es-ES') + ' bajas') + '</small>';
  },
  /** Retrato (canvas que dibuja ui.drawFrame) de una ficha */
  pic(ui, key, size) {
    const [kind, id] = key.split(':');
    if (kind === 'b') return ui.bossPic(BOSSES[id], size);
    const E = BEAST_ENEMIES.find((x) => x[0] === id), T = ENEMY_TYPES[E[1]], s = ui.sheets && ui.sheets.enemies;
    if (!s) return '';
    const row = E[2] === null ? T.row : E[2];
    return '<canvas width="' + size + '" height="' + size + '" data-sheet="enemies" data-frame="' + row * s.cols + '" data-tint="' + (T.tint !== 0xffffff ? T.tint : 0) + '"></canvas>';
  },

  /** Ficha grande de la derecha */
  detail(ui, key) {
    const D = this.data(), [kind, id] = key.split(':');
    if (kind === 'b') {
      const B = BOSSES[id], n = D.b[id] || 0, seen = n > 0;
      const maps = STAGES.filter((S) => S.bosses && S.bosses.includes(id)).map((S) => '<span>' + nice(S.name) + '</span>').join('');
      return '<div class="pnl bdet' + (seen ? '' : ' unk') + '" style="--bc:#' + (B.col || 0xffd24a).toString(16).padStart(6, '0') + '">' +
        '<div class="bdh"><span class="bsp">' + this.pic(ui, key, 150) + '</span><div><span class="k2">Jefe</span><h3>' + (seen ? nice(B.name) : '???') + '</h3>' +
        '<p class="bkn">' + (seen ? 'Derrotado ' + n + (n === 1 ? ' vez' : ' veces') : 'Aún no lo has derrotado') + '</p><div class="bstars">' + this.starsHtml('b', n) + '</div>' + this.nextHtml('b', n) + '</div></div>' +
        (seen ? this.resHtml(B.res) +
          '<h4 class="sec">Formas</h4><p class="bforms">' + B.forms.map((f) => '<span>' + nice(f) + '</span>').join('<i>➜</i>') + '</p>' +
          '<h4 class="sec">Técnicas</h4><div class="chips">' + B.moves.split(' · ').map((m) => '<span>' + m + '</span>').join('') + '</div>' : '') +
        (maps ? '<div class="bwhen"><b>Aparece en</b><div class="chips">' + maps + '</div></div>' : '') + this.rewardsHtml('b', key, n) + '</div>';
    }
    const E = BEAST_ENEMIES.find((x) => x[0] === id), T = ENEMY_TYPES[E[1]], n = D.e[id] || 0, seen = n > 0;
    const pips = (v, cuts) => { let k = 1; for (const c of cuts) if (v >= c) k++; let h = ''; for (let i = 0; i < 5; i++) h += '<i class="' + (i < k ? 'on' : '') + '"></i>'; return h; };
    return '<div class="pnl bdet' + (seen ? '' : ' unk') + '">' +
      '<div class="bdh"><span class="bsp">' + this.pic(ui, key, 150) + '</span><div><span class="k2">' + (T.boom || T.ab || T.fly || T.drain || T.absorb || T.barrier || T.burrow || T.shield ? 'Enemigo especial' : 'Tropa') + '</span><h3>' + (seen ? E[3] : '???') + '</h3>' +
      '<p class="bkn">' + (seen ? 'Derrotado ' + n.toLocaleString('es-ES') + (n === 1 ? ' vez' : ' veces') : 'Aún no lo has derrotado') + '</p><div class="bstars">' + this.starsHtml('e', n) + '</div>' + this.nextHtml('e', n) + '</div></div>' +
      (seen ? this.resHtml(T.res) +
        '<div class="bbars"><span>Vida</span><u>' + pips(T.hp, [0.8, 1.2, 2.5, 4]) + '</u><span>Velocidad</span><u>' + pips(T.spd, [0.8, 0.95, 1.2, 1.5]) + '</u><span>Daño</span><u>' + pips(T.dmg, [0.85, 1.05, 1.4, 2]) + '</u></div>' +
        '<p class="bdesc">' + E[5] + '</p>' : '') +
      '<p class="bwhen"><b>Cuándo sale</b> ' + E[4] + '</p>' + this.rewardsHtml('e', key, n) + '</div>';
  },
  resHtml(res) {
    return '<div class="bres">' + (res === 'fis' ? '<span class="chip r">Resiste los golpes</span><span class="chip g">Débil al ki</span>'
      : res === 'ki' ? '<span class="chip r">Resiste el ki</span><span class="chip g">Débil a los golpes</span>' : '<span class="chip d">Sin resistencias</span>') + '</div>';
  },

  /** Cuerpo de la pestaña: lista de fichas a la izquierda y la ficha elegida a la derecha */
  html(ui) {
    const D = this.data(), n = this.count(), tot = this.total();
    const keys = BEAST_ENEMIES.map((x) => 'e:' + x[0]).concat(Object.keys(BOSSES).map((k) => 'b:' + k));
    if (!keys.includes(ui.bsel)) ui.bsel = keys.find((k) => { const [t, id] = k.split(':'); return D[t][id]; }) || keys[0];
    const C = D.c || {}, rd = this.ready(), rdKeys = new Set(rd.map((r) => r.key));
    const card = (key) => {
      const [kind, id] = key.split(':'), c = D[kind][id] || 0, nm = kind === 'b' ? nice(BOSSES[id].name) : BEAST_ENEMIES.find((x) => x[0] === id)[3];
      const bc = kind === 'b' ? ' style="--bc:#' + (BOSSES[id].col || 0xffd24a).toString(16).padStart(6, '0') + '"' : '';
      return '<button class="bcard' + (c ? '' : ' unk') + (key === ui.bsel ? ' on' : '') + (kind === 'b' ? ' boss' : '') + (rdKeys.has(key) ? ' rd' : '') + '" data-bsel="' + key + '"' + bc + ' title="' + (c ? nm : '???') + '">' +
        '<span class="bsp">' + this.pic(ui, key, 72) + '</span><b>' + (c ? nm : '???') + '</b><span class="bstars">' + this.starsHtml(kind, c) + '</span></button>';
    };
    return '<div class="msplit beast"><div class="blist">' +
      '<div class="bprog"><b>' + n + ' / ' + tot + '</b><span>fichas registradas</span><div class="mb"><i style="width:' + (n / tot * 100) + '%"></i></div></div>' +
      (rd.length ? '<button class="c-grn bclaim" data-bclaim>Cobrar ' + rd.length + (rd.length === 1 ? ' recompensa' : ' recompensas') + ' · +' + rd.reduce((a, r) => a + r.cry, 0) + ' cristales</button>'
        : '<p class="dim bhint">Cada estrella de una ficha da cristales del Dragón.</p>') +
      '<div class="ball">' + [['e', 'Todos los enemigos', BEAST_ENEMIES.filter((x) => D.e[x[0]]).length, BEAST_ENEMIES.length, C.allE],
        ['b', 'Todos los jefes', Object.keys(BOSSES).filter((k) => D.b[k]).length, Object.keys(BOSSES).length, C.allB]]
        .map(([k, t, a, b, got]) => '<div class="' + (got ? 'on' : a >= b ? 'rd' : '') + '"><span>' + t + '</span><em>' + a + ' / ' + b + '</em><b>' + (got ? '✓' : '+' + BEAST_ALL[k] + '<span class="crys"></span>') + '</b></div>').join('') + '</div>' +
      '<h4 class="sec">Enemigos</h4><div class="bgrid">' + keys.filter((k) => k[0] === 'e').map(card).join('') + '</div>' +
      '<h4 class="sec">Jefes</h4><div class="bgrid">' + keys.filter((k) => k[0] === 'b').map(card).join('') + '</div>' +
      '<p class="dim">Cada enemigo se registra la primera vez que lo derrotas en Supervivencia o en el Modo Leyenda.</p></div>' +
      '<div class="bside">' + this.detail(ui, ui.bsel) + '</div></div>';
  },

  /** Elegir otra ficha: solo cambia la ficha de la derecha (la lista no se vuelve a dibujar ni pierde el scroll) */
  select(ui, key) {
    ui.bsel = key;
    const m = ui.el.menuBody, side = m.querySelector('.bside');
    if (!side) { ui.renderMenu(); return; }
    for (const b of m.querySelectorAll('.bcard')) b.classList.toggle('on', b.dataset.bsel === key);
    side.innerHTML = this.detail(ui, key);
    ui.drawPics(side);
  }
};
