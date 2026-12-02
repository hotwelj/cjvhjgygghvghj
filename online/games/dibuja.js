/* Dibujá y adiviná — 2 a 8 jugadores. Uno dibuja, los demás adivinan escribiendo. Cuanto antes adivinás, más puntos. */
(function (root) {
"use strict";
var WORDS = {
  facil: ["Mate", "Sol", "Casa", "Pelota", "Perro", "Gato", "Árbol", "Auto", "Flor", "Luna", "Pez", "Banana", "Manzana", "Helado", "Torta", "Silla", "Mesa", "Cama", "Zapato", "Sombrero", "Anteojos", "Reloj", "Llave", "Globo", "Nube", "Lluvia", "Estrella", "Corazón", "Barco", "Avión", "Tren", "Bicicleta", "Pizza", "Huevo", "Lápiz", "Libro", "Teléfono", "Vaso", "Taza", "Cuchara", "Tenedor", "Paraguas", "Remera", "Pantalón", "Media", "Guitarra", "Tambor", "Escalera", "Puerta", "Ventana", "Vela", "Regalo", "Dado", "Moneda", "Hueso", "Oreja", "Ojo", "Nariz", "Boca", "Mano", "Pie", "Diente", "Montaña", "Volcán", "Isla", "Playa", "Ola", "Fuego", "Hielo", "Muñeco de nieve", "Arco iris", "Caracol", "Araña", "Mariposa", "Abeja", "Hormiga", "Vaca", "Chancho", "Pato", "Gallina", "Pingüino", "Jirafa", "Elefante", "León", "Tortuga", "Serpiente", "Conejo", "Ratón", "Caballo", "Pájaro"],
  medio: ["Empanada", "Choripán", "Asado", "Alfajor", "Medialuna", "Milanesa", "Termo", "Bombilla", "Colectivo", "Subte", "Semáforo", "Obelisco", "Kiosco", "Heladera", "Pava", "Ventilador", "Lavarropas", "Microondas", "Control remoto", "Inodoro", "Ducha", "Escoba", "Balde", "Carpincho", "Hornero", "Ñandú", "Yacaré", "Tucán", "Cóndor", "Llama", "Arquero", "Penal", "Botines", "Camiseta", "Trofeo", "Medalla", "Podio", "Cancha", "Raqueta", "Paleta", "Patineta", "Patines", "Hamaca", "Tobogán", "Calesita", "Cometa", "Barrilete", "Faro", "Castillo", "Carpa", "Fogata", "Linterna", "Brújula", "Mapa", "Tesoro", "Pirata", "Robot", "Fantasma", "Bruja", "Dragón", "Sirena", "Unicornio", "Extraterrestre", "Cohete", "Planeta", "Satélite", "Telescopio", "Microscopio", "Imán", "Batería", "Enchufe", "Lamparita", "Computadora", "Auriculares", "Cámara", "Televisor", "Joystick", "Dinosaurio", "Pulpo", "Tiburón", "Ballena", "Medusa", "Cangrejo", "Estrella de mar", "Cactus", "Hongo", "Palmera", "Tractor", "Ambulancia", "Bombero", "Policía", "Doctor", "Cocinero", "Astronauta", "Mago", "Payaso", "Rey", "Princesa"],
  dificil: ["Dulce de leche", "Fernet con coca", "Asado del domingo", "Bandoneón", "Tango", "Gaucho", "Poncho", "Boleadoras", "Cataratas", "Glaciar", "Mundial", "Gol de media cancha", "Tarjeta roja", "Offside", "VAR", "Hinchada", "Bombo", "Murga", "Feriado", "Vacaciones", "Siesta", "Mudanza", "Cumpleaños", "Casamiento", "Graduación", "Examen", "Recreo", "Pizarrón", "Mochila", "Calculadora", "Wifi", "Contraseña", "Selfie", "Influencer", "Meme", "Videollamada", "Batería baja", "Embotellamiento", "Peaje", "Gomería", "Taller mecánico", "Supermercado", "Changuito", "Caja registradora", "Ascensor", "Escalera mecánica", "Terremoto", "Tornado", "Eclipse", "Aurora boreal", "Agujero negro", "Pirámide", "Momia", "Esfinge", "Torre Eiffel", "Estatua de la Libertad", "Hombre lobo", "Vampiro", "Zombi", "Superhéroe", "Ninja", "Samurái", "Vikingo", "Caballero", "Espantapájaros", "Telaraña", "Huella", "Sombra", "Reflejo", "Eco", "Insomnio", "Pesadilla", "Hipo", "Estornudo", "Bostezo", "Cosquillas", "Abrazo", "Aplauso", "Pulgar arriba", "Guiño"]
};
function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, "").replace(/\s+/g, " ").trim(); }
function lev(a, b) { var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) d[i] = [i]; for (j = 0; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function isHit(g, w) { g = norm(g); w = norm(w); if (!g) return 0; if (g === w || g.replace(/ /g, "") === w.replace(/ /g, "") || g.replace(/s$/, "") === w.replace(/s$/, "")) return 2; return (w.length >= 5 && lev(g, w) <= 1) || (w.length >= 9 && lev(g, w) <= 2) ? 1 : 0; }   // 2 = acertó, 1 = ¡casi!
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
function hintOf(word, shown) { return word.split("").map(function (ch, i) { return ch === " " ? " " : shown[i] ? ch : "_"; }).join(""); }
var CW = 1000, CH = 625, T_CHOOSE = 15000, T_REVEAL = 6000, MAX_PTS = 24000;
var COLORS = ["#111827", "#ffffff", "#9ca3af", "#ef4444", "#f97316", "#facc15", "#22c55e", "#0ea5e9", "#2563eb", "#a855f7", "#ec4899", "#92400e"];
var core = { WORDS: WORDS, isHit: isHit, hintOf: hintOf, norm: norm };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; var o = api.opts || {}; this.laps = [1, 2, 3].indexOf(o.vueltas) > -1 ? o.vueltas : 2; this.T = [60, 80, 100].indexOf(o.tiempo) > -1 ? o.tiempo * 1000 : 80000; }
Host.prototype.start = function () {
  var self = this; this.score = this.seats.map(function () { return 0; }); this.turnN = -1; this.used = {}; this.tid = 0; this.over = null; this.hist = [];
  this.api.chatGate(function (from, m) { return self.gate(from, m); });
  this.nextTurn();
};
Host.prototype.later = function (ms, fn) { var self = this, id = ++this.tid; this.deadline = Date.now() + ms; this.api.timer(function () { if (self.tid === id) fn.call(self); }, ms); };
Host.prototype.gate = function (from, m) {           // en el chat también se puede adivinar; lo que delata la palabra no se publica
  var seat = this.seats.indexOf(from); if (this.ph !== "draw" || seat < 0) return null;
  if (seat === this.drawer) return "Estás dibujando: no podés escribir en el chat hasta que termine la ronda.";
  if (this.got[seat] != null) return "Ya adivinaste: esperá a que termine la ronda para chatear (así no ayudás).";
  var h = m != null ? isHit(m, this.word) : 0;
  if (h === 2) { this.guess(seat, m); return "¡Adivinaste! (no se muestra en el chat)"; }
  if (h === 1) return "¡Casi! Estás muy cerca.";
  return null;
};
Host.prototype.nextTurn = function () {
  this.turnN++; var n = this.seats.length, self = this;
  if (this.turnN >= this.laps * n) { this.ph = "over"; this.over = true; this.push(true); return; }
  this.drawer = this.turnN % n;
  if (!this.api.online(this.seats[this.drawer])) return this.nextTurn();
  var pick = function (tier) { var pool = WORDS[tier].filter(function (w) { return !self.used[w]; }); if (!pool.length) pool = WORDS[tier]; return pool[rnd(pool.length)]; };
  this.opts3 = [pick("facil"), pick("medio"), pick("dificil")]; this.word = null; this.strokes = []; this.pts = 0; this.got = {}; this.gain = null;
  this.ph = "choose"; this.later(T_CHOOSE, function () { this.choose(rnd(3)); }); this.push(true);
};
Host.prototype.choose = function (k) {
  this.word = this.opts3[k]; this.tier = ["facil", "medio", "dificil"][k]; this.used[this.word] = 1; this.shown = {}; this.t0 = Date.now(); this.feed = [];
  this.ph = "draw"; this.later(this.T, this.endTurn); this.schedHints(); this.push(true);
};
Host.prototype.schedHints = function () {            // pistas: se van destapando letras a medida que pasa el tiempo
  var self = this, id = this.tid, letters = []; for (var i = 0; i < this.word.length; i++) if (this.word[i] !== " ") letters.push(i);
  var nh = Math.max(1, Math.min(3, Math.floor(letters.length / 3)));
  for (var k = 1; k <= nh; k++) (function (k) { self.api.timer(function () { if (self.tid !== id || self.ph !== "draw") return; var free = letters.filter(function (i) { return !self.shown[i]; }); if (free.length > 1) { self.shown[free[rnd(free.length)]] = 1; self.push(false); } }, self.T * (0.35 + 0.5 * k / (nh + 1))); })(k);
};
Host.prototype.guess = function (seat, txt) {
  if (this.ph !== "draw" || seat === this.drawer || this.got[seat] != null) return;
  var h = isHit(txt, this.word);
  if (h === 2) {
    var left = Math.max(0, this.deadline - Date.now()) / this.T, order = Object.keys(this.got).length;
    var pts = Math.round(60 + 240 * left) + (order === 0 ? 40 : order === 1 ? 20 : 0);
    this.got[seat] = pts; this.score[seat] += pts; this.feed.push({ s: seat, ok: true });
    var others = this.seats.filter(function (u, i) { return i !== this.drawer && this.api.online(u); }, this);
    if (Object.keys(this.got).length >= others.length) this.endTurn(); else this.push(false);
  } else if (h === 1) this.api.send(this.seats[seat], { k: "casi" });
  else { this.feed.push({ s: seat, t: String(txt).replace(/\s+/g, " ").trim().slice(0, 30) }); if (this.feed.length > 40) this.feed.shift(); this.push(false); }
};
Host.prototype.endTurn = function () {
  if (this.ph !== "draw") return; var n = Object.keys(this.got).length, self = this;
  var dp = n ? Math.round(Object.keys(this.got).reduce(function (a, k) { return a + self.got[k]; }, 0) / n * 0.5 + 25 * n) : 0;   // el que dibuja cobra si lo entendieron
  this.score[this.drawer] += dp; this.gain = { drawer: dp, got: this.got, word: this.word };
  this.hist.push({ d: this.drawer, w: this.word, n: n });
  this.ph = "reveal"; this.later(T_REVEAL, this.nextTurn); this.push(false);
};
Host.prototype.view = function (seat, full) {
  var me = seat === this.drawer, done = this.ph === "reveal" || this.ph === "over";
  var v = { k: "s", ph: this.ph, drawer: this.drawer, turn: this.turnN, total: this.laps * this.seats.length, score: this.score, left: Math.max(0, (this.deadline || 0) - Date.now()), T: this.T,
    word: this.word && (me || done || (this.got && this.got[seat] != null)) ? this.word : null, hint: this.word ? hintOf(this.word, this.shown || {}) : null,
    choices: this.ph === "choose" && me ? this.opts3 : null, got: this.got ? Object.keys(this.got).map(Number) : [], feed: (this.feed || []).slice(-12), gain: done ? this.gain : null, hist: this.hist, over: this.over };
  if (full) v.strokes = this.strokes || [];
  return v;
};
Host.prototype.push = function (full) { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i, full)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over) return;
  if (d.k === "pick" && this.ph === "choose" && seat === this.drawer && [0, 1, 2].indexOf(d.i) > -1) { this.choose(d.i); return; }
  if (d.k === "g" && this.ph === "draw") { this.guess(seat, String(d.txt || "").slice(0, 40)); return; }
  if (seat !== this.drawer || this.ph !== "draw") return;
  if (d.k === "d" && Array.isArray(d.p) && typeof d.id === "number") {           // trazo (llega por pedazos)
    if (this.pts > MAX_PTS) return; var pts = [];
    for (var i = 0; i + 1 < d.p.length && i < 160; i += 2) { pts.push(Math.max(0, Math.min(CW, d.p[i] | 0)), Math.max(0, Math.min(CH, d.p[i + 1] | 0))); }
    var c = COLORS.indexOf(d.c) > -1 ? d.c : "#111827", w = [4, 9, 18, 36].indexOf(d.w) > -1 ? d.w : 9;
    var st = this.strokes.filter(function (s) { return s.id === d.id; })[0];
    if (!st) { st = { id: d.id, c: c, w: w, p: [] }; this.strokes.push(st); }
    st.p = st.p.concat(pts); this.pts += pts.length / 2;
    this.api.all({ k: "d", id: d.id, c: c, w: w, p: pts }); return;
  }
  if (d.k === "undo") { this.strokes.pop(); this.api.all({ k: "redraw", strokes: this.strokes }); return; }
  if (d.k === "clear") { this.strokes = []; this.pts = 0; this.api.all({ k: "redraw", strokes: [] }); return; }
};
Host.prototype.onLeave = function (u) { var s = this.seats.indexOf(u); if (s === this.drawer && (this.ph === "draw" || this.ph === "choose")) { if (this.ph === "choose") this.nextTurn(); else this.endTurn(); } else this.push(false); };
Host.prototype.onRejoin = function (u) { var i = this.seats.indexOf(u); if (i > -1) this.api.send(u, this.view(i, true)); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }

