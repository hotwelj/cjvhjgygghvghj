/* Mesas de casino multijugador: Ruleta, Blackjack y Póker (Texas Hold'em).
   Motor puro y serializable (el estado es JSON): lo usa el worker para las mesas con fichas reales
   y el host de la sala para las mesas de práctica. Las fichas se mueven solo con ctx.debit / ctx.credit. */
(function (root) {
"use strict";
var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], SUITS = ["S", "H", "D", "C"];
function deck(n) { var d = []; for (var k = 0; k < (n || 1); k++) SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + s); }); }); return d; }
function shuffle(d, rng) { for (var i = d.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = d[i]; d[i] = d[j]; d[j] = t; } return d; }
function seatOf(st, u) { for (var i = 0; i < st.seats.length; i++) if (st.seats[i].u === u) return st.seats[i]; return null; }
function active(st) { return st.seats.filter(function (s) { return s.joined && !s.left; }); }
function logp(st, t) { st.log.push(t); if (st.log.length > 10) st.log.shift(); }
function fail(e) { return { ok: false, error: e }; }
var OK = { ok: true };
var MIN = 10, MAX = 5000;
function okBet(m) { return Number.isInteger(m) && m >= MIN && m <= MAX; }

/* ═════════ Ruleta ═════════ */
var ROJOS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
function rlColor(n) { return n === 0 ? "verde" : ROJOS.indexOf(n) > -1 ? "rojo" : "negro"; }
function rlPaga(ap, n) {
  var t = ap.t, v = ap.v;
  if (t === "pleno") return v === n ? 35 : 0;
  if (n === 0) return 0;
  if (t === "color") return (v === "rojo") === (ROJOS.indexOf(n) > -1) ? 1 : 0;
  if (t === "paridad") return (v === "par") === (n % 2 === 0) ? 1 : 0;
  if (t === "mitad") return (v === "menor") === (n <= 18) ? 1 : 0;
  if (t === "docena") return Math.ceil(n / 12) === v ? 2 : 0;
  if (t === "columna") return ((n - 1) % 3) + 1 === v ? 2 : 0;
  return 0;
}
function rlValida(ap) {
  if (!ap || typeof ap !== "object" || !okBet(ap.m)) return false;
  var t = ap.t, v = ap.v;
  if (t === "pleno") return Number.isInteger(v) && v >= 0 && v <= 36;
  if (t === "color") return v === "rojo" || v === "negro";
  if (t === "paridad") return v === "par" || v === "impar";
  if (t === "mitad") return v === "menor" || v === "mayor";
  if (t === "docena" || t === "columna") return v === 1 || v === 2 || v === 3;
  return false;
}
var Ruleta = {
  BET_MS: 25000,
  create: function (seats) { return { juego: "ruleta", seats: seats.map(function (u) { return { u: u, joined: false, left: false }; }), ronda: 1, bets: {}, listo: {}, deadline: 0, last: null, hist: [], log: [] }; },
  act: function (st, u, a, now, ctx) {
    var s = seatOf(st, u); if (!s || !s.joined || s.left) return fail("No estás sentado en esta mesa");
    if (a.k === "apostar") {
      var aps = a.apuestas; if (!Array.isArray(aps) || !aps.length || aps.length > 20 || !aps.every(rlValida)) return fail("Apuestas inválidas");
      var mine = st.bets[u] || [], sum = aps.reduce(function (x, b) { return x + b.m; }, 0), prev = mine.reduce(function (x, b) { return x + b.m; }, 0);
      if (prev + sum > 10000) return fail("Máximo 10.000 por giro"); if (mine.length + aps.length > 30) return fail("Demasiadas apuestas");
      if (!ctx.debit(u, sum)) return fail("No te alcanzan las fichas");
      st.bets[u] = mine.concat(aps.map(function (b) { return { t: b.t, v: b.v, m: b.m }; })); st.listo[u] = false;
      if (!st.deadline) st.deadline = now + Ruleta.BET_MS; return OK;
    }
    if (a.k === "quitar") { var tot = (st.bets[u] || []).reduce(function (x, b) { return x + b.m; }, 0); if (tot) ctx.credit(u, tot); delete st.bets[u]; st.listo[u] = false; return OK; }
    if (a.k === "listo") { st.listo[u] = true; Ruleta.tick(st, now, ctx); return OK; }
    return fail("Jugada inválida");
  },
  tick: function (st, now, ctx) {
    var act = active(st), any = Object.keys(st.bets).some(function (k) { return st.bets[k].length; });
    var all = act.length > 0 && act.every(function (s) { return st.listo[s.u]; });
    if (!any || !(all || (st.deadline && now >= st.deadline))) return false;
    var n = Math.floor(ctx.rng() * 37), res = {};
    Object.keys(st.bets).forEach(function (u) { var ap = 0, co = 0; st.bets[u].forEach(function (b) { ap += b.m; var k = rlPaga(b, n); if (k) co += b.m * (k + 1); }); if (co) ctx.credit(u, co); res[u] = { apostado: ap, cobro: co }; });
    st.last = { numero: n, color: rlColor(n), res: res, ronda: st.ronda, at: now }; st.hist.unshift(n); st.hist = st.hist.slice(0, 15);
    logp(st, "Salió el " + n + " " + rlColor(n)); st.ronda++; st.bets = {}; st.listo = {}; st.deadline = 0; return true;
  },
  view: function (st) { return JSON.parse(JSON.stringify(st)); },
  refunds: function (st) { var r = {}; Object.keys(st.bets).forEach(function (u) { r[u] = st.bets[u].reduce(function (x, b) { return x + b.m; }, 0); }); return r; }
};

