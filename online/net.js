/* ══════════════════════════════════════════════════════════════
   net.js — Conexión P2P (WebRTC) con host autoritativo
   · El que crea la sala es el HOST: corre las reglas del juego.
   · Los invitados se conectan directo al host (topología en estrella).
   · El servidor (ort-admin) solo hace de recepcionista: intercambia
     las "señales" para que los navegadores se encuentren.
   ══════════════════════════════════════════════════════════════ */
(function () {
"use strict";
var API = "/api";
var ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }, { urls: "stun:stun.cloudflare.com:3478" }] };
var PING_MS = 4000, DEAD_MS = 13000;
var NEED_RELAY = "NEED_RELAY";
/* Puente TURN: SOLO si la conexión directa falla. Las credenciales duran 2 h y se reutilizan. */
var relayCache = null;
function relayIce() {
  if (relayCache && relayCache.exp > Date.now()) return relayCache.p;
  var p = api("sala_ice").then(function (r) { if (!r.ok) { relayCache = null; throw new Error(r.error || "No se pudo usar la conexión alternativa"); } return { iceServers: ICE.iceServers.concat(r.iceServers) }; });
  relayCache = { p: p, exp: Date.now() + 100 * 60 * 1000 };
  p.catch(function () { relayCache = null; });
  return p;
}

function creds() {
  try { return { un: sessionStorage.getItem(["js", "_u", "serna", "me"].join("")), st: sessionStorage.getItem(["js", "_ses", "sion", "_tok", "en"].join("")) }; }
  catch (e) { return {}; }
}
async function api(action, extra) {
  var c = creds();
  var r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: action, username: c.un, sessionToken: c.st }, extra || {})) });
  return r.json();
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function gather(pc, ms) {
  return new Promise(function (res) {
    if (pc.iceGatheringState === "complete") return res();
    var t = setTimeout(done, ms);
    function done() { clearTimeout(t); pc.removeEventListener("icegatheringstatechange", chk); res(); }
    function chk() { if (pc.iceGatheringState === "complete") done(); }
    pc.addEventListener("icegatheringstatechange", chk);
  });
}
function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

function Room(isHost, code, me) {
  this.isHost = isHost; this.code = code; this.me = me;
  this.state = "lobby";            // lobby | playing | closed
  this.players = [];               // [{u, on}]  (el primero es el host)
  this.juego = ""; this.max = 2; this.hostUser = isHost ? me : "";
  this.peers = {};                 // host: user -> {pc, rel, unrel, last, rtt}
  this.link = null;                // invitado: {pc, rel, unrel, last}
  this.rtt = 0; this.seats = [];
  this._h = {}; this._closed = false; this._gen = 0;
  this.onHostMsg = null;           // host: fn(from, d) con lo que mandan los jugadores (incluido el propio host)
}
Room.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
Room.prototype.off = function (ev) { delete this._h[ev]; };
Room.prototype._emit = function (ev) {
  var a = Array.prototype.slice.call(arguments, 1), l = this._h[ev] || [];
  for (var i = 0; i < l.length; i++) { try { l[i].apply(null, a); } catch (e) { console.error("[net] handler", ev, e); } }
};
function dcSend(ch, obj) { if (ch && ch.readyState === "open") { try { ch.send(JSON.stringify(obj)); return true; } catch (e) {} } return false; }

