/* Buscaminas — destapá todo sin pisar una mina */
(function () {
"use strict";
var LV = { facil: { r: 9, c: 9, m: 10, n: "Fácil" }, medio: { r: 13, c: 13, m: 28, n: "Medio" }, dificil: { r: 16, c: 16, m: 48, n: "Difícil" } };
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.lv = "facil"; this.flagMode = false;
  var w = el("div", "so-wrap bm"); var top = el("div", "so-top");
  this.lvs = el("div", "on-seg"); Object.keys(LV).forEach(function (k) { var b = el("button", null, LV[k].n); b.type = "button"; b.onclick = function () { self.lv = k; self.reset(); }; b.dataset.k = k; self.lvs.appendChild(b); });
  this.st = el("div", "so-stat"); this.tm = el("div", "so-stat"); this.fb = el("button", "on-btn small ghost bm-flag", "🚩 Marcar: no"); this.fb.type = "button"; this.fb.setAttribute("aria-pressed", "false");
  this.fb.onclick = function () { self.flagMode = !self.flagMode; self.fb.textContent = "🚩 Marcar: " + (self.flagMode ? "sí" : "no"); self.fb.setAttribute("aria-pressed", String(self.flagMode)); self.fb.classList.toggle("on", self.flagMode); };
  var nb = el("button", "on-btn small", "Nueva"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.lvs); top.appendChild(this.st); top.appendChild(this.tm); top.appendChild(this.fb); top.appendChild(nb);
  this.gw = el("div", "bm-gw"); this.g = el("div", "bm-grid"); this.gw.appendChild(this.g);
  this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  w.appendChild(top); w.appendChild(this.gw); w.appendChild(this.msg); w.appendChild(el("p", "so-help", "Clic para destapar, clic derecho (o mantené apretado, o activá 🚩) para marcar. Tocá un número con sus minas marcadas para abrir alrededor."));
  root.appendChild(w); this.iv = setInterval(function () { self.tick(); }, 250); this.reset();
}
Solo.prototype.reset = function () {
  var L = LV[this.lv], self = this; this.R = L.r; this.C = L.c; this.M = L.m; this.mine = []; this.open = []; this.flag = []; this.started = 0; this.done = false; this.opened = 0;
  for (var i = 0; i < this.R * this.C; i++) { this.mine.push(false); this.open.push(false); this.flag.push(false); }
  [].forEach.call(this.lvs.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === self.lv)); });
  this.g.style.gridTemplateColumns = "repeat(" + this.C + ", var(--bm))"; this.g.innerHTML = ""; this.cells = [];
  for (i = 0; i < this.R * this.C; i++) (function (i) {
    var b = self.api.el("button", "bm-c"); b.type = "button"; b.setAttribute("aria-label", "Casilla " + (Math.floor(i / self.C) + 1) + "," + (i % self.C + 1));
    var lp = null, long = false;
    b.onclick = function () { if (long) { long = false; return; } if (self.flagMode) self.toggleFlag(i); else self.reveal(i); };
    b.oncontextmenu = function (e) { e.preventDefault(); self.toggleFlag(i); };
    b.addEventListener("touchstart", function () { long = false; lp = setTimeout(function () { long = true; self.toggleFlag(i); if (navigator.vibrate) navigator.vibrate(25); }, 420); }, { passive: true });
    b.addEventListener("touchend", function () { clearTimeout(lp); }); b.addEventListener("touchmove", function () { clearTimeout(lp); }, { passive: true });
    self.g.appendChild(b); self.cells.push(b);
  })(i);
  this.msg.textContent = ""; this.paint();
};
Solo.prototype.nb = function (i) { var r = Math.floor(i / this.C), c = i % this.C, o = []; for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; var rr = r + dr, cc = c + dc; if (rr >= 0 && rr < this.R && cc >= 0 && cc < this.C) o.push(rr * this.C + cc); } return o; };
Solo.prototype.count = function (i) { var self = this; return this.nb(i).filter(function (j) { return self.mine[j]; }).length; };
Solo.prototype.place = function (safe) {                       // la primera casilla y sus vecinas nunca tienen mina
  var ban = {}, n = 0, self = this; ban[safe] = 1; this.nb(safe).forEach(function (j) { ban[j] = 1; });
  while (n < this.M) { var k = Math.floor(Math.random() * this.R * this.C); if (!this.mine[k] && !ban[k]) { this.mine[k] = true; n++; } }
  this.started = Date.now();
};
Solo.prototype.toggleFlag = function (i) { if (this.done || this.open[i]) return; this.flag[i] = !this.flag[i]; this.api.sfx("click"); this.paint(); };
Solo.prototype.reveal = function (i) {
  this.lastI = i;
  if (this.done || this.flag[i]) return; var self = this;
  if (!this.started) this.place(i);
  if (this.open[i]) {                                           // "chording": abrir vecinos si las banderas coinciden
    var n = this.count(i), f = this.nb(i).filter(function (j) { return self.flag[j]; }).length;
    if (n && f === n) this.nb(i).forEach(function (j) { if (!self.open[j] && !self.flag[j]) self.flood(j); });
  } else this.flood(i);
  if (this.done) return this.paint();
  if (this.opened === this.R * this.C - this.M) { this.done = "win"; var t = Math.round((Date.now() - this.started) / 1000), best = this.api.best("bm_" + this.lv, t, true);
    this.msg.textContent = "¡Ganaste en " + t + " s!" + (best === t ? " ¡Récord!" : " Récord: " + best + " s"); this.api.sfx("win"); }
  else this.api.sfx("place");
  this.paint();
};
Solo.prototype.flood = function (i) {
  var st = [i], self = this;
  while (st.length) { var k = st.pop(); if (this.open[k] || this.flag[k]) continue;
    if (this.mine[k]) { this.done = "lose"; this.boom = k; this.msg.textContent = "¡Boom! Pisaste una mina. Probá de nuevo."; this.api.sfx("lose"); return; }
    this.open[k] = true; this.opened++; if (!this.count(k)) this.nb(k).forEach(function (j) { if (!self.open[j]) st.push(j); }); }
};
Solo.prototype.tick = function () { if (this.started && !this.done) this.tm.innerHTML = "<small>Tiempo</small><b>" + Math.floor(((this.pz || Date.now()) - this.started) / 1000) + "</b>"; };
Solo.prototype.paint = function () {
  var self = this, fl = this.flag.filter(Boolean).length;
  this.st.innerHTML = "<small>Minas</small><b>" + (this.M - fl) + "</b>"; if (!this.started) this.tm.innerHTML = "<small>Tiempo</small><b>0</b>";
  this.cells.forEach(function (b, i) {
    var was = b.classList.contains("o"); if (self.lastI == null) self.lastI = 0; var cls = "bm-c" + (((i % self.C) + Math.floor(i / self.C)) % 2 ? " alt" : ""), txt = "";
    if (self.open[i]) { var n = self.count(i); cls += " o n" + n + (was ? "" : " pop"); txt = n || ""; if (!was) b.style.animationDelay = Math.min(300, (Math.abs(i % self.C - (self.lastI % self.C)) + Math.abs(Math.floor(i / self.C) - Math.floor(self.lastI / self.C))) * 18) + "ms"; }
    else if (self.done === "lose" && self.mine[i]) { cls += " mine" + (i === self.boom ? " boom" : ""); txt = "💣"; }
    else if (self.flag[i]) { cls += " f" + (self.done === "lose" && !self.mine[i] ? " bad" : ""); txt = "🚩"; }
    else if (self.done === "win" && self.mine[i]) { cls += " f"; txt = "🚩"; }
    b.className = cls; b.textContent = txt; b.disabled = !!self.done;
  });
};
Solo.prototype.pause = function () { this.pz = Date.now(); };
Solo.prototype.resume = function () { if (this.pz && this.started && !this.done) this.started += Date.now() - this.pz; this.pz = 0; };
Solo.prototype.destroy = function () { clearInterval(this.iv); };
window.OnlineGames.register("buscaminas", { Solo: Solo });
})();
