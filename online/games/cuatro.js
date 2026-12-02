/* 4 en línea — 2 jugadores, tablero 7×6, serie al mejor de 1/3/5 */
(function (root) {
"use strict";
var W = 7, H = 6;
function drop(b, col) { if (!(col >= 0 && col < W)) return -1; for (var r = H - 1; r >= 0; r--) if (!b[r * W + col]) return r; return -1; }
function lineAt(b, r, c) {                             // devuelve las 4+ casillas ganadoras que pasan por (r,c) o null
  var m = b[r * W + c]; if (!m) return null;
  var dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (var i = 0; i < 4; i++) {
    var dr = dirs[i][0], dc = dirs[i][1], cells = [r * W + c], k, rr, cc;
    for (k = 1; ; k++) { rr = r + dr * k; cc = c + dc * k; if (rr < 0 || rr >= H || cc < 0 || cc >= W || b[rr * W + cc] !== m) break; cells.push(rr * W + cc); }
    for (k = 1; ; k++) { rr = r - dr * k; cc = c - dc * k; if (rr < 0 || rr >= H || cc < 0 || cc >= W || b[rr * W + cc] !== m) break; cells.push(rr * W + cc); }
    if (cells.length >= 4) return cells;
  }
  return null;
}
var core = { W: W, H: H, drop: drop, lineAt: lineAt };
if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; this.need = Math.floor((api.opts.serie || 1) / 2) + 1; }
Host.prototype.start = function () { this.score = [0, 0]; this.n = 0; this.paused = null; this.newGame(); };
Host.prototype.newGame = function () { this.board = []; for (var i = 0; i < W * H; i++) this.board.push(0); this.turn = this.n % 2; this.n++; this.over = null; this.line = null; this.lastI = -1; this.push(); };
Host.prototype.push = function () { this.api.all({ k: "s", board: this.board, turn: this.turn, score: this.score, n: this.n, serie: this.api.opts.serie || 1, over: this.over, line: this.line, last: this.lastI, paused: this.paused }); };
Host.prototype.onMsg = function (from, d) {
  if (!d || d.k !== "m" || this.over || this.paused) return;
  var seat = this.seats.indexOf(from), c = d.c;
  if (seat < 0 || seat !== this.turn || !Number.isInteger(c)) return;
  var r = drop(this.board, c); if (r < 0) return;
  this.board[r * W + c] = seat + 1; this.lastI = r * W + c;
  var ln = lineAt(this.board, r, c), self = this;
  if (ln) { this.score[seat]++; this.line = ln; this.over = { w: seat }; if (this.score[seat] >= this.need) this.over.final = true; }
  else if (this.board.every(Boolean)) this.over = { w: -1 };
  else this.turn = 1 - this.turn;
  this.push();
  if (this.over && !this.over.final) this.api.timer(function () { self.newGame(); }, 2300);
};
Host.prototype.onLeave = function (u) {
  var self = this; if (this.over && this.over.final) return; this.paused = u; this.push();
  this.api.timer(function () { if (self.paused !== u) return; var s = 1 - self.seats.indexOf(u); self.score[s] = self.need; self.over = { w: s, final: true, forfeit: true }; self.paused = null; self.push(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) this.paused = null; this.push(); };

/* ── Vista ── */
var COL = ["#ef4444", "#facc15"], NAME = ["rojas", "amarillas"];
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.last = null; this.ov = null; this.hover = 3;
  var w = el("div", "g-wrap c4"); w.style.position = "relative";
  var top = el("div", "g-top"); this.pl = api.seats.map(function (u, i) {
    var c = el("div", "g-player"); c.appendChild(api.avatar(u)); var t = el("div"); t.appendChild(el("div", "nm", "@" + u + (u === api.me ? " (vos)" : ""))); var pt = el("div", "pt", ""); t.appendChild(pt); c.appendChild(t);
    var dot = el("span", "c4-dot"); dot.style.background = COL[i]; c.appendChild(dot); c._pt = pt; top.appendChild(c); return c;
  });
  this.info = el("div", "c4-info"); this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  var bw = el("div", "c4-board"); bw.setAttribute("role", "group"); bw.setAttribute("aria-label", "Tablero de 4 en línea, 7 columnas");
  this.cells = []; for (var i = 0; i < W * H; i++) { var cl = el("div", "c4-cell"); cl.style.gridRow = String(Math.floor(i / W) + 1); cl.style.gridColumn = String(i % W + 1); bw.appendChild(cl); this.cells.push(cl); }
  this.ghost = el("div", "c4-ghost"); bw.appendChild(this.ghost);
  this.cols = []; for (var c = 0; c < W; c++) (function (c) {
    var b = el("button", "c4-col"); b.type = "button"; b.style.gridColumn = String(c + 1); b.setAttribute("aria-label", "Columna " + (c + 1));
    b.onclick = function () { self.play(c); }; b.onmouseenter = b.onfocus = function () { self.hover = c; self.paintGhost(); };
    b.onkeydown = function (e) { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); var n = (c + (e.key === "ArrowRight" ? 1 : W - 1)) % W; self.cols[n].focus(); } };
    bw.appendChild(b); self.cols.push(b);
  })(c);
  bw.onmouseleave = function () { self.ghost.style.opacity = "0"; };
  w.appendChild(top); w.appendChild(this.info); w.appendChild(this.status); w.appendChild(bw);
  this.w = w; this.bw = bw; root.appendChild(w);
}
View.prototype.mySeat = function () { return this.api.seats.indexOf(this.api.me); };
View.prototype.myTurn = function () { var d = this.last; return d && d.turn === this.mySeat() && !d.over && !d.paused; };
View.prototype.play = function (c) { if (!this.myTurn() || drop(this.last.board, c) < 0) return; this.api.act({ k: "m", c: c }); this.ghost.style.opacity = "0"; };
View.prototype.paintGhost = function () {
  var g = this.ghost; if (!this.myTurn() || drop(this.last.board, this.hover) < 0) { g.style.opacity = "0"; return; }
  g.style.gridColumn = String(this.hover + 1); g.style.background = COL[this.mySeat()]; g.style.opacity = ".35";
};
function piece(m, row, anim) { return '<i class="c4-p ' + (m === 1 ? "r" : "y") + (anim ? " drop" : "") + '" style="--r:' + (row + 1) + '"></i>'; }
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var api = this.api, prev = this.last; this.last = d;
  var my = this.mySeat(), myTurn = this.myTurn(), newGame = prev && prev.n !== d.n;
  for (var i = 0; i < W * H; i++) {
    var m = d.board[i], pm = prev && !newGame ? prev.board[i] : 0, c = this.cells[i];
    if (m !== pm || !prev || newGame) c.innerHTML = m ? piece(m, Math.floor(i / W), !!prev && m !== pm && i === d.last) : "";
    c.classList.toggle("win", !!(d.line && d.line.indexOf(i) > -1));
  }
  if (prev && d.last !== prev.last && d.last >= 0 && !newGame) api.sfx("place");
  for (var cc = 0; cc < W; cc++) { var full = drop(d.board, cc) < 0; this.cols[cc].disabled = !myTurn || full; this.cols[cc].setAttribute("aria-label", "Columna " + (cc + 1) + (full ? ", llena" : "")); }
  for (var s = 0; s < 2; s++) { this.pl[s].classList.toggle("turn", d.turn === s && !d.over && !d.paused); this.pl[s]._pt.textContent = d.score[s] + (d.score[s] === 1 ? " victoria" : " victorias") + " · " + NAME[s]; }
  this.info.textContent = d.serie > 1 ? "Mejor de " + d.serie + " · partida " + d.n : "Partida única";
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.over) this.status.textContent = d.over.w === -1 ? "¡Empate! Tablero lleno" : d.over.w === my ? "¡Cuatro en línea! Ganaste esta partida" : "@" + api.seats[d.over.w] + " hizo cuatro en línea";
  else this.status.textContent = myTurn ? "Tu turno: elegí una columna" : "Turno de @" + api.seats[d.turn];
  this.bw.classList.toggle("mine", myTurn);
  if (myTurn && (!prev || prev.turn !== d.turn || prev.over || newGame)) api.sfx("turn");
  if (d.over && (!prev || !prev.over)) { if (d.over.w === my) api.sfx("win"); else if (d.over.w >= 0) api.sfx("lose"); else api.sfx("tick"); }
  this.paintGhost();
  if (d.over && d.over.final && !this.ov) this.final(d, my);
  if ((!d.over || !d.over.final) && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.final = function (d, my) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"); ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la serie");
  b.appendChild(el("h3", null, d.over.w === my ? "¡Ganaste!" : "Perdiste"));
  b.appendChild(el("p", null, (d.over.forfeit ? "Tu rival se fue. " : "") + "Resultado final: " + d.score[0] + " – " + d.score[1] + " (@" + api.seats[0] + " – @" + api.seats[1] + ")"));
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () {};
/* ── Compu: negamax con poda alfa-beta (profundidad 5) ── */
function evalWin(b, m) {
  var sc = 0, o = m === 1 ? 2 : 1, r, c, dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (c = 0; c < W; c++) for (r = 0; r < H; r++) if (b[r * W + 3] === m && c === 3) sc += 3;
  for (r = 0; r < H; r++) for (c = 0; c < W; c++) for (var d = 0; d < 4; d++) {
    var dr = dirs[d][0], dc = dirs[d][1], er = r + dr * 3, ec = c + dc * 3; if (er < 0 || er >= H || ec < 0 || ec >= W) continue;
    var mine = 0, his = 0; for (var k = 0; k < 4; k++) { var v = b[(r + dr * k) * W + c + dc * k]; if (v === m) mine++; else if (v === o) his++; }
    if (his === 0) sc += mine === 3 ? 6 : mine === 2 ? 2 : 0; else if (mine === 0) sc -= his === 3 ? 8 : his === 2 ? 2 : 0;
  }
  return sc;
}
var ORDER = [3, 2, 4, 1, 5, 0, 6];
function negamax(b, depth, a, be, m) {
  var o = m === 1 ? 2 : 1, any = false;
  if (depth === 0) return evalWin(b, m);
  for (var k = 0; k < 7; k++) { var c = ORDER[k], r = drop(b, c); if (r < 0) continue; any = true;
    b[r * W + c] = m; var v = lineAt(b, r, c) ? 1000 + depth : -negamax(b, depth - 1, -be, -a, o); b[r * W + c] = 0;
    if (v > a) a = v; if (a >= be) break; }
  return any ? a : 0;
}
function Bot(api) { this.api = api; this.seat = api.seats.indexOf(api.me); this.key = ""; var d = (api.opts || {}).dif; this.cfg = d === "facil" ? { depth: 2, rnd: 0.35, noise: 6 } : d === "dificil" ? { depth: 7, rnd: 0, noise: 0.5 } : { depth: 4, rnd: 0.1, noise: 1.5 }; }
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.over || d.paused || d.turn !== this.seat) return;
  var key = d.n + ":" + d.last; if (key === this.key) return; this.key = key;
  var b = d.board.slice(), m = this.seat + 1, o = m === 1 ? 2 : 1, best = -1e9, opts = [];
  var cfg = this.cfg, depth = cfg.depth;
  if (Math.random() < cfg.rnd) { var ok = ORDER.filter(function (c) { return drop(b, c) >= 0; }); if (ok.length) { this.api.act({ k: "m", c: ok[Math.floor(Math.random() * ok.length)] }); return; } }
  for (var k = 0; k < 7; k++) { var c = ORDER[k], r = drop(b, c); if (r < 0) continue;
    b[r * W + c] = m; var v = lineAt(b, r, c) ? 5000 : -negamax(b, depth - 1, -1e9, 1e9, o); b[r * W + c] = 0;
    v += Math.random() * cfg.noise;
    if (v > best) { best = v; opts = [c]; } }
  if (opts.length) this.api.act({ k: "m", c: opts[0] });
};
core.Bot = Bot;
root.OnlineGames.register("cuatro", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
