/* Pelotazo — fútbol de chapitas visto desde arriba (estilo Haxball). 1v1, 2v2 o 3v3, con compus para completar.
   El host corre la física; los demás mandan sus controles. Las compus las maneja el host. */
(function (root) {
"use strict";

/* ═════════ Física (pura, sin DOM) — la de Haxball: discos, misma aceleración, rozamiento y patada ═════════
   Estadio "clásico": líneas a ±370 × ±170 del centro, arcos de 128 de ancho, círculo central de 75. */
var W = 840, H = 400, CX = 420, MY = 200, FX0 = 50, FX1 = 790, FY0 = 30, FY1 = 370;
var GY0 = MY - 64, GY1 = MY + 64, GD = 30, POST_R = 8, PR = 15, BR = 10, DT = 1 / 60;
var ACC = 0.1, ACC_K = 0.07, DAMP_P = 0.96, DAMP_B = 0.99, KICK = 5, REACH = PR + BR + 4, CENTER_R = 75;
var B_P = 0.5, B_B = 0.5, B_WALL = 1, B_POST = 0.5, B_NET = 0.1;      // coeficientes de rebote (se multiplican de a dos, como en Haxball)
var POSTS = [[FX0, GY0], [FX0, GY1], [FX1, GY0], [FX1, GY1]];
var NICKS = ["Rulo", "Pocha", "Tano", "Mecha", "Chelo", "Pipa", "Toto", "Luli"];

function rnd() { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] / 4294967296; } return Math.random(); }
function newWorld(teams) {
  var w = { t: 0, ball: { x: CX, y: MY, vx: 0, vy: 0, spin: 0, rot: 0 }, players: [], score: [0, 0], ev: [], evId: 0, lastTouch: -1, ko: 0, koFree: true };
  teams.forEach(function (tm) { w.players.push({ team: tm, x: 0, y: 0, vx: 0, vy: 0, inp: 0, kc: 0, kcSeen: 0, armed: false, charge: 0, kickCd: 0, kickFx: 0, acc: 1 }); });
  resetPositions(w, 0); return w;
}
function resetPositions(w, koTeam) {                     // como en Haxball: cada equipo en su mitad, en fila frente a su arco
  var cnt = [0, 0], tot = [0, 0];
  w.players.forEach(function (p) { tot[p.team]++; });
  w.players.forEach(function (p) {
    var k = cnt[p.team]++, n = tot[p.team], side = p.team === 0 ? -1 : 1;
    var lane = n === 1 ? 0 : (k - (n - 1) / 2) * (n === 2 ? 110 : 95), depth = n === 1 ? 170 : k === 0 ? 120 : 210;
    p.x = CX + side * depth; p.y = MY + lane; p.vx = p.vy = 0; p.armed = false; p.kickCd = 0;
  });
  w.ball.x = CX; w.ball.y = MY; w.ball.vx = w.ball.vy = 0; w.ko = koTeam; w.koFree = false;
}
function pushEv(w, type, a) { w.evId++; w.ev.push([w.evId, type, a == null ? -1 : a]); if (w.ev.length > 10) w.ev.shift(); }
function collide(a, b, ra, rb, ima, imb, e) {      // dos discos; ima/imb = 1/masa (0 = fijo). Devuelve la fuerza del choque
  var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), min = ra + rb;
  if (d >= min || d === 0) return 0;
  var nx = dx / d, ny = dy / d, pen = min - d, s = ima + imb; if (!s) return 0;
  a.x -= nx * pen * ima / s; a.y -= ny * pen * ima / s; b.x += nx * pen * imb / s; b.y += ny * pen * imb / s;
  var rvx = (b.vx || 0) - (a.vx || 0), rvy = (b.vy || 0) - (a.vy || 0), vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0.001;
  var j = -(1 + e) * vn / s; if (ima) { a.vx -= j * ima * nx; a.vy -= j * ima * ny; } if (imb) { b.vx += j * imb * nx; b.vy += j * imb * ny; }
  return -vn;
}
function inMouth(y) { return y > GY0 && y < GY1; }
/* patada de Haxball: la pelota recibe un empujón fijo en la dirección jugador → pelota */
function kickImpulse(p, b) { var dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1; return { vx: dx / d * KICK, vy: dy / d * KICK, spin: 0, pw: KICK }; }
function step(w, ph) {
  var b = w.ball, ps = w.players, i, j, p;
  w.t += DT;
  for (i = 0; i < ps.length; i++) {
    p = ps[i]; var inp = p.inp, ax = ((inp & 2) ? 1 : 0) - ((inp & 1) ? 1 : 0), ay = ((inp & 8) ? 1 : 0) - ((inp & 4) ? 1 : 0), holding = !!(inp & 16);
    if (ax && ay) { ax *= 0.7071; ay *= 0.7071; }
    // apretar patear "arma" la patada: sale una sola vez, al tocar la pelota, hasta que soltás y volvés a apretar
    if (p.kc !== p.kcSeen) { p.kcSeen = p.kc; p.armed = true; p.tap = 0.12; }
    if (!holding && !(p.tap > 0)) p.armed = false;
    var kicking = p.armed, acc = (kicking ? ACC_K : ACC) * (p.acc || 1);
    p.vx = (p.vx + ax * acc) * DAMP_P; p.vy = (p.vy + ay * acc) * DAMP_P; p.x += p.vx; p.y += p.vy;
    if (p.tap > 0) p.tap -= DT; if (p.kickCd > 0) p.kickCd -= DT; if (p.kickFx > 0) p.kickFx -= DT;
    p.charge = kicking ? 1 : 0;
    // los jugadores pueden salir de las líneas pero no del estadio ni meterse en el arco
    if (p.x < PR) { p.x = PR; p.vx = 0; } if (p.x > W - PR) { p.x = W - PR; p.vx = 0; } if (p.y < PR) { p.y = PR; p.vy = 0; } if (p.y > H - PR) { p.y = H - PR; p.vy = 0; }
    if (p.x < FX0 && p.y > GY0 && p.y < GY1) { p.x = FX0; p.vx = Math.max(0, p.vx); }
    if (p.x > FX1 && p.y > GY0 && p.y < GY1) { p.x = FX1; p.vx = Math.min(0, p.vx); }
    // saque: hasta que alguien toque, cada uno en su mitad y el rival afuera del círculo
    if (ph === "play" && !w.koFree) {
      if (p.team === 0) p.x = Math.min(p.x, CX - (p.team === w.ko ? 0 : PR)); else p.x = Math.max(p.x, CX + (p.team === w.ko ? 0 : PR));
      if (p.team !== w.ko) { var cx = p.x - CX, cy = p.y - MY, cd = Math.sqrt(cx * cx + cy * cy) || 1; if (cd < CENTER_R + PR) { p.x = CX + cx / cd * (CENTER_R + PR); p.y = MY + cy / cd * (CENTER_R + PR); } }
    }
    if (ph === "count") { p.vx *= 0.5; p.vy *= 0.5; }
  }
  for (i = 0; i < ps.length; i++) for (j = i + 1; j < ps.length; j++) collide(ps[i], ps[j], PR, PR, 0.5, 0.5, B_P * B_P);
  // pelota
  b.vx *= DAMP_B; b.vy *= DAMP_B; b.x += b.vx; b.y += b.vy;
  var e = B_B * B_WALL, hard = Math.sqrt(b.vx * b.vx + b.vy * b.vy) > 3;
  if (b.y - BR < FY0) { b.y = FY0 + BR; b.vy = Math.abs(b.vy) * e; if (hard) pushEv(w, "wall"); }
  if (b.y + BR > FY1) { b.y = FY1 - BR; b.vy = -Math.abs(b.vy) * e; if (hard) pushEv(w, "wall"); }
  if (b.x - BR < FX0 && b.x > FX0 - BR && !inMouth(b.y)) { b.x = FX0 + BR; b.vx = Math.abs(b.vx) * e; if (hard) pushEv(w, "wall"); }
  if (b.x + BR > FX1 && b.x < FX1 + BR && !inMouth(b.y)) { b.x = FX1 - BR; b.vx = -Math.abs(b.vx) * e; if (hard) pushEv(w, "wall"); }
  // adentro del arco: la red casi no rebota
  var en = B_B * B_NET;
  if (b.x < FX0) { if (b.x - BR < FX0 - GD) { b.x = FX0 - GD + BR; b.vx = Math.abs(b.vx) * en; } if (b.y - BR < GY0) { b.y = GY0 + BR; b.vy = Math.abs(b.vy) * en; } if (b.y + BR > GY1) { b.y = GY1 - BR; b.vy = -Math.abs(b.vy) * en; } }
  if (b.x > FX1) { if (b.x + BR > FX1 + GD) { b.x = FX1 + GD - BR; b.vx = -Math.abs(b.vx) * en; } if (b.y - BR < GY0) { b.y = GY0 + BR; b.vy = Math.abs(b.vy) * en; } if (b.y + BR > GY1) { b.y = GY1 - BR; b.vy = -Math.abs(b.vy) * en; } }
  POSTS.forEach(function (q) { var f = collide({ x: q[0], y: q[1], vx: 0, vy: 0 }, b, POST_R, BR, 0, 1, B_POST * B_B); if (f > 2) pushEv(w, "post"); ps.forEach(function (pl) { collide({ x: q[0], y: q[1], vx: 0, vy: 0 }, pl, POST_R, PR, 0, 1, B_POST * B_P); }); });
  // jugadores contra la pelota, y patadas
  var off = Math.floor(rnd() * ps.length);
  for (j = 0; j < ps.length; j++) {
    i = (j + off) % ps.length; p = ps[i];
    var hit = collide(p, b, PR, BR, 0.5, 1, B_P * B_B); if (hit) touch(w, i);
    var dx = b.x - p.x, dy = b.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
    if (p.armed && d < REACH) {
      var k = kickImpulse(p, b); b.vx += k.vx; b.vy += k.vy; p.armed = false; p.tap = 0; p.kickFx = 0.25;
      touch(w, i); pushEv(w, "kick", i);
    }
  }
  var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp > 22) { b.vx *= 22 / sp; b.vy *= 22 / sp; }
  if (b.x + BR < FX0 && inMouth(b.y)) return 1;                  // la pelota entera pasó la línea
  if (b.x - BR > FX1 && inMouth(b.y)) return 0;
  return -1;
}
function touch(w, i) { w.lastTouch = i; if (!w.koFree) { w.koFree = true; } }
var core = { W: W, H: H, FX0: FX0, FX1: FX1, FY0: FY0, FY1: FY1, MY: MY, GY0: GY0, GY1: GY1, PR: PR, BR: BR, REACH: REACH, newWorld: newWorld, step: step, resetPositions: resetPositions, kickImpulse: kickImpulse };

