/* Cabezazo — fútbol de cabezones en tiempo real (1v1, 2v2 o 2v1). El host corre la física; los demás mandan sus controles. */
(function (root) {
"use strict";

/* ═════════ Física (pura, sin DOM) ═════════ */
var W = 1000, H = 560, GROUND = 500, GOAL_W = 62, BAR_Y = 318, BAR_H = 14, BALL_R = 17;
var HEAD_R = 31, FOOT_R = 17, SPEED = 340, JUMP_V = 660, G_P = 1650, G_B = 1250, DT = 1 / 60;
var KICK_T = 0.22, BALL_MAX = 1350;

function newWorld(teams, opts) {
  var w = { t: 0, ball: { x: W / 2, y: 220, vx: 0, vy: 0, rot: 0 }, players: [], score: [0, 0], ev: [], evId: 0, lastTouch: -1 };
  var count = [0, 0];
  teams.forEach(function (tm, i) { var k = count[tm]++; w.players.push({ team: tm, k: k, x: 0, y: GROUND, vx: 0, vy: 0, dir: tm === 0 ? 1 : -1, kick: 0, kc: 0, hit: false, inp: 0, kcSeen: 0, jc: 0, jcSeen: 0, jbuf: 0, air: false }); });
  w.size = count; resetPositions(w, 0); return w;
}
function resetPositions(w, toward) {
  var size = w.size;
  w.players.forEach(function (p) {
    var n = size[p.team], slot = n === 1 ? 0 : (p.k === 0 ? -1 : 1);
    var base = p.team === 0 ? 250 : W - 250; p.x = base + slot * 90 * (p.team === 0 ? 1 : -1); p.y = GROUND; p.vx = p.vy = 0; p.kick = 0; p.hit = false;
  });
  // saque: la pelota cae en el medio, levemente hacia el equipo que recibió el gol
  w.kickX = toward === 0 ? W / 2 - 150 : toward === 1 ? W / 2 + 150 : W / 2;
  w.ball.x = w.kickX; w.ball.y = 200; w.ball.vx = 0; w.ball.vy = 0;
}
function pushEv(w, type, a) { w.evId++; w.ev.push([w.evId, type, a == null ? -1 : a]); if (w.ev.length > 8) w.ev.shift(); }
function collideCircle(w, b, cx, cy, r, pvx, pvy, e, pi) {
  var dx = b.x - cx, dy = b.y - cy, d = Math.sqrt(dx * dx + dy * dy), min = r + BALL_R;
  if (d >= min || d === 0) return false;
  var nx = dx / d, ny = dy / d; b.x = cx + nx * min; b.y = cy + ny * min;
  var rvx = b.vx - pvx, rvy = b.vy - pvy, vn = rvx * nx + rvy * ny;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; if (-vn > 250) pushEv(w, "bump", pi); }
  w.lastTouch = pi; return true;
}
function collideRect(b, x0, y0, x1, y1, e) {      // pelota contra rectángulo (travesaño)
  var cx = Math.max(x0, Math.min(b.x, x1)), cy = Math.max(y0, Math.min(b.y, y1)), dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
  if (d2 >= BALL_R * BALL_R) return false;
  var d = Math.sqrt(d2) || 0.0001, nx = d2 ? dx / d : 0, ny = d2 ? dy / d : -1;
  b.x = cx + nx * BALL_R; b.y = cy + ny * BALL_R; var vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
  return true;
}
/* Patada según el contacto: dónde le pega el pie a la pelota decide hacia dónde sale.
   Abajo de la pelota (picando alta) → se va arriba; al medio → rasante; desde arriba (en el aire) → picada.
   La fuerza sale de qué tan justo la agarra, de la carrera y de cómo viene la pelota. */
var KICK_R = 44;
function kickVec(px, py, pvx, dir, bx, by, bvx, bvy) {
  var fx = px + dir * 32, fy = py - 22, kx = bx - fx, ky = by - fy, d = Math.sqrt(kx * kx + ky * ky);
  if (d >= KICK_R) return null;
  var th = Math.atan2(-(ky - 6), Math.max(8, Math.abs(kx))) * 180 / Math.PI;       // ángulo del contacto (positivo = le pega por abajo)
  var elev = Math.max(-22, Math.min(70, 16 + th * 0.78));
  var edge = d / KICK_R, run = pvx * dir, inc = -(bvx * dir);                       // inc > 0: la pelota viene hacia mí
  var pw = 720 * (1 - 0.38 * edge) + Math.max(-120, Math.min(220, run * 0.45)) + Math.max(0, Math.min(160, inc * 0.18));
  if (elev > 50) pw *= 0.86;                                                        // muy de abajo: sale alta y sin tanta fuerza
  pw = Math.max(360, Math.min(980, pw));
  var e = elev * Math.PI / 180; return { vx: dir * pw * Math.cos(e), vy: -pw * Math.sin(e), elev: elev, pw: pw };
}
/* un paso de simulación. Devuelve el equipo que hizo gol, o -1 */
function step(w) {
  var b = w.ball, ps = w.players, i, j, p;
  w.t += DT;
  for (i = 0; i < ps.length; i++) {
    p = ps[i]; var inp = p.inp, want = ((inp & 2) ? 1 : 0) - ((inp & 1) ? 1 : 0);
    p.vx += (want * SPEED - p.vx) * (p.air ? 0.18 : 0.35);
    if (p.jc !== p.jcSeen) { p.jcSeen = p.jc; p.jbuf = 0.14; }                       // un toque corto de salto no se pierde
    if (p.jbuf > 0) p.jbuf -= DT;
    if (((inp & 4) || p.jbuf > 0) && !p.air) { p.vy = -JUMP_V; p.air = true; p.jbuf = 0; pushEv(w, "jump", i); }
    if (p.kc !== p.kcSeen) { p.kcSeen = p.kc; if (p.kick <= 0) { p.kick = KICK_T; p.hit = false; } }
    if (p.kick > 0) p.kick -= DT;
    p.vy += G_P * DT; p.x += p.vx * DT; p.y += p.vy * DT;
    if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.air = false; }
    var minX = 26, maxX = W - 26; if (p.x < minX) { p.x = minX; p.vx = 0; } if (p.x > maxX) { p.x = maxX; p.vx = 0; }
    // cabeza contra el travesaño
    var hy = p.y - 58;
    if ((p.x < GOAL_W + HEAD_R || p.x > W - GOAL_W - HEAD_R) && hy - HEAD_R < BAR_Y + BAR_H && hy > BAR_Y) { p.y = BAR_Y + BAR_H + HEAD_R + 58; if (p.vy < 0) p.vy = 0; }
  }
  // jugadores entre sí (empujón horizontal)
  for (i = 0; i < ps.length; i++) for (j = i + 1; j < ps.length; j++) {
    var a = ps[i], c = ps[j], dx = c.x - a.x, dy = (c.y - 40) - (a.y - 40), d = Math.sqrt(dx * dx + dy * dy), min = 60;
    if (d < min && d > 0) { var o = (min - d) / 2, nx = dx / d; a.x -= nx * o; c.x += nx * o; }
  }
  for (i = 0; i < ps.length; i++) ps[i].x = Math.max(26, Math.min(W - 26, ps[i].x));
  // pelota
  b.vy += G_B * DT; b.vx *= 0.999; b.vy *= 0.999; b.x += b.vx * DT; b.y += b.vy * DT; b.rot += b.vx * DT / BALL_R;
  if (b.y > GROUND - BALL_R) { b.y = GROUND - BALL_R; if (b.vy > 0) { if (b.vy > 220) pushEv(w, "bounce"); b.vy = -b.vy * 0.72; if (Math.abs(b.vy) < 60) b.vy = 0; } b.vx *= 0.985; }
  if (b.y < BALL_R) { b.y = BALL_R; if (b.vy < 0) b.vy = -b.vy * 0.6; }
  if (b.x < BALL_R) { b.x = BALL_R; if (b.vx < 0) b.vx = -b.vx * (b.y > BAR_Y ? 0.25 : 0.7); }      // red del arco (absorbe) o pared
  if (b.x > W - BALL_R) { b.x = W - BALL_R; if (b.vx > 0) b.vx = -b.vx * (b.y > BAR_Y ? 0.25 : 0.7); }
  collideRect(b, 0, BAR_Y, GOAL_W, BAR_Y + BAR_H, 0.6); collideRect(b, W - GOAL_W, BAR_Y, W, BAR_Y + BAR_H, 0.6);
  var off = Math.floor(Math.random() * ps.length);                  // orden rotativo: si dos patean a la vez, nadie tiene ventaja fija por su lugar
  for (j = 0; j < ps.length; j++) {
    i = (j + off) % ps.length; p = ps[i];
    var hc = collideCircle(w, b, p.x, p.y - 58, HEAD_R, p.vx, p.vy, 0.55, i);
    if (hc && p.vy < -120) {                                                           // cabezazo: de frente la manda adelante, de abajo la levanta
      var hnx = (b.x - p.x) / (HEAD_R + BALL_R), hny = (b.y - (p.y - 58)) / (HEAD_R + BALL_R), front = Math.max(0, hnx * p.dir);
      b.vx += p.dir * (90 + 200 * front) + p.vx * 0.15; b.vy += hny * 220 * (1 - front * 0.5) - 40; pushEv(w, "head", i);
    }
    collideCircle(w, b, p.x + p.dir * 6, p.y - 16, FOOT_R, p.vx, p.vy, 0.4, i);
    if (p.kick > 0 && !p.hit) {                                                  // patada
      var kv = kickVec(p.x, p.y, p.vx, p.dir, b.x, b.y, b.vx, b.vy);
      if (kv) {
        p.hit = true; b.vx = kv.vx; b.vy = kv.vy; w.lastTouch = i; pushEv(w, kv.elev > 48 ? "kickup" : kv.pw > 820 ? "kickhard" : "kick", i);
        w.lastKick = { e: Math.round(kv.elev), p: Math.round(kv.pw) };
      }
    }
  }
  // la pelota nunca queda enterrada ni afuera (si un jugador la aprieta contra el piso, sale para arriba)
  if (b.y > GROUND - BALL_R) { b.y = GROUND - BALL_R; if (b.vy > 0) b.vy = -Math.abs(b.vy) * 0.5; }
  b.x = Math.max(BALL_R, Math.min(W - BALL_R, b.x)); b.y = Math.max(BALL_R, b.y);
  var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp > BALL_MAX) { b.vx *= BALL_MAX / sp; b.vy *= BALL_MAX / sp; }
  // ¿gol? la pelota entera pasó la línea, por debajo del travesaño
  if (b.y > BAR_Y + BAR_H && b.x + BALL_R < GOAL_W - 4) return 1;
  if (b.y > BAR_Y + BAR_H && b.x - BALL_R > W - GOAL_W + 4) return 0;
  return -1;
}
var core = { kickVec: kickVec, W: W, H: H, GROUND: GROUND, GOAL_W: GOAL_W, BAR_Y: BAR_Y, BALL_R: BALL_R, newWorld: newWorld, step: step, resetPositions: resetPositions };