/* ───────────── HOST ───────────── */
Room.create = async function (juego, max, pub, info) {
  var r = await api("sala_crear", { juego: juego, max: max, publica: !!pub, info: String(info || "").slice(0, 60) });
  if (!r.ok) throw new Error(r.error || "No se pudo crear la sala");
  var me = creds().un;
  var room = new Room(true, r.codigo, me);
  room.juego = juego; room.max = max; room.players = [{ u: me, on: true }];
  room._pollLoop(); room._pingLoop();
  if (pub) { room.pub = true; room._hb = setInterval(function () { room._beat(true); }, 25000); }
  return room;
};
/* sala pública: el host avisa cuántos hay y si está jugando, así aparece (o no) en "Salas abiertas" */
Room.prototype._beat = function (force) {
  if (!this.pub || this._closed || !this.isHost) return;
  var n = this.players.filter(function (p) { return p.on; }).length || 1, est = this.state === "playing" ? "jugando" : "lobby", key = n + est;
  if (!force && key === this._lastBeat) return; this._lastBeat = key;
  var self = this; clearTimeout(this._bt); this._bt = setTimeout(function () { api("sala_estado", { codigo: self.code, jugadores: Math.min(n, self.max), estado: est }).catch(function () {}); }, force ? 0 : 1200);
};
Room.list = async function (juego) { var r = await api("sala_listar", juego ? { juego: juego } : {}); if (!r.ok) throw new Error(r.error || "No se pudo cargar"); return r.salas || []; };
Room.prototype._pollLoop = async function () {
  var fails = 0;
  while (!this._closed) {
    try {
      var r = await api("sala_recibir", { codigo: this.code });
      if (r.ok) { fails = 0; for (var i = 0; i < r.senales.length; i++) { var s = r.senales[i]; if (s.tipo === "offer") this._onOffer(s.from, s.data).catch(function (e) { console.warn("[net] offer", e); }); } }
      else if (++fails > 5) this._emit("warn", "Se perdió la conexión con el servidor de salas");
    } catch (e) { if (++fails > 5) this._emit("warn", "Se perdió la conexión con el servidor de salas"); }
    await sleep(this.state === "lobby" ? 1000 : 3000);
  }
};
Room.prototype._onOffer = async function (from, data) {
  var self = this, offer = safeParse(data);
  if (!offer || !offer.sdp || !/^[a-z0-9_]{1,20}$/.test(from)) return;
  if (Object.keys(this.peers).length > this.max + 2 && !this.peers[from]) return;   // anti-abuso
  if (this.peers[from]) this._dropPeer(from, true);
  var conf = ICE;
  if (offer.relay) { try { conf = await relayIce(); } catch (e) { console.warn("[net] relay host", e && e.message); } }
  var pc = new RTCPeerConnection(conf), peer = { pc: pc, rel: null, unrel: null, last: Date.now(), rtt: 0, joined: false };
  this.peers[from] = peer;
  pc.ondatachannel = function (e) {
    var ch = e.channel;
    if (ch.label === "r") {
      peer.rel = ch;
      ch.onmessage = function (m) { var o = safeParse(m.data); if (o) self._onPeerMsg(from, peer, o); };
      ch.onclose = function () { if (self.peers[from] === peer) self._peerLost(from, peer); };
    } else if (ch.label === "u") {
      peer.unrel = ch;
      ch.onmessage = function (m) { var o = safeParse(m.data); if (o && o.t === "g" && peer.joined) { peer.last = Date.now(); self._hostIn(from, o.d); } };
    }
  };
  pc.onconnectionstatechange = function () { if (pc.connectionState === "failed" && self.peers[from] === peer) self._peerLost(from, peer); };
  await pc.setRemoteDescription({ type: "offer", sdp: offer.sdp });
  var ans = await pc.createAnswer();
  await pc.setLocalDescription(ans);
  await gather(pc, offer.relay ? 5000 : 2500);
  await api("sala_senal", { codigo: this.code, to: from, tipo: "answer", data: JSON.stringify({ type: pc.localDescription.type, sdp: pc.localDescription.sdp }) });
};
Room.prototype._hostIn = function (from, d) { if (this.onHostMsg) { try { this.onHostMsg(from, d); } catch (e) { console.error("[net] onHostMsg", e); } } };
Room.prototype._onPeerMsg = function (from, peer, o) {
  peer.last = Date.now();
  if (o.t === "hi") return this._join(from, peer);
  if (!peer.joined) return;
  if (o.t === "pong") { peer.rtt = Math.max(0, Date.now() - (+o.n || 0)); this._emit("rtt", from, peer.rtt); }
  else if (o.t === "g") this._hostIn(from, o.d);
  else if (o.t === "chat") this._chat(from, o.m);
  else if (o.t === "bye") this._dropPeer(from, false, true);
};
Room.prototype._chat = function (from, m) {
  m = String(m == null ? "" : m).slice(0, 140); if (!m.trim()) return;
  if (this.chatGate) { var why = this.chatGate(from, m); if (why) { if (from !== this.me) this.sendTo(from, { k: "chatno", why: why }); else this._emit("chatno", why); return; } }   // el juego puede cerrar el chat (ej.: turnos del Impostor)
  var now = Date.now(), rl = (this._rl = this._rl || {}), q = (rl[from] = (rl[from] || []).filter(function (t) { return now - t < 6000; }));
  if (q.length >= 6) return; q.push(now);                                                                                         // máximo 6 mensajes cada 6 s por persona
  var msg = { t: "chat", u: from, m: m };
  this._bcastRaw(msg); this._emit("chat", from, m);
};
Room.prototype._join = function (user, peer) {
  var ex = null, i;
  for (i = 0; i < this.players.length; i++) if (this.players[i].u === user) ex = this.players[i];
  if (!ex) {
    if (this.state === "playing") return this._deny(peer, "La partida ya empezó");
    if (this.players.length >= this.max) return this._deny(peer, "La sala está llena");
    this.players.push({ u: user, on: true });
  } else { ex.on = true; }
  peer.joined = true;
  dcSend(peer.rel, { t: "welcome", code: this.code, juego: this.juego, max: this.max, host: this.me, state: this.state, players: this.players, opts: this.opts || null, seats: this.seats });
  this._bcastPlayers();
  if (this.state === "playing" && ex) this._emit("rejoin", user);
  this._emit("join", user);
};
Room.prototype._deny = function (peer, why) { dcSend(peer.rel, { t: "deny", why: why }); setTimeout(function () { try { peer.pc.close(); } catch (e) {} }, 600); };
Room.prototype._bcastPlayers = function () { this._bcastRaw({ t: "players", list: this.players }); this._emit("players", this.players); this._beat(); };
Room.prototype._bcastRaw = function (obj) { for (var u in this.peers) { var p = this.peers[u]; if (p.joined) dcSend(p.rel, obj); } };
Room.prototype._peerLost = function (user, peer) {
  if (this.peers[user] !== peer) return;
  delete this.peers[user]; try { peer.pc.close(); } catch (e) {}
  var pl = this.players.filter(function (p) { return p.u === user; })[0];
  if (!pl) return;
  if (this.state === "lobby") this.players = this.players.filter(function (p) { return p.u !== user; });
  else pl.on = false;
  this._bcastPlayers(); this._emit("leave", user);
};
Room.prototype._dropPeer = function (user, silent, leaveNow) {
  var p = this.peers[user]; if (!p) return;
  if (silent) { delete this.peers[user]; try { p.pc.close(); } catch (e) {} return; }
  this._peerLost(user, p);
  if (leaveNow) { try { p.pc.close(); } catch (e) {} }
};
Room.prototype._pingLoop = function () {
  var self = this;
  this._pt = setInterval(function () {
    var now = Date.now();
    for (var u in self.peers) {
      var p = self.peers[u];
      if (!p.joined) { if (now - p.last > 20000) self._dropPeer(u, true); continue; }
      if (now - p.last > DEAD_MS) { self._peerLost(u, p); continue; }
      dcSend(p.rel, { t: "ping", n: now });
    }
  }, PING_MS);
};
/* API del host hacia el juego */
Room.prototype.sendTo = function (user, d, unrel) {
  if (user === this.me) { var self = this, copy = JSON.stringify(d); Promise.resolve().then(function () { self._emit("msg", JSON.parse(copy)); }); return true; }   // copia: igual que si viajara por la red
  var p = this.peers[user]; if (!p || !p.joined) return false;
  var m = { t: "g", d: d };
  if (unrel && dcSend(p.unrel, m)) return true;
  return dcSend(p.rel, m);
};
Room.prototype.broadcast = function (d, unrel) { for (var i = 0; i < this.players.length; i++) this.sendTo(this.players[i].u, d, unrel); };
Room.prototype.startGame = function (opts) {
  this.state = "playing"; this.opts = opts || {}; this.seats = this.players.map(function (p) { return p.u; });
  this._bcastRaw({ t: "start", juego: this.juego, opts: this.opts, seats: this.seats }); this._beat();
  this._emit("start", this.opts, this.seats);
};
Room.prototype.endGame = function () {
  this.state = "lobby"; this.seats = [];
  this.players = this.players.filter(function (p) { return p.on; });
  this._bcastRaw({ t: "end", players: this.players }); this._emit("end"); this._bcastPlayers(); this._beat();
};
Room.prototype.kick = function (user) {
  var p = this.peers[user]; if (!p || user === this.me) return;
  dcSend(p.rel, { t: "close", why: "El host te sacó de la sala" });
  var self = this; setTimeout(function () { self._dropPeer(user, false, true); }, 300);
};
Room.prototype.reorder = function (user, dir) {
  if (this.state !== "lobby") return;
  var i = this.players.map(function (p) { return p.u; }).indexOf(user), j = i + dir;
  if (i < 1 || j < 1 || j >= this.players.length) return;   // el host siempre es el asiento 0
  var t = this.players[i]; this.players[i] = this.players[j]; this.players[j] = t; this._bcastPlayers();
};

