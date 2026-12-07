/* Cabezazo — fútbol de cabezones en tiempo real (1v1, 2v2 o 2v1). El host corre la física; los demás mandan sus controles. */
(function (root) {
"use strict";

/* ═════════ Física (pura, sin DOM) ═════════ */
var W = 1000, H = 560, GROUND = 500, GOAL_W = 62, BAR_Y = 318, BAR_H = 14, BALL_R = 17;
var HEAD_R = 31, FOOT_R = 17, SPEED = 340, JUMP_V = 660, G_P = 1650, G_B = 1250, DT = 1 / 60;
var KICK_T = 0.22, BALL_MAX = 1350;
/* cancha más ancha cuando juegan más (1v1 normal, 2v2 o 2v1 más larga) */
var SZ = 1; function setField(sz) { SZ = sz === 2 ? 2 : 1; W = SZ === 2 ? 1280 : 1000; }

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
  var self = this; setField(this.seats.length > 2 ? 2 : 1); this.sz = SZ; this.w = newWorld(this.seats.map(function (u, i) { return i % 2; }), this.api.opts);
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
  return { k: "s", sz: this.sz, n: this.n, ph: this.ph, tm: Math.ceil(this.left * 10), sc: w.score, gd: this.goldenOn, b: [r(w.ball.x), r(w.ball.y), Math.round(w.ball.rot * 100) / 100, r(w.ball.vx), r(w.ball.vy)],
    p: w.players.map(function (p) { return [r(p.x), r(p.y), p.kick > 0 ? 1 : 0, r(p.vx || 0), r(p.vy || 0)]; }), ev: w.ev, sco: this.scorer, own: !!this.own, st: this.scorerTeam, over: this.over, paused: this.paused, cnt: this.ph === "count" ? Math.ceil(this.phT) : 0 };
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
  var A = root.Aprende, self0 = this;
  // ¿soy la compu que anota lo que hace la gente? (una sola por partida, y solo si el rival es una persona)
  this.scribe = !!A && api.seats.filter(function (u) { return /^compu\d*$/.test(u); })[0] === api.me && api.seats.some(function (u, j) { return j % 2 !== self0.team && !/^compu\d*$/.test(u); });
  if (A && this.cfg.adapt) {                    // arranca acordándose de cómo le hacen los goles y desde dónde le pegan
    var ga = A.rate("cabezazo", "gol_alto", 0.5, 4), k = Math.min(1.5, A.seen("cabezazo", "gol_alto") / 6) * this.cfg.adapt;
    this.mem.altos = ga * k; this.mem.bajos = (1 - ga) * k; this.mem.rivLejos = 0.5 + (A.rate("cabezazo", "riv_lejos", 0.5, 4) - 0.5) * this.cfg.adapt;
  }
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
    if (this.mem.sc && d.sc[rv] > this.mem.sc[rv]) { this.log["-" + this.lastPlan] = (this.log["-" + this.lastPlan] || 0) + 1; var alto = this.mem.nearY < BAR_Y + 70; if (alto) this.mem.altos++; else this.mem.bajos++; if (this.scribe) root.Aprende.obs("cabezazo", "gol_alto", alto ? 1 : 0); } this.mem.sc = d.sc.slice(); }
  if (d.over && this.scribe && !this.flushed) { this.flushed = true; root.Aprende.flush("cabezazo"); }
  if (d.ph !== "play" || d.over || d.paused) { if (this.bits !== 0) { this.bits = 0; this.send(); } this.plan = null; return; }
  if (this.lag > 0) { this.lag--; return; } this.lag = c.lag;
  var dtv = pv ? Math.max(0.016, (t - pv.t) / 1000) : 0.033, vx = b[3] != null ? b[3] : pv ? (b[0] - pv.b[0]) / dtv : 0, vy = b[4] != null ? b[4] : pv ? (b[1] - pv.b[1]) / dtv : 0, mvx = me[3] != null ? me[3] : pv ? (me[0] - pv.me[0]) / dtv : 0;   // la velocidad viene exacta en el estado
  var dir = this.dir, ownGoal = dir === 1 ? 30 : W - 30, rivGoal = W - ownGoal;
  if (Math.abs(b[0] - ownGoal) < 170) this.mem.nearY = b[1];
  var path = predictBall(b[0], b[1], vx, vy, c.hor);
  // rival más cercano a la pelota y compañero
  var riv = null, rd = 1e9, mate = null, role = null;
  d.p.forEach(function (q, j) { if (j === self.i) return; if (j % 2 !== self.team) { var dd = Math.abs(q[0] - b[0]); if (dd < rd) { rd = dd; riv = q; } } else mate = q; });
  // principio básico: si el rival está quieto (se fue, está distraído o probando), la compu NO se queda esperando: va a buscar el gol, y eso no cuenta para aprender
  if (riv) { if (!this.rq || Math.abs(riv[0] - this.rq.x) > 4 || Math.abs(riv[1] - this.rq.y) > 4) this.rq = { x: riv[0], y: riv[1], t: t }; }
  var rivIdle = !!(riv && this.rq && t - this.rq.t > 1500);
  if (riv && !rivIdle) { var lej = Math.abs(riv[0] - rivGoal) > 330 ? 1 : 0; this.mem.rivLejos = this.mem.rivLejos * 0.995 + 0.005 * lej; if (this.scribe && t - (this.lejT || 0) > 3000) { this.lejT = t; root.Aprende.obs("cabezazo", "riv_lejos", lej); } }
  if (mate) { var mine = (me[0] - ownGoal) * dir, his = (mate[0] - ownGoal) * dir; role = (mine < his - 4 || (Math.abs(mine - his) <= 4 && this.i > d.p.indexOf(mate))) ? "atras" : "adelante"; }
  var s = { prog: (b[0] - ownGoal) * dir / (W - 60), closer: Math.abs(me[0] - b[0]) < rd - 30, ground: b[1] > GROUND - 80 && Math.abs(vy) < 300,
    high: path.slice(0, 36).some(function (q) { return q.y < 400 && q.y > 250; }), rivFront: riv && (riv[0] - me[0]) * dir > 0 && (riv[0] - b[0]) * dir > -10 && Math.abs(riv[0] - b[0]) < 190,
    rivNear: rd < 160, diff: d.sc ? d.sc[this.team] - d.sc[1 - this.team] : 0, left: (d.tm || 900) / 10, role: role };
  this.lastPlan = this.plan || this.lastPlan;
  if (rivIdle && s.role !== "atras") {                    // rival quieto: lo pasa por arriba si está en el medio, si no la lleva y define
    var inWay = riv && (riv[0] - b[0]) * dir > 0 && (rivGoal - riv[0]) * dir > -20, want = inWay && Math.abs(riv[0] - b[0]) < 260 ? "globo" : (rivGoal - b[0]) * dir < 330 ? "remate" : "conducir";
    if (this.plan !== want) { this.plan = want; this.planAt = t; } this.planT = t + 500; }
  else if (!this.plan || t > this.planT || (s.prog < 0.2 && vx * dir < -250 && this.plan !== "defensa" && Math.random() < 0.5)) this.choose(s, t);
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
      var blocked = false;
      for (var o = 0; o < out.length; o++) { var q2 = out[o];
        if (!blocked && o > 3) d.p.forEach(function (rq, j) { if (j % 2 !== self.team && Math.abs(q2.x - rq[0]) < 30 && q2.y > rq[1] - 96 && q2.y < GROUND) blocked = true; });   // el rival está en el camino
        if (blocked) break;
        if (q2.y > BAR_Y + BAR_H + 4) { if ((q2.x - rivGoal) * dir > -36) { gl = true; break; } if ((q2.x - ownGoal) * dir < 36) { own = true; break; } } }
      var endx = out[Math.min(out.length - 1, o)].x; val = gl ? 1 : own ? -1 : Math.max(-0.6, Math.min(0.8, ((endx - b[0]) * dir) / 700)); if (blocked && !gl) val = Math.min(val, 0.05);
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
  if (window.Hinchada) Hinchada.start();   // ruido de cancha de fondo
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.myTeam = this.my % 2; this.buf = []; this.last = null; this.ov = null; this.evSeen = 0; this.kc = 0; this.jc = 0; this.bits = 0; this.parts = []; this.shake = 0; this.dead = false;
  this.looks = api.seats.map(function (u) { var h = hash(u); return { skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 3) % HAIR.length], style: (h >>> 6) % 4, name: u }; });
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
  this.q = sinPlaca() ? 1 : 2; try { var qq = localStorage.getItem("cz_q"); if (qq != null) this.q = +qq; } catch (e) {}       // resolución: 2 alta, 1 media, 0 baja (se ajusta sola; los gráficos y efectos son siempre los mismos)
  this.resize = function () { var r = self.stage.getBoundingClientRect(), dpr = self.q === 2 ? Math.min(2, window.devicePixelRatio || 1) : self.q === 1 ? 1 : 0.7; self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.width * H / W * dpr); self.scale = self.cv.width / W; };
  window.addEventListener("resize", this.resize); this.resize();
  this.iv = setInterval(function () { self.sendInput(); }, 100);           // reenvío periódico por si se pierde un paquete
  var loop = function () { if (self.dead) return; self.raf = requestAnimationFrame(loop); try { self.draw(); } catch (e) { if (!self.drawErr) { self.drawErr = 1; console.error("[dibujo]", e); } } }; this.raf = requestAnimationFrame(loop);   // un error de dibujo nunca congela el juego
}
View.prototype.setBit = function (bit, on) { if (bit === 4 && on && !(this.bits & 4)) this.jc = (this.jc + 1) % 1000; var nb = on ? (this.bits | bit) : (this.bits & ~bit); if (nb !== this.bits) { this.bits = nb; this.sendInput(); } };
View.prototype.pause = function () { this.bits = 0; this.sendInput(); [].forEach.call(this.stage.querySelectorAll(".cz-b.on"), function (b) { b.classList.remove("on"); }); };
View.prototype.kickPress = function () { this.kc = (this.kc + 1) % 1000; this.sendInput(); };
View.prototype.sendInput = function () { if (this.my < 0) return; this.api.act({ k: "i", b: this.bits, kc: this.kc, jc: this.jc }, true); };
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var t = performance.now();
  if (this.last && d.n < this.last.n && !d.full) return;           // paquete viejo (canal sin orden)
  if (d.sz && (d.sz !== SZ || this.sz !== d.sz)) { setField(d.sz); this.sz = d.sz; this.stage.style.aspectRatio = W + "/" + H; this.bg = null; this.resize(); }
  this.buf.push({ t: t, s: d }); while (this.buf.length > 12) this.buf.shift();
  var prev = this.last; this.last = d; root.__czLast = d; this.events(d, prev);
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
function relato(self, d, e) {   // el relator (voces grabadas): gol, en contra, palo, arranque, gol de oro y final
  var H = window.Hinchada;
  if (H) { if (e[1] === "goal") H.gol(); else if (e[1] === "whistle" && d.over) H.fin(); }   // la hinchada estalla en cada gol y se apaga al final
  var L = window.Locutor; if (!L) return;
  if (e[1] === "goal") L.decir(d.own ? "encontra" : "gol", 3);
  else if (e[1] === "post") L.decir("palo", 1);
  else if (e[1] === "whistle") {
    if (d.over) L.decir(d.over.w === -1 ? "empate" : "final", 2);
    else if (d.gd && !self.dijoOro) { self.dijoOro = true; L.decir("oro", 2); }
    else if (!self.dijoInicio) { self.dijoInicio = true; L.decir("inicio", 2); }
  }
}
View.prototype.events = function (d, prev) {
  var api = this.api, self = this, rm = api.rm;
  (d.ev || []).forEach(function (e) {
    if (e[0] <= self.evSeen) return; self.evSeen = e[0];
    if (!prev) return;                                               // no repetir sonidos viejos al entrar
    relato(self, d, e);
    if (e[1] === "kick" || e[1] === "kickhard") api.sfx("hit"); else if (e[1] === "kickup") api.sfx("miss"); else if (e[1] === "head") api.sfx("place"); else if (e[1] === "bounce") api.sfx("tick"); else if (e[1] === "whistle") api.sfx("bell");
    else if (e[1] === "goal") { api.sfx(e[2] === self.myTeam ? "win" : "lose"); self.shake = rm ? 0 : 14; self.net = self.net || [0, 0]; self.net[e[2] === 0 ? 1 : 0] = 1; self.cheer = performance.now() / 1000 + 2.2; if (!rm) for (var i = 0; i < 70; i++) self.parts.push({ x: e[2] === 0 ? W - 120 : 120, y: 300, vx: (Math.random() - 0.5) * 700, vy: -Math.random() * 650 - 150, c: i % 3 ? TEAM[e[2]].c : "#fde047", life: 1.6 + Math.random() }); }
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
/* ── Estadio de noche: se dibuja una vez y se guarda (cielo, techo, reflectores, tribunas con hinchada, carteles y pasto) ── */
View.prototype.stadium = function (k) {
  var c = document.createElement("canvas"); c.width = Math.round(W * k); c.height = Math.round(H * k); var g = c.getContext("2d"); g.scale(k, k);
  var R = (function (s) { return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })(41);
  var sky = g.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, "#050b1f"); sky.addColorStop(0.6, "#0f1f45"); sky.addColorStop(1, "#1e3a6e"); g.fillStyle = sky; g.fillRect(0, 0, W, 320);
  for (var i = 0; i < 70; i++) { g.fillStyle = "rgba(255,255,255," + (0.2 + R() * 0.6) + ")"; g.fillRect(R() * W, R() * 110, 1.6, 1.6); }
  // techo
  g.fillStyle = "#0b1226"; g.beginPath(); g.moveTo(0, 70); g.lineTo(W, 70); g.lineTo(W, 96); g.lineTo(0, 96); g.fill();
  g.strokeStyle = "rgba(148,163,184,.35)"; g.lineWidth = 2; for (var x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x + 20, 96); g.stroke(); }
  // tribunas en tres bandejas, con hinchada de los dos colores
  var tiers = [[96, 172, "#1b2a4a"], [172, 252, "#22335a"], [252, 330, "#2a3d68"]];
  tiers.forEach(function (t, ti) { var gr = g.createLinearGradient(0, t[0], 0, t[1]); gr.addColorStop(0, t[2]); gr.addColorStop(1, "#111c36"); g.fillStyle = gr; g.fillRect(0, t[0], W, t[1] - t[0]);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, t[1] - 6, W, 6);
    for (var row = 0; row < 3; row++) for (var px = 6 + (row % 2) * 9; px < W; px += 18) { var y = t[0] + 14 + row * 22, left = px < W / 2, col = R() < 0.72 ? (left ? ["#3b82f6", "#1d4ed8", "#e2e8f0"] : ["#ef4444", "#b91c1c", "#e2e8f0"])[Math.floor(R() * 3)] : ["#fde047", "#a3a3a3", "#f97316"][Math.floor(R() * 3)];
      var sk = ["#f1c27d", "#c68642", "#8d5524", "#ffdbac"][Math.floor(R() * 4)], sh = 0.75 + ti * 0.1;
      g.fillStyle = col; g.beginPath(); g.ellipse(px, y + 9 * sh, 7 * sh, 7 * sh, 0, Math.PI, 0); g.fill(); g.fillStyle = sk; g.beginPath(); g.arc(px, y, 4.6 * sh, 0, 7); g.fill(); }
    // banderas
    for (var f = 0; f < 3; f++) { var fx = 80 + R() * (W - 160), fl = fx < W / 2; g.fillStyle = fl ? "#2563eb" : "#dc2626"; g.fillRect(fx, t[0] + 6, 34, 20); g.fillStyle = "#fff"; g.fillRect(fx, t[0] + 13, 34, 6); g.fillStyle = "#cbd5e1"; g.fillRect(fx - 2, t[0] + 4, 2, 40); } });
  // luz de los reflectores sobre las tribunas
  [[70, 40], [W - 70, 40]].forEach(function (L) { var rg = g.createRadialGradient(L[0], L[1], 10, L[0], L[1] + 200, 520); rg.addColorStop(0, "rgba(255,250,220,.35)"); rg.addColorStop(1, "rgba(255,250,220,0)"); g.fillStyle = rg; g.fillRect(0, 0, W, GROUND); });
  // torres de luz
  [70, W - 70].forEach(function (lx) { g.fillStyle = "#334155"; g.fillRect(lx - 3, 40, 6, 60); g.fillStyle = "#1e293b"; g.fillRect(lx - 34, 18, 68, 28);
    for (var q = 0; q < 8; q++) { var cx = lx - 28 + (q % 4) * 18.5, cy = 25 + Math.floor(q / 4) * 13; var lg = g.createRadialGradient(cx, cy, 0, cx, cy, 14); lg.addColorStop(0, "#fffbe8"); lg.addColorStop(0.3, "rgba(255,248,210,.9)"); lg.addColorStop(1, "rgba(255,248,210,0)"); g.fillStyle = lg; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.fill(); } });
  // fondo de la cancha (la mitad de atrás, con perspectiva) entre los carteles y el piso
  var fg = g.createLinearGradient(0, 356, 0, GROUND); fg.addColorStop(0, "#14532d"); fg.addColorStop(1, "#1d7a37"); g.fillStyle = fg; g.fillRect(0, 330, W, GROUND - 330);
  for (var sf = 0; sf < 14; sf++) if (sf % 2) { g.fillStyle = "rgba(255,255,255,.045)"; g.beginPath(); g.moveTo(W / 2 + (sf - 7) * 52, 356); g.lineTo(W / 2 + (sf - 6) * 52, 356); g.lineTo(W / 2 + (sf - 6) * 80, GROUND); g.lineTo(W / 2 + (sf - 7) * 80, GROUND); g.fill(); }
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 372); g.lineTo(W, 372); g.stroke();
  // pasto con franjas de corte, textura y líneas
  var gg = g.createLinearGradient(0, GROUND - 6, 0, H); gg.addColorStop(0, "#1f8a3a"); gg.addColorStop(1, "#14612a"); g.fillStyle = gg; g.fillRect(0, GROUND - 6, W, H - GROUND + 6);
  for (var sI = 0; sI < 12; sI++) if (sI % 2) { g.fillStyle = "rgba(255,255,255,.06)"; g.beginPath(); g.moveTo(sI * W / 12 - 10, GROUND - 6); g.lineTo((sI + 1) * W / 12 - 10, GROUND - 6); g.lineTo((sI + 1) * W / 12 + 14, H); g.lineTo(sI * W / 12 + 14, H); g.fill(); }
  for (i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)"; g.fillRect(R() * W, GROUND - 6 + R() * (H - GROUND + 6), 1.5, 3); }
  g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, GROUND + 4); g.lineTo(W, GROUND + 4); g.stroke();
  g.beginPath(); g.moveTo(W / 2, GROUND + 4); g.lineTo(W / 2 + 6, H); g.stroke(); g.beginPath(); g.ellipse(W / 2 + 3, GROUND + 30, 120, 18, 0, 0, 7); g.stroke();
  g.beginPath(); g.ellipse(0, GROUND + 26, 170, 22, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.ellipse(W, GROUND + 26, 170, 22, 0, Math.PI / 2, Math.PI * 1.5); g.stroke();
  // viñeta
  var vg = g.createRadialGradient(W / 2, H * 0.55, 200, W / 2, H * 0.55, 720); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return c;
};
View.prototype.goal = function (ctx, side, bulge) {
  var x0 = side ? W - GOAL_W : 0, inner = side ? W - GOAL_W : GOAL_W, back = side ? W : 0, t = performance.now() / 1000;
  // red con perspectiva (se infla cuando entra la pelota)
  ctx.save(); ctx.beginPath(); ctx.rect(x0, BAR_Y, GOAL_W, GROUND - BAR_Y); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x0, BAR_Y, GOAL_W, GROUND - BAR_Y);
  ctx.strokeStyle = "rgba(255,255,255,.42)"; ctx.lineWidth = 1;
  for (var yy = BAR_Y; yy <= GROUND; yy += 11) { var bo = Math.sin((yy - BAR_Y) / (GROUND - BAR_Y) * Math.PI) * bulge * 14 * (side ? 1 : -1); ctx.beginPath(); ctx.moveTo(inner, yy); ctx.quadraticCurveTo((inner + back) / 2 + bo, yy + 4, back, yy + 9); ctx.stroke(); }
  for (var xx = 0; xx <= GOAL_W; xx += 10) { var X = side ? x0 + xx : x0 + xx; ctx.beginPath(); ctx.moveTo(X, BAR_Y); ctx.lineTo(X + (side ? 1 : -1) * bulge * 8, GROUND); ctx.stroke(); }
  ctx.restore();
  // palos con volumen
  var pg = ctx.createLinearGradient(0, BAR_Y, 0, BAR_Y + BAR_H); pg.addColorStop(0, "#ffffff"); pg.addColorStop(1, "#cbd5e1"); ctx.fillStyle = pg; ctx.fillRect(x0, BAR_Y, GOAL_W, BAR_H);
  var vx = side ? W - GOAL_W : GOAL_W - 8, vg = ctx.createLinearGradient(vx, 0, vx + 8, 0); vg.addColorStop(0, "#ffffff"); vg.addColorStop(1, "#94a3b8"); ctx.fillStyle = vg; ctx.fillRect(vx, BAR_Y, 8, GROUND - BAR_Y + 4);
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(x0, BAR_Y + BAR_H, GOAL_W, 3);
};
/* ¿la compu no tiene placa de video? (el navegador dibuja con el procesador) */
function sinPlaca() {
  try { var c = document.createElement("canvas"), g = c.getContext("webgl") || c.getContext("experimental-webgl"); if (!g) return true;
    var x = g.getExtension("WEBGL_debug_renderer_info"), r = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ""; var lose = g.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(r || ""); } catch (e) { return false; }
}
/* si la compu no da abasto, baja la calidad sola (menos resolución y menos efectos) y lo recuerda para la próxima */
View.prototype.perf = function () {
  var t = performance.now(), dt = this.lt ? t - this.lt : 16; this.lt = t; if (dt > 250 || document.hidden) return;   // pestaña escondida o pausa larga: no cuenta
  this.ema = this.ema ? this.ema * 0.95 + dt * 0.05 : dt; this.nf = (this.nf || 0) + 1;
  if (this.nf > 90 && this.ema > 24 && this.q > 0) { this.q--; this.nf = 0; this.ema = 16; this.bg = null; try { localStorage.setItem("cz_q", String(this.q)); } catch (e) {} this.resize(); }
  else if (this.nf > 600 && this.ema < 14 && this.q < 2) { this.nf = 0; try { localStorage.removeItem("cz_q"); } catch (e) {} }   // anda sobrada: la próxima arranca en alta
};
View.prototype.draw = function () {
  var ctx = this.ctx, sc = this.scale || 1, st = this.state(), self = this; if (!ctx) return; this.perf();
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  if (this.shake > 0) { ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); this.shake *= 0.88; if (this.shake < 0.5) this.shake = 0; }
  if (!this.bg || this.bgK !== sc) { this.bgK = sc; this.bg = this.stadium(Math.min(2, sc * (window.devicePixelRatio > 1 ? 1 : 1))); }
  var now = performance.now() / 1000, cheer = this.cheer && now < this.cheer ? Math.abs(Math.sin(now * 14)) * 5 : 0;
  ctx.drawImage(this.bg, 0, -cheer * 0.6, W, H);                                    // en el gol la tribuna salta
  // carteles LED que pasan
  var ledY = 330; ctx.fillStyle = "#020617"; ctx.fillRect(0, ledY, W, 26); ctx.save(); ctx.beginPath(); ctx.rect(0, ledY, W, 26); ctx.clip();
  var off = (now * 70) % 640; ctx.font = "900 16px Arial,sans-serif"; ctx.textBaseline = "middle";
  for (var lx = -off; lx < W + 640; lx += 640) { ctx.fillStyle = "#38bdf8"; ctx.fillText("JUEGOS SORT", lx + 20, ledY + 13); ctx.fillStyle = "#fde047"; ctx.fillText("★ CABEZAZO ★", lx + 200, ledY + 13); ctx.fillStyle = "#f472b6"; ctx.fillText("¡JUGÁ CON TUS AMIGOS!", lx + 390, ledY + 13); }
  ctx.restore(); ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(0, ledY, W, 2);
  var bulge = this.net || [0, 0];
  if ((bulge[0] || 0) < 0.02 && (bulge[1] || 0) < 0.02) {              // arcos quietos: se dibujan una vez y se reusan
    if (!this.gc || this.gcK !== sc + ":" + W) { this.gcK = sc + ":" + W; var gcv = document.createElement("canvas"); gcv.width = Math.ceil(W * sc); gcv.height = Math.ceil(H * sc); var gx = gcv.getContext("2d"); gx.scale(sc, sc); this.goal(gx, 0, 0); this.goal(gx, 1, 0); this.gc = gcv; }
    ctx.drawImage(this.gc, 0, 0, W, H);
  } else { this.goal(ctx, 0, bulge[0] || 0); this.goal(ctx, 1, bulge[1] || 0); } if (this.net) this.net = this.net.map(function (v) { return v * 0.93; });
  if (st) {
    this.pvx = this.pvx || []; st.p.forEach(function (p, i) { var px = self.pvx[i]; self.pvx[i] = { x: p[0], v: px ? (p[0] - px.x) * 60 * 0.3 + px.v * 0.7 : 0 }; self.player(ctx, p, i, st.b, self.pvx[i].v); });
    // pelota con estela, sombra y giro
    var b = st.b, bx = b[0], by = b[1]; this.trail = this.trail || []; this.trail.push([bx, by]); if (this.trail.length > 8) this.trail.shift();
    var tl = this.trail, spd = tl.length > 1 ? Math.hypot(bx - tl[tl.length - 2][0], by - tl[tl.length - 2][1]) : 0;
    if (spd > 9 && !this.api.rm) for (var q = 0; q < tl.length - 1; q++) { ctx.fillStyle = "rgba(255,255,255," + (q / tl.length * 0.28) + ")"; ctx.beginPath(); ctx.arc(tl[q][0], tl[q][1], BALL_R * (0.5 + q / tl.length * 0.5), 0, 7); ctx.fill(); }
    var hgt = GROUND - by; ctx.fillStyle = "rgba(0,0,0," + Math.max(0.08, 0.3 - hgt / 1200) + ")"; ctx.beginPath(); ctx.ellipse(bx, GROUND + 4, BALL_R * Math.max(0.35, 1 - hgt / 520), 5, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(b[2]);
    if (BALL_IMG.complete && BALL_IMG.naturalWidth) ctx.drawImage(BALL_IMG, -BALL_R - 1, -BALL_R - 1, BALL_R * 2 + 2, BALL_R * 2 + 2);
    else { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111827"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore(); var bl = ctx.createRadialGradient(bx - 6, by - 7, 1, bx, by, BALL_R); bl.addColorStop(0, "rgba(255,255,255,.45)"); bl.addColorStop(0.5, "rgba(255,255,255,0)"); bl.addColorStop(1, "rgba(0,0,0,.25)"); ctx.fillStyle = bl; ctx.beginPath(); ctx.arc(bx, by, BALL_R, 0, 7); ctx.fill();
  }
  // partículas (pasto, papelitos)
  ctx.save(); this.parts = this.parts.filter(function (q) { q.life -= 1 / 60; q.vy += 900 / 60; q.x += q.vx / 60; q.y += q.vy / 60; ctx.fillStyle = q.c; ctx.globalAlpha = Math.max(0, Math.min(1, q.life)); ctx.translate(q.x, q.y); ctx.rotate(q.life * 9); ctx.fillRect(-4, -2.5, 8, 5); ctx.setTransform(sc, 0, 0, sc, 0, 0); return q.life > 0; }); ctx.restore();
  // marcador estilo transmisión de TV
  var d = this.last; ctx.setTransform(sc, 0, 0, sc, 0, 0);
  if (d) {
    var t = Math.max(0, d.tm) / 10, mm = Math.floor(t / 60), ss = Math.floor(t % 60), clock = d.gd ? "ORO" : mm + ":" + (ss < 10 ? "0" : "") + ss;
    var x0 = 18, y0 = 16; ctx.fillStyle = "rgba(2,6,23,.88)"; roundRect(ctx, x0, y0, 300, 40, 8); ctx.fill();
    [[0, x0 + 8], [1, x0 + 152]].forEach(function (z) { ctx.fillStyle = TEAM[z[0]].c; roundRect(ctx, z[1], y0 + 8, 8, 24, 3); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "800 15px Arial,sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(TEAM[z[0]].n.toUpperCase().slice(0, 4), z[1] + 14, y0 + 20); ctx.font = "900 22px Arial,sans-serif"; ctx.fillText(String(d.sc[z[0]]), z[1] + 70, y0 + 21); });
    ctx.fillStyle = d.gd ? "#fde047" : (t <= 10 && d.ph === "play" ? "#fca5a5" : "#e2e8f0"); ctx.fillRect(x0 + 238, y0 + 6, 1, 28); ctx.font = "800 18px Arial,sans-serif"; ctx.textAlign = "center"; ctx.fillText(clock, x0 + 270, y0 + 21);
  }
};
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function shadeC(hex, k) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, f = function (c) { return Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)))); }; return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")"; }
View.prototype.player = function (ctx, p, i, ball, vx) {
  var L = this.looks[i], team = i % 2, dir = team === 0 ? 1 : -1, x = p[0], y = p[1], kick = p[2], hx = x, hy = y - 60, T = TEAM[team], air = y < GROUND - 2, t = performance.now() / 1000;
  var run = !air && Math.abs(vx || 0) > 40, ph = x / 13, sw = run ? Math.sin(ph) : 0, bob = run ? Math.abs(Math.cos(ph)) * 2.5 : 0;
  ctx.save();
  var hgt = GROUND - y; ctx.fillStyle = "rgba(0,0,0," + Math.max(0.1, 0.3 - hgt / 900) + ")"; ctx.beginPath(); ctx.ellipse(x, GROUND + 4, 28 * Math.max(0.45, 1 - hgt / 420), 6, 0, 0, 7); ctx.fill();
  hy -= bob; var by = y - bob;
  // pierna de atrás y pierna que patea (con botín)
  var leg = function (fx, fy, col, front) { ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x + (front ? 4 : -4) * dir, by - 16); ctx.lineTo(fx, fy - 4); ctx.stroke();
    ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(fx - (fx - x) * 0.25, fy - 8); ctx.lineTo(fx, fy - 3); ctx.stroke();
    ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.ellipse(fx + dir * 5, fy + 1, 11, 6.5, kick && front ? -dir * 0.5 : 0, 0, 7); ctx.fill(); ctx.fillStyle = "#e2e8f0"; ctx.fillRect(fx + dir * 2 - 3, fy + 5, 6, 2); };
  leg(x - dir * (6 + sw * 9), by - (air ? 8 : 2) + (run ? Math.max(0, -sw) * 4 : 0), shadeC(T.d, -0.1), false);
  var fx = x + dir * (kick ? 32 : 8 + sw * 9), fy = by - (kick ? 22 : air ? 10 : 2 + Math.max(0, sw) * 4); leg(fx, fy, T.d, true);
  // short y camiseta con sombra, cuello y número
  ctx.fillStyle = "#0f172a"; roundRect(ctx, x - 15, by - 24, 30, 12, 4); ctx.fill();
  var jg = ctx.createLinearGradient(x - 16, 0, x + 16, 0); jg.addColorStop(0, shadeC(T.c, 0.18)); jg.addColorStop(0.6, T.c); jg.addColorStop(1, shadeC(T.c, -0.3)); ctx.fillStyle = jg; roundRect(ctx, x - 17, by - 42, 34, 22, 9); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(x - 17, by - 34, 34, 3);
  ctx.fillStyle = "#fff"; ctx.font = "900 12px Arial,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), x - dir * 2, by - 26);
  // brazo
  ctx.strokeStyle = L.skin; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x - dir * 10, by - 38); ctx.lineTo(x - dir * (16 + sw * 6), by - (air ? 52 : 28)); ctx.stroke();
  // cabeza con volumen
  var hg = ctx.createRadialGradient(hx - dir * 8, hy - 12, 4, hx, hy, HEAD_R + 2); hg.addColorStop(0, shadeC(L.skin, 0.25)); hg.addColorStop(0.7, L.skin); hg.addColorStop(1, shadeC(L.skin, -0.25));
  ctx.fillStyle = hg; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, HEAD_R, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shadeC(L.skin, -0.15); ctx.beginPath(); ctx.ellipse(hx - dir * 26, hy + 2, 6, 9, 0, 0, 7); ctx.fill();       // oreja
  ctx.fillStyle = L.hair; ctx.beginPath();
  if (L.style === 0) { ctx.arc(hx, hy - 4, HEAD_R + 1, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); }
  else if (L.style === 1) { for (var k = -3; k <= 3; k++) { ctx.moveTo(hx + k * 8 - 5, hy - 22); ctx.lineTo(hx + k * 8 - dir * 3, hy - 41); ctx.lineTo(hx + k * 8 + 5, hy - 22); } ctx.fill(); ctx.beginPath(); ctx.arc(hx, hy - 6, HEAD_R, Math.PI * 1.1, Math.PI * 1.9); ctx.fill(); }
  else if (L.style === 2) { ctx.arc(hx, hy - 10, HEAD_R - 2, Math.PI, 0); ctx.fill(); ctx.beginPath(); ctx.arc(hx - dir * 22, hy - 4 + Math.sin(t * 6) * (run ? 2 : 0), 12, 0, 7); ctx.fill(); }
  else { ctx.arc(hx, hy - 2, HEAD_R + 4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.beginPath(); ctx.arc(hx - dir * 26, hy + 8, 11, 0, 7); ctx.fill(); }
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.ellipse(hx - dir * 6, hy - 22, 12, 5, -dir * 0.3, 0, 7); ctx.fill();   // brillo del pelo
  // ojo que sigue la pelota, ceja y boca
  var ex = hx + dir * 12, ey = hy - 3, ang = Math.atan2(ball[1] - ey, ball[0] - ex);
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(ex, ey, 9, 10.5, 0, 0, 7); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = "#1e293b"; ctx.beginPath(); ctx.arc(ex + Math.cos(ang) * 4, ey + Math.sin(ang) * 4.5, 4.6, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex + Math.cos(ang) * 4 - 1.5, ey + Math.sin(ang) * 4.5 - 1.5, 1.4, 0, 7); ctx.fill();
  ctx.strokeStyle = shadeC(L.hair, 0.05); ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ex - 9, ey - 14 + (kick ? 2 : 0)); ctx.lineTo(ex + 8, ey - 17 + (kick ? 5 : 0)); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(hx + dir * 10, hy + 15, 7, kick ? 0 : 0.2, kick ? Math.PI : Math.PI - 0.2); if (kick) { ctx.fillStyle = "#7f1d1d"; ctx.fill(); } else ctx.stroke();
  // nombre
  ctx.font = "800 14px Arial,sans-serif"; ctx.textAlign = "center"; var nm = window.nombreVisible ? window.nombreVisible(L.name) : "@" + L.name, tw = ctx.measureText(nm).width + 14;
  ctx.fillStyle = i === this.my ? "rgba(253,224,71,.95)" : "rgba(2,6,23,.7)"; roundRect(ctx, hx - tw / 2, hy - HEAD_R - 36, tw, 22, 11); ctx.fill();
  ctx.fillStyle = i === this.my ? "#1c1917" : "#fff"; ctx.fillText(nm, hx, hy - HEAD_R - 25);
  if (i === this.my) { ctx.fillStyle = "rgba(253,224,71,.95)"; ctx.beginPath(); ctx.moveTo(hx - 6, hy - HEAD_R - 14); ctx.lineTo(hx + 6, hy - HEAD_R - 14); ctx.lineTo(hx, hy - HEAD_R - 7); ctx.fill(); }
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
View.prototype.destroy = function () { if (window.Hinchada) Hinchada.stop();
  this.dead = true; cancelAnimationFrame(this.raf); clearInterval(this.iv);
  document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize);
  if (this.api.isHost) LIVE = null;
};
root.OnlineGames.register("cabezazo", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
