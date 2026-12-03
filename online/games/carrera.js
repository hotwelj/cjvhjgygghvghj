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
  var t = now(), dt = Math.min(0.2, (t - this.last) / 1000); this.last = t;
  if (this.over || this.paused) return;
  this.acc += dt; var steps = 0;
  while (this.acc >= DT && steps < 12) { this.acc -= DT; steps++; this.fixed(); }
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

/* ═════════ Render 3D (three.js propio, se carga aparte; si no hay WebGL queda el 2D) ═════════ */
var S3 = 1 / 40, D3 = 2.4;                                        // escala: 40 px del juego = 1 unidad · profundidad de la pista
function X3(x) { return x * S3; }
function Y3(y) { return (GY - y) * S3; }
function hasGL() {                                                // WebGL con placa de video de verdad (si dibuja la CPU, el 3D va a los tirones: mejor 2D)
  try { var force = localStorage.getItem("fp3d"); if (force === "0") return false; var c = document.createElement("canvas"), g = c.getContext("webgl2") || c.getContext("webgl"); if (!g) return false; if (force === "1") return true;
    var ext = g.getExtension("WEBGL_debug_renderer_info"), name = ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ""; var lose = g.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name); } catch (e) { return false; } }
function load3D(cb) {
  if (root.THREE3) return cb(true);
  if (!hasGL()) return cb(false);
  var s = document.querySelector("script[data-three3d]");
  if (!s) { s = document.createElement("script"); s.src = "online/lib/three3d.js?v=2"; s.async = true; s.setAttribute("data-three3d", "1"); document.head.appendChild(s); }
  s.addEventListener("load", function () { cb(!!root.THREE3); }); s.addEventListener("error", function () { cb(false); });
}
function ctex(T, w, h, draw, rx, ry) { var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rx || ry) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); } return t; }

function R3D(view, host) {
  var T = root.THREE3, self = this; this.T = T; this.view = view;
  var mobile = Math.min(screen.width, screen.height) < 700;
  this.q = mobile ? 1 : 2;                                          // calidad: 2 = sombras grandes y antialias
  var r = this.r = new T.WebGLRenderer({ antialias: !mobile, alpha: false, powerPreference: "high-performance" });
  r.setPixelRatio(Math.min(mobile ? 1.5 : 2, window.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.08; r.outputColorSpace = T.SRGBColorSpace;
  r.domElement.className = "fp-3d"; r.domElement.setAttribute("aria-hidden", "true"); host.insertBefore(r.domElement, host.firstChild);
  var sc = this.scene = new T.Scene();
  sc.background = ctex(T, 4, 256, function (g, w, h) { var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#3b82f6"); gr.addColorStop(0.45, "#93c5fd"); gr.addColorStop(0.75, "#c4b5fd"); gr.addColorStop(1, "#fbcfe8"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  sc.fog = new T.Fog(0xe9d5ff, 38, 95);
  this.cam = new T.PerspectiveCamera(38, 16 / 9, 0.1, 220);
  sc.add(new T.HemisphereLight(0xffffff, 0xf0abfc, 1.15));
  var sun = this.sun = new T.DirectionalLight(0xfff1dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(this.q > 1 ? 2048 : 1024, this.q > 1 ? 2048 : 1024);
  var sh = sun.shadow.camera; sh.left = -18; sh.right = 18; sh.top = 14; sh.bottom = -10; sh.near = 1; sh.far = 60; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sc.add(sun, sun.target);
  // materiales compartidos
  this.mats = {}; this.geos = [];
  this.M = function (hex, o) { var k = hex + JSON.stringify(o || {}); if (!self.mats[k]) { var m = new T.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.38, metalness: 0 }, o || {})); self.mats[k] = m; } return self.mats[k]; };
  this.checker = ctex(T, 64, 64, function (g) { g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64); g.fillStyle = "rgba(0,0,0,.07)"; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); });
  this.decor(); this.slime(); this.fx(); this.beans = [];
  this.ft = []; this.lastF = performance.now();
}
R3D.prototype.geo = function (g) { this.geos.push(g); return g; };
R3D.prototype.box = function (w, h, d, rad) { var T = this.T; return this.geo(rad ? new T.RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.2, h / 2.2, d / 2.2)) : new T.BoxGeometry(w, h, d)); };
R3D.prototype.mesh = function (g, m, parent, x, y, z) { var o = new this.T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true; (parent || this.scene).add(o); return o; };

