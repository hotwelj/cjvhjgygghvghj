/* Truco argentino — 1 contra 1 y 2 contra 2 (mazo español de 40 cartas).
   Parte A: motor de reglas (puro, sin DOM) + Host. Parte B: vista. */
(function (root) {
"use strict";

/* ═════════ Cartas ═════════ */
var RK = { "1e": 14, "1b": 13, "7e": 12, "7o": 11 };
function rank(c) {
  if (RK[c]) return RK[c];
  var n = +c.slice(0, -1);
  if (n === 3) return 10; if (n === 2) return 9; if (n === 1) return 8;
  if (n === 12) return 7; if (n === 11) return 6; if (n === 10) return 5; if (n === 7) return 4;
  return n - 3;                                   // 6→3, 5→2, 4→1
}
function num(c) { return +c.slice(0, -1); }
function suit(c) { return c.slice(-1); }
function envVal(c) { var n = num(c); return n >= 10 ? 0 : n; }
function envido(hand) {                            // tanto de envido de 3 cartas
  var best = 0, by = {}, i;
  for (i = 0; i < hand.length; i++) { var s = suit(hand[i]); (by[s] = by[s] || []).push(envVal(hand[i])); best = Math.max(best, envVal(hand[i])); }
  for (var k in by) if (by[k].length >= 2) { var v = by[k].sort(function (a, b) { return b - a; }); best = Math.max(best, 20 + v[0] + v[1]); }
  return best;
}
function florVal(hand) { if (hand.length !== 3 || suit(hand[0]) !== suit(hand[1]) || suit(hand[1]) !== suit(hand[2])) return 0; return 20 + envVal(hand[0]) + envVal(hand[1]) + envVal(hand[2]); }
function deck() { var d = [], s = ["o", "c", "e", "b"], n = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]; for (var i = 0; i < 4; i++) for (var j = 0; j < 10; j++) d.push(n[j] + s[i]); return d; }
function defRng() {
  if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] / 4294967296; }
  return Math.random();
}
/* quién gana la mano según las bazas (res: 0/1 por equipo, "p" parda) */
function handWinner(res, manoTeam) {
  var w = [0, 0], i; for (i = 0; i < res.length; i++) if (res[i] !== "p") w[res[i]]++;
  if (w[0] >= 2) return 0; if (w[1] >= 2) return 1;
  if (res.length === 2) { if (res[0] === "p" && res[1] !== "p") return res[1]; if (res[0] !== "p" && res[1] === "p") return res[0]; }
  if (res.length === 3) { if (res[2] !== "p") return res[2]; if (res[0] !== "p") return res[0]; return manoTeam; }
  return null;
}
var TRUCO = { 2: "Truco", 3: "Retruco", 4: "Vale cuatro" };
var ENV = { envido: "Envido", real: "Real envido", falta: "Falta envido" };
function envNext(chain) {                          // qué se puede cantar a continuación
  if (!chain.length) return ["envido", "real", "falta"];
  var last = chain[chain.length - 1], e = chain.filter(function (x) { return x === "envido"; }).length;
  if (last === "envido") return e < 2 ? ["envido", "real", "falta"] : ["real", "falta"];
  if (last === "real") return ["falta"];
  return [];
}

/* ═════════ Motor ═════════ */
function Mesa(n, target, flor, rng) {
  this.n = n; this.target = target; this.flor = !!flor; this.rng = rng || defRng;
  this.score = [0, 0]; this.mano = Math.floor(this.rng() * n) % n; this.hid = 0; this.over = null; this.log = []; this.evs = []; this.phase = "idle"; this.summary = null;
}
Mesa.prototype.team = function (s) { return s % 2; };
Mesa.prototype.say = function (seat, t) { this.evs.push({ k: "say", seat: seat, t: t }); };
Mesa.prototype.note = function (t) { this.log.push(t); if (this.log.length > 40) this.log.shift(); this.evs.push({ k: "log", t: t }); };
Mesa.prototype.deal = function () {
  var d = deck(), i, j;
  for (i = d.length - 1; i > 0; i--) { j = Math.floor(this.rng() * (i + 1)); var t = d[i]; d[i] = d[j]; d[j] = t; }
  this.hid++; this.hands = []; this.orig = [];
  for (i = 0; i < this.n; i++) { var h = d.splice(0, 3); this.hands.push(h.slice()); this.orig.push(h.slice()); }
  if (this.trampa) this.trampa(this);                  // alguno se cartea
  this.cur = []; this.tricks = []; this.res = []; this.lvl = 1; this.can = null; this.pend = null; this.hold = null; this.envDone = false;
  this.phase = "play"; this.summary = null; this.turn = this.mano; this.lead = this.mano; this.evs = [{ k: "deal" }];
  if (this.flor) this.resolveFlor();
};
Mesa.prototype.resolveFlor = function () {
  var fl = [0, 0], who = [[], []], s;
  for (s = 0; s < this.n; s++) { var v = florVal(this.orig[s]); if (v) { who[s % 2].push(s); fl[s % 2] = Math.max(fl[s % 2], v); } }
  if (!who[0].length && !who[1].length) return;
  this.envDone = true;                             // con flor en la mesa no se juega envido
  var w, pts;
  if (who[0].length && who[1].length) { w = fl[0] === fl[1] ? this.mano % 2 : (fl[0] > fl[1] ? 0 : 1); pts = 6; }
  else { w = who[0].length ? 0 : 1; pts = 3; }
  who[0].concat(who[1]).forEach(function (st) { this.say(st, "¡Flor!"); }, this);
  this.note("Flor: gana " + (w === this.mano % 2 && fl[0] === fl[1] ? "el equipo de la mano" : "el equipo " + (w + 1)) + " (+" + pts + ")");
  this.evs.push({ k: "flor", w: w, pts: pts, vals: fl });
  this.addPts(w, pts);
};
Mesa.prototype.addPts = function (t, p) {
  if (this.over || p <= 0) return;
  this.score[t] += p;
  if (this.score[t] >= this.target) { this.score[t] = this.target; this.over = { w: t }; this.phase = "over"; this.pend = null; this.hold = null; }
};
Mesa.prototype.falta = function () { return Math.max(1, this.target - Math.max(this.score[0], this.score[1])); };
Mesa.prototype.envPts = function (chain, accepted) {
  var self = this, sum = function (c) { return c.reduce(function (a, x) { return a + (x === "envido" ? 2 : x === "real" ? 3 : self.falta()); }, 0); };
  if (accepted) return chain.indexOf("falta") >= 0 ? this.falta() : sum(chain);
  return chain.length === 1 ? 1 : sum(chain.slice(0, -1));
};
Mesa.prototype.avail = function (seat) {
  var a = { play: false, env: [], truco: null, quiero: false, noquiero: false, mazo: false }, t = this.team(seat);
  if (this.phase !== "play") return a;
  var p = this.pend, first = this.res.length === 0 && !this.envDone;
  if (!p) {
    if (this.turn === seat) {
      a.play = true; a.mazo = true;
      if (first) a.env = envNext([]);
      if (this.lvl < 4 && (this.lvl === 1 || this.can === t)) a.truco = this.lvl + 1;
    }
  } else if (p.caller !== t && (p.resp == null || p.resp === seat)) {   // contesta uno solo: el que le toca (si te suben lo que cantaste, contestás vos)
    a.quiero = a.noquiero = true;
    if (p.type === "envido") a.env = envNext(p.chain);
    else { if (p.lvl < 4) a.truco = p.lvl + 1; if (first) a.env = envNext([]); }
  }
  return a;
};
Mesa.prototype.act = function (seat, a) {
  if (this.phase !== "play" || !a || typeof a.k !== "string" || !(seat >= 0 && seat < this.n)) return { err: "no" };
  var av = this.avail(seat), t = this.team(seat), p = this.pend;
  this.evs = [];
  switch (a.k) {
    case "play": {
      if (!av.play || typeof a.c !== "string") return { err: "no" };
      var idx = this.hands[seat].indexOf(a.c); if (idx < 0) return { err: "no" };
      this.hands[seat].splice(idx, 1); this.cur.push({ s: seat, c: a.c }); this.evs.push({ k: "card", seat: seat, c: a.c });
      if (this.cur.length === this.n) this.closeTrick(); else this.turn = (seat + 1) % this.n;
      return { ok: true };
    }
    case "envido": {
      if (av.env.indexOf(a.t) < 0) return { err: "no" };
      if (p && p.type === "truco") { this.hold = p; this.pend = { type: "envido", chain: [a.t], caller: t, seat: seat, resp: p.seat }; }   // el envido lo contesta el que cantó el truco
      else if (p) { var prev = p.seat; p.chain.push(a.t); p.caller = t; p.seat = seat; p.resp = prev; }      // si te suben el envido, contestás vos
      else this.pend = { type: "envido", chain: [a.t], caller: t, seat: seat, resp: (seat + 1) % this.n };
      this.say(seat, "¡" + ENV[a.t] + "!"); this.note("@" + seat + ": " + ENV[a.t]); return { ok: true };
    }
    case "truco": {
      if (!av.truco) return { err: "no" };
      if (p && p.type === "truco") { this.lvl = p.lvl; }             // "quiero y subo"
      this.pend = { type: "truco", lvl: av.truco, caller: t, seat: seat, resp: p && p.type === "truco" ? p.seat : (seat + 1) % this.n };   // el retruco lo contesta el que cantó truco
      this.say(seat, "¡" + TRUCO[av.truco] + "!"); this.note("@" + seat + ": " + TRUCO[av.truco]); return { ok: true };
    }
    case "quiero": {
      if (!av.quiero) return { err: "no" };
      this.say(seat, "¡Quiero!");
      if (p.type === "envido") { this.resolveEnvido(p); this.afterEnvido(); }
      else { this.lvl = p.lvl; this.can = t; this.pend = null; this.note(TRUCO[p.lvl] + " querido"); }
      return { ok: true };
    }
    case "noquiero": {
      if (!av.noquiero) return { err: "no" };
      this.say(seat, "No quiero");
      if (p.type === "envido") {
        var pts = this.envPts(p.chain, false); this.note("No quiso el envido (+" + pts + ")");
        this.evs.push({ k: "envno", w: p.caller, pts: pts }); this.envDone = true; this.addPts(p.caller, pts); this.afterEnvido();
      } else this.endHand(p.caller, this.lvl, "No quiso el " + TRUCO[p.lvl].toLowerCase());
      return { ok: true };
    }
    case "mazo": {
      if (!av.mazo) return { err: "no" };
      this.say(seat, "Me voy al mazo"); this.endHand(1 - t, this.lvl, "Se fue al mazo"); return { ok: true };
    }
  }
  return { err: "no" };
};
Mesa.prototype.afterEnvido = function () {
  if (this.over) return;
  this.envDone = true; this.pend = this.hold; this.hold = null;
};
Mesa.prototype.resolveEnvido = function (p) {
  var pts = this.envPts(p.chain, true), rows = [], best = -1, win = null, k, s;
  for (k = 0; k < this.n; k++) {
    s = (this.mano + k) % this.n; var v = envido(this.orig[s]);
    if (v > best) { best = v; win = s; rows.push({ seat: s, v: v }); } else rows.push({ seat: s, v: v, buenas: true });
  }
  var wt = this.team(win);
  this.evs.push({ k: "env", rows: rows, w: wt, pts: pts }); this.note("Envido: gana el equipo " + (wt + 1) + " con " + best + " (+" + pts + ")");
  this.envDone = true; this.addPts(wt, pts);
};
Mesa.prototype.closeTrick = function () {
  var best = -1, i, c;
  for (i = 0; i < this.cur.length; i++) best = Math.max(best, rank(this.cur[i].c));
  var teams = [false, false];
  for (i = 0; i < this.cur.length; i++) { c = this.cur[i]; if (rank(c.c) === best) teams[this.team(c.s)] = true; }
  var w, ws;
  if (teams[0] && teams[1]) { w = "p"; ws = this.mano; }
  else { w = teams[0] ? 0 : 1; for (i = 0; i < this.cur.length; i++) if (rank(this.cur[i].c) === best) { ws = this.cur[i].s; break; } }
  this.tricks.push({ cards: this.cur, w: w }); this.res.push(w); this.cur = [];
  this.evs.push({ k: "trick", w: w, seat: w === "p" ? -1 : ws });
  var hw = handWinner(this.res, this.team(this.mano));
  if (hw !== null) { this.endHand(hw, this.lvl, "Ganó la mano", true); return; }
  this.turn = ws; this.lead = ws;
};
Mesa.prototype.endHand = function (team, pts, why, reveal) {
  var sum = { w: team, pts: pts, why: why };
  if (reveal) sum.reveal = this.hands.map(function (h) { return h.slice(); });
  this.pend = null; this.hold = null; this.summary = sum; this.phase = "between";
  this.note(why + ": +" + pts + " para el equipo " + (team + 1)); this.evs.push({ k: "hand", w: team, pts: pts, why: why });
  this.addPts(team, pts);
  if (this.phase === "over") this.summary = sum;
};
Mesa.prototype.next = function () { if (this.phase !== "between") return false; this.mano = (this.mano + 1) % this.n; this.deal(); return true; };
Mesa.prototype.forfeit = function (loserTeam) { this.over = { w: 1 - loserTeam, forfeit: true }; this.phase = "over"; this.pend = null; this.hold = null; };
Mesa.prototype.view = function (seat) {
  var p = this.pend;
  return {
    k: "s", n: this.n, target: this.target, flor: this.flor, score: this.score.slice(), mano: this.mano, turn: this.turn, phase: this.phase, hid: this.hid,
    lvl: this.lvl, can: this.can,
    pend: p ? { type: p.type, chain: p.chain ? p.chain.slice() : null, lvl: p.lvl || 0, caller: p.caller, seat: p.seat, resp: p.resp == null ? -1 : p.resp } : null, hold: !!this.hold,
    cur: (this.cur || []).map(function (x) { return { s: x.s, c: x.c }; }),
    tricks: (this.tricks || []).map(function (t) { return { w: t.w, cards: t.cards.map(function (x) { return { s: x.s, c: x.c }; }) }; }),
    res: (this.res || []).slice(), counts: (this.hands || []).map(function (h) { return h.length; }),
    hand: this.hands && this.hands[seat] ? this.hands[seat].slice() : [], av: this.avail(seat),
    log: this.log.slice(-12), evs: this.evs, summary: this.summary, over: this.over
  };
};

