/* Generala — 2 a 4 jugadores, 5 dados, 3 tiradas, 11 casilleros */
(function (root) {
"use strict";
var CATS = [
  { id: "1", name: "Al 1" }, { id: "2", name: "Al 2" }, { id: "3", name: "Al 3" }, { id: "4", name: "Al 4" }, { id: "5", name: "Al 5" }, { id: "6", name: "Al 6" },
  { id: "esc", name: "Escalera" }, { id: "full", name: "Full" }, { id: "poker", name: "Póker" }, { id: "gen", name: "Generala" }, { id: "doble", name: "Doble generala" }
];
function counts(d) { var c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(function (x) { c[x]++; }); return c; }
function isEsc(d) { var s = d.slice().sort().join(""); return s === "12345" || s === "23456" || s === "13456"; }   // 3-4-5-6-1 también es escalera
/* puntos que vale anotar `cat` con estos dados. first = salió en la primera tirada (servida) */
function value(cat, d, first, sheet, servidaMode) {
  var c = counts(d), max = Math.max.apply(null, c);
  if (/^[1-6]$/.test(cat)) return c[+cat] * +cat;
  if (cat === "esc") return isEsc(d) ? (first ? 25 : 20) : 0;
  if (cat === "full") return (c.indexOf(3) > -1 && c.indexOf(2) > -1) ? (first ? 35 : 30) : 0;
  if (cat === "poker") return max >= 4 ? (first ? 45 : 40) : 0;
  if (cat === "gen") return max === 5 ? (first && servidaMode === "puntos" ? 100 : 50) : 0;
  if (cat === "doble") return (max === 5 && sheet && sheet.gen > 0) ? 100 : 0;
  return 0;
}
function total(sheet) { var t = 0; for (var k in sheet) if (sheet[k] != null) t += sheet[k]; return t; }
function rollDie() { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint8Array(1); do { root.crypto.getRandomValues(a); } while (a[0] >= 252); return a[0] % 6 + 1; } return 1 + Math.floor(Math.random() * 6); }
var core = { CATS: CATS, value: value, isEsc: isEsc, total: total };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; this.mode = api.opts.servida === "puntos" ? "puntos" : "gana"; this.roll = api._roll || rollDie; }
Host.prototype.start = function () {
  var self = this; this.sheets = this.seats.map(function () { var s = {}; CATS.forEach(function (c) { s[c.id] = null; }); return s; });
  this.gone = this.seats.map(function () { return false; }); this.turn = 0; this.round = 1; this.over = null; this.paused = null; this.newTurn(true); this.push();
};
Host.prototype.newTurn = function (first) { this.dice = [0, 0, 0, 0, 0]; this.held = [false, false, false, false, false]; this.rolls = 0; this.rid = (this.rid || 0) + 1; this.lastScore = this.lastScore || null; if (!first) this.push(); };
Host.prototype.state = function () { return { k: "s", turn: this.turn, dice: this.dice, held: this.held, rolls: this.rolls, rid: this.rid, sheets: this.sheets, round: this.round, over: this.over, paused: this.paused, gone: this.gone, mode: this.mode, last: this.lastScore }; };
Host.prototype.push = function () { this.api.all(this.state()); };
Host.prototype.alive = function () { var self = this; return this.seats.filter(function (u, i) { return !self.gone[i]; }).length; };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over || this.paused || seat !== this.turn) return;
  if (d.k === "hold" && this.rolls > 0 && this.rolls < 3 && Array.isArray(d.held) && d.held.length === 5) { this.held = d.held.map(Boolean); this.push(); return; }
  if (d.k === "roll" && this.rolls < 3) {
    if (this.rolls > 0 && Array.isArray(d.held) && d.held.length === 5) this.held = d.held.map(Boolean);
    if (this.rolls === 0) this.held = [false, false, false, false, false];
    if (this.rolls > 0 && this.held.every(Boolean)) return;
    for (var i = 0; i < 5; i++) if (!this.held[i]) this.dice[i] = this.roll();
    this.rolls++; this.rid++; this.push(); return;
  }
  if (d.k === "score" && this.rolls > 0) {
    var cat = d.cat, sh = this.sheets[seat]; if (!CATS.some(function (c) { return c.id === cat; }) || sh[cat] !== null) return;
    var first = this.rolls === 1, v = value(cat, this.dice, first, sh, this.mode);
    sh[cat] = v; this.lastScore = { seat: seat, cat: cat, v: v, servida: first && v > 0 && /esc|full|poker|gen/.test(cat), dice: this.dice.slice() };
    if (cat === "gen" && v > 0 && first && this.mode === "gana") { this.over = { w: [seat], servida: true }; this.push(); return; }
    this.advance();
  }
};
Host.prototype.advance = function () {
  var n = this.seats.length, self = this;
  var done = this.sheets.every(function (s, i) { return self.gone[i] || CATS.every(function (c) { return s[c.id] !== null; }); });
  if (done || this.alive() <= 1) return this.finish();
  var t = this.turn; for (var k = 1; k <= n; k++) { var nt = (t + k) % n; if (!this.gone[nt]) { if (nt <= t) this.round++; this.turn = nt; break; } }
  this.newTurn();
};
Host.prototype.finish = function () {
  var self = this, best = -1, w = [];
  this.sheets.forEach(function (s, i) { if (self.gone[i]) return; var t = total(s); if (t > best) { best = t; w = [i]; } else if (t === best) w.push(i); });
  this.over = { w: w }; this.push();
};
Host.prototype.onLeave = function (u) {
  var self = this, i = this.seats.indexOf(u); if (this.over || i < 0) return; this.paused = u; this.push();
  this.api.timer(function () {
    if (self.paused !== u) return; self.paused = null; self.gone[i] = true;
    if (self.alive() <= 1) return self.finish();
    if (self.turn === i) self.advance(); else self.push();
  }, 45000);
};
Host.prototype.onRejoin = function (u) { if (this.paused === u) this.paused = null; this.push(); };


