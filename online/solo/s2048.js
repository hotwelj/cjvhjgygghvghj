/* 2048 — juntá fichas iguales hasta llegar a 2048. Las fichas se deslizan, se juntan con un golpecito y las nuevas aparecen creciendo. */
(function () {
"use strict";
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.id = 0;
  var w = el("div", "so-wrap s2"); var top = el("div", "so-top");
  this.sc = el("div", "so-stat"); this.bs = el("div", "so-stat"); var nb = el("button", "on-btn small ghost", "Nueva partida"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.sc); top.appendChild(this.bs); top.appendChild(nb);
  this.grid = el("div", "s2-grid"); this.grid.setAttribute("aria-label", "Tablero de 2048"); this.grid.tabIndex = 0;
  for (var i = 0; i < 16; i++) this.grid.appendChild(el("div", "s2-bg"));
  this.layer = el("div", "s2-layer"); this.grid.appendChild(this.layer);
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
Solo.prototype.reset = function () {
  this.layer.innerHTML = ""; this.t = []; for (var i = 0; i < 16; i++) this.t.push(null); this.score = 0; this.won = false; this.over = false;
  this.add(); this.add(); this.paint(); this.msg.textContent = "";
};
Object.defineProperty(Solo.prototype, "b", { get: function () { return this.t.map(function (x) { return x ? x.v : 0; }); } });   // valores (para pruebas y para saber si se puede mover)
Solo.prototype.tile = function (v, p, cls) {
  var d = this.api.el("div", "s2-t v" + Math.min(v, 4096) + (v >= 1024 ? " sm" : "") + (cls ? " " + cls : ""), String(v)); d.style.setProperty("--r", Math.floor(p / 4)); d.style.setProperty("--c", p % 4);
  this.layer.appendChild(d); return { id: ++this.id, v: v, el: d };
};
Solo.prototype.add = function () { var e = []; for (var i = 0; i < 16; i++) if (!this.t[i]) e.push(i); if (!e.length) return; var p = e[Math.floor(Math.random() * e.length)]; this.t[p] = this.tile(Math.random() < 0.9 ? 2 : 4, p, "new"); };
Solo.prototype.line = function (dir, k) { var out = []; for (var j = 0; j < 4; j++) { var r, c; if (dir === 0) { r = k; c = j; } else if (dir === 2) { r = k; c = 3 - j; } else if (dir === 1) { r = j; c = k; } else { r = 3 - j; c = k; } out.push(r * 4 + c); } return out; };
Solo.prototype.move = function (dir) {
  if (this.over) return; if (this.busy && this.flush) this.flush(); var moved = false, self = this, gained = 0, gone = [], pops = [];
  var nt = []; for (var q = 0; q < 16; q++) nt.push(null);
  for (var k = 0; k < 4; k++) {
    var idx = this.line(dir, k), items = idx.map(function (i) { return self.t[i]; }).filter(Boolean), pos = 0;
    for (var i = 0; i < items.length; i++) {
      var a = items[i], b = items[i + 1], dest = idx[pos];
      if (b && a.v === b.v) {                                         // se juntan: las dos viajan al mismo lugar y queda una del doble
        a.v *= 2; gained += a.v; nt[dest] = a; pops.push(a); gone.push({ t: b, p: dest }); i++;
      } else nt[dest] = a;
      a.p = dest; pos++;
    }
  }
  for (var j = 0; j < 16; j++) { var was = this.t[j], is = nt[j]; if ((was && (!is || was.id !== is.id)) || (!was && is)) moved = true; }
  if (!moved && !pops.length) return;
  this.t = nt;
  nt.forEach(function (x) { if (x) { x.el.classList.remove("new", "pop"); x.el.style.setProperty("--r", Math.floor(x.p / 4)); x.el.style.setProperty("--c", x.p % 4); } });
  gone.forEach(function (g) { g.t.el.style.setProperty("--r", Math.floor(g.p / 4)); g.t.el.style.setProperty("--c", g.p % 4); g.t.el.style.zIndex = 1; });
  this.busy = true; this.score += gained; this.api.sfx(gained ? "place" : "click");
  var done = function () {                                           // al terminar de deslizar: se borran las que se fundieron, golpecito y ficha nueva
    clearTimeout(self.tm); self.flush = null;
    gone.forEach(function (g) { g.t.el.remove(); });
    pops.forEach(function (x) { x.el.textContent = String(x.v); x.el.className = "s2-t v" + Math.min(x.v, 4096) + (x.v >= 1024 ? " sm" : "") + " pop"; });
    self.add(); self.busy = false;
    if (!self.won && self.b.indexOf(2048) > -1) { self.won = true; self.msg.textContent = "¡Llegaste a 2048! Podés seguir para sumar más."; self.api.sfx("win"); }
    if (!self.canMove()) { self.over = true; self.msg.textContent = "Sin movimientos. Hiciste " + self.score + " puntos."; self.api.sfx("lose"); }
    self.paint();
    if (gained >= 16 && !self.api.rm) { var f = self.api.el("div", "s2-plus", "+" + gained); self.grid.appendChild(f); setTimeout(function () { f.remove(); }, 800); }
  };
  this.flush = done; this.tm = setTimeout(done, this.api.rm ? 0 : 120);   // si apretás otra flecha antes, se termina al toque y sigue
};
Solo.prototype.canMove = function () { var b = this.b; for (var i = 0; i < 16; i++) { if (!b[i]) return true; var r = Math.floor(i / 4), c = i % 4; if (c < 3 && b[i] === b[i + 1]) return true; if (r < 3 && b[i] === b[i + 4]) return true; } return false; };
Solo.prototype.paint = function () {
  var best = this.api.best("2048", this.score); this.sc.innerHTML = "<small>Puntos</small><b>" + this.score + "</b>"; this.bs.innerHTML = "<small>Récord</small><b>" + best + "</b>";
  this.grid.setAttribute("aria-label", "Tablero: " + this.b.map(function (v) { return v || "vacío"; }).join(", "));
};
Solo.prototype.destroy = function () { document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("s2048", { Solo: Solo });
})();