/* ═════════ Compus (las maneja el host) ═════════
   Cada una tiene su forma de jugar: más gambeteadora, más de pase, más de quedarse atrás.
   Eligen a dónde patear mirando al arquero rival, se ofrecen para el pase y cuidan el arco cuando hace falta. */
var CPU_CFG = {
  facil: { every: 7, noise: 0.28, acc: 0.82, pred: 0.2, power: 0.25, aimErr: 70, reach: 0.8 },
  normal: { every: 4, noise: 0.12, acc: 0.93, pred: 0.6, power: 0.6, aimErr: 34, reach: 1 },
  dificil: { every: 2, noise: 0.04, acc: 1, pred: 1, power: 0.95, aimErr: 14, reach: 1 }
};
function Cpu(idx, team, dif) {
  var R = Math.random; this.i = idx; this.team = team; this.c = CPU_CFG[dif] || CPU_CFG.normal; this.tick = 0; this.inp = 0; this.kc = 0; this.hold = 0;
  this.pers = { pase: 0.3 + R() * 0.7, gambeta: 0.3 + R() * 0.7, atras: R(), efecto: R() };
  this.aimY = MY; this.aimT = 0;
}
Cpu.prototype.think = function (w) {
  var c = this.c, me = w.players[this.i], b = w.ball, self = this; if (++this.tick % c.every) return;
  var dir = this.team === 0 ? 1 : -1, oppGoalX = this.team === 0 ? FX1 : FX0, ownGoalX = this.team === 0 ? FX0 : FX1;
  // dónde va a estar la pelota en un ratito
  var look = 18 * c.pred, bx = b.x + b.vx * look * 0.8, by = b.y + b.vy * look * 0.8;
  bx = Math.max(FX0 - 20, Math.min(FX1 + 20, bx)); by = Math.max(FY0 + BR, Math.min(FY1 - BR, by));
  var mates = [], opps = [], dMe = Math.hypot(me.x - bx, me.y - by), closer = 0;
  w.players.forEach(function (p, j) { if (j === self.i) return; var dd = Math.hypot(p.x - bx, p.y - by); if (p.team === self.team) { mates.push({ p: p, j: j, d: dd }); if (dd < dMe - 10) closer++; } else opps.push({ p: p, j: j, d: dd }); });
  var role = closer === 0 ? "pelota" : (closer === 1 && mates.length >= 2) || (mates.length === 1 && this.pers.atras < 0.5) ? "apoyo" : "atras";
  if (!w.koFree && w.ko !== this.team) role = "espera";
  var tx, ty, kick = false, charge = false;
  if (role === "pelota") {
    // a dónde la quiero mandar: al palo más lejos del arquero rival, o a un compañero libre
    var keeper = null, kd = 1e9; opps.forEach(function (o) { var dd = Math.abs(o.p.x - oppGoalX); if (dd < kd) { kd = dd; keeper = o.p; } });
    if (w.t > this.aimT) { this.aimT = w.t + 0.6 + Math.random() * 0.6; var top = GY0 + 22, bot = GY1 - 22; this.aimY = keeper && kd < 160 ? (keeper.y > MY ? top : bot) : top + Math.random() * (bot - top); this.aimY += (Math.random() - 0.5) * c.aimErr; }
    var ax = oppGoalX + dir * 20, ay = this.aimY, distGoal = Math.abs(oppGoalX - b.x);
    var lane = opps.some(function (o) { var t = ((o.p.x - b.x) * (ax - b.x) + (o.p.y - b.y) * (ay - b.y)) / (Math.pow(ax - b.x, 2) + Math.pow(ay - b.y, 2)); if (t < 0.05 || t > 0.95) return false; var px = b.x + (ax - b.x) * t, py = b.y + (ay - b.y) * t; return Math.hypot(o.p.x - px, o.p.y - py) < PR + BR + 6; });
    if (lane && mates.length && Math.random() < this.pers.pase) {                 // pase al compañero que esté más adelantado y libre
      var best = null; mates.forEach(function (m) { var adv = (m.p.x - b.x) * dir; var free = opps.every(function (o) { return Math.hypot(o.p.x - m.p.x, o.p.y - m.p.y) > 70; }); var sc = adv + (free ? 120 : 0); if (!best || sc > best.sc) best = { sc: sc, m: m }; });
      if (best && best.sc > 20) { ax = best.m.p.x + best.m.p.vx * 12 + dir * 30; ay = best.m.p.y + best.m.p.vy * 12; }
    }
    // pelota contra la pared o en el córner: primero sacarla para el medio
    var nearWall = Math.min(by - FY0, FY1 - by) < 34 || (Math.min(bx - FX0, FX1 - bx) < 34 && !inMouth(by));
    if (nearWall) { ax = CX + dir * 120; ay = MY + (by < MY ? 50 : -50); }
    // anti-trabe: si la pelota no se mueve hace rato, me corro y entro por otro lado
    if (Math.hypot(b.x - (this.lbx || 0), b.y - (this.lby || 0)) > 3) { this.lbx = b.x; this.lby = b.y; this.stillT = w.t; }
    if (w.t - (this.stillT || w.t) > 1.2) { this.sideT = w.t + 0.5; this.side = Math.random() < 0.5 ? 1 : -1; this.stillT = w.t; }
    var dx = ax - bx, dy = ay - by, dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    var px = bx - dx * (PR + BR + 4), py = by - dy * (PR + BR + 4);              // detrás de la pelota mirando al objetivo
    var mx = bx - me.x, my2 = by - me.y, md = Math.hypot(mx, my2) || 1, align = (mx * dx + my2 * dy) / md;
    if (align > 0.82 && md < REACH + 30) {                                       // bien parado: empujo o pateo
      tx = bx + dx * 30; ty = by + dy * 30;
      var shoot = distGoal < 300 || lane && Math.random() < 0.6 || Math.abs(ownGoalX - b.x) < 200;
      if (shoot || md < REACH && Math.random() > this.pers.gambeta) { kick = true; charge = distGoal > 200 && Math.random() < c.power; }
    } else if ((me.x - bx) * dir > -8 && Math.abs(me.y - by) < PR + BR + 8) {   // estoy del lado equivocado: la rodeo
      tx = bx - dir * 40; ty = by + (me.y > by ? 1 : -1) * (PR + BR + 26);
    } else { tx = px; ty = py; }
    if (Math.abs(ownGoalX - b.x) < 150 && md < REACH + 6) kick = true;          // cerca de mi arco: la revoleo
    if (this.sideT > w.t) { tx = me.x - dy * this.side * 60 - dx * 30; ty = me.y + dx * this.side * 60 - dy * 30; kick = md < REACH; }   // me abro para volver a entrar
  } else if (role === "apoyo") {
    // me ofrezco adelante, en el costado opuesto a la pelota
    tx = Math.max(FX0 + 50, Math.min(FX1 - 50, b.x + dir * 150)); ty = b.y > MY ? MY - 85 : MY + 85;
    if (Math.abs(ownGoalX - b.x) < 230) { tx = ownGoalX + dir * 130; ty = MY + (b.y - MY) * 0.5; }
  } else if (role === "atras") {
    // cuido el arco: me paro entre la pelota y el medio del arco
    var gx = ownGoalX + dir * 28, gy = MY, vx2 = bx - gx, vy2 = by - gy, vl = Math.hypot(vx2, vy2) || 1, dd2 = Math.min(90, vl * 0.35);
    tx = gx + vx2 / vl * dd2; ty = gy + vy2 / vl * dd2; ty = Math.max(GY0 - 10, Math.min(GY1 + 10, ty));
    if (Math.hypot(me.x - b.x, me.y - b.y) < REACH + 4 && (b.x - me.x) * dir > 0) kick = true;
  } else { tx = CX - dir * 110; ty = MY + (this.i % 2 ? 50 : -50); }
  // error humano
  tx += (Math.random() - 0.5) * c.noise * 120; ty += (Math.random() - 0.5) * c.noise * 120;
  var ex = tx - me.x, ey = ty - me.y, inp = 0, dz = 5;
  // esquivar los postes: si hay uno en el camino, lo rodea por el costado que queda más cerca del objetivo
  POSTS.forEach(function (q) { var qx = q[0] - me.x, qy = q[1] - me.y, qd = Math.hypot(qx, qy), el = Math.hypot(ex, ey) || 1;
    if (qd < PR + POST_R + 22 && qd < el && (qx * ex + qy * ey) / (qd * el) > 0.35) { var side = (ex * qy - ey * qx) > 0 ? -1 : 1; var nx = -qy / qd * side, ny = qx / qd * side; ex = nx * 40 - qx / qd * 10; ey = ny * 40 - qy / qd * 10; } });
  if (ex > dz) inp |= 2; else if (ex < -dz) inp |= 1; if (ey > dz) inp |= 8; else if (ey < -dz) inp |= 4;
  if (charge) { inp |= 16; if (!this.held) this.kc = (this.kc + 1) % 1000; this.held = true; }       // mantiene apretado: patea apenas llega
  else { this.held = false; if (kick) this.kc = (this.kc + 1) % 1000; }
  me.acc = c.acc; me.inp = inp; me.kc = this.kc;
};