/* ───────────── INVITADO ───────────── */
Room.join = async function (code, setup) {
  code = String(code || "").trim().toUpperCase();
  var r = await api("sala_unirse", { codigo: code });
  if (!r.ok) throw new Error(r.error || "No se pudo entrar a la sala");
  var room = new Room(false, code, creds().un);
  room.juego = r.juego; room.max = r.max; room.hostUser = r.host;
  if (setup) setup(room);   // los handlers se enganchan ANTES de conectar: así no se pierde ningún mensaje inicial
  await room._connectAny();
  room._pingWatch();
  return room;
};
Room.prototype._connectAny = async function () {
  if (!this._relay) {
    try { return await this._connect(false); }
    catch (e) { if (e.message !== NEED_RELAY) throw e; }
    this._relay = true; this._emit("status", "relay");
  }
  try { return await this._connect(true); }
  catch (e2) { if (e2.message === NEED_RELAY) throw new Error("No se pudo conectar con el host, ni directo ni por la conexión alternativa. Probá de nuevo en un rato."); throw e2; }
};
Room.prototype._connect = async function (relay) {
  var self = this, gen = ++this._gen;
  if (this.link) { try { this.link.pc.close(); } catch (e) {} this.link = null; }
  var conf = relay ? await relayIce() : ICE;
  if (!relay && window.__netTest && window.__netTest.failDirect) conf = { iceServers: [] , iceTransportPolicy: "relay" };   // solo para pruebas automáticas
  var pc = new RTCPeerConnection(conf), link = { pc: pc, rel: null, unrel: null, last: Date.now() };
  this.link = link;
  link.rel = pc.createDataChannel("r", { ordered: true });
  link.unrel = pc.createDataChannel("u", { ordered: false, maxRetransmits: 0 });
  var welcomed = null, denied = null;
  link.rel.onmessage = function (m) { var o = safeParse(m.data); if (!o) return; link.last = Date.now(); if (o.t === "welcome") welcomed = o; else if (o.t === "deny") denied = o.why; else self._onHostMsg(o); };
  link.unrel.onmessage = function (m) { var o = safeParse(m.data); if (o && o.t === "g") { link.last = Date.now(); self._emit("msg", o.d); } };
  link.rel.onclose = function () { if (self._gen === gen && !self._closed && !self._leaving) self._lost("Se cortó la conexión"); };
  await pc.setLocalDescription(await pc.createOffer());
  await gather(pc, relay ? 5000 : 2500);
  var s = await api("sala_senal", { codigo: this.code, to: this.hostUser, tipo: "offer", data: JSON.stringify({ type: pc.localDescription.type, sdp: pc.localDescription.sdp, relay: !!relay }) });
  if (!s.ok) throw new Error(s.error || "No se pudo avisar al host");
  var ans = null, t0 = Date.now();
  while (!ans && Date.now() - t0 < 30000) {
    await sleep(700);
    var r = await api("sala_recibir", { codigo: this.code });
    if (r.ok) for (var i = 0; i < r.senales.length; i++) if (r.senales[i].tipo === "answer" && r.senales[i].from === this.hostUser) ans = safeParse(r.senales[i].data);
  }
  if (!ans) throw new Error("El host no respondió. ¿Sigue en la sala?");
  await pc.setRemoteDescription({ type: "answer", sdp: ans.sdp });
  t0 = Date.now();
  while (link.rel.readyState !== "open" && Date.now() - t0 < (relay ? 15000 : 9000)) { if (pc.connectionState === "failed") break; await sleep(100); }
  if (link.rel.readyState !== "open") { try { pc.close(); } catch (e) {} if (this.link === link) this.link = null; throw new Error(NEED_RELAY); }
  dcSend(link.rel, { t: "hi" });
  t0 = Date.now();
  while (!welcomed && !denied && Date.now() - t0 < 10000) await sleep(80);
  if (denied) { try { pc.close(); } catch (e) {} throw new Error(denied); }
  if (!welcomed) throw new Error("El host no contestó");
  this.players = welcomed.players; this.state = welcomed.state; this.max = welcomed.max; this.juego = welcomed.juego; this.opts = welcomed.opts; this.seats = welcomed.seats || [];
  link.last = Date.now();
  this._emit("players", this.players);
  if (this.state === "playing") this._emit("start", this.opts, this.seats, true);
};
Room.prototype._onHostMsg = function (o) {
  if (o.t === "ping") dcSend(this.link.rel, { t: "pong", n: o.n });
  else if (o.t === "players") { this.players = o.list; this._emit("players", this.players); }
  else if (o.t === "start") { this.state = "playing"; this.opts = o.opts; this.seats = o.seats; this._emit("start", o.opts, o.seats); }
  else if (o.t === "end") { this.state = "lobby"; this.players = o.players || this.players; this._emit("end"); }
  else if (o.t === "chat") this._emit("chat", o.u, o.m);
  else if (o.t === "close") { this._finish(o.why || "El host cerró la sala"); }
  else if (o.t === "g") this._emit("msg", o.d);
};
Room.prototype._pingWatch = function () {
  var self = this;
  this._pt = setInterval(function () { if (self.link && !self._closed && !self._reconnecting && Date.now() - self.link.last > DEAD_MS) self._lost("Se perdió la señal con el host"); }, 2000);
};
Room.prototype._lost = async function (why) {
  if (this._closed || this._reconnecting) return;
  this._reconnecting = true; this._emit("status", "reconnecting", why);
  for (var i = 0; i < 4 && !this._closed; i++) {
    try { await this._connectAny(); this._reconnecting = false; this._emit("status", "ok"); return; }
    catch (e) { if (/llena|empez/.test(e.message)) break; await sleep(1500 * (i + 1)); }
  }
  this._reconnecting = false; this._finish("No se pudo reconectar con el host");
};
Room.prototype._finish = function (why) {
  if (this._closed) return; this._closed = true; this.state = "closed";
  clearInterval(this._pt);
  if (this.link) { try { this.link.pc.close(); } catch (e) {} }
  this._emit("closed", why);
};
/* API del invitado (y del host) hacia el juego */
Room.prototype.send = function (d, unrel) {
  if (this.isHost) { var self = this, copy = JSON.stringify(d); Promise.resolve().then(function () { self._hostIn(self.me, JSON.parse(copy)); }); return true; }
  if (!this.link) return false;
  var m = { t: "g", d: d };
  if (unrel && dcSend(this.link.unrel, m)) return true;
  return dcSend(this.link.rel, m);
};
Room.prototype.say = function (m) {
  m = String(m || "").slice(0, 140); if (!m.trim()) return;
  if (this.isHost) this._chat(this.me, m); else if (this.link) dcSend(this.link.rel, { t: "chat", m: m });
};
Room.prototype.leave = function () {
  this._leaving = true;
  if (this.isHost) {
    this._bcastRaw({ t: "close", why: "El host cerró la sala" });
    api("sala_cerrar", { codigo: this.code }).catch(function () {});
    clearInterval(this._pt); clearInterval(this._hb); clearTimeout(this._bt); this._closed = true; this.state = "closed";
    var self = this; setTimeout(function () { for (var u in self.peers) { try { self.peers[u].pc.close(); } catch (e) {} } }, 300);
  } else {
    if (this.link) { dcSend(this.link.rel, { t: "bye" }); var l = this.link; setTimeout(function () { try { l.pc.close(); } catch (e) {} }, 300); }
    clearInterval(this._pt); clearInterval(this._hb); clearTimeout(this._bt); this._closed = true; this.state = "closed";
  }
};
Room.prototype.ping = function () { return this.isHost ? 0 : 0; };

