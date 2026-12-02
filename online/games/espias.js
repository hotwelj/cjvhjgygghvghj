/* Agentes secretos — 4 a 8 jugadores en dos equipos. El jefe de cada equipo da una pista de una palabra y un número;
   su equipo toca las cartas que cree que son suyas. Ojo con la bomba. */
(function (root) {
"use strict";
var WORDS = ["Agua", "Aguja", "Ala", "Alfajor", "Ancla", "Anillo", "Araña", "Árbol", "Arco", "Arena", "Avión", "Bala", "Ballena", "Banco", "Bandera", "Barco", "Barro", "Bastón", "Batería", "Bebé", "Biblioteca", "Bicicleta", "Bigote", "Boca", "Bolsa", "Bomba", "Bosque", "Botón", "Brazo", "Bruja", "Caballo", "Cabeza", "Cable", "Cadena", "Café", "Caja", "Calle", "Cama", "Cámara", "Campana", "Canal", "Cancha", "Cangrejo", "Capa", "Cara", "Carta", "Casa", "Castillo", "Cebolla", "Cementerio", "Centro", "Cerebro", "Chocolate", "Cielo", "Cine", "Cinta", "Circo", "Clave", "Coco", "Cohete", "Cola", "Colectivo", "Columna", "Cometa", "Copa", "Corazón", "Corona", "Correo", "Cruz", "Cuadro", "Cuchillo", "Cuerda", "Cueva", "Dado", "Diamante", "Diente", "Dinosaurio", "Disco", "Doctor", "Dragón", "Ducha", "Escalera", "Escuela", "Espada", "Espejo", "Espía", "Esquina", "Estación", "Estrella", "Examen", "Fantasma", "Faro", "Fiesta", "Flecha", "Flor", "Foco", "Fuego", "Fuente", "Gato", "Gigante", "Globo", "Gol", "Granja", "Guante", "Guerra", "Guitarra", "Hielo", "Hoja", "Hongo", "Hospital", "Hotel", "Hueso", "Huevo", "Iglesia", "Imán", "Isla", "Jardín", "Jaula", "Jefe", "Juez", "Ladrón", "Lámpara", "Láser", "Leche", "León", "Libro", "Limón", "Llama", "Llave", "Lluvia", "Lobo", "Luna", "Luz", "Madera", "Mago", "Mano", "Manzana", "Mapa", "Mar", "Marco", "Máscara", "Mate", "Medalla", "Medusa", "Mesa", "Miel", "Mina", "Mono", "Montaña", "Moneda", "Motor", "Muñeca", "Museo", "Música", "Nariz", "Nave", "Nieve", "Nota", "Nube", "Nudo", "Ojo", "Ola", "Oro", "Oso", "Palo", "Pan", "Papel", "Paraguas", "Parque", "Pata", "Pato", "Pelota", "Perro", "Pez", "Piano", "Pie", "Piedra", "Pila", "Pirata", "Pirámide", "Planta", "Plato", "Playa", "Pluma", "Policía", "Pollo", "Puente", "Puerta", "Pulpo", "Punto", "Radio", "Raíz", "Rana", "Rata", "Rayo", "Red", "Regla", "Reina", "Reloj", "Rey", "Río", "Robot", "Rosa", "Rueda", "Sal", "Satélite", "Selva", "Serpiente", "Silla", "Sirena", "Sol", "Sombra", "Sombrero", "Submarino", "Taxi", "Teatro", "Teclado", "Telaraña", "Tiburón", "Tierra", "Tigre", "Tijera", "Torre", "Tortuga", "Tren", "Trompeta", "Tubo", "Unicornio", "Uña", "Vaca", "Vampiro", "Vela", "Ventana", "Viento", "Vino", "Volcán", "Zapato", "Zorro"];
var TEAM = ["Rojo", "Azul"];
function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, "").trim(); }
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function clueBad(clue, words) {                     // la pista: una sola palabra que no sea (ni contenga) una carta que siga tapada
  var c = norm(clue); if (!c || /\s/.test(c)) return "La pista tiene que ser una sola palabra.";
  if (c.length > 20) return "Muy larga.";
  for (var i = 0; i < words.length; i++) { var w = norm(words[i]); if (c === w || (c.length >= 3 && w.indexOf(c) > -1) || (w.length >= 3 && c.indexOf(w) > -1)) return "No podés usar una palabra del tablero (ni parte de una)."; }
  return null;
}
var core = { WORDS: WORDS, clueBad: clueBad };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; var o = api.opts || {}; this.games = o.partidas === 3 ? 3 : 1; this.clock = o.reloj === 1; }
Host.prototype.start = function () {
  var self = this; this.wins = [0, 0]; this.gameN = 0; this.tid = 0; this.over = null; this.log = [];
  this.api.chatGate(function (from) { var s = self.seats.indexOf(from); if (self.ph === "guess" && s === self.chief[self.turn]) return "Sos el jefe: mientras tu equipo adivina no podés hablar (ni hacer caras 😉)."; return null; });
  this.newGame();
};
Host.prototype.later = function (ms, fn) { var self = this, id = ++this.tid; this.deadline = ms ? Date.now() + ms : 0; if (ms) this.api.timer(function () { if (self.tid === id) fn.call(self); }, ms); };
Host.prototype.members = function (t) { var out = []; for (var i = t; i < this.seats.length; i += 2) out.push(i); return out; };
Host.prototype.newGame = function () {
  this.gameN++; var first = rnd(2), words = shuffle(WORDS.slice()).slice(0, 25);
  var keys = []; for (var i = 0; i < 9; i++) keys.push(first); for (i = 0; i < 8; i++) keys.push(1 - first); for (i = 0; i < 7; i++) keys.push(2); keys.push(3);   // 2 = neutral, 3 = bomba
  this.words = words; this.key = shuffle(keys); this.rev = words.map(function () { return false; }); this.turn = first; this.first = first;
  var self = this; this.chief = [0, 1].map(function (t) { var m = self.members(t); return m[(self.gameN - 1) % m.length]; });   // el jefe va rotando entre partidas
  this.log = []; this.clue = null; this.result = null; this.endLeft = null; this.toClue();
};
Host.prototype.left = function (t) { var n = 0; for (var i = 0; i < 25; i++) if (this.key[i] === t && !this.rev[i]) n++; return n; };
Host.prototype.toClue = function () { this.ph = "clue"; this.clue = null; this.later(this.clock ? 120000 : 0, function () { this.clue = { w: "(sin pista)", n: 1, t: this.turn }; this.log.push({ t: this.turn, clue: "(sin pista)", n: 1, picks: [] }); this.toGuess(); }); this.push(); };
Host.prototype.toGuess = function () { this.ph = "guess"; this.guesses = 0; this.later(this.clock ? 120000 : 0, this.endTurn); this.push(); };
Host.prototype.endTurn = function () { if (this.ph !== "guess") return; this.turn = 1 - this.turn; this.toClue(); };
Host.prototype.finish = function (winner, why) {
  this.wins[winner]++; this.result = { w: winner, why: why }; this.endLeft = [this.left(0), this.left(1)]; this.rev = this.rev.map(function () { return true; });
  var need = Math.ceil(this.games / 2 + 0.01); this.ph = "end";
  if (this.wins[winner] >= need || this.gameN >= this.games) { this.over = { w: this.wins[0] === this.wins[1] ? winner : (this.wins[0] > this.wins[1] ? 0 : 1) }; this.later(0); }
  else this.later(9000, this.newGame);
  this.push();
};
Host.prototype.view = function (seat) {
  var t = seat % 2, chief = this.chief[t] === seat, self = this;
  return { k: "s", ph: this.ph, turn: this.turn, chief: this.chief, words: this.words, rev: this.rev,
    key: this.key.map(function (k, i) { return chief || self.rev[i] || self.ph === "end" ? k : -1; }),
    left: this.ph === "end" && this.endLeft ? this.endLeft : [this.left(0), this.left(1)], clue: this.clue, guesses: this.guesses || 0, log: this.log.slice(-10), wins: this.wins, gameN: this.gameN, games: this.games,
    tl: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0, result: this.result, over: this.over };
};
Host.prototype.push = function () { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over) return; var t = seat % 2;
  if (d.k === "clue" && this.ph === "clue" && seat === this.chief[this.turn]) {
    var w = String(d.w || "").trim().slice(0, 20), n = d.n === 0 || d.n === 99 ? d.n : Math.max(1, Math.min(9, d.n | 0));
    var hidden = this.words.filter(function (x, i) { return !this.rev[i]; }, this), bad = clueBad(w, hidden);
    if (bad) { this.api.send(from, { k: "bad", why: bad }); return; }
    this.clue = { w: w, n: n, t: this.turn }; this.log.push({ t: this.turn, clue: w, n: n, picks: [] }); this.toGuess(); return;
  }
  if (d.k === "pick" && this.ph === "guess" && t === this.turn && seat !== this.chief[t] && Number.isInteger(d.i) && d.i >= 0 && d.i < 25 && !this.rev[d.i]) {
    this.rev[d.i] = true; this.guesses++; var k = this.key[d.i], L = this.log[this.log.length - 1]; if (L) L.picks.push({ i: d.i, k: k, s: seat });
    if (k === 3) { this.finish(1 - t, "bomba"); return; }
    if (this.left(0) === 0) { this.finish(0, "todas"); return; } if (this.left(1) === 0) { this.finish(1, "todas"); return; }
    var max = this.clue.n === 0 || this.clue.n === 99 ? 99 : this.clue.n + 1;
    if (k !== t || this.guesses >= max) { this.turn = 1 - t; this.toClue(); return; }
    this.push(); return;
  }
  if (d.k === "pass" && this.ph === "guess" && t === this.turn && seat !== this.chief[t] && this.guesses > 0) { this.endTurn(); return; }
};
Host.prototype.onLeave = function (u) {
  var s = this.seats.indexOf(u); if (s < 0 || this.over) return; var t = s % 2;
  if (this.chief[t] === s) { var m = this.members(t).filter(function (i) { return i !== s && this.api.online(this.seats[i]); }, this); if (m.length) this.chief[t] = m[0]; }   // si se va el jefe, agarra otro del equipo
  this.push();
};
Host.prototype.onRejoin = function () { this.push(); };
if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }

