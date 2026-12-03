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
  if (this.run) { var loop = function () { if (!self.run) return; self.step(); if (self.run) self.t = setTimeout(loop, self.speed); }; this.t = setTimeout(loop, this.speed); this.cv.focus(); this.stepT = performance.now(); this.anim(); }
};
Solo.prototype.step = function () {
  this.prevS = this.s.map(function (p) { return p.slice(); }); this.stepT = performance.now();
  if (this.q.length) this.dir = this.q.shift();
  var h = this.s[0], n = [h[0] + D[this.dir][0], h[1] + D[this.dir][1]], self = this;
  var eat = n[0] === this.f[0] && n[1] === this.f[1];
  var body = eat ? this.s : this.s.slice(0, -1);
  if (n[0] < 0 || n[1] < 0 || n[0] >= N || n[1] >= N || body.some(function (p) { return p[0] === n[0] && p[1] === n[1]; })) {
    this.dead = true; this.run = false; this.pb.textContent = "Otra vez"; this.msg.textContent = "¡Chocaste! " + this.score + " puntos."; this.api.sfx("lose"); this.hud(); this.paint(); return; }
  this.s.unshift(n); if (eat) { if (!this.api.rm) for (var k = 0; k < 14; k++) this.sparks = (this.sparks || []).concat([{ x: n[0] * 480 / N + 12, y: n[1] * 480 / N + 12, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, l: 1, c: k % 2 ? "#fde047" : "#ef4444" }]); this.score += 10; this.speed = Math.max(60, this.speed - 4); this.food(); this.api.sfx("place"); } else this.s.pop();
  this.hud(); this.paint();
};
Solo.prototype.hud = function () { var b = this.api.best("snake", this.score); this.sc.innerHTML = "<small>Puntos</small><b>" + this.score + "</b>"; this.bs.innerHTML = "<small>Récord</small><b>" + b + "</b>"; };
/* dibujo con movimiento suave: entre paso y paso la viborita se desliza (no salta de casilla en casilla) */
Solo.prototype.paint = function () { this.draw(); };
Solo.prototype.draw = function () {
  var c = this.ctx, z = 480 / N, i, now = performance.now(), self = this;
  var f = this.run && this.prevS ? Math.min(1, (now - this.stepT) / this.speed) : 1;
  // pasto con cuadritos y algo de textura
  for (i = 0; i < N * N; i++) { c.fillStyle = ((i % N) + Math.floor(i / N)) % 2 ? "#a3d96b" : "#94cd58"; c.fillRect((i % N) * z, Math.floor(i / N) * z, z, z); }
  if (!this.tufts) { this.tufts = []; for (i = 0; i < 70; i++) this.tufts.push([Math.random() * 480, Math.random() * 480]); }
  c.strokeStyle = "rgba(21,128,61,.35)"; c.lineWidth = 1.4; this.tufts.forEach(function (t) { c.beginPath(); c.moveTo(t[0], t[1]); c.lineTo(t[0] - 2, t[1] - 5); c.moveTo(t[0] + 2, t[1]); c.lineTo(t[0] + 3, t[1] - 5); c.stroke(); });
  // manzana que late
  var bob = this.api.rm ? 0 : Math.sin(now / 260) * 1.5, ax = this.f[0] * z + z / 2, ay = this.f[1] * z + z / 2 + bob;
  c.fillStyle = "rgba(0,0,0,.18)"; c.beginPath(); c.ellipse(ax + 1, this.f[1] * z + z - 3, z * 0.3, 3, 0, 0, 7); c.fill();
  var ag = c.createRadialGradient(ax - 3, ay - 4, 1, ax, ay, z * 0.42); ag.addColorStop(0, "#fca5a5"); ag.addColorStop(0.5, "#ef4444"); ag.addColorStop(1, "#991b1b");
  c.fillStyle = ag; c.beginPath(); c.arc(ax - 3, ay + 1, z * 0.3, 0, 7); c.arc(ax + 3, ay + 1, z * 0.3, 0, 7); c.fill();
  c.strokeStyle = "#78350f"; c.lineWidth = 2; c.beginPath(); c.moveTo(ax, ay - z * 0.22); c.lineTo(ax + 1, ay - z * 0.42); c.stroke();
  c.fillStyle = "#16a34a"; c.beginPath(); c.ellipse(ax + 5, ay - z * 0.38, 5, 2.6, -0.5, 0, 7); c.fill();
  // cuerpo: posiciones interpoladas entre el paso anterior y el actual
  var pts = this.s.map(function (p, k) { var q = self.prevS && self.prevS[k] ? self.prevS[k] : (self.prevS ? self.prevS[self.prevS.length - 1] : p); if (Math.abs(q[0] - p[0]) > 1 || Math.abs(q[1] - p[1]) > 1) q = p; return [(q[0] + (p[0] - q[0]) * f) * z + z / 2, (q[1] + (p[1] - q[1]) * f) * z + z / 2]; });
  c.lineCap = "round"; c.lineJoin = "round";
  c.strokeStyle = "rgba(0,0,0,.18)"; c.lineWidth = z * 0.78; c.beginPath(); pts.forEach(function (p, k) { if (k) c.lineTo(p[0] + 2, p[1] + 3); else c.moveTo(p[0] + 2, p[1] + 3); }); c.stroke();
  for (i = pts.length - 1; i > 0; i--) { var t = i / Math.max(1, pts.length - 1); c.strokeStyle = "hsl(" + (222 - t * 30) + "," + (75 - t * 15) + "%," + (45 + t * 15) + "%)"; c.lineWidth = z * (0.78 - t * 0.22); c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i - 1][0], pts[i - 1][1]); c.stroke(); }
  // manchitas del lomo
  c.fillStyle = "rgba(255,255,255,.22)"; for (i = 2; i < pts.length; i += 2) { c.beginPath(); c.arc(pts[i][0], pts[i][1] - 2, z * 0.1, 0, 7); c.fill(); }
  // cabeza con ojos que miran adonde va, y lengüita
  var h = pts[0], d = D[this.dir]; c.fillStyle = "#1e3a8a"; c.beginPath(); c.arc(h[0], h[1], z * 0.44, 0, 7); c.fill();
  if (this.run && !this.api.rm && Math.floor(now / 320) % 3 === 0) { c.strokeStyle = "#ef4444"; c.lineWidth = 2; c.beginPath(); c.moveTo(h[0] + d[0] * z * 0.4, h[1] + d[1] * z * 0.4); c.lineTo(h[0] + d[0] * z * 0.7, h[1] + d[1] * z * 0.7); c.stroke(); }
  var ex = h[0] + d[0] * 4, ey = h[1] + d[1] * 4;
  [[-1], [1]].forEach(function (sd) { var px = ex - d[1] * 5.5 * sd[0], py = ey + d[0] * 5.5 * sd[0]; c.fillStyle = "#fff"; c.beginPath(); c.arc(px, py, 3.8, 0, 7); c.fill(); c.fillStyle = "#111827"; c.beginPath(); c.arc(px + d[0] * 1.4, py + d[1] * 1.4, 1.9, 0, 7); c.fill(); });
  if (this.dead) { c.fillStyle = "#fde047"; c.font = "bold 16px Arial"; c.fillText("✦", h[0] - 14, h[1] - 12); c.fillText("✦", h[0] + 8, h[1] - 14); }
  // chispitas al comer
  this.sparks = (this.sparks || []).filter(function (q) { q.l -= 0.03; q.x += q.vx; q.y += q.vy; c.globalAlpha = Math.max(0, q.l); c.fillStyle = q.c; c.fillRect(q.x, q.y, 4, 4); c.globalAlpha = 1; return q.l > 0; });
};
Solo.prototype.anim = function () { var self = this; cancelAnimationFrame(this.raf); var go = function () { if (self.gone) return; self.draw(); if (self.run || (self.sparks && self.sparks.length)) self.raf = requestAnimationFrame(go); }; this.raf = requestAnimationFrame(go); };
Solo.prototype.pause = function () { if (this.run) this.toggle(); };
Solo.prototype.destroy = function () { this.gone = true; cancelAnimationFrame(this.raf); this.run = false; clearTimeout(this.t); document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("snake", { Solo: Solo });
})();
