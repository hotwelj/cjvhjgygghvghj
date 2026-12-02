/* Batalla naval — 2 jugadores, tablero 10×10, flota 5-4-3-3-2, los barcos no se pueden tocar */
(function (root) {
"use strict";
var N = 10;
var FLEET = [{ id: "porta", name: "Portaaviones", l: 5 }, { id: "acor", name: "Acorazado", l: 4 }, { id: "cruc", name: "Crucero", l: 3 }, { id: "subm", name: "Submarino", l: 3 }, { id: "dest", name: "Destructor", l: 2 }];
function cellsOf(s) { var a = [], i; for (i = 0; i < s.l; i++) a.push((s.r + (s.v ? i : 0)) * N + s.c + (s.v ? 0 : i)); return a; }
function inBounds(s) { return Number.isInteger(s.r) && Number.isInteger(s.c) && s.r >= 0 && s.c >= 0 && (s.v ? s.r + s.l : s.c + s.l) <= N && (s.v ? s.c : s.r) < N; }
function fits(ships, s, skipIdx) {                      // ¿entra s sin pisar ni tocar a los demás (ni en diagonal)?
  if (!inBounds(s)) return false;
  var occ = {}, k, j;
  for (k = 0; k < ships.length; k++) { if (k === skipIdx || !ships[k]) continue; cellsOf(ships[k]).forEach(function (i) { occ[i] = 1; }); }
  var cs = cellsOf(s);
  for (j = 0; j < cs.length; j++) { var r = Math.floor(cs[j] / N), c = cs[j] % N;
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var rr = r + dr, cc = c + dc; if (rr >= 0 && rr < N && cc >= 0 && cc < N && occ[rr * N + cc]) return false; } }
  return true;
}
function validFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return false;
  var clean = [];
  for (var i = 0; i < FLEET.length; i++) {
    var s = ships[i]; if (!s || typeof s !== "object") return false;
    var t = { l: FLEET[i].l, r: s.r, c: s.c, v: !!s.v };
    if (!fits(clean, t, -1)) return false; clean.push(t);
  }
  return clean;
}
function randomFleet(rng) {
  rng = rng || Math.random;
  for (var tries = 0; tries < 200; tries++) {
    var ships = [], ok = true;
    for (var i = 0; i < FLEET.length && ok; i++) {
      var placed = false;
      for (var k = 0; k < 300 && !placed; k++) { var v = rng() < 0.5, s = { l: FLEET[i].l, v: v, r: Math.floor(rng() * (v ? N - FLEET[i].l + 1 : N)), c: Math.floor(rng() * (v ? N : N - FLEET[i].l + 1)) }; if (fits(ships, s, -1)) { ships.push(s); placed = true; } }
      ok = placed;
    }
    if (ok) return ships;
  }
  return null;
}
function defRng() { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] / 4294967296; } return Math.random(); }
var core = { N: N, FLEET: FLEET, cellsOf: cellsOf, fits: fits, validFleet: validFleet, randomFleet: randomFleet };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; this.racha = !!api.opts.racha; }
Host.prototype.start = function () {
  this.phase = "place"; this.fleet = [null, null]; this.shots = [[], []]; this.sunk = [[], []]; this.turn = Math.floor(defRng() * 2); this.over = null; this.lastShot = null; this.paused = null;
  for (var s = 0; s < 2; s++) for (var i = 0; i < N * N; i++) this.shots[s].push(0);   // shots[s] = disparos recibidos por s: 0 nada, 1 agua, 2 tocado
  this.push();
};
Host.prototype.shipAt = function (seat, i) { var f = this.fleet[seat]; for (var k = 0; k < f.length; k++) if (cellsOf(f[k]).indexOf(i) > -1) return k; return -1; };
Host.prototype.view = function (seat) {
  var o = 1 - seat, self = this, reveal = !!this.over;
  var opShots = this.shots[o].slice();                               // lo que yo sé del rival
  this.sunk[o].forEach(function (k) { cellsOf(self.fleet[o][k]).forEach(function (i) { opShots[i] = 3; }); });
  return {
    k: "s", phase: this.phase, ready: [!!this.fleet[0], !!this.fleet[1]], turn: this.turn, racha: this.racha,
    mine: { ships: this.fleet[seat] || null, shots: this.shots[seat], sunk: this.sunk[seat] },
    op: { shots: opShots, sunk: this.sunk[o].map(function (k) { return self.fleet[o][k]; }), sunkIdx: this.sunk[o].slice(), ships: reveal ? this.fleet[o] : null, left: this.fleet[o] ? FLEET.length - this.sunk[o].length : FLEET.length },
    last: this.lastShot, over: this.over, paused: this.paused
  };
};
Host.prototype.push = function () { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over || this.paused) return;
  if (d.k === "fleet" && this.phase === "place") {
    var f = validFleet(d.ships); if (!f) { this.api.send(from, { k: "bad", why: "La flota no es válida" }); return; }
    this.fleet[seat] = f;
    if (this.fleet[0] && this.fleet[1]) { this.phase = "battle"; }
    this.push(); return;
  }
  if (d.k === "unready" && this.phase === "place") { this.fleet[seat] = null; this.push(); return; }
  if (d.k === "shot" && this.phase === "battle" && seat === this.turn) {
    var i = d.i, o = 1 - seat; if (!Number.isInteger(i) || i < 0 || i >= N * N || this.shots[o][i]) return;
    var k = this.shipAt(o, i), res = "agua";
    if (k < 0) { this.shots[o][i] = 1; }
    else {
      this.shots[o][i] = 2; res = "tocado";
      var self = this; if (cellsOf(this.fleet[o][k]).every(function (c) { return self.shots[o][c] === 2; })) { this.sunk[o].push(k); res = "hundido"; }
    }
    this.lastShot = { by: seat, i: i, res: res, ship: res === "hundido" ? FLEET[k].name : null, n: (this.lastShot ? this.lastShot.n : 0) + 1 };
    if (this.sunk[o].length === FLEET.length) { this.over = { w: seat }; this.phase = "over"; }
    else if (res === "agua" || !this.racha) this.turn = o;
    this.push();
  }
};
Host.prototype.onLeave = function (u) {
  var self = this; if (this.over) return; this.paused = u; this.push();
  this.api.timer(function () { if (self.paused !== u) return; self.over = { w: 1 - self.seats.indexOf(u), forfeit: true }; self.phase = "over"; self.paused = null; self.push(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) this.paused = null; this.push(); };


/* ── Compu: flota al azar, después caza (paridad) y remata lo tocado ── */
function Bot(api) { this.api = api; this.seat = api.seats.indexOf(api.me); this.key = ""; this.placed = false; this.dif = (api.opts || {}).dif || "normal"; }
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.over || d.paused) return; var api = this.api;
  if (d.phase === "place") { if (!d.mine.ships && !this.placed) { this.placed = true; api.act({ k: "fleet", ships: randomFleet().map(function (s) { return { r: s.r, c: s.c, v: s.v }; }) }, 900 + Math.random() * 900); } return; }
  if (d.phase !== "battle" || d.turn !== this.seat) return;
  var key = (d.last ? d.last.n : 0) + ""; if (key === this.key) return; this.key = key;
  var sh = d.op.shots, i, r, c, blocked = {};
  for (i = 0; i < N * N; i++) if (sh[i] === 3) { r = Math.floor(i / N); c = i % N;   // alrededor de un hundido no puede haber nada
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var rr = r + dr, cc = c + dc; if (rr >= 0 && rr < N && cc >= 0 && cc < N) blocked[rr * N + cc] = 1; } }
  function free(r, c) { return r >= 0 && r < N && c >= 0 && c < N && !sh[r * N + c] && !blocked[r * N + c]; }
  var hits = []; for (i = 0; i < N * N; i++) if (sh[i] === 2) hits.push(i);
  if (this.dif === "facil") {                                   // fácil: tira bastante al azar y a veces se olvida de rematar
    if (!hits.length || Math.random() < 0.5) { var fr = []; for (i = 0; i < N * N; i++) if (!sh[i]) fr.push(i); api.act({ k: "shot", i: fr[Math.floor(Math.random() * fr.length)] }); return; }
  }
  if (this.dif === "dificil" && !hits.length) {                 // difícil: mapa de probabilidad con los barcos que quedan
    var alive = FLEET.filter(function (f, k) { return d.op.sunkIdx.indexOf(k) < 0; }), dens = [];
    for (i = 0; i < N * N; i++) dens.push(0);
    alive.forEach(function (f) { for (var r0 = 0; r0 < N; r0++) for (var c0 = 0; c0 < N; c0++) [0, 1].forEach(function (v) {
      var cs = cellsOf({ r: r0, c: c0, l: f.l, v: v }); if (cs.length !== f.l) return;
      if (v ? r0 + f.l > N : c0 + f.l > N) return;
      if (cs.every(function (x) { return free(Math.floor(x / N), x % N); })) cs.forEach(function (x) { dens[x]++; }); }); });
    var mx = -1, opts = []; for (i = 0; i < N * N; i++) if (free(Math.floor(i / N), i % N)) { if (dens[i] > mx) { mx = dens[i]; opts = [i]; } else if (dens[i] === mx) opts.push(i); }
    if (opts.length) { api.act({ k: "shot", i: opts[Math.floor(Math.random() * opts.length)] }); return; }
  }
  var cand = [];
  if (hits.length) {
    hits.forEach(function (h) { var r = Math.floor(h / N), c = h % N;
      var horiz = sh[h + 1] === 2 && c < N - 1 || sh[h - 1] === 2 && c > 0, vert = sh[h + N] === 2 || sh[h - N] === 2;
      var dirs = horiz ? [[0, 1], [0, -1]] : vert ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1], [1, 0], [-1, 0]];
      dirs.forEach(function (dd) { if (free(r + dd[0], c + dd[1])) cand.push((r + dd[0]) * N + c + dd[1]); });
    });
  }
  if (!cand.length) { for (i = 0; i < N * N; i++) { r = Math.floor(i / N); c = i % N; if ((r + c) % 2 === 0 && free(r, c)) cand.push(i); } }
  if (!cand.length) { for (i = 0; i < N * N; i++) if (free(Math.floor(i / N), i % N)) cand.push(i); }
  if (!cand.length) for (i = 0; i < N * N; i++) if (!sh[i]) cand.push(i);
  if (cand.length) api.act({ k: "shot", i: cand[Math.floor(Math.random() * cand.length)] });
};
/* ── Vista ── */
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.last = null; this.ov = null; this.draft = [null, null, null, null, null]; this.sel = 0; this.vert = false; this.hoverI = -1; this.sent = false;
  this.my = api.seats.indexOf(api.me); this.opU = api.seats[1 - this.my];
  var w = el("div", "g-wrap nv"); w.style.position = "relative";
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  this.place = el("div", "nv-place"); this.battle = el("div", "nv-battle on-hidden");
  w.appendChild(this.status); w.appendChild(this.place); w.appendChild(this.battle); this.w = w; root.appendChild(w);
  this.buildPlace(); this.buildBattle();
  this.onKey = function (e) { if ((e.key === "r" || e.key === "R") && self.last && self.last.phase === "place" && !self.sent) { self.vert = !self.vert; self.paintPlace(); } };
  document.addEventListener("keydown", this.onKey);
}
function grid(el, cls, label, onCell, onHover) {
  var g = el("div", "nv-grid " + cls); g.setAttribute("role", "grid"); g.setAttribute("aria-label", label); var cells = [];
  var L = "ABCDEFGHIJ";
  for (var i = 0; i < N * N; i++) (function (i) {
    var b = el(onCell ? "button" : "div", "nv-c"); if (onCell) { b.type = "button"; b.onclick = function () { onCell(i); }; }
    if (onHover) { b.onmouseenter = function () { onHover(i); }; b.onfocus = function () { onHover(i); }; }
    b.setAttribute("aria-label", L[Math.floor(i / N)] + (i % N + 1)); g.appendChild(b); cells.push(b);
  })(i);
  if (onHover) g.onmouseleave = function () { onHover(-1); };
  return { g: g, cells: cells };
}
View.prototype.buildPlace = function () {
  var api = this.api, el = api.el, self = this, P = this.place;
  P.appendChild(el("p", "nv-help", "Elegí un barco, tocá el tablero para ubicarlo y tocá un barco puesto para sacarlo. Los barcos no se pueden tocar entre sí, ni en diagonal."));
  var wrap = el("div", "nv-pwrap");
  this.pg = grid(el, "big", "Tu tablero para ubicar la flota", function (i) { self.tapPlace(i); }, function (i) { self.hoverI = i; self.paintPlace(); });
  var side = el("div", "nv-side"); this.list = el("div", "nv-list");
  this.items = FLEET.map(function (f, k) { var b = el("button", "nv-ship"); b.type = "button"; var bar = el("span", "nv-bar"); for (var q = 0; q < f.l; q++) bar.appendChild(el("i")); b.appendChild(bar); b.appendChild(el("span", "t", f.name)); b.onclick = function () { self.sel = k; self.paintPlace(); }; self.list.appendChild(b); return b; });
  var row = el("div", "nv-btns");
  this.rot = el("button", "on-btn ghost small", "↻ Girar (R)"); this.rnd = el("button", "on-btn ghost small", "🎲 Al azar"); this.clr = el("button", "on-btn ghost small", "Limpiar");
  [this.rot, this.rnd, this.clr].forEach(function (b) { b.type = "button"; row.appendChild(b); });
  this.rot.onclick = function () { self.vert = !self.vert; self.paintPlace(); };
  this.rnd.onclick = function () { var f = randomFleet(defRng); f.forEach(function (s, k) { self.draft[k] = { r: s.r, c: s.c, v: s.v, l: s.l }; }); self.sel = -1; api.sfx("click"); self.paintPlace(); };
  this.clr.onclick = function () { self.draft = [null, null, null, null, null]; self.sel = 0; self.paintPlace(); };
  this.ready = el("button", "on-btn green", "¡Listo!"); this.ready.type = "button";
  this.ready.onclick = function () {
    if (self.sent) { self.sent = false; api.act({ k: "unready" }); self.paintPlace(); return; }
    if (self.draft.some(function (s) { return !s; })) return; self.sent = true; api.act({ k: "fleet", ships: self.draft.map(function (s) { return { r: s.r, c: s.c, v: s.v }; }) }); api.sfx("click"); self.paintPlace();
  };
  this.wait = el("p", "nv-wait");
  side.appendChild(this.list); side.appendChild(row); side.appendChild(this.ready); side.appendChild(this.wait);
  wrap.appendChild(this.pg.g); wrap.appendChild(side); P.appendChild(wrap);
};
View.prototype.tapPlace = function (i) {
  if (this.sent) return; var r = Math.floor(i / N), c = i % N, self = this;
  for (var k = 0; k < 5; k++) if (this.draft[k] && cellsOf(this.draft[k]).indexOf(i) > -1) { this.draft[k] = null; this.sel = k; this.api.sfx("tick"); this.paintPlace(); return; }
  if (this.sel < 0 || this.draft[this.sel]) { this.sel = this.draft.findIndex(function (s) { return !s; }); if (this.sel < 0) return; }
  var s = { l: FLEET[this.sel].l, v: this.vert, r: r, c: c };
  if (this.vert && r + s.l > N) s.r = N - s.l; if (!this.vert && c + s.l > N) s.c = N - s.l;   // lo acomoda si se pasa del borde
  if (!fits(this.draft, s, this.sel)) { this.api.toast("Ahí no entra: no puede pisar ni tocar otro barco"); this.api.sfx("miss"); return; }
  this.draft[this.sel] = s; this.api.sfx("place"); this.sel = this.draft.findIndex(function (x) { return !x; }); this.paintPlace();
};
View.prototype.paintPlace = function () {
  var cells = this.pg.cells, self = this, i, k;
  for (i = 0; i < N * N; i++) cells[i].className = "nv-c";
  this.draft.forEach(function (s, k) { if (!s) return; var cs = cellsOf(s); cs.forEach(function (c, j) { cells[c].className = "nv-c ship" + (s.v ? " v" : " h") + (j === 0 ? " s0" : j === cs.length - 1 ? " s1" : ""); }); });
  if (!this.sent && this.hoverI >= 0 && this.sel >= 0 && !this.draft[this.sel]) {
    var r = Math.floor(this.hoverI / N), c = this.hoverI % N, s = { l: FLEET[this.sel].l, v: this.vert, r: r, c: c };
    if (this.vert && r + s.l > N) s.r = N - s.l; if (!this.vert && c + s.l > N) s.c = N - s.l;
    var ok = fits(this.draft, s, this.sel); cellsOf(s).forEach(function (c) { cells[c].classList.add(ok ? "pv" : "pvbad"); });
  }
  this.items.forEach(function (b, k) { b.classList.toggle("on", k === self.sel && !self.draft[k]); b.classList.toggle("done", !!self.draft[k]); b.disabled = self.sent; });
  var full = this.draft.every(Boolean); this.ready.disabled = !full && !this.sent; this.ready.textContent = this.sent ? "Cambiar flota" : "¡Listo!"; this.ready.className = "on-btn " + (this.sent ? "ghost" : "green");
  [this.rot, this.rnd, this.clr].forEach(function (b) { b.disabled = self.sent; }); this.rot.textContent = this.vert ? "↻ Girar (vertical)" : "↻ Girar (horizontal)";
  var d = this.last, opReady = d && d.ready[1 - this.my];
  this.wait.textContent = this.sent ? (opReady ? "¡Arranca!" : "Listo. Esperando que @" + this.opU + " termine de ubicar su flota…") : (opReady ? "@" + this.opU + " ya tiene su flota lista." : "");
};
View.prototype.buildBattle = function () {
  var api = this.api, el = api.el, self = this, B = this.battle;
  var a = el("div", "nv-col"), b = el("div", "nv-col small");
  this.opHead = el("div", "nv-head"); this.myHead = el("div", "nv-head");
  this.og = grid(el, "big target", "Flota de @" + this.opU + ": elegí dónde disparar", function (i) { self.shoot(i); });
  this.mg = grid(el, "mine", "Tu flota");
  this.opLeft = el("div", "nv-left"); this.myLeft = el("div", "nv-left");
  a.appendChild(this.opHead); a.appendChild(this.og.g); a.appendChild(this.opLeft);
  b.appendChild(this.myHead); b.appendChild(this.mg.g); b.appendChild(this.myLeft);
  B.appendChild(a); B.appendChild(b);
};
View.prototype.shoot = function (i) { var d = this.last; if (!d || d.phase !== "battle" || d.turn !== this.my || d.paused || d.op.shots[i]) return; this.api.act({ k: "shot", i: i }); this.og.g.classList.add("busy"); };
function leftList(el, box, sunkIdx) { box.innerHTML = ""; FLEET.forEach(function (f, k) { var s = el("span", "nv-tag" + (sunkIdx.indexOf(k) > -1 ? " gone" : ""), f.name + " (" + f.l + ")"); box.appendChild(s); }); }
View.prototype.recv = function (d) {
  if (!d) return; var api = this.api;
  if (d.k === "bad") { api.toast(d.why || "Jugada inválida"); this.sent = false; this.paintPlace(); return; }
  if (d.k !== "s") return; var prev = this.last; this.last = d; var my = this.my, el = api.el;
  if (d.phase === "place") {
    this.place.classList.remove("on-hidden"); this.battle.classList.add("on-hidden");
    if (d.mine.ships && !this.sent) { this.sent = true; this.draft = d.mine.ships.map(function (s) { return { r: s.r, c: s.c, v: s.v, l: s.l }; }); }
    if (!d.mine.ships && this.sent && prev && prev.mine.ships) this.sent = false;
    this.status.textContent = d.paused ? "@" + d.paused + " se desconectó. Esperando que vuelva…" : "Ubicá tu flota";
    this.paintPlace(); if (prev && !prev.ready[1 - my] && d.ready[1 - my]) api.sfx("tick");
    return;
  }
  if (prev && prev.phase === "place") api.sfx("bell");
  this.place.classList.add("on-hidden"); this.battle.classList.remove("on-hidden"); this.og.g.classList.remove("busy");
  var myTurn = d.phase === "battle" && d.turn === my && !d.paused, L = d.last, isNew = L && (!prev || !prev.last || prev.last.n !== L.n);
  // tablero rival
  var opShips = d.op.ships, opCells = {}; if (opShips) opShips.forEach(function (s) { cellsOf(s).forEach(function (c) { opCells[c] = 1; }); });
  for (var i = 0; i < N * N; i++) {
    var v = d.op.shots[i], c = this.og.cells[i]; var cls = "nv-c" + (v === 1 ? " miss" : v === 2 ? " hit" : v === 3 ? " sunk" : "") + (!v && opCells[i] ? " reveal" : "");
    if (isNew && L.by === my && L.i === i) cls += " boom"; c.className = cls; c.disabled = !myTurn || !!v;
    var lab = "ABCDEFGHIJ"[Math.floor(i / N)] + (i % N + 1); c.setAttribute("aria-label", lab + (v === 1 ? ", agua" : v === 2 ? ", tocado" : v === 3 ? ", hundido" : ""));
  }
  // mi tablero
  var mc = {}; (d.mine.ships || []).forEach(function (s, k) { cellsOf(s).forEach(function (c, j, all) { mc[c] = (s.v ? " v" : " h") + (j === 0 ? " s0" : j === all.length - 1 ? " s1" : "") + (d.mine.sunk.indexOf(k) > -1 ? " dead" : ""); }); });
  for (i = 0; i < N * N; i++) { var m = d.mine.shots[i]; var cl = "nv-c" + (mc[i] !== undefined ? " ship" + mc[i] : "") + (m === 1 ? " miss" : m === 2 ? " hit" : ""); if (isNew && L.by !== my && L.i === i) cl += " boom"; this.mg.cells[i].className = cl; }
  this.og.g.classList.toggle("armed", myTurn);
  this.opHead.textContent = "Flota de @" + this.opU; this.myHead.textContent = "Tu flota";
  leftList(el, this.opLeft, d.op.sunkIdx); leftList(el, this.myLeft, d.mine.sunk);
  if (isNew) {
    var mine = L.by === my, txt = L.res === "agua" ? "Agua" : L.res === "tocado" ? "¡Tocado!" : "¡Hundido! " + L.ship;
    api.sfx(L.res === "agua" ? "miss" : "hit");
    if (L.res === "hundido") api.toast((mine ? "Hundiste el " : "@" + api.seats[L.by] + " hundió tu ") + L.ship.toLowerCase());
    this.flash = (mine ? "Disparaste: " : "@" + api.seats[L.by] + " disparó: ") + txt;
  }
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.over) this.status.textContent = d.over.w === my ? "¡Hundiste toda la flota!" : "Hundieron toda tu flota";
  else this.status.textContent = (this.flash ? this.flash + " · " : "") + (myTurn ? "Tu turno: disparale a la flota rival" : "Dispara @" + this.opU);
  if (myTurn && (!prev || prev.turn !== d.turn || prev.phase !== "battle")) api.sfx("turn");
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over nv-over"), b = el("div", "box"), won = d.over.w === this.my; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la partida");
  api.sfx(won ? "win" : "lose");
  b.appendChild(el("h3", null, won ? "¡Ganaste!" : "Perdiste"));
  var shots = d.op.shots.filter(Boolean).length; b.appendChild(el("p", null, d.over.forfeit ? "Tu rival se fue." : (won ? "Hundiste la flota de @" + this.opU + " en " + shots + " disparos." : "@" + this.opU + " hundió tu flota. Mirá dónde estaban sus barcos.")));
  var row = el("div", "row");
  var see = el("button", "on-btn ghost", "Ver tableros"); see.type = "button"; see.onclick = function () { ov.classList.add("peek"); setTimeout(function () { ov.classList.remove("peek"); }, 4000); }; row.appendChild(see);
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () { document.removeEventListener("keydown", this.onKey); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }
root.OnlineGames.register("naval", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