/* ── Compu: guarda lo que más se repite (o la escalera) y anota donde más rinde ── */
function botUtil(cat, v, sh) {
  if (/^[1-6]$/.test(cat)) return v - 2.2 * +cat;
  if (cat === "gen") return v > 0 ? 200 : -9;
  if (cat === "doble") return v > 0 ? 300 : -3;
  return v > 0 ? v * 0.8 : -({ esc: 14, full: 16, poker: 12 })[cat];
}
function Bot(api) { this.api = api; this.seat = api.seats.indexOf(api.me); this.key = ""; this.dif = (api.opts || {}).dif || "normal"; }
Bot.prototype.recv = function (d) {
  if (!d || d.k !== "s" || d.over || d.paused || d.turn !== this.seat) return;
  var key = d.rid + ":" + d.rolls; if (key === this.key) return; this.key = key;
  var api = this.api, sh = d.sheets[this.seat], mode = d.mode;
  if (d.rolls === 0) { api.act({ k: "roll" }); return; }
  var dice = d.dice, first = d.rolls === 1, best = null;
  var dif = this.dif;
  CATS.forEach(function (c) { if (sh[c.id] !== null) return; var v = value(c.id, dice, first, sh, mode), u = dif === "facil" ? v + Math.random() * 3 : botUtil(c.id, v, sh); if (!best || u > best.u) best = { cat: c.id, v: v, u: u }; });
  if (!best) return;
  if (dif === "dificil" && d.rolls < 3) {                       // difícil: prueba las 32 formas de guardar y simula la próxima tirada
    var bestU = best.u, bestMask = -1, rnd = function () { return 1 + Math.floor(Math.random() * 6); };
    var evalDice = function (dd, fst) { var m = -1e9; CATS.forEach(function (c) { if (sh[c.id] !== null) return; var u = botUtil(c.id, value(c.id, dd, fst, sh, mode), sh); if (u > m) m = u; }); return m; };
    for (var mask = 0; mask < 31; mask++) { var tot = 0, N = 160;
      for (var k = 0; k < N; k++) { var dd = dice.map(function (x, i) { return mask & (1 << i) ? x : rnd(); }); var u1 = evalDice(dd, false);
        if (d.rolls === 1) { var m2 = mask; var dd2 = dd.map(function (x, i) { return m2 & (1 << i) ? x : (Math.random() < 0.5 ? x : rnd()); }); u1 = Math.max(u1, evalDice(dd2, false)); }
        tot += u1; }
      var avg = tot / N; if (avg > bestU + 0.5) { bestU = avg; bestMask = mask; } }
    if (bestMask < 0) { api.act({ k: "score", cat: best.cat }); return; }
    api.act({ k: "roll", held: dice.map(function (x, i) { return !!(bestMask & (1 << i)); }) }); return;
  }
  if (dif === "facil") {
    var cf = counts(dice), tf = cf.indexOf(Math.max.apply(null, cf));
    if (d.rolls >= 3 || best.v >= 20 || Math.random() < 0.15) { api.act({ k: "score", cat: best.cat }); return; }
    var hf = dice.map(function (x) { return x === tf; }); if (hf.every(Boolean)) { api.act({ k: "score", cat: best.cat }); return; }
    api.act({ k: "roll", held: hf }); return;
  }
  var cnt = counts(dice), max = Math.max.apply(null, cnt);
  var special = /esc|full|poker|gen|doble/.test(best.cat) && best.v > 0;
  var chaseGen = max === 4 && (sh.gen === null || sh.gen > 0 && sh.doble === null) && d.rolls < 3;
  if (d.rolls >= 3 || (special && !chaseGen) || (max === 5)) { api.act({ k: "score", cat: best.cat }); return; }
  var held = [false, false, false, false, false], distinct = cnt.filter(function (x, i) { return i > 0 && x > 0; }).length;
  if (sh.esc === null && max <= 2 && distinct >= 4) {
    var runs = [[1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [1, 3, 4, 5, 6]], bestRun = null, bh = -1;
    runs.forEach(function (run) { var h = run.filter(function (v) { return cnt[v] > 0; }).length; if (h > bh) { bh = h; bestRun = run; } });
    var used = {}; dice.forEach(function (v, i) { if (bestRun.indexOf(v) > -1 && !used[v]) { used[v] = 1; held[i] = true; } });
  } else {
    var t = 0, tv = -1; for (var v = 1; v <= 6; v++) { var sc = cnt[v] * 10 + (sh[String(v)] === null ? 3 : 0) + v * 0.3; if (cnt[v] && sc > tv) { tv = sc; t = v; } }
    dice.forEach(function (x, i) { held[i] = x === t; });
  }
  if (held.every(Boolean)) { api.act({ k: "score", cat: best.cat }); return; }
  api.act({ k: "roll", held: held });
};
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host, Bot: Bot }; return; }

