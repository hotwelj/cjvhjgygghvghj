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
/* tamaño de la cancha según cuántos juegan (como los estadios de Haxball): 1v1 clásica, 2v2 mediana, 3v3 o más grande */
var SIZES = { 1: [840, 400, 64, 75], 2: [1040, 480, 74, 85], 3: [1240, 560, 84, 95] }, SZ = 1;
function sizeFor(n) { return n <= 2 ? 1 : n <= 4 ? 2 : 3; }
function setStadium(sz) {
  var S = SIZES[sz] || SIZES[1]; SZ = SIZES[sz] ? sz : 1;
  W = S[0]; H = S[1]; CX = W / 2; MY = H / 2; FX0 = 50; FX1 = W - 50; FY0 = 30; FY1 = H - 30; GY0 = MY - S[2]; GY1 = MY + S[2]; CENTER_R = S[3];
  POSTS.length = 0; POSTS.push([FX0, GY0], [FX0, GY1], [FX1, GY0], [FX1, GY1]);
  if (typeof core !== "undefined") Object.assign(core, { W: W, H: H, FX0: FX0, FX1: FX1, FY0: FY0, FY1: FY1, MY: MY, GY0: GY0, GY1: GY1, SZ: SZ });
}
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
    var sx = (FX1 - FX0) / 740, sy = (FY1 - FY0) / 340, lane = (n === 1 ? 0 : (k - (n - 1) / 2) * (n === 2 ? 110 : 95)) * sy, depth = (n === 1 ? 170 : k === 0 ? 120 : 210) * sx;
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
function mixC(a, b, t) { var A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), f = function (s) { return Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t); }; return "rgb(" + f(16) + "," + f(8) + "," + f(0) + ")"; }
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
  if (b.spin) { var cs0 = Math.cos(b.spin), sn0 = Math.sin(b.spin), nvx = b.vx * cs0 - b.vy * sn0; b.vy = b.vx * sn0 + b.vy * cs0; b.vx = nvx; b.spin *= 0.982; if (Math.abs(b.spin) < 0.0005 || b.vx * b.vx + b.vy * b.vy < 0.5) b.spin = 0; }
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
    var pw = 1;
    // Power / Comba (como en las salas de Haxball): con la pelota pegada al jugador SIN patear, se va cargando sola hasta ponerse roja;
    // si te separás de la pelota se descarga. Al patear: Power = más fuerte, Comba = más efecto cuanto más cargada
    if (w.power || w.comba) {
      if (d < REACH + 3 && !p.armed) p.pc = Math.min(1, (p.pc || 0) + DT / 1.5);
      else if (d > REACH + 12) p.pc = Math.max(0, (p.pc || 0) - DT * 1.4);
    }
    if (p.armed && d < REACH) {
      var pc = p.pc || 0; if (w.power) pw = 1 + pc * 1.0;
      var k = kickImpulse(p, b); b.vx += k.vx * pw; b.vy += k.vy * pw; p.armed = false; p.tap = 0; p.kickFx = 0.25;
      if (w.comba) { var nx = dx / (d || 1), ny = dy / (d || 1), side = p.vx * -ny + p.vy * nx, sg = Math.abs(side) > 0.15 ? (side > 0 ? 1 : -1) : (p.lastSide || 1);
        b.spin = -sg * (0.003 + pc * 0.024); }                                      // el giro: para el lado al que venías corriendo, más fuerte cuanto más cargada
      p.pc = 0; touch(w, i); pushEv(w, pw > 1.45 || (w.comba && pc > 0.6) ? "kickhard" : "kick", i);
    }
    if (Math.abs(p.vx * (b.y - p.y) - p.vy * (b.x - p.x)) > 1) p.lastSide = (p.vx * -(b.y - p.y) + p.vy * (b.x - p.x)) > 0 ? 1 : -1;
  }
  var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (sp > 22) { b.vx *= 22 / sp; b.vy *= 22 / sp; }
  if (b.x + BR < FX0 && inMouth(b.y)) return 1;                  // la pelota entera pasó la línea
  if (b.x - BR > FX1 && inMouth(b.y)) return 0;
  return -1;
}
function touch(w, i) { w.lastTouch = i; if (!w.koFree) { w.koFree = true; } }
var core = { setStadium: setStadium, sizeFor: sizeFor, SZ: SZ, W: W, H: H, FX0: FX0, FX1: FX1, FY0: FY0, FY1: FY1, MY: MY, GY0: GY0, GY1: GY1, PR: PR, BR: BR, REACH: REACH, newWorld: newWorld, step: step, resetPositions: resetPositions, kickImpulse: kickImpulse };

