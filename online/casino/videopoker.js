/* Video póker (Jacks or Better) — elegís qué cartas guardar y cambiás el resto una vez */
(function () {
"use strict";
var U = window.CasinoUI;
var TABLA = [["Escalera real", 250], ["Escalera de color", 50], ["Póker", 25], ["Full", 9], ["Color", 6], ["Escalera", 4], ["Trío", 3], ["Doble par", 2], ["Par de J o más", 1]];
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.hold = [false, false, false, false, false];
  var w = el("div", "so-wrap cx"); root.appendChild(w);
  this.hd = U.header(api, w);
  var t = el("div", "cx-table vp"); w.appendChild(t);
  this.tab = el("table", "cx-pay"); TABLA.forEach(function (r) { var tr = el("tr"); tr.appendChild(el("td", null, r[0])); tr.appendChild(el("td", null, "×" + r[1])); self.tab.appendChild(tr); }); t.appendChild(this.tab);
  this.cards = el("div", "cx-hand vp-hand"); t.appendChild(this.cards);
  this.hint = el("div", "cx-rule", "Tocá las cartas que querés guardar y después Cambiar."); t.appendChild(this.hint);
  this.ban = U.banner(api, t);
  var pays = {}; TABLA.forEach(function (r) { pays[r[0] === "Par de J o más" ? "Par" : r[0]] = "×" + r[1]; });
  this.sheet = U.pokerSheet(api, w, { pays: pays, note: "En este video póker el par solo paga si es de J, Q, K o A." });
  this.bet = U.betPicker(api, { def: 100 }); w.appendChild(this.bet.el);
  var row = el("div", "cx-actions"); w.appendChild(row);
  this.bDeal = el("button", "on-btn green", "Repartir"); this.bDeal.type = "button"; this.bDeal.onclick = function () { self.deal(); }; row.appendChild(this.bDeal);
  this.bDraw = el("button", "on-btn", "Cambiar"); this.bDraw.type = "button"; this.bDraw.onclick = function () { self.draw(); }; row.appendChild(this.bDraw);
  this.m = null; this.busy = true; this.paint([]); this.ui();
  U.call(api, "casino_estado").then(function (r) { self.apply(r); }).catch(function (e) { api.toast(e.message); });
}
Solo.prototype.ui = function () { var p = !!this.m; this.bDeal.hidden = p; this.bet.el.hidden = p; this.bDraw.hidden = !p; this.bDeal.disabled = this.bDraw.disabled = this.busy; this.hint.style.visibility = p ? "visible" : "hidden"; };
Solo.prototype.paint = function (cs, prev, win) {
  var self = this; U.hand(this.cards, cs.length ? cs : ["??", "??", "??", "??", "??"], prev);
  [].forEach.call(this.cards.children, function (c, i) {
    if (self.m) { c.classList.toggle("held", self.hold[i]); c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-pressed", String(self.hold[i]));
      c.onclick = function () { self.hold[i] = !self.hold[i]; c.classList.toggle("held", self.hold[i]); c.setAttribute("aria-pressed", String(self.hold[i])); self.api.sfx("click"); };
      c.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.onclick(); } }; }
  });
  [].forEach.call(this.tab.rows, function (tr) { tr.classList.toggle("hit", tr.cells[0].textContent === win); });
  if (this.sheet) this.sheet.mark(cs.length && cs[0] !== "??" ? U.poker.current(cs) : "");
};
Solo.prototype.apply = function (r) {
  this.busy = false; this.hd.set(r.saldo, r.recarga);
  if (r.fin) { var f = r.fin, prev = this.m ? this.m.cartas : []; this.m = null; this.paint(f.cartas, prev.map(function (c, i) { return f.cartas[i] === c ? c : "x"; }), f.mano); var net = f.cobro - f.apuesta;
    this.ban.show(f.cobro ? f.mano + " · cobrás " + U.fmt(f.cobro) : "Nada esta vez", net > 0 ? "win" : net < 0 ? "lose" : ""); this.api.sfx(f.cobro > f.apuesta ? "win" : f.cobro ? "tick" : "lose"); this.ui(); return; }
  var m = r.mano && r.mano.j === "vp" ? r.mano : null;
  if (r.mano && !m) this.ban.show("Tenés una mano abierta en otro juego del casino. Terminala primero.", "lose");
  if (m) { this.m = m; this.hold = [false, false, false, false, false]; this.paint(m.cartas, []); this.ban.hide(); }
  this.ui();
};
Solo.prototype.deal = function () { var self = this; this.busy = true; this.ui(); this.ban.hide(); this.api.sfx("click"); U.call(this.api, "vp_apostar", { apuesta: this.bet.get() }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.ui(); self.api.toast(e.message); }); };
Solo.prototype.draw = function () { var self = this; this.busy = true; this.ui(); U.call(this.api, "vp_cambiar", { guardar: this.hold.slice() }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.ui(); self.api.toast(e.message); }); };
Solo.prototype.destroy = function () {};
window.OnlineGames.register("videopoker", { Solo: Solo });
})();