/* fondo: colinas de caramelo, chupetines, nubes y la pileta de slime */
R3D.prototype.decor = function () {
  var T = this.T, g = this.bg = new T.Group(), R = mulberry(77), hills = ["#c4b5fd", "#f0abfc", "#a5f3fc", "#fde68a", "#bbf7d0"];
  for (var i = 0; i < 26; i++) { var rad = 6 + R() * 9, m = new T.Mesh(this.geo(new T.SphereGeometry(rad, 28, 18)), new T.MeshLambertMaterial({ color: hills[i % hills.length] })); m.position.set(-20 + i * 9 + R() * 4, -rad * 0.55, -30 - R() * 22); m.scale.y = 0.75; g.add(m); }
  var stripe = ctex(T, 64, 64, function (c) { c.fillStyle = "#fff"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#f472b6"; for (var k = -64; k < 128; k += 22) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 11, 0); c.lineTo(k + 75, 64); c.lineTo(k + 64, 64); c.fill(); } }, 1, 3);
  for (var j = 0; j < 12; j++) { var lp = new T.Group(), h = 4 + R() * 5; var stick = new T.Mesh(this.geo(new T.CylinderGeometry(0.12, 0.12, h, 10)), new T.MeshLambertMaterial({ color: 0xffffff })); stick.position.y = h / 2; lp.add(stick);
    var candy = new T.Mesh(this.geo(new T.CylinderGeometry(1.4, 1.4, 0.4, 32)), new T.MeshStandardMaterial({ map: stripe, roughness: 0.3 })); candy.rotation.x = Math.PI / 2; candy.position.y = h + 1.2; lp.add(candy); lp.userData.spin = (R() - 0.5) * 0.8; lp.userData.candy = candy;
    lp.position.set(-10 + j * 20 + R() * 8, -2, -16 - R() * 10); g.add(lp); }
  var cm = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x666677 }), sg = this.geo(new T.SphereGeometry(1, 16, 12)); this.clouds = [];
  for (var k = 0; k < 16; k++) { var cl = new T.Group(); for (var q = 0; q < 4; q++) { var b = new T.Mesh(sg, cm); b.position.set(q * 1.3 - 2, Math.sin(q * 2) * 0.4, 0); b.scale.setScalar(1 + (q % 2) * 0.5); cl.add(b); } cl.position.set(-20 + k * 17 + R() * 6, 11 + R() * 7, -40 - R() * 15); cl.userData.v = 0.2 + R() * 0.3; g.add(cl); this.clouds.push(cl); }
  this.scene.add(g);
};
R3D.prototype.slime = function () {
  var T = this.T, g = this.geo(new T.PlaneGeometry(80, 30, 64, 16)); g.rotateX(-Math.PI / 2);
  this.sl = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xec4899, roughness: 0.12, metalness: 0.1, emissive: 0x831843, emissiveIntensity: 0.35 })); this.sl.position.y = Y3(548); this.sl.receiveShadow = true; this.scene.add(this.sl);
  this.slBase = g.attributes.position.array.slice();
};
/* partículas: confeti y estrellitas (una sola malla instanciada) */
R3D.prototype.fx = function () { var T = this.T; this.pm = new T.InstancedMesh(this.geo(new T.BoxGeometry(0.12, 0.12, 0.03)), new T.MeshBasicMaterial({ color: 0xffffff }), 320); this.pm.instanceMatrix.setUsage(35048); this.pm.count = 0; this.pm.frustumCulled = false; this.scene.add(this.pm); this.tmp = new T.Object3D(); this.col = new T.Color(); };