/* ── Vista ── */
function View(rootEl, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.team = this.my % 2; this.last = null;
  var w = el("div", "g-wrap ag"); this.w = w;
  this.top = el("div", "ag-top"); this.sc = [0, 1].map(function (t) { var b = el("div", "ag-team t" + t); b.appendChild(el("b", null, TEAM[t])); b.appendChild(el("span", "n")); b.appendChild(el("small")); return b; });
  this.mid = el("div", "ag-mid"); this.top.appendChild(this.sc[0]); this.top.appendChild(this.mid); this.top.appendChild(this.sc[1]);
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  this.ctl = el("div", "ag-ctl");
  this.grid = el("div", "ag-grid"); this.grid.setAttribute("role", "grid"); this.grid.setAttribute("aria-label", "Tablero de 25 cartas");
  this.cards = []; for (var i = 0; i < 25; i++) (function (i) { var b = el("button", "ag-card"); b.type = "button"; b.onclick = function () { api.act({ k: "pick", i: i }); }; self.cards.push(b); self.grid.appendChild(b); })(i);
  this.logEl = el("ol", "ag-log");
  var hd = el("details", "ag-hist"); hd.appendChild(el("summary", null, "Pistas de esta partida")); hd.appendChild(this.logEl);
  w.appendChild(this.top); w.appendChild(this.status); w.appendChild(this.ctl); w.appendChild(this.grid); w.appendChild(hd); rootEl.appendChild(w);
  this.iv = setInterval(function () { self.tick(); }, 500);
}
View.prototype.tick = function () { if (!this.dl) return; var s = Math.max(0, Math.ceil((this.dl - Date.now()) / 1000)); if (this.clk) this.clk.textContent = "⏱ " + Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); };
View.prototype.recv = function (d) {
  var api = this.api, el = api.el, self = this;
  if (d && d.k === "bad") { api.toast(d.why); api.sfx("miss"); if (this.ci) { this.ci.disabled = false; this.ci.focus(); } return; }
  if (!d || d.k !== "s") return; var prev = this.last; this.last = d; this.dl = d.tl ? Date.now() + d.tl : 0;
  var t = this.team, chief = d.chief[t] === this.my, myTurn = d.turn === t, nm = function (i) { return "@" + api.seats[i] + (i === self.my ? " (vos)" : ""); };
  [0, 1].forEach(function (k) { var b = self.sc[k]; b.querySelector(".n").textContent = d.left[k] + " por encontrar"; b.querySelector("small").textContent = "Jefe: " + nm(d.chief[k]) + (d.games > 1 ? " · " + d.wins[k] + " ganada" + (d.wins[k] === 1 ? "" : "s") : ""); b.classList.toggle("on", d.turn === k && d.ph !== "end"); });
  this.mid.innerHTML = ""; this.mid.appendChild(el("small", null, "Sos del equipo " + TEAM[t] + (chief ? " · sos el jefe" : "")));
  if (d.clue && d.ph === "guess") { var cb = el("div", "ag-clue t" + d.clue.t); cb.appendChild(el("b", null, d.clue.w)); cb.appendChild(el("span", null, d.clue.n === 99 ? "∞" : String(d.clue.n))); this.mid.appendChild(cb); }
  this.clk = d.tl ? el("span", "ag-clk") : null; if (this.clk) { this.mid.appendChild(this.clk); this.tick(); }
  if (prev && prev.turn !== d.turn && d.ph !== "end") api.sfx(myTurn ? "turn" : "tick");
  if (prev && d.ph === "guess" && prev.clue !== d.clue && d.clue && (!prev.clue || prev.clue.w !== d.clue.w || prev.ph !== "guess")) api.sys("🕵️ Pista de " + TEAM[d.clue.t] + ": «" + d.clue.w + "» " + (d.clue.n === 99 ? "∞" : d.clue.n));
  // cartas
  d.words.forEach(function (wd, i) {
    var b = self.cards[i], k = d.key[i], r = d.rev[i]; b.textContent = wd;
    b.className = "ag-card" + (wd.length > 8 ? " long" : "") + (k >= 0 ? " k" + k : "") + (r ? " rev" : "") + (k >= 0 && !r ? " spy" : "");
    var canPick = d.ph === "guess" && myTurn && !chief && !r; b.disabled = !canPick;
    b.setAttribute("aria-label", wd + (r ? ", " + ["roja", "azul", "neutral", "bomba"][k] : k >= 0 ? " (para vos: " + ["roja", "azul", "neutral", "bomba"][k] + ")" : ""));
  });
  if (prev) d.rev.forEach(function (r, i) { if (r && !prev.rev[i] && d.ph !== "end") { var k = d.key[i]; api.sfx(k === t ? "win" : k === 3 ? "hit" : "miss"); self.cards[i].classList.add("pop"); } });
  // estado y controles
  this.ctl.innerHTML = ""; this.ci = null;
  if (d.ph === "clue") {
    if (myTurn && chief) {
      this.status.textContent = "Sos el jefe: dá una pista de UNA palabra y cuántas cartas tuyas tienen que ver.";
      var f = el("form", "ag-form"), ci = el("input"), ns = el("select"), sb = el("button", "on-btn green", "Dar pista"); ci.maxLength = 20; ci.placeholder = "Una palabra"; ci.setAttribute("aria-label", "Pista"); ci.autocomplete = "off";
      [[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"], [7, "7"], [8, "8"], [9, "9"], [0, "0"], [99, "∞"]].forEach(function (v) { var o = el("option", null, v[1]); o.value = v[0]; ns.appendChild(o); }); ns.setAttribute("aria-label", "Cuántas cartas"); sb.type = "submit";
      f.appendChild(ci); f.appendChild(ns); f.appendChild(sb); f.onsubmit = function (e) { e.preventDefault(); if (!ci.value.trim()) return; ci.disabled = true; api.act({ k: "clue", w: ci.value.trim(), n: +ns.value }); };
      this.ctl.appendChild(f); this.ci = ci; if (!prev || prev.ph !== "clue" || prev.turn !== d.turn) setTimeout(function () { ci.focus(); }, 50);
    } else this.status.textContent = "El jefe " + nm(d.chief[d.turn]) + " (" + TEAM[d.turn] + ") está pensando la pista…";
  } else if (d.ph === "guess") {
    if (myTurn && !chief) {
      var max = d.clue.n === 0 || d.clue.n === 99 ? "las que quieras" : "hasta " + (d.clue.n + 1);
      this.status.textContent = "¡Les toca! Toquen las cartas que van con «" + d.clue.w + "» (" + max + "). Si tocan una que no es suya, se corta.";
      if (d.guesses > 0) { var ps = el("button", "on-btn ghost", "Terminar el turno"); ps.type = "button"; ps.onclick = function () { api.act({ k: "pass" }); }; this.ctl.appendChild(ps); }
    } else if (myTurn && chief) this.status.textContent = "Tu equipo está adivinando. Calladito 🤐";
    else this.status.textContent = "El equipo " + TEAM[d.turn] + " está adivinando…";
  } else if (d.ph === "end" && d.result) {
    var won = d.result.w === t; api.sfx(won ? "win" : "lose");
    this.status.textContent = (d.result.why === "bomba" ? "💣 ¡Tocaron la bomba! " : "") + "Ganó el equipo " + TEAM[d.result.w] + (d.over ? "." : ". La próxima partida arranca en unos segundos…");
    if (d.over) { var row = el("div", "row"); if (api.isHost) { var a = el("button", "on-btn green", "Otra partida"), l = el("button", "on-btn ghost", "Volver a la sala"); a.type = l.type = "button"; a.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(a); row.appendChild(l); } else row.appendChild(el("p", null, "Esperando al host…")); this.ctl.appendChild(row); }
  }
  this.grid.classList.toggle("spymode", chief && d.ph !== "end");
  this.logEl.innerHTML = ""; d.log.forEach(function (L) { var li = el("li", "t" + L.t); li.appendChild(el("b", null, TEAM[L.t] + ": «" + L.clue + "» " + (L.n === 99 ? "∞" : L.n))); li.appendChild(document.createTextNode(L.picks.length ? " → " + L.picks.map(function (p) { return d.words[p.i] + (p.k === L.t ? " ✓" : p.k === 3 ? " 💣" : " ✗"); }).join(", ") : "")); self.logEl.appendChild(li); });
};
View.prototype.destroy = function () { clearInterval(this.iv); };
root.OnlineGames.register("espias", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
