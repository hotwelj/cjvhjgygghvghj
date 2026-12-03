/* Fall Pibes — show de obstáculos en 3 rondas (carrera, supervivencia y final). El host corre la física. */
(function (root) {
"use strict";

/* ═════════ Mundo y física (pura, sin DOM) ═════════ */
var VH = 560, GY = 470, PW = 30, PH = 44, DT = 1 / 60, G = 2200, RUN = 265, ACC_G = 2600, ACC_A = 1500, JUMP = 790, DIVE_VX = 300, DIVE_VY = -230, FALL_Y = 640;
var COLORS = ["#f472b6", "#38bdf8", "#facc15", "#4ade80", "#fb923c", "#a78bfa", "#f87171", "#2dd4bf"];
var NICKS = ["Rulo", "Pocha", "Tano", "Mecha", "Chelo", "Pipa", "Toto", "Luli"];
var PTS = [10, 8, 6, 5, 4, 3, 2, 1];

function mulberry(seed) { var s = seed >>> 0; return function () { s += 0x6D2B79F5; var t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function rsel(R, a) { return a[Math.floor(R() * a.length)]; }

/* ── Armado de pistas: cada tramo devuelve sus objetos ── */
function seg(L, type) { return L.segs.push(type), L; }
function ground(L, x, w, y, k) { L.o.push({ t: "s", x: x, y: y == null ? GY : y, w: w, h: (k || 160), c: L.c++ % 3 }); }
var TRAMOS = {
  huecos: function (L, R) { var x = L.x, n = 4 + Math.floor(R() * 2); for (var i = 0; i < n; i++) { var w = 110 + R() * 70, gap = 90 + R() * 55, y = GY - (i % 2 ? 30 + R() * 40 : 0); ground(L, x, w, y); x += w + gap; } ground(L, x, 160); L.x = x + 160; },
  molinos: function (L, R) { var x = L.x, len = 760; ground(L, x, len); for (var i = 0; i < 2; i++) L.o.push({ t: "arm", cx: x + 210 + i * 340, cy: GY - 150, L: 140, sp: (i % 2 ? -1 : 1) * (1.15 + R() * 0.45), ph: R() * 6.28 }); L.x = x + len; },
  pendulos: function (L, R) { var x = L.x, len = 780; ground(L, x, len); for (var i = 0; i < 3; i++) L.o.push({ t: "ham", cx: x + 170 + i * 220, cy: 40, L: 384, amp: 0.82, sp: 1.7 + R() * 0.5, ph: i * 2.1 + R() }); L.x = x + len; },
  cinta: function (L, R) { var x = L.x, len = 720; L.o.push({ t: "conv", x: x, y: GY, w: len, h: 160, v: -150 - R() * 40 }); for (var i = 0; i < 3; i++) L.o.push({ t: "s", x: x + 150 + i * 200, y: GY - 34, w: 34, h: 34, c: 4 }); L.x = x + len; },
  moviles: function (L, R) { var x = L.x; ground(L, x, 90); x += 90; var n = 3; for (var i = 0; i < n; i++) { var vert = R() < 0.5; L.o.push({ t: "mov", x: x + 40 + i * 190, y: GY - 10, w: 120, h: 24, ax: vert ? 0 : 55, ay: vert ? 70 : 0, sp: 1.3 + R() * 0.7, ph: R() * 6.28 }); } x += 40 + n * 190 + 40; ground(L, x, 140); L.x = x + 140; },
  caen: function (L, R) { var x = L.x; ground(L, x, 80); x += 80; for (var i = 0; i < 8; i++) L.o.push({ t: "cae", x: x + i * 72, y: GY, w: 68, h: 26, re: 3.2, id: L.tiles++ }); x += 8 * 72; ground(L, x, 140); L.x = x + 140; },
  trampolines: function (L, R) { var x = L.x; ground(L, x, 260); L.o.push({ t: "tramp", x: x + 140, y: GY - 16, w: 90, h: 16 }); ground(L, x + 260, 200, GY - 170, 330); ground(L, x + 460, 300); L.o.push({ t: "tramp", x: x + 500, y: GY - 16, w: 80, h: 16 }); L.o.push({ t: "s", x: x + 650, y: GY - 120, w: 40, h: 120, c: 1 }); L.x = x + 760; },
  empujadores: function (L, R) { var x = L.x, len = 820; ground(L, x, 230); ground(L, x + 330, 230); ground(L, x + 660, 160); for (var i = 0; i < 3; i++) L.o.push({ t: "push", x: x + 120 + i * 270, y: GY - 62, w: 64, h: 50, dx: 120, sp: 1.9 + R() * 0.6, ph: R() * 6.28 }); L.x = x + len; },
  bolas: function (L, R) { var x = L.x, len = 800; ground(L, x, len); L.o.push({ t: "ball", x0: x - 40, x1: x + len + 40, y: GY, r: 34, per: 4.2 - R() * 0.8, n: 3, ph: R() * 4 }); L.x = x + len; },
  escalera: function (L, R) { var x = L.x; for (var i = 0; i < 4; i++) ground(L, x + i * 90, 90, GY - i * 48, 160 + i * 48); ground(L, x + 360, 240, GY - 192, 352); L.o.push({ t: "arm", cx: x + 480, cy: GY - 192 - 140, L: 130, sp: 1.3, ph: R() * 6 }); for (i = 0; i < 4; i++) ground(L, x + 600 + i * 90, 90, GY - (3 - i) * 48, 160 + (3 - i) * 48); L.x = x + 960; }
};
var TR_KEYS = Object.keys(TRAMOS);
function buildRace(seed) {
  var R = mulberry(seed), L = { o: [], x: 0, c: 0, tiles: 0, segs: [], cps: [] };
  ground(L, -200, 760); L.x = 560; L.cps.push({ x: 140, y: GY });
  var pool = TR_KEYS.slice(), picks = [];
  for (var i = 0; i < 6; i++) { var k = pool.splice(Math.floor(R() * pool.length), 1)[0]; picks.push(k); }
  picks.forEach(function (k) { L.cps.push({ x: L.x + 40, y: GY }); ground(L, L.x, 120); L.x += 120; TRAMOS[k](L, R); L.segs.push(k); });
  ground(L, L.x, 560); L.fin = L.x + 140; L.x += 560;
  // los checkpoints tienen que caer sobre piso firme
  L.cps.forEach(function (cp) { cp.y = topAt(L, cp.x) || GY; });
  return { type: "race", o: L.o, w: L.x, fin: L.fin, cps: L.cps, tiles: L.tiles, segs: L.segs, start: [60, 300] };
}
function buildSurvival(seed) {
  var o = [{ t: "s", x: 0, y: GY, w: 1100, h: 160, c: 0 }], R = mulberry(seed), beams = [], t = 3.2, k = 0;
  while (t < 80) { var hi = R() < 0.42 && t > 8, fromL = R() < 0.5, sp = 230 + Math.min(260, t * 4) + R() * 60; beams.push({ t0: t, hi: hi, dir: fromL ? 1 : -1, sp: sp }); t += Math.max(0.9, 2.6 - t * 0.022) + R() * 0.8; if (++k % 6 === 0 && t > 20) beams.push({ t0: t + 0.35, hi: !beams[beams.length - 1].hi, dir: -beams[beams.length - 1].dir, sp: sp }); }
  o.push({ t: "beams", list: beams });
  return { type: "surv", o: o, w: 1100, fin: 0, cps: [], tiles: 0, start: [380, 720], dur: 70 };
}
function buildFinal(seed) {
  var o = [], id = 0, ys = [170, 270, 370, GY];
  ys.forEach(function (y, li) { for (var i = 0; i < 32; i++) o.push({ t: "cae", x: 70 + i * 30, y: y, w: 29, h: 20, re: 0, dl: 0.8, id: id++, lay: li }); });
  return { type: "final", o: o, w: 1100, fin: 0, cps: [], tiles: id, start: [120, 980], dur: 120 };
}
/* estado de los objetos que se mueven (todo depende del tiempo de la ronda: igual en todas las pantallas) */
function movPos(o, t) { var s = Math.sin(t * o.sp + o.ph); return { x: o.x + o.ax * s, y: o.y + o.ay * s, vx: o.ax * o.sp * Math.cos(t * o.sp + o.ph), vy: o.ay * o.sp * Math.cos(t * o.sp + o.ph) }; }
function pushPos(o, t) { var c = (t * o.sp + o.ph) % 6.2832; if (c < 0) c += 6.2832; var e = c < 0.6 ? c / 0.6 : c < 2.2 ? 1 : c < 4 ? 1 - (c - 2.2) / 1.8 : 0; var v = c < 0.6 ? -o.dx / 0.6 * o.sp : c >= 2.2 && c < 4 ? o.dx / 1.8 * o.sp : 0; return { x: o.x - o.dx * e + o.dx, vx: v }; }   // se estira de golpe hacia la izquierda y vuelve despacio
function hamPos(o, t) { var a = o.amp * Math.sin(t * o.sp + o.ph), av = o.amp * o.sp * Math.cos(t * o.sp + o.ph); return { x: o.cx + o.L * Math.sin(a), y: o.cy + o.L * Math.cos(a), vx: o.L * Math.cos(a) * av, vy: -o.L * Math.sin(a) * av, a: a }; }
function ballsAt(o, t) { var out = []; for (var k = 0; k < o.n; k++) { var s = ((t + o.ph + k * o.per / o.n) % o.per) / o.per; out.push({ x: o.x1 - (o.x1 - o.x0) * s, y: o.y - o.r, r: o.r, rot: -s * (o.x1 - o.x0) / o.r }); } return out; }
function beamsAt(o, t) { var out = []; o.list.forEach(function (b) { if (t < b.t0) return; var x = b.dir > 0 ? -60 + (t - b.t0) * b.sp : 1160 - (t - b.t0) * b.sp; if (x < -80 || x > 1180) return; out.push({ x: x, y: b.hi ? GY - 118 : GY - 40, h: b.hi ? 30 : 26, w: 120, dir: b.dir, sp: b.sp, hi: b.hi }); }); return out; }
function tileGone(st, o, t) { var s = st[o.id]; if (s == null || s < 0) return false; var since = t - s, dl = o.dl || 0.5; if (since < dl) return false; return o.re ? since < dl + o.re : true; }
function solids(lv, t, st) {                       // rectángulos sólidos en el instante t
  var out = [];
  lv.o.forEach(function (o) {
    if (o.t === "s" || o.t === "conv" || o.t === "tramp") out.push({ x: o.x, y: o.y, w: o.w, h: o.h, o: o, vx: 0, vy: 0 });
    else if (o.t === "mov") { var m = movPos(o, t); out.push({ x: m.x, y: m.y, w: o.w, h: o.h, o: o, vx: m.vx, vy: m.vy }); }
    else if (o.t === "cae" && !tileGone(st, o, t)) out.push({ x: o.x, y: o.y, w: o.w, h: o.h, o: o, vx: 0, vy: 0 });
    else if (o.t === "push") { var p = pushPos(o, t); out.push({ x: p.x, y: o.y, w: o.w, h: o.h, o: o, vx: p.vx, vy: 0 }); }
  });
  return out;
}
function topAt(L, x) { var best = null; L.o.forEach(function (o) { if ((o.t === "s" || o.t === "conv") && x >= o.x && x <= o.x + o.w) if (best == null || o.y < best) best = o.y; }); return best; }

function newPlayer() { return { x: 0, y: GY, vx: 0, vy: 0, gr: false, gobj: null, dive: false, getup: 0, stun: 0, coy: 0, jbuf: 0, inp: 0, jc: 0, jcSeen: 0, dc: 0, dcSeen: 0, face: 1, resp: 0, cp: 0, fin: -1, out: -1, anim: 0, land: 0, prog: 0 }; }
/* un paso de física para todos los jugadores. Devuelve eventos */
function stepPlayers(w, lv, t) {
  var ev = [], ps = w.players, sol = solids(lv, t, w.tiles), haz = hazards(lv, t);
  ps.forEach(function (p, i) {
    if (p.fin >= 0 || p.out >= 0) { if (p.fin >= 0) { p.vx *= 0.9; p.x += p.vx * DT; } return; }
    if (p.resp > 0) { p.resp -= DT; if (p.resp <= 0) { var cp = lv.cps[p.cp] || { x: lv.start[0], y: GY }; p.x = cp.x + (i % 4) * 14; p.y = cp.y - 2; p.vx = p.vy = 0; p.stun = 0; p.dive = false; p.blink = 1.2; } return; }
    if (p.blink > 0) p.blink -= DT;
    var inp = p.inp, want = ((inp & 2) ? 1 : 0) - ((inp & 1) ? 1 : 0);
    if (p.jc !== p.jcSeen) { p.jcSeen = p.jc; p.jbuf = 0.13; }
    if (p.dc !== p.dcSeen) { p.dcSeen = p.dc; if (!p.gr && !p.dive && p.stun <= 0) { p.dive = true; p.vx = (p.face || 1) * Math.max(Math.abs(p.vx), DIVE_VX); p.vy = Math.min(p.vy, 0) + DIVE_VY; ev.push(["dive", i]); } }
    if (p.jbuf > 0) p.jbuf -= DT; if (p.coy > 0) p.coy -= DT; if (p.stun > 0) p.stun -= DT; if (p.getup > 0) p.getup -= DT;
    var ctrl = p.stun > 0 ? 0.25 : p.getup > 0 ? 0 : p.dive ? 0.15 : 1;
    if (want) p.face = want;
    var tv = want * RUN, acc = (p.gr ? ACC_G : ACC_A) * ctrl;
    if (p.vx < tv) p.vx = Math.min(tv, p.vx + acc * DT); else if (p.vx > tv) p.vx = Math.max(tv, p.vx - acc * DT * (p.gr || !want ? 1 : 0.4));
    if (p.jbuf > 0 && (p.gr || p.coy > 0) && p.getup <= 0 && p.stun <= 0) { p.vy = -JUMP; p.gr = false; p.coy = 0; p.jbuf = 0; ev.push(["jump", i]); }
    if (!(inp & 4) && p.vy < -260 && !p.dive) p.vy += G * DT * 1.2;               // salto corto si soltás
    p.vy = Math.min(1300, p.vy + G * DT);
    // si estoy parado sobre algo que se mueve o una cinta, me lleva
    var carry = 0; if (p.gr && p.gobj) { if (p.gobj.o.t === "conv") carry = p.gobj.o.v; else carry = p.gobj.vx || 0; }
    var wasGr = p.gr; p.gr = false; p.gobj = null;
    // movimiento horizontal y choques
    p.x += (p.vx + carry) * DT;
    sol.forEach(function (s) { if (overlap(p, s)) { if (p.x < s.x + s.w / 2) p.x = s.x - PW / 2 - 0.01; else p.x = s.x + s.w + PW / 2 + 0.01; if (s.vx && Math.sign(s.vx) === Math.sign(p.x - (s.x + s.w / 2))) { p.vx = s.vx * 1.3; p.stun = Math.max(p.stun, 0.25); } else p.vx = 0; } });
    // vertical
    p.y += p.vy * DT;
    sol.forEach(function (s) {
      if (!overlap(p, s)) return;
      if (p.vy >= 0 && p.y - p.vy * DT - (s.vy || 0) * DT <= s.y + 6) {          // aterrizo arriba
        p.y = s.y; if (p.vy > 520) { p.land = 0.18; ev.push(["land", i]); } p.vy = 0; p.gr = true; p.gobj = s;
        if (s.o.t === "tramp") { p.vy = -1180; p.gr = false; ev.push(["boing", i]); }
        if (s.o.t === "cae" && (w.tiles[s.o.id] == null || w.tiles[s.o.id] < 0 || (s.o.re && t - w.tiles[s.o.id] > (s.o.dl || 0.5) + s.o.re))) { w.tiles[s.o.id] = t; ev.push(["tile", s.o.id]); }
      } else if (p.vy < 0) { p.y = s.y + s.h + PH; p.vy = 0; }
    });
    if (p.gr) { p.coy = 0.1; if (p.dive) { p.dive = false; p.getup = 0.32; } }
    else if (wasGr) p.coy = 0.1;
    // obstáculos que empujan
    haz.forEach(function (h) { var k = h.hit(p); if (k) { p.vx = k[0]; p.vy = k[1]; p.stun = 0.55; p.dive = false; p.gr = false; ev.push(["bonk", i]); } });
    p.anim += Math.abs(p.vx) * DT * 0.05; if (p.land > 0) p.land -= DT;
    // me caí
    if (p.y > FALL_Y) {
      if (lv.type === "race") { p.resp = 0.9; ev.push(["fall", i]); }
      else { p.out = t; ev.push(["out", i]); }
    }
    if (lv.type === "race") { for (var c = lv.cps.length - 1; c > p.cp; c--) if (p.x > lv.cps[c].x && p.gr) { p.cp = c; break; } p.prog = Math.max(0, Math.min(1, p.x / lv.fin)); }
  });
  // empujones entre jugadores (se chocan de costado)
  for (var a = 0; a < ps.length; a++) for (var b = a + 1; b < ps.length; b++) {
    var A = ps[a], B = ps[b]; if (A.resp > 0 || B.resp > 0 || A.fin >= 0 || B.fin >= 0 || A.out >= 0 || B.out >= 0) continue;
    var dx = B.x - A.x, dy = (B.y - PH / 2) - (A.y - PH / 2);
    if (Math.abs(dx) < PW && Math.abs(dy) < PH * 0.8) { var o = (PW - Math.abs(dx)) / 2 * (dx < 0 ? -1 : 1); A.x -= o; B.x += o; var dv = (A.vx - B.vx) * 0.5; if (dv * (dx > 0 ? 1 : -1) > 0) { A.vx -= dv; B.vx += dv; } if (A.dive && Math.abs(A.vx) > 200) { B.vx += A.vx * 0.6; B.stun = 0.3; } if (B.dive && Math.abs(B.vx) > 200) { A.vx += B.vx * 0.6; A.stun = 0.3; } }
  }
  return ev;
}
function overlap(p, s) { return p.x + PW / 2 > s.x && p.x - PW / 2 < s.x + s.w && p.y > s.y && p.y - PH < s.y + s.h; }
function hazards(lv, t) {
  var out = [];
  lv.o.forEach(function (o) {
    if (o.t === "arm") { var a = t * o.sp + o.ph; [0, Math.PI].forEach(function (off) { var ang = a + off, ex = o.cx + Math.cos(ang) * o.L, ey = o.cy + Math.sin(ang) * o.L;
      out.push({ hit: function (p) { var px = p.x, py = p.y - PH / 2, d = segDist(px, py, o.cx, o.cy, ex, ey); if (d.d > 11 + PW / 2) return null; var r = d.t * o.L, tvx = -Math.sin(ang) * o.sp * r, tvy = Math.cos(ang) * o.sp * r; var sg = Math.abs(tvx) > 40 ? Math.sign(tvx) : (px < o.cx ? -1 : 1); return [sg * Math.max(380, Math.abs(tvx) * 1.6), -360 + Math.min(0, tvy)]; } }); }); }
    else if (o.t === "ham") { var hp = hamPos(o, t); out.push({ hit: function (p) { var dx = p.x - hp.x, dy = (p.y - PH / 2) - hp.y; if (dx * dx + dy * dy > Math.pow(32 + PW / 2, 2)) return null; var sg = Math.abs(hp.vx) > 30 ? Math.sign(hp.vx) : Math.sign(dx) || 1; return [sg * 640, -420]; } }); }
    else if (o.t === "ball") ballsAt(o, t).forEach(function (bl) { out.push({ hit: function (p) { var dx = p.x - bl.x, dy = (p.y - PH / 2) - bl.y; if (dx * dx + dy * dy > Math.pow(bl.r + PW / 2 - 2, 2)) return null; return [-520, -440]; } }); });
    else if (o.t === "beams") beamsAt(o, t).forEach(function (bm) { out.push({ hit: function (p) { if (p.x + PW / 2 < bm.x || p.x - PW / 2 > bm.x + bm.w || p.y < bm.y || p.y - PH > bm.y + bm.h) return null; return [bm.dir * Math.max(560, bm.sp * 1.5), -380]; } }); });
  });
  return out;
}
function segDist(px, py, ax, ay, bx, by) { var vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l)) : 0, cx = ax + vx * t, cy = ay + vy * t; return { d: Math.hypot(px - cx, py - cy), t: t }; }

var core = { VH: VH, GY: GY, PW: PW, PH: PH, DT: DT, COLORS: COLORS, NICKS: NICKS, PTS: PTS, buildRace: buildRace, buildSurvival: buildSurvival, buildFinal: buildFinal, stepPlayers: stepPlayers, solids: solids, hazards: hazards, movPos: movPos, pushPos: pushPos, hamPos: hamPos, ballsAt: ballsAt, beamsAt: beamsAt, tileGone: tileGone, newPlayer: newPlayer, mulberry: mulberry, JUMP: JUMP, G: G, RUN: RUN, FALL_Y: FALL_Y };

/* ═════════ Compus ═════════
   Prueban mentalmente qué pasaría con cada movida (seguir, frenar, saltar, saltar y tirarse) usando la misma física y
   el movimiento de los obstáculos, y eligen la que no las mata y más las acerca. Cada una tiene su carácter: apurada o prudente. */
var CPU_CFG = {
  facil: { every: 9, err: 0.32, hor: 0.6, mistake: 0.12, wait: 0.5 },
  normal: { every: 5, err: 0.14, hor: 0.85, mistake: 0.04, wait: 0.25 },
  dificil: { every: 3, err: 0.04, hor: 1.05, mistake: 0.01, wait: 0.12 }
};
var SDT = 1 / 30;
function simAct(lv, w, t0, p, act, hor, cache) {
  // act: { dir: -1|0|1, jump: bool, dive: seg (tiempo) o -1 }
  var x = p.x, y = p.y, vx = p.vx, vy = p.vy, gr = p.gr, dived = false, n = Math.round(hor / SDT), carry = 0, stun = p.stun > 0 ? p.stun : 0, hits = 0, trig = {};
  if (act.jump && (gr || p.coy > 0)) { vy = -JUMP; gr = false; }
  for (var k = 1; k <= n; k++) {
    var tt = t0 + k * SDT, S = cache.sol(k, tt), Hz = cache.haz(k, tt);
    var tv = act.dir * RUN; if (stun > 0) stun -= SDT; else vx += Math.max(-1, Math.min(1, (tv - vx) / 80)) * 80 * (gr ? 1 : 0.6);
    if (act.dive >= 0 && !dived && !gr && k * SDT >= act.dive) { dived = true; vx = act.dir * Math.max(Math.abs(vx), 300) || 300; vy = Math.min(vy, 0) - 230; }
    vy = Math.min(1300, vy + G * SDT);
    if (act.edge && gr && stun <= 0 && !edgeOk(S, x, y, act.dir)) { vy = -JUMP; gr = false; }        // al llegar al borde, salta
    var px = x + (vx + carry) * SDT, py = y + vy * SDT, landed = false;
    for (var i = 0; i < S.length; i++) { var s = S[i]; if (s.o.t === "cae" && trig[s.o.id] != null && tt - trig[s.o.id] > (s.o.dl || 0.5)) continue;   // baldosas que pisé en la simulación también se caen
      if (px + PW / 2 > s.x && px - PW / 2 < s.x + s.w && py > s.y && py - PH < s.y + s.h) {
      if (vy >= 0 && y <= s.y + 8) { py = s.y; vy = 0; landed = true; carry = s.o.t === "conv" ? s.o.v : (s.vx || 0); if (s.o.t === "tramp") { vy = -1180; landed = false; } if (s.o.t === "cae" && trig[s.o.id] == null && !(w.tiles[s.o.id] >= 0)) trig[s.o.id] = tt; if (s.o.t === "cae" && s.o.re === 0 && w.tiles[s.o.id] != null && w.tiles[s.o.id] >= 0 && tt - w.tiles[s.o.id] > 0.3) return { dead: true, k: k, x: px }; }
      else if (vy < 0 && y - PH >= s.y + s.h - 4) { py = s.y + s.h + PH; vy = 0; }
      else { px = x; vx = 0; } } }
    x = px; y = py; gr = landed; if (!gr) carry = 0;
    if (stun <= 0) for (var h = 0; h < Hz.length; h++) { var kb = Hz[h].hit({ x: x, y: y }); if (kb) { vx = kb[0]; vy = kb[1]; gr = false; stun = 0.55; hits++; break; } }   // un golpe no mata: te empuja (y puede tirarte al vacío)
    if (y > FALL_Y - 40) return { dead: true, k: k, x: x };
  }
  return { dead: false, x: x, y: y, gr: gr, hits: hits };
}
function edgeOk(S, x, y, dir) {                   // ¿hay piso un poco más adelante?
  var fx = x + dir * (PW / 2 + 14);
  for (var i = 0; i < S.length; i++) { var s = S[i]; if (fx >= s.x && fx <= s.x + s.w && s.y >= y - 4 && s.y <= y + 10) return true; }
  return false;
}
function SimCache(lv, w, t0) { var so = [], hz = []; this.sol = function (k, tt) { return so[k] || (so[k] = solids(lv, tt, w.tiles)); }; this.haz = function (k, tt) { return hz[k] || (hz[k] = hazards(lv, tt)); }; }
function Cpu(idx, dif) { var R = Math.random; this.i = idx; this.c = CPU_CFG[dif] || CPU_CFG.normal; this.tick = idx; this.jc = 0; this.dc = 0; this.apuro = 0.3 + R() * 0.7; this.goalX = 550; this.wander = 0; this.plan = null; }
Cpu.prototype.think = function (w, lv, t, cache) {
  var p = w.players[this.i], c = this.c; if (p.fin >= 0 || p.out >= 0 || p.resp > 0) { p.inp = 0; return; }
  if (++this.tick % c.every) { if (this.plan && this.plan.dive >= 0 && !p.gr && t >= this.plan.diveAt && !this.plan.dived) { this.plan.dived = true; this.dc++; p.dc = this.dc; } return; }
  // a dónde quiero ir
  var gx;
  if (lv.type === "race") gx = lv.fin + 600;
  else if (lv.type === "surv") { if (t > this.wander) { this.wander = t + 1.5 + Math.random() * 2; this.goalX = 450 + Math.random() * 200; } gx = this.goalX; }
  else { gx = this.finalTarget(w, lv, t, p); }
  var toward = gx > p.x + 6 ? 1 : gx < p.x - 6 ? -1 : 0;
  var acts = [{ dir: toward, jump: false, dive: -1 }, { dir: 0, jump: false, dive: -1 }, { dir: toward, jump: true, dive: -1 }, { dir: 0, jump: true, dive: -1 }, { dir: -toward || -1, jump: false, dive: -1 }];
  acts.unshift({ dir: toward, jump: false, dive: -1, edge: true });
  if (lv.type === "race") acts.push({ dir: 1, jump: true, dive: 0.32 }, { dir: 1, jump: true, dive: 0.18 }, { dir: 1, jump: false, dive: 0.25, edge: true });
  var best = null, self = this;
  acts.forEach(function (a) {
    var r = simAct(lv, w, t, p, a, c.hor, cache), sc;
    if (r.dead) sc = -1000 + r.k;                                              // más tarde se muere, menos mala
    else { sc = (lv.type === "race" ? (r.x - p.x) * 0.06 : -Math.abs(gx - r.x) * 0.05) - r.hits * 12; if (!a.dir && lv.type === "race") sc -= 4 * self.apuro; if (a.jump && lv.type !== "race") sc -= lv.type === "final" ? 6 : 1.5; if (a.dive >= 0) sc -= 3; if (lv.type === "final") { if (r.gr && self.badFloor(w, lv, t, r.x, r.y)) sc -= 30; sc -= Math.max(0, r.y - p.y) * 0.45; } }   // en la final, bajar de piso cuesta caro
    sc += (Math.random() - 0.5) * c.err * 20; a._sc = sc; a._r = r;
    if (!best || sc > best.sc) best = { sc: sc, a: a };
  });
  var a = best.a;
  if (Math.random() < c.mistake) a = acts[Math.floor(Math.random() * acts.length)];   // error humano de vez en cuando
  var inp = a.dir > 0 ? 2 : a.dir < 0 ? 1 : 0;
  var edgeNow = a.edge && p.gr && !edgeOk(cache.sol(1, t + SDT), p.x + p.vx * DT * c.every * 1.2, p.y, a.dir || 1);
  if ((a.jump || edgeNow) && (p.gr || p.coy > 0)) { this.jc++; p.jc = this.jc; inp |= 4; }
  if (!p.gr && p.vy < 0) inp |= 4;
  this.plan = a.dive >= 0 ? { dive: a.dive, diveAt: t + a.dive + (a.edge ? 0.15 : 0), dived: false } : null;
  p.inp = inp;
};
Cpu.prototype.badFloor = function (w, lv, t, x, y) { for (var i = 0; i < lv.o.length; i++) { var o = lv.o[i]; if (o.t === "cae" && Math.abs(o.y - y) < 3 && x >= o.x - 4 && x <= o.x + o.w + 4) return w.tiles[o.id] != null && w.tiles[o.id] >= 0; } return false; };
Cpu.prototype.finalTarget = function (w, lv, t, p) {
  // la baldosa sana más cercana en mi piso; si no queda ninguna, me dejo caer
  var best = null, bd = 1e9; lv.o.forEach(function (o) { if (o.t !== "cae" || tileGone(w.tiles, o, t) || (w.tiles[o.id] != null && w.tiles[o.id] >= 0)) return; var d = Math.abs(o.x + o.w / 2 - p.x) + Math.abs(o.y - p.y) * 2.5; if (d < bd) { bd = d; best = o; } });
  return best ? best.x + best.w / 2 + (Math.random() - 0.5) * 10 : p.x;
};

/* ═════════ Host ═════════ */
var LIVE = null;
function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }
function Host(api) { this.api = api; this.seats = api.seats; var o = api.opts || {}; this.show = o.show || "completo"; this.dif = o.dif || "normal"; this.cpuSeats = o.cpu || []; }
Host.prototype.start = function () {
  var self = this, o = this.api.opts || {}, names = this.seats.slice(), cpus = [];
  this.seats.forEach(function (u, i) { if (self.cpuSeats.indexOf(u) > -1) { cpus.push(i); names[i] = NICKS[(i + 1) % NICKS.length]; } });
  if (o.relleno && !this.cpuSeats.length) { var want = Math.max(this.seats.length, o.total || 6), k = 0; while (names.length < want) { names.push(NICKS[k++ % NICKS.length]); cpus.push(names.length - 1); } }
  this.names = names; this.cpuIdx = cpus; this.colors = names.map(function (n, i) { return COLORS[i % COLORS.length]; });
  this.rounds = this.show === "carreras" ? ["race", "race", "race"] : this.show === "una" ? ["race"] : this.show === "__surv" ? ["surv"] : this.show === "__final" ? ["final"] : ["race", "surv", "final"];
  this.total = names.map(function () { return 0; }); this.ri = -1; this.n = 0; this.paused = null; this.over = null; this.ev = []; this.evId = 0; this.acc = 0; this.last = now(); this.seed = o.seed || Math.floor(Math.random() * 1e9);
  LIVE = this; root.__fpLive = this; this.nextRound(); this.timer = this.api.interval(function () { self.tick(); }, 8);
};
Host.prototype.nextRound = function () {
  this.ri++; if (this.ri >= this.rounds.length) { this.ph = "over"; var max = Math.max.apply(null, this.total); this.over = { w: this.total.map(function (v, i) { return v === max ? i : -1; }).filter(function (i) { return i >= 0; }) }; this.pushFull(); return; }
  var type = this.rounds[this.ri], seed = this.seed + this.ri * 7919, self = this;
  this.lv = type === "race" ? buildRace(seed) : type === "surv" ? buildSurvival(seed) : buildFinal(seed);
  this.w = { players: this.names.map(function () { return newPlayer(); }), tiles: {} };
  var n = this.names.length, s0 = this.lv.start[0], s1 = this.lv.start[1];
  this.w.players.forEach(function (p, i) { p.x = s0 + (s1 - s0) * (n > 1 ? i / (n - 1) : 0.5); p.y = self.lv.type === "final" ? 170 : GY; p.face = 1; });
  this.cpus = this.cpuIdx.map(function (i) { return new Cpu(i, self.dif); });
  this.t = 0; this.ph = "intro"; this.phT = 3.2; this.order = []; this.outOrder = []; this.rpts = null; this.firstFin = -1;
  this.pushFull();
};
Host.prototype.tick = function () {
  var t = now(), dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
  if (this.over || this.paused) return;
  this.acc += dt; var steps = 0;
  while (this.acc >= DT && steps < 6) { this.acc -= DT; steps++; this.fixed(); }
  if (steps) { this.n++; if (this.n % 2 === 0) this.api.all(this.snap(), true); }
};
Host.prototype.evt = function (type, a) { this.evId++; this.ev.push([this.evId, type, a == null ? -1 : a]); if (this.ev.length > 14) this.ev.shift(); };
Host.prototype.fixed = function () {
  var self = this, w = this.w, lv = this.lv;
  if (this.ph === "intro") { this.phT -= DT; if (this.phT <= 0) { this.ph = "count"; this.phT = 3; this.pushFull(); } return; }
  if (this.ph === "count") { this.phT -= DT; w.players.forEach(function (p) { p.inp = 0; }); if (this.phT <= 0) { this.ph = "run"; this.evt("go"); this.pushFull(); } return; }
  if (this.ph === "end") { this.phT -= DT; this.t += DT; stepPlayers(w, lv, this.t); if (this.phT <= 0) this.nextRound(); return; }
  if (this.ph !== "run") return;
  this.t += DT;
  var cache = new SimCache(lv, w, this.t); this.cpus.forEach(function (c) { c.think(w, lv, self.t, cache); });
  stepPlayers(w, lv, this.t).forEach(function (e) { self.evt(e[0], e[1]); if (e[0] === "out") self.outOrder.push(e[1]); });
  if (lv.type === "race") {
    w.players.forEach(function (p, i) { if (p.fin < 0 && p.resp <= 0 && p.x >= lv.fin) { p.fin = self.t; self.order.push(i); self.evt("fin", i); if (self.firstFin < 0) self.firstFin = self.t; } });
    var humansLeft = w.players.some(function (p, i) { return p.fin < 0 && self.cpuIdx.indexOf(i) < 0 && self.api.online(self.seats[i]); });
    var allDone = this.order.length === w.players.length;
    if (allDone || (this.firstFin >= 0 && this.t - this.firstFin > (humansLeft ? 30 : 8)) || this.t > 170) this.endRound();
  } else {
    var alive = w.players.filter(function (p) { return p.out < 0; }).length;
    if ((w.players.length > 1 && alive <= 1) || alive === 0 || this.t >= lv.dur) this.endRound();
  }
};
Host.prototype.endRound = function () {
  var self = this, w = this.w, n = w.players.length, place = [];
  if (this.lv.type === "race") {
    place = this.order.slice(); w.players.map(function (p, i) { return { i: i, x: p.x }; }).filter(function (r) { return place.indexOf(r.i) < 0; }).sort(function (a, b) { return b.x - a.x; }).forEach(function (r) { place.push(r.i); });
  } else {
    var alive = w.players.map(function (p, i) { return i; }).filter(function (i) { return w.players[i].out < 0; });
    place = alive.concat(this.outOrder.slice().reverse());
  }
  var rp = this.names.map(function () { return 0; });
  place.forEach(function (i, k) { var pts = PTS[k] || 0; if (self.lv.type !== "race" && w.players[i].out < 0) pts = PTS[0]; if (self.lv.type === "race" && w.players[i].fin < 0) pts = Math.min(pts, 2); rp[i] = pts; });
  this.rpts = rp; this.place = place; rp.forEach(function (v, i) { self.total[i] += v; });
  this.ph = "end"; this.phT = 4.2; this.evt("end"); this.pushFull();
};
Host.prototype.snap = function (full) {
  var w = this.w, r = Math.round, self = this;
  var s = { k: "s", n: this.n, ph: this.ph, ri: this.ri, rn: this.rounds.length, rt: this.lv ? this.lv.type : "", t: Math.round((this.t || 0) * 100) / 100, cnt: this.ph === "count" ? Math.ceil(this.phT) : 0,
    tiles: w ? w.tiles : {}, ev: this.ev, names: this.names, colors: this.colors, cpu: this.cpuIdx, tot: this.total, rp: this.ph === "end" ? this.rpts : null, place: this.ph === "end" ? this.place : null, order: this.order, over: this.over, paused: this.paused,
    p: w ? w.players.map(function (p) { return [r(p.x), r(p.y), r(p.vx), r(p.vy), p.face, (p.gr ? 1 : 0) | (p.dive ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (p.resp > 0 || p.blink > 0 ? 8 : 0) | (p.fin >= 0 ? 16 : 0) | (p.out >= 0 ? 32 : 0) | (p.getup > 0 ? 64 : 0) | (p.land > 0 ? 128 : 0)]; }) : [] };
  if (full) s.lv = this.lv;
  return s;
};
Host.prototype.pushFull = function () { var s = this.snap(true); s.full = true; this.api.all(s); };
Host.prototype.onMsg = function (from, d) {
  var i = this.seats.indexOf(from); if (i < 0 || !d || d.k !== "i" || !this.w || this.cpuIdx.indexOf(i) > -1) return;
  var p = this.w.players[i]; p.inp = (d.b | 0) & 15; if (Number.isInteger(d.jc)) p.jc = d.jc; if (Number.isInteger(d.dc)) p.dc = d.dc;
};
Host.prototype.onLeave = function (u) { var i = this.seats.indexOf(u); if (i > -1 && this.w) this.w.players[i].inp = 0; };   // la carrera sigue: el que se fue queda quieto
Host.prototype.onRejoin = function (u) { this.pushFull(); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host, Cpu: Cpu, simAct: simAct, SimCache: SimCache }; return; }

/* ═════════ Vista ═════════ */
var RNAME = { race: "Carrera de obstáculos", surv: "La Barredora", final: "Final: Pisos que se caen" };
var RHINT = { race: "Llegá a la meta. Si te caés, volvés al último banderín.", surv: "Que no te tiren: saltá las barras bajas y no saltes con las altas.", final: "Las baldosas se caen cuando las pisás. El último en pie gana." };
function View(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.bits = 0; this.jc = 0; this.dc = 0; this.buf = []; this.last = null; this.lv = null; this.evSeen = 0;
  this.parts = []; this.camX = 0; this.ov = null; this.clouds = []; for (var i = 0; i < 9; i++) this.clouds.push({ x: Math.random() * 1600, y: 30 + Math.random() * 140, s: 0.6 + Math.random() * 0.8 });
  var w = el("div", "g-wrap fp"), stage = el("div", "fp-stage"); this.cv = el("canvas", "fp-cv"); this.cv.setAttribute("aria-label", "Pista de Fall Pibes"); stage.appendChild(this.cv);
  this.msg = el("div", "fp-msg on-hidden"); this.msg.setAttribute("aria-live", "polite"); stage.appendChild(this.msg);
  var fs = el("button", "pz-fs", "⛶"); fs.type = "button"; fs.title = "Pantalla completa"; fs.setAttribute("aria-label", "Pantalla completa");
  fs.onclick = function () { if (document.fullscreenElement) document.exitFullscreen(); else if (stage.requestFullscreen) stage.requestFullscreen().then(function () { try { screen.orientation.lock("landscape"); } catch (e) {} }).catch(function () {}); };
  stage.appendChild(fs); stage.appendChild(el("div", "on-rotate", "📱↻ Girá el celu para jugar mejor"));
  var pad = el("div", "fp-pad"), mk = function (cls, label, aria, down, up) { var b = el("button", "cz-b " + cls, label); b.type = "button"; b.setAttribute("aria-label", aria);
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch (x) {} down(); });
    var off = function () { b.classList.remove("on"); if (up) up(); }; b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("contextmenu", function (e) { e.preventDefault(); }); return b; };
  var lp = el("div", "cz-side"), rp = el("div", "cz-side");
  lp.appendChild(mk("l", "◀", "Izquierda", function () { self.setBit(1, true); }, function () { self.setBit(1, false); })); lp.appendChild(mk("r", "▶", "Derecha", function () { self.setBit(2, true); }, function () { self.setBit(2, false); }));
  rp.appendChild(mk("k", "Tirarse", "Tirarse de cabeza", function () { self.dive(); })); rp.appendChild(mk("j", "▲", "Saltar", function () { self.jump(true); }, function () { self.jump(false); }));
  pad.appendChild(lp); pad.appendChild(rp); stage.appendChild(pad);
  this.help = el("p", "pz-help", "Correr: ← → o A D · Saltar: ↑, W o Espacio (si lo mantenés, saltás más alto) · Tirarse de cabeza en el aire: ↓, S o Shift (llegás más lejos o empujás a otro)");
  w.appendChild(stage); w.appendChild(this.help); rootEl.appendChild(w); this.w = w; this.stage = stage;
  this.ctx = this.cv.getContext("2d");
  this.onKey = function (e) {
    var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    var k = e.key, down = e.type === "keydown";
    if (k === "ArrowLeft" || k === "a" || k === "A") { e.preventDefault(); self.setBit(1, down); }
    else if (k === "ArrowRight" || k === "d" || k === "D") { e.preventDefault(); self.setBit(2, down); }
    else if (k === "ArrowUp" || k === "w" || k === "W" || k === " ") { e.preventDefault(); if (!e.repeat) self.jump(down); }
    else if (k === "ArrowDown" || k === "s" || k === "S" || k === "Shift") { e.preventDefault(); if (down && !e.repeat) self.dive(); }
  };
  document.addEventListener("keydown", this.onKey); document.addEventListener("keyup", this.onKey);
  this.onBlur = function () { self.bits = 0; self.send(); }; window.addEventListener("blur", this.onBlur);
  this.resize = function () { var r = self.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return; self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.height * dpr || r.width * 9 / 16 * dpr); self.scale = self.cv.height / VH; self.vw = self.cv.width / self.scale; };
  window.addEventListener("resize", this.resize); this.resize();
  this.iv = setInterval(function () { self.send(); }, 100);
  var loop = function () { if (self.dead) return; self.draw(); self.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop);
}
View.prototype.setBit = function (b, on) { var nb = on ? this.bits | b : this.bits & ~b; if (nb !== this.bits) { this.bits = nb; this.send(); } };
View.prototype.jump = function (down) { if (down) { this.jc = (this.jc + 1) % 1000; this.bits |= 4; } else this.bits &= ~4; this.send(); };
View.prototype.dive = function () { this.dc = (this.dc + 1) % 1000; this.send(); };
View.prototype.send = function () { if (this.my < 0) return; this.api.act({ k: "i", b: this.bits, jc: this.jc, dc: this.dc }, true); };
View.prototype.pause = function () { this.bits = 0; this.send(); };
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var t = performance.now();
  if (d.lv) { this.lv = d.lv; this.buf = []; this.parts = []; }
  if (this.last && d.n < this.last.n && !d.full) return;
  this.buf.push({ t: t, s: d }); while (this.buf.length > 12) this.buf.shift();
  var prev = this.last; this.last = d; root.__fpLast = d; this.events(d, prev);
  if (d.over && !this.ov) this.final(d); if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.events = function (d, prev) {
  var api = this.api, self = this, rm = api.rm, P = d.p;
  (d.ev || []).forEach(function (e) {
    if (e[0] <= self.evSeen) return; self.evSeen = e[0]; if (!prev) return;
    var p = P[e[2]], mine = e[2] === self.my;
    if (e[1] === "jump" && mine) api.sfx("tick");
    else if (e[1] === "land" && p && !rm) for (var i = 0; i < 6; i++) self.parts.push({ x: p[0] + (Math.random() - 0.5) * 20, y: p[1], vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 80, c: "rgba(255,255,255,.8)", life: 0.4, s: 4 });
    else if (e[1] === "boing") api.sfx("turn");
    else if (e[1] === "bonk") { if (mine || Math.abs((p ? p[0] : 0) - self.camX - self.vw / 2) < 500) api.sfx("hit"); if (p && !rm) for (var j = 0; j < 8; j++) self.parts.push({ x: p[0], y: p[1] - 30, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 260, c: "#fde047", life: 0.5, s: 5, star: true }); }
    else if (e[1] === "fall" || e[1] === "out") { if (mine) api.sfx("lose"); else api.sfx("miss"); if (p && !rm) for (var k = 0; k < 14; k++) self.parts.push({ x: p[0], y: Math.min(p[1], 600), vx: (Math.random() - 0.5) * 260, vy: -200 - Math.random() * 260, c: "#f472b6", life: 0.8, s: 6 }); }
    else if (e[1] === "fin") { api.sfx(mine ? "win" : "place"); if (p && !rm) for (var q = 0; q < 40; q++) self.parts.push({ x: p[0], y: p[1] - 40, vx: (Math.random() - 0.5) * 500, vy: -Math.random() * 500, c: ["#f472b6", "#facc15", "#38bdf8", "#4ade80"][q % 4], life: 1.4, s: 5 }); if (mine) api.sys("🏁 ¡Llegaste " + d.order.length + "º!"); }
    else if (e[1] === "go") api.sfx("bell");
    else if (e[1] === "dive" && mine) api.sfx("click");
    else if (e[1] === "end") api.sfx("bell");
  });
  var m = this.msg, show = function (big, small, cls) { m.innerHTML = ""; m.className = "fp-msg" + (cls ? " " + cls : ""); m.appendChild(api.el("b", null, big)); if (small) m.appendChild(api.el("span", null, small)); };
  if (d.ph === "intro") show("Ronda " + (d.ri + 1) + " de " + d.rn, RNAME[d.rt] + " · " + RHINT[d.rt], "intro");
  else if (d.ph === "count") show(String(d.cnt), RNAME[d.rt]);
  else if (d.ph === "end" && d.place) { var pos = d.place.indexOf(this.my); show(pos === 0 ? "¡Primero!" : pos >= 0 ? (pos + 1) + "º puesto" : "Fin de la ronda", "+" + (d.rp && this.my >= 0 ? d.rp[this.my] : 0) + " puntos · " + (d.ri + 1 < d.rn ? "sigue: " + RNAME[["race", "surv", "final"][Math.min(2, d.ri + 1)]] : "¡se termina el show!"), "end"); }
  else if (prev && prev.ph === "count" && d.ph === "run") { show("¡YA!", ""); setTimeout(function () { if (self.last && self.last.ph === "run") m.className = "fp-msg on-hidden"; }, 700); }
  else if (d.ph === "run" && prev && prev.ph === "run") { /* nada */ }
  else if (d.ph !== "run") m.className = "fp-msg on-hidden";
};
View.prototype.state = function () {
  if (this.api.isHost && LIVE && LIVE.w && LIVE.lv === this.lv) { var s = LIVE.snap(false); return { p: s.p, t: s.t, s: this.last }; }
  var B = this.buf; if (!B.length) return null;
  var rt = performance.now() - 70, i = B.length - 1; while (i > 0 && B[i - 1].t > rt) i--;
  var a = B[Math.max(0, i - 1)], c = B[i]; if (a === c || rt >= c.t) return { p: c.s.p, t: c.s.t, s: this.last };
  var f = Math.max(0, Math.min(1, (rt - a.t) / ((c.t - a.t) || 1))), L = function (x, y) { return x + (y - x) * f; };
  return { t: L(a.s.t, c.s.t), p: c.s.p.map(function (p, k) { var q = a.s.p[k] || p; if (Math.abs(q[0] - p[0]) > 120) q = p; return [L(q[0], p[0]), L(q[1], p[1]), p[2], p[3], p[4], p[5]]; }), s: this.last };
};
function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
var PAL = [["#f472b6", "#db2777"], ["#facc15", "#ca8a04"], ["#2dd4bf", "#0d9488"], ["#a78bfa", "#7c3aed"], ["#fb923c", "#c2410c"]];
View.prototype.drawBg = function (ctx, camX, vw) {
  var g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#60a5fa"); g.addColorStop(0.55, "#a5b4fc"); g.addColorStop(1, "#f9a8d4"); ctx.fillStyle = g; ctx.fillRect(camX - 10, -10, vw + 20, VH + 20);
  ctx.fillStyle = "rgba(255,247,200,.9)"; ctx.beginPath(); ctx.arc(camX + vw * 0.82, 90, 46, 0, 7); ctx.fill();
  var self = this; this.clouds.forEach(function (c) { var x = camX * 0.85 + ((c.x - camX * 0.15) % (vw + 300) + vw + 300) % (vw + 300) - 150; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.ellipse(x, c.y, 60 * c.s, 22 * c.s, 0, 0, 7); ctx.ellipse(x + 40 * c.s, c.y - 12 * c.s, 40 * c.s, 22 * c.s, 0, 0, 7); ctx.fill(); });
  // colinas de caramelo (parallax)
  [[0.3, "#c4b5fd", 330, 70], [0.5, "#f0abfc", 380, 50]].forEach(function (L) { ctx.fillStyle = L[1]; ctx.beginPath(); ctx.moveTo(camX - 10, VH); for (var x = camX - 10; x <= camX + vw + 20; x += 20) { var wx = x * (1 - L[0]); ctx.lineTo(x, L[2] - Math.sin(wx / 140) * L[3] - Math.sin(wx / 53) * 12); } ctx.lineTo(camX + vw + 20, VH); ctx.fill(); });
  // pileta de slime abajo
  var sg = ctx.createLinearGradient(0, 520, 0, VH); sg.addColorStop(0, "#f472b6"); sg.addColorStop(1, "#9d174d"); ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(camX - 10, VH); var tt = performance.now() / 600;
  for (var x2 = camX - 10; x2 <= camX + vw + 20; x2 += 16) ctx.lineTo(x2, 540 + Math.sin(x2 / 40 + tt) * 5); ctx.lineTo(camX + vw + 20, VH); ctx.fill();
};
View.prototype.drawLevel = function (ctx, t, camX, vw) {
  var lv = this.lv, tiles = this.last ? this.last.tiles : {}, self = this;
  lv.o.forEach(function (o) {
    if (o.x != null && (o.x > camX + vw + 300 || o.x + (o.w || 0) < camX - 300)) return;
    if (o.t === "s" || o.t === "conv" || o.t === "tramp" || o.t === "mov" || o.t === "push") {
      var x = o.x, y = o.y; if (o.t === "mov") { var m = movPos(o, t); x = m.x; y = m.y; } if (o.t === "push") x = pushPos(o, t).x;
      var pal = o.t === "conv" ? ["#94a3b8", "#475569"] : o.t === "tramp" ? ["#ef4444", "#991b1b"] : o.t === "mov" ? PAL[3] : o.t === "push" ? PAL[4] : PAL[o.c % 3];
      var h = Math.min(o.h, VH - y + 20);
      ctx.fillStyle = "rgba(0,0,0,.15)"; rr(ctx, x + 6, y + 8, o.w, h, 10); ctx.fill();
      var gg = ctx.createLinearGradient(0, y, 0, y + h); gg.addColorStop(0, pal[0]); gg.addColorStop(1, pal[1]); ctx.fillStyle = gg; rr(ctx, x, y, o.w, h, 10); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; rr(ctx, x + 4, y + 3, o.w - 8, 7, 4); ctx.fill();
      if (o.t === "conv") { ctx.save(); ctx.beginPath(); ctx.rect(x, y, o.w, 18); ctx.clip(); ctx.fillStyle = "#fde047"; var off = ((t * o.v) % 40 + 40) % 40; for (var cx = x - 40 + off; cx < x + o.w; cx += 40) { ctx.beginPath(); ctx.moveTo(cx + 16, y + 4); ctx.lineTo(cx + 6, y + 9); ctx.lineTo(cx + 16, y + 14); ctx.lineTo(cx + 20, y + 14); ctx.lineTo(cx + 10, y + 9); ctx.lineTo(cx + 20, y + 4); ctx.fill(); } ctx.restore(); }
      if (o.t === "tramp") { ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3; for (var sx = x + 10; sx < x + o.w - 6; sx += 14) { ctx.beginPath(); ctx.moveTo(sx, y + o.h); ctx.lineTo(sx + 7, y + o.h + 8); ctx.stroke(); } }
      if (o.t === "push") { ctx.fillStyle = "#fff"; ctx.font = "bold 22px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("◀", x + o.w / 2, y + o.h / 2 + 2); }
      if (o.t === "s" && o.h <= 40 && o.w <= 40) { ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(x + 6, y + 14, o.w - 12, 4); }
    } else if (o.t === "cae") {
      var st = tiles[o.id], gone = tileGone(tiles, o, t), since = st != null && st >= 0 ? t - st : -1, fy = o.y, a = 1;
      var dl = o.dl || 0.5; if (gone && o.re && since > dl + o.re) gone = false;
      if (since >= dl && gone) { var fall = since - dl; if (fall > 0.8) return; fy = o.y + 400 * fall * fall; a = 1 - fall / 0.8; }
      var shake = since >= 0 && since < dl ? (Math.random() - 0.5) * 4 : 0; ctx.globalAlpha = a;
      var col = since >= 0 && since < dl ? ["#fb923c", "#c2410c"] : o.lay === 0 ? ["#38bdf8", "#0369a1"] : o.lay === 1 ? ["#a78bfa", "#6d28d9"] : o.lay === 2 ? ["#4ade80", "#15803d"] : ["#facc15", "#a16207"];
      var g2 = ctx.createLinearGradient(0, fy, 0, fy + o.h); g2.addColorStop(0, col[0]); g2.addColorStop(1, col[1]); ctx.fillStyle = g2;
      ctx.beginPath(); var cxx = o.x + shake, hw = o.w; ctx.moveTo(cxx + 8, fy); ctx.lineTo(cxx + hw - 8, fy); ctx.lineTo(cxx + hw, fy + o.h / 2); ctx.lineTo(cxx + hw - 8, fy + o.h); ctx.lineTo(cxx + 8, fy + o.h); ctx.lineTo(cxx, fy + o.h / 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.fillRect(cxx + 8, fy + 3, hw - 16, 4); ctx.globalAlpha = 1;
    } else if (o.t === "arm") {
      var ang = t * o.sp + o.ph; ctx.save(); ctx.translate(o.cx, o.cy); ctx.rotate(ang);
      ctx.fillStyle = "rgba(0,0,0,.18)"; rr(ctx, -o.L + 4, -7, o.L * 2, 18, 9); ctx.fill();
      for (var s2 = -o.L; s2 < o.L; s2 += 24) { ctx.fillStyle = Math.floor((s2 + o.L) / 24) % 2 ? "#fff" : "#ef4444"; ctx.fillRect(s2, -10, 24, 20); }
      ctx.strokeStyle = "#7f1d1d"; ctx.lineWidth = 2; rr(ctx, -o.L, -10, o.L * 2, 20, 8); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#334155"; ctx.fillRect(o.cx - 6, o.cy, 12, GY - o.cy); ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.arc(o.cx, o.cy, 15, 0, 7); ctx.fill(); ctx.strokeStyle = "#a16207"; ctx.lineWidth = 3; ctx.stroke();
    } else if (o.t === "ham") {
      var hp = hamPos(o, t); ctx.strokeStyle = "#475569"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(o.cx, o.cy); ctx.lineTo(hp.x, hp.y); ctx.stroke();
      ctx.fillStyle = "#334155"; ctx.fillRect(o.cx - 30, o.cy - 14, 60, 14);
      ctx.save(); ctx.translate(hp.x, hp.y); ctx.rotate(-hp.a); var hg = ctx.createLinearGradient(-36, 0, 36, 0); hg.addColorStop(0, "#3b82f6"); hg.addColorStop(1, "#1e3a8a"); ctx.fillStyle = hg; rr(ctx, -40, -30, 80, 60, 18); ctx.fill();
      ctx.fillStyle = "#fde047"; ctx.fillRect(-40, -6, 80, 12); ctx.restore();
    } else if (o.t === "ball") {
      ballsAt(o, t).forEach(function (b) { if (b.x < camX - 100 || b.x > camX + vw + 100) return; ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(b.x + 4, GY + 2, b.r * 0.9, 6, 0, 0, 7); ctx.fill();
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); var bg2 = ctx.createRadialGradient(-10, -10, 4, 0, 0, b.r); bg2.addColorStop(0, "#fbcfe8"); bg2.addColorStop(1, "#be185d"); ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0, Math.PI); ctx.stroke(); ctx.restore(); });
    } else if (o.t === "beams") {
      beamsAt(o, t).forEach(function (b) { ctx.fillStyle = "rgba(0,0,0,.18)"; rr(ctx, b.x + 4, b.y + 6, b.w, b.h, 10); ctx.fill(); var bg3 = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); bg3.addColorStop(0, b.hi ? "#a78bfa" : "#fb923c"); bg3.addColorStop(1, b.hi ? "#5b21b6" : "#c2410c"); ctx.fillStyle = bg3; rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = "bold 16px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(b.dir > 0 ? "▶▶" : "◀◀", b.x + b.w / 2, b.y + b.h / 2 + 1); });
    }
  });
  // banderines y meta
  (lv.cps || []).forEach(function (cp, k) { if (!k) return; ctx.fillStyle = "#e2e8f0"; ctx.fillRect(cp.x - 2, cp.y - 70, 4, 70); ctx.fillStyle = "#22c55e"; ctx.beginPath(); ctx.moveTo(cp.x + 2, cp.y - 70); ctx.lineTo(cp.x + 30, cp.y - 60); ctx.lineTo(cp.x + 2, cp.y - 50); ctx.fill(); });
  if (lv.fin) { var fx = lv.fin; ctx.fillStyle = "#1e293b"; ctx.fillRect(fx - 60, GY - 190, 12, 190); ctx.fillRect(fx + 48, GY - 190, 12, 190);
    for (var cx2 = 0; cx2 < 9; cx2++) for (var cy2 = 0; cy2 < 2; cy2++) { ctx.fillStyle = (cx2 + cy2) % 2 ? "#111" : "#fff"; ctx.fillRect(fx - 60 + cx2 * 13.3, GY - 210 + cy2 * 13, 13.3, 13); }
    ctx.fillStyle = "#facc15"; ctx.font = "900 20px Arial"; ctx.textAlign = "center"; ctx.fillText("META", fx, GY - 220); }
};
View.prototype.drawBean = function (ctx, p, i, d, t) {
  var x = p[0], y = p[1], vx = p[2], vy = p[3], face = p[4] || 1, f = p[5], col = (d.colors && d.colors[i]) || "#f472b6", me = i === this.my;
  if ((f & 8) && Math.floor(performance.now() / 90) % 2) return;
  if (f & 32) return;
  var gr = f & 1, dive = f & 2, stun = f & 4, land = f & 128, getup = f & 64;
  var sq = land ? 1.18 : !gr ? (vy < -200 ? 0.86 : 1.05) : 1, sx = 1 / Math.sqrt(sq), lean = Math.max(-0.25, Math.min(0.25, vx / 1200));
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(0, 1, 16, 5, 0, 0, 7); ctx.fill();
  if (dive || getup) { ctx.rotate(face * Math.PI / 2 * (dive ? 0.95 : 0.6)); ctx.translate(0, -6); }
  else ctx.rotate(lean);
  ctx.scale(sx, sq);
  var run = gr && Math.abs(vx) > 30, ph = (p.anim || x / 18);
  // piernas
  ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = 7; ctx.lineCap = "round";
  var lg = run ? Math.sin(x / 14) * 7 : gr ? 0 : 4; ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-6 + lg, 0); ctx.moveTo(6, -8); ctx.lineTo(6 - lg, 0); ctx.stroke();
  // cuerpo (poroto)
  var bg = ctx.createLinearGradient(-15, -44, 15, 0); bg.addColorStop(0, shade(col, 0.25)); bg.addColorStop(1, shade(col, -0.2)); ctx.fillStyle = bg;
  rr(ctx, -15, -46, 30, 40, 15); ctx.fill();
  // brazos
  ctx.strokeStyle = shade(col, -0.15); ctx.lineWidth = 6; var ar = run ? Math.sin(x / 14 + 1.6) * 8 : !gr ? -10 : 2; ctx.beginPath(); ctx.moveTo(-13, -26); ctx.lineTo(-19, -18 + ar); ctx.moveTo(13, -26); ctx.lineTo(19, -18 - ar); ctx.stroke();
  // visor y ojos
  ctx.fillStyle = "#fff"; rr(ctx, -10 + face * 3, -40, 20, 13, 6); ctx.fill();
  ctx.fillStyle = "#111827"; var ex = face * 4; if (stun) { ctx.font = "bold 9px Arial"; ctx.textAlign = "center"; ctx.fillText("x  x", ex, -30); } else { ctx.beginPath(); ctx.arc(-3 + ex, -33.5, 2.4, 0, 7); ctx.arc(4 + ex, -33.5, 2.4, 0, 7); ctx.fill(); }
  ctx.restore();
  if (stun && !this.api.rm) { for (var s = 0; s < 3; s++) { var a = performance.now() / 160 + s * 2.1; ctx.fillStyle = "#fde047"; ctx.font = "12px Arial"; ctx.fillText("★", x + Math.cos(a) * 16, y - 54 + Math.sin(a) * 5); } }
  // nombre
  var nm = (d.names && d.names[i]) || ""; ctx.font = "bold 12px Arial"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillText(nm, x + 1, y - 57); ctx.fillStyle = me ? "#fde047" : "#fff"; ctx.fillText(nm, x, y - 58);
  if (me) { ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.moveTo(x - 6, y - 76); ctx.lineTo(x + 6, y - 76); ctx.lineTo(x, y - 68); ctx.fill(); }
  var lead = d.tot && Math.max.apply(null, d.tot) > 0 && d.tot[i] === Math.max.apply(null, d.tot);
  if (lead) { ctx.fillStyle = "#facc15"; ctx.beginPath(); ctx.moveTo(x - 8, y - 66 - (me ? 12 : 0)); ctx.lineTo(x - 8, y - 74 - (me ? 12 : 0)); ctx.lineTo(x - 4, y - 70 - (me ? 12 : 0)); ctx.lineTo(x, y - 76 - (me ? 12 : 0)); ctx.lineTo(x + 4, y - 70 - (me ? 12 : 0)); ctx.lineTo(x + 8, y - 74 - (me ? 12 : 0)); ctx.lineTo(x + 8, y - 66 - (me ? 12 : 0)); ctx.fill(); }
};
function shade(hex, k) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255; var f = function (c) { return Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)))); }; return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")"; }
View.prototype.draw = function () {
  var ctx = this.ctx, st = this.state(), d = this.last, lv = this.lv, self = this; if (!ctx || !this.scale) return;
  var sc = this.scale, vw = this.vw || 1000;
  if (!st || !d || !lv) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#a5b4fc"; ctx.fillRect(0, 0, this.cv.width, this.cv.height); return; }
  var t = st.t || 0;
  // cámara: en la carrera sigue a mi poroto (o al que va primero); en las otras rondas se ve todo
  var target;
  if (lv.type === "race") { var me = st.p[this.my], follow = me && !(me[5] & 16) ? me : null; if (!follow) { var bi = 0; st.p.forEach(function (p, k) { if (!(p[5] & 16) && p[0] > st.p[bi][0]) bi = k; }); follow = st.p[bi]; } target = Math.max(-150, Math.min(lv.w - vw + 100, follow[0] - vw * 0.38)); this.camX += (target - this.camX) * 0.12; if (Math.abs(target - this.camX) > 900) this.camX = target; }
  else this.camX = (lv.w - vw) / 2;
  var camX = this.camX, oy = 0;
  if (lv.type !== "race" && vw < lv.w) { var k = vw / lv.w; sc = sc * k; vw = lv.w; camX = this.camX = 0; oy = (this.cv.height - VH * sc) / 2; }   // pantalla angosta: entra toda la arena
  ctx.setTransform(sc, 0, 0, sc, -camX * sc, oy);
  if (oy > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#a5b4fc"; ctx.fillRect(0, 0, this.cv.width, this.cv.height); ctx.restore(); }
  this.drawBg(ctx, camX, vw); this.drawLevel(ctx, t, camX, vw);
  st.p.forEach(function (p, i) { if (i !== self.my) self.drawBean(ctx, p, i, d, t); }); if (st.p[this.my]) this.drawBean(ctx, st.p[this.my], this.my, d, t);
  this.parts = this.parts.filter(function (q) { q.life -= 1 / 60; q.x += q.vx / 60; q.y += q.vy / 60; q.vy += 900 / 60; ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 2)); ctx.fillStyle = q.c; if (q.star) { ctx.font = "12px Arial"; ctx.fillText("★", q.x, q.y); } else ctx.fillRect(q.x, q.y, q.s, q.s); return q.life > 0; }); ctx.globalAlpha = 1;
  // HUD (en coordenadas de pantalla)
  sc = this.scale; vw = this.vw; ctx.setTransform(sc, 0, 0, sc, 0, 0);
  ctx.fillStyle = "rgba(15,23,42,.72)"; rr(ctx, 10, 10, 250, 34, 10); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 14px Arial"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("Ronda " + (d.ri + 1) + "/" + d.rn + " · " + RNAME[d.rt].replace("Final: ", ""), 20, 27);
  if (lv.type === "race") {
    var bw = Math.min(420, vw - 320), bx = vw / 2 - bw / 2; ctx.fillStyle = "rgba(15,23,42,.6)"; rr(ctx, bx - 8, 14, bw + 16, 24, 12); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(bx, 25, bw, 3);
    st.p.forEach(function (p, i) { var pr = Math.max(0, Math.min(1, p[0] / lv.fin)), xx = bx + pr * bw; ctx.fillStyle = (d.colors && d.colors[i]) || "#fff"; ctx.beginPath(); ctx.arc(xx, 26, i === self.my ? 7 : 5, 0, 7); ctx.fill(); if (i === self.my) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); } });
    ctx.fillStyle = "#fde047"; ctx.fillText("🏁", bx + bw + 4, 27);
    var pos = 1, mp = st.p[this.my]; if (mp) st.p.forEach(function (p, k) { if (k !== self.my && ((p[5] & 16) && !(mp[5] & 16) || (!(p[5] & 16) && !(mp[5] & 16) && p[0] > mp[0]))) pos++; });
    if (d.order && d.order.indexOf(this.my) > -1) pos = d.order.indexOf(this.my) + 1;
    if (mp) { ctx.fillStyle = "rgba(15,23,42,.72)"; rr(ctx, vw - 110, 10, 100, 34, 10); ctx.fill(); ctx.fillStyle = "#fde047"; ctx.font = "900 18px Arial"; ctx.textAlign = "center"; ctx.fillText(pos + "º / " + st.p.length, vw - 60, 28); }
  } else {
    var alive = st.p.filter(function (p) { return !(p[5] & 32); }).length, left = Math.max(0, Math.ceil((lv.dur || 0) - t));
    ctx.fillStyle = "rgba(15,23,42,.72)"; rr(ctx, vw - 190, 10, 180, 34, 10); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "bold 14px Arial"; ctx.textAlign = "center"; ctx.fillText("En pie: " + alive + " · ⏱ " + left, vw - 100, 28);
  }
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over fp-over"), b = el("div", "g-over-b"), win = d.over.w, won = win.indexOf(this.my) > -1;
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin del show");
  b.appendChild(el("h3", null, won ? (win.length > 1 ? "¡Empate en la cima! 👑" : "¡Ganaste el show! 👑") : "Ganó " + win.map(function (i) { return d.names[i]; }).join(" y ")));
  var ol = el("ol", "fp-rank"); d.names.map(function (n, i) { return { n: n, i: i, p: d.tot[i] }; }).sort(function (a, c) { return c.p - a.p; }).forEach(function (r) { var li = el("li", r.i === this.my ? "me" : ""); var dot = el("i"); dot.style.background = d.colors[r.i]; li.appendChild(dot); li.appendChild(el("span", null, r.n + (d.cpu.indexOf(r.i) > -1 ? " 🤖" : ""))); li.appendChild(el("b", null, r.p + " pts")); ol.appendChild(li); }, this);
  b.appendChild(ol);
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Otro show"), l = el("button", "on-btn ghost", api.room && api.room.local ? "Salir" : "Volver a la sala"); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; api.sfx(won ? "win" : "lose");
};
View.prototype.destroy = function () { this.dead = true; cancelAnimationFrame(this.raf); clearInterval(this.iv); document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize); if (LIVE && this.api.isHost) LIVE = null; };
root.OnlineGames.register("carrera", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
