/* Mesas de casino en sala: Ruleta, Blackjack y Póker con amigos.
   Práctica: el host corre el motor (MesasCore) con fichas de mentira.
   Fichas del casino: todo lo decide el worker; la sala P2P solo avisa "hubo un cambio" para que cada uno pida su vista. */
(function () {
"use strict";
var Core = window.MesasCore, U = window.CasinoUI;
var JUEGO = { mruleta: "ruleta", mblackjack: "blackjack", mpoker: "poker" };
function rngCrypto() { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }

/* ═════════ Host ═════════ */
function Host(api) { this.api = api; this.j = JUEGO[api.juego]; this.real = api.opts.fichas === "reales"; }
Host.prototype.start = function () {
  var self = this, api = this.api;
  if (this.real) {
    api.server("mesa_crear", { codigo: api.code, juego: this.j, seats: api.seats }).then(function (r) {
      if (!r.ok) { api.all({ k: "err", msg: r.error || "No se pudo abrir la mesa" }); return; }
      self.id = r.mesa; self.ver = r.ver; api.all({ k: "mesa", id: r.mesa });
      api.interval(function () { self.poll(); }, 2500);           // el host empuja los tiempos (apuestas que vencen, turnos que se pasan)
    }).catch(function () { api.all({ k: "err", msg: "Sin conexión con el servidor" }); });
    return;
  }
  var E = Core.Mesas[this.j];
  this.st = E.create(api.seats, { practica: true }); this.st.bank = {};
  api.seats.forEach(function (u) { Core.join(self.st, u); self.st.bank[u] = 10000; });
  var ctx = this.ctx = { rng: rngCrypto,
    debit: function (u, a) { if (self.j === "poker") return true; if ((self.st.bank[u] || 0) < a) return false; self.st.bank[u] -= a; return true; },
    credit: function (u, a) { if (self.j === "poker") return; self.st.bank[u] = (self.st.bank[u] || 0) + a; } };
  if (this.j === "poker") api.seats.forEach(function (u) { E.act(self.st, u, { k: "sentarse" }, Date.now(), ctx); });
  this.push();
  api.interval(function () { if (E.tick(self.st, Date.now(), ctx)) self.push(); }, 400);
};
Host.prototype.poll = function () {
  var self = this; if (!this.id || this.busy) return; this.busy = true;
  this.api.server("mesa_estado", { mesa: this.id }).then(function (r) { if (r && r.ok && r.ver !== self.ver) { self.ver = r.ver; self.api.all({ k: "nudge" }); } }).catch(function () {}).then(function () { self.busy = false; });
};
Host.prototype.push = function () {
  var self = this, E = Core.Mesas[this.j], now = Date.now();
  this.api.seats.forEach(function (u) { var v = E.view(self.st, u); var bank = v.bank; delete v.bank; self.api.send(u, { k: "st", v: v, saldo: self.j === "poker" ? null : (bank || {})[u], now: now }); });
};
Host.prototype.onMsg = function (from, d) {
  if (!d) return;
  if (this.real) { if (d.k === "nudge") { this.ver = null; this.api.all({ k: "nudge" }); } if (d.k === "hola" && this.id) this.api.send(from, { k: "mesa", id: this.id }); return; }
  if (!this.st) return;
  if (d.k === "hola") { this.push(); return; }
  if (d.k !== "a" || !d.a) return;
  var E = Core.Mesas[this.j], r = E.act(this.st, from, d.a, Date.now(), this.ctx);
  if (!r.ok) this.api.send(from, { k: "bad", msg: r.error });
  this.push();
};
Host.prototype.onLeave = function (u) {
  var self = this; if (this.real) return;
  this.api.timer(function () { if (self.api.online(u)) return; Core.leave(self.st, u, Date.now(), self.ctx); self.push(); }, 30000);
};
Host.prototype.onRejoin = function (u) {
  if (this.real) { if (this.id) this.api.send(u, { k: "mesa", id: this.id }); return; }
  var s = this.st.seats.filter(function (x) { return x.u === u; })[0]; if (s) { s.left = false; s.joined = true; } this.push();
};

/* ═════════ Vista (común) ═════════ */
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.j = JUEGO[api.juego]; this.real = api.opts.fichas === "reales"; this.v = null; this.off = 0; this.prevSt = null;
  var w = el("div", "so-wrap cx mx mx-" + this.j); root.appendChild(w); this.w = w;
  var bar = el("div", "cx-bar"); this.chip = el("div", "cx-saldo"); this.chip.innerHTML = '<span class="cx-coin" aria-hidden="true"></span><span><small>' + (this.real ? "Tus fichas del casino" : this.j === "poker" ? "Fichas de práctica" : "Fichas de práctica") + '</small><b>…</b></span>';
  this.note = el("div", "cx-note", this.real ? "Se juega con tus fichas del casino: lo que ganás o perdés queda en tu saldo." : "Práctica: fichas de mentira, no tocan tu saldo del casino.");
  bar.appendChild(this.chip); bar.appendChild(this.note); w.appendChild(bar);
  this.status = el("div", "mx-status"); this.status.setAttribute("aria-live", "polite"); w.appendChild(this.status);
  this.body = el("div", "mx-body"); w.appendChild(this.body);
  this.ctl = el("div", "mx-ctl"); w.appendChild(this.ctl);
  this.logEl = el("div", "mx-log"); w.appendChild(this.logEl);
  this.R = this.j === "ruleta" ? new RuletaUI(this) : this.j === "blackjack" ? new BlackjackUI(this) : new PokerUI(this);
  this.clock = setInterval(function () { self.tickClock(); }, 250);
  if (this.real) { this.status.textContent = "Abriendo la mesa…"; this.pollT = setInterval(function () { if (self.id) self.fetch(); }, 7000); }
  api.act({ k: "hola" });
}
View.prototype.recv = function (d) {
  var self = this; if (!d) return;
  if (d.k === "st") return this.render(d.v, d.saldo, d.now);
  if (d.k === "bad") { this.api.toast(d.msg || "No se pudo"); return; }
  if (d.k === "err") { this.status.textContent = d.msg; this.api.toast(d.msg); return; }
  if (d.k === "mesa" && this.real) { if (this.id === d.id) return; this.id = d.id; this.call("mesa_unirse", {}); return; }
  if (d.k === "nudge" && this.real) { clearTimeout(this.nt); this.nt = setTimeout(function () { self.fetch(); }, 120); }
};
View.prototype.fetch = function () { if (this.fetching) { this.again = true; return; } this.call("mesa_estado", {}); };
View.prototype.call = function (action, extra, nudge) {
  var self = this, data = Object.assign({ mesa: this.id }, extra || {}); if (action === "mesa_estado") this.fetching = true;
  return this.api.server(action, data).then(function (r) {
    if (r && r.v) self.render(r.v, r.saldo, r.now);
    if (!r || !r.ok) { if (r && r.error && action !== "mesa_estado") self.api.toast(r.error); return r; }
    if (nudge) self.api.act({ k: "nudge" });
    return r;
  }).catch(function () { self.api.toast("Sin conexión con el servidor"); }).then(function (r) { if (action === "mesa_estado") { self.fetching = false; if (self.again) { self.again = false; self.fetch(); } } return r; });
};
View.prototype.act = function (a) {
  if (this.real) return this.call("mesa_accion", { a: a }, true);
  this.api.act({ k: "a", a: a }); return Promise.resolve({ ok: true });
};
View.prototype.render = function (v, saldo, now) {
  if (!v) return; var prev = this.v; this.v = v; if (now) this.off = now - Date.now();
  if (saldo != null) { var b = this.chip.querySelector("b"), old = this.saldo; b.textContent = U.fmt(saldo); if (old != null && saldo !== old) { this.chip.classList.remove("up", "down"); void this.chip.offsetWidth; this.chip.classList.add(saldo > old ? "up" : "down"); } this.saldo = saldo; }
  else if (this.j === "poker") { var me = (v.seats || []).filter(function (s) { return s.u === this.api.me; }, this)[0]; this.chip.querySelector("b").textContent = me ? U.fmt(me.stack) + " en la mesa" : "—"; }
  if (v.cerrada) { this.status.textContent = "La mesa se cerró. Las fichas en juego se devolvieron."; this.ctl.innerHTML = ""; this.body.classList.add("closed"); return; }
  this.logEl.textContent = (v.log || []).slice(-3).join(" · ");
  this.R.render(v, prev);
};
View.prototype.left = function () { var v = this.v; if (!v || !v.deadline) return 0; return Math.max(0, Math.ceil((v.deadline - (Date.now() + this.off)) / 1000)); };
View.prototype.tickClock = function () { if (this.R.clock) this.R.clock(this.left()); };
View.prototype.destroy = function () {
  clearInterval(this.clock); clearInterval(this.pollT); clearTimeout(this.nt); if (this.R.destroy) this.R.destroy();
  if (this.real && this.id) { if (this.api.isHost) this.api.server("mesa_cerrar", { mesa: this.id }).catch(function () {}); else this.api.server("mesa_salir", { mesa: this.id }).catch(function () {}); }
};
function btn(el, t, cls, fn) { var b = el("button", "on-btn " + (cls || ""), t); b.type = "button"; b.onclick = fn; return b; }
function seatsList(V, v, extra) {
  var el = V.api.el, box = el("div", "mx-seats");
  v.seats.forEach(function (s) { if (!s.joined && !V.real) return; var it = el("div", "mx-seat" + (s.u === V.api.me ? " me" : "") + (s.left ? " gone" : "") + (!s.joined ? " wait" : ""));
    it.appendChild(V.api.avatar(s.u)); var t = el("div", "mx-st"); t.appendChild(el("b", null, "@" + s.u + (s.u === V.api.me ? " (vos)" : ""))); var sub = el("small", null, s.left ? "Se fue" : !s.joined ? "Entrando…" : ""); t.appendChild(sub); it.appendChild(t);
    if (extra) extra(s, it, sub); box.appendChild(it); });
  return box;
}

/* ═════════ Ruleta ═════════ */
var ORDEN = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
function RuletaUI(V) {
  var el = V.api.el, self = this; this.V = V; this.rot = 0; this.pending = []; this.shown = 0;
  var t = el("div", "cx-table rl"); V.body.appendChild(t);
  var top = el("div", "rl-top"); t.appendChild(top);
  this.cv = el("canvas", "rl-wheel"); this.cv.width = 520; this.cv.height = 520; this.cv.setAttribute("aria-hidden", "true"); top.appendChild(this.cv);
  var side = el("div", "rl-side"); top.appendChild(side);
  this.res = el("div", "rl-res", "—"); side.appendChild(this.res); this.histEl = el("div", "rl-hist"); side.appendChild(this.histEl);
  this.cd = el("div", "mx-cd"); side.appendChild(this.cd);
  this.ban = U.banner(V.api, t);
  this.seatsBox = el("div"); V.body.appendChild(this.seatsBox);
  var bw = el("div", "rl-boardw"), b = el("div", "rl-board"); bw.appendChild(b); V.body.appendChild(bw); this.cells = {};
  var add = function (key, label, cls, style, aria) { var c = el("button", "rl-c " + (cls || ""), label); c.type = "button"; c.setAttribute("aria-label", aria || label); if (style) c.style.cssText = style; c.onclick = function () { self.place(key); }; b.appendChild(c); self.cells[key] = c; };
  var color = function (n) { return Core.rlColor(n); };
  add("pleno:0", "0", "verde", "grid-row:1/4;grid-column:1", "Pleno al 0");
  for (var n = 1; n <= 36; n++) add("pleno:" + n, String(n), color(n), "grid-row:" + (3 - ((n - 1) % 3)) + ";grid-column:" + (Math.ceil(n / 3) + 1), "Pleno al " + n);
  [3, 2, 1].forEach(function (c, i) { add("columna:" + c, "2 a 1", "out", "grid-row:" + (i + 1) + ";grid-column:14", "Columna " + c); });
  [1, 2, 3].forEach(function (d) { add("docena:" + d, ["1ra 12", "2da 12", "3ra 12"][d - 1], "out", "grid-row:4;grid-column:" + (2 + (d - 1) * 4) + "/span 4", "Docena " + d); });
  [["mitad:menor", "1-18", "Del 1 al 18"], ["paridad:par", "Par", "Par"], ["color:rojo", "◆", "Rojo"], ["color:negro", "◆", "Negro"], ["paridad:impar", "Impar", "Impar"], ["mitad:mayor", "19-36", "Del 19 al 36"]].forEach(function (x, i) {
    add(x[0], x[1], "out" + (x[0] === "color:rojo" ? " rojo" : x[0] === "color:negro" ? " negro" : ""), "grid-row:5;grid-column:" + (2 + i * 2) + "/span 2", x[2]); });
  this.pick = U.betPicker(V.api, { def: 50, label: "Ficha" }); this.pick.el.classList.add("rl-pick"); V.ctl.appendChild(this.pick.el);
  var row = el("div", "cx-actions"); V.ctl.appendChild(row);
  this.bSend = btn(el, "Apostar", "", function () { self.send(); }); this.bReady = btn(el, "¡Listo, que gire!", "green", function () { self.ready(); });
  this.bClear = btn(el, "Sacar mis fichas", "ghost", function () { self.V.act({ k: "quitar" }); self.pending = []; self.paintBoard(); });
  [this.bSend, this.bReady, this.bClear].forEach(function (x) { row.appendChild(x); });
  V.ctl.appendChild(el("p", "so-help", "Tocá el paño para armar tu apuesta y mandala con Apostar. Cuando todos tocan Listo (o se acaba el tiempo), gira. Pleno 35 a 1, docena y columna 2 a 1, el resto 1 a 1."));
  this.draw();
}
RuletaUI.prototype.place = function (k) { var v = this.pick.get(); if (this.pendTotal() + v > 10000) return this.V.api.toast("Máximo 10.000 por giro"); this.pending.push([k, v]); this.V.api.sfx("click"); this.paintBoard(); };
RuletaUI.prototype.pendTotal = function () { return this.pending.reduce(function (s, x) { return s + x[1]; }, 0); };
RuletaUI.prototype.send = function () {
  if (!this.pending.length) return this.V.api.toast("Primero tocá el paño"); var m = {};
  this.pending.forEach(function (x) { m[x[0]] = (m[x[0]] || 0) + x[1]; });
  var aps = Object.keys(m).map(function (k) { var p = k.split(":"), t = p[0]; return { t: t, v: t === "pleno" || t === "docena" || t === "columna" ? +p[1] : p[1], m: Math.min(5000, m[k]) }; });
  var self = this; this.pending = []; this.paintBoard(); this.V.act({ k: "apostar", apuestas: aps }); this.V.api.sfx("place");
};
RuletaUI.prototype.ready = function () { if (this.pending.length) this.send(); this.V.act({ k: "listo" }); };
RuletaUI.prototype.paintBoard = function () {
  var v = this.V.v, mine = {}, all = {}, me = this.V.api.me;
  if (v) Object.keys(v.bets).forEach(function (u) { v.bets[u].forEach(function (b) { var k = b.t + ":" + b.v; all[k] = (all[k] || 0) + b.m; if (u === me) mine[k] = (mine[k] || 0) + b.m; }); });
  this.pending.forEach(function (x) { mine[x[0]] = (mine[x[0]] || 0) + x[1]; });
  for (var k in this.cells) { var c = this.cells[k], val = mine[k], other = (all[k] || 0) - ((v && v.bets[me]) ? (v.bets[me].filter(function (b) { return b.t + ":" + b.v === k; }).reduce(function (s, b) { return s + b.m; }, 0)) : 0), tag = c.querySelector(".rl-chip"), ot = c.querySelector(".rl-chip.o");
    if (val) { if (!tag || tag.classList.contains("o")) { tag = document.createElement("span"); tag.className = "rl-chip"; c.appendChild(tag); } tag.textContent = val >= 1000 ? (val / 1000) + "k" : val; } else if (tag && !tag.classList.contains("o")) tag.remove();
    if (other > 0) { if (!ot) { ot = document.createElement("span"); ot.className = "rl-chip o"; c.appendChild(ot); } ot.textContent = "●"; ot.title = "Otros apostaron " + other; } else if (ot) ot.remove(); }
  this.bSend.disabled = !this.pending.length; this.bSend.textContent = this.pending.length ? "Apostar " + U.fmt(this.pendTotal()) : "Apostar";
};
RuletaUI.prototype.render = function (v, prev) {
  var V = this.V, me = V.api.me, self = this;
  this.seatsBox.innerHTML = ""; this.seatsBox.appendChild(seatsList(V, v, function (s, it, sub) {
    var tot = (v.bets[s.u] || []).reduce(function (x, b) { return x + b.m; }, 0); if (s.joined && !s.left) sub.textContent = (tot ? "Apostó " + U.fmt(tot) : "Sin apostar") + (v.listo[s.u] ? " · listo ✓" : "");
    if (v.last && v.last.res[s.u] && v.last.ronda === v.ronda - 1) { var r = v.last.res[s.u], net = r.cobro - r.apostado; var tg = V.api.el("span", "mx-tag " + (net > 0 ? "win" : net < 0 ? "lose" : ""), (net > 0 ? "+" : net < 0 ? "−" : "") + U.fmt(Math.abs(net))); it.appendChild(tg); } }));
  this.bReady.disabled = !!v.listo[me]; this.bReady.textContent = v.listo[me] ? "Listo ✓ (esperando)" : "¡Listo, que gire!";
  this.bClear.disabled = !(v.bets[me] && v.bets[me].length);
  this.paintBoard();
  if (v.last && v.last.ronda !== this.shown) {
    var first = !this.shown; this.shown = v.last.ronda;
    var show = function () { self.res.textContent = v.last.numero; self.res.className = "rl-res " + v.last.color; self.histEl.innerHTML = ""; v.hist.slice(0, 12).forEach(function (n) { self.histEl.appendChild(V.api.el("span", Core.rlColor(n), String(n))); });
      var mine = v.last.res[me]; if (mine) { var net = mine.cobro - mine.apostado; self.ban.show("Salió el " + v.last.numero + " " + v.last.color + (net > 0 ? " · ganaste " + U.fmt(net) : mine.cobro ? " · recuperaste " + U.fmt(mine.cobro) : " · perdiste " + U.fmt(mine.apostado)), net > 0 ? "win" : net < 0 ? "lose" : ""); V.api.sfx(net > 0 ? "win" : "lose"); }
      else self.ban.show("Salió el " + v.last.numero + " " + v.last.color, ""); };
    if (first) { this.rot = -ORDEN.indexOf(v.last.numero) * 2 * Math.PI / 37; this.draw(); show(); } else this.spin(v.last.numero, show);
  }
};
RuletaUI.prototype.clock = function (s) { var v = this.V.v; this.cd.textContent = v && v.deadline && s > 0 ? "Gira en " + s + " s" : v && Object.keys(v.bets).length ? "Esperando que todos estén listos" : "Esperando apuestas"; };
RuletaUI.prototype.draw = function (ballAng) {
  var c = this.cv.getContext("2d"), R = 260, n = 37, a0 = this.rot; c.clearRect(0, 0, 520, 520); c.save(); c.translate(R, R);
  c.beginPath(); c.arc(0, 0, R - 2, 0, 7); var g = c.createRadialGradient(0, 0, 60, 0, 0, R); g.addColorStop(0, "#5b3416"); g.addColorStop(1, "#2a160a"); c.fillStyle = g; c.fill();
  for (var i = 0; i < n; i++) { var s = a0 + i * 2 * Math.PI / n - Math.PI / 2 - Math.PI / n, e = s + 2 * Math.PI / n, num = ORDEN[i];
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R - 22, s, e); c.closePath(); c.fillStyle = num === 0 ? "#15803d" : Core.rlColor(num) === "rojo" ? "#b91c1c" : "#111827"; c.fill(); c.strokeStyle = "#d4af37"; c.lineWidth = 1.5; c.stroke();
    c.save(); c.rotate((s + e) / 2 + Math.PI / 2); c.fillStyle = "#fff"; c.font = "bold 19px Arial"; c.textAlign = "center"; c.fillText(String(num), 0, -(R - 46)); c.restore(); }
  c.beginPath(); c.arc(0, 0, R - 92, 0, 7); var g2 = c.createRadialGradient(-30, -30, 10, 0, 0, R - 92); g2.addColorStop(0, "#8b5a2b"); g2.addColorStop(1, "#4a2a10"); c.fillStyle = g2; c.fill();
  c.beginPath(); c.arc(0, 0, 38, 0, 7); c.fillStyle = "#d4af37"; c.fill(); for (var k = 0; k < 4; k++) { c.save(); c.rotate(a0 + k * Math.PI / 2); c.fillStyle = "#b8922a"; c.fillRect(-5, -90, 10, 60); c.restore(); }
  var ba = ballAng == null ? -Math.PI / 2 : ballAng; c.beginPath(); c.arc(Math.cos(ba) * (R - 70), Math.sin(ba) * (R - 70), 10, 0, 7); c.fillStyle = "#f5f5f5"; c.fill();
  c.restore(); c.beginPath(); c.moveTo(R - 12, 2); c.lineTo(R + 12, 2); c.lineTo(R, 26); c.closePath(); c.fillStyle = "#fbbf24"; c.fill();
};
RuletaUI.prototype.spin = function (num, done) {
  var self = this, n = 37, idx = ORDEN.indexOf(num), start = this.rot, target = -idx * 2 * Math.PI / n, cur = ((start % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), delta = target - cur;
  while (delta > -2 * Math.PI * 5) delta -= 2 * Math.PI; var t0 = performance.now(), D = matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 3800; this.ban.hide();
  cancelAnimationFrame(this.raf);
  var step = function (now) { var p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3); self.rot = start + delta * e; self.draw(-Math.PI / 2 + (1 - e) * 14 * Math.PI); if (p < 1) self.raf = requestAnimationFrame(step); else done(); };
  this.raf = requestAnimationFrame(step);
};
RuletaUI.prototype.destroy = function () { cancelAnimationFrame(this.raf); };

