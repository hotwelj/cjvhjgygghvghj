/* Ta-Te-Ti — 2 jugadores, serie al mejor de 1/3/5 */
(function () {
"use strict";
var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function winner(b) { for (var i = 0; i < LINES.length; i++) { var l = LINES[i]; if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { m: b[l[0]], line: l }; } return null; }

/* ── Host: reglas ── */
function Host(api) { this.api = api; this.seats = api.seats; this.need = Math.floor((api.opts.serie || 1) / 2) + 1; }
Host.prototype.start = function () { this.score = [0, 0]; this.n = 0; this.paused = null; this.ft = null; this.newGame(); };
Host.prototype.newGame = function () {
  this.board = [0, 0, 0, 0, 0, 0, 0, 0, 0]; this.turn = this.n % 2; this.n++; this.over = null; this.line = null; this.push();
};
Host.prototype.state = function () { return { k: "s", board: this.board, turn: this.turn, score: this.score, n: this.n, serie: this.api.opts.serie, need: this.need, over: this.over, line: this.line, paused: this.paused }; };
Host.prototype.push = function () { this.api.all(this.state()); };
Host.prototype.onMsg = function (from, d) {
  if (!d || d.k !== "m" || this.over || this.paused) return;
  var seat = this.seats.indexOf(from), i = d.i;
  if (seat < 0 || seat !== this.turn || !Number.isInteger(i) || i < 0 || i > 8 || this.board[i]) return;
  this.board[i] = seat + 1;
  var w = winner(this.board), self = this;
  if (w) { this.score[seat]++; this.line = w.line; this.over = { w: seat }; }
  else if (this.board.every(Boolean)) this.over = { w: -1 };
  else this.turn = 1 - this.turn;
  if (this.over) {
    if (this.over.w >= 0 && this.score[this.over.w] >= this.need) this.over.final = true;
    this.push();
    if (!this.over.final) this.api.timer(function () { self.newGame(); }, 1900);
  } else this.push();
};
Host.prototype.onLeave = function (u) {
  var self = this; if (this.over && this.over.final) return;
  this.paused = u; this.push();
  this.ft = this.api.timer(function () { if (self.paused !== u) return; var s = 1 - self.seats.indexOf(u); self.score[s] = self.need; self.over = { w: s, final: true, forfeit: true }; self.paused = null; self.push(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) { this.paused = null; this.ft = null; } this.push(); };

/* ── Vista ── */
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.last = null;
  var w = el("div", "g-wrap"); w.style.position = "relative";
  var top = el("div", "g-top"); this.pl = api.seats.map(function (u, i) {
    var c = el("div", "g-player"); c.appendChild(api.avatar(u)); var t = el("div"); var nm = el("div", "nm", "@" + u + (u === api.me ? " (vos)" : "")); var pt = el("div", "pt", ""); t.appendChild(nm); t.appendChild(pt); c.appendChild(t);
    var mk = el("span"); mk.innerHTML = '<img src="online/img/ttt_' + (i === 0 ? "x" : "o") + '.webp?v=1" alt="" width="28" height="28">'; c.appendChild(mk);
    c._pt = pt; top.appendChild(c); return c;
  });
  this.info = el("div", "pt"); this.info.style.cssText = "text-align:center;font-size:12px;color:var(--text-muted);font-weight:700;margin:-4px 0 6px";
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  var bw = el("div", "ttt-board");
  bw.setAttribute("role", "grid"); bw.setAttribute("aria-label", "Tablero de Ta-Te-Ti");
  this.cells = []; for (var i = 0; i < 9; i++) (function (i) {
    var b = el("button", "ttt-c"); b.type = "button";
    b.setAttribute("aria-label", "Casilla " + (Math.floor(i / 3) + 1) + "," + (i % 3 + 1) + ", vacía");
    b.onclick = function () { api.act({ k: "m", i: i }); }; bw.appendChild(b); self.cells.push(b);
  })(i);
  w.appendChild(top); w.appendChild(this.info); w.appendChild(this.status); w.appendChild(bw);
  this.ov = null; this.w = w; root.appendChild(w);
}
function mark(m) { return '<img class="ttt-m" src="online/img/ttt_' + (m === 1 ? "x" : "o") + '.webp?v=1" alt="" draggable="false">'; }
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var api = this.api, prev = this.last; this.last = d;
  var mySeat = api.seats.indexOf(api.me), myTurn = d.turn === mySeat && !d.over && !d.paused;
  for (var i = 0; i < 9; i++) {
    var c = this.cells[i], m = d.board[i], pm = prev ? prev.board[i] : 0;
    if (m !== pm || !prev) { c.innerHTML = m ? mark(m) : ""; if (m && prev) api.sfx("place"); }
    c.disabled = !!m || !myTurn; c.style.cursor = c.disabled ? "default" : "pointer";
    c.classList.toggle("win", !!(d.line && d.line.indexOf(i) > -1));
    c.setAttribute("aria-label", "Casilla " + (Math.floor(i / 3) + 1) + "," + (i % 3 + 1) + ", " + (m === 1 ? "equis" : m === 2 ? "círculo" : "vacía"));
  }
  for (var s = 0; s < 2; s++) { this.pl[s].classList.toggle("turn", d.turn === s && !d.over && !d.paused); this.pl[s]._pt.textContent = d.score[s] + (d.score[s] === 1 ? " victoria" : " victorias"); }
  this.info.textContent = d.serie > 1 ? "Mejor de " + d.serie + " · partida " + d.n : "Partida única";
  var other = api.seats[1 - mySeat];
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.over) {
    if (d.over.w === -1) this.status.textContent = "¡Empate!"; else this.status.textContent = d.over.w === mySeat ? "¡Ganaste esta partida!" : "@" + api.seats[d.over.w] + " ganó esta partida";
  } else this.status.textContent = myTurn ? "Tu turno" : "Turno de @" + api.seats[d.turn];
  if (myTurn && (!prev || prev.turn !== d.turn || prev.over)) api.sfx("turn");
  if (d.over && (!prev || !prev.over)) { if (d.over.w === mySeat) api.sfx("win"); else if (d.over.w >= 0) api.sfx("lose"); else api.sfx("tick"); }
  if (d.over && d.over.final && !this.ov) this.final(d, mySeat);
  if (!d.over || !d.over.final) { if (this.ov) { this.ov.remove(); this.ov = null; } }
};
View.prototype.final = function (d, mySeat) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"); ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la serie");
  var won = d.over.w === mySeat;
  b.appendChild(el("h3", null, won ? "¡Ganaste!" : "Perdiste")); b.appendChild(el("p", null, (d.over.forfeit ? "Tu rival se fue. " : "") + "Resultado final: " + d.score[0] + " – " + d.score[1] + " (@" + api.seats[0] + " – @" + api.seats[1] + ")"));
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov;
  var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () {};
