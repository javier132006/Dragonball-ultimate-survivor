'use strict';
/* =====================================================================
   versus/net.js · Versus en línea contra un amigo.
   - Salas con código de 4 letras sobre Supabase Realtime (canal de difusión; no usa tablas
     ni hace falta cuenta). Quien crea la sala es el jugador 1 (anfitrión) y elige arena y rondas.
   - La simulación del Versus es determinista (versus/sim.js: vsStep con azar de semilla), así que
     solo viajan los botones: cada jugador manda lo que pulsa para dentro de VS_NET_D pasos y la
     partida avanza un paso solo cuando tiene los botones de los dos («lockstep» con retardo).
   - Cada 2 s se comparan unas cifras del estado; si no coinciden, se avisa y se corta el combate.
   - Transporte de pruebas (y para dos pestañas del mismo equipo): window.VS_NET_LOCAL = true usa
     BroadcastChannel en lugar de Supabase.
   ===================================================================== */

const VS_NET_D = 7;            // pasos de retardo de los botones (≈ 117 ms): margen para que lleguen los del rival
const VS_NET_BATCH = 3;        // se envían en paquetes de 3 pasos (20 mensajes por segundo por jugador)

/** Transporte: Supabase Realtime (difusión + presencia) */
class VsNetSupa {
  constructor(sb, room, me, onMsg, onPeers) {
    this.ch = sb.channel('dbvs-' + room, { config: { broadcast: { self: false }, presence: { key: me } } });
    this.ch.on('broadcast', { event: 'm' }, (e) => onMsg(e.payload));
    this.ch.on('presence', { event: 'sync' }, () => onPeers(Object.keys(this.ch.presenceState())));
    this.ok = new Promise((res, rej) => this.ch.subscribe((st) => { if (st === 'SUBSCRIBED') { this.ch.track({ at: Date.now() }); res(); } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') rej(new Error(st)); }));
  }
  send(m) { this.ch.send({ type: 'broadcast', event: 'm', payload: m }); }
  close() { try { this.ch.unsubscribe(); } catch (e) { /* ya cerrado */ } }
}
/** Transporte local: BroadcastChannel (dos pestañas del mismo navegador; lo usan las pruebas) */
class VsNetLocal {
  constructor(room, me, onMsg, onPeers) {
    this.me = me; this.peers = new Set([me]); this.bc = new BroadcastChannel('dbvs-' + room);
    this.bc.onmessage = (e) => { const m = e.data;
      if (m.k === '_hi' || m.k === '_ok') { if (!this.peers.has(m.from)) { this.peers.add(m.from); onPeers([...this.peers]); } if (m.k === '_hi') this.bc.postMessage({ k: '_ok', from: me }); return; }
      if (m.k === '_bye') { this.peers.delete(m.from); onPeers([...this.peers]); return; }
      onMsg(m); };
    this.ok = Promise.resolve().then(() => { onPeers([...this.peers]); this.bc.postMessage({ k: '_hi', from: me }); });
  }
  send(m) { this.bc.postMessage(m); }
  close() { try { this.bc.postMessage({ k: '_bye', from: this.me }); this.bc.close(); } catch (e) { /* ya cerrado */ } }
}

class VsNet {
  constructor(vs) {
    this.vs = vs; this.tr = null; this.st = 'idle'; this.room = ''; this.me = Math.random().toString(36).slice(2, 10);
    this.role = 0; this.peer = null; this.msg = ''; this.live = false;
    window.addEventListener('pagehide', () => { if (this.tr) this.close(); });   // al cerrar la pestaña, el rival se entera al momento
  }
  get ready() { return !!(window.VS_NET_LOCAL || (this.vs.g.online && this.vs.g.online.sb)); }
  name() { const o = this.vs.g.online; return (o && o.name) || (this.role ? 'Jugador 2' : 'Jugador 1'); }

  /* ---------- Sala ---------- */
  async open(room, role) {
    this.close(true); this.room = room; this.role = role; this.st = 'wait'; this.peer = null; this.msg = '';
    const onMsg = (m) => this.onMsg(m), onPeers = (L) => this.onPeers(L);
    try {
      this.tr = window.VS_NET_LOCAL ? new VsNetLocal(room, this.me, onMsg, onPeers) : new VsNetSupa(this.vs.g.online.sb, room, this.me, onMsg, onPeers);
      await this.tr.ok;
    } catch (e) { console.warn('Versus en línea:', e); this.close(true); this.msg = 'No se ha podido conectar. Revisa tu conexión.'; }
    this.vs.renderSelect();
  }
  host() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[(Math.random() * A.length) | 0]; return this.open(s, 0); }
  join(code) { code = String(code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4) { this.msg = 'El código tiene 4 letras.'; this.vs.renderSelect(); return; } return this.open(code, 1); }
  close(quiet) {
    if (this.tr) { if (!quiet) this.send({ k: 'bye' }); this.tr.close(); }
    this.tr = null; this.st = 'idle'; this.peer = null; this.live = false; this.room = '';
  }
  send(m) { if (this.tr) { m.from = this.me; this.tr.send(m); } }
  /** Quién hay en la sala (presencia). Con 3 o más, el último en llegar se va */
  onPeers(L) {
    const others = L.filter((k) => k !== this.me);
    if (others.length > 1 && this.st === 'wait' && !this.peer) { this.close(true); this.msg = 'Esa sala ya está llena.'; this.vs.renderSelect(); return; }
    if (!others.length && this.peer) this.lost();
    else if (others.length && !this.peer) this.send({ k: 'hi', name: this.name(), pick: this.vs.cfg.pick[0] });
  }
  onMsg(m) {
    if (m.from === this.me) return;
    if (m.k === 'hi' || m.k === 'pick') {
      const first = !this.peer; this.peer = { id: m.from, name: String(m.name || (this.peer && this.peer.name) || 'Rival').slice(0, 16), pick: m.pick && vsCharById(m.pick.id) ? { id: m.pick.id, f: +m.pick.f || 0 } : { id: this.vs.cfg.pick[0].id, f: 0 } };
      this.st = 'paired'; if (m.k === 'hi' && first) this.send({ k: 'hi', name: this.name(), pick: this.vs.cfg.pick[0] });
      if (!this.live) this.vs.renderSelect(); return;
    }
    if (m.k === 'bye') { this.lost(); return; }
    if (m.k === 'start' && this.role === 1) { this.vs.netStart(m); return; }
    if (m.k === 'ready') { this.peerReady = true; this.tryGo(); return; }
    if (m.k === 'in') { if (!this.buf) return; const B = this.buf[1 - this.side]; m.c.forEach((c, j) => B.set(m.t + j, { mx: c[0], mz: c[1], b: c[2] })); return; }
    if (m.k === 'h') { if (!this.peerH) return; this.peerH.set(m.t, m.h); this.checkHash(m.t); }
  }
  /** El rival se ha ido */
  lost() {
    const was = this.live; this.peer = null; this.st = this.tr ? 'wait' : 'idle'; this.live = false;
    if (was) this.vs.netLost(); else this.vs.renderSelect();
  }
  pickChanged() { if (this.peer) this.send({ k: 'pick', name: this.name(), pick: this.vs.cfg.pick[0] }); }

  /* ---------- Combate (lockstep) ---------- */
  /** Prepara los búferes de botones. side: el índice de este jugador en la simulación (0 anfitrión, 1 invitado) */
  begin() {
    this.side = this.role; this.t = 0; this.buf = [new Map(), new Map()]; this.out = []; this.outT = VS_NET_D;
    for (let t = 0; t < VS_NET_D; t++) { this.buf[0].set(t, VS_NOCMD); this.buf[1].set(t, VS_NOCMD); }
    this.myH = new Map(); this.peerH = new Map(); this.peerReady = this.peerReady || false; this.meReady = false; this.go = false; this.live = true; this.wait = 0; this.desync = false;
  }
  /** La pantalla del combate ya está cargada aquí */
  loaded() { this.meReady = true; this.send({ k: 'ready' }); this.tryGo(); }
  tryGo() { if (this.live && this.meReady && this.peerReady) this.go = true; }
  /** ¿Se puede dar el paso t? (están los botones de los dos) */
  can() { return this.buf[0].has(this.t) && this.buf[1].has(this.t); }
  /** Guarda lo que pulsa este jugador para el paso t + D y lo envía en paquetes */
  push(c) {
    const t = this.t + VS_NET_D; c = { mx: c.mx, mz: c.mz, b: c.b }; this.buf[this.side].set(t, c); this.out.push([c.mx, c.mz, c.b]);
    if (this.out.length >= VS_NET_BATCH) this.flush();
  }
  flush() { if (this.out.length) { this.send({ k: 'in', t: this.outT, c: this.out }); this.outT += this.out.length; this.out = []; } }
  cmd(i) { return this.buf[i].get(this.t) || VS_NOCMD; }
  /** Después de cada paso: limpia lo viejo y cada 120 pasos compara el estado con el del rival */
  after(sim) {
    for (const B of this.buf) B.delete(this.t - 2);
    if (this.t % 120 === 0) {
      const f = sim.f, h = Math.round((f[0].x + f[1].x * 3 + f[0].z * 5 + f[1].z * 7 + f[0].y * 11 + f[1].y * 13) * 1000) + '/' + Math.round(f[0].hp * 10) + '/' + Math.round(f[1].hp * 10);
      this.myH.set(this.t, h); this.send({ k: 'h', t: this.t, h }); this.checkHash(this.t);
    }
    this.t++;
  }
  checkHash(t) {
    if (!this.myH.has(t) || !this.peerH.has(t)) return;
    if (this.myH.get(t) !== this.peerH.get(t) && !this.desync) { this.desync = true; console.warn('Versus en línea: estado distinto en el paso', t, this.myH.get(t), this.peerH.get(t)); this.vs.netDesync(); }
    this.myH.delete(t); this.peerH.delete(t);
  }
}