/* ═════════ Host ═════════ */
/* lo que hace una persona y aprenden las compus (se anota solo si la jugada es válida) */
function observe(m, seat, a) {
  if (!a || m.phase !== "play") return null;
  var t = m.team(seat), p = m.pend, orig = (m.orig || [])[seat] || [], out = [], av = m.avail(seat);
  var top = orig.reduce(function (x, c) { return Math.max(x, rank(c)); }, 0);
  if (a.k === "truco" && av.truco === 2 && !(p && p.type === "truco")) out.push(["tcall_bluff", top < 9 ? 1 : 0]);   // cantó truco sin un 2, un 3 ni una brava
  if ((a.k === "quiero" || a.k === "noquiero") && p && p.caller !== t) out.push([p.type === "truco" ? "tans_fold" : "eans_fold", a.k === "noquiero" ? 1 : 0]);
  if (a.k === "envido" && !(p && p.type === "envido")) out.push(["ecall_lie", envido(orig) < 23 ? 1 : 0]);   // cantó envido con poco
  if (a.k === "play" && !m.res.length && !m.cur.length && top >= 11) { var h = m.hands[seat], hi = h.reduce(function (x, c) { return Math.max(x, rank(c)); }, 0); out.push(["p1_top", rank(a.c) === hi ? 1 : 0]); }   // con una brava, ¿la tiró de salida?
  return out;
}
function isCpu(u) { return /^compu\d*$/.test(u || ""); }
function Host(api) { this.api = api; this.seats = api.seats; this.paused = null; if (root.Aprende) root.Aprende.fetchGlobal(); this.pj = asignarPj(api.seats, api.opts || {}, api.me); }
/* ── Señas (2 contra 2): las ve tu compañero; a veces algún rival las pesca ── */
var SENAS = { "1e": "Ancho de espada", "1b": "Ancho de basto", "7e": "Siete de espada", "7o": "Siete de oro", "3": "Un tres", "2": "Un dos", "1f": "Ancho falso", "env": "Tengo envido", "flor": "Tengo flor", "nada": "No tengo nada" };
/* charla en voz baja con el compañero (2 contra 2): preguntas, pedidos y respuestas. Solo la escucha tu compañero. */
var CHARLA = { q_tanto: 1, q_truco: 1, c_veni: 1, c_canta: 1, c_calla: 1, c_alta: 1, c_baja: 1, c_entendes: 1, a_poco: 1, a_buenas: 1, a_algo: 1, a_nada: 1, a_dale: 1, a_si: 1, a_tanto: 1 };
Host.prototype.charla = function (seat, m, v) {
  var me = this.mesa; if (this.seats.length !== 4 || !CHARLA[m] || !me || me.phase === "over") return;
  if (!this.charlas || this.charlas.hid !== me.hid) this.charlas = { hid: me.hid, l: [] };
  if (this.charlas.l.filter(function (x) { return x.seat === seat; }).length >= 10) return;
  this.charlas.l.push({ seat: seat, m: m, v: m === "a_tanto" ? Math.max(0, Math.min(33, +v || 0)) : null, vis: [seat, (seat + 2) % 4], n: (this.charlaN = (this.charlaN || 0) + 1) });
  this.mesa.evs = []; this.push();
};
Host.prototype.charlaPara = function (seat) {
  var m = this.mesa, L = (this.charlas && this.charlas.hid === m.hid) ? this.charlas.l : []; return L.filter(function (x) { return x.vis.indexOf(seat) > -1; }).map(function (x) { return { seat: x.seat, m: x.m, v: x.v, n: x.n }; });
};
Host.prototype.senasPara = function (seat) {
  var m = this.mesa, L = (this.senas && this.senas.hid === m.hid) ? this.senas.l : []; return L.filter(function (x) { return x.vis.indexOf(seat) > -1; }).map(function (x) { return { seat: x.seat, s: x.s, n: x.n, pesca: x.seat % 2 !== seat % 2 }; });
};
Host.prototype.sena = function (seat, s) {
  var m = this.mesa; if (this.seats.length !== 4 || !SENAS[s] || !m || m.phase !== "play") return;
  if (!this.senas || this.senas.hid !== m.hid) this.senas = { hid: m.hid, l: [] };
  if (this.senas.l.filter(function (x) { return x.seat === seat; }).length >= 3) return;   // no más de 3 señas por mano
  var vis = [seat, (seat + 2) % 4], self = this;
  [1, 3].forEach(function (k) { var r = (seat + k) % 4, cpu = isCpu(self.seats[r]); if (m.rng() < 0.16) vis.push(r); });   // cada rival la ve con 16%: entre los dos, ~30% de que te la cacen
  this.senas.l.push({ seat: seat, s: s, vis: vis, n: (this.senasN = (this.senasN || 0) + 1) }); this.mesa.evs = []; this.push();
};
/* el que se cartea: en 3 de cada 10 manos se arma la mejor de varias manos posibles con las cartas que quedaron en el mazo */
function fuerza(h) { var r = h.map(rank).sort(function (a, b) { return b - a; }); return r[0] * 2 + r[1] + r[2] * 0.5 + envido(h) / 6; }
function trampa(host) {
  return function (m) {
    var P = root.Personajes; if (!P) return;
    host.seats.forEach(function (u, s) {
      var pj = P.get(host.pj[s]); if (!pj || !pj.trampa || !isCpu(u) || m.rng() > 0.32) return;
      var otros = {}; m.hands.forEach(function (h, k) { if (k !== s) h.forEach(function (c) { otros[c] = 1; }); });
      var pool = deck().filter(function (c) { return !otros[c]; }), best = m.hands[s], bf = fuerza(best);
      for (var t = 0; t < 2; t++) { var q = pool.slice(), h = []; for (var j = 0; j < 3; j++) h.push(q.splice(Math.floor(m.rng() * q.length), 1)[0]); var f = fuerza(h); if (f > bf) { bf = f; best = h; } }
      m.hands[s] = best.slice(); m.orig[s] = best.slice(); m.carteo = (m.carteo || 0) + 1;
    });
  };
}
/* personaje de cada asiento: las personas el suyo (lo mandan al entrar), las compus el rival elegido y el resto sin repetir */
function asignarPj(seats, o, me) {
  var P = root.Personajes; if (!P) return seats.map(function () { return null; });
  var out = seats.map(function (u) { return isCpu(u) ? null : u === me ? P.mio(u) : P.porDefecto(u); }), bots = [];
  seats.forEach(function (u, i) { if (isCpu(u)) bots.push(i); });
  if (bots.length) { var first = P.get(o.rival) ? [o.rival] : [], used = out.filter(Boolean).concat(first), list = first.concat(P.paraCompus(used, bots.length - first.length, seats.join(",") + Date.now()));
    bots.forEach(function (i, k) { out[i] = list[k]; }); }
  return out;
}
Host.prototype.start = function () {
  var o = this.api.opts;
  this.mesa = new Mesa(this.seats.length, o.puntos === 15 ? 15 : 30, !!o.flor); this.mesa.trampa = trampa(this); this.mesa.deal(); this.push();
};
Host.prototype.push = function () {
  var self = this; this.seats.forEach(function (u, i) { var v = self.mesa.view(i); v.paused = self.paused; v.pj = self.pj; v.sena = self.senasPara(i); v.charla = self.charlaPara(i); self.api.send(u, v); });
  this.mesa.evs = [];
};
Host.prototype.onMsg = function (from, d) {
  if (!d || !this.mesa) return;
  var seat = this.seats.indexOf(from); if (seat < 0) return;
  if (d.k === "pj") { var P = root.Personajes; if (P && P.get(d.id) && !isCpu(from) && this.pj[seat] !== d.id) { this.pj[seat] = d.id; this.mesa.evs = []; this.push(); } return; }
  if (d.k === "sena") { this.sena(seat, String(d.s || "")); return; }
  if (d.k === "chat") { this.charla(seat, String(d.m || ""), d.v); return; }
  if (d.k === "d") { if (isCpu(from) && typeof d.t === "string" && this.mesa.phase !== "over") { this.mesa.evs = [{ k: "dicho", seat: seat, t: d.t.slice(0, 120) }]; this.push(); } return; }
  if (d.k !== "a" || this.paused) return;
  var m = this.mesa, before = !/^compu\d*$/.test(from) && root.Aprende ? observe(m, seat, d.a) : null;
  var r = m.act(seat, d.a); if (!r.ok) { this.api.send(from, { k: "bad" }); return; }
  if (before) before.forEach(function (o) { root.Aprende.obs("truco", o[0], o[1]); });
  if (m.phase === "over" && root.Aprende) root.Aprende.flush("truco");
  var self = this; this.push();
  if (m.phase === "between") { var h = this.mesa.hid; this.api.timer(function () { if (self.mesa.hid === h && !self.paused && self.mesa.next()) self.push(); else if (self.mesa.hid === h) self.wait = true; }, m.summary && m.summary.reveal ? 4800 : 3800); }
};
Host.prototype.onLeave = function (u) {
  var self = this, m = this.mesa; if (!m || m.phase === "over") return;
  this.paused = u; this.push();
  this.api.timer(function () { if (self.paused !== u) return; m.forfeit(self.seats.indexOf(u) % 2); self.paused = null; self.push(); }, 60000);
};
Host.prototype.onRejoin = function (u) {
  var m = this.mesa; if (this.paused === u) this.paused = null;
  if (m && m.phase === "between" && this.wait) { this.wait = false; m.next(); }
  this.push();
};


/* ═════════ Compu ═════════ */
var BEAT = (function () { var d = deck(), m = {}; d.forEach(function (c) { var r = rank(c), lo = 0; d.forEach(function (x) { if (rank(x) < r) lo++; }); m[c] = lo / 39; }); return m; })();
/* Compus con personalidad: cada una juega distinto y habla en la mesa.
   chamuyero: miente mucho y le encanta el farol · picante: sube todo, retruca con poco · zorro: se calla las buenas y te lee · cauteloso: juega seguro */