/* ═════════ Blackjack ═════════ */
function BlackjackUI(V) {
  var el = V.api.el, self = this; this.V = V;
  var t = el("div", "cx-table bj mx-bj"); V.body.appendChild(t);
  t.appendChild(el("div", "cx-lab", "Crupier")); this.dv = el("div", "cx-val"); t.appendChild(this.dv); this.dh = el("div", "cx-hand"); t.appendChild(this.dh);
  t.appendChild(el("div", "cx-rule", "Blackjack paga 3 a 2 · el crupier se planta en 17"));
  this.players = el("div", "mx-bjp"); t.appendChild(this.players);
  this.ban = U.banner(V.api, t); this.cd = el("div", "mx-cd"); t.appendChild(this.cd);
  this.bet = U.betPicker(V.api, { def: 100 }); V.ctl.appendChild(this.bet.el);
  var row = el("div", "cx-actions"); V.ctl.appendChild(row); this.row = row;
  this.bBet = btn(el, "Apostar", "", function () { V.act({ k: "apostar", m: self.bet.get() }); V.api.sfx("place"); });
  this.bReady = btn(el, "Listo", "green", function () { V.act({ k: "listo" }); });
  this.bPass = btn(el, "Paso esta mano", "ghost", function () { V.act({ k: "pasar" }); });
  this.bHit = btn(el, "Pedir", "", function () { V.act({ k: "pedir" }); V.api.sfx("place"); });
  this.bStand = btn(el, "Plantarse", "ghost", function () { V.act({ k: "plantarse" }); });
  this.bDbl = btn(el, "Doblar", "ghost", function () { V.act({ k: "doblar" }); });
  [this.bBet, this.bReady, this.bPass, this.bHit, this.bStand, this.bDbl].forEach(function (b) { row.appendChild(b); });
  this.prev = {};
}
BlackjackUI.prototype.render = function (v, prev) {
  var V = this.V, el = V.api.el, me = V.api.me, self = this, f = v.fase;
  U.hand(this.dh, v.crupier || [], (prev && prev.crupier && prev.ronda === v.ronda) ? prev.crupier.filter(function (c) { return c !== "??"; }) : []);
  U.bjBadge(this.dv, v.crupier || [], { dealer: true });
  this.players.innerHTML = "";
  var who = f === "apuestas" ? v.seats.filter(function (s) { return s.joined && !s.left; }).map(function (s) { return s.u; }) : v.orden;
  who.forEach(function (u) {
    var m = v.manos[u], box = el("div", "mx-bjs" + (u === me ? " me" : "") + (v.turno === u ? " turn" : "")), hd = el("div", "mx-bjh");
    hd.appendChild(V.api.avatar(u)); hd.appendChild(el("b", null, "@" + u)); box.appendChild(hd);
    if (f !== "apuestas" && m) { var hand = el("div", "cx-hand sm"); U.hand(hand, m.c, (self.prev[u] && prev && prev.ronda === v.ronda) ? self.prev[u] : []); self.prev[u] = m.c.slice(); box.appendChild(hand);
      var st = { jugando: v.turno === u ? "Juega…" : "Espera", plantado: "Se plantó", pasado: "Se pasó", bj: "¡Blackjack!", gana: "Gana", pierde: "Pierde", empate: "Empate", blackjack: "¡Blackjack!", "se pasó": "Se pasó" }[m.estado] || m.estado;
      var bv = el("div", "cx-val sm"); U.bjBadge(bv, m.c); box.appendChild(bv);
      box.appendChild(el("div", "mx-bjv", st + " · " + U.fmt(m.apuesta) + (m.cobro ? " → " + U.fmt(m.cobro) : ""))); }
    else box.appendChild(el("div", "mx-bjv", v.bets[u] ? "Apuesta " + U.fmt(v.bets[u]) + (v.listo[u] ? " · listo ✓" : "") : v.pasa[u] ? "Pasa esta mano" : "Eligiendo…"));
    self.players.appendChild(box);
  });
  if (f === "apuestas") self.prev = {};
  var myTurn = f === "turnos" && v.turno === me, myHand = v.manos && v.manos[me];
  this.bet.el.hidden = this.bBet.hidden = this.bReady.hidden = this.bPass.hidden = f !== "apuestas";
  this.bHit.hidden = this.bStand.hidden = this.bDbl.hidden = !myTurn;
  this.bReady.disabled = !v.bets[me] || !!v.listo[me]; this.bBet.textContent = v.bets[me] ? "Cambiar apuesta" : "Apostar";
  this.bDbl.disabled = !(myHand && myHand.c.length === 2);
  if (f === "resultado" && v.last && (!prev || prev.fase !== "resultado")) { var r = v.last.res[me]; if (r) { var net = r.cobro - r.apuesta; this.ban.show((r.res === "blackjack" ? "¡Blackjack! " : r.res === "gana" ? "¡Ganaste! " : r.res === "empate" ? "Empate " : "Perdiste ") + (net ? (net > 0 ? "+" : "−") + U.fmt(Math.abs(net)) : ""), net > 0 ? "win" : net < 0 ? "lose" : ""); V.api.sfx(net > 0 ? "win" : net < 0 ? "lose" : "tick"); } }
  else if (f !== "resultado") this.ban.hide();
  if (myTurn && (!prev || prev.turno !== me)) V.api.sfx("turn");
  V.status.textContent = f === "apuestas" ? "Hagan sus apuestas" : f === "turnos" ? (myTurn ? "¡Te toca!" : "Juega @" + v.turno) : "Fin de la mano";
};
BlackjackUI.prototype.clock = function (s) { var v = this.V.v; if (!v) return; this.cd.textContent = v.deadline && s > 0 ? (v.fase === "apuestas" ? "Reparte en " + s + " s" : v.fase === "turnos" ? "Quedan " + s + " s para @" + v.turno : "Nueva mano en " + s + " s") : ""; };