/* ═════════ Blackjack ═════════ */
function bjVal(m) { var t = 0, a = 0; m.forEach(function (c) { var r = c.slice(0, -1); if (r === "A") { a++; t += 11; } else t += (r === "J" || r === "Q" || r === "K") ? 10 : +r; }); while (t > 21 && a) { t -= 10; a--; } return t; }
function bjBlack(m) { return m.length === 2 && bjVal(m) === 21; }
var Blackjack = {
  BET_MS: 25000, TURN_MS: 25000, SHOW_MS: 6500,
  create: function (seats) { return { juego: "blackjack", seats: seats.map(function (u) { return { u: u, joined: false, left: false }; }), ronda: 1, fase: "apuestas", bets: {}, listo: {}, pasa: {}, deadline: 0, shoe: [], crupier: [], manos: {}, orden: [], turno: null, last: null, log: [] }; },
  act: function (st, u, a, now, ctx) {
    var s = seatOf(st, u); if (!s || !s.joined || s.left) return fail("No estás sentado en esta mesa");
    if (st.fase === "apuestas") {
      if (a.k === "apostar") { if (!okBet(a.m)) return fail("La apuesta va de 10 a 5.000");
        if (st.bets[u]) ctx.credit(u, st.bets[u]); if (!ctx.debit(u, a.m)) { if (st.bets[u]) ctx.debit(u, st.bets[u]); return fail("No te alcanzan las fichas"); }
        st.bets[u] = a.m; st.listo[u] = false; delete st.pasa[u]; if (!st.deadline) st.deadline = now + Blackjack.BET_MS; return OK; }
      if (a.k === "listo") { if (!st.bets[u]) return fail("Primero apostá"); st.listo[u] = true; Blackjack.tick(st, now, ctx); return OK; }
      if (a.k === "pasar") { if (st.bets[u]) { ctx.credit(u, st.bets[u]); delete st.bets[u]; } st.pasa[u] = true; st.listo[u] = false; Blackjack.tick(st, now, ctx); return OK; }
      return fail("Ahora se está apostando");
    }
    if (st.fase === "turnos") {
      if (st.turno !== u) return fail("No es tu turno"); var m = st.manos[u];
      if (a.k === "pedir") { m.c.push(st.shoe.pop()); var v = bjVal(m.c); if (v > 21) { m.estado = "pasado"; Blackjack.next(st, now, ctx); } else if (v === 21) { m.estado = "plantado"; Blackjack.next(st, now, ctx); } else st.deadline = now + Blackjack.TURN_MS; return OK; }
      if (a.k === "plantarse") { m.estado = "plantado"; Blackjack.next(st, now, ctx); return OK; }
      if (a.k === "doblar") { if (m.c.length !== 2) return fail("Solo se dobla con las dos primeras"); if (!ctx.debit(u, m.apuesta)) return fail("No te alcanzan las fichas para doblar");
        m.apuesta *= 2; m.doblo = true; m.c.push(st.shoe.pop()); m.estado = bjVal(m.c) > 21 ? "pasado" : "plantado"; Blackjack.next(st, now, ctx); return OK; }
      return fail("Jugada inválida");
    }
    return fail("Esperá la próxima mano");
  },
  deal: function (st, now, ctx) {
    if (st.shoe.length < 60) { st.shoe = shuffle(deck(6), ctx.rng); logp(st, "Se mezcla el mazo"); }
    st.orden = st.seats.filter(function (s) { return st.bets[s.u] && s.joined && !s.left; }).map(function (s) { return s.u; });
    st.manos = {}; st.orden.forEach(function (u) { st.manos[u] = { c: [], apuesta: st.bets[u], estado: "jugando" }; });
    st.crupier = [];
    for (var k = 0; k < 2; k++) { st.orden.forEach(function (u) { st.manos[u].c.push(st.shoe.pop()); }); st.crupier.push(st.shoe.pop()); }
    st.orden.forEach(function (u) { if (bjBlack(st.manos[u].c)) st.manos[u].estado = "bj"; });
    st.fase = "turnos"; st.bets = {}; st.listo = {}; st.pasa = {};
    if (bjBlack(st.crupier)) { logp(st, "El crupier tiene blackjack"); return Blackjack.settle(st, now, ctx); }
    st.turno = null; Blackjack.next(st, now, ctx);
  },
  next: function (st, now, ctx) {
    var i = st.turno ? st.orden.indexOf(st.turno) + 1 : 0;
    for (; i < st.orden.length; i++) { var u = st.orden[i], s = seatOf(st, u); if (st.manos[u].estado === "jugando") { if (s.left) { st.manos[u].estado = "plantado"; continue; } st.turno = u; st.deadline = now + Blackjack.TURN_MS; return; } }
    st.turno = null; Blackjack.settle(st, now, ctx);
  },
  settle: function (st, now, ctx) {
    var vivos = st.orden.some(function (u) { var e = st.manos[u].estado; return e === "plantado" || e === "jugando"; });
    if (vivos && !bjBlack(st.crupier)) while (bjVal(st.crupier) < 17) st.crupier.push(st.shoe.pop());
    var vc = bjVal(st.crupier), cbj = bjBlack(st.crupier), res = {};
    st.orden.forEach(function (u) {
      var m = st.manos[u], vy = bjVal(m.c), co = 0, r;
      if (m.estado === "bj") { if (cbj) { co = m.apuesta; r = "empate"; } else { co = Math.floor(m.apuesta * 2.5); r = "blackjack"; } }
      else if (m.estado === "pasado") r = "se pasó";
      else if (cbj) r = "pierde";
      else if (vc > 21 || vy > vc) { co = m.apuesta * 2; r = "gana"; } else if (vy === vc) { co = m.apuesta; r = "empate"; } else r = "pierde";
      m.estado = r; m.cobro = co; if (co) ctx.credit(u, co); res[u] = { apuesta: m.apuesta, cobro: co, res: r };
    });
    st.last = { res: res, crupier: vc, ronda: st.ronda }; st.fase = "resultado"; st.turno = null; st.deadline = now + Blackjack.SHOW_MS; st.ronda++;
  },
  tick: function (st, now, ctx) {
    if (st.fase === "apuestas") {
      var act = active(st), bettors = act.filter(function (s) { return st.bets[s.u]; });
      if (!bettors.length) return false;
      var decided = act.every(function (s) { return (st.bets[s.u] && st.listo[s.u]) || st.pasa[s.u]; });
      if (decided || (st.deadline && now >= st.deadline)) { Object.keys(st.bets).forEach(function (u) { var s = seatOf(st, u); if (!s || s.left) { ctx.credit(u, st.bets[u]); delete st.bets[u]; } }); if (Object.keys(st.bets).length) { Blackjack.deal(st, now, ctx); return true; } st.deadline = 0; return true; }
      return false;
    }
    if (st.fase === "turnos" && st.turno && now >= st.deadline) { st.manos[st.turno].estado = "plantado"; logp(st, "@" + st.turno + " tardó: se planta solo"); Blackjack.next(st, now, ctx); return true; }
    if (st.fase === "resultado" && now >= st.deadline) { st.fase = "apuestas"; st.deadline = 0; return true; }
    return false;
  },
  view: function (st) {
    var v = JSON.parse(JSON.stringify(st)); v.mazo = st.shoe.length; delete v.shoe;
    if (st.fase === "turnos" && st.crupier.length > 1) v.crupier = [st.crupier[0], "??"];
    return v;
  },
  refunds: function (st) { var r = {}; if (st.fase === "apuestas") Object.keys(st.bets).forEach(function (u) { r[u] = st.bets[u]; }); else if (st.fase === "turnos") st.orden.forEach(function (u) { r[u] = st.manos[u].apuesta; }); return r; }
};