/* ── Compu: minimax con un toque de error para que se pueda ganar ── */
function mm(b, me, cur) {
  var w = winner(b); if (w) return w.m === me ? 10 : -10; if (b.every(Boolean)) return 0;
  var best = cur === me ? -99 : 99;
  for (var i = 0; i < 9; i++) if (!b[i]) { b[i] = cur; var v = mm(b, me, cur === 1 ? 2 : 1); b[i] = 0; v += v > 0 ? -1 : v < 0 ? 1 : 0; best = cur === me ? Math.max(best, v) : Math.min(best, v); }
  return best;
}
function Bot(api) { this.api = api; this.seat = api.seats.indexOf(api.me); this.key = ""; this.err = { facil: 0.55, normal: 0.2, dificil: 0 }[(api.opts || {}).dif] ; if (this.err == null) this.err = 0.2; }
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.over || d.paused || d.turn !== this.seat) return;
  var key = d.n + ":" + d.board.join(""); if (key === this.key) return; this.key = key;
  var b = d.board.slice(), me = this.seat + 1, free = [], i;
  for (i = 0; i < 9; i++) if (!b[i]) free.push(i);
  var pick;
  if (Math.random() < this.err) pick = free[Math.floor(Math.random() * free.length)];
  else { var best = -99, opts = []; free.forEach(function (i) { b[i] = me; var v = mm(b, me, me === 1 ? 2 : 1); b[i] = 0; if (v > best) { best = v; opts = [i]; } else if (v === best) opts.push(i); }); pick = opts[Math.floor(Math.random() * opts.length)]; }
  this.api.act({ k: "m", i: pick });
};
window.OnlineGames.register("tateti", { Host: Host, View: View, Bot: Bot });
})();