/* ── armado de la ronda ── */
R3D.prototype.clearLevel = function () { if (this.lvg) { this.scene.remove(this.lvg); this.lvg.traverse(function (o) { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); } this.dyn = []; };
R3D.prototype.build = function (lv) {
  var T = this.T, self = this, g = this.lvg = new T.Group(); this.clearLevel(); this.lvg = g; this.lv = lv; this.dyn = []; this.tiles = {};
  var PALS = [["#60a5fa", "#dbeafe"], ["#facc15", "#fef08a"], ["#2dd4bf", "#99f6e4"], ["#a78bfa", "#ddd6fe"], ["#fb923c", "#fed7aa"]];
  var plat = function (o, pal, par) { var w = o.w * S3, h = Math.max(0.4, Math.min(o.h, 575 - o.y)) * S3, grp = new T.Group(); grp.position.set(X3(o.x + o.w / 2), Y3(o.y), 0);
    self.mesh(self.box(w, h, D3, 0.14), self.M(pal[0]), grp, 0, -h / 2, 0);
    var cap = self.mesh(self.box(w - 0.08, 0.08, D3 - 0.08), new T.MeshStandardMaterial({ color: pal[1], roughness: 0.32, map: self.checker.clone() }), grp, 0, -0.02, 0); cap.material.map.wrapS = cap.material.map.wrapT = T.RepeatWrapping; cap.material.map.repeat.set(Math.max(1, Math.round(w / 0.8)), 3); cap.material.map.needsUpdate = true;
    (par || g).add(grp); return grp; };
  lv.o.forEach(function (o) {
    if (o.t === "s") { var small = o.w <= 40 && o.h <= 40; var pg = plat(o, small ? PALS[4] : PALS[o.c % 3]); if (small) { pg.children[0].material = self.M("#fb923c"); } }
    else if (o.t === "conv") { var cg = plat(o, ["#64748b", "#94a3b8"]); var at = ctex(T, 128, 64, function (c, w, h) { c.fillStyle = "#334155"; c.fillRect(0, 0, w, h); c.fillStyle = "#fde047"; for (var k = 0; k < 2; k++) { c.beginPath(); c.moveTo(20 + k * 64, 32); c.lineTo(44 + k * 64, 12); c.lineTo(44 + k * 64, 22); c.lineTo(58 + k * 64, 22); c.lineTo(58 + k * 64, 42); c.lineTo(44 + k * 64, 42); c.lineTo(44 + k * 64, 52); c.fill(); } }, Math.round(o.w / 40), 1);
      cg.children[1].material = new T.MeshStandardMaterial({ map: at, roughness: 0.6 }); self.dyn.push({ k: "conv", o: o, tex: at }); }
    else if (o.t === "tramp") { var tg = new T.Group(); tg.position.set(X3(o.x + o.w / 2), Y3(o.y + o.h), 0); var pad = self.mesh(self.box(o.w * S3, 0.16, D3 * 0.7, 0.07), self.M("#ef4444", { roughness: 0.25 }), tg, 0, o.h * S3 - 0.08, 0);
      for (var sk = 0; sk < 4; sk++) self.mesh(self.geo(new T.CylinderGeometry(0.06, 0.06, o.h * S3, 8)), self.M("#fde047", { metalness: 0.6, roughness: 0.3 }), tg, (sk % 2 ? 1 : -1) * o.w * S3 * 0.35, o.h * S3 / 2, (sk < 2 ? 1 : -1) * D3 * 0.25); g.add(tg); self.dyn.push({ k: "tramp", o: o, pad: pad, g: tg }); }
    else if (o.t === "mov") { self.dyn.push({ k: "mov", o: o, g: plat(o, PALS[3]) }); }
    else if (o.t === "push") { var pu = plat(o, PALS[4]); var ar = ctex(T, 64, 64, function (c) { c.fillStyle = "#fb923c"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(14, 32); c.lineTo(44, 10); c.lineTo(44, 54); c.fill(); }); self.mesh(self.geo(new T.PlaneGeometry(0.8, 0.8)), new T.MeshBasicMaterial({ map: ar, transparent: true }), pu, 0, -o.h * S3 / 2, D3 / 2 + 0.01);
      var pist = self.mesh(self.geo(new T.CylinderGeometry(0.16, 0.16, 4, 12)), self.M("#94a3b8", { metalness: 0.8, roughness: 0.25 }), pu, o.w * S3 / 2 + 2, -o.h * S3 / 2, 0); pist.rotation.z = Math.PI / 2; self.dyn.push({ k: "push", o: o, g: pu }); }
    else if (o.t === "cae") { var lay = o.lay == null ? 0 : o.lay, pal = [["#38bdf8", "#bae6fd"], ["#a78bfa", "#ddd6fe"], ["#4ade80", "#bbf7d0"], ["#facc15", "#fef9c3"]][lay];
      var cg2 = new T.Group(); cg2.position.set(X3(o.x + o.w / 2), Y3(o.y), 0); var body = self.mesh(self.box(o.w * S3 - 0.05, o.h * S3, D3 * (lv.type === "final" ? 1.6 : 1), 0.06), self.M(pal[0], { roughness: 0.3 }), cg2, 0, -o.h * S3 / 2, 0);
      g.add(cg2); self.dyn.push({ k: "cae", o: o, g: cg2, b: body, base: self.M(pal[0], { roughness: 0.3 }), warn: self.M("#fb923c", { roughness: 0.3, emissive: 0xc2410c, emissiveIntensity: 0.4 }) }); }
    else if (o.t === "arm") { var ag = new T.Group(); ag.position.set(X3(o.cx), Y3(o.cy), 0); g.add(ag);
      self.mesh(self.geo(new T.CylinderGeometry(0.16, 0.22, (GY - o.cy) * S3, 12)), self.M("#334155", { metalness: 0.5, roughness: 0.4 }), ag, 0, -(GY - o.cy) * S3 / 2, -0.4);
      var bar = new T.Group(); ag.add(bar); var st = ctex(T, 256, 32, function (c, w, h) { for (var k = 0; k < 16; k++) { c.fillStyle = k % 2 ? "#fff" : "#ef4444"; c.fillRect(k * 16, 0, 16, h); } });
      self.mesh(self.box(o.L * 2 * S3, 0.5, 0.5, 0.2), new T.MeshStandardMaterial({ map: st, roughness: 0.35 }), bar, 0, 0, 0);
      var hub = self.mesh(self.geo(new T.CylinderGeometry(0.42, 0.42, 0.7, 24)), self.M("#facc15", { metalness: 0.4, roughness: 0.3 }), ag, 0, 0, 0); hub.rotation.x = Math.PI / 2; self.dyn.push({ k: "arm", o: o, bar: bar }); }
    else if (o.t === "ham") { var hg = new T.Group(); hg.position.set(X3(o.cx), Y3(o.cy), 0); g.add(hg); self.mesh(self.box(2, 0.4, 1.2, 0.1), self.M("#334155"), hg, 0, 0.2, 0);
      var arm = new T.Group(); hg.add(arm); self.mesh(self.geo(new T.CylinderGeometry(0.1, 0.1, o.L * S3, 10)), self.M("#64748b", { metalness: 0.7, roughness: 0.3 }), arm, 0, -o.L * S3 / 2, 0);
      var head = new T.Group(); head.position.y = -o.L * S3; arm.add(head); var hd = self.mesh(self.geo(new T.CylinderGeometry(0.78, 0.78, 2.1, 32)), self.M("#3b82f6", { roughness: 0.25 }), head); hd.rotation.x = Math.PI / 2;
      [-0.7, 0.7].forEach(function (z) { var bd = self.mesh(self.geo(new T.CylinderGeometry(0.82, 0.82, 0.22, 32)), self.M("#fde047", { roughness: 0.3 }), head, 0, 0, z); bd.rotation.x = Math.PI / 2; }); self.dyn.push({ k: "ham", o: o, arm: arm }); }
    else if (o.t === "ball") { var bt = ctex(T, 256, 128, function (c, w, h) { var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#f9a8d4"); gr.addColorStop(1, "#be185d"); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.fillRect(0, h * 0.42, w, h * 0.16); for (var k = 0; k < 6; k++) { c.beginPath(); c.arc(k * 44 + 20, 24, 9, 0, 7); c.fill(); } });
      var balls = []; for (var bi = 0; bi < o.n; bi++) { var bm = self.mesh(self.geo(new T.SphereGeometry(o.r * S3, 32, 22)), new T.MeshStandardMaterial({ map: bt, roughness: 0.25 }), g); balls.push(bm); } self.dyn.push({ k: "ball", o: o, m: balls }); }
    else if (o.t === "beams") { var pool = []; for (var pi = 0; pi < 10; pi++) { var bg = new T.Group(); g.add(bg); bg.visible = false; pool.push(bg); } self.dyn.push({ k: "beams", o: o, pool: pool, low: null }); }
  });
  // banderines y meta
  (lv.cps || []).forEach(function (cp, k) { if (!k) return; var fg = new T.Group(); fg.position.set(X3(cp.x), Y3(cp.y), -D3 / 2 + 0.2); self.mesh(self.geo(new T.CylinderGeometry(0.05, 0.05, 1.9, 8)), self.M("#e2e8f0", { metalness: 0.6 }), fg, 0, 0.95, 0);
    var fl = self.mesh(self.geo(new T.PlaneGeometry(0.8, 0.5, 8, 1)), self.M("#22c55e", { side: T.DoubleSide }), fg, 0.42, 1.65, 0); fl.userData.wave = true; g.add(fg); self.dyn.push({ k: "flag", m: fl }); });
  if (lv.fin) { var arch = new T.Group(); arch.position.set(X3(lv.fin), Y3(GY), 0); g.add(arch);
    [-1, 1].forEach(function (s) { self.mesh(self.box(0.45, 5.2, 0.45, 0.1), self.M("#1e293b"), arch, s * 1.6, 2.6, D3 / 2 - 0.2); self.mesh(self.box(0.45, 5.2, 0.45, 0.1), self.M("#1e293b"), arch, s * 1.6, 2.6, -D3 / 2 + 0.2); });
    var ban = ctex(T, 512, 128, function (c, w, h) { for (var x = 0; x < 16; x++) for (var y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? "#111" : "#fff"; c.fillRect(x * 32, y * 32 + 64, 32, 32); } c.fillStyle = "#facc15"; c.fillRect(0, 0, w, 64); c.fillStyle = "#7c2d12"; c.font = "900 52px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("META", w / 2, 34); });
    self.mesh(self.box(3.8, 1, 0.3, 0.06), [self.M("#111"), self.M("#111"), self.M("#facc15"), self.M("#111"), new T.MeshStandardMaterial({ map: ban }), new T.MeshStandardMaterial({ map: ban })], arch, 0, 5.4, D3 / 2 - 0.2);
    var carpet = self.mesh(self.geo(new T.PlaneGeometry(3.2, D3 - 0.1)), new T.MeshStandardMaterial({ map: ctex(T, 128, 64, function (c, w, h) { for (var x = 0; x < 8; x++) for (var y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? "#111" : "#fff"; c.fillRect(x * 16, y * 16, 16, 16); } }) }), arch, 0, 0.012, 0); carpet.rotation.x = -Math.PI / 2; }
  this.scene.add(g);
  // los fondos de arena: tribuna con público de porotitos
  if (lv.type !== "race") this.crowd(lv); else if (this.crowdG) { this.scene.remove(this.crowdG); this.crowdG = null; }
};
R3D.prototype.crowd = function (lv) {
  var T = this.T, g = new T.Group(), R = mulberry(5), cols = ["#f472b6", "#38bdf8", "#facc15", "#4ade80", "#fb923c", "#a78bfa"], bg = this.geo(new T.CapsuleGeometry(0.3, 0.35, 4, 10));
  if (this.crowdG) this.scene.remove(this.crowdG);
  for (var row = 0; row < 3; row++) { this.mesh(this.box(lv.w * S3 + 6, 0.7, 1.6, 0.1), this.M(row % 2 ? "#e9d5ff" : "#f5d0fe"), g, X3(lv.w / 2), row * 0.7 + 0.35, -7 - row * 1.6);
    for (var i = 0; i < 34; i++) { var b = new T.Mesh(bg, this.M(cols[Math.floor(R() * cols.length)])); b.position.set(X3(lv.w / 2) - lv.w * S3 / 2 - 2 + i * (lv.w * S3 + 4) / 34 + R() * 0.3, row * 0.7 + 1.1, -7 - row * 1.6); b.userData.ph = R() * 6; b.userData.y = b.position.y; g.add(b); } }
  g.position.y = Y3(GY) - 3.5; this.crowdG = g; this.scene.add(g);
};

/* ── porotos ── */
R3D.prototype.bean = function (i, hex) {
  var T = this.T, g = new T.Group(), self = this, mat = new T.MeshPhysicalMaterial({ color: hex, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3 }), dark = new T.MeshStandardMaterial({ color: new T.Color(hex).multiplyScalar(0.7), roughness: 0.45 });
  var yaw = new T.Group(); g.add(yaw); var body = new T.Group(); yaw.add(body);
  var trunk = this.mesh(this.geo(new T.CapsuleGeometry(0.36, 0.42, 6, 18)), mat, body, 0, 0.6, 0);
  var vis = this.mesh(this.box(0.5, 0.27, 0.22, 0.1), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, clearcoat: 1 }), body, 0, 0.84, 0.28);
  var eg = this.geo(new T.SphereGeometry(0.045, 10, 8)), em = this.M("#111827"); var e1 = this.mesh(eg, em, body, -0.1, 0.85, 0.4), e2 = this.mesh(eg, em, body, 0.1, 0.85, 0.4);
  var lg = this.geo(new T.CapsuleGeometry(0.09, 0.16, 4, 8)), l1 = this.mesh(lg, dark, body, -0.15, 0.13, 0), l2 = this.mesh(lg, dark, body, 0.15, 0.13, 0);
  var ag = this.geo(new T.CapsuleGeometry(0.075, 0.2, 4, 8)), a1 = this.mesh(ag, mat, body, -0.4, 0.58, 0), a2 = this.mesh(ag, mat, body, 0.4, 0.58, 0);
  var stars = new T.Group(); for (var s = 0; s < 3; s++) { var st = new T.Mesh(this.geo(new T.SphereGeometry(0.07, 6, 4)), this.M("#fde047", { emissive: 0xfacc15, emissiveIntensity: 0.6 })); stars.add(st); } stars.position.y = 1.45; stars.visible = false; g.add(stars);
  var crown = new T.Group(); var cm = this.M("#facc15", { metalness: 0.7, roughness: 0.25 }); this.mesh(this.geo(new T.CylinderGeometry(0.2, 0.2, 0.1, 16, 1, true)), cm, crown, 0, 0, 0).material.side = T.DoubleSide;
  for (var c = 0; c < 5; c++) { var sp = this.mesh(this.geo(new T.ConeGeometry(0.05, 0.14, 6)), cm, crown, Math.cos(c * 1.256) * 0.2, 0.11, Math.sin(c * 1.256) * 0.2); } crown.position.y = 1.28; crown.visible = false; g.add(crown);
  this.scene.add(g);
  return { g: g, yaw: yaw, body: body, eyes: [e1, e2], legs: [l1, l2], arms: [a1, a2], stars: stars, crown: crown, hex: hex, vis: vis };
};
R3D.prototype.posBean = function (b, p, i, n, d, now) {
  var x = p[0], y = p[1], vx = p[2], vy = p[3], face = p[4] || 1, f = p[5];
  b.g.visible = !(f & 32) && !((f & 8) && Math.floor(now / 90) % 2);
  if (!b.g.visible) return;
  var gr = f & 1, dive = f & 2, stun = f & 4, land = f & 128, getup = f & 64, z = n > 1 ? (i - (n - 1) / 2) * (this.lv.type === "final" ? 0.22 : 0.14) : 0;
  b.g.position.set(X3(x), Y3(y), z);
  b.face = b.face == null ? face : b.face + (face - b.face) * 0.25; b.yaw.rotation.y = b.face * 0.95;
  var sq = land ? 0.82 : !gr ? (vy < -200 ? 1.14 : 0.96) : 1; b.sq = b.sq == null ? sq : b.sq + (sq - b.sq) * 0.35;
  b.body.scale.set(1 / Math.sqrt(b.sq), b.sq, 1 / Math.sqrt(b.sq));
  var lean = Math.max(-0.28, Math.min(0.28, vx / 1100)), rz = dive ? -face * Math.PI / 2 * 0.95 : getup ? -face * Math.PI / 2 * 0.55 : -lean; b.rz = b.rz == null ? rz : b.rz + (rz - b.rz) * 0.3;
  b.g.rotation.z = b.rz; b.body.position.y = dive || getup ? 0.2 : 0;     // se inclina en el eje de la carrera, sin importar hacia dónde mira
  var run = gr && Math.abs(vx) > 30, ph = x / 14;
  b.legs[0].rotation.x = run ? Math.sin(ph) * 0.9 : gr ? 0 : 0.5; b.legs[1].rotation.x = run ? -Math.sin(ph) * 0.9 : gr ? 0 : -0.3;
  b.arms[0].rotation.x = run ? -Math.sin(ph) * 1.0 : !gr ? -2.4 : 0.1; b.arms[1].rotation.x = run ? Math.sin(ph) * 1.0 : !gr ? -2.4 : 0.1;
  b.arms[0].rotation.z = !gr ? 0.3 : 0.15; b.arms[1].rotation.z = !gr ? -0.3 : -0.15;
  if (run) b.body.position.y += Math.abs(Math.sin(ph)) * 0.05;
  var blink = (Math.floor(now / 100) + i * 7) % 40 === 0; b.eyes.forEach(function (e) { e.scale.y = stun ? 0.2 : blink ? 0.15 : 1; e.scale.x = stun ? 1.6 : 1; });
  b.stars.visible = !!stun && !this.view.api.rm; if (b.stars.visible) b.stars.children.forEach(function (s, k) { var a = now / 160 + k * 2.1; s.position.set(Math.cos(a) * 0.45, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.45); });
  var lead = d.tot && Math.max.apply(null, d.tot) > 0 && d.tot[i] === Math.max.apply(null, d.tot); b.crown.visible = !!lead; if (lead) b.crown.rotation.y = now / 800;
};

/* ── cuadro ── */
R3D.prototype.resize = function (w, h) { this.W = w; this.H = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); };
R3D.prototype.frame = function (st, d, lv, view) {
  var T = this.T, now = performance.now(), dt = Math.min(0.05, (now - this.lastF) / 1000); this.lastF = now;
  if (lv !== this.lv) this.build(lv);
  var t = st.t || 0, self = this, cam = this.cam, asp = this.W / this.H || 16 / 9;
  // porotos
  while (this.beans.length < st.p.length) { var k = this.beans.length; this.beans.push(this.bean(k, (d.colors && d.colors[k]) || "#f472b6")); }
  st.p.forEach(function (p, i) { self.posBean(self.beans[i], p, i, st.p.length, d, now); });
  for (var bi = st.p.length; bi < this.beans.length; bi++) this.beans[bi].g.visible = false;
  // objetos que se mueven
  var tiles = d.tiles || {};
  this.dyn.forEach(function (o) {
    var L = o.o;
    if (o.k === "mov") { var m = movPos(L, t); o.g.position.set(X3(m.x + L.w / 2), Y3(m.y), 0); }
    else if (o.k === "push") { o.g.position.x = X3(pushPos(L, t).x + L.w / 2); }
    else if (o.k === "conv") { o.tex.offset.x = (t * L.v / 40) % 1; }
    else if (o.k === "arm") o.bar.rotation.z = -(t * L.sp + L.ph);
    else if (o.k === "ham") o.arm.rotation.z = hamPos(L, t).a;
    else if (o.k === "ball") { var bs = ballsAt(L, t); bs.forEach(function (b, n) { o.m[n].position.set(X3(b.x), Y3(b.y), 0); o.m[n].rotation.z = -b.rot; }); }
    else if (o.k === "tramp") { o.pad.position.y = L.h * S3 - 0.08 + Math.sin(now / 160) * 0.015; }
    else if (o.k === "flag") { o.m.rotation.y = Math.sin(now / 300) * 0.25; }
    else if (o.k === "beams") { var list = beamsAt(L, t); o.pool.forEach(function (g, n) { var b = list[n]; g.visible = !!b; if (!b) return; if (!g.children.length || g.userData.hi !== b.hi || g.userData.dir !== b.dir) self.beamMesh(g, b); g.position.set(X3(b.x + b.w / 2), Y3(b.y + b.h / 2), 0); }); }
    else if (o.k === "cae") {
      var s0 = tiles[L.id], since = s0 != null && s0 >= 0 ? t - s0 : -1, dl = L.dl || 0.5, gone = tileGone(tiles, L, t); if (gone && L.re && since > dl + L.re) gone = false;
      var fy = 0, shake = 0, vis = true;
      if (since >= dl && gone) { var fall = since - dl; if (fall > 1.2) vis = false; fy = -(400 * fall * fall) * S3; o.g.rotation.z = fall * 1.4 * (L.id % 2 ? 1 : -1); } else o.g.rotation.z = 0;
      if (since >= 0 && since < dl && !self.view.api.rm) shake = Math.sin(now / 22 + L.id) * 0.05;
      o.b.material = since >= 0 && since < dl ? o.warn : o.base; o.g.visible = vis; o.g.position.set(X3(L.x + L.w / 2) + shake, Y3(L.y) + fy, 0);
    }
  });
  // cámara
  var target, me = st.p[view.my];
  if (lv.type === "race") {
    var follow = me && !(me[5] & 16) ? me : null; if (!follow) { var fb = 0; st.p.forEach(function (p, k) { if (!(p[5] & 16) && p[0] > st.p[fb][0]) fb = k; }); follow = st.p[fb]; }
    var fx = X3(follow[0]), fy = Math.max(0, Y3(Math.min(follow[1], GY + 40)));
    var dist = Math.max(12.5, 7.5 / (Math.tan(cam.fov * Math.PI / 360) * asp));
    target = { x: fx + 2.4, y: 5.6 + fy * 0.6, z: dist, lx: fx + 3.4, ly: 0.6 + fy * 0.75 };
  } else {
    var W = lv.w * S3, cx = W / 2, top = lv.type === "final" ? 7.6 : 4.5, hf = Math.tan(cam.fov * Math.PI / 360);
    var dz = Math.max((W / 2 + 0.6) / (hf * asp), (top + 3) / (hf * 2)) * 0.92;
    target = { x: cx, y: top * 0.5 + dz * 0.5, z: dz * 0.8, lx: cx, ly: top * 0.3 + 0.4 };
  }
  var c = this.cc || (this.cc = Object.assign({}, target)), kf = Math.abs(target.x - c.x) > 20 ? 1 : 1 - Math.pow(0.0025, dt);
  Object.keys(target).forEach(function (k2) { c[k2] += (target[k2] - c[k2]) * kf; });
  cam.position.set(c.x, c.y, c.z); cam.lookAt(c.lx, c.ly, 0);
  this.sun.position.set(c.lx - 7, 16, 11); this.sun.target.position.set(c.lx, 0, 0);
  // fondo vivo
  this.bg.position.x = c.x * 0.55; this.clouds.forEach(function (cl) { cl.position.x += cl.userData.v * dt; if (cl.position.x > 260) cl.position.x = -30; });
  this.bg.children.forEach(function (o) { if (o.userData.candy) o.userData.candy.rotation.z += o.userData.spin * dt; });
  if (this.crowdG) this.crowdG.children.forEach(function (b) { if (b.userData.ph != null) b.position.y = b.userData.y + Math.max(0, Math.sin(now / 180 + b.userData.ph)) * 0.18; });
  this.sl.position.x = c.x; var pa = this.sl.geometry.attributes.position, A = pa.array, B = this.slBase, tt = now / 700;
  if (!view.api.rm) { for (var v = 0; v < A.length; v += 3) A[v + 1] = Math.sin((B[v] + c.x) * 0.7 + tt) * 0.08 + Math.cos(B[v + 2] * 0.9 + tt * 1.3) * 0.06; pa.needsUpdate = true; this.sl.geometry.computeVertexNormals(); }
  // partículas (vienen en coordenadas del juego)
  var n = 0, tmp = this.tmp, col = this.col;
  view.parts.forEach(function (q) { if (n >= 320) return; tmp.position.set(X3(q.x), Y3(q.y), q.z == null ? (q.z = (Math.random() - 0.5) * 1.6) : q.z); tmp.rotation.set(q.x * 0.1, q.y * 0.13, now / 200 + n); var s = Math.max(0.2, Math.min(1, q.life * 2)) * (q.s / 5); tmp.scale.set(s, s, s); tmp.updateMatrix(); self.pm.setMatrixAt(n, tmp.matrix); col.set(q.c.indexOf("rgba") === 0 ? "#ffffff" : q.c); self.pm.setColorAt(n, col); n++; });
  this.pm.count = n; this.pm.instanceMatrix.needsUpdate = true; if (this.pm.instanceColor) this.pm.instanceColor.needsUpdate = true;
  this.r.render(this.scene, cam);
  // si el equipo no da, bajamos la calidad una vez
  this.ft.push(dt); if (this.ft.length > (this.q === 0 ? 60 : 40)) { var avg = this.ft.reduce(function (a, b) { return a + b; }, 0) / this.ft.length; this.ft = []; if (avg > 0.045 && this.q === 0) { view.drop3d(); return; } if (avg > 0.026 && this.q > 0) { this.q--; if (this.q === 0) { this.sun.castShadow = false; this.r.shadowMap.enabled = false; } this.r.setPixelRatio(1); this.resize(this.W, this.H); } }   // si ni así anda fluido, volvemos al 2D
};
R3D.prototype.beamMesh = function (g, b) {
  var T = this.T; while (g.children.length) g.remove(g.children[0]); g.userData.hi = b.hi; g.userData.dir = b.dir;
  var col = b.hi ? "#a78bfa" : "#fb923c", tex = ctex(this.T, 128, 32, function (c, w, h) { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(255,255,255,.9)"; c.font = "bold 24px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(b.dir > 0 ? "▶ ▶ ▶" : "◀ ◀ ◀", w / 2, h / 2 + 1); });
  var m = new T.MeshStandardMaterial({ color: col, roughness: 0.3 }), mf = new T.MeshStandardMaterial({ map: tex, roughness: 0.3 });
  var bar = this.mesh(this.box(b.w * S3, b.h * S3, D3 + 0.6, 0.12), m, g); bar.userData.shared = true;
  var front = this.mesh(this.geo(new T.PlaneGeometry(b.w * S3 * 0.9, b.h * S3 * 0.8)), mf, g, 0, 0, (D3 + 0.6) / 2 + 0.01); front.castShadow = false;
};
R3D.prototype.project = function (x, y, z) { var v = new this.T.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H, ok: v.z < 1 }; };
R3D.prototype.dispose = function () { this.clearLevel(); this.geos.forEach(function (g) { g.dispose(); }); Object.keys(this.mats).forEach(function (k) { this.mats[k].dispose(); }, this); this.r.dispose(); try { this.r.forceContextLoss(); } catch (e) {} if (this.r.domElement.parentNode) this.r.domElement.remove(); };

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
  this.resize = function () { var r = self.stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return; self.cv.width = Math.round(r.width * dpr); self.cv.height = Math.round(r.height * dpr || r.width * 9 / 16 * dpr); self.scale = self.cv.height / VH; self.vw = self.cv.width / self.scale; if (self.r3) self.r3.resize(self.cv.clientWidth || r.width, self.cv.clientHeight || r.height); };
  window.addEventListener("resize", this.resize); this.resize();
  load3D(function (ok) { if (!ok || self.dead) return; try { self.r3 = new R3D(self, self.stage); self.stage.classList.add("is3d"); self.resize(); } catch (e) { self.r3 = null; } });   // si hay WebGL, la pista se ve en 3D
  this.iv = setInterval(function () { self.send(); }, 100);
  var loop = function () { if (self.dead) return; self.raf = requestAnimationFrame(loop); try { self.draw(); } catch (e) { if (!self.drawErr) { self.drawErr = 1; console.error("[dibujo]", e); } } }; this.raf = requestAnimationFrame(loop);   // un error de dibujo nunca congela el juego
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
  if (this.r3) { this.stepParts(); this.r3.frame(st, d, lv, this); if (!this.r3) return; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.cv.width, this.cv.height); this.labels3d(ctx, st, d); this.drawHud(ctx, st, d, lv); return; }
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
  this.stepParts(); this.parts.forEach(function (q) { ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 2)); ctx.fillStyle = q.c; if (q.star) { ctx.font = "12px Arial"; ctx.fillText("★", q.x, q.y); } else ctx.fillRect(q.x, q.y, q.s, q.s); }); ctx.globalAlpha = 1;
  this.drawHud(ctx, st, d, lv);
};
View.prototype.drop3d = function () { if (!this.r3) return; try { this.r3.dispose(); } catch (e) {} this.r3 = null; this.stage.classList.remove("is3d"); this.resize(); };
View.prototype.stepParts = function () { this.parts = this.parts.filter(function (q) { q.life -= 1 / 60; q.x += q.vx / 60; q.y += q.vy / 60; q.vy += 900 / 60; return q.life > 0; }); };
View.prototype.labels3d = function (ctx, st, d) {          // nombres arriba de cada poroto (proyectados desde la escena 3D)
  var self = this, dpr = this.cv.width / (this.cv.clientWidth || 1), n = st.p.length;
  st.p.forEach(function (p, i) { if (p[5] & 32) return; var b = self.r3.beans[i]; if (!b || !b.g.visible) return; var q = self.r3.project(b.g.position.x, b.g.position.y + 1.6, b.g.position.z); if (!q.ok) return;
    var x = q.x * dpr, y = q.y * dpr, me = i === self.my, nm = (d.names && d.names[i]) || ""; ctx.font = "bold " + Math.round(12 * dpr) + "px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillText(nm, x + dpr, y + dpr); ctx.fillStyle = me ? "#fde047" : "#fff"; ctx.fillText(nm, x, y);
    if (me) { ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.moveTo(x - 6 * dpr, y - 18 * dpr); ctx.lineTo(x + 6 * dpr, y - 18 * dpr); ctx.lineTo(x, y - 10 * dpr); ctx.fill(); } });
};
View.prototype.drawHud = function (ctx, st, d, lv) {
  var self = this, sc = this.scale, vw = this.vw; ctx.setTransform(sc, 0, 0, sc, 0, 0);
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
    var alive = st.p.filter(function (p) { return !(p[5] & 32); }).length, left = Math.max(0, Math.ceil((lv.dur || 0) - (st.t || 0)));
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
View.prototype.destroy = function () { this.dead = true; if (this.r3) { try { this.r3.dispose(); } catch (e) {} this.r3 = null; } cancelAnimationFrame(this.raf); clearInterval(this.iv); document.removeEventListener("keydown", this.onKey); document.removeEventListener("keyup", this.onKey); window.removeEventListener("blur", this.onBlur); window.removeEventListener("resize", this.resize); if (LIVE && this.api.isHost) LIVE = null; };
root.OnlineGames.register("carrera", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
