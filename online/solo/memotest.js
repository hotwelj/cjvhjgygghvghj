/* Memotest con cartas españolas — encontrá los pares */
(function () {
"use strict";
var SIZES = { 12: "Corto (12)", 16: "Normal (16)", 24: "Largo (24)" };
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.n = 16; this.fr = (api.store("memo_mazo") || "es") === "fr"; this.SC = this.fr ? window.FrenchCards : window.SpanishCards; if (this.SC.preload) this.SC.preload();
  var w = el("div", "so-wrap mt"), top = el("div", "so-top");
  this.sz = el("div", "on-seg"); Object.keys(SIZES).forEach(function (k) { var b = el("button", null, SIZES[k]); b.type = "button"; b.dataset.k = k; b.onclick = function () { self.n = +k; self.reset(); }; self.sz.appendChild(b); });
  this.dk = el("div", "on-seg"); [["es", "Española"], ["fr", "Francesa"]].forEach(function (x) { var b = el("button", null, x[1]); b.type = "button"; b.dataset.k = x[0]; b.onclick = function () { self.fr = x[0] === "fr"; self.SC = self.fr ? window.FrenchCards : window.SpanishCards; if (self.SC.preload) self.SC.preload(); api.store("memo_mazo", x[0]); self.reset(); }; self.dk.appendChild(b); });
  this.mv = el("div", "so-stat"); this.tm = el("div", "so-stat"); var nb = el("button", "on-btn small", "Mezclar"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.sz); top.appendChild(this.dk); top.appendChild(this.mv); top.appendChild(this.tm); top.appendChild(nb);
  this.g = el("div", "mt-grid"); this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  w.appendChild(top); w.appendChild(this.g); w.appendChild(this.msg); root.appendChild(w);
  this.iv = setInterval(function () { if (self.t0 && !self.done) self.tm.innerHTML = "<small>Tiempo</small><b>" + Math.floor(((self.pz || Date.now()) - self.t0) / 1000) + "</b>"; }, 300);
  this.reset();
}
Solo.prototype.reset = function () {
  var self = this, all = [], s = ["o", "c", "e", "b"], nums = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12], i, j, t;
  if (this.fr) all = window.FrenchCards.deck(); else for (i = 0; i < 4; i++) for (j = 0; j < 10; j++) all.push(nums[j] + s[i]);
  [].forEach.call(this.dk.children, function (b) { b.setAttribute("aria-pressed", String((b.dataset.k === "fr") === self.fr)); });
  for (i = all.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = all[i]; all[i] = all[j]; all[j] = t; }
  var pick = all.slice(0, this.n / 2), deck = pick.concat(pick);
  for (i = deck.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
  this.deck = deck; this.up = []; this.got = {}; this.moves = 0; this.t0 = 0; this.done = false; this.lock = false;
  [].forEach.call(this.sz.children, function (b) { b.setAttribute("aria-pressed", String(+b.dataset.k === self.n)); });
  this.g.className = "mt-grid n" + this.n + (this.fr ? " fr" : ""); this.g.innerHTML = ""; this.cards = [];
  deck.forEach(function (c, i) {
    var b = self.api.el("button", "mt-c"); b.type = "button"; b.setAttribute("aria-label", "Carta tapada " + (i + 1));
    b.innerHTML = '<span class="mt-in"><span class="mt-f mt-back">' + (typeof self.SC.back === "function" ? self.SC.back() : self.SC.back) + '</span><span class="mt-f mt-front">' + self.SC.svg(c) + "</span></span>";
    b.onclick = function () { self.flip(i); }; self.g.appendChild(b); self.cards.push(b);
  });
  this.msg.textContent = ""; this.hud(); this.tm.innerHTML = "<small>Tiempo</small><b>0</b>";
};
Solo.prototype.flip = function (i) {
  if (this.lock || this.done || this.got[i] || this.up.indexOf(i) > -1) return; var self = this;
  if (!this.t0) this.t0 = Date.now();
  this.up.push(i); this.cards[i].classList.add("up"); this.cards[i].setAttribute("aria-label", this.SC.name(this.deck[i])); this.api.sfx("click");
  if (this.up.length < 2) return;
  this.moves++; this.hud(); var a = this.up[0], b = this.up[1];
  if (this.deck[a] === this.deck[b]) { this.got[a] = this.got[b] = 1; this.up = []; this.cards[a].classList.add("ok"); this.cards[b].classList.add("ok"); this.api.sfx("place");
    if (Object.keys(this.got).length === this.n) { this.done = true; var tt = Math.round((Date.now() - this.t0) / 1000), best = this.api.best("memo" + this.n + (this.fr ? "fr" : ""), this.moves, true);
      this.msg.textContent = "¡Listo! " + this.moves + " intentos en " + tt + " s." + (best === this.moves ? " ¡Récord!" : " Récord: " + best + " intentos"); this.api.sfx("win"); } }
  else { this.lock = true; setTimeout(function () { [a, b].forEach(function (k) { self.cards[k].classList.remove("up"); self.cards[k].setAttribute("aria-label", "Carta tapada " + (k + 1)); }); self.up = []; self.lock = false; }, 850); }
};
Solo.prototype.hud = function () { this.mv.innerHTML = "<small>Intentos</small><b>" + this.moves + "</b>"; };
Solo.prototype.pause = function () { this.pz = Date.now(); };
Solo.prototype.resume = function () { if (this.pz && this.t0 && !this.done) this.t0 += Date.now() - this.pz; this.pz = 0; };
Solo.prototype.destroy = function () { clearInterval(this.iv); };
window.OnlineGames.register("memotest", { Solo: Solo });
})();
