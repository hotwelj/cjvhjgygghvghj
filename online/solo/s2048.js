/* 2048 — juntá fichas iguales hasta llegar a 2048 */
(function () {
"use strict";
function Solo(root, api) {
  var el = api.el, self = this; this.api = api;
  var w = el("div", "so-wrap s2"); var top = el("div", "so-top");
  this.sc = el("div", "so-stat"); this.bs = el("div", "so-stat"); var nb = el("button", "on-btn small ghost", "Nueva partida"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.sc); top.appendChild(this.bs); top.appendChild(nb);
  this.grid = el("div", "s2-grid"); this.grid.setAttribute("aria-label", "Tablero de 2048"); this.grid.tabIndex = 0;
  this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  w.appendChild(top); w.appendChild(this.grid); w.appendChild(this.msg); w.appendChild(el("p", "so-help", "Flechas o WASD en la compu; deslizá el dedo en el celu."));
  root.appendChild(w);
  this.key = function (e) { var k = { ArrowLeft: 0, a: 0, A: 0, ArrowUp: 1, w: 1, W: 1, ArrowRight: 2, d: 2, D: 2, ArrowDown: 3, s: 3, S: 3 }[e.key]; if (k == null || e.target.tagName === "INPUT") return; e.preventDefault(); self.move(k); };
  document.addEventListener("keydown", this.key);
  var sx = 0, sy = 0; this.grid.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  this.grid.addEventListener("touchend", function (e) { var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; self.move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 2) : (dy < 0 ? 1 : 3)); });
  this.grid.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
  this.reset();
}
Solo.prototype.reset = function () { this.b = []; for (var i = 0; i < 16; i++) this.b.push(0); this.score = 0; this.won = false; this.over = false; this.add(); this.add(); this.paint(); this.msg.textContent = ""; };
Solo.prototype.add = function () { var e = []; for (var i = 0; i < 16; i++) if (!this.b[i]) e.push(i); if (!e.length) return; this.b[e[Math.floor(Math.random() * e.length)]] = Math.random() < 0.9 ? 2 : 4; this.fresh = true; };
Solo.prototype.line = function (dir, k) { var out = []; for (var j = 0; j < 4; j++) { var r, c; if (dir === 0) { r = k; c = j; } else if (dir === 2) { r = k; c = 3 - j; } else if (dir === 1) { r = j; c = k; } else { r = 3 - j; c = k; } out.push(r * 4 + c); } return out; };
Solo.prototype.move = function (dir) {
  if (this.over) return; var moved = false, self = this, gained = 0; this.merged = {};
  for (var k = 0; k < 4; k++) {
    var idx = this.line(dir, k), vals = idx.map(function (i) { return self.b[i]; }).filter(Boolean), res = [];
    for (var i = 0; i < vals.length; i++) { if (vals[i] === vals[i + 1]) { res.push(vals[i] * 2); gained += vals[i] * 2; this.merged[idx[res.length - 1]] = 1; i++; } else res.push(vals[i]); }
    while (res.length < 4) res.push(0);
    idx.forEach(function (p, j) { if (self.b[p] !== res[j]) moved = true; self.b[p] = res[j]; });
  }
  if (!moved) return;
  this.score += gained; this.add(); this.api.sfx(gained ? "place" : "click");
  if (!this.won && this.b.indexOf(2048) > -1) { this.won = true; this.msg.textContent = "¡Llegaste a 2048! Podés seguir para sumar más."; this.api.sfx("win"); }
  if (!this.canMove()) { this.over = true; this.msg.textContent = "Sin movimientos. Hiciste " + this.score + " puntos."; this.api.sfx("lose"); }
  this.paint();
};
Solo.prototype.canMove = function () { for (var i = 0; i < 16; i++) { if (!this.b[i]) return true; var r = Math.floor(i / 4), c = i % 4; if (c < 3 && this.b[i] === this.b[i + 1]) return true; if (r < 3 && this.b[i] === this.b[i + 4]) return true; } return false; };
Solo.prototype.paint = function () {
  var best = this.api.best("2048", this.score); this.sc.innerHTML = "<small>Puntos</small><b>" + this.score + "</b>"; this.bs.innerHTML = "<small>Récord</small><b>" + best + "</b>";
  var g = this.grid; g.innerHTML = "";
  for (var i = 0; i < 16; i++) { var v = this.b[i], t = this.api.el("div", "s2-t" + (v ? " v" + Math.min(v, 4096) : "") + (this.merged && this.merged[i] ? " pop" : "")); t.textContent = v || ""; if (v >= 1024) t.classList.add("sm"); g.appendChild(t); }
  g.setAttribute("aria-label", "Tablero: " + this.b.map(function (v) { return v || "vacío"; }).join(", "));
};
Solo.prototype.destroy = function () { document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("s2048", { Solo: Solo });
})();