/* ═════════ Póker ═════════ */
function PokerUI(V) {
  var el = V.api.el; this.V = V;
  this.table = el("div", "cx-table tx-table mx-pk"); V.body.appendChild(this.table);
  this.center = el("div", "tx-center"); this.potEl = el("div", "tx-pot"); this.board = el("div", "cx-hand board"); this.center.appendChild(this.potEl); this.center.appendChild(this.board); this.table.appendChild(this.center);
  this.cd = el("div", "mx-cd"); this.center.appendChild(this.cd);
  this.ban = U.banner(V.api, this.table); this.seats = {}; this.prevBoard = [];
  this.sheet = U.pokerSheet(V.api, V.body, { note: "Se arma la mejor jugada de 5 cartas con tus 2 y las 5 de la mesa." });
}
PokerUI.prototype.layout = function (v) {
  var self = this, el = this.V.api.el, me = this.V.api.me, list = v.seats.map(function (s) { return s.u; }), n = list.length, mi = Math.max(0, list.indexOf(me));
  if (this.n === n) return; this.n = n; Object.keys(this.seats).forEach(function (k) { self.seats[k].remove(); }); this.seats = {};
  list.forEach(function (u, i) { var k = (i - mi + n) % n, ang = Math.PI / 2 + k * 2 * Math.PI / n, x = 50 + Math.cos(ang) * 42, y = 46 + Math.sin(ang) * (k === 0 ? 38 : 36);
    var s = el("div", "tx-seat mx-ps"); s.style.left = x + "%"; s.style.top = y + "%"; s.innerHTML = '<div class="tx-cards"></div><div class="tx-name"></div><div class="tx-stack"></div><div class="tx-say"></div><div class="tx-bet"></div>'; if (u === me) s.classList.add("me"); self.table.appendChild(s); self.seats[u] = s; });
};
PokerUI.prototype.render = function (v, prev) {
  var V = this.V, el = V.api.el, me = V.api.me, self = this, h = v.h; this.layout(v);
  var board = h ? h.board : []; U.hand(this.board, board, this.prevBoard); this.prevBoard = board.slice();
  this.potEl.textContent = h ? "Pozo: " + U.fmt(h.pot) : v.fase === "espera" ? "Esperando jugadores sentados" : "";
  var myp = h ? h.p.filter(function (x) { return x.u === me; })[0] : null; this.sheet.mark(myp && myp.cards && myp.cards.length && myp.cards[0] !== "??" && !myp.folded ? U.poker.current(myp.cards.concat(board)) : "");
  v.seats.forEach(function (s, si) {
    var box = self.seats[s.u]; if (!box) return; var p = h ? h.p.filter(function (x) { return x.u === s.u; })[0] : null, cs = box.querySelector(".tx-cards");
    var want = p ? p.cards : [], key = want.join(); if (cs.dataset.k !== key) { cs.dataset.k = key; U.hand(cs, want, []); }
    box.classList.toggle("turn", !!(h && !h.over && p && h.cur === p.idx)); box.classList.toggle("folded", !!(p && p.folded)); box.classList.toggle("out", !s.sit || s.left); box.classList.toggle("dealer", !!(h && h.dealerSeat === si));
    box.querySelector(".tx-name").textContent = s.u === me ? "Vos" : "@" + s.u; box.querySelector(".tx-stack").textContent = s.left ? "Se fue" : s.sit ? U.fmt(s.stack) : "No está sentado";
    box.querySelector(".tx-say").textContent = p ? p.last : ""; box.querySelector(".tx-bet").textContent = p && p.bet ? U.fmt(p.bet) : "";
    if (h && h.over && !h.over.noShow) h.over.winners.forEach(function (w) { if (w.u === s.u) [].forEach.call(cs.querySelectorAll(".cx-card"), function (c) { c.classList.add("best"); }); });
  });
  if (h && h.over && (!prev || !prev.h || !prev.h.over || prev.hand !== v.hand)) { var w = h.over.winners.map(function (x) { return (x.u === me ? "Ganaste" : "@" + x.u + " gana") + " " + U.fmt(x.won) + (x.hand && !h.over.noShow ? " con " + x.hand.toLowerCase() : ""); }).join(" · "); var you = h.over.winners.some(function (x) { return x.u === me; }); this.ban.show(w, you ? "win" : ""); V.api.sfx(you ? "win" : "tick"); }
  else if (!h || !h.over) this.ban.hide();
  // controles
  var c = V.ctl; c.innerHTML = ""; var mine = v.seats.filter(function (s) { return s.u === me; })[0];
  if (mine && (!mine.sit || mine.stack <= 0) && !mine.left) {
    var row = el("div", "cx-actions");
    if (V.real) { var inp = el("input", "mx-buyin"); inp.type = "number"; inp.min = v.buyMin; inp.max = v.buyMax; inp.step = 100; inp.value = Math.min(v.buyMax, 1000); inp.setAttribute("aria-label", "Fichas para sentarte");
      row.appendChild(el("span", "mx-lab", "Entrar con")); row.appendChild(inp); row.appendChild(btn(el, "Sentarme", "green", function () { V.act({ k: "sentarse", buyin: Math.round(+inp.value) }); })); row.appendChild(el("small", "mx-lab", "(" + U.fmt(v.buyMin) + " a " + U.fmt(v.buyMax) + ", salen de tu saldo; al levantarte vuelven)")); }
    else row.appendChild(btn(el, "Sentarme con 1.000", "green", function () { V.act({ k: "sentarse" }); }));
    c.appendChild(row);
  } else if (v.legal && h && !h.over) {
    var L = v.legal, r2 = el("div", "cx-actions tx-act");
    if (L.call > 0) r2.appendChild(btn(el, "Retirarse", "red", function () { V.act({ k: "fold" }); }));
    r2.appendChild(L.check ? btn(el, "Pasar", "ghost", function () { V.act({ k: "check" }); }) : btn(el, "Igualar " + U.fmt(L.call), "", function () { V.act({ k: "call" }); }));
    if (L.canRaise) { var wrap = el("div", "tx-raise"), rg = el("input"); rg.type = "range"; rg.min = L.minTo; rg.max = L.maxTo; rg.step = 10; rg.value = Math.min(L.maxTo, Math.max(L.minTo, Math.round(h.pot * 0.66 + v.curBet))); rg.setAttribute("aria-label", "Monto para subir");
      var bt = el("button", "on-btn green"); bt.type = "button"; var upd = function () { bt.textContent = (+rg.value >= L.maxTo ? "All-in " : "Subir a ") + U.fmt(+rg.value); }; rg.oninput = upd; upd(); bt.onclick = function () { V.act({ k: "raise", to: +rg.value }); };
      var q = el("div", "tx-q"); [["½ pozo", 0.5], ["Pozo", 1], ["All-in", 99]].forEach(function (x) { var b = el("button", "on-btn small ghost", x[0]); b.type = "button"; b.onclick = function () { rg.value = x[1] > 10 ? L.maxTo : Math.min(L.maxTo, Math.max(L.minTo, Math.round(v.curBet + h.pot * x[1]))); upd(); }; q.appendChild(b); });
      wrap.appendChild(q); wrap.appendChild(rg); wrap.appendChild(bt); r2.appendChild(wrap); }
    c.appendChild(r2); if (!prev || !prev.legal) V.api.sfx("turn");
  } else if (mine && mine.sit) { var r3 = el("div", "cx-actions"); r3.appendChild(el("p", "cx-rule", h && !h.over ? "Juega @" + (h.p[h.cur] ? h.p[h.cur].u : "…") : "Próxima mano en un momento…")); r3.appendChild(btn(el, V.real ? "Levantarme (cobrar)" : "Levantarme", "ghost", function () { V.act({ k: "levantarse" }); })); c.appendChild(r3); }
  V.status.textContent = v.fase === "espera" ? "Faltan jugadores sentados (mínimo 2)" : h && !h.over ? (v.legal ? "¡Te toca!" : "Mano " + v.hand) : "Fin de la mano";
};
PokerUI.prototype.clock = function (s) { var v = this.V.v; if (!v) return; this.cd.textContent = v.deadline && s > 0 ? (v.fase === "mano" ? s + " s para jugar" : "Próxima mano en " + s + " s") : ""; };

["mruleta", "mblackjack", "mpoker"].forEach(function (id) { window.OnlineGames.register(id, { Host: Host, View: View }); });
})();