var TIPOS = {
  chamuyero: { miente: 1.9, envLie: 0.3, callBluff: 0.3, raise: 1.05, calla: 0.1, mazo: 0.6, habla: 0.6, hola: "Hoy vengo cargado, avisados están 😏" },
  picante: { miente: 1.2, envLie: 0.16, callBluff: 0.24, raise: 1.6, calla: 0.05, mazo: 0.3, habla: 0.55, hola: "¡Juguemos el bueno!" },
  zorro: { miente: 0.95, envLie: 0.12, callBluff: 0.2, raise: 1.0, calla: 0.45, mazo: 0.8, habla: 0.35, hola: "A ver qué traés…" },
  cauteloso: { miente: 0.45, envLie: 0.05, callBluff: 0.09, raise: 0.7, calla: 0.15, mazo: 1.3, habla: 0.3, hola: "Tranqui, de a poco." },
  picara: { miente: 1.5, envLie: 0.28, callBluff: 0.2, raise: 1.1, calla: 0.3, mazo: 0.6, habla: 0.6, hola: "Vení, que te enseño." },       // dulce y tramposa: miente en el envido sobre todo
  aguantador: { miente: 0.7, envLie: 0.08, callBluff: 0.5, raise: 0.9, calla: 0.1, mazo: 0.15, habla: 0.5, hola: "Pasá, que hay truco." },  // quiere casi todo, nunca se va al mazo
  normal: { miente: 0.9, envLie: 0.1, callBluff: 0.18, raise: 1.0, calla: 0.2, mazo: 0.9, habla: 0.4, hola: "Buenas." },                     // juega como se debe
  poker: { miente: 1.15, envLie: 0.14, callBluff: 0.22, raise: 1.0, calla: 0.5, mazo: 0.8, habla: 0.25, hola: "Hola." }                     // no muestra nada, se calla las buenas
};
var FRASES = {
  truco: ["Ahí va el truco, a ver quién aguanta.", "¡Truco! Juguemos el bueno.", "Truco… ¿te la bancás?"], retruco: ["¡Quiero retruco! Esto se pone lindo.", "Retruco, vamos a ver.", "¡Quiero retruco!"],
  vale4: ["¡Quiero vale cuatro!", "Vale cuatro, si te animás."], envido: ["¡Envido! Con estas me animo.", "Envido, para arrancar.", "Envido."],
  real: ["Real envido, para que no se duerman."], falta: ["Falta envido, ¿te achicás?", "Falta envido y a cobrar."],
  quiero: ["¡Quiero! A jugar.", "Quiero, a ver si es cierto.", "Quiero, eso me huele a mentira."], noquiero: ["No quiero, esta la dejo pasar.", "Paso, la próxima es mía.", "No quiero."],
  winBluff: ["Mentira, no tenía nada 😏", "El truco es de mentirosos 😎", "Con esto ganamos… y no tenía ni una."], win: ["¡Vamos!", "Esa salió bien.", "Qué manera de ligar."],
  lose: ["Bien jugado.", "Esa fue tuya.", "No veo una, pero ya va a venir."], mazo: ["Me voy al mazo, no veo una."], senaVista: ["¡Te vi la seña!", "Esa seña la vi, eh."], pillado: ["Te la vi venir 😉", "Sabía que era mentira."]
};
function Bot(api) {
  var dif = (api.opts || {}).dif || "normal", R = Math.random; this.dif = dif;
  this.cfg = dif === "facil" ? { bluff: 0.2, noise: 0.3, rndCard: 0.45, env: 4, read: 0, qt: 0.36 } : dif === "dificil" ? { bluff: 0.16, noise: 0, rndCard: 0, env: 0, qt: 0.52, envTh: 27, read: 1, mc: 220, mcNoise: 0.01 } : { bluff: 0.14, noise: 0.12, rndCard: 0.04, env: 1, read: 0.35, mc: 70, mcNoise: 0.06 };
  var ks = Object.keys(TIPOS); this.tipo = ks[Math.floor(R() * ks.length)]; this.T = TIPOS[this.tipo];
  this.pers = { miente: this.T.miente * (0.8 + R() * 0.4), calla: this.T.calla, envido: 0.8 + R() * 0.5, salida: R() };
  // lo que va aprendiendo del rival: si se achica, si acepta todo, si miente cuando canta
  this.rv = { trucoCall: 0, trucoFold: 0, envCall: 0, envFold: 0, rCalls: 0, rBluffs: 0 };
  var A = root.Aprende, PW = A ? A.peso(dif) : 0;
  if (A && PW > 0) {                                    // arranca sabiendo cómo juega la gente (y vos en especial): se suma como partidas ya vistas
    var N0 = 8 * PW, hb = A.rate("truco", "tcall_bluff", 0.25), el = A.rate("truco", "ecall_lie", 0.2), st = A.rate("truco", "p1_top", 0.35);
    this.rv.trucoCall = N0; this.rv.trucoFold = N0 * A.rate("truco", "tans_fold", 0.33);
    this.rv.envCall = N0; this.rv.envFold = N0 * A.rate("truco", "eans_fold", 0.33);
    this.rv.rCalls = N0; this.rv.rBluffs = N0 * hb;
    // y se parece a la gente: miente parecido a como mienten las personas (sin pasarse)
    var mix = function (k) { return 1 + (k - 1) * PW; };
    this.cfg.bluff *= mix(Math.max(0.65, Math.min(1.5, hb / 0.25))); this.envLieK = mix(Math.max(0.6, Math.min(1.6, el / 0.2))); this.humanTop = 0.35 + (st - 0.35) * PW;
  } this.lastPend = null; this.lastHid = -1; this.rivCalled = false; this.prevTricks = null;
  this.api = api; this.me = api.seats.indexOf(api.me); this.n = api.seats.length; this.team = this.me % 2; this.key = ""; this.hid = -1; this.orig = null; this.bluff = false; this.lastSay = 0; this.greeted = false;
}
/* el personaje elegido define cómo juega (mentiroso, pícaro, aguantador…) y qué dice */
Bot.prototype.setPj = function (id) {
  var P = root.Personajes && root.Personajes.get(id); this.pjId = id; if (!P) return;
  var T = TIPOS[P.tipo] || this.T; this.tipo = P.tipo; this.T = Object.assign({}, T, P.raise ? { raise: P.raise } : {}); this.F = P.frases;
  this.pers.miente = this.T.miente * (0.9 + Math.random() * 0.2); this.pers.calla = this.T.calla;
};
/* señas: la compu le avisa a su compañero qué tiene (y a veces lo ve un rival) */
var SENA_VAL = { "1e": 0.14, "1b": 0.12, "7e": 0.1, "7o": 0.08, "3": 0.06, "2": 0.04, "1f": 0.02, env: 0, flor: 0, nada: -0.08 };
Bot.prototype.hacerSenas = function (hand) {
  var p = this.dif === "facil" ? 0.4 : this.dif === "dificil" ? 0.85 : 0.7; if (Math.random() > p) return;
  var has = function (c) { return hand.indexOf(c) > -1; }, num = function (n) { return hand.some(function (c) { return +c.slice(0, -1) === n; }); }, out = [];
  out.push(has("1e") ? "1e" : has("1b") ? "1b" : has("7e") ? "7e" : has("7o") ? "7o" : num(3) ? "3" : num(2) ? "2" : has("1c") || has("1o") ? "1f" : "nada");
  if (envido(hand) >= 28) out.push(florVal(hand) ? "flor" : "env");
  var api = this.api; out.forEach(function (s, i) { api.act({ k: "sena", s: s }, 900 + i * 1400 + Math.random() * 900); });
};
Bot.prototype.leerCharla = function (d) {
  var me = this.me, self = this, api = this.api; this.charlaSeen = this.charlaSeen || {};
  (d.charla || []).forEach(function (x) {
    if (self.charlaSeen[x.n] || x.seat === me) return; self.charlaSeen[x.n] = 1;
    if ((x.seat + 2) % 4 !== me) return;                                  // solo le hace caso a su compañero
    var R = function (m, v) { api.act({ k: "chat", m: m, v: v }, 900 + Math.random() * 700); };
    if (x.m === "q_tanto") { var e = envido(self.orig || d.hand); if (e >= 27) R("a_tanto", e); else R("a_poco"); }
    else if (x.m === "q_truco") { var P = 0.5; try { P = self.winProb(d); } catch (er) {} R(P >= 0.62 ? "a_buenas" : P >= 0.4 ? "a_algo" : "a_nada"); }
    else if (x.m === "c_canta") { self.orden = "canta"; R("a_dale"); }
    else if (x.m === "c_calla") { self.orden = "calla"; R("a_dale"); }
    else if (x.m === "c_alta") { self.cartaOrden = "alta"; R("a_dale"); }
    else if (x.m === "c_baja" || x.m === "c_veni") { self.cartaOrden = "baja"; R("a_dale"); }
    else if (x.m === "c_entendes") R("a_si");
  });
};
Bot.prototype.leerSenas = function (d) {
  var me = this.me, t = this.team, self = this;
  (d.sena || []).forEach(function (x) {
    if (self.senaSeen[x.n] || x.seat === me) return; self.senaSeen[x.n] = 1; var v = SENA_VAL[x.s] || 0;
    if (x.seat % 2 === t) self.senaMate = Math.max(-0.08, Math.min(0.18, self.senaMate + v));
    else { self.senaRiv = Math.max(-0.08, Math.min(0.18, self.senaRiv + v)); if (!self.vioDijo && Math.random() < 0.7) { self.vioDijo = true; self.say("senaVista", true); } }
  });
};
Bot.prototype.say = function (k, force) {             // charla de mesa (con moderación)
  var now = Date.now(), L = (this.F && this.F[k]) || FRASES[k] || [k];
  if (!force && (now - this.lastSay < 3500 || Math.random() > this.T.habla)) return;
  this.lastSay = now;
  // al azar pero sin repetir: usa todas las frases antes de volver a empezar y nunca la misma dos veces seguidas
  var B = this.bolsa || (this.bolsa = {}), b = B[k] || (B[k] = { q: [], last: -1 });
  if (!b.q.length) { for (var i = 0; i < L.length; i++) if (i !== b.last || L.length === 1) b.q.push(i); for (var j = b.q.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), x = b.q[j]; b.q[j] = b.q[r]; b.q[r] = x; } }
  b.last = b.q.pop(); var t = L[b.last];
  if (this.F || !this.api.say) this.api.act({ k: "d", t: t }, 300); else this.api.say(t);
};
Bot.prototype.learn = function (d) {                 // mira cómo contesta el rival y si mentía cuando cantaba
  var t = this.team, lp = this.lastPend, self = this, ek = d.hid + JSON.stringify(d.evs || []);
  if (ek !== this.lastEv) (d.evs || []).forEach(function (e) {
    if (e.k === "say" && lp && lp.caller === t && e.seat % 2 !== t) { var no = /^no quiero/i.test(e.t), si = /^quiero/i.test(e.t);
      if (no || si) { var k = lp.type === "truco" ? "truco" : "env"; self.rv[k + "Call"]++; if (no) self.rv[k + "Fold"]++; } }
    if (e.k === "hand") self.onHand(e);
  });
  if (d.pend && d.pend.type === "truco" && d.pend.caller !== t) this.rivCalled = true;
  if (d.hid !== this.lastHid && this.prevTricks && this.rivCalled) {          // terminó una mano en la que el rival cantó truco: ¿qué cartas mostró?
    var best = -1; this.prevTricks.forEach(function (tr) { tr.cards.forEach(function (x) { if (x.s % 2 !== t) best = Math.max(best, rank(x.c)); }); });
    if (best >= 0) { this.rv.rCalls++; if (best < 9) this.rv.rBluffs++; }
  }
  if (d.hid !== this.lastHid) this.rivCalled = false;
  this.prevTricks = d.tricks; this.lastEv = ek; this.lastPend = d.pend ? { type: d.pend.type, caller: d.pend.caller } : null; this.lastHid = d.hid;
};
Bot.prototype.onHand = function (e) {
  if (e.w === this.team) { if (this.bluffUsed) this.say("winBluff", Math.random() < 0.5); else if (e.pts >= 2) this.say("win"); }
  else if (e.pts >= 2) this.say("lose");
  this.bluffUsed = false;
};
Bot.prototype.rivBluffRate = function () { return (this.rv.rBluffs + 0.5) / (this.rv.rCalls + 2); };
Bot.prototype.foldRate = function (k) { var c = this.rv[k + "Call"], f = this.rv[k + "Fold"]; return (f + 1) / (c + 3); };   // arranca en 1/3 y se va ajustando
Bot.prototype.winProb = function (d) {
  var t = this.team, mine = 0, his = 0, i;
  d.res.forEach(function (r) { if (r === t) mine++; else if (r !== "p") his++; });
  if (d.res.length && d.res[0] === "p") { mine += 0.5; his += 0.5; }
  var opp = this.n / 2, partner = this.n > 2;
  var seen = {}; if (this.dif === "dificil") { (this.orig || []).forEach(function (c) { seen[c] = 1; }); d.tricks.forEach(function (t) { t.cards.forEach(function (x) { seen[x.c] = 1; }); }); d.cur.forEach(function (x) { seen[x.c] = 1; }); }
  var unseen = deck().filter(function (c) { return !seen[c]; });
  var beat = function (c) { if (self.dif !== "dificil") return BEAT[c]; var r = rank(c), lo = 0; unseen.forEach(function (x) { if (rank(x) < r) lo++; }); return unseen.length ? lo / unseen.length : 1; }, self = this;
  var qs = d.hand.map(function (c) { var b = Math.pow(beat(c), opp); return partner ? 1 - (1 - b) * 0.6 : b; }).sort(function (a, b) { return b - a; });
  // el truco de esta baza ya en juego cuenta con lo que hay en la mesa
  var need = Math.max(0, Math.ceil(2 - mine)), lose = Math.max(0, Math.ceil(2 - his));
  if (need === 0) return 1; if (lose === 0) return 0;
  function f(k, w, l) { if (w >= need) return 1; if (l >= lose) return 0; if (k >= qs.length) return 0.4; return qs[k] * f(k + 1, w + 1, l) + (1 - qs[k]) * f(k + 1, w, l + 1); }
  return f(0, 0, 0);
};
/* Elegir carta "pensando": para cada carta posible simula muchas manos con las cartas que el rival puede tener
   y se queda con la que más gana, sin quemar las bravas cuando no hace falta (guardarlas vale para el truco). */