/* ═════════ Compus (las maneja el host) ═════════
   Piensan como un jugador de Haxball:
   1) predicen la pelota (con rebotes) y calculan quién del equipo llega primero;
   2) el que llega primero va a la pelota, se acomoda DETRÁS de ella mirando a donde quiere mandarla (la rodea si está del lado equivocado)
      y elige: tiro al hueco del arco (lejos del arquero), pase al compañero libre, gambeta hacia el espacio o despeje;
   3) los demás se reparten: uno cubre el arco parado entre la pelota y el medio del arco, otro se ofrece libre para el pase;
   4) se mueven "frenando" al llegar (no se pasan de largo) y esquivan los postes. La dificultad cambia el tiempo de reacción, la puntería y cuánto anticipan. */
var CPU_CFG = {
  facil: { every: 6, aim: 46, look: 0.5, acc: 0.86, shoot: 230, pass: 0.25, err: 22, power: 0 },
  normal: { every: 3, aim: 22, look: 0.85, acc: 0.95, shoot: 300, pass: 0.55, err: 10, power: 0.5 },
  dificil: { every: 1, aim: 8, look: 1, acc: 1, shoot: 360, pass: 0.8, err: 3, power: 0.9 }
};
var VMAX = ACC * DAMP_P / (1 - DAMP_P);                     // velocidad tope de un jugador (px por tick)
function Cpu(idx, team, dif) {
  var R = Math.random; this.i = idx; this.team = team; this.c = Object.assign({}, CPU_CFG[dif] || CPU_CFG.normal); this.dif = dif;
  var A = root.Aprende, c = this.c;
  var PW = A ? A.peso(dif) : 0;
  if (A && PW > 0) {                                     // lo aprendido de la gente: desde dónde patea al arco, a qué palo y cuánto usa el Power
    var wt = 0.3 * PW, hd = A.rate("futbol", "shot_d", c.shoot / 600, 10) * 600;
    c.shoot = Math.max(180, Math.min(420, c.shoot * (1 - wt) + hd * 1.1 * wt));
    c.power = Math.max(0, Math.min(1, c.power * (1 - wt) + A.rate("futbol", "power", c.power, 6) * wt));
    this.aimTop = 0.5 + (A.rate("futbol", "aim_top", 0.5, 6) - 0.5) * PW;              // si te gusta el palo de arriba, el arquero se para un poco más arriba
  } this.tick = Math.floor(R() * 6); this.kc = 0; this.held = false;
  this.pers = { pase: 0.35 + R() * 0.6, gambeta: 0.25 + R() * 0.6, atras: R() };
  this.aimY = MY; this.aimT = 0; this.tx = 0; this.ty = 0; this.kick = false; this.charge = false;
}
/* trayectoria de la pelota los próximos n ticks (rozamiento y rebotes en las líneas, igual que la física) */
function ballPath(b, n) {
  var x = b.x, y = b.y, vx = b.vx, vy = b.vy, sp = b.spin || 0, out = [];
  for (var t = 0; t < n; t++) {
    if (sp) { var c = Math.cos(sp), s = Math.sin(sp), nx = vx * c - vy * s; vy = vx * s + vy * c; vx = nx; sp *= 0.982; }
    vx *= DAMP_B; vy *= DAMP_B; x += vx; y += vy;
    if (y - BR < FY0) { y = FY0 + BR; vy = Math.abs(vy) * 0.5; } if (y + BR > FY1) { y = FY1 - BR; vy = -Math.abs(vy) * 0.5; }
    if (!inMouth(y)) { if (x - BR < FX0) { x = FX0 + BR; vx = Math.abs(vx) * 0.5; } if (x + BR > FX1) { x = FX1 - BR; vx = -Math.abs(vx) * 0.5; } }
    out.push({ x: x, y: y, vx: vx, vy: vy });
  }
  return out;
}
/* cuántos ticks tarda un jugador en llegar a tocar un punto (aceleración simple) */
function reachTicks(p, x, y, accK) { var d = Math.max(0, Math.hypot(x - p.x, y - p.y) - PR - BR + 2), v = VMAX * (accK || 1), along = 0; var toward = d > 0 ? ((x - p.x) * p.vx + (y - p.y) * p.vy) / (Math.hypot(x - p.x, y - p.y) || 1) : 0; along = Math.max(-v, Math.min(v, toward)); return d / v + (v - along) / (ACC * (accK || 1)) * 0.6; }
function intercept(p, path, accK) { for (var t = 0; t < path.length; t += 2) { var q = path[t]; if (reachTicks(p, q.x, q.y, accK) <= t + 1) return { t: t, x: q.x, y: q.y }; } var L = path[path.length - 1]; return { t: path.length + reachTicks(p, L.x, L.y, accK), x: L.x, y: L.y }; }
function segClear(ax, ay, bx, by, others, pad) {     // ¿hay algún rival cerca de la línea del tiro o del pase?
  var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
  for (var k = 0; k < others.length; k++) { var o = others[k], t = ((o.x - ax) * dx + (o.y - ay) * dy) / L2; if (t < 0.04 || t > 1) continue; if (Math.hypot(o.x - (ax + dx * t), o.y - (ay + dy * t)) < pad) return false; }
  return true;
}
Cpu.prototype.think = function (w, team) {
  var c = this.c, me = w.players[this.i], b = w.ball, self = this;
  if (++this.tick % c.every === 0) this.decide(w, team);
  // control fino todos los ticks: ir al objetivo frenando al llegar
  var ex = this.tx - me.x, ey = this.ty - me.y, dist = Math.hypot(ex, ey);
  POSTS.forEach(function (q) { var qx = q[0] - me.x, qy = q[1] - me.y, qd = Math.hypot(qx, qy), el = Math.hypot(ex, ey) || 1;
    if (qd < PR + POST_R + 20 && qd < el && (qx * ex + qy * ey) / (qd * el) > 0.3) { var sd = (ex * qy - ey * qx) > 0 ? -1 : 1; ex = -qy / qd * sd * 40 - qx / qd * 8; ey = qx / qd * sd * 40 - qy / qd * 8; dist = 40; } });
  var want = Math.min(this.charge ? VMAX * 0.45 : VMAX, dist * 0.09 + (this.rush ? 1.2 : 0.2)), dvx = dist ? ex / dist * want - me.vx : -me.vx, dvy = dist ? ey / dist * want - me.vy : -me.vy, inp = 0, dz = 0.12;
  if (dist < 3 && Math.hypot(me.vx, me.vy) < 0.3) { dvx = 0; dvy = 0; }
  if (dvx > dz) inp |= 2; else if (dvx < -dz) inp |= 1; if (dvy > dz) inp |= 8; else if (dvy < -dz) inp |= 4;
  if (this.charge && w.power) {                         // Power: lleva la pelota pegada sin patear hasta que se pone roja, y ahí patea
    var near = w.players.some(function (o) { return o.team !== self.team && Math.hypot(o.x - b.x, o.y - b.y) < 55; }), dB = Math.hypot(b.x - me.x, b.y - me.y);
    if ((me.pc || 0) >= this.chargeTo || near || dB > REACH + 40) { this.charge = false; if (dB < REACH + 20) { this.kc = (this.kc + 1) % 1000; inp |= 16; } }
    this.kick = false;
  } else if (this.kick) { this.kc = (this.kc + 1) % 1000; inp |= 16; this.kick = false; }
  me.acc = c.acc; me.inp = inp; me.kc = this.kc;
};
Cpu.prototype.decide = function (w, team) {
  var c = this.c, me = w.players[this.i], b = w.ball, self = this, dir = this.team === 0 ? 1 : -1;
  var oppGoalX = this.team === 0 ? FX1 : FX0, ownGoalX = this.team === 0 ? FX0 : FX1;
  var path = ballPath(b, Math.round(90 * c.look) + 10);
  var mates = [], opps = []; w.players.forEach(function (p, j) { if (j === self.i) return; (p.team === self.team ? mates : opps).push({ p: p, j: j }); });
  // quién llega primero a la pelota (de cada equipo)
  var myI = intercept(me, path, c.acc), myT = myI.t, bestMate = 1e9, bestOpp = 1e9, oppI = null;
  mates.forEach(function (m) { m.t = intercept(m.p, path).t; bestMate = Math.min(bestMate, m.t); });
  opps.forEach(function (o) { var it = intercept(o.p, path); o.t = it.t; if (it.t < bestOpp) { bestOpp = it.t; oppI = it; } });
  var ballOwnHalf = (b.x - CX) * dir < 0, oppsP = opps.map(function (o) { return o.p; });
  this.rush = false;
  // saque: el que no saca espera en su mitad
  if (!w.koFree && w.ko !== this.team) { this.tx = CX - dir * 120; this.ty = MY + ((this.i % 3) - 1) * 70; return; }
  if (!w.koFree) { if (this.koAt == null) this.koAt = w.t; } else this.koAt = null;
  var iAmFirst = myT <= bestMate + 2 || (!w.koFree && w.t - this.koAt > 1.6 && mates.every(function (m) { return Math.hypot(m.p.vx, m.p.vy) < 0.3 || m.t > myT; }));   // si nadie saca, saco yo
  if (iAmFirst) {
    // ¿a dónde la mando? tiro (al palo lejos del arquero), pase o avance
    var keeper = null, kd = 1e9; oppsP.forEach(function (o) { var dd = Math.abs(o.x - oppGoalX); if (dd < kd) { kd = dd; keeper = o; } });
    var ix = myI.x, iy = myI.y, distGoal = Math.abs(oppGoalX - ix);
    if (w.t > this.aimT) { this.aimT = w.t + 0.5; var top = GY0 + 16, bot = GY1 - 16, opts = [top, MY, bot], bestA = top, bs = -1e9;
      opts.forEach(function (gy) { var sc = (keeper ? Math.abs(keeper.y - gy) : 50) + (segClear(ix, iy, oppGoalX, gy, oppsP, PR + BR + 2) ? 80 : 0) - Math.abs(gy - iy) * 0.05; if (sc > bs) { bs = sc; bestA = gy; } });
      this.aimY = bestA + (Math.random() - 0.5) * c.aim; }
    var ax = oppGoalX + dir * 25, ay = this.aimY, mode = "tiro", shotClear = segClear(ix, iy, ax, ay, oppsP, PR + BR);
    var range = c.shoot * (w.power ? 1.35 : 1);
    if (Math.abs(ownGoalX - ix) < 140) mode = "despeje";
    else if (distGoal > range || !shotClear) {
      var bestM = null; mates.forEach(function (m) { var adv = (m.p.x - ix) * dir, free = segClear(ix, iy, m.p.x, m.p.y, oppsP, PR + BR + 6) && oppsP.every(function (o) { return Math.hypot(o.x - m.p.x, o.y - m.p.y) > 60; }); var sc = adv + (free ? 150 : -200) - Math.abs(m.p.y - iy) * 0.15; if (!bestM || sc > bestM.sc) bestM = { sc: sc, m: m }; });
      if (bestM && bestM.sc > 40 && Math.random() < c.pass * this.pers.pase + 0.15) { mode = "pase"; ax = bestM.m.p.x + bestM.m.p.vx * 14 + dir * 25; ay = bestM.m.p.y + bestM.m.p.vy * 14; }
      else { mode = "gambeta"; var lane = iy, nearO = null, nd = 1e9; oppsP.forEach(function (o) { var dd = Math.hypot(o.x - ix, o.y - iy); if (dd < nd) { nd = dd; nearO = o; } });
        if (nearO && nd < 120) lane = iy + (nearO.y > iy ? -1 : 1) * 70; ax = ix + dir * 160; ay = Math.max(FY0 + 40, Math.min(FY1 - 40, lane)); }
    }
    if (mode === "despeje") { ax = ix + dir * 260; ay = iy < MY ? FY0 + 30 : FY1 - 30; }
    // pelota pegada a una línea: primero sacarla al medio
    if (Math.min(iy - FY0, FY1 - iy) < BR + 14) { ax = ix + dir * 90; ay = MY + (iy < MY ? 1 : -1) * 120; mode = mode === "tiro" ? "gambeta" : mode; }
    var ux = ax - ix, uy = ay - iy, ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    var behind = { x: ix - ux * (PR + BR + 3), y: iy - uy * (PR + BR + 3) };
    var tox = ix - me.x, toy = iy - me.y, tol = Math.hypot(tox, toy) || 1, align = (tox * ux + toy * uy) / tol;
    if (align < 0.35 && tol < 120) {                                       // estoy del lado equivocado: la rodeo por el costado más cercano
      var sd = (tox * uy - toy * ux) > 0 ? 1 : -1, R2 = PR + BR + 22; this.tx = ix - ux * R2 + -uy * sd * R2; this.ty = iy - uy * R2 + ux * sd * R2;
    } else if (align < 0.88 || tol > REACH + 18) { this.tx = behind.x; this.ty = behind.y; this.rush = tol > 60; if (tol < 60 && align > 0.6) { this.tx = ix + ux * 10; this.ty = iy + uy * 10; } }
    else {                                                                  // bien parado: conducir o patear
      this.tx = ix + ux * 30; this.ty = iy + uy * 30; this.rush = true;
      var pressure = oppsP.some(function (o) { return Math.hypot(o.x - b.x, o.y - b.y) < 70; });
      if (mode === "tiro" || mode === "pase" || mode === "despeje" || pressure && Math.random() > this.pers.gambeta) {
        if (this.charge) { /* ya está cargando: sigue llevándola */ }
        else if (w.power && (mode === "tiro" && distGoal > 160 || mode === "despeje") && !pressure && Math.random() < c.power) { this.charge = true; this.chargeTo = Math.min(1, 0.45 + distGoal / 700); }
        else this.kick = true;
      }
    }
    // error humano en la puntería del movimiento
    this.tx += (Math.random() - 0.5) * c.err; this.ty += (Math.random() - 0.5) * c.err;
    return;
  }
  // no voy a la pelota: ¿soy el que cubre el arco o el que se ofrece?
  var rank = 0; mates.forEach(function (m) { if (Math.abs(m.p.x - ownGoalX) < Math.abs(me.x - ownGoalX)) rank++; });
  var keeperRole = rank === 0 && (mates.length >= 1) && (this.pers.atras > 0.25 || ballOwnHalf) || mates.length === 0;
  var bp = path[Math.min(path.length - 1, 12)];
  if (keeperRole) {                                                         // entre la pelota y el medio del arco, más cerca del arco cuanto más peligro
    var gx = ownGoalX + dir * 18, vx = bp.x - gx, vy = bp.y - MY, vl = Math.hypot(vx, vy) || 1, dd = Math.min(ballOwnHalf ? 55 : 120, vl * 0.3);
    this.tx = gx + vx / vl * dd; this.ty = MY + vy / vl * dd; if (this.aimTop != null && ballOwnHalf) this.ty -= (this.aimTop - 0.5) * 26; this.ty = Math.max(GY0 - 12, Math.min(GY1 + 12, this.ty));
    if (bestOpp < 25 && Math.hypot(me.x - b.x, me.y - b.y) < REACH + 4 && (b.x - me.x) * dir > 0) this.kick = true;
    if (mates.length === 0 && bestOpp > myT + 10) { this.tx = myI.x - dir * 30; this.ty = myI.y; }
  } else {                                                                  // me ofrezco adelante, libre de marca, del lado contrario a la pelota
    var fx = Math.max(FX0 + 60, Math.min(FX1 - 60, bp.x + dir * 150)), fy = bp.y > MY ? MY - 95 : MY + 95;
    var crowd = oppsP.filter(function (o) { return Math.hypot(o.x - fx, o.y - fy) < 80; }).length; if (crowd) fy += (fy > MY ? -1 : 1) * -60;
    if (bestOpp < bestMate - 4 && ballOwnHalf) { fx = (bp.x + ownGoalX) / 2; fy = (bp.y + MY) / 2; }   // el rival tiene la pelota: vuelvo a marcar
    this.tx = fx; this.ty = Math.max(FY0 + 30, Math.min(FY1 - 30, fy));
  }
};