/* ══ Sala local: jugar contra la compu ══
   Misma interfaz que una sala de host, pero sin red: los rivales son bots que corren en esta misma página. */
function LocalRoom(juego, opts, bots) {
  var me = creds().un || "vos";
  this.isHost = true; this.local = true; this.code = "COMPU"; this.me = me; this.hostUser = me;
  this.juego = juego; this.state = "lobby"; this.seats = []; this._h = {}; this.onHostMsg = null; this.bots = {}; this._t = [];
  this.players = [{ u: me, on: true }].concat(bots.map(function (b) { return { u: b, on: true, bot: true }; }));
  this.max = this.players.length; this.gopts = opts; this.opts = opts; this.gmin = this.players.length;
}
LocalRoom.prototype.on = Room.prototype.on; LocalRoom.prototype.off = Room.prototype.off; LocalRoom.prototype._emit = Room.prototype._emit;
LocalRoom.prototype._later = function (fn, ms) {                  // timers que se pueden pausar (para la pausa de los juegos offline)
  var self = this, T = { fn: fn, due: Date.now() + (ms || 0), id: 0 };
  var run = function () { var i = self._t.indexOf(T); if (i > -1) self._t.splice(i, 1); if (self.state !== "closed") fn(); };
  T.run = run; this._t.push(T); if (!this.paused) T.id = setTimeout(run, ms || 0); return T;
};
LocalRoom.prototype.pause = function () { if (this.paused) return; this.paused = Date.now(); this._t.forEach(function (T) { clearTimeout(T.id); T.left = Math.max(0, T.due - Date.now()); }); };
LocalRoom.prototype.resume = function () { if (!this.paused) return; this.paused = 0; var now = Date.now(); this._t.forEach(function (T) { T.due = now + T.left; T.id = setTimeout(T.run, T.left); }); };
LocalRoom.prototype.sendTo = function (user, d) {
  var copy = JSON.stringify(d), self = this;
  if (user === this.me) { Promise.resolve().then(function () { if (self.state !== "closed") self._emit("msg", JSON.parse(copy)); }); return true; }
  var b = this.bots[user]; if (b && b.recv) this._later(function () { try { b.recv(JSON.parse(copy)); } catch (e) { console.error("[bot]", e); } }, 0);
  return true;
};
LocalRoom.prototype.broadcast = function (d) { for (var i = 0; i < this.players.length; i++) this.sendTo(this.players[i].u, d); };
LocalRoom.prototype._hostIn = function (from, d) { if (this.onHostMsg && this.state !== "closed") { try { this.onHostMsg(from, d); } catch (e) { console.error("[net] onHostMsg", e); } } };
LocalRoom.prototype.send = function (d) { var self = this, copy = JSON.stringify(d); Promise.resolve().then(function () { self._hostIn(self.me, JSON.parse(copy)); }); return true; };
LocalRoom.prototype.botAct = function (user, d, ms, voz) {
  var self = this, copy = JSON.stringify(d), t0 = Date.now(), quieto = 0;
  // en los juegos con voces (truco), la compu espera a que nadie esté hablando antes de cantar o tirar: no se pisan ni se apilan los cantos
  var ir = function () {
    var P = window.Personajes, habla = voz && P && P.ocupado && P.ocupado();
    if (habla && Date.now() - t0 < 9000) { quieto = 0; self._later(ir, 120); return; }
    if (voz && quieto < 2 && Date.now() - t0 < 9000) { quieto++; self._later(ir, 120); return; }   // un respiro después de que termina de hablar
    self._hostIn(user, JSON.parse(copy));
  };
  this._later(ir, ms || 0);
};
LocalRoom.prototype.botSay = function (user, m) { var self = this; m = String(m || "").slice(0, 140); if (m) this._later(function () { self._emit("chat", user, m); }, 250 + Math.random() * 500); };
LocalRoom.prototype.say = function (m) { m = String(m || "").slice(0, 140); if (m.trim()) this._emit("chat", this.me, m); };
LocalRoom.prototype.startGame = function (opts) { this.state = "playing"; this.opts = opts || {}; this.seats = this.players.map(function (p) { return p.u; }); this._emit("start", this.opts, this.seats); };
LocalRoom.prototype.endGame = function () { this.state = "lobby"; this.seats = []; this._emit("end"); };
LocalRoom.prototype.leave = function () { this.state = "closed"; this._t.forEach(function (T) { clearTimeout(T.id); }); this._t = []; this.bots = {}; };
LocalRoom.prototype.kick = function () {}; LocalRoom.prototype.reorder = function () {};

window.OnlineNet = { Room: Room, LocalRoom: LocalRoom, creds: creds, api: api };
})();