/* ── Vista ── */
function View(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.last = null; this.strokes = []; this.cur = null; this.sid = (Date.now() % 100000) * 10; this.color = COLORS[0]; this.width = 9; this.buf = [];
  var w = el("div", "g-wrap dj"); this.w = w;
  this.head = el("div", "dj-head"); this.info = el("span", "dj-info"); this.word = el("b", "dj-word"); this.clock = el("span", "dj-clock"); this.head.appendChild(this.info); this.head.appendChild(this.word); this.head.appendChild(this.clock);
  var main = el("div", "dj-main"), stage = el("div", "dj-stage"); this.cv = el("canvas", "dj-cv"); this.cv.width = CW; this.cv.height = CH; this.cv.setAttribute("aria-label", "Pizarrón de dibujo"); stage.appendChild(this.cv);
  this.over = el("div", "dj-over on-hidden"); stage.appendChild(this.over);
  this.tools = el("div", "dj-tools on-hidden");
  var pal = el("div", "dj-pal"); COLORS.forEach(function (c) { var b = el("button", "dj-col"); b.type = "button"; b.style.background = c; b.setAttribute("aria-label", "Color " + c); b.setAttribute("aria-pressed", String(c === self.color)); b.onclick = function () { self.color = c; [].forEach.call(pal.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); }; pal.appendChild(b); });
  var sz = el("div", "dj-sz"); [[4, "Fino"], [9, "Medio"], [18, "Grueso"], [36, "Enorme"]].forEach(function (v) { var b = el("button", "dj-szb"); b.type = "button"; b.setAttribute("aria-label", "Trazo " + v[1]); var dot = el("i"); dot.style.width = dot.style.height = Math.max(4, v[0] / 2 + 2) + "px"; b.appendChild(dot); b.setAttribute("aria-pressed", String(v[0] === self.width)); b.onclick = function () { self.width = v[0]; [].forEach.call(sz.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); }; sz.appendChild(b); });
  var acts = el("div", "dj-acts"), un = el("button", "on-btn ghost small", "↶ Deshacer"), cl = el("button", "on-btn ghost small", "🗑 Borrar todo"); un.type = cl.type = "button";
  un.onclick = function () { api.act({ k: "undo" }); }; cl.onclick = function () { api.act({ k: "clear" }); }; acts.appendChild(un); acts.appendChild(cl);
  this.tools.appendChild(pal); this.tools.appendChild(sz); this.tools.appendChild(acts);
  var side = el("div", "dj-side"); this.plist = el("ol", "dj-pl"); side.appendChild(this.plist);
  this.feedEl = el("div", "dj-feed"); this.feedEl.setAttribute("aria-live", "polite"); side.appendChild(this.feedEl);
  this.form = el("form", "dj-form"); this.inp = el("input"); this.inp.maxLength = 40; this.inp.placeholder = "Escribí qué es…"; this.inp.setAttribute("aria-label", "Tu respuesta"); this.inp.autocomplete = "off";
  var gb = el("button", "on-btn green", "Probar"); gb.type = "submit"; this.form.appendChild(this.inp); this.form.appendChild(gb);
  this.form.onsubmit = function (e) { e.preventDefault(); var t = self.inp.value.trim(); if (!t) return; api.act({ k: "g", txt: t }); self.inp.value = ""; };
  side.appendChild(this.form);
  main.appendChild(stage); main.appendChild(this.tools); main.appendChild(side); w.appendChild(this.head); w.appendChild(main); rootEl.appendChild(w);
  this.ctx = this.cv.getContext("2d"); this.clearCv();
  // dibujar (solo el que tiene el turno)
  var pos = function (e) { var r = self.cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * CW), Math.round((e.clientY - r.top) / r.height * CH)]; };
  this.cv.addEventListener("pointerdown", function (e) { if (!self.canDraw()) return; e.preventDefault(); try { self.cv.setPointerCapture(e.pointerId); } catch (x) {} self.sid++; var p = pos(e); self.cur = { id: self.sid, c: self.color, w: self.width, p: [p[0], p[1], p[0] + 0.01, p[1]] }; self.strokes.push(self.cur); self.buf = [p[0], p[1], p[0], p[1]]; self.paint(self.cur, 0); });
  this.cv.addEventListener("pointermove", function (e) { if (!self.cur) return; e.preventDefault(); var p = pos(e), q = self.cur.p, lx = q[q.length - 2], ly = q[q.length - 1]; if (Math.abs(p[0] - lx) + Math.abs(p[1] - ly) < 3) return; q.push(p[0], p[1]); self.buf.push(p[0], p[1]); self.paint(self.cur, q.length - 4); if (self.buf.length >= 40) self.flush(); });
  var up = function () { if (!self.cur) return; self.flush(); self.cur = null; }; this.cv.addEventListener("pointerup", up); this.cv.addEventListener("pointercancel", up);
  this.fl = setInterval(function () { self.flush(); }, 70); this.iv = setInterval(function () { self.tick(); }, 250);
}
View.prototype.canDraw = function () { var d = this.last; return !!(d && d.ph === "draw" && d.drawer === this.my); };
View.prototype.flush = function () { if (!this.cur || this.buf.length < 2) return; this.api.act({ k: "d", id: this.cur.id, c: this.cur.c, w: this.cur.w, p: this.buf }); var q = this.cur.p; this.buf = [q[q.length - 2], q[q.length - 1]]; };
View.prototype.clearCv = function () { var c = this.ctx; c.fillStyle = "#fff"; c.fillRect(0, 0, CW, CH); };
View.prototype.paint = function (s, from) {
  var c = this.ctx, p = s.p; c.strokeStyle = s.c; c.fillStyle = s.c; c.lineWidth = s.w; c.lineCap = "round"; c.lineJoin = "round";
  if (p.length <= 4) { c.beginPath(); c.arc(p[0], p[1], s.w / 2, 0, 7); c.fill(); if (p.length < 4) return; }
  c.beginPath(); var i = Math.max(0, from || 0); c.moveTo(p[i], p[i + 1]); for (i += 2; i + 1 < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke();
};
View.prototype.redraw = function (list) { var self = this; this.strokes = list.map(function (s) { return { id: s.id, c: s.c, w: s.w, p: s.p.slice() }; }); this.cur = null; this.clearCv(); this.strokes.forEach(function (s) { self.paint(s, 0); }); };
View.prototype.tick = function () { var d = this.last; if (!d || !this.dl || (d.ph !== "draw" && d.ph !== "choose")) { this.clock.textContent = ""; return; } var s = Math.max(0, Math.ceil((this.dl - Date.now()) / 1000)); this.clock.textContent = "⏱ " + s; this.clock.classList.toggle("hot", d.ph === "draw" && s <= 10); };
View.prototype.recv = function (d) {
  var api = this.api, el = api.el, self = this;
  if (!d) return;
  if (d.k === "casi") { api.toast("¡Casi! Estás muy cerca."); api.sfx("tick"); return; }
  if (d.k === "d") { if (this.last && this.last.drawer === this.my) return; var st = this.strokes.filter(function (s) { return s.id === d.id; })[0]; if (!st) { st = { id: d.id, c: d.c, w: d.w, p: [] }; this.strokes.push(st); } var from = Math.max(0, st.p.length - 2); st.p = st.p.concat(d.p); this.paint(st, from); return; }
  if (d.k === "redraw") { this.redraw(d.strokes || []); return; }
  if (d.k !== "s") return;
  var prev = this.last; this.last = d; this.dl = Date.now() + d.left; var me = d.drawer === this.my, dn = "@" + api.seats[d.drawer];
  if (d.strokes) this.redraw(d.strokes);
  this.info.textContent = d.ph === "over" ? "Fin de la partida" : "Turno " + (d.turn + 1) + " de " + d.total + " · dibuja " + (me ? "vos" : dn);
  if (prev && prev.ph !== d.ph) { if (d.ph === "draw") api.sfx(me ? "turn" : "bell"); if (d.ph === "reveal") api.sfx(d.got.indexOf(this.my) > -1 || (me && d.got.length) ? "win" : "miss"); }
  if (prev && d.got.length > prev.got.length && d.ph === "draw") { var nw = d.got.filter(function (s) { return prev.got.indexOf(s) < 0; }); nw.forEach(function (s) { api.sys("✅ @" + api.seats[s] + " adivinó"); }); api.sfx(nw.indexOf(this.my) > -1 ? "win" : "place"); }
  // palabra / pista
  this.word.className = "dj-word"; this.word.textContent = "";
  if (d.ph === "choose") this.word.textContent = me ? "Elegí qué dibujar" : dn + " está eligiendo…";
  else if (d.ph === "draw") { if (d.word) { this.word.textContent = d.word; this.word.classList.add(me ? "mine" : "ok"); } else { this.word.textContent = d.hint.split("").join(" "); this.word.classList.add("hint"); this.word.setAttribute("aria-label", "Pista: " + d.hint.replace(/_/g, "?").length + " letras"); } }
  else if (d.ph === "reveal" && d.gain) this.word.textContent = "Era: " + d.gain.word;
  this.tools.classList.toggle("on-hidden", !(me && d.ph === "draw")); this.cv.classList.toggle("can", me && d.ph === "draw");
  var canGuess = d.ph === "draw" && !me && d.got.indexOf(this.my) < 0;
  this.inp.disabled = !canGuess; this.form.querySelector("button").disabled = !canGuess; this.form.classList.toggle("on-hidden", me && d.ph === "draw");
  this.inp.placeholder = me ? "Vos dibujás 🎨" : d.got.indexOf(this.my) > -1 ? "¡Adivinaste! Esperá a los demás" : d.ph === "draw" ? "Escribí qué es…" : "Esperando…";
  if (canGuess && (!prev || prev.ph !== "draw") && !("ontouchstart" in window)) setTimeout(function () { self.inp.focus(); }, 50);
  api.chatLock(d.ph === "draw" && (me || d.got.indexOf(this.my) > -1) ? (me ? "Estás dibujando: el chat se abre al terminar la ronda." : "Ya adivinaste: el chat se abre al terminar la ronda.") : null);
  // jugadores
  this.plist.innerHTML = ""; api.seats.map(function (u, i) { return { u: u, i: i, s: d.score[i] }; }).sort(function (a, b) { return b.s - a.s; }).forEach(function (r) {
    var li = el("li", (r.i === d.drawer ? "draw " : "") + (d.got.indexOf(r.i) > -1 ? "got" : "")); li.appendChild(api.avatar(r.u)); var nm = el("span", "nm", "@" + r.u + (r.i === self.my ? " (vos)" : "")); li.appendChild(nm);
    li.appendChild(el("small", null, r.i === d.drawer && d.ph !== "over" ? "✏️" : d.got.indexOf(r.i) > -1 ? "✅" : "")); li.appendChild(el("b", null, String(r.s))); self.plist.appendChild(li); });
  // intentos
  this.feedEl.innerHTML = ""; (d.feed || []).forEach(function (f) { var p = el("p", f.ok ? "ok" : ""); p.appendChild(el("b", null, "@" + api.seats[f.s])); p.appendChild(document.createTextNode(f.ok ? " ¡adivinó!" : ": " + f.t)); self.feedEl.appendChild(p); }); this.feedEl.scrollTop = this.feedEl.scrollHeight;
  // capa sobre el pizarrón
  var ov = this.over; ov.innerHTML = ""; ov.classList.add("on-hidden");
  if (d.ph === "choose") {
    if (prev && prev.ph !== "choose" || !prev) { this.strokes = []; this.clearCv(); }
    ov.classList.remove("on-hidden");
    if (me && d.choices) { ov.appendChild(el("h3", null, "¿Qué dibujás?")); var row = el("div", "dj-choices"); d.choices.forEach(function (wd, k) { var b = el("button", "on-btn " + ["green", "", "red"][k]); b.type = "button"; b.appendChild(el("b", null, wd)); b.appendChild(el("small", null, ["Fácil", "Media", "Difícil"][k])); b.onclick = function () { api.act({ k: "pick", i: k }); }; row.appendChild(b); }); ov.appendChild(row); ov.appendChild(el("p", null, "Si no elegís, se elige sola. No vale escribir letras ni números en el dibujo.")); }
    else { ov.appendChild(el("h3", null, dn + " está eligiendo qué dibujar…")); ov.appendChild(el("p", null, "Escribí abajo lo que te parece que es. Cuanto antes adivines, más puntos.")); }
  } else if (d.ph === "reveal" && d.gain) {
    ov.classList.remove("on-hidden"); ov.classList.add("rev"); ov.appendChild(el("p", null, "La palabra era")); ov.appendChild(el("h3", null, d.gain.word));
    var ul = el("ul", "dj-gain"); Object.keys(d.gain.got).forEach(function (s) { ul.appendChild(el("li", null, "@" + api.seats[s] + " +" + d.gain.got[s])); }); if (d.gain.drawer) ul.appendChild(el("li", "dr", "✏️ @" + api.seats[d.drawer] + " +" + d.gain.drawer)); if (!ul.children.length) ul.appendChild(el("li", null, "Nadie la sacó 😅")); ov.appendChild(ul);
  } else if (d.ph === "over") {
    ov.classList.remove("on-hidden"); var max = Math.max.apply(null, d.score), win = api.seats.filter(function (u, i) { return d.score[i] === max; });
    ov.appendChild(el("h3", null, d.score[this.my] === max ? (win.length > 1 ? "¡Empate arriba!" : "¡Ganaste! 🎨") : "Ganó @" + win.join(" y @"))); api.sfx(d.score[this.my] === max ? "win" : "lose");
    var ol = el("ol", "dj-gain"); api.seats.map(function (u, i) { return { u: u, s: d.score[i] }; }).sort(function (a, b) { return b.s - a.s; }).forEach(function (r) { ol.appendChild(el("li", null, "@" + r.u + " — " + r.s)); }); ov.appendChild(ol);
    var rr = el("div", "row"); if (api.isHost) { var a = el("button", "on-btn green", "Otra partida"), l = el("button", "on-btn ghost", "Volver a la sala"); a.type = l.type = "button"; a.onclick = api.rematch; l.onclick = api.toLobby; rr.appendChild(a); rr.appendChild(l); } else rr.appendChild(el("p", null, "Esperando al host…")); ov.appendChild(rr);
  }
  if (d.ph !== "choose") ov.classList.toggle("rev", d.ph === "reveal");
};
View.prototype.destroy = function () { clearInterval(this.fl); clearInterval(this.iv); this.api.chatLock(null); };
root.OnlineGames.register("dibuja", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
