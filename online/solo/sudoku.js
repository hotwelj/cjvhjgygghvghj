/* Sudoku — generado al momento, con solución única */
(function (root) {
"use strict";
var LV = { facil: [40, "Fácil"], medio: [48, "Medio"], dificil: [54, "Difícil"] };
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function ok(g, i, v) { var r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3, k; for (k = 0; k < 9; k++) { if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false; if (g[(br + Math.floor(k / 3)) * 9 + bc + k % 3] === v) return false; } return true; }
function fill(g) { var i = g.indexOf(0); if (i < 0) return true; var vs = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]); for (var k = 0; k < 9; k++) { if (ok(g, i, vs[k])) { g[i] = vs[k]; if (fill(g)) return true; g[i] = 0; } } return false; }
function countSol(g, lim) {                                      // cuenta soluciones (corta en lim); elige la casilla con menos opciones
  var best = -1, bo = null, i, v;
  for (i = 0; i < 81; i++) if (!g[i]) { var o = []; for (v = 1; v <= 9; v++) if (ok(g, i, v)) o.push(v); if (!o.length) return 0; if (!bo || o.length < bo.length) { bo = o; best = i; if (o.length === 1) break; } }
  if (best < 0) return 1; var n = 0;
  for (var k = 0; k < bo.length && n < lim; k++) { g[best] = bo[k]; n += countSol(g, lim - n); } g[best] = 0; return n;
}
function generate(holes) {
  var sol = []; for (var i = 0; i < 81; i++) sol.push(0); fill(sol);
  var puz = sol.slice(), order = shuffle(Array.from({ length: 81 }, function (_, i) { return i; })), removed = 0;
  for (var k = 0; k < 81 && removed < holes; k++) { var p = order[k], keep = puz[p]; puz[p] = 0; if (countSol(puz.slice(), 2) !== 1) puz[p] = keep; else removed++; }
  return { sol: sol, puz: puz };
}
if (typeof module !== "undefined" && module.exports) { module.exports = { generate: generate, countSol: countSol }; return; }
function Solo(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.lv = "facil"; this.sel = -1;
  var w = el("div", "so-wrap sd"), top = el("div", "so-top");
  this.lvs = el("div", "on-seg"); Object.keys(LV).forEach(function (k) { var b = el("button", null, LV[k][1]); b.type = "button"; b.dataset.k = k; b.onclick = function () { self.lv = k; self.reset(); }; self.lvs.appendChild(b); });
  this.tm = el("div", "so-stat"); this.er = el("div", "so-stat"); var nb = el("button", "on-btn small", "Nuevo"); nb.type = "button"; nb.onclick = function () { self.reset(); };
  top.appendChild(this.lvs); top.appendChild(this.tm); top.appendChild(this.er); top.appendChild(nb);
  this.g = el("div", "sd-grid"); this.g.setAttribute("role", "grid"); this.g.setAttribute("aria-label", "Sudoku"); this.cells = [];
  for (var i = 0; i < 81; i++) (function (i) { var b = el("button", "sd-c"); b.type = "button"; b.onclick = function () { self.sel = i; self.paint(); }; if (i % 9 === 2 || i % 9 === 5) b.classList.add("br"); if (Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5) b.classList.add("bb"); self.g.appendChild(b); self.cells.push(b); })(i);
  var pad = el("div", "sd-pad"); this.pads = []; for (var v = 1; v <= 9; v++) (function (v) { var b = el("button", "sd-n", String(v)); b.type = "button"; b.onclick = function () { self.put(v); }; var q = el("small", "sd-q"); b.appendChild(q); b._q = q; pad.appendChild(b); self.pads[v] = b; })(v);
  var del = el("button", "sd-n del", "Borrar"); del.type = "button"; del.onclick = function () { self.put(0); }; pad.appendChild(del);
  this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  w.appendChild(top); w.appendChild(this.g); w.appendChild(pad); w.appendChild(this.msg); rootEl.appendChild(w);
  this.key = function (e) { if (e.target.tagName === "INPUT") return; if (/^[1-9]$/.test(e.key)) { self.put(+e.key); e.preventDefault(); } else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") { self.put(0); e.preventDefault(); }
    else { var m = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key]; if (m && self.sel >= 0) { var n = self.sel + m; if (n >= 0 && n < 81 && !(Math.abs(m) === 1 && Math.floor(n / 9) !== Math.floor(self.sel / 9))) { self.sel = n; self.paint(); } e.preventDefault(); } } };
  document.addEventListener("keydown", this.key);
  this.iv = setInterval(function () { if (!self.done && self.t0) self.tm.innerHTML = "<small>Tiempo</small><b>" + fmt((self.pz || Date.now()) - self.t0) + "</b>"; }, 500);
  this.reset();
}
function fmt(ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
Solo.prototype.reset = function () {
  var self = this, G = generate(LV[this.lv][0]); this.sol = G.sol; this.puz = G.puz; this.cur = G.puz.slice(); this.errs = 0; this.done = false; this.t0 = Date.now(); this.sel = this.cur.indexOf(0); this.tm.innerHTML = "<small>Tiempo</small><b>0:00</b>";
  [].forEach.call(this.lvs.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === self.lv)); }); this.msg.textContent = ""; this.paint();
};
Solo.prototype.put = function (v) {
  var i = this.sel; if (this.done || i < 0 || this.puz[i]) return;
  this.cur[i] = v; if (v && v !== this.sol[i]) { this.errs++; this.api.sfx("lose"); } else if (v) { this.api.sfx("place"); var sw = this; setTimeout(function () { sw.wave(i); }, 0); }
  if (this.cur.every(function (x, k) { return x === this.sol[k]; }, this)) { this.done = true; var t = Math.round((Date.now() - this.t0) / 1000), best = this.api.best("sudoku_" + this.lv, t, true);
    this.msg.textContent = "¡Resuelto en " + fmt(t * 1000) + "!" + (best === t ? " ¡Récord!" : " Récord: " + fmt(best * 1000)); this.api.sfx("win"); }
  this.paint();
};
/* detalle: cuando completás una fila, columna o cuadrado, se ilumina en ola */
Solo.prototype.wave = function (i) {
  var self = this, r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3, units = [[], [], []], k, n = 0;
  for (k = 0; k < 9; k++) { units[0].push(r * 9 + k); units[1].push(k * 9 + c); units[2].push((br + Math.floor(k / 3)) * 9 + bc + k % 3); }
  units.forEach(function (u) { if (!u.every(function (q) { return self.cur[q] === self.sol[q]; })) return; n++;
    u.forEach(function (q, j) { var b = self.cells[q]; b.style.animationDelay = (Math.abs(q - i) % 9) * 35 + "ms"; b.classList.remove("wave"); void b.offsetWidth; b.classList.add("wave"); setTimeout(function () { b.classList.remove("wave"); }, 900); }); });
  if (n && !this.done) this.api.sfx("tick");
};
Solo.prototype.paint = function () {
  var s = this.sel, sv = s >= 0 ? this.cur[s] : 0, self = this;
  this.er.innerHTML = "<small>Errores</small><b>" + this.errs + "</b>";
  var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; this.cur.forEach(function (x, k) { if (x && x === self.sol[k]) cnt[x]++; });
  for (var v = 1; v <= 9; v++) { var pb = this.pads[v]; pb._q.textContent = cnt[v] >= 9 ? "✓" : String(9 - cnt[v]); pb.classList.toggle("full", cnt[v] >= 9); }   // cuántos te faltan de cada número
  this.cells.forEach(function (b, i) {
    var v = self.cur[i], r = Math.floor(i / 9), c = i % 9, sr = Math.floor(s / 9), scc = s % 9;
    var rel = s >= 0 && (r === sr || c === scc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(scc / 3)));
    b.textContent = v || ""; b.className = "sd-c" + (c === 2 || c === 5 ? " br" : "") + (r === 2 || r === 5 ? " bb" : "") + (self.puz[i] ? " fix" : v ? " me" : "") + (v && v !== self.sol[i] ? " bad" : "") + (i === s ? " sel" : rel ? " rel" : "") + (sv && v === sv && i !== s ? " same" : "");
    b.setAttribute("aria-label", "Fila " + (r + 1) + ", columna " + (c + 1) + ": " + (v || "vacía") + (self.puz[i] ? " (fija)" : ""));
  });
};
Solo.prototype.pause = function () { this.pz = Date.now(); };
Solo.prototype.resume = function () { if (this.pz && this.t0 && !this.done) this.t0 += Date.now() - this.pz; this.pz = 0; };
Solo.prototype.destroy = function () { clearInterval(this.iv); document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("sudoku", { Solo: Solo });
})(typeof window !== "undefined" ? window : globalThis);