/* ═════════ Póker (Texas Hold'em sin límite) ═════════ */
function rk(c) { return ({ A: 14, K: 13, Q: 12, J: 11 })[c.slice(0, -1)] || parseInt(c, 10); }
function eval5(cs) {
  var r = cs.map(rk).sort(function (a, b) { return b - a; }), fl = cs.every(function (c) { return c.slice(-1) === cs[0].slice(-1); }), cnt = {};
  r.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
  var g = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; }), f = g.map(function (x) { return cnt[x]; });
  var u = r.filter(function (x, i) { return r.indexOf(x) === i; }), stv = 0;
  if (u.length === 5) { if (u[0] - u[4] === 4) stv = u[0]; else if (u.join() === "14,5,4,3,2") stv = 5; }
  if (stv && fl) return [8, stv]; if (f[0] === 4) return [7].concat(g); if (f[0] === 3 && f[1] === 2) return [6].concat(g); if (fl) return [5].concat(r); if (stv) return [4, stv];
  if (f[0] === 3) return [3].concat(g); if (f[0] === 2 && f[1] === 2) return [2].concat(g); if (f[0] === 2) return [1].concat(g); return [0].concat(r);
}
function cmp(a, b) { for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
function best(cs) { var b = null, bc = null; (function rec(s, sel) { if (sel.length === 5) { var v = eval5(sel); if (!b || cmp(v, b) > 0) { b = v; bc = sel.slice(); } return; } for (var i = s; i <= cs.length - (5 - sel.length); i++) { sel.push(cs[i]); rec(i + 1, sel); sel.pop(); } })(0, []); return { v: b, cartas: bc }; }
var NOMBRES = ["Carta alta", "Par", "Doble par", "Trío", "Escalera", "Color", "Full", "Póker", "Escalera de color"];
function handName(v) { return v[0] === 8 && v[1] === 14 ? "Escalera real" : NOMBRES[v[0]]; }
var Poker = {
  TURN_MS: 30000, NEXT_MS: 6000,
  create: function (seats, opt) {
    opt = opt || {}; return { juego: "poker", seats: seats.map(function (u) { return { u: u, joined: false, left: false, stack: 0, sit: false, leaving: false }; }),
      sb: opt.sb || 10, bb: (opt.sb || 10) * 2, buyMin: opt.buyMin || 400, buyMax: opt.buyMax || 4000, practica: !!opt.practica, fase: "espera", deadline: 0, hand: 0, dealer: -1, h: null, last: null, log: [] };
  },
  act: function (st, u, a, now, ctx) {
    var s = seatOf(st, u); if (!s || !s.joined || s.left) return fail("No estás en esta mesa");
    if (a.k === "sentarse") {
      if (s.sit && s.stack > 0) return fail("Ya estás sentado");
      if (st.h && Poker.inHand(st, u)) return fail("Esperá a que termine la mano");
      var b = st.practica ? 1000 : a.buyin;
      if (!st.practica) { if (!Number.isInteger(b) || b < st.buyMin || b > st.buyMax) return fail("Entrás con entre " + st.buyMin + " y " + st.buyMax); if (!ctx.debit(u, b)) return fail("No te alcanzan las fichas"); }
      s.stack += b; s.sit = true; s.leaving = false; logp(st, "@" + u + " se sienta con " + b);
      if (!st.h && !st.deadline) st.deadline = now + 3000; return OK;
    }
    if (a.k === "levantarse") { s.leaving = true; var hp = Poker.hp(st, u); if (st.h && hp && !hp.folded && !st.h.over) { if (st.h.cur === hp.idx) Poker.play(st, hp.idx, { k: "fold" }, now, ctx); else { hp.folded = true; hp.last = "Se levanta"; Poker.advance(st, now, ctx); } } if (!st.h || st.h.over) Poker.cashout(st, s, ctx); return OK; }
    var h = st.h; if (!h || h.over) return fail("Esperá la próxima mano");
    var p = Poker.hp(st, u); if (!p || h.cur !== p.idx) return fail("No es tu turno");
    var r = Poker.play(st, p.idx, a, now, ctx); return r ? OK : fail("Jugada inválida");
  },
  hp: function (st, u) { if (!st.h) return null; for (var i = 0; i < st.h.p.length; i++) if (st.h.p[i].u === u) return st.h.p[i]; return null; },
  inHand: function (st, u) { var p = Poker.hp(st, u); return !!(p && !st.h.over); },
  cashout: function (st, s, ctx) { if (s.stack > 0) { if (!st.practica) ctx.credit(s.u, s.stack); logp(st, "@" + s.u + " se levanta con " + s.stack); } s.stack = 0; s.sit = false; s.leaving = false; },
  ready: function (st) { return st.seats.filter(function (s) { return s.sit && s.stack > 0 && s.joined && !s.left && !s.leaving; }); },
  newHand: function (st, now, ctx) {
    var ready = Poker.ready(st); if (ready.length < 2) { st.h = null; st.fase = "espera"; st.deadline = 0; return; }
    var idxs = ready.map(function (s) { return st.seats.indexOf(s); }), n = st.seats.length;
    var d = st.dealer; for (var k = 1; k <= n; k++) { var j = (d + k + n) % n; if (idxs.indexOf(j) > -1) { d = j; break; } } st.dealer = d;
    var order = []; for (k = 1; k <= n; k++) { var jj = (d + k) % n; if (idxs.indexOf(jj) > -1) order.push(jj); }       // empieza a la izquierda del botón; el botón queda último
    var dk = shuffle(deck(1), ctx.rng);
    var p = order.map(function (si, i) { return { idx: i, seat: si, u: st.seats[si].u, cards: [dk.pop(), dk.pop()], bet: 0, total: 0, folded: false, allin: false, last: "", show: false }; });
    st.hand++; st.fase = "mano"; st.deadline = 0;
    var h = st.h = { p: p, board: [], deck: dk, street: 0, curBet: 0, minRaise: st.bb, need: {}, cur: 0, over: null, dealerSeat: d };
    var heads = p.length === 2, sbI = heads ? p.length - 1 : 0, bbI = heads ? 0 : 1;
    Poker.post(st, sbI, st.sb, "Ciega chica"); Poker.post(st, bbI, st.bb, "Ciega grande");
    h.curBet = st.bb; p.forEach(function (x, i) { if (!x.allin) h.need[i] = 1; });
    h.cur = Poker.nextFrom(h, bbI); st.deadline = now + Poker.TURN_MS; Poker.advance(st, now, ctx);
  },
  post: function (st, i, amt, why) { var x = st.h.p[i], s = st.seats[x.seat], a = Math.min(amt, s.stack); s.stack -= a; x.bet += a; x.total += a; if (!s.stack) x.allin = true; x.last = why; },
  nextFrom: function (h, i) { var n = h.p.length; for (var k = 1; k <= n; k++) { var j = (i + k) % n, y = h.p[j]; if (!y.folded && !y.allin && h.need[j]) return j; } return -1; },
  legal: function (st, i) { var h = st.h, x = h.p[i], stack = st.seats[x.seat].stack, toCall = Math.min(h.curBet - x.bet, stack); return { call: toCall, check: toCall === 0, minTo: Math.min(h.curBet + h.minRaise, x.bet + stack), maxTo: x.bet + stack, canRaise: stack > toCall }; },
  play: function (st, i, a, now, ctx) {
    var h = st.h, x = h.p[i], s = st.seats[x.seat], L = Poker.legal(st, i);
    if (a.k === "fold") { x.folded = true; x.last = "Se retira"; }
    else if (a.k === "check" || (a.k === "call" && L.call === 0)) { if (!L.check) return false; x.last = "Pasa"; }
    else if (a.k === "call") { Poker.put(st, x, L.call); x.last = x.allin ? "All-in" : "Iguala " + L.call; }
    else if (a.k === "raise") {
      if (!L.canRaise) return false; var to = Math.max(L.minTo, Math.min(L.maxTo, Math.floor(+a.to || 0))), inc = to - h.curBet;
      Poker.put(st, x, to - x.bet); if (inc >= h.minRaise) h.minRaise = inc;
      if (to > h.curBet) { h.curBet = to; h.need = {}; h.p.forEach(function (y, j) { if (j !== i && !y.folded && !y.allin) h.need[j] = 1; }); }
      x.last = x.allin ? "All-in " + to : "Sube a " + to;
    } else return false;
    delete h.need[i]; logp(st, "@" + x.u + ": " + x.last); Poker.advance(st, now, ctx); return true;
  },
  put: function (st, x, a) { var s = st.seats[x.seat]; a = Math.min(a, s.stack); s.stack -= a; x.bet += a; x.total += a; if (!s.stack) x.allin = true; },
  advance: function (st, now, ctx) {
    var h = st.h, live = h.p.filter(function (x) { return !x.folded; });
    if (live.length === 1) return Poker.pay(st, [{ amt: Poker.pot(h), win: [live[0]] }], true, now, ctx);
    var pend = Object.keys(h.need).filter(function (k) { var y = h.p[k]; return !y.folded && !y.allin; });
    if (pend.length) { if (!h.need[h.cur] || h.p[h.cur].folded || h.p[h.cur].allin) h.cur = Poker.nextFrom(h, h.cur); st.deadline = now + Poker.TURN_MS; return; }
    h.p.forEach(function (y) { y.bet = 0; });
    var canAct = live.filter(function (y) { return !y.allin; }).length;
    if (h.street === 3) return Poker.showdown(st, now, ctx);
    h.street++; h.deck.pop(); if (h.street === 1) h.board.push(h.deck.pop(), h.deck.pop(), h.deck.pop()); else h.board.push(h.deck.pop());
    h.curBet = 0; h.minRaise = st.bb; h.need = {};
    if (canAct <= 1) { live.forEach(function (y) { y.show = true; }); return Poker.advance(st, now, ctx); }
    h.p.forEach(function (y, j) { if (!y.folded && !y.allin) h.need[j] = 1; if (!y.folded) y.last = ""; });
    h.cur = Poker.nextFrom(h, h.p.length - 1); st.deadline = now + Poker.TURN_MS;
  },
  pot: function (h) { return h.p.reduce(function (s, x) { return s + x.total; }, 0); },
  showdown: function (st, now, ctx) {
    var h = st.h, live = h.p.filter(function (x) { return !x.folded; });
    live.forEach(function (x) { x.best = best(x.cards.concat(h.board)); x.show = true; });
    var levels = live.map(function (x) { return x.total; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; }), prev = 0, pots = [];
    levels.forEach(function (L) {
      var amt = h.p.reduce(function (s, x) { return s + Math.min(x.total, L) - Math.min(x.total, prev); }, 0), elig = live.filter(function (x) { return x.total >= L; }), top = null, win = [];
      elig.forEach(function (x) { var c = top ? cmp(x.best.v, top) : 1; if (c > 0) { top = x.best.v; win = [x]; } else if (c === 0) win.push(x); });
      pots.push({ amt: amt, win: win }); prev = L;
    });
    var rest = h.p.reduce(function (s, x) { return s + Math.max(0, x.total - prev); }, 0); if (rest && pots.length) pots[pots.length - 1].amt += rest;
    Poker.pay(st, pots, false, now, ctx);
  },
  pay: function (st, pots, noShow, now, ctx) {
    var h = st.h, merged = {};
    pots.forEach(function (pt) { var each = Math.floor(pt.amt / pt.win.length), extra = pt.amt - each * pt.win.length;
      pt.win.forEach(function (x, k) { var g = each + (k === 0 ? extra : 0); st.seats[x.seat].stack += g; if (!merged[x.u]) merged[x.u] = { u: x.u, won: 0, hand: x.best ? handName(x.best.v) : "", cards: x.best ? x.best.cartas : [] }; merged[x.u].won += g; }); });
    h.over = { winners: Object.keys(merged).map(function (k) { return merged[k]; }), noShow: noShow }; h.cur = -1;
    st.last = { hand: st.hand, winners: h.over.winners };
    logp(st, h.over.winners.map(function (w) { return "@" + w.u + " gana " + w.won + (w.hand && !noShow ? " con " + w.hand.toLowerCase() : ""); }).join(" · "));
    st.seats.forEach(function (s) { if (s.leaving || s.left) Poker.cashout(st, s, ctx); else if (s.stack <= 0) s.sit = false; });
    st.fase = "fin"; st.deadline = now + Poker.NEXT_MS;
  },
  tick: function (st, now, ctx) {
    if ((st.fase === "espera" || st.fase === "fin") && st.deadline && now >= st.deadline) { if (Poker.ready(st).length >= 2) { Poker.newHand(st, now, ctx); return true; } st.fase = "espera"; st.deadline = 0; if (st.h && st.h.over) st.h = null; return true; }
    if (st.fase === "espera" && !st.deadline && Poker.ready(st).length >= 2) { st.deadline = now + 3000; return true; }
    var h = st.h; if (st.fase === "mano" && h && !h.over && h.cur >= 0 && now >= st.deadline) {
      var x = h.p[h.cur], L = Poker.legal(st, h.cur), s = st.seats[x.seat];
      Poker.play(st, h.cur, { k: L.check ? "check" : "fold" }, now, ctx); if (s.left) s.leaving = true; return true; }
    return false;
  },
  view: function (st, u) {
    var v = JSON.parse(JSON.stringify(st));
    if (v.h) { delete v.h.deck; v.h.pot = Poker.pot(st.h); v.h.p.forEach(function (x) { if (x.u !== u && !(st.h.over && x.show && !st.h.over.noShow)) x.cards = ["??", "??"]; delete x.best; });
      var me = Poker.hp(st, u); if (me && st.h.cur === me.idx && !st.h.over) v.legal = Poker.legal(st, me.idx); v.curBet = st.h.curBet; }
    return v;
  },
  refunds: function (st) {                                        // al cerrar: cada uno recupera su stack, y si hay una mano a medias, lo que puso en ella
    var r = {}; st.seats.forEach(function (s) { if (s.stack > 0) r[s.u] = (r[s.u] || 0) + s.stack; });
    if (st.h && !st.h.over) st.h.p.forEach(function (x) { if (x.total) r[x.u] = (r[x.u] || 0) + x.total; });
    return r;
  }
};

var Mesas = { ruleta: Ruleta, blackjack: Blackjack, poker: Poker };
/* común: unirse / marcar que se fue */
function join(st, u) { var s = seatOf(st, u); if (!s) return fail("No estás en la lista de esta mesa"); s.joined = true; s.left = false; return OK; }
function leave(st, u, now, ctx) {
  var s = seatOf(st, u); if (!s) return fail("No estás en esta mesa"); var E = Mesas[st.juego];
  if (st.juego === "poker") { E.act(st, u, { k: "levantarse" }, now, ctx); }
  else if (st.juego === "ruleta") { if (st.bets[u]) { ctx.credit(u, st.bets[u].reduce(function (x, b) { return x + b.m; }, 0)); delete st.bets[u]; } }
  else if (st.juego === "blackjack") { if (st.fase === "apuestas" && st.bets[u]) { ctx.credit(u, st.bets[u]); delete st.bets[u]; } }
  s.left = true; if (E.tick) E.tick(st, now, ctx); return OK;
}
var core = { Mesas: Mesas, join: join, leave: leave, rlPaga: rlPaga, rlValida: rlValida, rlColor: rlColor, bjVal: bjVal, eval5: eval5, best: best, cmp: cmp, handName: handName, deck: deck };
if (typeof module !== "undefined" && module.exports) module.exports = core;
root.MesasCore = core;
})(typeof window !== "undefined" ? window : globalThis);