/* ── Vista ── */
var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function face(el, v) { var f = el("img", "gd-face"); f.alt = ""; f.draggable = false; f.dataset.v = v || 0; f.src = "online/img/dado" + (v || 6) + ".webp?v=1"; if (!v) f.className = "gd-face blank"; return f; }
(function () { for (var i = 1; i <= 6; i++) { var im = new Image(); im.src = "online/img/dado" + i + ".webp?v=1"; } })();
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.last = null; this.ov = null; this.my = api.seats.indexOf(api.me); this.localHeld = null;
  var w = el("div", "g-wrap gd"); w.style.position = "relative";
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  this.info = el("div", "gd-info");
  var tray = el("div", "gd-tray"); this.dice = [];
  for (var i = 0; i < 5; i++) (function (i) {
    var b = el("button", "gd-die"); b.type = "button"; b.onclick = function () { self.toggle(i); }; tray.appendChild(b); self.dice.push(b);
  })(i);
  this.hint = el("div", "gd-hint");
  this.rollBtn = el("button", "on-btn green gd-roll", "Tirar"); this.rollBtn.type = "button"; this.rollBtn.onclick = function () { self.doRoll(); };
  var tw = el("div", "gd-tw"); this.table = el("table", "gd-sheet"); tw.appendChild(this.table);
  w.appendChild(this.info); w.appendChild(this.status); w.appendChild(tray); w.appendChild(this.hint); w.appendChild(this.rollBtn); w.appendChild(tw);
  this.w = w; root.appendChild(w); this.buildSheet();
}
View.prototype.buildSheet = function () {
  var el = this.api.el, api = this.api, self = this, t = this.table, thead = el("thead"), hr = el("tr");
  hr.appendChild(el("th", null, "")); this.heads = api.seats.map(function (u, i) { var th = el("th", null, "@" + u + (u === api.me ? " (vos)" : "")); th.scope = "col"; hr.appendChild(th); return th; });
  thead.appendChild(hr); t.appendChild(thead); var tb = el("tbody"); this.cells = {};
  CATS.forEach(function (c) {
    var tr = el("tr"), th = el("th", null, c.name); th.scope = "row"; tr.appendChild(th); self.cells[c.id] = [];
    api.seats.forEach(function (u, i) {
      var td = el("td"); var b = el("button", "gd-cell"); b.type = "button"; b.disabled = true;
      b.onclick = function () { self.pick(c.id); }; td.appendChild(b); tr.appendChild(td); self.cells[c.id].push(b);
    });
    tb.appendChild(tr);
  });
  var tr = el("tr", "tot"), th = el("th", null, "Total"); tr.appendChild(th); this.tots = api.seats.map(function () { var td = el("td", null, "0"); tr.appendChild(td); return td; }); tb.appendChild(tr);
  t.appendChild(tb);
};
View.prototype.mine = function () { var d = this.last; return d && d.turn === this.my && !d.over && !d.paused; };
View.prototype.toggle = function (i) {
  var d = this.last; if (!this.mine() || d.rolls === 0 || d.rolls >= 3) return;
  var h = (this.localHeld || d.held).slice(); h[i] = !h[i]; this.localHeld = h; this.api.act({ k: "hold", held: h }); this.api.sfx("click"); this.paintDice(d, false);
};
View.prototype.doRoll = function () { var d = this.last; if (!this.mine() || d.rolls >= 3) return; this.api.act({ k: "roll", held: this.localHeld || d.held }); this.rollBtn.disabled = true; };
View.prototype.pick = function (cat) {
  var d = this.last; if (!this.mine() || d.rolls === 0) return; var b = this.cells[cat][this.my];
  if (b.dataset.zero && !b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "¿Tachar?"; var self = this; setTimeout(function () { if (b.dataset.arm) { delete b.dataset.arm; self.paintSheet(self.last); } }, 2200); return; }
  this.api.act({ k: "score", cat: cat }); this.api.sfx("place");
};
View.prototype.paintDice = function (d, rolled) {
  var el = this.api.el, held = this.localHeld || d.held, mine = this.mine(), self = this;
  this.dice.forEach(function (b, i) {
    var v = d.dice[i]; b.innerHTML = ""; b.appendChild(face(el, v)); var h = !!held[i] && d.rolls > 0;
    b.classList.toggle("held", h); b.classList.toggle("blank", !v); b.disabled = !mine || d.rolls === 0 || d.rolls >= 3;
    b.setAttribute("aria-label", "Dado " + (i + 1) + ": " + (v || "sin tirar") + (h ? ", guardado" : "") + (b.disabled ? "" : ". Tocá para " + (h ? "soltarlo" : "guardarlo")));
    b.setAttribute("aria-pressed", h ? "true" : "false");
    if (rolled && !h) { b.classList.remove("roll"); void b.offsetWidth; b.classList.add("roll"); b.style.animationDelay = (i * 0.04) + "s"; }
  });
};
View.prototype.paintSheet = function (d) {
  var api = this.api, self = this, mine = this.mine();
  CATS.forEach(function (c) {
    api.seats.forEach(function (u, i) {
      var b = self.cells[c.id][i], v = d.sheets[i][c.id]; delete b.dataset.arm; delete b.dataset.zero; b.className = "gd-cell";
      if (v !== null) { b.textContent = v === 0 ? "—" : String(v); b.disabled = true; b.classList.add(v === 0 ? "x" : "done"); if (d.last && d.last.seat === i && d.last.cat === c.id) b.classList.add("fresh"); b.setAttribute("aria-label", c.name + " de @" + u + ": " + (v === 0 ? "tachado" : v)); }
      else if (mine && i === self.my && d.rolls > 0) {
        var pv = value(c.id, d.dice, d.rolls === 1, d.sheets[i], d.mode); b.disabled = false; b.textContent = pv ? String(pv) : "tachar"; b.classList.add(pv ? "can" : "zero"); if (!pv) b.dataset.zero = "1";
        b.setAttribute("aria-label", "Anotar " + c.name + ": " + (pv ? pv + " puntos" : "tachar (0)"));
      } else { b.textContent = ""; b.disabled = true; b.setAttribute("aria-label", c.name + " de @" + u + ": libre"); }
    });
  });
  api.seats.forEach(function (u, i) { self.tots[i].textContent = d.gone[i] ? "abandonó" : String(total(d.sheets[i])); self.heads[i].classList.toggle("turn", d.turn === i && !d.over); });
};
View.prototype.recv = function (d) {
  if (!d || d.k !== "s") return; var api = this.api, prev = this.last; this.last = d;
  var rolled = prev && d.rolls > prev.rolls && prev.turn === d.turn, newTurn = !prev || prev.turn !== d.turn || prev.rid !== d.rid && d.rolls === 0;
  if (newTurn || rolled) this.localHeld = null;
  if (!this.mine()) this.localHeld = null;
  this.paintDice(d, rolled); this.paintSheet(d);
  if (rolled) api.sfx("dice");
  var mine = this.mine(); this.rollBtn.disabled = !mine || d.rolls >= 3 || (d.rolls > 0 && (this.localHeld || d.held).every(Boolean));
  this.rollBtn.textContent = d.rolls === 0 ? "Tirar los dados" : d.rolls >= 3 ? "Sin tiradas: anotá" : "Tirar de nuevo (" + (3 - d.rolls) + (3 - d.rolls === 1 ? " queda)" : " quedan)");
  this.rollBtn.style.visibility = mine ? "visible" : "hidden";
  var who = "@" + api.seats[d.turn];
  this.info.textContent = "Ronda " + Math.min(d.round, 11) + " de 11 · Generala servida " + (d.mode === "gana" ? "gana la partida" : "vale 100");
  this.hint.textContent = mine && d.rolls > 0 && d.rolls < 3 ? "Tocá los dados que querés guardar y volvé a tirar, o anotá en la planilla." : mine && d.rolls >= 3 ? "Elegí dónde anotar." : "";
  if (d.paused) this.status.textContent = "@" + d.paused + " se desconectó. Esperando que vuelva…";
  else if (d.over) this.status.textContent = "Fin de la partida";
  else this.status.textContent = mine ? (d.rolls === 0 ? "Tu turno: tirá los dados" : "Tu turno · tirada " + d.rolls + " de 3") : "Juega " + who + (d.rolls ? " · tirada " + d.rolls + " de 3" : "");
  if (d.last && (!prev || !prev.last || JSON.stringify(prev.last) !== JSON.stringify(d.last))) {
    var L = d.last, cname = CATS.filter(function (c) { return c.id === L.cat; })[0].name;
    if (L.servida) api.toast((L.seat === this.my ? "¡" : "@" + api.seats[L.seat] + ": ¡") + cname + " servida!");
    else if (L.cat === "gen" && L.v) api.toast((L.seat === this.my ? "¡Generala!" : "@" + api.seats[L.seat] + " hizo generala"));
    else if (L.cat === "doble" && L.v) api.toast((L.seat === this.my ? "¡Doble generala!" : "@" + api.seats[L.seat] + " hizo doble generala"));
  }
  if (mine && (!prev || prev.turn !== d.turn)) api.sfx("turn");
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"), won = d.over.w.indexOf(this.my) > -1, self = this; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la partida");
  api.sfx(won ? "win" : "lose");
  b.appendChild(el("h3", null, d.over.servida ? (won ? "¡Generala servida!" : "Generala servida de @" + api.seats[d.over.w[0]]) : won ? (d.over.w.length > 1 ? "¡Empate arriba!" : "¡Ganaste!") : "Ganó @" + d.over.w.map(function (i) { return api.seats[i]; }).join(" y @")));
  var rank = api.seats.map(function (u, i) { return { u: u, t: total(d.sheets[i]), g: d.gone[i] }; }).sort(function (a, b2) { return b2.t - a.t; });
  var ol = el("ol", "gd-rank"); rank.forEach(function (r) { ol.appendChild(el("li", null, "@" + r.u + " — " + (r.g ? "abandonó" : r.t + " puntos"))); }); b.appendChild(ol);
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Revancha"), l = el("button", "on-btn ghost", (api.room && api.room.local ? "Salir" : "Volver a la sala")); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov; var f = b.querySelector("button"); if (f) f.focus();
};
View.prototype.destroy = function () {};
root.OnlineGames.register("generala", { Host: Host, View: View, Bot: Bot });
})(typeof window !== "undefined" ? window : globalThis);
