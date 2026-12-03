/* Texas Hold'em contra la casa (Casino Hold'em): ante, ves el flop y decidís si vas (2× ante) o te retirás */
(function () {
"use strict";
var U = window.CasinoUI;
var PAGOS = [["Escalera real", "100 a 1"], ["Escalera de color", "20 a 1"], ["Póker", "10 a 1"], ["Full", "3 a 1"], ["Color", "2 a 1"], ["Lo demás", "1 a 1"]];
function Solo(root, api) {
  var el = api.el, self = this; this.api = api;
  var w = el("div", "so-wrap cx"); root.appendChild(w);
  this.hd = U.header(api, w);
  var t = el("div", "cx-table ch"); w.appendChild(t);
  t.appendChild(el("div", "cx-lab", "Crupier")); this.dn = el("div", "cx-val"); t.appendChild(this.dn); this.dh = el("div", "cx-hand"); t.appendChild(this.dh);
  this.board = el("div", "cx-hand board"); t.appendChild(this.board);
  this.ph = el("div", "cx-hand"); t.appendChild(this.ph); this.pn = el("div", "cx-val"); t.appendChild(this.pn); t.appendChild(el("div", "cx-lab", "Vos"));
  this.ban = U.banner(api, t);
  var info = el("details", "cx-info"); info.appendChild(el("summary", null, "Cómo paga"));
  var tb = el("table", "cx-pay"); PAGOS.forEach(function (r) { var tr = el("tr"); tr.appendChild(el("td", null, r[0])); tr.appendChild(el("td", null, r[1])); tb.appendChild(tr); }); info.appendChild(tb);
  info.appendChild(el("p", null, "Pagás el ante y ves tus 2 cartas y el flop. Si vas, apostás el doble del ante. El crupier necesita par de 4 o más para calificar: si no califica, cobrás el ante según la tabla y te devuelven la apuesta de ir. Si califica y le ganás, cobrás el ante según la tabla y la de ir 1 a 1."));
  w.appendChild(info);
  this.sheet = U.pokerSheet(api, w, { note: "Se arma la mejor jugada de 5 cartas con tus 2 y las 5 de la mesa." });
  this.bet = U.betPicker(api, { def: 100, max: 2500, label: "Ante" }); w.appendChild(this.bet.el);
  var row = el("div", "cx-actions"); w.appendChild(row);
  var B = function (txt, cls, fn) { var b = el("button", "on-btn " + cls, txt); b.type = "button"; b.onclick = fn; row.appendChild(b); return b; };
  this.bDeal = B("Repartir", "green", function () { self.deal(); });
  this.bGo = B("Ir", "", function () { self.go("ir"); });
  this.bFold = B("Retirarse", "ghost", function () { self.go("retirarse"); });
  this.m = null; this.busy = true; this.ui();
  U.call(api, "casino_estado").then(function (r) { self.apply(r); }).catch(function (e) { api.toast(e.message); });
}
Solo.prototype.ui = function () { var p = !!this.m; this.bDeal.hidden = p; this.bet.el.hidden = p; this.bGo.hidden = this.bFold.hidden = !p; this.bDeal.disabled = this.bGo.disabled = this.bFold.disabled = this.busy; if (p) { this.bGo.textContent = "Ir (" + U.fmt(this.m.ante * 2) + ")"; this.bGo.disabled = this.busy || !this.m.puedeIr; } };
Solo.prototype.apply = function (r) {
  this.busy = false; this.hd.set(r.saldo, r.recarga);
  if (r.fin) return this.finish(r.fin);
  var m = r.mano && r.mano.j === "ch" ? r.mano : null;
  if (r.mano && !m) this.ban.show("Tenés una mano abierta en otro juego del casino. Terminala primero.", "lose");
  if (m) { this.m = m; U.hand(this.dh, m.crupier, []); U.hand(this.board, m.mesa.concat(["??", "??"]), []); U.hand(this.ph, m.yo, []); this.dn.textContent = ""; this.pn.textContent = ""; this.ban.hide(); this.sheet.mark(U.poker.current(m.yo.concat(m.mesa))); }
  else this.sheet.mark("");
  this.ui();
};
Solo.prototype.finish = function (f) {
  var self = this; this.m = null;
  U.hand(this.dh, f.crupier, []); U.hand(this.board, f.mesa, f.mesa.slice(0, 3)); U.hand(this.ph, f.yo, f.yo);
  var mark = function (box, best) { [].forEach.call(box.children, function (c, i) { var id = box === self.board ? f.mesa[i] : box === self.ph ? f.yo[i] : f.crupier[i]; c.classList.toggle("best", best.indexOf(id) > -1); }); };
  this.dn.textContent = f.manoCrupier + (f.califica === false ? " (no califica)" : ""); this.pn.textContent = f.manoYo;
  if (f.res !== "te retiraste") { mark(this.ph, f.mejorYo); mark(this.board, f.mejorYo); }
  var paid = f.ante + f.ir, net = f.cobro - paid;
  var msg = { gana: "¡Le ganaste a la casa!", pierde: "Gana la casa", empate: "Empate", "el crupier no califica": "El crupier no califica", "te retiraste": "Te retiraste" }[f.res] || f.res;
  this.ban.show(msg + (net > 0 ? " · +" + U.fmt(net) : net < 0 ? " · −" + U.fmt(-net) : ""), net > 0 ? "win" : net < 0 ? "lose" : "");
  this.api.sfx(net > 0 ? "win" : net < 0 ? "lose" : "tick"); this.ui();
};
Solo.prototype.deal = function () { var self = this; this.busy = true; this.ui(); this.ban.hide(); this.api.sfx("click"); U.call(this.api, "ch_apostar", { ante: this.bet.get() }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.ui(); self.api.toast(e.message); }); };
Solo.prototype.go = function (a) { var self = this; this.busy = true; this.ui(); this.api.sfx("place"); U.call(this.api, "ch_decidir", { a: a }).then(function (r) { self.apply(r); }).catch(function (e) { self.busy = false; self.ui(); self.api.toast(e.message); }); };
Solo.prototype.destroy = function () {};
window.OnlineGames.register("holdem", { Solo: Solo });
})();