/* ═════════ Host ═════════ */
var LIVE = null;
function Host(api) {
  this.api = api; this.seats = api.seats; var o = api.opts || {};
  var t = o.tiempo == null ? 3 : +o.tiempo; if (t >= 30) t = t / 60;                 // (salas viejas guardaban segundos)
  this.dur = Math.max(0, Math.round(t * 60)); this.limit = Math.max(0, +(o.goles != null ? o.goles : o.limite) || 0);
  this.golden = o.empate !== "empate" && this.dur > 0; this.dif = o.dif || "normal"; this.cpuSeats = o.cpu || [];
}
/* una persona pateó: ¿fue al arco? ¿de qué distancia y a qué palo? (lo aprenden las compus) */
Host.prototype.learn = function (p, b) {
  var A = root.Aprende; if (!A) return;
  var gx = p.team === 0 ? FX1 : FX0, dir = p.team === 0 ? 1 : -1, sp = Math.hypot(b.vx, b.vy), dist = Math.abs(gx - b.x), shot = 0, yAt = MY;
  if (b.vx * dir > 0.3) { yAt = b.y + b.vy * (gx - b.x) / b.vx; shot = Math.abs(yAt - MY) < (GY1 - GY0) / 2 + 18 && dist < 560 ? 1 : 0; }
  A.obs("futbol", "shot", shot);
  if (shot) { A.obs("futbol", "shot_d", dist / 600); if (Math.abs(yAt - MY) > 12) A.obs("futbol", "aim_top", yAt < MY ? 1 : 0); }
  if (this.w.power) A.obs("futbol", "power", sp > KICK * 1.45 ? 1 : 0);
};
Host.prototype.start = function () {
  if (root.Aprende) root.Aprende.fetchGlobal();
  var self = this, o = this.api.opts || {}, names = [], teams = [], cpus = [], k = 0;
  var humans = this.seats.filter(function (u) { return self.cpuSeats.indexOf(u) < 0; });
  humans.forEach(function (u, i) { names.push(u); teams.push(i % 2); });          // las personas, alternadas (sin compus en el medio: el índice coincide con el asiento)
  var addBots = function (team, n) { for (var q = 0; q < n; q++) { names.push(NICKS[k++ % NICKS.length]); teams.push(team); cpus.push(names.length - 1); } };
  if (this.cpuSeats.length) { var mates = Math.min(this.cpuSeats.length, o.mates || 0); addBots(0, mates); addBots(1, this.cpuSeats.length - mates); }
  else if (o.cpuR != null || o.cpuA != null) { addBots(0, o.cpuR || 0); addBots(1, o.cpuA || 0); }
  else if (o.relleno) { var per = Math.max(o.por || 2, Math.ceil(humans.length / 2)), cnt = [0, 0]; teams.forEach(function (x) { cnt[x]++; }); addBots(0, per - cnt[0]); addBots(1, per - cnt[1]); }
  if (teams.indexOf(1) < 0) addBots(1, 1); if (teams.indexOf(0) < 0) addBots(0, 1);   // nunca un equipo vacío
  this.names = names; this.teams = teams; this.cpuIdx = cpus;
  setStadium(sizeFor(teams.length)); this.sz = SZ;
  this.w = newWorld(teams); this.w.power = !!o.power; this.w.comba = !!o.comba;
  this.cpus = cpus.map(function (i) { return new Cpu(i, teams[i], self.dif); });
  this.ph = "count"; this.phT = 3; this.el = 0; this.ot = 0; this.goldenOn = false; this.paused = null; this.n = 0; this.over = null; this.scorer = -1; this.acc = 0; this.last = now(); this.goalBy = -1; this.stats = names.map(function () { return { g: 0, k: 0 }; });
  LIVE = this; root.__pzLive = this; this.pushFull(); this.timer = this.api.interval(function () { self.tick(); }, 8);
};
function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
Host.prototype.tick = function () {
  var t = now(), dt = Math.min(0.2, (t - this.last) / 1000); this.last = t;
  if (this.over || this.paused) return;
  this.acc += dt; var steps = 0;
  while (this.acc >= DT && steps < 12) { this.acc -= DT; steps++; this.fixed(); }
  if (steps) { this.n++; if (this.n % 2 === 0) this.api.all(this.snap(), true); }
  if (this.over && !this.flushed && root.Aprende) { this.flushed = true; root.Aprende.flush("futbol"); }
};
Host.prototype.fixed = function () {
  var w = this.w, self = this;
  this.cpus.forEach(function (c) { if (self.ph === "play") c.think(w); else w.players[c.i].inp = 0; });
  if (this.ph === "count") { this.phT -= DT; w.players.forEach(function (p, i) { if (self.cpuIdx.indexOf(i) < 0) p.inp &= 15; }); step(w, "count"); w.ball.x = CX; w.ball.y = MY; w.ball.vx = w.ball.vy = 0; if (this.phT <= 0) { this.ph = "play"; pushEv(w, "whistle"); this.pushFull(); } return; }
  if (this.ph === "goal") { this.phT -= DT; step(w, "goal"); if (this.phT <= 0) { if (this.over) return; resetPositions(w, this.goalBy === 0 ? 1 : 0); this.ph = "count"; this.phT = 2; this.pushFull(); } return; }
  var g = step(w, "play");
  w.players.forEach(function (p, i) { if (p.kickFx === 0.25) { self.stats[i].k++; if (self.cpuIdx.indexOf(i) < 0) self.learn(p, w.ball); } });
  this.el += DT; if (this.goldenOn) this.ot += DT;
  if (g >= 0) {
    w.score[g]++; this.goalBy = g; var lt = w.lastTouch; this.scorer = lt; this.own = lt >= 0 && this.teams[lt] !== g; if (lt >= 0 && !this.own) this.stats[lt].g++;
    pushEv(w, "goal", g); this.ph = "goal"; this.phT = 2.6;
    if (this.goldenOn || (this.limit && w.score[g] >= this.limit)) { this.over = { w: g, golden: this.goldenOn }; this.ph = "over"; }
    this.pushFull(); return;
  }
  if (this.dur && this.el >= this.dur && !this.goldenOn) {
    if (w.score[0] !== w.score[1]) { this.over = { w: w.score[0] > w.score[1] ? 0 : 1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
    else if (this.golden) { this.goldenOn = true; pushEv(w, "whistle"); this.pushFull(); }
    else { this.over = { w: -1 }; this.ph = "over"; pushEv(w, "whistle"); this.pushFull(); }
  }
};
Host.prototype.snap = function () {
  var w = this.w, r = function (v) { return Math.round(v * 10) / 10; };
  return { k: "s", sz: this.sz, n: this.n, ph: this.ph, el: Math.floor(this.el * 10), du: this.dur, lim: this.limit, pw: this.w.power ? 1 : 0, cb: this.w.comba ? 1 : 0, ot: Math.round(this.ot || 0), sc: w.score, gd: this.goldenOn, b: [r(w.ball.x), r(w.ball.y), Math.round(w.ball.rot * 100) / 100, Math.round(w.ball.spin * 1000)],
    p: w.players.map(function (p) { return [r(p.x), r(p.y), p.armed ? 0 : -1, p.kickFx > 0 ? 1 : 0, Math.round((p.pc || 0) * 10)]; }), ev: w.ev, sco: this.scorer, own: !!this.own, st: this.goalBy,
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
  if (window.Hinchada) Hinchada.start();   // ruido de cancha de fondo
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
  var loop = function () { if (self.dead) return; self.raf = requestAnimationFrame(loop); try { self.draw(); } catch (e) { if (!self.drawErr) { self.drawErr = 1; console.error("[dibujo]", e); } } }; this.raf = requestAnimationFrame(loop);   // un error de dibujo nunca congela el juego
}
View.prototype.setBits = function (b) { if (b !== this.bits) { this.bits = b; this.send(); } };
View.prototype.kickDown = function () { this.kc = (this.kc + 1) % 1000; this.setBits(this.bits | 16); this.send(); };
View.prototype.kickUp = function () { this.setBits(this.bits & ~16); };
View.prototype.send = function () { if (this.my < 0) return; this.api.act({ k: "i", b: this.bits, kc: this.kc }, true); };
View.prototype.pause = function () { this.bits = 0; this.send(); this.knob.style.transform = ""; };
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var t = performance.now();
  if (this.last && d.n < this.last.n && !d.full) return;
  if (d.sz && (d.sz !== SZ || this.sz !== d.sz)) { setStadium(d.sz); this.sz = d.sz; this.stage.style.aspectRatio = W + "/" + H; this.resize(); }   // cancha según cuántos juegan
  this.buf.push({ t: t, s: d }); while (this.buf.length > 12) this.buf.shift();
  var prev = this.last; this.last = d; root.__pzLast = d; this.events(d, prev);
  if (this.my >= 0 && d.teams) this.myTeam = d.teams[this.my];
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
    if (e[0] <= self.evSeen) return; self.evSeen = e[0]; if (!prev) return;
    relato(self, d, e); var p = d.p[e[2]];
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
  if (this.api.isHost && LIVE && LIVE.w) { var w = LIVE.w; return { b: [w.ball.x, w.ball.y, w.ball.rot, w.ball.spin * 1000], p: w.players.map(function (p) { return [p.x, p.y, p.armed ? 0 : -1, p.kickFx > 0 ? 1 : 0, Math.round((p.pc || 0) * 10)]; }), s: this.last }; }
  var B = this.buf; if (!B.length) return null;
  var rt = performance.now() - 70, i = B.length - 1; while (i > 0 && B[i - 1].t > rt) i--;
  var a = B[Math.max(0, i - 1)], c = B[i]; if (a === c || rt >= c.t) return { b: c.s.b, p: c.s.p, s: this.last };
  var f = Math.max(0, Math.min(1, (rt - a.t) / ((c.t - a.t) || 1))), L = function (x, y) { return x + (y - x) * f; };
  if (Math.abs(a.s.b[0] - c.s.b[0]) > 200) f = 1;
  return { b: [L(a.s.b[0], c.s.b[0]), L(a.s.b[1], c.s.b[1]), c.s.b[2], c.s.b[3]], p: c.s.p.map(function (p, k) { var q = a.s.p[k] || p; return [L(q[0], p[0]), L(q[1], p[1]), p[2], p[3], p[4]]; }), s: this.last };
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
  var maxC = 0;
  // jugadores: disco del color del equipo, borde negro (blanco mientras tenés apretado patear), inicial adentro y nombre abajo
  st.p.forEach(function (p, i) {
    var t = d.teams ? d.teams[i] : i % 2, T = TEAM[t], me = i === self.my, x = p[0], y = p[1], kick = p[2] >= 0;
    var ch = (p[4] || 0) / 10, col = T.c;
    if (ch > 0) { col = mixC(T.c, "#ff1f1f", Math.min(1, ch * 1.05)); maxC = Math.max(maxC, ch); }          // se va poniendo rojo mientras carga
    self.disc(ctx, x, y, PR, col, kick ? "#fff" : "#000", 2);
    if (ch > 0) { ctx.strokeStyle = ch >= 1 ? "rgba(255,40,40," + (0.6 + 0.4 * Math.abs(Math.sin(performance.now() / 90))) + ")" : "rgba(255,90,60,.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, PR + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ch); ctx.stroke(); }
    var nm = d.names ? d.names[i] : "", bot = d.cpu && d.cpu.indexOf(i) > -1;
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(me ? "★" : (nm || "?").charAt(0).toUpperCase(), x, y + 1);
    ctx.font = "12px Arial"; ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillText(nm + (bot ? " 🤖" : ""), x + 1, y + PR + 11); ctx.fillStyle = "#fff"; ctx.fillText(nm + (bot ? " 🤖" : ""), x, y + PR + 10);
  });
  // pelota blanca con borde negro
  this.disc(ctx, st.b[0], st.b[1], BR, maxC > 0 ? "rgb(255," + Math.round(255 - maxC * 200) + "," + Math.round(255 - maxC * 210) + ")" : "#fff", "#000", 2);   // en Power la pelota se pone naranja mientras cargás
  // marcador (arriba, en HTML) con el reloj que va para adelante, como en Haxball
  var du = d.du || 0, el2 = (d.el || 0) / 10, left = du ? Math.max(0, du - el2) : 99, mm = Math.floor(el2 / 60), ss = ("0" + Math.floor(el2 % 60)).slice(-2);
  var sct = d.sc[0] + " - " + d.sc[1], fm = function (x) { return ("0" + Math.floor(x / 60)).slice(-2) + ":" + ("0" + Math.floor(x % 60)).slice(-2); }, tmt = ("0" + mm).slice(-2) + ":" + ss + (d.gd ? " · alargue" : du ? " / " + fm(du) : "") + (d.lim ? " · a " + d.lim : "") + (d.pw ? " · Power" : "") + (d.cb ? " · Comba" : "");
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
View.prototype.destroy = function () { if (window.Hinchada) Hinchada.stop(); this.dead = true; cancelAnimationFrame(this.raf); clearInterval(this.iv); document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize); if (LIVE && this.api.isHost) LIVE = null; };
root.OnlineGames.register("futbol", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