/* ═════════ Host ═════════ */
var LIVE = null;
function Host(api) {
  this.api = api; this.seats = api.seats; var o = api.opts || {};
  this.dur = [60, 120, 180, 300].indexOf(o.tiempo) > -1 ? o.tiempo : 180; this.golden = o.empate !== "empate"; this.limit = [3, 5].indexOf(o.limite) > -1 ? o.limite : 0;
  this.dif = o.dif || "normal"; this.cpuSeats = o.cpu || [];
}
Host.prototype.start = function () {
  var self = this, o = this.api.opts || {}, teams = this.seats.map(function (u, i) { return i % 2; }), names = this.seats.slice(), cpus = [];
  // completar con compus (online) hasta el tamaño de partido elegido
  if (o.relleno && !this.cpuSeats.length) {
    var per = Math.max(o.por || 2, Math.ceil(this.seats.length / 2)), cnt = [0, 0], k = 0;
    teams.forEach(function (t) { cnt[t]++; });
    [0, 1].forEach(function (t) { while (cnt[t] < per) { teams.push(t); names.push(NICKS[k++ % NICKS.length]); cpus.push(names.length - 1); cnt[t]++; } });
  }
  this.seats.forEach(function (u, i) { if (self.cpuSeats.indexOf(u) > -1) { cpus.push(i); names[i] = NICKS[i % NICKS.length]; } });
  this.names = names; this.teams = teams; this.cpuIdx = cpus;
  this.w = newWorld(teams); this.cpus = cpus.map(function (i) { return new Cpu(i, teams[i], self.dif); });
  this.ph = "count"; this.phT = 3; this.left = this.dur; this.ot = 0; this.goldenOn = false; this.paused = null; this.n = 0; this.over = null; this.scorer = -1; this.acc = 0; this.last = now(); this.goalBy = -1; this.stats = names.map(function () { return { g: 0, k: 0 }; });
  LIVE = this; root.__pzLive = this; this.pushFull(); this.timer = this.api.interval(function () { self.tick(); }, 8);
};
function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
Host.prototype.tick = function () {
  var t = now(), dt = Math.min(0.2, (t - this.last) / 1000); this.last = t;
  if (this.over || this.paused) return;
  this.acc += dt; var steps = 0;
  while (this.acc >= DT && steps < 12) { this.acc -= DT; steps++; this.fixed(); }
  if (steps) { this.n++; if (this.n % 2 === 0) this.api.all(this.snap(), true); }
};
Host.prototype.fixed = function () {
  var w = this.w, self = this;
  this.cpus.forEach(function (c) { if (self.ph === "play") c.think(w); else w.players[c.i].inp = 0; });
  if (this.ph === "count") { this.phT -= DT; w.players.forEach(function (p, i) { if (self.cpuIdx.indexOf(i) < 0) p.inp &= 15; }); step(w, "count"); w.ball.x = CX; w.ball.y = MY; w.ball.vx = w.ball.vy = 0; if (this.phT <= 0) { this.ph = "play"; pushEv(w, "whistle"); this.pushFull(); } return; }
  if (this.ph === "goal") { this.phT -= DT; step(w, "goal"); if (this.phT <= 0) { if (this.over) return; resetPositions(w, this.goalBy === 0 ? 1 : 0); this.ph = "count"; this.phT = 2; this.pushFull(); } return; }
  var g = step(w, "play");
  w.players.forEach(function (p, i) { if (p.kickFx === 0.25) self.stats[i].k++; });
  if (!this.goldenOn) this.left = Math.max(0, this.left - DT); else this.ot = (this.ot || 0) + DT;
  if (g >= 0) {
    w.score[g]++; this.goalBy = g; var lt = w.lastTouch; this.scorer = lt; this.own = lt >= 0 && this.teams[lt] !== g; if (lt >= 0 && !this.own) this.stats[lt].g++;
    pushEv(w, "goal", g); this.ph = "goal"; this.phT = 2.6;
    if (this.goldenOn || (this.limit && w.score[g] >= this.limit)) { this.over = { w: g, golden: this.goldenOn }; this.ph = "over"; }
    this.pushFull(); return;
  }
  if (this.left <= 0 && !this.goldenOn) {
    if (w.score[0] !== w.score[1]) { this.over = { w: w.score[0] > w.score[1] ? 0 : 1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
    else if (this.golden) { this.goldenOn = true; pushEv(w, "whistle"); this.pushFull(); }
    else { this.over = { w: -1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
  }
};
Host.prototype.snap = function () {
  var w = this.w, r = function (v) { return Math.round(v * 10) / 10; };
  return { k: "s", n: this.n, ph: this.ph, tm: Math.ceil(this.left * 10), du: this.dur, ot: Math.round(this.ot || 0), sc: w.score, gd: this.goldenOn, b: [r(w.ball.x), r(w.ball.y), Math.round(w.ball.rot * 100) / 100, Math.round(w.ball.spin * 1000)],
    p: w.players.map(function (p) { return [r(p.x), r(p.y), (p.inp & 16) ? Math.round(p.charge * 10) : -1, p.kickFx > 0 ? 1 : 0]; }), ev: w.ev, sco: this.scorer, own: !!this.own, st: this.goalBy,
    names: this.names, teams: this.teams, cpu: this.cpuIdx, ko: w.koFree ? -1 : w.ko, over: this.over, paused: this.paused, cnt: this.ph === "count" ? Math.ceil(this.phT) : 0, stats: this.over ? this.stats : null };
};
Host.prototype.pushFull = function () { var s = this.snap(); s.full = true; this.api.all(s); };
Host.prototype.onMsg = function (from, d) {
  var i = this.seats.indexOf(from); if (i < 0 || !d || d.k !== "i" || !this.w || this.cpuIdx.indexOf(i) > -1) return;
  var p = this.w.players[i]; p.inp = (d.b | 0) & 31; if (Number.isInteger(d.kc)) p.kc = d.kc;
};
Host.prototype.onLeave = function (u) {
  var self = this, i = this.seats.indexOf(u); if (this.over || i < 0) return; this.paused = u; this.w.players[i].inp = 0; this.pushFull();
  this.api.timer(function () { if (self.paused !== u) return; self.paused = null; self.over = { w: 1 - self.teams[i], forfeit: true }; self.ph = "over"; self.pushFull(); }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) { this.paused = null; if (this.ph === "play") { this.ph = "count"; this.phT = 2; } this.last = now(); } this.pushFull(); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host, Cpu: Cpu }; return; }

/* ═════════ Vista ═════════ */
var TEAM = [{ n: "Rojo", c: "#E56E56", d: "#7f1d1d", l: "#fca5a5" }, { n: "Azul", c: "#5689E5", d: "#1e3a8a", l: "#93c5fd" }];
function View(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.bits = 0; this.kc = 0; this.buf = []; this.last = null; this.ov = null; this.evSeen = 0;
  this.parts = []; this.rings = []; this.shake = 0; this.net = [0, 0, 0, 0]; this.trail = [];
  var w = el("div", "g-wrap pz"); var stage = el("div", "pz-stage");
  var bar = el("div", "hx-bar"), sr = el("span", "hx-t r"), sb = el("span", "hx-t b"); this.scEl = el("b", "hx-sc", "0 - 0"); this.tmEl = el("span", "hx-tm", "00:00");
  bar.appendChild(sr); bar.appendChild(this.scEl); bar.appendChild(sb); bar.appendChild(this.tmEl); w.appendChild(bar); this.cv = el("canvas", "pz-cv"); this.cv.setAttribute("aria-label", "Cancha"); stage.appendChild(this.cv);
  this.msg = el("div", "pz-msg on-hidden"); this.msg.setAttribute("aria-live", "polite"); stage.appendChild(this.msg);
  var fs = el("button", "pz-fs", "⛶"); fs.type = "button"; fs.title = "Pantalla completa"; fs.setAttribute("aria-label", "Pantalla completa");
  fs.onclick = function () { if (document.fullscreenElement) document.exitFullscreen(); else if (stage.requestFullscreen) stage.requestFullscreen().then(function () { try { screen.orientation.lock("landscape"); } catch (e) {} }).catch(function () {}); };
  stage.appendChild(fs); stage.appendChild(el("div", "on-rotate", "📱↻ Girá el celu para jugar mejor"));
  // controles táctiles: palanca a la izquierda, patear a la derecha
  var pad = el("div", "pz-pad"), stick = el("div", "pz-stick"), knob = el("i"); stick.appendChild(knob); stick.setAttribute("aria-label", "Palanca para moverse");
  var kb = el("button", "pz-kick", "Patear"); kb.type = "button"; kb.setAttribute("aria-label", "Patear");
  pad.appendChild(stick); pad.appendChild(kb); stage.appendChild(pad);
  var sid = null, scx = 0, scy = 0;
  var stickMove = function (e) { var r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy, dl = Math.hypot(dx, dy), max = r.width / 2 - 14;
    var k = dl > max ? max / dl : 1; knob.style.transform = "translate(" + dx * k + "px," + dy * k + "px)";
    var bits = self.bits & 16, a = Math.atan2(dy, dx); if (dl > 12) { var ax = Math.cos(a), ay = Math.sin(a); if (ax > 0.38) bits |= 2; else if (ax < -0.38) bits |= 1; if (ay > 0.38) bits |= 8; else if (ay < -0.38) bits |= 4; } self.setBits(bits); };
  stick.addEventListener("pointerdown", function (e) { e.preventDefault(); sid = e.pointerId; try { stick.setPointerCapture(sid); } catch (x) {} stickMove(e); });
  stick.addEventListener("pointermove", function (e) { if (e.pointerId === sid) stickMove(e); });
  var stickEnd = function (e) { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ""; self.setBits(self.bits & 16); };
  stick.addEventListener("pointerup", stickEnd); stick.addEventListener("pointercancel", stickEnd);
  kb.addEventListener("pointerdown", function (e) { e.preventDefault(); kb.classList.add("on"); try { kb.setPointerCapture(e.pointerId); } catch (x) {} self.kickDown(); });
  var kbUp = function () { kb.classList.remove("on"); self.kickUp(); }; kb.addEventListener("pointerup", kbUp); kb.addEventListener("pointercancel", kbUp);
  kb.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  this.help = el("p", "pz-help", "Moverse: flechas o WASD · Patear: X o Espacio (como en Haxball: apretás y la pelota sale al tocarla; mientras está apretado corrés un poco más lento) · En el celu: palanca y botón");
  w.appendChild(stage); w.appendChild(this.help); rootEl.appendChild(w); this.w = w; this.stage = stage; this.knob = knob;
  this.ctx = this.cv.getContext("2d");
  this.onKey = function (e) {
    var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    var k = e.key, down = e.type === "keydown", bit = 0;
    if (k === "ArrowLeft" || k === "a" || k === "A") bit = 1; else if (k === "ArrowRight" || k === "d" || k === "D") bit = 2; else if (k === "ArrowUp" || k === "w" || k === "W") bit = 4; else if (k === "ArrowDown" || k === "s" || k === "S") bit = 8;
    else if (k === " " || k === "x" || k === "X") { e.preventDefault(); if (down && !e.repeat) self.kickDown(); else if (!down) self.kickUp(); return; }
    if (!bit) return; e.preventDefault(); self.setBits(down ? self.bits | bit : self.bits & ~bit);
  };
  document.addEventListener("keydown", this.onKey); document.addEventListener("keyup", this.onKey);
  this.onBlur = function () { self.bits = 0; self.send(); }; window.addEventListener("blur", this.onBlur);
  this.resize = function () { var r = self.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return; self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.width * H / W * dpr); self.scale = self.cv.width / W; self.grass = null; };
  window.addEventListener("resize", this.resize); this.resize();
  this.iv = setInterval(function () { self.send(); }, 100);
  var loop = function () { if (self.dead) return; self.draw(); self.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
}
View.prototype.setBits = function (b) { if (b !== this.bits) { this.bits = b; this.send(); } };
View.prototype.kickDown = function () { this.kc = (this.kc + 1) % 1000; this.setBits(this.bits | 16); this.send(); };
View.prototype.kickUp = function () { this.setBits(this.bits & ~16); };
View.prototype.send = function () { if (this.my < 0) return; this.api.act({ k: "i", b: this.bits, kc: this.kc }, true); };
View.prototype.pause = function () { this.bits = 0; this.send(); this.knob.style.transform = ""; };
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var t = performance.now();
  if (this.last && d.n < this.last.n && !d.full) return;
  this.buf.push({ t: t, s: d }); while (this.buf.length > 12) this.buf.shift();
  var prev = this.last; this.last = d; root.__pzLast = d; this.events(d, prev);
  if (this.my >= 0 && d.teams) this.myTeam = d.teams[this.my];
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.events = function (d, prev) {
  var api = this.api, self = this, rm = api.rm;
  (d.ev || []).forEach(function (e) {
    if (e[0] <= self.evSeen) return; self.evSeen = e[0]; if (!prev) return;
    var p = d.p[e[2]];
    if (e[1] === "kick") api.sfx("place");
    else if (e[1] === "post") api.sfx("tick");
    else if (e[1] === "wall") api.sfx("tick");
    else if (e[1] === "whistle") api.sfx("bell");
    else if (e[1] === "goal") { var mine = e[2] === self.myTeam; api.sfx(mine ? "win" : "lose"); }
  });
  var m = this.msg, show = function (big, small) { m.innerHTML = ""; m.appendChild(api.el("b", null, big)); if (small) m.appendChild(api.el("span", null, small)); m.classList.remove("on-hidden"); };
  if (d.paused) show("Pausa", "@" + d.paused + " se desconectó. Esperando…");
  else if (d.ph === "count") { m.style.removeProperty("--hx"); show(String(d.cnt), d.ko >= 0 ? "Saca " + TEAM[d.ko].n : ""); }
  else if (d.ph === "goal") { var who = d.sco >= 0 ? d.names[d.sco] : ""; m.style.setProperty("--hx", TEAM[d.st].c); show("¡Gol del " + TEAM[d.st].n + "!", (d.own ? "de " : "") + (who ? who + " · " : "") + TEAM[d.st].n + " " + d.sc[0] + " - " + d.sc[1]); }
  else if (d.gd && prev && !prev.gd) { show("¡Gol de oro!", "El próximo gol gana"); setTimeout(function () { if (self.last && self.last.ph === "play") m.classList.add("on-hidden"); }, 1800); }
  else if (!d.gd || (prev && prev.gd)) m.classList.add("on-hidden");
};
View.prototype.state = function () {
  if (this.api.isHost && LIVE && LIVE.w) { var w = LIVE.w; return { b: [w.ball.x, w.ball.y, w.ball.rot, w.ball.spin * 1000], p: w.players.map(function (p) { return [p.x, p.y, (p.inp & 16) ? Math.round(p.charge * 10) : -1, p.kickFx > 0 ? 1 : 0]; }), s: this.last }; }
  var B = this.buf; if (!B.length) return null;
  var rt = performance.now() - 70, i = B.length - 1; while (i > 0 && B[i - 1].t > rt) i--;
  var a = B[Math.max(0, i - 1)], c = B[i]; if (a === c || rt >= c.t) return { b: c.s.b, p: c.s.p, s: this.last };
  var f = Math.max(0, Math.min(1, (rt - a.t) / ((c.t - a.t) || 1))), L = function (x, y) { return x + (y - x) * f; };
  if (Math.abs(a.s.b[0] - c.s.b[0]) > 200) f = 1;
  return { b: [L(a.s.b[0], c.s.b[0]), L(a.s.b[1], c.s.b[1]), c.s.b[2], c.s.b[3]], p: c.s.p.map(function (p, k) { var q = a.s.p[k] || p; return [L(q[0], p[0]), L(q[1], p[1]), p[2], p[3]]; }), s: this.last };
};
View.prototype.drawPitch = function (ctx) {
  // estadio clásico: pasto a franjas, líneas verde clarito, círculo central y nada más (se dibuja una vez)
  if (!this.grass) {
    var c = document.createElement("canvas"), k = Math.min(2, (this.cv.width / W) || 1); c.width = W * k; c.height = H * k; var g = c.getContext("2d"); g.scale(k, k);
    g.fillStyle = "#718C5A"; g.fillRect(0, 0, W, H);
    for (var s2 = 0; s2 * 68 < W; s2++) if (s2 % 2) { g.fillStyle = "#6A8553"; g.fillRect(CX - 34 + (s2 - Math.ceil(W / 136)) * 68, 0, 68, H); }
    g.strokeStyle = "#C7E6BD"; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.moveTo(FX0, GY0); g.lineTo(FX0, FY0); g.lineTo(FX1, FY0); g.lineTo(FX1, GY0); g.moveTo(FX1, GY1); g.lineTo(FX1, FY1); g.lineTo(FX0, FY1); g.lineTo(FX0, GY1); g.stroke();
    g.beginPath(); g.moveTo(CX, FY0); g.lineTo(CX, FY1); g.stroke(); g.beginPath(); g.arc(CX, MY, CENTER_R, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(199,230,189,.55)"; g.beginPath(); g.moveTo(FX0, GY0); g.lineTo(FX0, GY1); g.moveTo(FX1, GY0); g.lineTo(FX1, GY1); g.stroke();   // línea de gol, más suave
    this.grass = c;
  }
  ctx.drawImage(this.grass, 0, 0, W, H);
};
View.prototype.drawGoal = function (ctx, side) {             // red curva negra detrás de los postes, como en el clásico
  var x = side ? FX1 : FX0, dd = side ? 1 : -1;
  ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, GY0); ctx.bezierCurveTo(x + dd * GD * 1.35, GY0, x + dd * GD * 1.35, GY1, x, GY1); ctx.stroke();
  [GY0, GY1].forEach(function (y) { ctx.fillStyle = side ? "#CCCCFF" : "#FFCCCC"; ctx.beginPath(); ctx.arc(x, y, POST_R, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.stroke(); });
};
View.prototype.disc = function (ctx, x, y, r, fill, stroke, lw) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r - lw / 2 + 1, 0, Math.PI * 2); ctx.stroke(); };
View.prototype.draw = function () {
  var ctx = this.ctx, sc = this.scale || 1, st = this.state(), self = this, d = this.last; if (!ctx) return;
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  this.drawPitch(ctx); this.drawGoal(ctx, 0); this.drawGoal(ctx, 1);
  if (!st || !d) return;
  // jugadores: disco del color del equipo, borde negro (blanco mientras tenés apretado patear), inicial adentro y nombre abajo
  st.p.forEach(function (p, i) {
    var t = d.teams ? d.teams[i] : i % 2, T = TEAM[t], me = i === self.my, x = p[0], y = p[1], kick = p[2] >= 0;
    self.disc(ctx, x, y, PR, T.c, kick ? "#fff" : "#000", 2);
    var nm = d.names ? d.names[i] : "", bot = d.cpu && d.cpu.indexOf(i) > -1;
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(me ? "★" : (nm || "?").charAt(0).toUpperCase(), x, y + 1);
    ctx.font = "12px Arial"; ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillText(nm + (bot ? " 🤖" : ""), x + 1, y + PR + 11); ctx.fillStyle = "#fff"; ctx.fillText(nm + (bot ? " 🤖" : ""), x, y + PR + 10);
  });
  // pelota blanca con borde negro
  this.disc(ctx, st.b[0], st.b[1], BR, "#fff", "#000", 2);
  // marcador (arriba, en HTML) con el reloj que va para adelante, como en Haxball
  var du = d.du || 180, left = Math.max(0, (d.tm || 0) / 10), el2 = d.gd ? du + (d.ot || 0) : du - left, mm = Math.floor(el2 / 60), ss = ("0" + Math.floor(el2 % 60)).slice(-2);
  var sct = d.sc[0] + " - " + d.sc[1], tmt = ("0" + mm).slice(-2) + ":" + ss + (d.gd ? " · alargue" : "");
  if (this.scEl.textContent !== sct) this.scEl.textContent = sct; if (this.tmEl.textContent !== tmt) { this.tmEl.textContent = tmt; this.tmEl.classList.toggle("ot", !!d.gd || left < 30); }
};
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over pz-over"), b = el("div", "g-over-b"), w = d.over.w, won = w === this.myTeam;
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin del partido");
  b.appendChild(el("h3", null, w === -1 ? "¡Empate!" : (this.my < 0 ? "Ganó " + TEAM[w].n : won ? "¡Ganaste! ⚽" : "Ganó " + TEAM[w].n)));
  b.appendChild(el("p", "pz-res", TEAM[0].n + " " + d.sc[0] + " - " + d.sc[1] + " " + TEAM[1].n + (d.over.golden ? " · gol de oro" : d.over.forfeit ? " · por abandono" : "")));
  if (d.stats) { var ul = el("ul", "pz-stats"); d.names.map(function (n, i) { return { n: n, t: d.teams[i], g: d.stats[i].g, k: d.stats[i].k }; }).sort(function (a, c) { return c.g - a.g || c.k - a.k; }).forEach(function (r) { var li = el("li"); li.appendChild(el("i", "t" + r.t)); li.appendChild(el("span", null, r.n)); li.appendChild(el("b", null, r.g + " ⚽ · " + r.k + " patadas")); ul.appendChild(li); }); b.appendChild(ul); }
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", api.room && api.room.local ? "Salir" : "Volver a la sala"); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; api.sfx(w === -1 ? "tick" : won ? "win" : "lose");
};
View.prototype.destroy = function () { this.dead = true; cancelAnimationFrame(this.raf); clearInterval(this.iv); document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize); if (LIVE && this.api.isHost) LIVE = null; };
root.OnlineGames.register("futbol", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
