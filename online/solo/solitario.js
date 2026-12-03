/* Solitario (Klondike) con baraja francesa — tocás una carta y después dónde va (o doble toque para mandarla arriba) */
(function () {
"use strict";
var RK = { A: 1, J: 11, Q: 12, K: 13 };
function rank(c) { return RK[c.slice(0, -1)] || parseInt(c, 10); }
function suit(c) { return c.slice(-1); }
function red(c) { var s = suit(c); return s === "H" || s === "D"; }
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.FC = window.FrenchCards; this.FC.preload(); this.draw3 = api.store("sol_draw") === 3;
  var w = el("div", "so-wrap sol"), top = el("div", "so-top");
  this.ds = el("div", "on-seg"); [[1, "Robar 1"], [3, "Robar 3"]].forEach(function (x) { var b = el("button", null, x[1]); b.type = "button"; b.dataset.k = x[0]; b.onclick = function () { self.draw3 = x[0] === 3; api.store("sol_draw", x[0]); self.reset(); }; self.ds.appendChild(b); });
  this.mv = el("div", "so-stat"); this.tm = el("div", "so-stat");
  var undo = el("button", "on-btn small ghost", "Deshacer"); undo.type = "button"; undo.onclick = function () { self.undo(); };
  var nb = el("button", "on-btn small", "Nueva"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.ds); top.appendChild(this.mv); top.appendChild(this.tm); top.appendChild(undo); top.appendChild(nb);
  this.board = el("div", "sol-board"); this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  w.appendChild(top); w.appendChild(this.board); w.appendChild(this.msg); w.appendChild(el("p", "so-help", "Armá las 4 pilas de arriba del As al Rey, por palo. Abajo se baja alternando color. Tocá una carta y después dónde va; doble toque la manda arriba si se puede."));
  root.appendChild(w);
  this.iv = setInterval(function () { if (self.t0 && !self.done) self.tm.innerHTML = "<small>Tiempo</small><b>" + fmt((self.pz || Date.now()) - self.t0) + "</b>"; }, 500);
  this.reset();
}
function fmt(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
Solo.prototype.reset = function () {
  var d = this.FC.deck(), i, j, t, self = this;
  for (i = d.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = d[i]; d[i] = d[j]; d[j] = t; }
  this.tab = []; for (i = 0; i < 7; i++) { var col = []; for (j = 0; j <= i; j++) col.push({ c: d.pop(), up: j === i }); this.tab.push(col); }
  this.stock = d; this.waste = []; this.found = [[], [], [], []]; this.sel = null; this.moves = 0; this.hist = []; this.done = false; this.t0 = 0;
  [].forEach.call(this.ds.children, function (b) { b.setAttribute("aria-pressed", String((+b.dataset.k === 3) === self.draw3)); });
  this.msg.textContent = ""; this.tm.innerHTML = "<small>Tiempo</small><b>0:00</b>"; this.paint();
};
Solo.prototype.snap = function () { this.hist.push(JSON.stringify({ t: this.tab, s: this.stock, w: this.waste, f: this.found, m: this.moves })); if (this.hist.length > 200) this.hist.shift(); };
Solo.prototype.undo = function () { var h = this.hist.pop(); if (!h || this.done) return; var o = JSON.parse(h); this.tab = o.t; this.stock = o.s; this.waste = o.w; this.found = o.f; this.moves = o.m; this.sel = null; this.paint(); };
Solo.prototype.start = function () { if (!this.t0) this.t0 = Date.now(); };
Solo.prototype.flip = function () {
  this.start(); this.snap(); this.sel = null;
  if (!this.stock.length) { if (!this.waste.length) { this.hist.pop(); return; } this.stock = this.waste.reverse(); this.waste = []; }
  else { var n = this.draw3 ? 3 : 1; for (var i = 0; i < n && this.stock.length; i++) this.waste.push(this.stock.pop()); }
  this.moves++; this.api.sfx("click"); this.paint();
};
Solo.prototype.canFound = function (c, f) { var top = this.found[f][this.found[f].length - 1]; return top ? suit(top) === suit(c) && rank(c) === rank(top) + 1 : rank(c) === 1; };
Solo.prototype.canTab = function (c, col) { var p = this.tab[col], top = p[p.length - 1]; return top ? top.up && red(top.c) !== red(c) && rank(c) === rank(top.c) - 1 : rank(c) === 13; };
Solo.prototype.cardsOf = function (s) { if (s.from === "w") return [this.waste[this.waste.length - 1]]; if (s.from === "f") return [this.found[s.i][this.found[s.i].length - 1]]; return this.tab[s.i].slice(s.k).map(function (x) { return x.c; }); };
Solo.prototype.take = function (s) { if (s.from === "w") this.waste.pop(); else if (s.from === "f") this.found[s.i].pop(); else { this.tab[s.i].splice(s.k); var p = this.tab[s.i]; if (p.length && !p[p.length - 1].up) p[p.length - 1].up = true; } };
Solo.prototype.moveTo = function (s, dest) {
  var cs = this.cardsOf(s); if (!cs.length || !cs[0]) return false;
  if (dest.to === "f") { if (cs.length !== 1 || !this.canFound(cs[0], dest.i)) return false; this.snap(); this.take(s); this.found[dest.i].push(cs[0]); }
  else { if (dest.i === s.i && s.from === "t") return false; if (!this.canTab(cs[0], dest.i)) return false; this.snap(); this.take(s); var col = this.tab[dest.i]; cs.forEach(function (c) { col.push({ c: c, up: true }); }); }
  this.moves++; this.start(); this.api.sfx("place"); this.sel = null; this.check(); return true;
};
Solo.prototype.auto = function (s) { var cs = this.cardsOf(s); if (cs.length !== 1) return false; for (var f = 0; f < 4; f++) if (this.canFound(cs[0], f)) return this.moveTo(s, { to: "f", i: f }); return false; };
Solo.prototype.tap = function (s) {
  if (this.done) return;
  var now = Date.now(), key = s.from + s.i + ":" + s.k;
  if (this.lastTap && this.lastTap.key === key && now - this.lastTap.t < 380) { this.lastTap = null; if (this.auto(s)) { this.paint(); return; } }
  this.lastTap = { key: key, t: now };
  if (this.sel) {
    var sel = this.sel; this.sel = null;
    if (s.from === "t" && this.moveTo(sel, { to: "t", i: s.i })) return this.paint();
    if (s.from === "f" && this.moveTo(sel, { to: "f", i: s.i })) return this.paint();
    if (sel.from === s.from && sel.i === s.i && sel.k === s.k) return this.paint();
  }
  if (s.from === "t") { var p = this.tab[s.i]; if (!p[s.k] || !p[s.k].up) return this.paint(); }
  if (s.from === "w" && !this.waste.length) return;
  if (s.from === "f" && !this.found[s.i].length) return this.paint();
  this.sel = s; this.api.sfx("click"); this.paint();
};
Solo.prototype.check = function () {
  if (this.found.every(function (f) { return f.length === 13; })) { this.done = true; var t = Math.round((Date.now() - this.t0) / 1000), best = this.api.best("sol" + (this.draw3 ? 3 : 1), t, true);
    this.msg.textContent = "¡Ganaste en " + this.moves + " movimientos y " + fmt(t * 1000) + "!" + (best === t ? " ¡Récord!" : ""); this.api.sfx("win"); return; }
  // terminar solo cuando ya está todo destapado y no queda mazo
  var allUp = this.tab.every(function (p) { return p.every(function (x) { return x.up; }); });
  if (allUp && !this.stock.length && !this.waste.length) { var self = this; setTimeout(function () { self.finishAll(); }, 250); }
};
Solo.prototype.finishAll = function () {
  if (this.done) return; var moved = false;
  for (var i = 0; i < 7 && !moved; i++) { var p = this.tab[i]; if (p.length) moved = this.auto({ from: "t", i: i, k: p.length - 1 }); }
  this.paint(); if (moved && !this.done) { var self = this; setTimeout(function () { self.finishAll(); }, 90); }
};
Solo.prototype.paint = function () {
  var self = this, el = this.api.el, FC = this.FC, b = this.board; b.innerHTML = "";
  this.mv.innerHTML = "<small>Movimientos</small><b>" + this.moves + "</b>";
  var mk = function (c, up, s, extra) { var d = el("button", "sol-card" + (up ? "" : " down") + (extra || "")); d.type = "button"; d.innerHTML = up ? FC.svg(c) : FC.back; d.setAttribute("aria-label", up ? FC.name(c) : "Carta tapada");
    var isSel = self.sel && s && self.sel.from === s.from && self.sel.i === s.i && (s.from !== "t" || s.k >= self.sel.k); if (isSel) d.classList.add("sel");
    if (s) d.onclick = function (e) { e.stopPropagation(); self.tap(s); }; return d; };
  var slot = function (cls, label, onclick) { var d = el("div", "sol-slot " + cls); d.setAttribute("aria-label", label); if (onclick) { d.onclick = onclick; d.setAttribute("role", "button"); d.tabIndex = 0; d.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onclick(); } }; } return d; };
  var stock = slot("stock", this.stock.length ? "Mazo: robar" : "Mazo vacío: dar vuelta", function () { self.flip(); });
  if (this.stock.length) stock.appendChild(mk(this.stock[0], false, null)); else stock.appendChild(el("span", "sol-redo", "↻"));
  stock.firstChild.onclick = function (e) { e.stopPropagation(); self.flip(); }; b.appendChild(stock);
  var wst = slot("waste", "Descarte"); var vis = this.waste.slice(this.draw3 ? -3 : -1);
  vis.forEach(function (c, k) { var last = k === vis.length - 1; var d = mk(c, true, last ? { from: "w", i: 0, k: 0 } : null, " fan" + k); if (!last) d.disabled = true; wst.appendChild(d); }); b.appendChild(wst);
  b.appendChild(el("div", "sol-gap"));
  this.found.forEach(function (f, i) { var s = slot("found", "Pila " + (i + 1), function () { if (self.sel) self.tap({ from: "f", i: i, k: 0 }); }); if (f.length) s.appendChild(mk(f[f.length - 1], true, { from: "f", i: i, k: 0 })); else s.appendChild(el("span", "sol-a", "A")); b.appendChild(s); });
  this.tab.forEach(function (p, i) {
    var col = slot("col", "Columna " + (i + 1), function () { if (self.sel) self.tap({ from: "t", i: i, k: p.length }); });
    p.forEach(function (x, k) { var d = mk(x.c, x.up, { from: "t", i: i, k: k }); d.style.setProperty("--k", k); col.appendChild(d); });
    col.style.setProperty("--n", p.length); b.appendChild(col);
  });
};
Solo.prototype.pause = function () { this.pz = Date.now(); };
Solo.prototype.resume = function () { if (this.pz && this.t0 && !this.done) this.t0 += Date.now() - this.pz; this.pz = 0; };
Solo.prototype.destroy = function () { clearInterval(this.iv); };
window.OnlineGames.register("solitario", { Solo: Solo });
})();
