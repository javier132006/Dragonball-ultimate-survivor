'use strict';
/* =====================================================================
   i18n.js · Idioma del juego (español / inglés).
   El texto del juego está escrito en español dentro del código. En vez de reescribir los 30 archivos,
   cuando el idioma es inglés se traduce lo que aparece en pantalla:
   - Un observador (MutationObserver) traduce cada texto y los atributos title, placeholder y
     aria-label en cuanto entran en la página o cambian.
   - CanvasRenderingContext2D.fillText traduce lo que se dibuja en los lienzos (mapa, radar...).
   - Las cifras no forman parte de la clave: «Derrota 200 enemigos» se busca como «Derrota # enemigos»
     y las cifras se vuelven a poner en su sitio. Si no hay traducción, el texto se queda como está.
   - I18N_RULES: frases con un nombre dentro («Desbloquea a Vegeta»), con expresiones regulares.
   El diccionario está en js/lang_en.js (I18N_EN y I18N_RULES_EN).
   ===================================================================== */

const I18N = {
  lang: 'es', dict: null, rules: [], up: {}, seen: new WeakMap(), obs: null,
  /** Idioma guardado (Opciones) o el del navegador la primera vez */
  init() {
    let l = 'es';
    try { const s = JSON.parse(localStorage.getItem('dbus_save_v1') || 'null'); l = (s && s.opt && s.opt.lang) || ((navigator.language || 'es').slice(0, 2) === 'es' ? 'es' : 'en'); } catch (e) { /* sin guardado */ }
    if (l === 'en' && !window.I18N_EN && document.readyState === 'loading') {   // aún se lee la página: el diccionario se carga aquí mismo, antes que el resto
      document.write('<script src="' + av('js/lang_en.js') + '"><\/script><script>I18N.set("en", true);<\/script>'); return;
    }
    this.set(l, true);
  },
  set(l, first) {
    if (l === 'en' && !window.I18N_EN) {                               // desde Opciones: descarga el diccionario y luego cambia
      const sc = document.createElement('script'); sc.src = av('js/lang_en.js'); sc.onload = () => this.set('en', first); document.head.appendChild(sc); return;
    }
    this.lang = l === 'en' ? 'en' : 'es'; document.documentElement.lang = this.lang;
    if (this.lang === 'en') { this.dict = window.I18N_EN || {}; this.up = {}; for (const k in this.dict) { const K = k.toUpperCase(); if (!(K in this.dict)) this.up[K] = this.dict[k].toUpperCase(); } this.rules = (window.I18N_RULES_EN || []).map(([re, to]) => [new RegExp('^' + re + '$'), to]); this.start(); }
    else { this.dict = null; this.stop(); if (!first) location.reload(); }   // volver al español: se recarga para quitar lo traducido
    if (!first && this.lang === 'en') this.walk(document.body);
  },
  /** Traduce una cadena (o la deja igual) */
  t(s) {
    if (!this.dict || !s || !/[A-Za-zÁÉÍÓÚÑáéíóúñ¿¡]/.test(s)) return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2]; if (!core) return s;
    let out = this.dict[core];
    if (out === undefined) {
      const nums = []; const k = core.replace(/\d+(?:[.,]\d+)*/g, (n) => { nums.push(n); return '#'; });
      const tpl = this.dict[k] !== undefined ? this.dict[k] : (k === k.toUpperCase() ? this.up[k] : undefined);   // TEXTO EN MAYÚSCULAS: misma traducción en mayúsculas
      if (tpl !== undefined) { let i = 0; out = tpl.replace(/#/g, () => (i < nums.length ? nums[i++] : '#')); }
      else for (const [re, to] of this.rules) { if (re.test(core)) { out = core.replace(re, (...g) => to.replace(/\$(\d)/g, (_, d) => this.t(g[+d] || ''))); break; } }
    }
    if (out === undefined && /[^.]\.$/.test(core)) { const c2 = core.slice(0, -1), r2 = this.t(c2); if (r2 !== c2) out = r2 + (/[.!?]$/.test(r2) ? '' : '.'); }   // la misma frase con punto final
    return out === undefined ? s : m[1] + out + m[3];
  },
  node(n) {
    if (n.nodeType === 3) { const p = n.parentNode; if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') return; if (this.seen.get(n) === n.data) return; const v = this.t(n.data); if (v !== n.data) n.data = v; this.seen.set(n, n.data); return; }
    if (n.nodeType !== 1) return;
    for (const a of ['title', 'placeholder', 'aria-label']) { const v = n.getAttribute(a); if (v) { const w = this.t(v); if (w !== v) n.setAttribute(a, w); } }
    if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit') && n.value) n.value = this.t(n.value);
  },
  walk(root) {
    if (!root) return; if (root.nodeType === 3) { this.node(root); return; }
    this.node(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n; while ((n = w.nextNode())) this.node(n);
  },
  start() {
    if (this.obs) return;
    const go = () => {
      this.walk(document.body); document.title = this.t(document.title);
      this.obs = new MutationObserver((L) => { for (const r of L) { if (r.type === 'characterData') this.node(r.target); else if (r.type === 'attributes') this.node(r.target); else for (const n of r.addedNodes) this.walk(n); } });
      this.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    if (!this.ftOrig) { const P = CanvasRenderingContext2D.prototype, ft = this.ftOrig = P.fillText, st = P.strokeText, self = this;
      P.fillText = function (t, ...a) { return ft.call(this, self.dict ? self.t(String(t)) : t, ...a); };
      P.strokeText = function (t, ...a) { return st.call(this, self.dict ? self.t(String(t)) : t, ...a); }; }
  },
  stop() { if (this.obs) { this.obs.disconnect(); this.obs = null; } }
};
