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
    if (root.Aprende && !/^compu\d*$/.test(from)) { var cs = []; f.forEach(function (s) { cs = cs.concat(cellsOf(s)); }); root.Aprende.heat("naval_flota", cs, N * N); }   // dónde suele poner los barcos la gente
    if (this.fleet[0] && this.fleet[1]) { this.phase = "battle"; }
    this.push(); return;
  }
  if (d.k === "unready" && this.phase === "place") { this.fleet[seat] = null; this.push(); return; }
  if (d.k === "shot" && this.phase === "battle" && seat === this.turn) {
    var i = d.i, o = 1 - seat; if (!Number.isInteger(i) || i < 0 || i >= N * N || this.shots[o][i]) return;
    if (root.Aprende && !/^compu\d*$/.test(from)) { this.hs = (this.hs || 0) + 1; if (this.hs <= 12) root.Aprende.heat("naval_tiro" + (this.hs === 1 ? "" : "_x"), [i], N * N); }   // por dónde arranca a tirar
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
/* lo que aprendió de vos: dónde ponés los barcos y por dónde empezás a tirar */
Bot.prototype.heatOf = function (g) { var A = root.Aprende, H = A && A.heatGet(g); if (!H || H.n < 2) return null; var mx = 0; H.v.forEach(function (x) { mx = Math.max(mx, x); }); return mx ? H.v.map(function (x) { return x / mx; }) : null; };
Bot.prototype.fleet = function () {
  var T = this.dif === "facil" ? null : this.heatOf("naval_tiro_x"), T1 = this.dif === "facil" ? null : this.heatOf("naval_tiro");
  if (!T && !T1) return randomFleet();
  var best = null, bs = 1e9, tries = this.dif === "dificil" ? 60 : 6;      // de varias flotas al azar, la que más esquiva tus primeros tiros
  for (var k = 0; k < tries; k++) { var f = randomFleet(), sc = 0; f.forEach(function (s) { cellsOf(s).forEach(function (c) { sc += (T ? T[c] : 0) + (T1 ? T1[c] * 2 : 0); }); }); sc += Math.random() * 0.8; if (sc < bs) { bs = sc; best = f; } }
  return best;
};
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.over || d.paused) return; var api = this.api;
  if (d.phase === "place") { if (!d.mine.ships && !this.placed) { this.placed = true; api.act({ k: "fleet", ships: this.fleet().map(function (s) { return { r: s.r, c: s.c, v: s.v }; }) }, 900 + Math.random() * 900); } return; }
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
    var HF = this.heatOf("naval_flota"); if (HF) for (i = 0; i < N * N; i++) dens[i] *= 1 + 1.3 * HF[i];   // donde vos solés poner barcos, pesa más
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
  if (!cand.length) { for (i = 0; i < N * N; i++) { r = Math.floor(i / N); c = i % N; if ((r + c) % 2 === 0 && free(r, c)) cand.push(i); }
    var HN = this.dif === "normal" && this.heatOf("naval_flota");          // normal: casi siempre arranca por tus zonas preferidas
    if (HN && cand.length && Math.random() < 0.4) { cand.sort(function (a, b) { return HN[b] - HN[a]; }); cand = cand.slice(0, Math.max(3, Math.ceil(cand.length / 6))); } }
  if (!cand.length) { for (i = 0; i < N * N; i++) if (free(Math.floor(i / N), i % N)) cand.push(i); }
  if (!cand.length) for (i = 0; i < N * N; i++) if (!sh[i]) cand.push(i);
  if (cand.length) api.act({ k: "shot", i: cand[Math.floor(Math.random() * cand.length)] });
};
/* ── Vista ── */
/* ── Arte: mar animado con olas, barcos dibujados con cubierta y torretas, fuego y humo en los tocados, salpicaduras en el agua ── */
function Sea(g, opts) {
  var self = this; this.g = g; this.o = opts || {}; this.ships = []; this.shots = []; this.fx = []; this.reveal = [];
  this.cv = document.createElement("canvas"); this.cv.className = "nv-sea"; this.cv.setAttribute("aria-hidden", "true"); g.insertBefore(this.cv, g.firstChild); g.classList.add("art");
  this.ctx = this.cv.getContext("2d"); this.rm = root.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fit = function () { var r = g.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1); if (!r.width) return; self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.height * dpr); self.w = r.width; self.h = r.height; self.dpr = dpr; };
  this.ro = root.ResizeObserver ? new ResizeObserver(fit) : null; if (this.ro) this.ro.observe(g); fit();
  var loop = function (t) { if (self.dead) return; if (!document.hidden && self.g.offsetParent) { try { self.draw(t / 1000); } catch (e) { if (!self.drawErr) { self.drawErr = 1; console.error("[dibujo]", e); } } } self.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
}
Sea.prototype.set = function (ships, shots, reveal) { this.ships = ships || []; this.shots = shots || []; this.reveal = reveal || []; };
Sea.prototype.boom = function (i, kind) { if (!this.rm) this.fx.push({ i: i, k: kind, t0: performance.now() / 1000 }); };
Sea.prototype.kill = function () { this.dead = true; cancelAnimationFrame(this.raf); if (this.ro) this.ro.disconnect(); };
function rrp(x, y, w, h, r, c) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
Sea.prototype.draw = function (t) {
  var c = this.ctx, W = this.w, H = this.h, cs = W / N, self = this; if (!c || !W) return; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  // mar
  var g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#0b4a7d"); g.addColorStop(0.55, "#0e6aa8"); g.addColorStop(1, "#0a3d68"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  var tt = this.rm ? 0 : t;
  c.lineCap = "round";
  for (var k = 0; k < 22; k++) { var y0 = (k + 0.5) * H / 22, ph = k * 1.7; c.strokeStyle = "rgba(255,255,255," + (0.05 + (k % 3) * 0.025) + ")"; c.lineWidth = 1.2; c.beginPath();
    for (var x = -10; x <= W + 10; x += 8) { var y = y0 + Math.sin(x / 26 + tt * 1.3 + ph) * 2.2 + Math.sin(x / 9 - tt * 2 + ph) * 0.8; if (x === -10) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
  // brillos
  for (k = 0; k < 14; k++) { var sx = ((k * 73.3 + tt * 9 * (k % 2 ? 1 : -1)) % W + W) % W, sy = (k * 41.7) % H, a = 0.12 + 0.12 * Math.sin(tt * 2 + k); c.fillStyle = "rgba(255,255,255," + a + ")"; c.fillRect(sx, sy, 6, 1.5); }
  // grilla
  c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1; c.beginPath(); for (k = 1; k < N; k++) { c.moveTo(k * cs, 0); c.lineTo(k * cs, H); c.moveTo(0, k * cs); c.lineTo(W, k * cs); } c.stroke();
  // barcos (los propios o los que se revelan al final)
  this.ships.concat(this.reveal.map(function (s) { return Object.assign({ ghost: true }, s); })).forEach(function (s) { self.ship(c, s, cs, tt); });
  // disparos
  this.shots.forEach(function (v, i) { if (!v) return; var x = (i % N + 0.5) * cs, y = (Math.floor(i / N) + 0.5) * cs;
    if (v === 1) { c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2; var rp = (tt * 0.8 + i * 0.13) % 1; c.beginPath(); c.arc(x, y, cs * (0.18 + rp * 0.22), 0, 7); c.globalAlpha = 1 - rp; c.stroke(); c.globalAlpha = 1;
      c.fillStyle = "#f8fafc"; c.beginPath(); c.arc(x, y, cs * 0.13, 0, 7); c.fill(); c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.arc(x + cs * 0.03, y + cs * 0.04, cs * 0.06, 0, 7); c.fill(); }
    else { self.fire(c, x, y, cs, tt, i, v === 3); } });
  // efectos del último disparo
  var now = performance.now() / 1000;
  this.fx = this.fx.filter(function (f) { var e = now - f.t0, x = (f.i % N + 0.5) * cs, y = (Math.floor(f.i / N) + 0.5) * cs; if (e > 1.1) return false;
    if (f.k === "miss") { for (var q = 0; q < 3; q++) { var ee = Math.max(0, e - q * 0.12); c.strokeStyle = "rgba(255,255,255," + Math.max(0, 1 - ee) + ")"; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, cs * (0.2 + ee * 1.1), 0, 7); c.stroke(); }
      for (q = 0; q < 8; q++) { var a = q / 8 * 6.28, d = e * cs * 1.3; c.fillStyle = "rgba(255,255,255," + Math.max(0, 1 - e * 1.4) + ")"; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - Math.sin(Math.min(1, e * 2) * Math.PI) * cs * 0.4, cs * 0.06, 0, 7); c.fill(); } }
    else { var R = cs * (0.3 + e * 1.6), gr = c.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, "rgba(255,250,200," + (1 - e) + ")"); gr.addColorStop(0.35, "rgba(251,146,60," + (1 - e) + ")"); gr.addColorStop(1, "rgba(127,29,29,0)"); c.fillStyle = gr; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
      for (q = 0; q < 10; q++) { a = q / 10 * 6.28 + q; d = e * cs * (1.2 + (q % 3) * 0.4); c.fillStyle = "rgba(253,224,71," + Math.max(0, 1 - e * 1.2) + ")"; c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 3, 3); } }
    return true; });
};
Sea.prototype.ship = function (c, s, cs, t) {
  var L = s.l * cs, Wd = cs * 0.62, cx = (s.c + (s.v ? 0.5 : s.l / 2)) * cs, cy = (s.r + (s.v ? s.l / 2 : 0.5)) * cs;
  c.save(); c.translate(cx, cy); if (s.v) c.rotate(Math.PI / 2); if (s.dead) c.rotate(0.05);
  c.globalAlpha = s.ghost ? 0.45 : 1;
  // estela
  if (!s.dead && !s.ghost) { c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 2; for (var k = 0; k < 2; k++) { var o = ((t * 0.6 + k * 0.5) % 1); c.globalAlpha = (1 - o) * 0.8; c.beginPath(); c.moveTo(L / 2 - 2, -Wd * 0.35); c.quadraticCurveTo(L / 2 + o * cs * 0.6, 0, L / 2 - 2, Wd * 0.35); c.stroke(); } c.globalAlpha = 1; }
  // sombra y casco
  c.fillStyle = "rgba(0,0,0,.28)"; this.hull(c, L, Wd, 3, 4); c.fill();
  var hg = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); hg.addColorStop(0, s.dead ? "#3f3f46" : "#cbd5e1"); hg.addColorStop(0.5, s.dead ? "#27272a" : "#94a3b8"); hg.addColorStop(1, s.dead ? "#18181b" : "#475569");
  c.fillStyle = hg; this.hull(c, L, Wd, 0, 0); c.fill(); c.strokeStyle = s.dead ? "#111" : "#334155"; c.lineWidth = 1.2; c.stroke();
  // cubierta
  c.fillStyle = s.dead ? "#3f3f46" : "#e2e8f0"; c.globalAlpha *= 0.55; rrp(-L / 2 + cs * 0.55, -Wd * 0.16, L - cs * 1.0, Wd * 0.32, 3, c); c.fill(); c.globalAlpha = s.ghost ? 0.45 : 1;
  // puente y torretas
  if (s.l >= 3) { c.fillStyle = s.dead ? "#52525b" : "#f1f5f9"; rrp(-cs * 0.1, -Wd * 0.28, cs * 0.55, Wd * 0.56, 3, c); c.fill(); c.strokeStyle = "#475569"; c.stroke(); c.fillStyle = "#1e293b"; c.fillRect(cs * 0.02, -Wd * 0.18, cs * 0.12, Wd * 0.12); c.fillRect(cs * 0.22, -Wd * 0.18, cs * 0.12, Wd * 0.12); }
  for (var q = 0; q < s.l - (s.l >= 3 ? 1 : 0); q++) { var tx = -L / 2 + cs * (0.75 + q * (s.l >= 3 ? 1.0 : 0.6)); if (s.l >= 3 && Math.abs(tx - cs * 0.17) < cs * 0.55) continue; c.fillStyle = s.dead ? "#3f3f46" : "#64748b"; c.beginPath(); c.arc(tx, 0, Wd * 0.2, 0, 7); c.fill(); c.strokeStyle = s.dead ? "#27272a" : "#334155"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(tx, 0); c.lineTo(tx - cs * 0.32, 0); c.stroke(); }
  c.restore();
};
Sea.prototype.hull = function (c, L, Wd, dx, dy) { c.beginPath(); c.moveTo(-L / 2 + 2 + dx, dy); c.quadraticCurveTo(-L / 2 + L * 0.12 + dx, -Wd / 2 + dy, -L / 2 + L * 0.3 + dx, -Wd / 2 + dy); c.lineTo(L / 2 - 4 + dx, -Wd / 2 + dy); c.quadraticCurveTo(L / 2 - 1 + dx, dy, L / 2 - 4 + dx, Wd / 2 + dy); c.lineTo(-L / 2 + L * 0.3 + dx, Wd / 2 + dy); c.quadraticCurveTo(-L / 2 + L * 0.12 + dx, Wd / 2 + dy, -L / 2 + 2 + dx, dy); c.closePath(); };
Sea.prototype.fire = function (c, x, y, cs, t, i, sunk) {
  // humo que sube y fuego que titila
  for (var k = 0; k < 4; k++) { var o = ((t * 0.5 + k * 0.25 + i * 0.07) % 1), sx = x + Math.sin(o * 4 + i) * cs * 0.12, sy = y - o * cs * 0.9; c.fillStyle = "rgba(" + (sunk ? "40,40,45" : "70,70,75") + "," + (0.45 * (1 - o)) + ")"; c.beginPath(); c.arc(sx, sy, cs * (0.14 + o * 0.22), 0, 7); c.fill(); }
  if (sunk) { c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.arc(x, y, cs * 0.3, 0, 7); c.fill(); c.strokeStyle = "#fecaca"; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x - cs * 0.18, y - cs * 0.18); c.lineTo(x + cs * 0.18, y + cs * 0.18); c.moveTo(x + cs * 0.18, y - cs * 0.18); c.lineTo(x - cs * 0.18, y + cs * 0.18); c.stroke(); return; }
  var f = 0.8 + Math.sin(t * 17 + i) * 0.12 + Math.sin(t * 29 + i * 3) * 0.08, gr = c.createRadialGradient(x, y + cs * 0.05, 0, x, y, cs * 0.34 * f);
  gr.addColorStop(0, "#fff7c2"); gr.addColorStop(0.35, "#fbbf24"); gr.addColorStop(0.7, "#ea580c"); gr.addColorStop(1, "rgba(185,28,28,0)"); c.fillStyle = gr;
  c.beginPath(); c.moveTo(x - cs * 0.22 * f, y + cs * 0.12); c.quadraticCurveTo(x - cs * 0.25, y - cs * 0.1, x - cs * 0.04, y - cs * 0.36 * f); c.quadraticCurveTo(x + cs * 0.02, y - cs * 0.12, x + cs * 0.1, y - cs * 0.28 * f); c.quadraticCurveTo(x + cs * 0.28, y - cs * 0.05, x + cs * 0.22 * f, y + cs * 0.12); c.closePath(); c.fill();
};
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
  this.ps = new Sea(this.pg.g);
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
  this.ps.set(this.draft.filter(Boolean), []);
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
  this.os = new Sea(this.og.g); this.ms = new Sea(this.mg.g);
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
  var sunkShips = (d.mine.ships || []).map(function (s, k) { return { r: s.r, c: s.c, v: s.v, l: s.l, dead: d.mine.sunk.indexOf(k) > -1 }; });
  this.ms.set(sunkShips, d.mine.shots); this.os.set([], d.op.shots, (opShips || []).map(function (s) { return { r: s.r, c: s.c, v: s.v, l: s.l }; }));
  if (isNew) (L.by === my ? this.os : this.ms).boom(L.i, L.res === "agua" ? "miss" : "hit");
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
View.prototype.destroy = function () { document.removeEventListener("keydown", this.onKey); [this.ps, this.os, this.ms].forEach(function (x) { if (x) x.kill(); }); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }
root.OnlineGames.register("naval", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
