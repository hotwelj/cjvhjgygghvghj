/* Viborita — comé y no te muerdas la cola */
(function () {
"use strict";
var N = 20;
function Solo(root, api) {
  var el = api.el, self = this; this.api = api;
  var w = el("div", "so-wrap sn"), top = el("div", "so-top");
  this.sc = el("div", "so-stat"); this.bs = el("div", "so-stat"); this.pb = el("button", "on-btn small", "Empezar"); this.pb.type = "button"; this.pb.onclick = function () { self.toggle(); };
  top.appendChild(this.sc); top.appendChild(this.bs); top.appendChild(this.pb);
  this.cv = el("canvas", "sn-cv"); this.cv.width = 480; this.cv.height = 480; this.cv.setAttribute("aria-label", "Tablero de la viborita"); this.cv.tabIndex = 0;
  this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  var pad = el("div", "sn-pad"); [["↑", 1, "Arriba"], ["←", 0, "Izquierda"], ["↓", 3, "Abajo"], ["→", 2, "Derecha"]].forEach(function (x) { var b = el("button", "sn-k k" + x[1], x[0]); b.type = "button"; b.setAttribute("aria-label", x[2]); b.addEventListener("pointerdown", function (e) { e.preventDefault(); self.turn(x[1]); if (!self.run && !self.dead) self.toggle(); }); pad.appendChild(b); });
  w.appendChild(top); w.appendChild(this.cv); w.appendChild(pad); w.appendChild(this.msg); w.appendChild(el("p", "so-help", "Flechas o WASD. Espacio pausa. Cada fruta suma y la viborita acelera."));
  root.appendChild(w); this.ctx = this.cv.getContext("2d");
  this.key = function (e) { if (e.target.tagName === "INPUT") return; var k = { ArrowLeft: 0, a: 0, A: 0, ArrowUp: 1, w: 1, W: 1, ArrowRight: 2, d: 2, D: 2, ArrowDown: 3, s: 3, S: 3 }[e.key];
    if (e.key === " ") { e.preventDefault(); self.toggle(); return; } if (k == null) return; e.preventDefault(); self.turn(k); if (!self.run && !self.dead) self.toggle(); };
  document.addEventListener("keydown", this.key);
  var sx, sy; this.cv.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  this.cv.addEventListener("touchend", function (e) { var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; self.turn(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 2) : (dy < 0 ? 1 : 3)); if (!self.run && !self.dead) self.toggle(); });
  this.cv.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
  this.reset();
}
var D = [[-1, 0], [0, -1], [1, 0], [0, 1]];
Solo.prototype.reset = function () { this.s = [[9, 10], [8, 10], [7, 10]]; this.dir = 2; this.q = []; this.score = 0; this.dead = false; this.run = false; this.speed = 140; this.food(); this.paint(); this.hud(); this.pb.textContent = "Empezar"; this.msg.textContent = ""; };
Solo.prototype.food = function () { var self = this, f; do { f = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (this.s.some(function (p) { return p[0] === f[0] && p[1] === f[1]; })); this.f = f; };
Solo.prototype.turn = function (k) { var last = this.q.length ? this.q[this.q.length - 1] : this.dir; if (k === last || (k + 2) % 4 === last || this.q.length > 2) return; this.q.push(k); };
Solo.prototype.toggle = function () {
  var self = this; if (this.dead) { this.reset(); }
  this.run = !this.run; this.pb.textContent = this.run ? "Pausa" : "Seguir"; clearTimeout(this.t);
  if (this.run) { var loop = function () { if (!self.run) return; self.step(); if (self.run) self.t = setTimeout(loop, self.speed); }; this.t = setTimeout(loop, this.speed); this.cv.focus(); }
};
Solo.prototype.step = function () {
  if (this.q.length) this.dir = this.q.shift();
  var h = this.s[0], n = [h[0] + D[this.dir][0], h[1] + D[this.dir][1]], self = this;
  var eat = n[0] === this.f[0] && n[1] === this.f[1];
  var body = eat ? this.s : this.s.slice(0, -1);
  if (n[0] < 0 || n[1] < 0 || n[0] >= N || n[1] >= N || body.some(function (p) { return p[0] === n[0] && p[1] === n[1]; })) {
    this.dead = true; this.run = false; this.pb.textContent = "Otra vez"; this.msg.textContent = "¡Chocaste! " + this.score + " puntos."; this.api.sfx("lose"); this.hud(); this.paint(); return; }
  this.s.unshift(n); if (eat) { this.score += 10; this.speed = Math.max(60, this.speed - 4); this.food(); this.api.sfx("place"); } else this.s.pop();
  this.hud(); this.paint();
};
Solo.prototype.hud = function () { var b = this.api.best("snake", this.score); this.sc.innerHTML = "<small>Puntos</small><b>" + this.score + "</b>"; this.bs.innerHTML = "<small>Récord</small><b>" + b + "</b>"; };
Solo.prototype.paint = function () {
  var c = this.ctx, z = 480 / N, i;
  for (i = 0; i < N * N; i++) { c.fillStyle = ((i % N) + Math.floor(i / N)) % 2 ? "#a3d96b" : "#9ad15f"; c.fillRect((i % N) * z, Math.floor(i / N) * z, z, z); }
  c.fillStyle = "#dc2626"; c.beginPath(); c.arc(this.f[0] * z + z / 2, this.f[1] * z + z / 2 + 1, z * 0.38, 0, 7); c.fill(); c.fillStyle = "#15803d"; c.fillRect(this.f[0] * z + z / 2 - 1, this.f[1] * z + 2, 3, 6);
  for (i = this.s.length - 1; i >= 0; i--) { var p = this.s[i], t = i / Math.max(1, this.s.length); c.fillStyle = i === 0 ? "#1e3a8a" : "hsl(222," + (70 - t * 20) + "%," + (42 + t * 18) + "%)"; var m = i === 0 ? 1 : 2; c.beginPath(); c.roundRect ? c.roundRect(p[0] * z + m, p[1] * z + m, z - 2 * m, z - 2 * m, 6) : c.rect(p[0] * z + m, p[1] * z + m, z - 2 * m, z - 2 * m); c.fill(); }
  var h = this.s[0], d = D[this.dir]; c.fillStyle = "#fff"; var ex = h[0] * z + z / 2 + d[0] * 5, ey = h[1] * z + z / 2 + d[1] * 5;
  c.beginPath(); c.arc(ex - d[1] * 5, ey - d[0] * 5, 3.2, 0, 7); c.arc(ex + d[1] * 5, ey + d[0] * 5, 3.2, 0, 7); c.fill();
};
Solo.prototype.destroy = function () { this.run = false; clearTimeout(this.t); document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("snake", { Solo: Solo });
})();