function simPlay(hand, cur, res, lead, isMe, R) {               // política razonable para las bazas que faltan (yo y el rival)
  var h = hand.slice().sort(function (a, b) { return rank(a) - rank(b); });
  if (!cur.length) {
    if (!res.length) { var x = R(); return x < 0.55 ? h[Math.min(1, h.length - 1)] : x < 0.8 ? h[0] : h[h.length - 1]; }
    var won = res.some(function (r) { return r === (isMe ? 0 : 1); }); return won || h.length === 1 ? h[h.length - 1] : h[0];
  }
  var best = rank(cur[0].c);
  for (var i = 0; i < h.length; i++) if (rank(h[i]) > best) return h[i];
  for (i = 0; i < h.length; i++) if (rank(h[i]) === best && res.length && res[0] === (isMe ? 0 : 1)) return h[i];
  return h[0];
}
function simHand(my, opp, cur, res, iLead, manoMe, firstCard, R) {
  // equipos en la simulación: 0 = yo, 1 = rival
  my = my.slice(); opp = opp.slice(); res = res.slice(); cur = cur.slice();
  var turnMe = cur.length ? true : iLead, played = false;
  while (true) {
    while (cur.length < 2) {
      if (turnMe) { var c = !played ? firstCard : simPlay(my, cur, res, !cur.length, true, R); played = true; my.splice(my.indexOf(c), 1); cur.push({ c: c, me: 1 }); }
      else { var o = simPlay(opp, cur, res, !cur.length, false, R); opp.splice(opp.indexOf(o), 1); cur.push({ c: o, me: 0 }); }
      turnMe = !turnMe;
    }
    var a = rank(cur[0].c), b = rank(cur[1].c), w = a === b ? "p" : (a > b ? cur[0].me : cur[1].me) ? 0 : 1;
    res.push(w); var hw = handWinner(res, manoMe ? 0 : 1); if (hw !== null) return hw === 0 ? 1 : 0;
    turnMe = w === "p" ? manoMe : w === 0; cur = [];
    if (!my.length && !opp.length) return manoMe ? 1 : 0;
  }
}
Bot.prototype.thinkCard = function (d, N) {
  var t = this.team, me = this.me, seen = {}, R = Math.random;
  (this.orig || d.hand).forEach(function (c) { seen[c] = 1; }); d.tricks.forEach(function (tr) { tr.cards.forEach(function (x) { seen[x.c] = 1; }); }); d.cur.forEach(function (x) { seen[x.c] = 1; });
  var unseen = deck().filter(function (c) { return !seen[c]; }), oppPlayed = 0;
  d.tricks.forEach(function (tr) { tr.cards.forEach(function (x) { if (x.s % 2 !== t) oppPlayed++; }); }); d.cur.forEach(function (x) { if (x.s % 2 !== t) oppPlayed++; });
  var oppN = Math.max(0, 3 - oppPlayed), res = d.res.map(function (r) { return r === "p" ? "p" : r === t ? 0 : 1; }), manoMe = d.mano % 2 === t;
  var cur = d.cur.map(function (x) { return { c: x.c, me: x.s % 2 === t ? 1 : 0 }; }), iLead = !d.cur.length;
  var hs = d.hand.slice().sort(function (a, b) { return rank(a) - rank(b); }), top = rank(hs[hs.length - 1]), first = d.res.length === 0;
  var best = null, bestS = -9, self = this;
  hs.forEach(function (c) {
    var win = 0; for (var k = 0; k < N; k++) { var pool = unseen.slice(), opp = []; for (var j = 0; j < oppN && pool.length; j++) opp.push(pool.splice(Math.floor(R() * pool.length), 1)[0]); win += simHand(d.hand, opp, cur, res, iLead, manoMe, c, R); }
    var sc = win / N, r = rank(c);
    // guardar la brava: mostrarla en primera regala información y te deja sin con qué cantar después
    var hk = self.humanTop == null ? 1 : Math.max(0.6, Math.min(1.3, 1.3 - self.humanTop));   // si la gente casi nunca sale con la brava, la compu tampoco
    if (first && hs.length === 3 && r === top && r >= 9) sc -= (0.07 + (r >= 12 ? 0.04 : 0)) * hk;
    if (first && iLead && r >= 12) sc -= 0.05;
    sc += (R() - 0.5) * self.cfg.mcNoise;
    if (sc > bestS) { bestS = sc; best = c; }
  });
  return best;
};
Bot.prototype.pickCard = function (d) {
  var h = d.hand.slice().sort(function (a, b) { return rank(a) - rank(b); }), t = this.team, self = this;
  if (h.length === 1) return h[0];
  if (this.n === 2 && this.cfg.mc) return this.thinkCard(d, this.cfg.mc);
  if (!d.cur.length) {                                             // salgo yo
    if (d.res.length === 0) {
      if (h.length < 3) return h[h.length - 1];
      var sal = (this.pers ? this.pers.salida : 0.5) + (Math.random() - 0.5) * 0.6;
      if (rank(h[2]) >= 12 && sal < 0.3) return h[0];                  // con el ancho guardado, se hace el chico
      if (sal > 0.8 && rank(h[2]) >= 10) return h[2];                    // asegura la primera con la más alta
      return h[1];
    }
    var wonAny = d.res.some(function (r) { return r === t; });
    return wonAny || h.length === 2 ? h[h.length - 1] : h[0];
  }
  var best = -1, bestTeam = -1;
  d.cur.forEach(function (x) { var r = rank(x.c); if (r > best) { best = r; bestTeam = x.s % 2; } else if (r === best && x.s % 2 !== bestTeam) bestTeam = -1; });
  var last = d.cur.length === this.n - 1;
  if (bestTeam === t && (last || best >= 10)) return h[0];          // gana mi compañero: tiro la más baja
  var partnerLeft = !last && this.n > 2 && d.cur.length < this.n - 2;
  for (var i = 0; i < h.length; i++) if (rank(h[i]) > best) { if (d.res.length === 0 && partnerLeft && rank(h[i]) >= 11 && best <= 7 && i === h.length - 1) return h[0]; return h[i]; }   // la más baja que gane (en primera, si atrás viene el compañero, no quema la brava)
  for (i = 0; i < h.length; i++) if (rank(h[i]) === best && d.res.length && d.res[0] === t) return h[i];   // parda que me sirve
  return h[0];
};
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.phase !== "play" || d.paused || d.over) return;
  this.learn(d);
  if (d.pj && d.pj[this.me] && d.pj[this.me] !== this.pjId) this.setPj(d.pj[this.me]);
  if (!this.greeted) { this.greeted = true; if (Math.random() < 0.8) { var self0 = this; setTimeout(function () { self0.say("hola", true); }, 1200 + this.me * 900); } }
  if (d.hid !== this.hid) { this.hid = d.hid; this.orig = d.hand.slice();
    var fr = this.cfg.read ? this.foldRate("truco") : 0.33, adj = 1 + this.cfg.read * (fr - 0.33) * 2.4;   // si el rival se achica, miente más; si acepta todo, casi nunca
    this.bluff = Math.random() < Math.max(0.03, Math.min(0.6, this.cfg.bluff * this.pers.miente * adj)); this.trap = false; this.bluffUsed = false;
    this.senaMate = 0; this.senaRiv = 0; this.senaSeen = {}; this.vioDijo = false; this.orden = null; this.cartaOrden = null; this.charlaSeen = this.charlaSeen || {};
    if (this.n === 4) this.hacerSenas(d.hand); }
  this.leerSenas(d); this.leerCharla(d);
  var av = d.av, p = d.pend, me = this.me, n = this.n, t = this.team, self = this, T = this.T;
  var mustAnswer = p && p.caller !== t && (p.resp != null && p.resp >= 0 ? p.resp === me : (p.seat + 1) % n === me);  // contesta el que le toca: el de la derecha, o el que cantó lo que le subieron
  var myTurn = !p && d.turn === me && av.play;
  if (!mustAnswer && !myTurn) return;
  var key = JSON.stringify([d.hid, d.res, d.cur.length, p, d.lvl, d.hand.length, d.hold, av, d.score]); if (key === this.key) return; this.key = key;
  var api = this.api, env = envido(this.orig) + (this.cfg.env ? Math.round((Math.random() - 0.5) * 2 * this.cfg.env) : 0), P = Math.max(0, Math.min(1, this.winProb(d) + (Math.random() - 0.5) * 2 * this.cfg.noise + this.senaMate - this.senaRiv)), R = Math.random();
  var my = d.score[t], op = d.score[1 - t], target = d.target, rd = this.cfg.read;
  // ¿el rival mostró debilidad en esta baza? (tiró una baja)
  var rivLow = d.cur.some(function (x) { return x.s % 2 !== t && rank(x.c) <= 4; }), rivHigh = d.cur.some(function (x) { return x.s % 2 !== t && rank(x.c) >= 11; });
  function A(a, ms) { api.act({ k: "a", a: a }, ms); }
  function has(x) { return av.env.indexOf(x) > -1; }
  if (mustAnswer && p.type === "envido") {
    var last = p.chain[p.chain.length - 1], stake = p.chain.length;
    if (last === "falta") { A({ k: env >= 31 || (env >= 28 && op >= target - 5) || target - op <= 2 || (env >= 26 && R < T.callBluff * 0.6) ? "quiero" : "noquiero" }); return; }
    if (env >= 31 && R < 0.6 && (has("real") || has("falta"))) { A({ k: "envido", t: has("real") ? "real" : "falta" }); return; }
    if (env >= 29 && stake === 1 && has("envido") && R < 0.35 * T.raise) { A({ k: "envido", t: "envido" }); return; }
    if (env <= 23 && stake === 1 && has("real") && R < T.envLie * (this.envLieK || 1) * 0.5) { this.bluffUsed = true; A({ k: "envido", t: "real" }); return; }   // sube el envido mintiendo
    var efr2 = rd ? this.foldRate("env") : 0.33, th = (this.cfg.envTh || 26) + stake + (d.mano % 2 === t ? -1 : 0);
    A({ k: env >= th || (env >= th - 3 && R < 0.35 + T.callBluff * 0.5) ? "quiero" : "noquiero" }); return;
  }
  if (mustAnswer && p.type === "truco") {
    if (av.env.length && env >= 27) { A({ k: "envido", t: env >= 31 && has("real") ? "real" : "envido" }); return; }   // el envido va primero
    if (av.env.length && env <= 21 && R < T.envLie * (this.envLieK || 1) * 0.4) { this.bluffUsed = true; A({ k: "envido", t: "envido" }); return; }
    var callB = T.callBluff + rd * (this.rivBluffRate() - 0.25) * 0.8;                 // si viene mintiendo seguido, se la aguanta
    var raiseAt = 0.78 - (T.raise - 1) * 0.25;
    if (av.truco && (P > raiseAt || this.trap && P > 0.6 || (this.bluff && R < 0.22 * T.raise) || (P > 0.42 && R < 0.12 * (T.raise - 0.6)))) { if (P < 0.5) this.bluffUsed = true; A({ k: "truco" }); return; }
    var qt = (this.cfg.qt || 0.45) + 0.05 * (p.lvl - 2);
    var yes = P > qt || (this.bluff && P > 0.25) || (P > 0.2 && R < callB);
    if (yes && P <= qt && R < 0.4) this.say("pillado");
    A({ k: yes ? "quiero" : "noquiero" }); return;
  }
  // mi turno
  var calla = this.orden === "calla", canta = this.orden === "canta";
  if (av.env.length && !calla && canta && env >= 24 && R < 0.8) { A({ k: "envido", t: "envido" }); return; }   // el compañero le pidió que cante
  if (av.truco && d.lvl < 4 && !calla && canta && P >= 0.45 && R < 0.7) { this.orden = null; A({ k: "truco" }); return; }
  if (av.env.length && !calla) {
    if (env >= 31 && R < 0.4 * T.raise && has("real")) { A({ k: "envido", t: "real" }); return; }
    var efr = rd ? this.foldRate("env") : 0.33, nearEnd = target - op <= 6 && target - my > 6;
    if (env >= 33 && this.pers.calla > 0.2 && R < 0.35) { /* se calla el envido alto para que el rival cante y subirle */ }
    else if (env >= 28 || (env >= 25 && R < 0.3 * this.pers.envido)) { A({ k: "envido", t: "envido" }); return; }
    else if (env < 22 && R < T.envLie * (this.envLieK || 1) * (this.bluff ? 1.4 : 0.7) + rd * Math.max(0, efr - 0.4) * 0.6) { this.bluffUsed = true; A({ k: "envido", t: nearEnd && has("falta") && R < 0.3 ? "falta" : "envido" }); return; }   // envido mentido
  }
  if (av.truco && d.lvl < 4 && !calla) {
    var tw = this.cfg.tw || 0, want = (av.truco === 2 ? 0.66 : av.truco === 3 ? 0.78 : 0.88) + tw - (T.raise - 1) * 0.12;
    var tfr = rd ? this.foldRate("truco") : 0.33, lie = 0.18 * this.pers.miente + rd * Math.max(0, tfr - 0.33) + (rivLow ? 0.15 : 0) - (rivHigh ? 0.15 : 0);
    if (P >= 0.9 && d.res.length === 0 && av.truco === 2 && R < this.pers.calla) this.trap = true;   // con mano bárbara se la guarda: espera que el rival cante para retrucar
    if (this.trap && d.res.length === 0 && P >= 0.6) { /* callado */ }
    else if (P >= want && R < 0.75) { A({ k: "truco" }); return; }
    else if (this.bluff && (d.res.length >= 1 || rivLow) && R < lie) { this.bluffUsed = true; A({ k: "truco" }); return; }   // farol: canta sin tener
  }
  if (d.lvl >= 3 && P < 0.08 * T.mazo && d.cur.length === 0) { A({ k: "mazo" }); return; }
  var card = Math.random() < this.cfg.rndCard ? d.hand[Math.floor(Math.random() * d.hand.length)] : this.pickCard(d);
  if (this.cartaOrden && d.hand.length) { var hs = d.hand.slice().sort(function (a, b) { return rank(a) - rank(b); }); card = this.cartaOrden === "alta" ? hs[hs.length - 1] : hs[0]; this.cartaOrden = null; }   // le hace caso al compañero
  A({ k: "play", c: card }, 700 + Math.random() * 700);
};
var core = { rank: rank, envido: envido, florVal: florVal, handWinner: handWinner, deck: deck, Mesa: Mesa, envNext: envNext, TRUCO: TRUCO, ENV: ENV, Bot: Bot };
if (typeof module !== "undefined" && module.exports) { core.Host = Host; module.exports = core; }
root.__trucoCore = core; root.__trucoHost = Host; root.__trucoBot = Bot;
})(typeof window !== "undefined" ? window : globalThis);
/* Parte B: vista del Truco */
(function () {
"use strict";
var C = window.__trucoCore, Host = window.__trucoHost;

var PJ = window.Personajes;
function hashN(x) { var h = 0; x = String(x); for (var i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0; return Math.abs(h); }
/* qué cantó (para elegir la frase del personaje) */
function cantoKey(t) {
  t = String(t || "").toLowerCase();
  if (/vale cuatro/.test(t)) return "vale4"; if (/retruco/.test(t)) return "retruco"; if (/truco/.test(t)) return "truco";
  if (/falta/.test(t)) return "falta"; if (/real/.test(t)) return "real"; if (/envido/.test(t)) return "envido";
  if (/no quiero/.test(t)) return "noquiero"; if (/quiero/.test(t)) return "quiero"; if (/mazo/.test(t)) return "mazo"; if (/flor/.test(t)) return "flor";
  return null;
}
/* pizarrón con palitos de a cinco (el cuadrado con la diagonal), como se anota el truco de verdad */
function palitos(n, x0, y0, seed) {
  var out = "", r = function (k) { var v = Math.sin((seed + k) * 12.9898) * 43758.5453; return (v - Math.floor(v) - 0.5) * 2.2; };
  for (var g = 0; g * 5 < n; g++) {
    var k = Math.min(5, n - g * 5), gx = x0 + (g % 3) * 30, gy = y0 + Math.floor(g / 3) * 34, S = 20, ps = [[gx, gy, gx, gy + S], [gx, gy + S, gx + S, gy + S], [gx + S, gy + S, gx + S, gy], [gx + S, gy, gx, gy], [gx, gy, gx + S, gy + S]];
    for (var j = 0; j < k; j++) { var q = ps[j]; out += '<path d="M' + (q[0] + r(g * 9 + j)) + " " + (q[1] + r(g * 9 + j + 3)) + " L" + (q[2] + r(g * 9 + j + 5)) + " " + (q[3] + r(g * 9 + j + 7)) + '"/>'; }
  }
  return out;
}
/* señas del truco: qué cara significa qué (las hace el personaje en la mesa) */
var SENAS = [["1e", "Ancho de espada", "Levantar las cejas", "🤨"], ["1b", "Ancho de basto", "Guiñar un ojo", "😉"], ["7e", "Siete de espada", "Torcer la boca a la derecha", "😏"], ["7o", "Siete de oro", "Torcer la boca a la izquierda", "😼"],
  ["3", "Un tres", "Morderse el labio", "😬"], ["2", "Un dos", "Tirar un besito", "😘"], ["1f", "Ancho falso (de copa u oro)", "Abrir la boca", "😮"], ["env", "Tengo envido", "Ladear la cabeza", "🙃"], ["flor", "Tengo flor", "Inflar los cachetes", "🐡"], ["nada", "No tengo nada", "Cerrar los ojos", "😑"]];
var SENA_BY = {}; SENAS.forEach(function (x) { SENA_BY[x[0]] = x; });
var cardSvg = window.SpanishCards.svg, BACK = window.SpanishCards.back, cname = window.SpanishCards.name; window.SpanishCards.preload();

/* ── Vista ── */
function View(root, api) {
  var el = api.el, self = this, n = api.seats.length; this.api = api; this.n = n; this.last = null; this.seatsEl = []; this.timers = [];
  this.mySeat = api.seats.indexOf(api.me); this.ov = null; this.seenHid = 0;
  var w = el("div", "g-wrap tr"); w.style.position = "relative";
  // mientras alguien está hablando no se puede cantar ni tirar: primero se escucha, después se juega (así no se apilan los cantos)
  this.w = w; this.hablaOn = false;
  this.vozIv = setInterval(function () { var o = !!(PJ && PJ.ocupado && PJ.ocupado()); if (o !== self.hablaOn) { self.hablaOn = o; w.classList.toggle("tr-habla", o); } }, 120);
  this.score = el("div", "tr-score"); this.rows = [0, 1].map(function (t) {
    var r = el("div", "tr-sc"), lab = el("div", "tr-lab"), bar = el("div", "tr-bar"), fill = el("i"), val = el("b", "tr-val", "0");
    bar.appendChild(fill); r.appendChild(lab); r.appendChild(bar); r.appendChild(val); self.score.appendChild(r); return { r: r, lab: lab, fill: fill, val: val };
  });
  this.chips = el("div", "tr-chips"); this.score.appendChild(this.chips);
  this.scene = el("div", "tr-scene n" + n); this.chars = el("div", "tr-chars"); this.scene.appendChild(this.chars); this.vivos = [];
  if (n === 2) { this.board = el("div", "tr-pizarra"); this.board.setAttribute("aria-hidden", "true"); this.scene.appendChild(this.board); }
  this.lamp = el("div", "tr-lamp"); this.lamp.setAttribute("aria-hidden", "true"); this.scene.appendChild(this.lamp);
  this.table = el("div", "tr-table n" + n); this.scene.appendChild(this.table);
  var names = ["b", "r", "t", "l"];
  for (var s = 0; s < n; s++) (function (s) {
    var rel = (s - self.mySeat + n) % n, pos = n === 2 ? (rel === 0 ? "b" : "t") : names[rel];
    var chip = el("div", "tr-seat p-" + pos), top = el("div", "tr-who"), nm = el("span", "nm", "@" + api.seats[s]), mano = el("em", "tr-mano", "mano");
    top.appendChild(api.avatar(api.seats[s])); top.appendChild(nm); top.appendChild(mano);
    var backs = el("div", "tr-backs"), bub = el("div", "tr-bub"); bub.setAttribute("aria-hidden", "true"); chip.appendChild(top); if (pos !== "b") chip.appendChild(backs); chip.appendChild(bub);
    var pl = el("div", "tr-played p-" + pos); self.table.appendChild(chip); self.table.appendChild(pl);
    self.seatsEl[s] = { chip: chip, mano: mano, backs: backs, bub: bub, pl: pl, pos: pos, nm: nm, av: top.firstChild };
  })(s);
  this.banner = el("div", "tr-banner on-hidden"); this.banner.setAttribute("role", "status"); this.table.appendChild(this.banner);
  this.lvlEl = el("div", "tr-lvl on-hidden"); this.table.appendChild(this.lvlEl);
  this.hand = el("div", "tr-hand"); this.hand.setAttribute("aria-label", "Tus cartas");
  this.status = el("div", "g-status tr-status"); this.status.setAttribute("aria-live", "polite");
  this.act = el("div", "tr-act");
  if (n === 4) {                                   // panel de señas para tu compañero
    var sd = el("details", "tr-senas"), ss = el("summary", null, "🤫 Señas para tu compañero"), sr = el("div", "tr-srow"); sd.appendChild(ss); sd.appendChild(sr);
    SENAS.forEach(function (x) { var b = el("button", "on-btn ghost small", x[3] + " " + x[1]); b.type = "button"; b.title = x[2]; b.onclick = function () { api.act({ k: "sena", s: x[0] }); api.toast("Le hiciste la seña: " + x[2].toLowerCase() + " (" + x[1].toLowerCase() + ")"); sd.open = false; }; sr.appendChild(b); });
    this.senaBox = sd;
    var cd = el("details", "tr-senas tr-charla"), cs = el("summary", null, "🗣️ Hablale a tu compañero"), cr = el("div", "tr-srow"); cd.appendChild(cs); cd.appendChild(cr); this.charBtns = {};
    [["q_tanto", "¿Tenés tanto?"], ["q_truco", "¿Cómo venís de cartas?"], ["c_canta", "¡Cantá!"], ["c_calla", "Quedate callado"], ["c_alta", "Tirá la alta"], ["c_baja", "Tirá la baja"], ["c_veni", "Vení, vení"], ["c_entendes", "¿Entendés?"]].forEach(function (x) {
      var b = el("button", "on-btn ghost small", x[1]); b.type = "button"; b.onclick = function () { api.act({ k: "chat", m: x[0] }); }; cr.appendChild(b); self.charBtns[x[0]] = b; });
    this.charlaBox = cd;
  }
  var lg = el("details", "tr-logd"), sm = el("summary", null, "Historial de la mano"); this.logEl = el("ol", "tr-log"); lg.appendChild(sm); lg.appendChild(this.logEl);
  this.machBtn = el("button", "on-btn ghost small tr-machb", "📖 Machete"); this.machBtn.type = "button"; this.machBtn.setAttribute("aria-expanded", "false"); this.machBtn.setAttribute("aria-controls", "tr-mach");
  this.machBtn.onclick = function () { self.toggleMach(); };
  this.buildMach();
  w.appendChild(this.score); w.appendChild(this.machBtn); w.appendChild(this.scene); w.appendChild(this.hand); w.appendChild(this.status); w.appendChild(this.act); if (this.senaBox) w.appendChild(this.senaBox); if (this.charlaBox) w.appendChild(this.charlaBox); w.appendChild(lg);
  if (this.ms.open) this.toggleMach(true);
  this.w = w; root.appendChild(w);
  this.myTeam = this.mySeat % 2;
}
View.prototype.tname = function (t, long) {
  if (this.n === 4) return t === this.myTeam ? "Nosotros" : "Ellos";
  return this.nm(t) + (t === this.mySeat ? " (vos)" : "");
};
View.prototype.pjOf = function (seat) { var d = this.last; return d && d.pj ? d.pj[seat] : null; };
/* las compus se llaman como su personaje; las personas, con su usuario */
View.prototype.nm = function (seat) { var u = this.api.seats[seat], id = this.pjOf(seat), P = PJ && id && PJ.get(id); return /^compu\d*$/.test(u || "") && P ? P.nombre : "@" + u; };
/* el personaje dice algo: globo, boca que se mueve y voz propia.
   Orden: se habla de a uno. El globo aparece recién cuando ese personaje empieza a hablar y se va cuando termina,
   y en la mesa hay un solo globo a la vez (antes, en el 2 contra 2 se juntaban todos y no se leía nada).
   nivel: "keep" = canto/tantos (va en orden, nunca se pierde), true = charla con el compañero (pasa adelante), nada = charla de mesa (se descarta si hay algo más importante).
   mostrar: el texto del globo, si es distinto de lo que se dice (ej. el número del envido) */
View.prototype.decir = function (seat, t, cara, nivel, mostrar) {
  var self = this, v = this.vivos[seat], id = this.pjOf(seat), txt = mostrar || t, b = null;
  if (!nivel && this.n === 4 && PJ && PJ.ocupado && PJ.ocupado()) return;            // en el 2v2, la charla de relleno no se mete si alguien está hablando
  var start = function () { b = self.globo(seat, txt); if (v && cara) v.cara(cara, 2200); };
  var end = function () { var bb = b; self.later(function () { if (bb && bb.parentNode) bb.remove(); }, 650); };
  if (PJ && PJ.conVoz && PJ.conVoz() && id) {
    if (v) v.decir(t, true, nivel, start, end); else PJ.hablar(id, t, end, start, nivel);
    return;
  }
  // sin voces: los globos igual salen de a uno, en fila, con tiempo para leerlos
  this.bq = this.bq || []; this.bq.push({ seat: seat, t: txt, cara: cara, keep: !!nivel }); if (!nivel && this.bq.length > 2) this.bq = this.bq.filter(function (x, i) { return x.keep || i === self.bq.length - 1; });
  if (!this.bqOn) this.bqNext();
};
View.prototype.bqNext = function () {
  var self = this, x = (this.bq || []).shift(); if (!x) { this.bqOn = false; return; } this.bqOn = true;
  var bb = this.globo(x.seat, x.t), v = this.vivos[x.seat]; if (v) { v.decir(x.t, false); if (x.cara) v.cara(x.cara, 2200); }
  var ms = Math.max(1100, Math.min(2600, 700 + x.t.length * 45));
  this.later(function () { if (bb && bb.parentNode) bb.remove(); self.bqNext(); }, ms);
};
/* un solo globo en la mesa: el nuevo saca a los otros */
View.prototype.globo = function (seat, t) {
  var s = this.seatsEl[seat]; if (!s) return null;
  this.seatsEl.forEach(function (o) { if (o && o.bub) o.bub.innerHTML = ""; });
  var b = this.api.el("div", "tr-say", t); s.bub.appendChild(b);
  this.later(function () { if (b.parentNode) b.remove(); }, 9000);                 // por las dudas, nunca queda colgado
  return b;
};
/* cada personaje dice sus tantos del envido en voz alta (con su voz grabada), uno después del otro */
View.prototype.tantos = function (seat, v) {
  var id = this.pjOf(seat), t = PJ && id && PJ.tantos ? PJ.tantos(id, v) : null, txt = v === "buenas" ? "Son buenas" : String(v);
  this.decir(seat, t || txt, null, "keep", txt);
};
View.prototype.syncPj = function (d) {
  if (!PJ) return; var self = this, api = this.api, me = this.mySeat;
  var mine = PJ.mio(api.me); if (d.pj && d.pj[me] !== mine && this.sentPj !== mine) { this.sentPj = mine; api.act({ k: "pj", id: mine }); }
  var key = JSON.stringify(d.pj || []); if (key === this.pjKey) return; this.pjKey = key;
  for (var s = 0; s < this.n; s++) {
    var id = (d.pj || [])[s] || PJ.porDefecto(api.seats[s]), S = this.seatsEl[s];
    S.nm.textContent = this.nm(s);
    if (S.av) { var ic = api.el("span", "pj-mini"); ic.innerHTML = PJ.svg(id); S.chip.firstChild.replaceChild(ic, S.av); S.av = ic; }
    if (s === me) continue;
    if (this.vivos[s]) this.vivos[s].set(id); else this.vivos[s] = new PJ.Vivo(this.chars, id, { cls: "p-" + S.pos });
  }
};
View.prototype.verSenas = function (d) {
  var self = this, api = this.api; this.senaVis = this.senaVis || {};
  (d.sena || []).forEach(function (x) {
    if (self.senaVis[x.n] || x.seat === self.mySeat) return; self.senaVis[x.n] = 1; var S = SENA_BY[x.s]; if (!S) return;
    var v = self.vivos[x.seat]; if (v) { var cl = "s-" + x.s; v.el.classList.add(cl, "sena"); var g = api.el("div", "pj-gesto", S[3] + " " + S[2]); v.el.appendChild(g);
      setTimeout(function () { v.el.classList.remove(cl, "sena"); g.remove(); }, 2800); }
    self.pensar(x.pesca ? "pesca" : "mate", x.s, x.seat);
  });
};
/* lo que pensás cuando ves una seña: nube con la carta y tu personaje lo piensa en voz baja */
View.prototype.pensar = function (tipo, s, seat) {
  var api = this.api, S = SENA_BY[s]; if (!S) return; var me = this.seatsEl[this.mySeat]; if (!me) return;
  var nube = api.el("div", "tr-pienso" + (tipo === "pesca" ? " pesca" : "")), quien = tipo === "pesca" ? "¡Le pescaste la seña a " + this.nm(seat) + "!" : "Seña de tu compañero:";
  nube.appendChild(api.el("small", null, quien));
  var CARTA = { "1e": "1e", "1b": "1b", "7e": "7e", "7o": "7o" };
  if (CARTA[s]) { var im = api.el("img"); im.src = "online/cartas/" + CARTA[s] + ".webp"; im.alt = ""; nube.appendChild(im); } else nube.appendChild(api.el("span", "tr-pienso-ic", { "3": "3️⃣", "2": "2️⃣", "1f": "🃏", env: "🔢", flor: "🌸", nada: "🚫" }[s] || "❔"));
  nube.appendChild(api.el("b", null, S[1])); nube.appendChild(api.el("em", null, S[3] + " " + S[2]));
  me.chip.appendChild(nube); this.later(function () { nube.remove(); }, 3600);
  var mio = this.pjOf(this.mySeat) || (PJ && PJ.mio ? PJ.mio(api.me) : null); if (PJ && mio && PJ.pensar) PJ.hablar(mio, PJ.pensar(tipo, s), null, null, true);
};
/* charla con el compañero: el que habla lo dice con su voz y aparece en su globo */
View.prototype.verCharla = function (d) {
  var self = this, api = this.api; this.charlaVis = this.charlaVis || {};
  if (this.charBtns) { this.charBtns.q_tanto.disabled = false; this.charBtns.q_truco.disabled = false; this.charBtns.q_tanto.title = "Preguntale si tiene tanto para el envido"; this.charBtns.q_truco.title = "Preguntale cómo viene de cartas (si conviene cantar)"; }
  (d.charla || []).forEach(function (x) {
    if (self.charlaVis[x.n]) return; self.charlaVis[x.n] = 1;
    var id = self.pjOf(x.seat) || (PJ && x.seat === self.mySeat ? PJ.mio(api.me) : null); if (!PJ || !id) return;
    var t = x.m === "a_tanto" ? PJ.tantos(id, x.v) : PJ.charla(id, x.m); if (!t) return;
    if (!self.pjOf(x.seat) && self.vivos[x.seat] == null) { self.bubble(x.seat, "🤫 " + t); PJ.hablar(id, t, null, null, true); return; }
    self.decir(x.seat, t, null, true, "🤫 " + t);     // la charla con el compañero pasa adelante de la charla de mesa
  });
};
View.prototype.drawBoard = function (d) {
  if (!this.board) return; var k = d.score.join(","); if (k === this.bkey) return; this.bkey = k;
  var me = this.myTeam, a = d.score[me], b = d.score[1 - me], half = d.target / 2;
  this.board.innerHTML = '<svg viewBox="0 0 220 150"><rect x="4" y="4" width="212" height="142" rx="6" fill="#26332b" stroke="#7b5531" stroke-width="7"/><path d="M110 18 V136 M18 38 H202" stroke="rgba(255,255,255,.45)" stroke-width="2"/>' +
    '<text x="62" y="31" text-anchor="middle">' + (this.n === 4 ? "NOS" : "VOS") + '</text><text x="158" y="31" text-anchor="middle">' + (this.n === 4 ? "ELLOS" : "RIVAL") + '</text>' +
    '<g stroke="#f4f1e6" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".92">' + palitos(Math.min(a, half), 20, 46, 1) + palitos(Math.min(b, half), 116, 46, 7) + '</g>' +
    (d.target > 15 ? '<path d="M18 118 H202" stroke="rgba(255,255,255,.3)" stroke-dasharray="4 5"/><text x="62" y="138" text-anchor="middle" class="sm">' + (a > half ? "buenas " + (a - half) : "malas") + '</text><text x="158" y="138" text-anchor="middle" class="sm">' + (b > half ? "buenas " + (b - half) : "malas") + '</text>' : "") + '</svg>';
};
View.prototype.later = function (fn, ms) { var self = this, id = setTimeout(function () { var i = self.timers.indexOf(id); if (i > -1) self.timers.splice(i, 1); fn(); }, ms); this.timers.push(id); };
View.prototype.bubble = function (seat, t) { var b = this.globo(seat, t); this.later(function () { if (b && b.parentNode) b.remove(); }, 2300); };
View.prototype.showBanner = function (lines, ms) {
  var el = this.api.el, b = this.banner; b.innerHTML = ""; lines.forEach(function (l) { b.appendChild(el("div", l.c || "", l.t)); }); b.classList.remove("on-hidden");
  b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
  if (ms) { var self = this; clearTimeout(this.bt); this.bt = setTimeout(function () { b.classList.add("on-hidden"); }, ms); this.timers.push(this.bt); }
};
/* ── Machete: ventana flotante (mover, agrandar/achicar, escalar, fijar al costado) ── */
var MS_KEY = "js_truco_mach2";
View.prototype.buildMach = function () {
  var el = this.api.el, self = this, ms = { open: false, dock: "left", x: 16, y: 90, w: 300, h: 460, z: 1 };
  try { var saved = JSON.parse(localStorage.getItem(MS_KEY) || "null"); if (saved) for (var k in ms) if (saved[k] != null) ms[k] = saved[k]; } catch (e) {}
  if (window.innerWidth < 640 && ms.dock !== "free") ms.dock = "bottom";
  this.ms = ms;
  var win = el("div", "tr-mwin on-hidden"); win.id = "tr-mach"; win.setAttribute("role", "dialog"); win.setAttribute("aria-label", "Machete del truco");
  var bar = el("div", "tr-mbar"), ttl = el("span", "tr-mttl", "📖 Machete"), tools = el("span", "tr-mtools");
  var mk = function (txt, label, fn) { var b = el("button", null, txt); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.onclick = function (e) { e.stopPropagation(); fn(); }; tools.appendChild(b); return b; };
  mk("A−", "Achicar el texto", function () { self.setMs({ z: Math.max(0.7, Math.round((ms.z - 0.1) * 10) / 10) }); });
  mk("A+", "Agrandar el texto", function () { self.setMs({ z: Math.min(1.6, Math.round((ms.z + 0.1) * 10) / 10) }); });
  this.dockBtn = mk("⇤", "Fijar al costado", function () { self.setMs({ dock: ms.dock === "free" ? (window.innerWidth < 640 ? "bottom" : (ms.x > window.innerWidth / 2 ? "right" : "left")) : "free" }); });
  mk("✕", "Cerrar machete", function () { self.toggleMach(false); });
  bar.appendChild(ttl); bar.appendChild(tools);
  var body = el("div", "tr-mbody"), m = el("div", "tr-mach"); body.appendChild(m);
  this.myEnv = el("p", "tr-myenv"); m.appendChild(this.myEnv);
  var lg = el("p", "tr-mleg"); lg.appendChild(el("span", "k-mia", "Tus cartas")); lg.appendChild(el("span", "k-riv", "Las que tiró el rival")); lg.appendChild(el("span", "k-ya", "Ya jugadas por tu equipo")); m.appendChild(lg);
  var sec = function (t) { var s = el("section", "tr-msec"); s.appendChild(el("h4", null, t)); m.appendChild(s); return s; };
  var a = sec("Orden de las cartas (de mayor a menor)"), list = el("ol", "tr-rank");
  [["1e"], ["1b"], ["7e"], ["7o"], ["3o", "3c", "3e", "3b"], ["2o", "2c", "2e", "2b"], ["1c", "1o"], ["12o", "12c", "12e", "12b"], ["11o", "11c", "11e", "11b"], ["10o", "10c", "10e", "10b"], ["7c", "7b"], ["6o", "6c", "6e", "6b"], ["5o", "5c", "5e", "5b"], ["4o", "4c", "4e", "4b"]].forEach(function (g, i) {
    var li = el("li"); var cs = el("span", "tr-mc"); g.forEach(function (c) { var x = el("span", "tr-mini"); x.innerHTML = cardSvg(c); x.title = cname(c); x.setAttribute("data-c", c); cs.appendChild(x); }); li.appendChild(cs);
    li.appendChild(el("span", "tr-ml", i < 4 ? ["Ancho de espada", "Ancho de basto", "Siete de espada", "Siete de oro"][i] : g.length === 4 ? "Todos los " + parseInt(g[0], 10) : g.map(cname).join(" y "))); list.appendChild(li);
  });
  a.appendChild(list);
  var c = sec("Cuánto vale cada canto"), tb = el("table", "tr-mt");
  [["Canto", "Si quieren", "Si no"], ["Envido", "2", "1"], ["Envido + Envido", "4", "2"], ["Real envido", "3", "1"], ["Envido + Real envido", "5", "2"], ["Falta envido", "Lo que le falta al que va ganando", "1 o lo de antes"], ["Truco", "2", "1"], ["Retruco", "3", "2"], ["Vale cuatro", "4", "3"], ["Flor (si se juega)", "3 (6 si hay dos)", "—"]].forEach(function (r, k) { var tr = el("tr"); r.forEach(function (x) { tr.appendChild(el(k ? "td" : "th", null, x)); }); tb.appendChild(tr); });
  c.appendChild(tb);
  var sg = sec("Señas (en 2 contra 2)"), st = el("table", "tr-mt"); var hr = el("tr"); ["Seña", "Qué quiere decir"].forEach(function (h) { hr.appendChild(el("th", null, h)); }); st.appendChild(hr);
  SENAS.forEach(function (x) { var tr = el("tr"); tr.appendChild(el("td", null, x[3] + " " + x[2])); tr.appendChild(el("td", null, x[1])); st.appendChild(tr); }); sg.appendChild(st);
  sg.appendChild(el("p", null, "Se le hacen al compañero para que sepa qué tenés. Ojo: si un rival está mirando justo, también la ve. En la mesa, tocá «Señas» y elegí la que querés hacer."));
  c.appendChild(el("p", null, "El envido se canta solo en la primera baza (y puede ir arriba de un truco). El envido lo cuenta el juego solo. Quien acepta un truco es quien puede subirlo. Parda: si se empata una baza, define la otra; si se empata todo, gana el mano."));
  win.appendChild(bar); win.appendChild(body); document.body.appendChild(win);
  this.mwin = win; this.mbody = body; this.mcont = m;
  // arrastrar desde la barra
  var drag = null;
  bar.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return; e.preventDefault();
    var r = win.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
    if (ms.dock !== "free") { ms.dock = "free"; ms.x = r.left; ms.y = r.top; self.applyMs(); r = win.getBoundingClientRect(); drag.dx = Math.min(drag.dx, r.width - 40); drag.dy = Math.min(drag.dy, 30); }
    try { bar.setPointerCapture(e.pointerId); } catch (x) {} win.classList.add("drag");
  });
  bar.addEventListener("pointermove", function (e) { if (!drag || e.pointerId !== drag.id) return; ms.x = e.clientX - drag.dx; ms.y = e.clientY - drag.dy; self.applyMs(); });
  var end = function () { if (!drag) return; drag = null; win.classList.remove("drag"); self.saveMs(); };
  bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  // agrandar/achicar desde la esquina (se guarda el tamaño)
  var grip = el("span", "tr-mgrip"); grip.setAttribute("aria-hidden", "true"); win.appendChild(grip);
  var rs = null;
  grip.addEventListener("pointerdown", function (e) { e.preventDefault(); var r = win.getBoundingClientRect(); rs = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, id: e.pointerId }; try { grip.setPointerCapture(e.pointerId); } catch (x) {} });
  grip.addEventListener("pointermove", function (e) { if (!rs || e.pointerId !== rs.id) return; ms.w = rs.w + e.clientX - rs.x; ms.h = rs.h + e.clientY - rs.y; self.applyMs(); });
  var rend = function () { if (!rs) return; rs = null; self.saveMs(); }; grip.addEventListener("pointerup", rend); grip.addEventListener("pointercancel", rend);
  this.onResize = function () { self.applyMs(); }; window.addEventListener("resize", this.onResize);
  this.onEsc = function (e) { if (e.key === "Escape" && !self.mwin.classList.contains("on-hidden") && self.mwin.contains(document.activeElement)) self.toggleMach(false); }; document.addEventListener("keydown", this.onEsc);
};
View.prototype.markMach = function (d) {        // en el machete resaltan mis cartas y las que ya tiró el rival
  var me = this.mySeat, myT = me % 2, st = {};
  var played = []; d.tricks.forEach(function (t) { played = played.concat(t.cards); }); played = played.concat(d.cur || []);
  played.forEach(function (x) { st[x.c] = x.s % 2 === myT ? "ya" : "riv"; });
  d.hand.forEach(function (c) { st[c] = "mia"; });
  [].forEach.call(this.mcont.querySelectorAll(".tr-mini[data-c]"), function (x) { var k = st[x.getAttribute("data-c")]; x.className = "tr-mini" + (k ? " m-" + k : ""); });
  [].forEach.call(this.mcont.querySelectorAll(".tr-rank li"), function (li) { li.classList.toggle("m-has", !!li.querySelector(".m-mia")); li.classList.toggle("m-hasr", !!li.querySelector(".m-riv")); });
};
View.prototype.applyMs = function () {
  var ms = this.ms, w = this.mwin, vw = window.innerWidth, vh = window.innerHeight, st = w.style;
  w.className = "tr-mwin" + (this.mwin.classList.contains("on-hidden") ? " on-hidden" : "") + " d-" + ms.dock + (w.classList.contains("drag") ? " drag" : "");
  this.mcont.style.zoom = String(ms.z); this.mcont.style.setProperty("--mz", ms.z);
  st.left = st.top = st.right = st.bottom = st.width = st.height = "";
  if (ms.dock === "free") {
    ms.w = Math.round(Math.max(220, Math.min(ms.w, vw - 16))); ms.h = Math.round(Math.max(160, Math.min(ms.h, vh - 16)));
    ms.x = Math.round(Math.max(8, Math.min(ms.x, vw - ms.w - 8))); ms.y = Math.round(Math.max(8, Math.min(ms.y, vh - ms.h - 8)));   // la ventana siempre queda entera a la vista
    st.left = ms.x + "px"; st.top = ms.y + "px"; st.width = ms.w + "px"; st.height = ms.h + "px";
  } else if (ms.dock === "bottom") { st.height = Math.min(Math.max(ms.h, 200), Math.round(vh * 0.45)) + "px"; }
  else { st.width = Math.max(240, Math.min(ms.w, 420, vw - 24)) + "px"; }
  var open = !w.classList.contains("on-hidden"), B = document.body;
  B.classList.toggle("trm-left", open && ms.dock === "left"); B.classList.toggle("trm-right", open && ms.dock === "right");
  if (open && (ms.dock === "left" || ms.dock === "right")) document.documentElement.style.setProperty("--trm-w", Math.round(w.getBoundingClientRect().width) + "px");
  if (this.dockBtn) { var docked = ms.dock !== "free"; this.dockBtn.textContent = docked ? "⧉" : "⇤"; this.dockBtn.title = docked ? "Pasar a ventana flotante" : "Fijar al costado"; this.dockBtn.setAttribute("aria-label", this.dockBtn.title); }
};
View.prototype.setMs = function (o) { for (var k in o) this.ms[k] = o[k]; this.applyMs(); this.saveMs(); };
View.prototype.saveMs = function () { try { localStorage.setItem(MS_KEY, JSON.stringify(this.ms)); } catch (e) {} };
View.prototype.toggleMach = function (force) {
  var open = force != null ? force : this.mwin.classList.contains("on-hidden");
  this.mwin.classList.toggle("on-hidden", !open); this.ms.open = open; this.applyMs(); this.saveMs();
  this.machBtn.setAttribute("aria-expanded", String(open)); this.machBtn.textContent = open ? "📖 Cerrar machete" : "📖 Machete";
  if (open) { var f = this.mwin.querySelector(".tr-mtools button"); if (f && force == null) f.focus(); } else if (force == null || force === false) this.machBtn.focus();
};
View.prototype.wonTxt = function (t, what) {
  if (this.n === 4) return (t === this.myTeam ? "Ganamos " : "Ganaron ") + what;
  return t === this.mySeat ? "Ganaste " + what : this.nm(t) + " ganó " + what;
};
View.prototype.fmtLog = function (t) { var s = this.api.seats, self = this; return t.replace(/@(\d)/g, function (m, i) { return s[+i] ? self.nm(+i) : m; }).replace(/equipo (\d)/g, function (m, k) { return this.n === 4 ? (((+k) - 1) === this.myTeam ? "Nosotros" : "Ellos") : "@" + this.api.seats[+k - 1]; }.bind(this)); };
View.prototype.events = function (d, first) {
  var api = this.api, self = this, ev = d.evs || [], i, k = 0;
  for (i = 0; i < ev.length; i++) (function (e) {
    if (e.k === "deal") { api.sfx("deal"); self.banner.classList.add("on-hidden"); }
    else if (e.k === "say") { var big = /Truco|Retruco|Vale/.test(e.t); api.sfx(big ? "bell" : "click");
      var ck = cantoKey(e.t), id = self.pjOf(e.seat), fr = PJ && id && ck ? PJ.frase(id, ck) : null;
      self.decir(e.seat, fr || e.t, ck === "noquiero" || ck === "mazo" ? "enojado" : big || ck === "falta" ? "pensando" : ck === "quiero" ? "feliz" : null, "keep"); }
    else if (e.k === "dicho") self.decir(e.seat, e.t, /tomá|vamos|gan|eso|así|bien\./i.test(e.t) ? "feliz" : null);
    else if (e.k === "card") api.sfx("place");
    else if (e.k === "env") {
      e.rows.forEach(function (r, j) { self.later(function () { api.sfx("tick"); self.tantos(r.seat, r.buenas ? "buenas" : r.v); }, 300 + j * 60); });   // en orden: cada uno dice lo suyo cuando termina el anterior
      self.later(function () { self.showBanner([{ c: "big", t: self.wonTxt(e.w, "el envido") }, { t: "+" + e.pts + (e.pts === 1 ? " punto" : " puntos") }], 3200); }, 500 + e.rows.length * 800);
    }
    else if (e.k === "envno") self.showBanner([{ c: "big", t: "Envido no querido" }, { t: "+" + e.pts + " para " + self.tname(e.w) }], 2600);
    else if (e.k === "flor") self.showBanner([{ c: "big", t: "¡Flor!" }, { t: "+" + e.pts + " para " + self.tname(e.w) }], 3200);
    else if (e.k === "hand") { self.vivos.forEach(function (v, s2) { if (!v) return; v.cara(s2 % 2 === e.w ? "feliz" : "enojado", 2600); if (s2 % 2 === e.w) v.salto(); }); self.showBanner([{ c: "big", t: e.why }, { t: self.tname(e.w) + " suma " + e.pts + (e.pts === 1 ? " punto" : " puntos") }], 0); }
  })(ev[i]);
};
function btn(el, label, cls, fn, aria) { var b = el("button", "on-btn " + (cls || ""), label); b.type = "button"; if (aria) b.setAttribute("aria-label", aria); b.onclick = fn; return b; }
View.prototype.renderActions = function (d) {
  var api = this.api, el = api.el, self = this, a = d.av, box = this.act, p = d.pend; box.innerHTML = "";
  if (d.phase !== "play" || d.paused) return;
  function send(x) { return function () { if (self.hablaOn) return; api.act({ k: "a", a: x }); }; }
  var row = el("div", "tr-row");
  if (p && (a.quiero || a.env.length || a.truco)) {
    var who = this.nm(p.seat), what = p.type === "envido" ? p.chain.map(function (c) { return C.ENV[c]; }).join(" + ") : C.TRUCO[p.lvl];
    box.appendChild(el("div", "tr-ask", who + " cantó: ¡" + what + "!"));
    if (a.quiero) row.appendChild(btn(el, "Quiero", "green", send({ k: "quiero" })));
    if (a.noquiero) row.appendChild(btn(el, "No quiero", "red", send({ k: "noquiero" })));
    a.env.forEach(function (t) { row.appendChild(btn(el, C.ENV[t], "ghost", send({ k: "envido", t: t }))); });
    if (a.truco) row.appendChild(btn(el, "¡" + C.TRUCO[a.truco] + "!", "gold", send({ k: "truco" }), "Subir a " + C.TRUCO[a.truco]));
  } else if (p) {
    box.appendChild(el("div", "tr-ask wait", (p.caller !== this.myTeam && p.resp >= 0 && p.resp !== this.mySeat ? "Contesta " + this.nm(p.resp) + " · " : "") + this.nm(p.seat) + " cantó ¡" + (p.type === "envido" ? p.chain.map(function (c) { return C.ENV[c]; }).join(" + ") : C.TRUCO[p.lvl]) + "!  Esperando respuesta…"));
  } else if (a.play) {
    if (a.truco) row.appendChild(btn(el, "¡" + C.TRUCO[a.truco] + "!", "gold", send({ k: "truco" })));
    a.env.forEach(function (t) { row.appendChild(btn(el, C.ENV[t], "ghost", send({ k: "envido", t: t }))); });
    var mz = btn(el, "Irme al mazo", "ghost mz", function () {
      if (mz.dataset.arm) { send({ k: "mazo" })(); return; } mz.dataset.arm = "1"; mz.textContent = "¿Seguro? Tocá otra vez"; mz.classList.add("red");
      self.later(function () { if (mz.parentNode) { delete mz.dataset.arm; mz.textContent = "Irme al mazo"; mz.classList.remove("red"); } }, 2600);
    });
    row.appendChild(mz);
  }
  box.appendChild(row);
};
View.prototype.renderHand = function (d) {
  var api = this.api, el = api.el, self = this, h = this.hand, can = d.av.play && d.phase === "play" && !d.paused;
  var key = d.hand.join(",") + "|" + can; if (this.hkey === key) return; this.hkey = key; h.innerHTML = "";
  d.hand.forEach(function (c) {
    var b = el("button", "tr-card"); b.type = "button"; b.innerHTML = cardSvg(c); b.setAttribute("aria-label", cname(c) + (can ? ", jugar" : ""));
    b.disabled = !can; b.onclick = function () { if (self.hablaOn) return; b.disabled = true; api.act({ k: "a", a: { k: "play", c: c } }); }; h.appendChild(b);
  });
};
View.prototype.renderTable = function (d) {
  var api = this.api, el = api.el, self = this, n = this.n, rank = C.rank;
  var per = []; for (var s = 0; s < n; s++) per.push([]);
  d.tricks.forEach(function (t, ti) {
    var best = Math.max.apply(null, t.cards.map(function (x) { return rank(x.c); }));
    t.cards.forEach(function (x) { per[x.s][ti] = { c: x.c, win: t.w !== "p" && x.s % 2 === t.w && rank(x.c) === best, par: t.w === "p" }; });
  });
  d.cur.forEach(function (x) { per[x.s][d.tricks.length] = { c: x.c, cur: true }; });
  var key = JSON.stringify(per); if (this.pkey !== key) {
    var prev = this.pkey ? JSON.parse(this.pkey) : null; this.pkey = key;
    for (var q = 0; q < n; q++) {
      var box = this.seatsEl[q].pl; box.innerHTML = "";
      for (var t = 0; t < 3; t++) { var x = per[q][t]; if (!x) continue; var c = el("div", "tr-pc" + (x.win ? " win" : "") + (x.par ? " par" : "")); c.innerHTML = cardSvg(x.c); c.setAttribute("title", cname(x.c));
        if (!prev || !prev[q] || !prev[q][t]) c.classList.add("new"); box.appendChild(c); }
    }
  }
  var rev = d.summary && d.summary.reveal;
  for (var u = 0; u < n; u++) {
    var S = this.seatsEl[u]; S.chip.classList.toggle("turn", d.turn === u && d.phase === "play" && !d.pend && !d.paused);
    S.chip.classList.toggle("ask", !!d.pend && d.pend.seat === u); S.mano.style.display = d.mano === u ? "" : "none";
    if (S.pos !== "b") {
      var bk = (rev && rev[u] ? "r" + rev[u].join(",") : "b" + d.counts[u]) + "|" + d.phase; if (S.bk !== bk) { S.bk = bk; S.backs.innerHTML = "";
        if (rev && rev[u]) rev[u].forEach(function (cc) { var z = el("div", "tr-bk face"); z.innerHTML = cardSvg(cc); S.backs.appendChild(z); });
        else for (var j = 0; j < d.counts[u]; j++) { var z2 = el("div", "tr-bk"); z2.innerHTML = BACK; S.backs.appendChild(z2); } }
    }
  }
};
View.prototype.recv = function (d) {
  if (!d) return; var api = this.api, prev = this.last, n = this.n;
  if (d.k === "bad") { api.toast("Esa jugada no se puede"); this.hkey = null; if (this.last) this.renderHand(this.last); return; }
  if (d.k !== "s") return; this.last = d; this.syncPj(d); this.drawBoard(d); this.verSenas(d); this.verCharla(d);
  if (prev && prev.hid !== d.hid) { this.hkey = null; }
  if (!prev) { d.evs = (d.evs || []).filter(function (e) { return e.k === "deal"; }); if (d.phase === "between" && d.summary) this.showBanner([{ c: "big", t: d.summary.why }, { t: this.tname(d.summary.w) + " suma " + d.summary.pts }], 0); }
  this.events(d, !prev);
  var sc = d.score, my = this.myTeam;
  for (var t = 0; t < 2; t++) {
    var r = this.rows[t]; r.lab.textContent = this.tname(t); r.val.textContent = sc[t] + " / " + d.target; r.fill.style.width = Math.round(sc[t] / d.target * 100) + "%";
    r.r.classList.toggle("me", t === my);
  }
  this.chips.textContent = ""; var cs = this.chips, el = api.el;
  if (d.lvl > 1) cs.appendChild(el("span", "tr-chip hot", C.TRUCO[d.lvl] + " querido · vale " + d.lvl));
  if (d.flor) cs.appendChild(el("span", "tr-chip", "Con flor"));
  cs.appendChild(el("span", "tr-chip", "Mano " + d.hid));
  var bz = el("span", "tr-chip tr-bz"); bz.setAttribute("aria-label", "Bazas de esta mano");
  for (var q = 0; q < 3; q++) { var rr = d.res[q], dot = el("i", rr === undefined ? "" : rr === "p" ? "par" : rr === my ? "us" : "them");
    dot.title = (q + 1) + "ª baza: " + (rr === undefined ? "sin jugar" : rr === "p" ? "parda" : (rr === my ? (this.n === 4 ? "nosotros" : "vos") : (this.n === 4 ? "ellos" : "@" + api.seats[rr]))); bz.appendChild(dot); }
  cs.appendChild(bz);
  this.renderTable(d); this.renderHand(d); this.renderActions(d);
  var mine = d.hand.slice(), me = this.mySeat; d.tricks.forEach(function (t) { t.cards.forEach(function (x) { if (x.s === me) mine.push(x.c); }); }); d.cur.forEach(function (x) { if (x.s === me) mine.push(x.c); });
  this.markMach(d);
  if (mine.length === 3) { var fv = C.florVal(mine); this.myEnv.textContent = "Tu envido en esta mano: " + C.envido(mine) + (d.flor && fv ? " · ¡Tenés flor! (" + fv + ")" : ""); }
  var s = d.turn, myTurn = d.av.play && d.phase === "play";
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.phase === "between") this.status.textContent = "Repartiendo la próxima mano…";
  else if (d.phase === "over") this.status.textContent = "Fin de la partida";
  else if (d.pend) this.status.textContent = d.av.quiero ? "Tenés que responder" : "";
  else this.status.textContent = myTurn ? "Tu turno: jugá una carta o cantá" : "Juega " + this.nm(s);
  this.vivos.forEach(function (v, i) { if (v) v.el.classList.toggle("turn", d.turn === i && d.phase === "play" && !d.pend); });
  if (myTurn && (!prev || prev.turn !== d.turn || prev.hid !== d.hid || prev.pend)) api.sfx("turn");
  if (d.av.quiero && (!prev || !prev.av.quiero)) api.sfx("turn");
  this.logEl.innerHTML = ""; var self = this; d.log.slice().reverse().forEach(function (l) { self.logEl.appendChild(el("li", null, self.fmtLog(l))); });
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"), w = d.over.w, won = w === this.myTeam;
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la partida"); api.sfx(won ? "win" : "lose");
  b.appendChild(el("h3", null, won ? "¡Ganaron!" : "Perdieron"));
  if (this.n === 2) b.firstChild.textContent = won ? "¡Ganaste!" : "Perdiste";
  b.appendChild(el("p", null, (d.over.forfeit ? "Se desconectó un jugador. " : "") + "Resultado: " + this.tname(0) + " " + d.score[0] + " – " + d.score[1] + " " + this.tname(1)));
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () { clearInterval(this.vozIv); this.vivos.forEach(function (v) { if (v) v.kill(); }); if (PJ) PJ.callar(); this.timers.forEach(clearTimeout); this.timers = []; if (this.mwin) this.mwin.remove(); document.body.classList.remove("trm-left", "trm-right"); window.removeEventListener("resize", this.onResize); document.removeEventListener("keydown", this.onEsc); };
window.OnlineGames.register("truco", { Host: Host, View: View, Bot: window.__trucoBot, esperaVoz: true });
})();
