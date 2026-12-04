/* Ruleta europea (un solo cero) — el número sale del servidor; la rueda solo lo muestra */
(function () {
"use strict";
var U = window.CasinoUI;
var ORDEN = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
var ROJOS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
function color(n) { return n === 0 ? "verde" : ROJOS.indexOf(n) > -1 ? "rojo" : "negro"; }
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.bets = {}; this.hist = []; this.last = null; this.rot = 0;
  var w = el("div", "so-wrap cx"); root.appendChild(w);
  this.hd = U.header(api, w);
  var t = el("div", "cx-table rl"); w.appendChild(t);
  var top = el("div", "rl-top"); t.appendChild(top);
  this.cv = el("canvas", "rl-wheel"); this.cv.width = 520; this.cv.height = 520; this.cv.setAttribute("aria-hidden", "true"); top.appendChild(this.cv);
  var side = el("div", "rl-side"); top.appendChild(side);
  this.res = el("div", "rl-res", "—"); this.res.setAttribute("aria-live", "polite"); side.appendChild(this.res);
  this.histEl = el("div", "rl-hist"); side.appendChild(this.histEl);
  this.tot = el("div", "rl-tot"); side.appendChild(this.tot);
  this.ban = U.banner(api, t);
  // paño de apuestas
  var bw = el("div", "rl-boardw"), b = el("div", "rl-board"); bw.appendChild(b); w.appendChild(bw); this.cells = {};
  var add = function (key, label, cls, style, aria) { var c = el("button", "rl-c " + (cls || ""), label); c.type = "button"; c.setAttribute("aria-label", aria || label); if (style) c.style.cssText = style; c.onclick = function () { self.place(key); }; b.appendChild(c); self.cells[key] = c; return c; };
  add("pleno:0", "0", "verde", "grid-row:1/4;grid-column:1", "Pleno al 0");
  for (var n = 1; n <= 36; n++) { var col = Math.ceil(n / 3) + 1, row = 3 - ((n - 1) % 3); add("pleno:" + n, String(n), color(n), "grid-row:" + row + ";grid-column:" + col, "Pleno al " + n + ", " + color(n)); }
  [3, 2, 1].forEach(function (c, i) { add("columna:" + c, "2 a 1", "out", "grid-row:" + (i + 1) + ";grid-column:14", "Columna " + c + " (paga 2 a 1)"); });
  [1, 2, 3].forEach(function (d) { add("docena:" + d, ["1ra 12", "2da 12", "3ra 12"][d - 1], "out", "grid-row:4;grid-column:" + (2 + (d - 1) * 4) + "/span 4", "Docena " + d + " (paga 2 a 1)"); });
  [["mitad:menor", "1-18"], ["paridad:par", "Par"], ["color:rojo", "◆"], ["color:negro", "◆"], ["paridad:impar", "Impar"], ["mitad:mayor", "19-36"]].forEach(function (x, i) {
    add(x[0], x[1], "out" + (x[0] === "color:rojo" ? " rojo" : x[0] === "color:negro" ? " negro" : ""), "grid-row:5;grid-column:" + (2 + i * 2) + "/span 2", { "mitad:menor": "Del 1 al 18", "paridad:par": "Par", "color:rojo": "Rojo", "color:negro": "Negro", "paridad:impar": "Impar", "mitad:mayor": "Del 19 al 36" }[x[0]] + " (paga 1 a 1)"); });
  this.pick = U.betPicker(api, { def: 50, label: "Ficha" }); this.pick.el.classList.add("rl-pick"); w.appendChild(this.pick.el);
  var row = el("div", "cx-actions"); w.appendChild(row);
  var B = function (txt, cls, fn) { var x = el("button", "on-btn " + cls, txt); x.type = "button"; x.onclick = fn; row.appendChild(x); return x; };
  this.bSpin = B("Girar", "green", function () { self.spin(); });
  this.bUndo = B("Deshacer", "ghost", function () { self.undo(); });
  this.bClr = B("Borrar todo", "ghost", function () { self.bets = {}; self.stack = []; self.paintBets(); });
  this.bRep = B("Repetir apuesta", "ghost", function () { if (self.last) { self.bets = JSON.parse(JSON.stringify(self.last)); self.stack = []; self.paintBets(); } });
  w.appendChild(el("p", "so-help", "Elegí el valor de la ficha y tocá en el paño donde querés apostar. Pleno paga 35 a 1, docena y columna 2 a 1, el resto 1 a 1. Máximo 10.000 por giro."));
  this.stack = []; this.drawWheel(); this.paintBets();
  U.call(api, "casino_estado").then(function (r) { self.hd.set(r.saldo, r.recarga); if (r.mano) self.ban.show("Tenés una mano abierta en otro juego del casino. Terminala primero.", "lose"); }).catch(function (e) { api.toast(e.message); });
}
Solo.prototype.place = function (k) {
  if (this.spinning) return; var v = this.pick.get(), cur = this.bets[k] || 0, tot = this.total();
  if (cur + v > 5000) { this.api.toast("Máximo 5.000 por casillero"); return; } if (tot + v > 10000) { this.api.toast("Máximo 10.000 por giro"); return; }
  this.bets[k] = cur + v; this.stack.push([k, v]); this.api.sfx("click"); this.paintBets();
};
Solo.prototype.undo = function () { var s = this.stack.pop(); if (!s) return; this.bets[s[0]] -= s[1]; if (this.bets[s[0]] <= 0) delete this.bets[s[0]]; this.paintBets(); };
Solo.prototype.total = function () { var t = 0; for (var k in this.bets) t += this.bets[k]; return t; };
Solo.prototype.paintBets = function () {
  for (var k in this.cells) { var c = this.cells[k], v = this.bets[k]; var tag = c.querySelector(".rl-chip"); if (v) { if (!tag) { tag = document.createElement("span"); tag.className = "rl-chip"; c.appendChild(tag); } tag.textContent = v >= 1000 ? (v / 1000).toLocaleString("es-AR") + "k" : v; } else if (tag) tag.remove(); }
  var t = this.total(); this.tot.innerHTML = "<small>Apostado</small><b>" + U.fmt(t) + "</b>"; this.bSpin.disabled = !t || this.spinning; this.bUndo.disabled = !this.stack.length || this.spinning; this.bClr.disabled = !t || this.spinning; this.bRep.disabled = !this.last || this.spinning;
};
Solo.prototype.drawWheel = function (ballAng) {
  var c = this.cv.getContext("2d"), R = 260, n = ORDEN.length, a0 = this.rot;
  c.clearRect(0, 0, 520, 520); c.save(); c.translate(R, R);
  c.beginPath(); c.arc(0, 0, R - 2, 0, 7); var g = c.createRadialGradient(0, 0, 60, 0, 0, R); g.addColorStop(0, "#5b3416"); g.addColorStop(1, "#2a160a"); c.fillStyle = g; c.fill();
  for (var i = 0; i < n; i++) { var s = a0 + i * 2 * Math.PI / n - Math.PI / 2 - Math.PI / n, e = s + 2 * Math.PI / n, num = ORDEN[i];
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R - 22, s, e); c.closePath(); c.fillStyle = num === 0 ? "#15803d" : color(num) === "rojo" ? "#b91c1c" : "#111827"; c.fill(); c.strokeStyle = "#d4af37"; c.lineWidth = 1.5; c.stroke();
    c.save(); c.rotate((s + e) / 2 + Math.PI / 2); c.fillStyle = "#fff"; c.font = "bold 19px Arial"; c.textAlign = "center"; c.fillText(String(num), 0, -(R - 46)); c.restore(); }
  c.beginPath(); c.arc(0, 0, R - 92, 0, 7); var g2 = c.createRadialGradient(-30, -30, 10, 0, 0, R - 92); g2.addColorStop(0, "#8b5a2b"); g2.addColorStop(1, "#4a2a10"); c.fillStyle = g2; c.fill();
  c.beginPath(); c.arc(0, 0, 38, 0, 7); c.fillStyle = "#d4af37"; c.fill(); for (var k = 0; k < 4; k++) { c.save(); c.rotate(a0 + k * Math.PI / 2); c.fillStyle = "#b8922a"; c.fillRect(-5, -90, 10, 60); c.restore(); }
  var ba = ballAng == null ? -Math.PI / 2 : ballAng; c.beginPath(); c.arc(Math.cos(ba) * (R - 70), Math.sin(ba) * (R - 70), 10, 0, 7); var gb = c.createRadialGradient(Math.cos(ba) * (R - 70) - 3, Math.sin(ba) * (R - 70) - 3, 1, Math.cos(ba) * (R - 70), Math.sin(ba) * (R - 70), 10); gb.addColorStop(0, "#fff"); gb.addColorStop(1, "#bbb"); c.fillStyle = gb; c.fill();
  c.restore();
  c.beginPath(); c.moveTo(R - 12, 2); c.lineTo(R + 12, 2); c.lineTo(R, 26); c.closePath(); c.fillStyle = "#fbbf24"; c.fill();
};
Solo.prototype.spin = function () {
  var self = this, aps = []; for (var k in this.bets) { var p = k.split(":"), v = p[1]; aps.push({ t: p[0], v: p[0] === "pleno" || p[0] === "docena" || p[0] === "columna" ? +v : v, m: this.bets[k] }); }
  if (!aps.length) return; this.spinning = true; this.paintBets(); this.ban.hide(); this.api.sfx("click"); if (window.Locutor) Locutor.decir("rl_nova", 2);
  U.call(this.api, "rl_girar", { apuestas: aps }).then(function (r) { self.animate(r.fin.numero, function () { self.result(r); }); })
    .catch(function (e) { self.spinning = false; self.paintBets(); self.api.toast(e.message); });
};
Solo.prototype.animate = function (num, done) {
  var self = this, n = ORDEN.length, idx = ORDEN.indexOf(num), start = this.rot, target = -idx * 2 * Math.PI / n, cur = ((start % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  var delta = target - cur; while (delta > -2 * Math.PI * 5) delta -= 2 * Math.PI; var t0 = performance.now(), D = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 4200;
  var step = function (now) { var p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3); self.rot = start + delta * e; var ball = -Math.PI / 2 + (1 - e) * 14 * Math.PI; self.drawWheel(ball); if (p < 1) self.raf = requestAnimationFrame(step); else done(); };
  this.raf = requestAnimationFrame(step);
};
Solo.prototype.result = function (r) {
  var f = r.fin, net = f.cobro - f.apostado; this.spinning = false; this.hd.set(r.saldo); this.last = JSON.parse(JSON.stringify(this.bets)); this.bets = {}; this.stack = [];
  this.res.textContent = f.numero; this.res.className = "rl-res " + f.color; this.hist.unshift(f.numero); this.hist = this.hist.slice(0, 12);
  this.histEl.innerHTML = ""; var self = this; this.hist.forEach(function (n) { var s = self.api.el("span", color(n), String(n)); self.histEl.appendChild(s); });
  for (var k in this.cells) this.cells[k].classList.toggle("hit", k === "pleno:" + f.numero);
  this.ban.show("Salió el " + f.numero + " " + f.color + (f.cobro ? " · cobrás " + U.fmt(f.cobro) : " · no ganaste esta vez"), net > 0 ? "win" : f.cobro ? "" : "lose");
  this.api.sfx(net > 0 ? "win" : f.cobro ? "tick" : "lose"); this.paintBets(); if (window.Locutor) Locutor.decir("rl_n" + f.numero, 3);   // la croupier canta el número
};
Solo.prototype.destroy = function () { cancelAnimationFrame(this.raf); };
window.OnlineGames.register("ruleta", { Solo: Solo });
})();