/* ═════════ Host ═════════ */
var LIVE = null;                                   // estado vivo para que la vista del host dibuje sin demora
function Host(api) {
  this.api = api; this.seats = api.seats; var o = api.opts || {};
  this.dur = [60, 90, 120].indexOf(o.tiempo) > -1 ? o.tiempo : 90; this.golden = o.empate !== "empate";
}
Host.prototype.start = function () {
  var self = this; this.w = newWorld(this.seats.map(function (u, i) { return i % 2; }), this.api.opts);
  this.ph = "count"; this.phT = 2.2; this.left = this.dur; this.goldenOn = false; this.paused = null; this.n = 0; this.over = null; this.scorer = -1; this.acc = 0; this.last = now();
  LIVE = this; root.__czLive = this; this.pushFull(); this.timer = this.api.interval(function () { self.tick(); }, 8);
};
function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
Host.prototype.tick = function () {
  var t = now(), dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
  if (this.over || this.paused) return;
  this.acc += dt; var steps = 0;
  while (this.acc >= DT && steps < 6) { this.acc -= DT; steps++; this.fixed(); }
  if (steps) { this.n++; if (this.n % 2 === 0) this.api.all(this.snap(), true); }
};
Host.prototype.fixed = function () {
  var w = this.w;
  if (this.ph === "count") { this.phT -= DT; w.players.forEach(function (p) { p.inp = 0; }); step(w); w.ball.x = w.kickX == null ? W / 2 : w.kickX; w.ball.vx = 0; if (w.ball.y > 200) { w.ball.y = 200; w.ball.vy = 0; } if (this.phT <= 0) { this.ph = "play"; pushEv(w, "whistle"); this.pushFull(); } return; }
  if (this.ph === "goal") { this.phT -= DT; step(w); if (this.phT <= 0) { if (this.over) return; resetPositions(w, this.scorerTeam === 0 ? 1 : 0); this.ph = "count"; this.phT = 1.6; this.pushFull(); } return; }
  var g = step(w);
  if (!this.goldenOn) this.left = Math.max(0, this.left - DT);
  if (g >= 0) {
    w.score[g]++; this.scorerTeam = g; var lt = w.lastTouch; this.scorer = (lt >= 0 && w.players[lt].team === g) ? lt : -1; this.own = lt >= 0 && w.players[lt].team !== g;
    pushEv(w, "goal", g); this.ph = "goal"; this.phT = 2.6;
    if (this.goldenOn) { this.over = { w: g, golden: true }; this.ph = "over"; }
    this.pushFull(); return;
  }
  if (this.left <= 0 && !this.goldenOn) {
    if (w.score[0] !== w.score[1]) { this.over = { w: w.score[0] > w.score[1] ? 0 : 1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
    else if (this.golden) { this.goldenOn = true; pushEv(w, "whistle"); this.pushFull(); }
    else { this.over = { w: -1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
  }
};
Host.prototype.snap = function () {
  var w = this.w, r = Math.round;
  return { k: "s", n: this.n, ph: this.ph, tm: Math.ceil(this.left * 10), sc: w.score, gd: this.goldenOn, b: [r(w.ball.x), r(w.ball.y), Math.round(w.ball.rot * 100) / 100],
    p: w.players.map(function (p) { return [r(p.x), r(p.y), p.kick > 0 ? 1 : 0]; }), ev: w.ev, sco: this.scorer, own: !!this.own, st: this.scorerTeam, over: this.over, paused: this.paused, cnt: this.ph === "count" ? Math.ceil(this.phT) : 0 };
};
Host.prototype.pushFull = function () { var s = this.snap(); s.full = true; this.api.all(s); };
Host.prototype.onMsg = function (from, d) {
  var i = this.seats.indexOf(from); if (i < 0 || !d || d.k !== "i" || !this.w) return;
  var p = this.w.players[i]; p.inp = (d.b | 0) & 15; if (Number.isInteger(d.kc)) p.kc = d.kc; if (Number.isInteger(d.jc)) p.jc = d.jc;
};
Host.prototype.onLeave = function (u) {
  var self = this, i = this.seats.indexOf(u); if (this.over || i < 0) return; this.paused = u; this.w.players[i].inp = 0; this.pushFull();
  this.api.timer(function () { if (self.paused !== u) return; self.paused = null; self.over = { w: 1 - (i % 2), forfeit: true }; self.ph = "over"; self.pushFull(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) { this.paused = null; if (this.ph === "play") { this.ph = "count"; this.phT = 2.2; } this.last = now(); } this.pushFull(); };


/* ═════════ Compu ═════════
   Cada compu arranca el partido con una "personalidad" distinta (más atacante, más defensiva, de globo, de cabeza, de amagar)
   y cada uno o dos segundos elige un plan según cómo viene la jugada: conducir, rematar, globo, cabezazo, defender, contraataque
   o amague. Predice la trayectoria de la pelota con la misma física del juego, salta a cabecear o a tapar en el momento justo
   y se adapta al rival: si le meten goles por arriba se para más atrás y salta más; si el rival sale del arco, le patea de lejos. */
var BOT_CFG = {
  facil: { lag: 6, hor: 0.3, noise: 80, kick: 0.4, head: 0.3, idle: 0.3, temp: 1.5, adapt: 0, block: 0.15, emerg: 0.35, plans: ["conducir", "remate", "defensa", "globo"] },
  normal: { lag: 2, hor: 0.8, noise: 26, kick: 0.88, head: 0.8, temp: 0.75, adapt: 0.5, block: 0.55, emerg: 0.75, plans: ["conducir", "remate", "globo", "cabeza", "defensa", "contra", "amague"] },
  dificil: { lag: 0, hor: 1.2, noise: 6, kick: 1, head: 1, temp: 0.45, adapt: 1, block: 0.95, emerg: 1, plans: ["conducir", "remate", "globo", "cabeza", "defensa", "contra", "amague"] }
};
function predictBall(x, y, vx, vy, secs) {        // misma física que step() pero solo la pelota (sin jugadores)
  var out = [], n = Math.round(secs / DT);
  for (var s = 1; s <= n; s++) {
    vy += G_B * DT; vx *= 0.999; vy *= 0.999; x += vx * DT; y += vy * DT;
    if (y > GROUND - BALL_R) { y = GROUND - BALL_R; if (vy > 0) { vy = -vy * 0.72; if (Math.abs(vy) < 60) vy = 0; } vx *= 0.985; }
    if (y < BALL_R) { y = BALL_R; if (vy < 0) vy = -vy * 0.6; }
    if (x < BALL_R) { x = BALL_R; if (vx < 0) vx = -vx * (y > BAR_Y ? 0.25 : 0.7); }
    if (x > W - BALL_R) { x = W - BALL_R; if (vx > 0) vx = -vx * (y > BAR_Y ? 0.25 : 0.7); }
    out.push({ t: s * DT, x: x, y: y });
  }
  return out;
}
function Bot(api) {
  var R = Math.random; this.api = api; this.i = api.seats.indexOf(api.me); this.team = this.i % 2; this.dir = this.team === 0 ? 1 : -1;
  this.size = Math.ceil((api.seats.length - this.team) / 2); this.prev = null; this.bits = -1; this.kc = 0; this.jc = 0; this.lastSend = 0; this.coolT = 0; this.kcoolT = 0; this.lag = 0; this.sx = null; this.st = 0; this.stT = 0; this.backT = 0;
  this.cfg = BOT_CFG[(api.opts || {}).dif] || BOT_CFG.normal;
  this.pers = { ata: 0.6 + R() * 0.8, def: 0.6 + R() * 0.8, globo: 0.4 + R() * 1.1, cabeza: 0.4 + R() * 1.1, finta: 0.3 + R() * 0.9, lejos: 0.6 + R() * 0.8 };
  this.mem = { altos: 0, bajos: 0, rivLejos: 0.5, sc: null, nearY: 400 };
  this.plan = "conducir"; this.planT = 0; this.planAt = 0; this.wob = 0; this.log = {};
}
Bot.prototype.choose = function (s, t) {
  var P = this.pers, c = this.cfg, m = this.mem, u = {}, A = c.adapt;
  var lateLose = s.diff < 0 && s.left < 30, lateWin = s.diff > 0 && s.left < 25;
  u.conducir = P.ata * (s.closer ? 1.3 : 0.6) * (s.prog > 0.3 ? 1 : 0.7) * (s.ground ? 1.2 : 0.6);
  u.remate = P.ata * P.lejos * (s.prog > 0.5 ? 1.3 : 0.45) * (1 + A * (m.rivLejos - 0.4));
  u.globo = P.globo * (s.rivFront ? 1.4 : 0.45) * (s.ground ? 1.1 : 0.5);
  u.cabeza = P.cabeza * (s.high ? 1.6 : 0.25);
  u.defensa = P.def * (s.prog < 0.45 ? 1.4 : 0.5) * (s.closer ? 0.8 : 1.3) * (1 + A * Math.min(1, (m.altos + m.bajos) * 0.25)) + (lateWin ? 0.9 : 0);
  u.contra = P.def * 0.7 * (s.closer ? 0.3 : 1) * (s.prog < 0.6 ? 1 : 0.4);
  u.amague = P.finta * (s.closer && s.ground && s.rivNear ? 0.9 : 0.15);
  if (lateLose) { u.conducir *= 1.5; u.remate *= 1.6; u.defensa *= 0.4; u.contra *= 0.3; }
  if (s.role === "adelante") { u.defensa *= 0.2; u.contra *= 0.2; u.conducir *= 1.2; }
  var L = this.log; ["conducir", "remate", "globo", "cabeza", "amague"].forEach(function (k) { u[k] *= Math.exp(Math.min(1, 0.18 * (L["+" + k] || 0)) * A); });   // la jugada que le viene dando goles, la repite más
  var tot = 0, w = {}; c.plans.forEach(function (k) { w[k] = Math.exp(Math.log(Math.max(0.01, u[k])) / c.temp); tot += w[k]; });
  var r = Math.random() * tot, pick = c.plans[0]; for (var k2 = 0; k2 < c.plans.length; k2++) { r -= w[c.plans[k2]]; if (r <= 0) { pick = c.plans[k2]; break; } }
  if (pick !== this.plan) this.planAt = t;
  this.plan = pick; this.planT = t + 700 + Math.random() * 1100; this.log[pick] = (this.log[pick] || 0) + 1;
};
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || !d.p || !d.p[this.i]) return;
  var t = Date.now(), me = d.p[this.i], b = d.b, pv = this.prev, c = this.cfg, self = this; this.prev = { b: b, me: me, t: t, p: d.p };
  // adaptación: cómo fueron los goles en contra
  if (d.sc) { var rv = 1 - this.team; if (this.mem.sc && d.sc[this.team] > this.mem.sc[this.team]) this.log["+" + this.lastPlan] = (this.log["+" + this.lastPlan] || 0) + 1;
    if (this.mem.sc && d.sc[rv] > this.mem.sc[rv]) { this.log["-" + this.lastPlan] = (this.log["-" + this.lastPlan] || 0) + 1; if (this.mem.nearY < BAR_Y + 70) this.mem.altos++; else this.mem.bajos++; } this.mem.sc = d.sc.slice(); }
  if (d.ph !== "play" || d.over || d.paused) { if (this.bits !== 0) { this.bits = 0; this.send(); } this.plan = null; return; }
  if (this.lag > 0) { this.lag--; return; } this.lag = c.lag;
  var dtv = pv ? Math.max(0.016, (t - pv.t) / 1000) : 0.033, vx = pv ? (b[0] - pv.b[0]) / dtv : 0, vy = pv ? (b[1] - pv.b[1]) / dtv : 0, mvx = pv ? (me[0] - pv.me[0]) / dtv : 0;
  var dir = this.dir, ownGoal = dir === 1 ? 30 : W - 30, rivGoal = W - ownGoal;
  if (Math.abs(b[0] - ownGoal) < 170) this.mem.nearY = b[1];
  var path = predictBall(b[0], b[1], vx, vy, c.hor);
  // rival más cercano a la pelota y compañero
  var riv = null, rd = 1e9, mate = null, role = null;
  d.p.forEach(function (q, j) { if (j === self.i) return; if (j % 2 !== self.team) { var dd = Math.abs(q[0] - b[0]); if (dd < rd) { rd = dd; riv = q; } } else mate = q; });
  if (riv) this.mem.rivLejos = this.mem.rivLejos * 0.995 + 0.005 * (Math.abs(riv[0] - rivGoal) > 330 ? 1 : 0);
  if (mate) { var mine = (me[0] - ownGoal) * dir, his = (mate[0] - ownGoal) * dir; role = (mine < his - 4 || (Math.abs(mine - his) <= 4 && this.i > d.p.indexOf(mate))) ? "atras" : "adelante"; }
  var s = { prog: (b[0] - ownGoal) * dir / (W - 60), closer: Math.abs(me[0] - b[0]) < rd - 30, ground: b[1] > GROUND - 80 && Math.abs(vy) < 300,
    high: path.slice(0, 36).some(function (q) { return q.y < 400 && q.y > 250; }), rivFront: riv && (riv[0] - me[0]) * dir > 0 && (riv[0] - b[0]) * dir > -10 && Math.abs(riv[0] - b[0]) < 190,
    rivNear: rd < 160, diff: d.sc ? d.sc[this.team] - d.sc[1 - this.team] : 0, left: (d.tm || 900) / 10, role: role };
  this.lastPlan = this.plan || this.lastPlan;
  if (!this.plan || t > this.planT || (s.prog < 0.2 && vx * dir < -250 && this.plan !== "defensa" && Math.random() < 0.5)) this.choose(s, t);
  var behind = (b[0] - me[0]) * dir < -8, tx = me[0], plan = this.plan, kickOk = false, lob = null, el = t - this.planAt;
  // intercepción: primer punto alcanzable con la pelota abajo (para el pie)
  var inter = null; for (var k = 0; k < path.length; k++) { var q = path[k]; if (q.y < GROUND - 75) continue; var sx = q.x - dir * 30; if (Math.abs(sx - me[0]) / SPEED + 0.06 <= q.t) { inter = q; break; } }
  var chase = inter ? inter.x : (path[Math.min(path.length - 1, 12)] || { x: b[0] }).x;
  if (plan === "conducir") { tx = behind ? chase - dir * 80 : chase - dir * 34; kickOk = (rivGoal - b[0]) * dir < 300 * this.pers.lejos || s.rivFront; lob = s.rivFront ? true : null; }
  else if (plan === "remate") { tx = behind ? chase - dir * 80 : chase - dir * 30; kickOk = true; lob = null; }
  else if (plan === "globo") { tx = behind ? chase - dir * 80 : chase - dir * 32; kickOk = s.rivFront || (rivGoal - b[0]) * dir < 420; lob = true; }
  else if (plan === "cabeza") { var air = null; for (var a = 1; a < Math.min(path.length, 33); a++) { var qa = path[a]; if (qa.y < 410 && qa.y > 255 && qa.y > path[a - 1].y && Math.abs(qa.x - dir * 12 - me[0]) / SPEED <= qa.t) { air = qa; break; } }
    if (air && (air.x - me[0]) * dir > -40) tx = air.x - dir * 12; else { plan = "remate"; tx = behind ? chase - dir * 80 : chase - dir * 30; } kickOk = true; }
  else if (plan === "defensa") { var dist = (b[0] - ownGoal) * dir; if (dist > 520 - this.mem.altos * 25 * c.adapt) tx = ownGoal + dir * 300; else { tx = behind ? b[0] - dir * 60 : chase - dir * 26; kickOk = true; } }
  else if (plan === "contra") { tx = ownGoal + dir * 330; if (riv && (riv[0] - b[0]) * dir < -30 || s.closer && s.prog > 0.3) { this.plan = "conducir"; this.planAt = t; tx = chase - dir * 34; } kickOk = (rivGoal - b[0]) * dir < 380; }
  else if (plan === "amague") { if (el < 420) tx = b[0] - dir * 115; else if (el < 700) tx = b[0] - dir * 175; else { tx = chase - dir * 30; kickOk = true; lob = Math.random() < 0.5 ? null : true; } }
  // de a dos: el de más atrás hace de arquero mientras la pelota esté lejos (sale cuando se acerca o cuando le conviene)
  if (role === "atras" && (b[0] - ownGoal) * dir > 300 + this.pers.def * 40) { tx = ownGoal + dir * (140 + 30 * this.pers.ata); kickOk = true; }
  // con el rival encima no hay tiempo para elegir: se la saca de encima como sea
  var press = rd < 150 + (c.adapt * 40);
  if (press) { kickOk = true; if (lob === true && !s.rivFront) lob = null; }
  // emergencia: la pelota va derecho a mi arco
  var danger = path.some(function (q) { return (q.x - ownGoal) * dir < 40 && q.y > BAR_Y + BAR_H; });
  if (danger && Math.random() < c.emerg) { tx = inter ? inter.x - dir * 24 : ownGoal + dir * 70; kickOk = true; lob = null; }
  // anti-trabe: si la pelota no se mueve hace rato, me abro y vuelvo a entrar con salto
  if (Math.abs(b[0] - (this.sx == null ? -999 : this.sx)) < 28) { if (!this.st) { this.st = 1; this.stT = t; } } else { this.sx = b[0]; this.st = 0; }
  if (this.st > 0 && t - this.stT > 1400) { this.backT = t + 600; this.st = 0; }
  if (this.backT) { tx = b[0] - dir * 130; if (t > this.backT) { this.backT = 0; this.jc++; this.coolT = t + 200; } }
  // fácil/normal: puntería y posición con error que va variando
  this.wob += (Math.random() - 0.5) * c.noise * 0.6; this.wob *= 0.85; tx += this.wob;
  var bits = 0, dxm = tx - me[0];
  if (dxm > 10) bits |= 2; else if (dxm < -10) bits |= 1;
  if (c.idle && Math.random() < c.idle) bits = 0;                              // fácil: se distrae de vez en cuando
  // cabezazo / tapada: salto si con el salto la cabeza llega a la pelota en el momento justo
  if (!(t < this.coolT) && path.length) {
    for (var tau = 0.1; tau <= 0.42; tau += 0.033) {
      var qi = path[Math.min(path.length - 1, Math.round(tau / DT) - 1)]; if (!qi) break;
      var hx = me[0] + mvx * tau * 0.6, hy = GROUND - 58 - (JUMP_V * tau - 0.5 * G_P * tau * tau);
      var ddx = qi.x - hx, ddy = qi.y - hy;
      if (ddx * ddx + ddy * ddy < 40 * 40) {
        var useful = (qi.x - hx) * dir > -14 || danger;                       // que la pelota salga para adelante (o tapar)
        var p = plan === "cabeza" ? c.head : danger ? c.block : c.head * 0.7;
        if (useful && Math.random() < p) { this.jc++; this.coolT = t + 300; }
        break;
      }
    }
  }
  // patada: si la pelota va a pasar por el pie en la ventana de la patada, calcula con la misma física adónde saldría y decide
  if (!(t < this.kcoolT) && !behind) {
    for (var tk = 0; tk <= 0.2; tk += 0.033) {
      var qk = tk === 0 ? { x: b[0], y: b[1] } : path[Math.min(path.length - 1, Math.round(tk / DT) - 1)]; if (!qk) break;
      var bvx2 = tk === 0 ? vx : (qk.x - (path[Math.max(0, Math.round(tk / DT) - 2)] || qk).x) / DT, bvy2 = tk === 0 ? vy : (qk.y - (path[Math.max(0, Math.round(tk / DT) - 2)] || qk).y) / DT;
      var kv = kickVec(me[0] + mvx * tk, me[1], mvx, dir, qk.x, qk.y, bvx2, bvy2);
      if (!kv) continue;
      var out = predictBall(qk.x, qk.y, kv.vx, kv.vy, 1.4), val = 0, gl = false, own = false;
      for (var o = 0; o < out.length; o++) { var q2 = out[o]; if (q2.y > BAR_Y + BAR_H + 4) { if ((q2.x - rivGoal) * dir > -36) { gl = true; break; } if ((q2.x - ownGoal) * dir < 36) { own = true; break; } } }
      var endx = out[out.length - 1].x; val = gl ? 1 : own ? -1 : Math.max(-0.6, Math.min(0.8, ((endx - b[0]) * dir) / 700));
      var want = kickOk && (danger ? val > -0.3 : gl || (lob === true ? kv.elev > 30 && val > 0.1 : val > (plan === "conducir" && !press ? 0.45 : 0.08)));
      if (want && Math.random() < c.kick) { this.kc++; this.kcoolT = t + 170; this.log.k = (this.log.k || 0) + 1; if (gl) this.log.kg = (this.log.kg || 0) + 1; }
      break;
    }
  }
  if (behind && Math.abs(b[0] - me[0]) < 50 && me[1] - b[1] < 60 && !(t < this.coolT) && Math.random() < 0.3) { this.jc++; this.coolT = t + 330; }   // saltar por encima
  var changed = bits !== this.bits || this.kc !== this.skc || this.jc !== this.sjc;
  this.bits = bits; if (changed || t - this.lastSend > 250) this.send();
};
Bot.prototype.send = function () { this.lastSend = Date.now(); this.skc = this.kc; this.sjc = this.jc; this.api.act({ k: "i", b: this.bits < 0 ? 0 : this.bits, kc: this.kc, jc: this.jc }, 0); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host, Bot: Bot }; return; }

/* ═════════ Vista ═════════ */
var BALL_IMG = new Image(); BALL_IMG.src = "online/img/pelota.webp?v=1";
var SKIN = ["#fcd9b6", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"], HAIR = ["#1f2937", "#78350f", "#a16207", "#111827", "#b91c1c", "#d6d3d1"];
var TEAM = [{ c: "#2563eb", d: "#1e3a8a", n: "Azul" }, { c: "#dc2626", d: "#7f1d1d", n: "Rojo" }];
function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

function View(root, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.myTeam = this.my % 2; this.buf = []; this.last = null; this.ov = null; this.evSeen = 0; this.kc = 0; this.jc = 0; this.bits = 0; this.parts = []; this.shake = 0; this.dead = false;
  this.looks = api.seats.map(function (u) { var h = hash(u); return { skin: SKIN[h % SKIN.length], hair: HAIR[(h >> 3) % HAIR.length], style: (h >> 6) % 4, name: u }; });
  var w = el("div", "g-wrap cz"); w.style.position = "relative";
  var stage = el("div", "cz-stage"); this.cv = el("canvas", "cz-cv"); this.cv.setAttribute("role", "img"); this.cv.setAttribute("aria-label", "Cancha de Cabezazo"); stage.appendChild(this.cv);
  this.msg = el("div", "cz-msg on-hidden"); stage.appendChild(this.msg);
  var fs = el("button", "cz-fs", "⛶"); fs.type = "button"; fs.title = "Pantalla completa"; fs.setAttribute("aria-label", "Pantalla completa");
  fs.onclick = function () { var t = stage; if (document.fullscreenElement) document.exitFullscreen(); else if (t.requestFullscreen) t.requestFullscreen().then(function () { try { screen.orientation.lock("landscape"); } catch (e) {} }).catch(function () {}); };
  stage.appendChild(fs); stage.appendChild(el("div", "on-rotate", "📱↻ Girá el celu para jugar mejor"));
  // controles táctiles
  var pad = el("div", "cz-pad"); this.pad = pad;
  var mk = function (cls, label, bit, aria) { var b = el("button", "cz-b " + cls, label); b.type = "button"; b.setAttribute("aria-label", aria);
    var on = function (e) { e.preventDefault(); if (bit === 8) self.kickPress(); else self.setBit(bit, true); b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch (x) {} };
    var off = function (e) { if (bit !== 8) self.setBit(bit, false); b.classList.remove("on"); };
    b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("lostpointercapture", off); b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    return b; };
  var lp = el("div", "cz-side"), rp = el("div", "cz-side");
  lp.appendChild(mk("l", "◀", 1, "Izquierda")); lp.appendChild(mk("r", "▶", 2, "Derecha")); rp.appendChild(mk("j", "▲", 4, "Saltar")); rp.appendChild(mk("k", "Patear", 8, "Patear"));
  pad.appendChild(lp); pad.appendChild(rp); stage.appendChild(pad);
  this.help = el("p", "cz-help", "Moverse: A / D o ← → · Saltar: W o ↑ · Patear: Espacio o S · En el celu usá los botones (mejor con el celu acostado)");
  w.appendChild(stage); w.appendChild(this.help); this.w = w; this.stage = stage; root.appendChild(w);
  this.ctx = this.cv.getContext("2d");
  this.onKey = function (e) {
    var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    var k = e.key, down = e.type === "keydown", bit = 0;
    if (k === "a" || k === "A" || k === "ArrowLeft") bit = 1; else if (k === "d" || k === "D" || k === "ArrowRight") bit = 2; else if (k === "w" || k === "W" || k === "ArrowUp") bit = 4;
    else if (k === " " || k === "s" || k === "S" || k === "ArrowDown") { e.preventDefault(); if (down && !e.repeat) self.kickPress(); return; }
    if (!bit) return; e.preventDefault(); self.setBit(bit, down);
  };
  document.addEventListener("keydown", this.onKey); document.addEventListener("keyup", this.onKey);
  this.onBlur = function () { self.bits = 0; self.sendInput(); }; window.addEventListener("blur", this.onBlur);
  this.resize = function () { var r = self.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.width * H / W * dpr); self.scale = self.cv.width / W; };
  window.addEventListener("resize", this.resize); this.resize();
  this.iv = setInterval(function () { self.sendInput(); }, 100);           // reenvío periódico por si se pierde un paquete
  var loop = function () { if (self.dead) return; self.draw(); self.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
}
View.prototype.setBit = function (bit, on) { if (bit === 4 && on && !(this.bits & 4)) this.jc = (this.jc + 1) % 1000; var nb = on ? (this.bits | bit) : (this.bits & ~bit); if (nb !== this.bits) { this.bits = nb; this.sendInput(); } };
View.prototype.pause = function () { this.bits = 0; this.sendInput(); [].forEach.call(this.stage.querySelectorAll(".cz-b.on"), function (b) { b.classList.remove("on"); }); };
View.prototype.kickPress = function () { this.kc = (this.kc + 1) % 1000; this.sendInput(); };
View.prototype.sendInput = function () { if (this.my < 0) return; this.api.act({ k: "i", b: this.bits, kc: this.kc, jc: this.jc }, true); };
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var t = performance.now();
  if (this.last && d.n < this.last.n && !d.full) return;           // paquete viejo (canal sin orden)
  this.buf.push({ t: t, s: d }); while (this.buf.length > 12) this.buf.shift();
  var prev = this.last; this.last = d; root.__czLast = d; this.events(d, prev);
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.events = function (d, prev) {
  var api = this.api, self = this, rm = api.rm;
  (d.ev || []).forEach(function (e) {
    if (e[0] <= self.evSeen) return; self.evSeen = e[0];
    if (!prev) return;                                               // no repetir sonidos viejos al entrar
    if (e[1] === "kick" || e[1] === "kickhard") api.sfx("hit"); else if (e[1] === "kickup") api.sfx("miss"); else if (e[1] === "head") api.sfx("place"); else if (e[1] === "bounce") api.sfx("tick"); else if (e[1] === "whistle") api.sfx("bell");
    else if (e[1] === "goal") { api.sfx(e[2] === self.myTeam ? "win" : "lose"); self.shake = rm ? 0 : 14; if (!rm) for (var i = 0; i < 70; i++) self.parts.push({ x: e[2] === 0 ? W - 120 : 120, y: 300, vx: (Math.random() - 0.5) * 700, vy: -Math.random() * 650 - 150, c: i % 3 ? TEAM[e[2]].c : "#fde047", life: 1.6 + Math.random() }); }
  });
  var m = this.msg, show = function (big, small) { m.innerHTML = ""; m.appendChild(api.el("b", null, big)); if (small) m.appendChild(api.el("span", null, small)); m.classList.remove("on-hidden"); };
  if (d.paused) show("Pausa", "@" + d.paused + " se desconectó. Esperando que vuelva…");
  else if (d.ph === "goal") show("¡GOOOL!", d.own ? "En contra… ¡qué macana!" : d.sco >= 0 ? "de @" + api.seats[d.sco] : "");
  else if (d.ph === "count" && d.cnt) show(String(d.cnt), d.gd ? "Gol de oro" : "");
  else if (d.gd && prev && !prev.gd) { show("¡Gol de oro!", "El próximo gol gana"); var self2 = this; setTimeout(function () { if (self2.last && self2.last.ph === "play") m.classList.add("on-hidden"); }, 1800); }
  else if (d.ph === "play" && !(d.gd && prev && prev.gd === false)) m.classList.add("on-hidden");
};
View.prototype.state = function () {
  if (this.api.isHost && LIVE && LIVE.w) { var w = LIVE.w; return { b: [w.ball.x, w.ball.y, w.ball.rot], p: w.players.map(function (p) { return [p.x, p.y, p.kick > 0 ? 1 : 0]; }), s: this.last }; }
  var B = this.buf; if (!B.length) return null;
  var rt = performance.now() - 70, i = B.length - 1;                   // 70 ms de colchón para interpolar
  while (i > 0 && B[i - 1].t > rt) i--;
  var a = B[Math.max(0, i - 1)], c = B[i]; if (a === c || rt >= c.t) return { b: c.s.b, p: c.s.p, s: this.last };
  var f = Math.max(0, Math.min(1, (rt - a.t) / ((c.t - a.t) || 1))), L = function (x, y) { return x + (y - x) * f; };
  if (a.s.full !== c.s.full && Math.abs(a.s.b[0] - c.s.b[0]) > 200) f = 1;    // reinicio de posiciones: no interpolar
  return { b: [L(a.s.b[0], c.s.b[0]), L(a.s.b[1], c.s.b[1]), c.s.b[2]], p: c.s.p.map(function (p, k) { var q = a.s.p[k] || p; return [L(q[0], p[0]), L(q[1], p[1]), p[2]]; }), s: this.last };
};
View.prototype.draw = function () {
  var ctx = this.ctx, sc = this.scale || 1, st = this.state(), self = this; if (!ctx) return;
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  if (this.shake > 0) { ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); this.shake *= 0.88; if (this.shake < 0.5) this.shake = 0; }
  // cielo y tribuna
  var g = ctx.createLinearGradient(0, 0, 0, GROUND); g.addColorStop(0, "#0c4a6e"); g.addColorStop(1, "#38bdf8"); ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, GROUND + 20);
  ctx.fillStyle = "rgba(15,23,42,.55)"; ctx.fillRect(-20, 120, W + 40, 120);
  for (var r = 0; r < 4; r++) for (var x = (r % 2) * 14; x < W; x += 28) { ctx.fillStyle = ["#f87171", "#fde047", "#60a5fa", "#e2e8f0"][(x / 28 + r) % 4 | 0]; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, 140 + r * 26, 7, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // pasto
  for (var s = 0; s < 10; s++) { ctx.fillStyle = s % 2 ? "#16a34a" : "#15803d"; ctx.fillRect(s * 100, GROUND, 100, H - GROUND); }
  ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2, GROUND); ctx.lineTo(W / 2, H); ctx.stroke();
  // arcos
  [0, 1].forEach(function (side) {
    var x0 = side ? W - GOAL_W : 0; ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillRect(x0, BAR_Y, GOAL_W, GROUND - BAR_Y);
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1; for (var yy = BAR_Y + 14; yy < GROUND; yy += 14) { ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + GOAL_W, yy); ctx.stroke(); }
    for (var xx = x0 + 10; xx < x0 + GOAL_W; xx += 12) { ctx.beginPath(); ctx.moveTo(xx, BAR_Y); ctx.lineTo(xx, GROUND); ctx.stroke(); }
    ctx.fillStyle = "#f8fafc"; ctx.fillRect(x0, BAR_Y, GOAL_W, BAR_H); ctx.fillRect(side ? W - GOAL_W : GOAL_W - 6, BAR_Y, 6, GROUND - BAR_Y);
  });
  if (st) {
    st.p.forEach(function (p, i) { self.player(ctx, p, i, st.b); });
    // pelota
    var b = st.b; ctx.save(); ctx.translate(b[0], b[1]); ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(0, GROUND - b[1] + 2, BALL_R * Math.max(0.3, 1 - (GROUND - b[1]) / 500), 4, 0, 0, 7); ctx.fill();
    ctx.rotate(b[2]);
    if (BALL_IMG.complete && BALL_IMG.naturalWidth) { ctx.drawImage(BALL_IMG, -BALL_R - 1, -BALL_R - 1, BALL_R * 2 + 2, BALL_R * 2 + 2); ctx.restore(); }
    else { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111827"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#111827"; ctx.beginPath(); for (var k = 0; k < 5; k++) { var an = k * 1.2566 - 1.57; ctx.lineTo(Math.cos(an) * 6, Math.sin(an) * 6); } ctx.closePath(); ctx.fill();
    for (k = 0; k < 5; k++) { var a2 = k * 1.2566 - 1.57; ctx.beginPath(); ctx.arc(Math.cos(a2) * 14, Math.sin(a2) * 14, 3.2, 0, 7); ctx.fill(); }
    ctx.restore(); }
  }
  // partículas
  ctx.save(); this.parts = this.parts.filter(function (q) { q.life -= 1 / 60; q.vy += 900 / 60; q.x += q.vx / 60; q.y += q.vy / 60; ctx.fillStyle = q.c; ctx.globalAlpha = Math.max(0, Math.min(1, q.life)); ctx.fillRect(q.x, q.y, 8, 5); return q.life > 0; }); ctx.restore();
  // marcador
  var d = this.last; ctx.setTransform(sc, 0, 0, sc, 0, 0);
  if (d) {
    var t = Math.max(0, d.tm) / 10, mm = Math.floor(t / 60), ss = Math.floor(t % 60), clock = d.gd ? "ORO" : mm + ":" + (ss < 10 ? "0" : "") + ss;
    ctx.fillStyle = "rgba(15,23,42,.85)"; roundRect(ctx, W / 2 - 150, 12, 300, 52, 14); ctx.fill();
    ctx.fillStyle = TEAM[0].c; roundRect(ctx, W / 2 - 142, 20, 70, 36, 9); ctx.fill(); ctx.fillStyle = TEAM[1].c; roundRect(ctx, W / 2 + 72, 20, 70, 36, 9); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "900 28px Arial,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(d.sc[0]), W / 2 - 107, 39); ctx.fillText(String(d.sc[1]), W / 2 + 107, 39);
    ctx.font = "800 24px Arial,sans-serif"; ctx.fillStyle = d.gd ? "#fde047" : (t <= 10 && d.ph === "play" ? "#fca5a5" : "#fff"); ctx.fillText(clock, W / 2, 39);
  }
};
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
View.prototype.player = function (ctx, p, i, ball) {
  var L = this.looks[i], team = i % 2, dir = team === 0 ? 1 : -1, x = p[0], y = p[1], kick = p[2], hx = x, hy = y - 58, T = TEAM[team];
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, GROUND + 3, 26 * Math.max(0.4, 1 - (GROUND - y) / 400), 5, 0, 0, 7); ctx.fill();
  // cuerpo + botín
  ctx.fillStyle = T.c; roundRect(ctx, x - 15, y - 34, 30, 24, 8); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "800 13px Arial,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), x, y - 22);
  var fx = x + dir * (kick ? 30 : 8), fy = y - (kick ? 16 : 6);
  ctx.strokeStyle = T.d; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.ellipse(fx + dir * 4, fy + 2, 10, 6, 0, 0, 7); ctx.fill();
  // cabeza
  ctx.fillStyle = L.skin; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(hx, hy, HEAD_R, 0, 7); ctx.fill(); ctx.stroke();
  var sg = ctx.createRadialGradient(hx - 10, hy - 12, 4, hx, hy, HEAD_R); sg.addColorStop(0, "rgba(255,255,255,.28)"); sg.addColorStop(0.6, "rgba(255,255,255,0)"); sg.addColorStop(1, "rgba(0,0,0,.22)"); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(hx, hy, HEAD_R, 0, 7); ctx.fill();
  ctx.fillStyle = L.hair; ctx.beginPath();
  if (L.style === 0) { ctx.arc(hx, hy - 4, HEAD_R + 1, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); }
  else if (L.style === 1) { for (var k = -3; k <= 3; k++) { ctx.moveTo(hx + k * 8 - 5, hy - 22); ctx.lineTo(hx + k * 8, hy - 40); ctx.lineTo(hx + k * 8 + 5, hy - 22); } ctx.fill(); ctx.beginPath(); ctx.arc(hx, hy - 6, HEAD_R, Math.PI * 1.1, Math.PI * 1.9); ctx.fill(); }
  else if (L.style === 2) { ctx.arc(hx, hy - 10, HEAD_R - 2, Math.PI, 0); ctx.fill(); ctx.beginPath(); ctx.arc(hx - dir * 22, hy - 4, 12, 0, 7); ctx.fill(); }
  else { ctx.arc(hx, hy - 2, HEAD_R + 4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.beginPath(); ctx.arc(hx - dir * 26, hy + 8, 11, 0, 7); ctx.fill(); }
  // ojo mirando la pelota
  var ex = hx + dir * 12, ey = hy - 3, ang = Math.atan2(ball[1] - ey, ball[0] - ex);
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(ex, ey, 9, 10, 0, 0, 7); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = "#111827"; ctx.beginPath(); ctx.arc(ex + Math.cos(ang) * 4, ey + Math.sin(ang) * 4.5, 4.2, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - 9, ey - 14); ctx.lineTo(ex + 8, ey - 16 + (kick ? 4 : 0)); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx + dir * 10, hy + 15, 7, kick ? 0 : 0.2, kick ? Math.PI : Math.PI - 0.2); if (kick) { ctx.fillStyle = "#7f1d1d"; ctx.fill(); } else ctx.stroke();
  // nombre
  ctx.font = "800 15px Arial,sans-serif"; ctx.textAlign = "center"; var nm = "@" + L.name, tw = ctx.measureText(nm).width + 14;
  ctx.fillStyle = i === this.my ? "rgba(253,224,71,.95)" : "rgba(15,23,42,.65)"; roundRect(ctx, hx - tw / 2, hy - HEAD_R - 34, tw, 22, 11); ctx.fill();
  ctx.fillStyle = i === this.my ? "#1c1917" : "#fff"; ctx.fillText(nm, hx, hy - HEAD_R - 23);
  ctx.restore();
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"), w = d.over.w, won = w === this.myTeam; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin del partido");
  api.sfx(w === -1 ? "tick" : won ? "win" : "lose");
  b.appendChild(el("h3", null, w === -1 ? "¡Empate!" : won ? "¡Ganaron!" : "Perdieron"));
  if (api.seats.length === 2 && w !== -1) b.firstChild.textContent = won ? "¡Ganaste!" : "Perdiste";
  b.appendChild(el("p", null, (d.over.forfeit ? "Se desconectó un jugador. " : d.over.golden ? "Por gol de oro. " : "") + "Azul " + d.sc[0] + " – " + d.sc[1] + " Rojo"));
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () {
  this.dead = true; cancelAnimationFrame(this.raf); clearInterval(this.iv);
  document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize);
  if (this.api.isHost) LIVE = null;
};
root.OnlineGames.register("cabezazo", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
