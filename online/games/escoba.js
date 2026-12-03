/* Escoba de 15 — 2 jugadores, mazo español de 40 cartas */
(function (root) {
"use strict";
function num(c) { return parseInt(c, 10); }
function suit(c) { return c.slice(-1); }
function val(c) { var n = num(c); return n <= 7 ? n : n - 2; }          // sota 8, caballo 9, rey 10
function deck() { var d = [], s = ["o", "c", "e", "b"], n = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]; for (var i = 0; i < 4; i++) for (var j = 0; j < 10; j++) d.push(n[j] + s[i]); return d; }
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
/* todas las combinaciones de la mesa que con la carta suman 15 */
function combos(table, card) {
  var need = 15 - val(card), out = [], n = table.length;
  for (var m = 1; m < (1 << n); m++) { var s = 0, pick = []; for (var i = 0; i < n; i++) if (m & (1 << i)) { s += val(table[i]); pick.push(i); } if (s === need) out.push(pick); }
  return out;
}
/* la mejor jugada para la pista: escoba > 7 de oro > sietes > oros > más cartas */
function bestMove(table, hand) {
  var best = null, bs = -1;
  hand.forEach(function (c) { combos(table, c).forEach(function (p) {
    var cards = p.map(function (i) { return table[i]; }).concat([c]), sc = cards.length;
    if (p.length === table.length) sc += 100; cards.forEach(function (x) { if (x === "7o") sc += 40; if (num(x) === 7) sc += 12; if (suit(x) === "o") sc += 5; });
    var rest = table.filter(function (x, i) { return p.indexOf(i) < 0; }), rs = rest.reduce(function (a, x) { return a + val(x); }, 0);
    if (rest.length && rs >= 5 && rs <= 14) sc -= 9;                                  // no dejarle la escoba servida al rival
    if (rest.some(function (x) { return num(x) === 7; })) sc -= 3;                     // ni un siete suelto
    if (sc > bs) { bs = sc; best = { card: c, pick: p }; }
  }); });
  return best;
}
function handScore(piles, escobas) {
  var r = [{ escobas: escobas[0], cartas: 0, oros: 0, siete: 0, sietes: 0, tot: 0 }, { escobas: escobas[1], cartas: 0, oros: 0, siete: 0, sietes: 0, tot: 0 }];
  var c = piles.map(function (p) { return p.length; }), o = piles.map(function (p) { return p.filter(function (x) { return suit(x) === "o"; }).length; }), s = piles.map(function (p) { return p.filter(function (x) { return num(x) === 7; }).length; });
  if (c[0] !== c[1]) r[c[0] > c[1] ? 0 : 1].cartas = 1;
  if (o[0] !== o[1]) r[o[0] > o[1] ? 0 : 1].oros = 1;
  if (s[0] !== s[1]) r[s[0] > s[1] ? 0 : 1].sietes = 1;
  [0, 1].forEach(function (k) { if (piles[k].indexOf("7o") > -1) r[k].siete = 1; r[k].tot = r[k].escobas + r[k].cartas + r[k].oros + r[k].siete + r[k].sietes; r[k].nCartas = c[k]; r[k].nOros = o[k]; r[k].nSietes = s[k]; });
  return r;
}
var core = { val: val, combos: combos, bestMove: bestMove, handScore: handScore, deck: deck };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; this.target = api.opts && api.opts.puntos === 21 ? 21 : 15; this.rand = api._rand || rnd; this.pj = root.Personajes ? root.Personajes.asignar(api.seats, api.opts, api.me) : []; }
Host.prototype.start = function () { this.score = [0, 0]; this.dealer = this.rand(2); this.over = null; this.hid = 0; this.paused = null; this.newHand(); };
Host.prototype.newHand = function () {
  var d = deck(), i, j, t; for (i = d.length - 1; i > 0; i--) { j = this.rand(i + 1); t = d[i]; d[i] = d[j]; d[j] = t; }
  this.deck = d; this.hid++; this.piles = [[], []]; this.escobas = [0, 0]; this.lastCap = -1; this.last = null; this.summary = null; this.ph = "play";
  this.hands = [this.deck.splice(0, 3), this.deck.splice(0, 3)]; this.table = this.deck.splice(0, 4);
  var sum = this.table.reduce(function (a, c) { return a + val(c); }, 0);
  if (sum === 15 || sum === 30) {                                // la mesa ya suma 15 (o 30): escoba para el que reparte
    this.piles[this.dealer] = this.table.slice(); this.escobas[this.dealer] += sum / 15; this.last = { seat: this.dealer, deal: true, took: this.table.slice(), escoba: sum / 15 }; this.table = []; this.lastCap = this.dealer;
  }
  this.turn = 1 - this.dealer; this.push();
};
Host.prototype.view = function (seat) {
  var o = 1 - seat;
  return { k: "s", ph: this.ph, hid: this.hid, score: this.score, target: this.target, dealer: this.dealer, turn: this.turn, hand: this.hands[seat], opCount: this.hands[o].length, table: this.table, deckLeft: this.deck.length,
    piles: [this.piles[0].length, this.piles[1].length], escobas: this.escobas, last: this.last, summary: this.summary, over: this.over, paused: this.paused, pj: this.pj };
};
Host.prototype.push = function () { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from);
  if (d && d.k === "pj" && seat > -1 && root.Personajes && root.Personajes.get(d.id) && this.pj[seat] !== d.id) { this.pj[seat] = d.id; this.push(); return; }
  if (seat < 0 || !d || d.k !== "play" || this.ph !== "play" || this.paused || seat !== this.turn) return;
  var h = this.hands[seat], ci = h.indexOf(d.c); if (ci < 0) return;
  var pick = Array.isArray(d.pick) ? d.pick : [], self = this;
  if (pick.some(function (i) { return !Number.isInteger(i) || i < 0 || i >= self.table.length; }) || new Set(pick).size !== pick.length) return;
  var card = d.c;
  if (pick.length) {
    var s = pick.reduce(function (a, i) { return a + val(self.table[i]); }, val(card)); if (s !== 15) { this.api.send(from, { k: "bad", why: "Eso suma " + s + ", no 15" }); return; }
    var took = pick.map(function (i) { return self.table[i]; });
    this.table = this.table.filter(function (c, i) { return pick.indexOf(i) < 0; });
    h.splice(ci, 1); this.piles[seat] = this.piles[seat].concat(took, [card]); this.lastCap = seat;
    var esc = this.table.length === 0; if (esc) this.escobas[seat]++;
    this.last = { seat: seat, card: card, took: took, escoba: esc ? 1 : 0 };
  } else { h.splice(ci, 1); this.table.push(card); this.last = { seat: seat, card: card, drop: true }; }
  this.turn = 1 - seat;
  if (!this.hands[0].length && !this.hands[1].length) {
    if (this.deck.length >= 6) { this.hands = [this.deck.splice(0, 3), this.deck.splice(0, 3)]; this.turn = 1 - this.dealer; this.last.redeal = true; }
    else return this.endHand();
  }
  this.push();
};
Host.prototype.endHand = function () {
  var self = this;
  if (this.table.length) { var to = this.lastCap >= 0 ? this.lastCap : this.dealer; this.piles[to] = this.piles[to].concat(this.table); this.last.rest = { to: to, cards: this.table.slice() }; this.table = []; }
  var r = handScore(this.piles, this.escobas); this.score[0] += r[0].tot; this.score[1] += r[1].tot; this.summary = r; this.ph = "between";
  var t = this.target, s = this.score;
  if ((s[0] >= t || s[1] >= t) && s[0] !== s[1]) { this.over = { w: s[0] > s[1] ? 0 : 1 }; this.ph = "over"; this.push(); return; }
  this.push(); var h = this.hid; this.api.timer(function () { if (self.hid !== h || self.over) return; self.dealer = 1 - self.dealer; self.newHand(); }, 8000);
};
Host.prototype.onLeave = function (u) {
  var self = this, i = this.seats.indexOf(u); if (this.over) return; this.paused = u; this.push();
  this.api.timer(function () { if (self.paused !== u) return; self.paused = null; self.over = { w: 1 - i, forfeit: true }; self.ph = "over"; self.push(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) this.paused = null; this.push(); };


/* ── Compu: levanta la mejor jugada; si no puede, tira la carta que menos le regala al rival ── */
function Bot(api) { this.api = api; this.seat = api.seats.indexOf(api.me); this.key = ""; this.dif = (api.opts || {}).dif || "normal"; }
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.ph !== "play" || d.paused || d.turn !== this.seat || !d.hand.length) return;
  var key = d.hid + ":" + d.hand.join(",") + ":" + d.table.join(","); if (key === this.key) return; this.key = key;
  var mv = bestMove(d.table, d.hand), dif = this.dif;
  if (dif !== "dificil" && mv && Math.random() < (dif === "facil" ? 0.7 : 0.2)) {   // no siempre ve la mejor: agarra una combinación cualquiera
    var all = []; d.hand.forEach(function (c) { combos(d.table, c).forEach(function (p) { all.push({ card: c, pick: p }); }); });
    if (dif === "facil" && Math.random() < 0.25) all = [];                         // y a veces ni la ve
    if (all.length) { var m = all[Math.floor(Math.random() * all.length)]; this.api.act({ k: "play", c: m.card, pick: m.pick }); return; }
    if (dif === "facil") { this.api.act({ k: "play", c: d.hand[Math.floor(Math.random() * d.hand.length)], pick: [] }); return; }
  }
  if (mv) { this.api.act({ k: "play", c: mv.card, pick: mv.pick }); return; }
  var bestC = null, bp = 1e9;
  d.hand.forEach(function (c) {
    var t = d.table.concat([c]), sum = t.reduce(function (a, x) { return a + val(x); }, 0), p = 0;
    var need = 15 - sum; if (need >= 1 && need <= 10) p += 60;          // el rival podría hacer escoba
    for (var v = 1; v <= 10; v++) if (combos(t, v <= 7 ? v + "e" : v + 2 + "e").length) p += 4;   // cuántas cartas del rival levantan algo
    if (dif === "facil") p = Math.random() * 50;
    if (c === "7o") p += 80; if (num(c) === 7) p += 25; if (suit(c) === "o") p += 8;
    p += val(c) * 0.4;
    if (p < bp) { bp = p; bestC = c; }
  });
  this.api.act({ k: "play", c: bestC, pick: [] });
};
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host, Bot: Bot }; return; }

