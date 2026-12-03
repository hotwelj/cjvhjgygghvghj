/* Texas Hold'em contra compus — práctica con fichas de mentira (no tocan tus fichas del casino) */
(function (root) {
"use strict";
var P = root.CasinoUI ? root.CasinoUI.poker : null;
function deck() { var d = []; "SHDC".split("").forEach(function (s) { ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"].forEach(function (r) { d.push(r + s); }); }); return d; }
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
function shuffle(d) { for (var i = d.length - 1; i > 0; i--) { var j = rnd(i + 1), t = d[i]; d[i] = d[j]; d[j] = t; } return d; }

/* ═════════ Motor ═════════ */
function Mesa(names, stack, sb, poker) {
  P = poker || P; this.sb = sb; this.bb = sb * 2; this.hand = 0; this.dealer = rnd(names.length);
  this.p = names.map(function (n, i) { return { name: n, stack: stack, cards: [], bet: 0, total: 0, folded: false, allin: false, out: false, bot: i > 0, last: "" }; });
}
Mesa.prototype.alive = function () { return this.p.filter(function (x) { return !x.out; }); };
Mesa.prototype.next = function (i, pred) { var n = this.p.length; for (var k = 1; k <= n; k++) { var j = (i + k) % n; if (pred(this.p[j], j)) return j; } return -1; };
Mesa.prototype.newHand = function () {
  var self = this; this.hand++; this.deck = shuffle(deck()); this.board = []; this.street = 0; this.over = null; this.log = [];
  this.p.forEach(function (x) { x.cards = []; x.bet = 0; x.total = 0; x.folded = x.out; x.allin = false; x.last = ""; x.show = false; x.raised = false; }); this.lastRaiser = null;
  this.dealer = this.next(this.dealer, function (x) { return !x.out; });
  var heads = this.alive().length === 2;
  var sbI = heads ? this.dealer : this.next(this.dealer, function (x) { return !x.out; }), bbI = this.next(sbI, function (x) { return !x.out; });
  this.p.forEach(function (x) { if (!x.out) x.cards = [self.deck.pop(), self.deck.pop()]; });
  this.post(sbI, this.sb, "Ciega chica"); this.post(bbI, this.bb, "Ciega grande"); this.sbI = sbI; this.bbI = bbI;
  this.curBet = this.bb; this.minRaise = this.bb;
  this.need = {}; this.p.forEach(function (x, i) { if (!x.folded && !x.allin) self.need[i] = 1; });
  this.cur = this.next(bbI, function (x) { return !x.folded && !x.allin; });
  this.check();
};
Mesa.prototype.post = function (i, amt, why) { var x = this.p[i], a = Math.min(amt, x.stack); x.stack -= a; x.bet += a; x.total += a; if (!x.stack) x.allin = true; x.last = why; };
Mesa.prototype.pot = function () { return this.p.reduce(function (s, x) { return s + x.total; }, 0); };
Mesa.prototype.legal = function (i) {
  var x = this.p[i], toCall = Math.min(this.curBet - x.bet, x.stack);
  return { fold: toCall > 0, check: toCall === 0, call: toCall, minTo: Math.min(this.curBet + this.minRaise, x.bet + x.stack), maxTo: x.bet + x.stack, canRaise: x.stack > toCall };
};
Mesa.prototype.act = function (i, a) {
  if (this.over || i !== this.cur) return false; var x = this.p[i], L = this.legal(i), self = this;
  var A = root.Aprende; if (A && !x.bot) {                    // lo que hacés vos y aprenden las compus
    if (L.call > 0 && this.lastRaiser != null && this.p[this.lastRaiser].bot && (a.k === "fold" || a.k === "call" || a.k === "raise")) A.obs("texas", "fold_raise", a.k === "fold" ? 1 : 0);
    if (a.k === "raise" && L.canRaise) x.raised = true; }
  if (a.k === "fold") { x.folded = true; x.last = "Se retira"; }
  else if (a.k === "check" || (a.k === "call" && L.call === 0)) { if (!L.check) return false; x.last = "Pasa"; }
  else if (a.k === "call") { this.put(x, L.call); x.last = x.allin ? "All-in" : "Iguala " + L.call; }
  else if (a.k === "raise") {
    if (!L.canRaise) return false; var to = Math.max(L.minTo, Math.min(L.maxTo, Math.floor(a.to || 0)));
    var inc = to - this.curBet; this.put(x, to - x.bet);
    if (inc >= this.minRaise) this.minRaise = inc;                 // un all-in corto no reabre la apuesta
    if (to > this.curBet) { this.curBet = to; this.need = {}; this.p.forEach(function (y, j) { if (j !== i && !y.folded && !y.allin) self.need[j] = 1; }); }
    x.last = x.allin ? "All-in " + to : "Sube a " + to; this.lastRaiser = i;
  } else return false;
  delete this.need[i];
  this.log.push(x.name + ": " + x.last);
  this.check(); return true;
};
Mesa.prototype.put = function (x, a) { a = Math.min(a, x.stack); x.stack -= a; x.bet += a; x.total += a; if (!x.stack) x.allin = true; };
Mesa.prototype.check = function () {
  var self = this, live = this.p.filter(function (x) { return !x.folded; });
  if (live.length === 1) return this.finish([live[0]]);
  var pending = Object.keys(this.need).filter(function (k) { var y = self.p[k]; return !y.folded && !y.allin; });
  if (pending.length) { if (!this.need[this.cur] || this.p[this.cur].folded || this.p[this.cur].allin) this.cur = this.next(this.cur, function (y, j) { return self.need[j] && !y.folded && !y.allin; }); return; }
  // terminó la ronda de apuestas
  this.p.forEach(function (y) { y.bet = 0; });
  var canAct = live.filter(function (y) { return !y.allin; }).length;
  if (this.street === 3) return this.showdown();
  this.street++; this.deck.pop();                                 // carta quemada
  if (this.street === 1) this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop()); else this.board.push(this.deck.pop());
  this.curBet = 0; this.minRaise = this.bb; this.need = {};
  if (canAct <= 1) { live.forEach(function (y) { y.show = true; }); return this.check(); }   // todos all-in: se corren las cartas
  this.p.forEach(function (y, j) { if (!y.folded && !y.allin) self.need[j] = 1; y.last = y.folded ? y.last : ""; });
  this.cur = this.next(this.dealer, function (y) { return !y.folded && !y.allin; });
};
Mesa.prototype.showdown = function () {
  var self = this, live = this.p.filter(function (x) { return !x.folded; });
  live.forEach(function (x) { x.best = P.best(x.cards.concat(self.board)); x.show = true; });
  if (root.Aprende) live.forEach(function (x) { if (!x.bot && x.raised) root.Aprende.obs("texas", "raise_bluff", x.best.v[0] <= 1 && x.best.v[1] < 12 ? 1 : 0); });   // subió y mostró poco (nada o un par chico)
  var levels = live.map(function (x) { return x.total; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
  var prev = 0, pots = [];
  levels.forEach(function (L) {
    var amt = self.p.reduce(function (s, x) { return s + Math.min(x.total, L) - Math.min(x.total, prev); }, 0);
    var elig = live.filter(function (x) { return x.total >= L; }), top = null, win = [];
    elig.forEach(function (x) { var c = top ? P.cmp(x.best.v, top) : 1; if (c > 0) { top = x.best.v; win = [x]; } else if (c === 0) win.push(x); });
    pots.push({ amt: amt, win: win }); prev = L;
  });
  var rest = this.p.reduce(function (s, x) { return s + Math.max(0, x.total - prev); }, 0); if (rest && pots.length) pots[pots.length - 1].amt += rest;
  this.pay(pots);
};
Mesa.prototype.finish = function (winners) { this.pay([{ amt: this.pot(), win: winners }], true); };
Mesa.prototype.pay = function (pots, noShow) {
  var self = this, res = [];
  pots.forEach(function (pt) { var each = Math.floor(pt.amt / pt.win.length), extra = pt.amt - each * pt.win.length;
    pt.win.forEach(function (x, k) { var g = each + (k === 0 ? extra : 0); x.stack += g; res.push({ name: x.name, won: g, hand: x.best ? P.name(x.best.v) : "", cards: x.best ? x.best.cartas : [] }); }); });
  this.p.forEach(function (x) { if (!x.out && x.stack <= 0) x.out = true; });
  var merged = {}; res.forEach(function (r) { if (!merged[r.name]) merged[r.name] = { name: r.name, won: 0, hand: r.hand, cards: r.cards }; merged[r.name].won += r.won; });
  this.over = { winners: Object.keys(merged).map(function (k) { return merged[k]; }), noShow: !!noShow };
  this.cur = -1;
};

/* ═════════ Compu ═════════ */
function equity(cards, board, nOpp, iters) {
  var used = {}; cards.concat(board).forEach(function (c) { used[c] = 1; });
  var rest = deck().filter(function (c) { return !used[c]; }), win = 0;
  for (var it = 0; it < iters; it++) {
    var d = rest.slice(), k, take = function () { var j = Math.floor(Math.random() * d.length), c = d[j]; d[j] = d[d.length - 1]; d.pop(); return c; };
    var b = board.slice(); while (b.length < 5) b.push(take());
    var me = P.best(cards.concat(b)).v, best = 1;
    for (k = 0; k < nOpp; k++) { var o = P.best([take(), take()].concat(b)).v, c = P.cmp(me, o); if (c < 0) { best = 0; break; } if (c === 0) best = Math.min(best, 0.5); }
    win += best;
  }
  return win / iters;
}
/* Estilos de juego de las compus (como en una mesa de verdad):
   roca: juega pocas manos y solo apuesta con juego · tiburón: agresivo pero con criterio · maníaco: sube con cualquier cosa
   pescador: paga todo para ver · zorro: se hace el que no tiene y después sube */
var ESTILOS = {
  roca: { loose: -0.07, bluff: 0.02, aggr: 0.6, slow: 0.05, hero: 0.02, frase: ["Esta la pago.", "Me retiro, no da."] },
  tiburon: { loose: 0.0, bluff: 0.1, aggr: 1.05, slow: 0.15, hero: 0.06, frase: ["Subo. ¿Te animás?", "Vamos a ver qué tenés."] },
  maniaco: { loose: 0.12, bluff: 0.24, aggr: 1.45, slow: 0.02, hero: 0.12, frase: ["¡Subo! Esto no se mira, se juega.", "All-in y que sea lo que sea 😎"] },
  pescador: { loose: 0.16, bluff: 0.03, aggr: 0.45, slow: 0.05, hero: 0.2, frase: ["Pago, quiero ver.", "Yo sigo, me gusta mirar."] },
  zorro: { loose: 0.03, bluff: 0.13, aggr: 1.0, slow: 0.35, hero: 0.08, frase: ["Paso… por ahora.", "Mmm, interesante."] }
};
var BOT_ESTILO = { Rulo: "tiburon", Pocha: "zorro", Tano: "maniaco", Mecha: "roca", Chelo: "pescador" };
function botDecide(m, i, dif, est) {
  var x = m.p[i], L = m.legal(i), nOpp = m.p.filter(function (y, j) { return j !== i && !y.folded; }).length;
  var E = ESTILOS[est || BOT_ESTILO[x.name] || "tiburon"] || ESTILOS.tiburon;
  var cfg = dif === "facil" ? { it: 80, noise: 0.22, k: 0.6 } : dif === "dificil" ? { it: 260, noise: 0.03, k: 1 } : { it: 150, noise: 0.1, k: 0.85 };
  var eq = equity(x.cards, m.board, nOpp, cfg.it) + (Math.random() - 0.5) * 2 * cfg.noise, pot = m.pot();
  var odds = L.call / Math.max(1, pot + L.call), R = Math.random();
  var strong = eq > (nOpp > 2 ? 0.45 : nOpp === 2 ? 0.55 : 0.66) - (E.aggr - 1) * 0.06;
  var scared = m.p.some(function (y, j) { return j !== i && !y.folded && y.allin; });            // alguien fue all-in: menos faroles
  // lo aprendido de vos: si te retirás seguido cuando te suben, te farolea más; si subís de farol, te paga más liviano
  var A = root.Aprende, you = m.p.filter(function (y) { return !y.bot; })[0], vsYou = you && !you.folded && dif !== "facil" && A;
  var PW = vsYou ? A.peso(dif) : 0, foldK = vsYou ? 1 + (Math.max(0.6, Math.min(1.8, A.rate("texas", "fold_raise", 0.35, 6) / 0.35)) - 1) * PW : 1, bluffY = vsYou ? 0.2 + (A.rate("texas", "raise_bluff", 0.2, 6) - 0.2) * PW : 0.2;
  var bluffNow = !scared && m.street < 3 && R < E.bluff * cfg.k * foldK * (nOpp > 2 ? 0.5 : 1);
  var semi = !scared && m.street >= 1 && m.street < 3 && eq > 0.32 && eq < 0.5 && R < E.bluff * 1.4 * cfg.k;   // proyecto: sube para robar o completar
  if (L.canRaise && strong && eq > 0.82 && m.street < 2 && R < E.slow) { x.say = "Paso… por ahora."; return L.check ? { k: "check" } : { k: "call" }; }   // se hace el que no tiene
  if (L.canRaise && (strong && R < 0.75 * Math.min(1.25, E.aggr) || bluffNow || semi)) {
    var size = eq > 0.8 ? pot : Math.round(pot * (0.45 + Math.random() * 0.3) * (E.aggr > 1.2 ? 1.35 : 1));
    var to = Math.max(L.minTo, m.curBet + Math.max(m.bb, size)); if ((eq > 0.9 && m.street >= 2 && R < 0.4) || (E.aggr > 1.3 && R < 0.06)) to = L.maxTo;
    if (Math.random() < 0.3) x.say = E.frase[0]; if (to >= L.maxTo && E.frase[1]) x.say = E.frase[1];
    return { k: "raise", to: to };
  }
  if (L.check) return { k: "check" };
  var need = odds + (dif === "dificil" ? 0.03 : 0) - E.loose * cfg.k - (vsYou && m.lastRaiser === m.p.indexOf(you) ? Math.max(-0.05, Math.min(0.12, (bluffY - 0.2) * 0.4)) : 0);
  if (eq >= need || (eq > need - 0.12 && R < E.hero * cfg.k)) { if (eq < need && Math.random() < 0.5) x.say = E.frase[0]; return { k: "call" }; }   // a veces paga para "ver si es mentira"
  return { k: "fold" };
}
var core = { ESTILOS: ESTILOS, Mesa: Mesa, botDecide: botDecide, equity: equity };
if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }

/* ═════════ Vista ═════════ */
var U = root.CasinoUI, BOTS = ["Rulo", "Pocha", "Tano", "Mecha", "Chelo"];
function Solo(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.n = (api.store("tx_rivales") || 3); this.dif = api.store("tx_dif") || "normal";
  var w = el("div", "so-wrap cx tx"); rootEl.appendChild(w); this.w = w;
  var cfg = el("div", "so-top");
  var seg = function (label, vals, cur, fn) { var s = el("div", "on-seg"); s.setAttribute("aria-label", label); vals.forEach(function (v) { var b = el("button", null, v[1]); b.type = "button"; b.setAttribute("aria-pressed", String(cur === v[0])); b.onclick = function () { [].forEach.call(s.children, function (z) { z.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); fn(v[0]); }; s.appendChild(b); }); return s; };
  cfg.appendChild(seg("Rivales", [[1, "1 rival"], [3, "3 rivales"], [5, "5 rivales"]], this.n, function (v) { self.n = v; api.store("tx_rivales", v); self.start(); }));
  cfg.appendChild(seg("Dificultad", [["facil", "Fácil"], ["normal", "Normal"], ["dificil", "Difícil"]], this.dif, function (v) { self.dif = v; api.store("tx_dif", v); self.start(); }));
  w.appendChild(cfg);
  w.appendChild(el("p", "cx-note tx-note", "Práctica: arrancan todos con 1.000 fichas de mentira, ciegas 10/20. No usa tus fichas del casino."));
  this.table = el("div", "cx-table tx-table"); w.appendChild(this.table);
  this.center = el("div", "tx-center"); this.board = el("div", "cx-hand board"); this.potEl = el("div", "tx-pot"); this.center.appendChild(this.potEl); this.center.appendChild(this.board); this.table.appendChild(this.center);
  this.ban = U.banner(api, this.table);
  this.act = el("div", "cx-actions tx-act"); w.appendChild(this.act);
  this.sheet = U.pokerSheet(api, w, { note: "Se arma la mejor jugada de 5 cartas con tus 2 y las 5 de la mesa." });
  this.start();
}
Solo.prototype.start = function () {
  clearTimeout(this.t); if (root.Aprende) root.Aprende.fetchGlobal(); var names = ["vos"].concat(BOTS.slice(0, this.n)), self = this;
  this.m = new Mesa(names, 1000, 10, U.poker); this.seats = [];
  [].slice.call(this.table.querySelectorAll(".tx-seat")).forEach(function (s) { s.remove(); });
  names.forEach(function (n, i) { var s = self.api.el("div", "tx-seat s" + names.length + "-" + i); s.innerHTML = '<div class="tx-cards"></div><div class="tx-name"></div><div class="tx-stack"></div><div class="tx-say"></div><div class="tx-bet"></div>'; self.table.appendChild(s); self.seats.push(s); });
  this.ban.hide(); this.deal();
};
Solo.prototype.deal = function () { this.m.newHand(); this.prevBoard = []; this.api.sfx("click"); this.paint(); this.loop(); };
Solo.prototype.loop = function () {
  var self = this, m = this.m; clearTimeout(this.t);
  if (m.over) return this.endHand();
  if (m.p[m.cur].bot) { this.t = setTimeout(function () { m.p.forEach(function (y) { y.say = ""; }); var a = botDecide(m, m.cur, self.dif); m.act(m.cur, a); self.api.sfx(a.k === "fold" ? "tick" : "place"); self.paint(); self.loop(); }, 650 + Math.random() * 600); }
};
Solo.prototype.you = function (a) { if (this.m.cur !== 0 || this.m.over) return; if (this.m.act(0, a)) { this.api.sfx("place"); this.paint(); this.loop(); } };
Solo.prototype.paint = function () {
  var m = this.m, self = this, el = this.api.el;
  U.hand(this.board, m.board, this.prevBoard); this.prevBoard = m.board.slice();
  this.potEl.textContent = "Pozo: " + U.fmt(m.pot());
  if (this.sheet) this.sheet.mark(m.p[0] && m.p[0].cards.length && !m.p[0].folded ? U.poker.current(m.p[0].cards.concat(m.board)) : "");
  m.p.forEach(function (x, i) {
    var s = self.seats[i], cs = s.querySelector(".tx-cards"); s.classList.toggle("turn", m.cur === i && !m.over); s.classList.toggle("folded", x.folded && !x.out); s.classList.toggle("out", x.out);
    s.classList.toggle("dealer", m.dealer === i);
    var show = i === 0 || (m.over && x.show && !m.over.noShow);
    var want = x.cards.length ? (show ? x.cards : ["??", "??"]) : [], key = want.join();
    if (cs.dataset.k !== key) { cs.dataset.k = key; U.hand(cs, want, []); }
    s.querySelector(".tx-name").textContent = i === 0 ? "Vos" : x.name;
    s.querySelector(".tx-stack").textContent = x.out ? "Afuera" : U.fmt(x.stack);
    s.querySelector(".tx-say").textContent = x.say && x.last ? x.last + " · " + x.say : x.last || ""; s.querySelector(".tx-bet").textContent = x.bet ? U.fmt(x.bet) : "";
  });
  // acciones
  this.act.innerHTML = "";
  if (m.over || m.cur !== 0) { if (!m.over) this.act.appendChild(el("p", "cx-rule", "Juega " + (m.p[m.cur] ? m.p[m.cur].name : "…") + "…")); return; }
  var L = m.legal(0), B = function (t, cls, fn) { var b = el("button", "on-btn " + cls, t); b.type = "button"; b.onclick = fn; self.act.appendChild(b); return b; };
  if (L.fold) B("Retirarse", "red", function () { self.you({ k: "fold" }); });
  if (L.check) B("Pasar", "ghost", function () { self.you({ k: "check" }); }); else B("Igualar " + U.fmt(L.call), "", function () { self.you({ k: "call" }); });
  if (L.canRaise) {
    var wrap = el("div", "tx-raise"), rg = el("input"); rg.type = "range"; rg.min = L.minTo; rg.max = L.maxTo; rg.step = 10; rg.value = Math.min(L.maxTo, Math.max(L.minTo, Math.round(m.pot() * 0.66 + m.curBet))); rg.setAttribute("aria-label", "Monto para subir");
    var bt = el("button", "on-btn green"); bt.type = "button"; var upd = function () { var v = +rg.value; bt.textContent = (v >= L.maxTo ? "All-in " : "Subir a ") + U.fmt(v); }; rg.oninput = upd; upd();
    bt.onclick = function () { self.you({ k: "raise", to: +rg.value }); };
    var q = el("div", "tx-q"); [["½ pozo", 0.5], ["Pozo", 1], ["All-in", 99]].forEach(function (x) { var b = el("button", "on-btn small ghost", x[0]); b.type = "button"; b.onclick = function () { rg.value = x[1] > 10 ? L.maxTo : Math.min(L.maxTo, Math.max(L.minTo, Math.round(m.curBet + m.pot() * x[1]))); upd(); }; q.appendChild(b); });
    wrap.appendChild(q); wrap.appendChild(rg); wrap.appendChild(bt); this.act.appendChild(wrap);
  }
};
Solo.prototype.endHand = function () {
  var m = this.m, self = this, o = m.over; this.paint(); if (root.Aprende && m.hand % 5 === 0) root.Aprende.flush("texas");
  var w = o.winners.map(function (x) { return (x.name === "vos" ? "Ganaste" : x.name + " gana") + " " + U.fmt(x.won) + (x.hand && !o.noShow ? " con " + x.hand.toLowerCase() : ""); }).join(" · ");
  var you = o.winners.some(function (x) { return x.name === "vos"; }); this.ban.show(w, you ? "win" : "lose"); this.api.sfx(you ? "win" : "tick");
  if (!o.noShow) m.p.forEach(function (x, i) { var win = o.winners.filter(function (z) { return z.name === x.name; })[0]; if (win) [].forEach.call(self.seats[i].querySelectorAll(".cx-card"), function (c, k) { c.classList.add("best"); }); });
  var alive = m.alive();
  if (m.p[0].out || alive.length === 1) {
    var won = !m.p[0].out; this.act.innerHTML = ""; var msg = this.api.el("p", "cx-rule", won ? "¡Te llevaste todas las fichas de la mesa!" : "Te quedaste sin fichas.");
    var b = this.api.el("button", "on-btn green", "Jugar otra vez"); b.type = "button"; b.onclick = function () { self.start(); }; this.act.appendChild(msg); this.act.appendChild(b);
    this.api.sfx(won ? "win" : "lose"); if (won) this.api.best("texas_" + this.dif, 1); return;
  }
  this.act.innerHTML = ""; var nb = this.api.el("button", "on-btn", "Siguiente mano"); nb.type = "button"; nb.onclick = function () { clearTimeout(self.t); self.ban.hide(); self.deal(); }; this.act.appendChild(nb);
  this.t = setTimeout(function () { self.ban.hide(); self.deal(); }, 5200);
};
Solo.prototype.pause = function () { clearTimeout(this.t); this.held = true; };
Solo.prototype.resume = function () { if (!this.held) return; this.held = false; var self = this; if (this.m && this.m.over) this.t = setTimeout(function () { self.ban.hide(); self.deal(); }, 2500); else this.loop(); };
Solo.prototype.destroy = function () { clearTimeout(this.t); };
root.OnlineGames.register("texas", { Solo: Solo });
})(typeof window !== "undefined" ? window : globalThis);
