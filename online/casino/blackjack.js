/* Blackjack contra la casa — todo lo decide el servidor */
(function () {
"use strict";
var U = window.CasinoUI;
function val(m) { var t = 0, a = 0; m.forEach(function (c) { var r = c.slice(0, -1); if (r === "?") return; if (r === "A") { a++; t += 11; } else t += /[JQK]/.test(r) ? 10 : +r; }); while (t > 21 && a) { t -= 10; a--; } return t; }
function Solo(root, api) {
  var el = api.el, self = this; this.api = api;
  var w = el("div", "so-wrap cx"); root.appendChild(w);
  this.hd = U.header(api, w);
  var t = el("div", "cx-table bj"); w.appendChild(t);
  t.appendChild(el("div", "cx-lab", "Crupier"));
  this.dv = el("div", "cx-val"); t.appendChild(this.dv); this.dh = el("div", "cx-hand"); t.appendChild(this.dh);
  t.appendChild(el("div", "cx-rule", "El blackjack paga 3 a 2 · El crupier se planta en 17"));
  this.ph = el("div", "cx-hand"); t.appendChild(this.ph); this.pv = el("div", "cx-val"); t.appendChild(this.pv); t.appendChild(el("div", "cx-lab", "Vos"));
  this.ban = U.banner(api, t);
  this.bet = U.betPicker(api, { def: 100 }); w.appendChild(this.bet.el);
  var row = el("div", "cx-actions"); w.appendChild(row);
  var B = function (txt, cls, fn) { var b = el("button", "on-btn " + cls, txt); b.type = "button"; b.onclick = fn; row.appendChild(b); return b; };
  this.bDeal = B("Repartir", "green", function () { self.deal(); });
  this.bHit = B("Pedir", "", function () { self.play("pedir"); });
  this.bStand = B("Plantarse", "ghost", function () { self.play("plantarse"); });
  this.bDbl = B("Doblar", "ghost", function () { self.play("doblar"); });
  this.prevP = []; this.prevD = [];
  this.busy = true; this.ui(null);
  U.call(api, "casino_estado").then(function (r) { self.apply(r); }).catch(function (e) { api.toast(e.message); });
}
Solo.prototype.ui = function (m) {
  var playing = !!m, b = this.busy;
  this.bDeal.hidden = playing; this.bet.el.hidden = playing; this.bHit.hidden = this.bStand.hidden = this.bDbl.hidden = !playing;
  this.bDeal.disabled = b; this.bHit.disabled = this.bStand.disabled = b; this.bDbl.disabled = b || !(m && m.puedeDoblar);
};
Solo.prototype.apply = function (r) {
  this.busy = false; this.hd.set(r.saldo, r.recarga);
  if (r.fin) return this.finish(r.fin);
  var m = r.mano && r.mano.j === "bj" ? r.mano : null;
  if (m) { U.hand(this.dh, m.crupier, this.prevD); U.hand(this.ph, m.yo, this.prevP); this.prevD = m.crupier.slice(); this.prevP = m.yo.slice(); U.bjBadge(this.dv, m.crupier, { dealer: true }); U.bjBadge(this.pv, m.yo); this.ban.hide(); }
  else if (r.mano) { this.ban.show("Tenés una mano abierta en otro juego del casino. Terminala primero.", "lose"); }
  this.ui(m);
};
Solo.prototype.deal = function () {
  var self = this; this.busy = true; this.ui(null); this.prevP = []; this.prevD = []; this.dh.innerHTML = this.ph.innerHTML = ""; U.bjBadge(this.dv, []); U.bjBadge(this.pv, []); this.ban.hide(); this.api.sfx("click");
  U.call(this.api, "bj_apostar", { apuesta: this.bet.get() }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.ui(null); self.api.toast(e.message); });
};
Solo.prototype.play = function (a) {
  var self = this; this.busy = true; this.ui({}); this.api.sfx("place");
  U.call(this.api, "bj_jugar", { a: a }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.api.toast(e.message); U.call(self.api, "casino_estado").then(function (r) { self.apply(r); }); });
};
Solo.prototype.finish = function (f) {
  U.hand(this.ph, f.yo, this.prevP); U.hand(this.dh, f.crupier, this.prevD.filter(function (c) { return c !== "??"; }));
  this.prevP = []; this.prevD = []; U.bjBadge(this.dv, f.crupier, { dealer: true }); U.bjBadge(this.pv, f.yo);
  var net = f.cobro - f.apuesta, msg = { blackjack: "¡Blackjack!", gana: "¡Ganaste!", empate: "Empate", pierde: "Perdiste", "se pasó": "Te pasaste" }[f.res] || f.res;
  this.ban.show(msg + (net > 0 ? " +" + U.fmt(net) : net < 0 ? " −" + U.fmt(-net) : " · recuperás tu apuesta"), net > 0 ? "win" : net < 0 ? "lose" : "");
  this.api.sfx(net > 0 ? "win" : net < 0 ? "lose" : "tick"); this.ui(null);
  if (window.Locutor) Locutor.decir({ blackjack: "bj_blackjack", gana: "bj_gana", empate: "bj_empate", pierde: "bj_pierde", "se pasó": "bj_pasa" }[f.res] || "", 2);
};
Solo.prototype.destroy = function () {};
window.OnlineGames.register("blackjack", { Solo: Solo });
})();