/* ── Vista ── */
var SC = window.SpanishCards; SC.preload();
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.op = 1 - this.my; this.last = null; this.ov = null; this.selC = null; this.selT = [];
  var w = el("div", "g-wrap es"); w.style.position = "relative";
  var top = el("div", "g-top"); this.pl = api.seats.map(function (u, i) { var c = el("div", "g-player"); c.appendChild(api.avatar(u)); var t = el("div"); t.appendChild(el("div", "nm", "@" + u + (u === api.me ? " (vos)" : ""))); var pt = el("div", "pt"); t.appendChild(pt); c.appendChild(t); c._pt = pt; top.appendChild(c); return c; });
  this.table = el("div", "es-mesa"); var PJ = window.Personajes;
  this.opRow = el("div", "es-op"); this.mid = el("div", "es-mid"); this.info = el("div", "es-info");
  this.table.appendChild(this.opRow); this.table.appendChild(this.mid); this.table.appendChild(this.info);
  this.banner = el("div", "es-banner on-hidden"); this.table.appendChild(this.banner);
  this.sumEl = el("div", "es-sum"); this.sumEl.setAttribute("aria-live", "polite");
  this.hand = el("div", "es-hand"); this.hand.setAttribute("aria-label", "Tus cartas");
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  var row = el("div", "es-btns"); this.take = el("button", "on-btn green", "Levantar"); this.drop = el("button", "on-btn ghost", "Tirar a la mesa"); this.hint = el("button", "on-btn ghost small", "💡 Pista");
  [this.take, this.drop, this.hint].forEach(function (b) { b.type = "button"; row.appendChild(b); });
  this.take.onclick = function () { self.send(); }; this.drop.onclick = function () { if (self.selC) { self.selT = []; self.send(); } };
  this.hint.onclick = function () { self.showHint(); };
  this.sumBox = el("div", "es-sumbox");
  w.appendChild(top);
  if (PJ) { this.esc = new PJ.Escena(w, "es-esc"); this.esc.body.appendChild(this.table); } else w.appendChild(this.table);   // tu rival sentado enfrente, con su cara y su voz
  w.appendChild(this.status); w.appendChild(this.hand); w.appendChild(this.sumEl); w.appendChild(row);
  this.w = w; root.appendChild(w);
}
View.prototype.nm = function (s) { var u = this.api.seats[s], d = this.last, PJ = window.Personajes, P = PJ && d && d.pj && PJ.get(d.pj[s]); return /^compu\d*$/.test(u) && P ? P.nombre : "@" + u; };
View.prototype.dice = function (k, cara, prob) {         // habla el rival (su personaje), a veces
  var PJ = window.Personajes, d = this.last; if (!PJ || !this.esc || !d || !d.pj || (prob != null && Math.random() > prob)) return;
  var t = PJ.frase(d.pj[this.op] || PJ.porDefecto(this.api.seats[this.op]), k); if (t) this.esc.decir(this.op, t, cara);
};
View.prototype.mine = function () { var d = this.last; return d && d.ph === "play" && d.turn === this.my && !d.paused; };
View.prototype.send = function () { if (!this.mine() || !this.selC) return; this.api.act({ k: "play", c: this.selC, pick: this.selT.slice() }); this.take.disabled = this.drop.disabled = true; };
View.prototype.showHint = function () {
  var d = this.last; if (!this.mine()) return; var cards = this.selC ? [this.selC] : d.hand, b = core.bestMove(d.table, cards);
  if (!b) { this.api.toast(this.selC ? "Con esa carta no podés levantar nada: tirala a la mesa o elegí otra" : "No hay ninguna jugada que sume 15: tirá una carta a la mesa"); return; }
  this.selC = b.card; this.selT = b.pick.slice(); this.paint(); this.api.sfx("tick");
};
function cardBtn(el, c, cls, label) { var b = el("button", "es-card " + (cls || "")); b.type = "button"; b.innerHTML = SC.svg(c); b.setAttribute("aria-label", label || SC.name(c)); return b; }
View.prototype.paint = function () {
  var d = this.last, api = this.api, el = api.el, self = this, mine = this.mine(); if (!d) return;
  this.mid.innerHTML = "";
  if (!d.table.length) this.mid.appendChild(el("div", "es-empty", d.ph === "play" ? "Mesa vacía" : ""));
  d.table.forEach(function (c, i) {
    var on = self.selT.indexOf(i) > -1, b = cardBtn(el, c, on ? "sel" : "", SC.name(c) + " (vale " + core.val(c) + ")" + (on ? ", elegida" : ""));
    b.setAttribute("aria-pressed", String(on)); b.disabled = !mine;
    b.onclick = function () { var k = self.selT.indexOf(i); if (k > -1) self.selT.splice(k, 1); else self.selT.push(i); api.sfx("click"); self.paint(); };
    b.appendChild(el("span", "es-v", String(core.val(c)))); self.mid.appendChild(b);
  });
  this.hand.innerHTML = "";
  d.hand.forEach(function (c) {
    var on = self.selC === c, b = cardBtn(el, c, on ? "sel" : "", SC.name(c) + " (vale " + core.val(c) + ")" + (on ? ", elegida" : ""));
    b.setAttribute("aria-pressed", String(on)); b.disabled = !mine;
    b.onclick = function () { self.selC = on ? null : c; api.sfx("click"); self.paint(); };
    b.appendChild(el("span", "es-v", String(core.val(c)))); self.hand.appendChild(b);
  });
  var sum = (this.selC ? core.val(this.selC) : 0) + this.selT.reduce(function (a, i) { return a + core.val(d.table[i] || "0o"); }, 0);
  var parts = (this.selC ? [core.val(this.selC)] : []).concat(this.selT.map(function (i) { return core.val(d.table[i]); }));
  this.sumEl.className = "es-sum" + (sum === 15 ? " ok" : sum > 15 ? " over" : "");
  this.sumEl.textContent = !mine ? "" : !this.selC ? "Elegí una carta de tu mano" + (d.table.length ? " y las de la mesa que quieras sumar" : "") : parts.join(" + ") + " = " + sum + (sum === 15 ? " ✓ ¡Levantá!" : sum > 15 ? " (te pasaste)" : " (faltan " + (15 - sum) + ")");
  this.take.disabled = !mine || !this.selC || !this.selT.length || sum !== 15; this.drop.disabled = !mine || !this.selC; this.hint.disabled = !mine;
  [this.take, this.drop, this.hint].forEach(function (b) { b.style.visibility = d.ph === "play" ? "visible" : "hidden"; });
};
View.prototype.recv = function (d) {
  var api = this.api, el = api.el, self = this;
  if (d && d.k === "bad") { api.toast(d.why); api.sfx("miss"); this.paint(); return; }
  if (!d || d.k !== "s") return; var prev = this.last; this.last = d;
  var PJ = window.Personajes;
  if (PJ && this.esc && d.pj) {
    var mio = PJ.mio(api.me); if (d.pj[this.my] !== mio && !this.sentPj) { this.sentPj = 1; api.act({ k: "pj", id: mio }); }
    for (var q = 0; q < 2; q++) { var nmE = this.pl[q].querySelector(".nm"); if (nmE) nmE.textContent = this.nm(q) + (q === this.my ? " (vos)" : ""); }
    this.esc.set([{ seat: this.op, id: d.pj[this.op] || PJ.porDefecto(api.seats[this.op]), nombre: this.nm(this.op) }]); this.esc.turno(d.turn === this.op && d.ph === "play" ? this.op : -1);
    if (!prev) this.dice("hola", "feliz", 0.8);
  }
  var changed = !prev || JSON.stringify(prev.table) !== JSON.stringify(d.table) || JSON.stringify(prev.hand) !== JSON.stringify(d.hand) || prev.turn !== d.turn;
  if (changed) { this.selC = null; this.selT = []; }
  // rival
  this.opRow.innerHTML = ""; for (var i = 0; i < d.opCount; i++) { var bk = el("span", "es-bk"); bk.innerHTML = SC.back; this.opRow.appendChild(bk); }
  this.info.textContent = "Mazo: " + d.deckLeft + " cartas · Reparte " + this.nm(d.dealer);
  for (var s = 0; s < 2; s++) { this.pl[s].classList.toggle("turn", d.turn === s && d.ph === "play"); this.pl[s]._pt.textContent = d.score[s] + " / " + d.target + " pts · " + d.piles[s] + " cartas" + (d.escobas[s] ? " · " + d.escobas[s] + " escoba" + (d.escobas[s] > 1 ? "s" : "") : ""); }
  this.paint();
  // último movimiento
  var L = d.last, isNew = L && (!prev || JSON.stringify(prev.last) !== JSON.stringify(L) || prev.hid !== d.hid);
  if (isNew) {
    var who = L.seat === this.my ? "Vos" : this.nm(L.seat);
    if (L.seat === this.op) { if (L.escoba || L.deal) { this.dice("escoba", "feliz"); if (this.esc) this.esc.salto(this.op); } else if (L.took) this.dice("levanto", "feliz", 0.35); else if (L.drop) this.dice("tiro", "pensando", 0.15); }
    else if (L.escoba && this.esc) this.esc.cara(this.op, "enojado", 2400);
    if (L.deal) { api.sys("🧹 La mesa sumaba " + (L.escoba * 15) + ": escoba para " + (L.seat === this.my ? "vos" : "@" + api.seats[L.seat]) + " por repartir"); this.flash("¡Escoba de mano!", 1800); api.sfx("win"); }
    else if (L.drop) { api.sys("🃏 " + who + " tiró el " + SC.name(L.card)); api.sfx("place"); }
    else { api.sys("✋ " + who + " levantó " + L.took.map(SC.name).join(" + ") + " con el " + SC.name(L.card) + (L.escoba ? " — ¡ESCOBA!" : "")); api.sfx(L.escoba ? "win" : "deal"); if (L.escoba) this.flash("¡Escoba!", 1600); }
    if (L.redeal) api.sfx("deal");
  }
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.ph === "between" || d.ph === "over") this.status.textContent = d.ph === "over" ? "Fin de la partida" : "Fin de la mano: contando los puntos…";
  else this.status.textContent = this.mine() ? "Tu turno" : "Juega " + this.nm(d.turn);
  if (this.mine() && (!prev || prev.turn !== d.turn)) api.sfx("turn");
  this.renderSummary(d, prev);
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.flash = function (t, ms) { var b = this.banner; b.textContent = t; b.classList.remove("on-hidden"); b.style.animation = "none"; void b.offsetWidth; b.style.animation = ""; clearTimeout(this.ft); this.ft = setTimeout(function () { b.classList.add("on-hidden"); }, ms); };
View.prototype.renderSummary = function (d, prev) {
  var api = this.api, el = api.el, self = this; if (this.sumOv) { this.sumOv.remove(); this.sumOv = null; }
  if (!d.summary || d.ph === "play") return;
  var S = d.summary, box = el("div", "es-summ"), t = el("table", "on-htable");
  var rows = [["", "@" + api.seats[0], "@" + api.seats[1]], ["Escobas", S[0].escobas, S[1].escobas], ["Más cartas (" + S[0].nCartas + " – " + S[1].nCartas + ")", S[0].cartas, S[1].cartas], ["Más oros (" + S[0].nOros + " – " + S[1].nOros + ")", S[0].oros, S[1].oros], ["7 de oro", S[0].siete, S[1].siete], ["Más sietes (" + S[0].nSietes + " – " + S[1].nSietes + ")", S[0].sietes, S[1].sietes], ["Total de la mano", S[0].tot, S[1].tot]];
  rows.forEach(function (r, k) { var tr = el("tr"); r.forEach(function (c, j) { tr.appendChild(el(k === 0 || j === 0 ? "th" : "td", null, String(c))); }); t.appendChild(tr); });
  box.appendChild(el("h4", null, "Puntos de la mano")); box.appendChild(t); this.w.insertBefore(box, this.status); this.sumOv = box;
  if (!prev || prev.ph === "play") api.sys("📊 Mano: @" + api.seats[0] + " +" + S[0].tot + " · @" + api.seats[1] + " +" + S[1].tot + " (total " + d.score[0] + " – " + d.score[1] + ")");
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"), won = d.over.w === this.my; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la partida");
  api.sfx(won ? "win" : "lose"); b.appendChild(el("h3", null, won ? "¡Ganaste!" : "Perdiste")); this.dice(won ? "lose" : "win", won ? "enojado" : "feliz");
  b.appendChild(el("p", null, (d.over.forfeit ? "Tu rival se fue. " : "") + "Resultado: @" + api.seats[0] + " " + d.score[0] + " – " + d.score[1] + " @" + api.seats[1]));
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov;
};
View.prototype.destroy = function () { clearTimeout(this.ft); if (this.esc) this.esc.kill(); };
root.OnlineGames.register("escoba", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
