/* Impostor — 3 a 8 jugadores. Todos tienen la palabra menos uno. Pistas por turno, debate, votación. */
(function (root) {
"use strict";
var WORDS = {
  "Comida": ["Asado", "Empanada", "Milanesa", "Choripán", "Alfajor", "Dulce de leche", "Locro", "Medialuna", "Pizza", "Fainá", "Provoleta", "Mate", "Chipá", "Humita", "Ñoquis", "Flan", "Helado", "Sándwich de miga", "Tostado", "Facturas", "Polenta", "Guiso", "Choclo", "Panqueque", "Garrapiñada"],
  "Lugares de Argentina": ["Obelisco", "Bariloche", "Cataratas del Iguazú", "Mar del Plata", "Ushuaia", "Glaciar Perito Moreno", "Caminito", "Mendoza", "Salta", "Córdoba", "Rosario", "Tigre", "Puerto Madryn", "Purmamarca", "Aconcagua", "Villa Gesell", "Plaza de Mayo", "Cerro de los Siete Colores", "El Calafate", "Tandil", "San Martín de los Andes", "Delta", "Valle de la Luna", "Quebrada de Humahuaca", "Península Valdés"],
  "Cosas de la casa": ["Heladera", "Lavarropas", "Pava", "Termo", "Microondas", "Colchón", "Ventilador", "Estufa", "Inodoro", "Ducha", "Escoba", "Control remoto", "Almohada", "Cortina", "Espejo", "Sillón", "Tostadora", "Plancha", "Cafetera", "Velador", "Alfombra", "Balde", "Tender", "Mantel", "Llave"],
  "Animales": ["Carpincho", "Puma", "Yaguareté", "Hornero", "Pingüino", "Ballena", "Cóndor", "Ñandú", "Guanaco", "Vicuña", "Tatú", "Llama", "Perro", "Gato", "Caballo", "Vaca", "Loro", "Tero", "Zorro", "Lobo marino", "Yacaré", "Tucán", "Mulita", "Oveja", "Chancho"],
  "Deportes y juegos": ["Fútbol", "Truco", "Pato", "Básquet", "Tenis", "Rugby", "Hockey", "Vóley", "Pádel", "Boxeo", "Natación", "Ajedrez", "Generala", "Metegol", "Ping pong", "Escondida", "Bolita", "Paleta", "Ciclismo", "Polo", "Golf", "Handball", "Atletismo", "Esgrima", "Skate"],
  "Trabajos": ["Colectivero", "Kiosquero", "Bombero", "Médico", "Maestra", "Plomero", "Electricista", "Panadero", "Carnicero", "Abogado", "Policía", "Enfermera", "Peluquero", "Mozo", "Albañil", "Veterinario", "Arquitecto", "Cocinero", "Taxista", "Cartero", "Periodista", "Dentista", "Jardinero", "Programador", "Árbitro"],
  "En la calle": ["Colectivo", "Subte", "Semáforo", "Kiosco", "Plaza", "Vereda", "Bondi", "Taxi", "Bicicleta", "Moto", "Farmacia", "Panadería", "Verdulería", "Parada", "Puesto de diarios", "Cajero", "Estación de servicio", "Peaje", "Rotonda", "Puente", "Feria", "Garita", "Buzón", "Cancha", "Heladería"],
  "Cosas argentinas": ["Fernet", "Tango", "Gaucho", "Poncho", "Boleadoras", "Bombilla", "Yerba", "Cuarteto", "Murga", "Fileteado", "Choripanería", "Parrilla", "Cancha de barrio", "Asado del domingo", "Bandoneón", "Malambo", "Quincho", "Sobremesa", "Picada", "Cumbia", "Vermut", "Feriado puente", "Chamamé", "Folklore", "Mate cocido"]
};
var CATS = Object.keys(WORDS);
function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, "").replace(/\s+/g, " ").trim(); }
function lev(a, b) { var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 0; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function guessOk(guess, word) { var g = norm(guess), w = norm(word); if (!g) return false; if (g === w) return true; if (g.replace(/s$/, "") === w.replace(/s$/, "")) return true; return w.length >= 6 && lev(g, w) <= 1; }
function saysWord(text, word) { var t = " " + norm(text) + " ", w = norm(word); return w.length > 2 && t.indexOf(" " + w + " ") > -1 || w.split(" ").filter(function (p) { return p.length > 3; }).some(function (p) { return t.indexOf(" " + p + " ") > -1; }); }
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
var T_REVEAL = 7000, T_CLUE = 45000, T_DEBATE = 75000, T_VOTE = 35000, T_GUESS = 30000, T_RESULT = 8000;
var core = { WORDS: WORDS, norm: norm, guessOk: guessOk, saysWord: saysWord };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; var o = api.opts || {}; this.rounds = [3, 5, 8].indexOf(o.rondas) > -1 ? o.rondas : 5; this.passes = o.pistas === 1 ? 1 : 2; this.help = o.ayuda !== 0; }
Host.prototype.start = function () {
  var self = this; this.score = this.seats.map(function () { return 0; }); this.round = 0; this.used = {}; this.hist = []; this.over = null; this.tid = 0;
  this.api.chatGate(function (from) { return self.gate(from); });
  this.newRound();
};
Host.prototype.gate = function (from) {
  if (this.ph === "clues") return "Ahora es el turno de pistas: el chat se abre en el debate.";
  if (this.ph === "guess") return "El impostor está intentando adivinar la palabra…";
  return null;
};
Host.prototype.later = function (ms, fn) { var self = this, id = ++this.tid; this.deadline = Date.now() + ms; this.api.timer(function () { if (self.tid === id) fn.call(self); }, ms); };
Host.prototype.newRound = function () {
  this.round++; var cat = CATS[rnd(CATS.length)], pool = WORDS[cat].filter(function (w) { return !this.used[w]; }, this);
  if (!pool.length) { this.used = {}; pool = WORDS[cat].slice(); }
  this.cat = cat; this.word = pool[rnd(pool.length)]; this.used[this.word] = 1;
  this.imp = rnd(this.seats.length); this.clues = []; this.order = []; var st = rnd(this.seats.length);
  for (var p = 0; p < this.passes; p++) for (var k = 0; k < this.seats.length; k++) this.order.push((st + k) % this.seats.length);
  this.turn = 0; this.votes = {}; this.ready = {}; this.result = null; this.guess = null;
  this.ph = "reveal"; this.later(T_REVEAL, this.startClues); this.push();
};
Host.prototype.startClues = function () { this.ph = "clues"; this.turn = 0; this.nextClue(); };
Host.prototype.nextClue = function () {
  if (this.turn >= this.order.length) { this.ph = "debate"; this.ready = {}; this.later(T_DEBATE, this.startVote); this.push(); return; }
  var seat = this.order[this.turn];
  if (!this.api.online(this.seats[seat])) { this.clues.push({ seat: seat, txt: "", skip: true }); this.turn++; return this.nextClue(); }
  this.later(T_CLUE, function () { this.clues.push({ seat: seat, txt: "", skip: true }); this.turn++; this.nextClue(); }); this.push();
};
Host.prototype.startVote = function () { this.ph = "vote"; this.votes = {}; this.later(T_VOTE, this.tally); this.push(); };
Host.prototype.tally = function () {
  var cnt = {}, self = this, best = -1, top = [];
  Object.keys(this.votes).forEach(function (v) { var t = self.votes[v]; if (t >= 0) cnt[t] = (cnt[t] || 0) + 1; });
  Object.keys(cnt).forEach(function (t) { if (cnt[t] > best) { best = cnt[t]; top = [+t]; } else if (cnt[t] === best) top.push(+t); });
  var out = top.length === 1 ? top[0] : -1;
  this.voteRes = { cnt: cnt, out: out, votes: this.votes };
  if (out === this.imp) { this.ph = "guess"; this.later(T_GUESS, function () { this.finishRound(false, true); }); this.push(); }
  else this.finishRound(false, false);
};
Host.prototype.finishRound = function (guessed, caught) {
  var impWins = !caught || guessed, self = this;
  this.seats.forEach(function (u, i) { if (i === self.imp) { if (impWins) self.score[i] += 2; } else if (!impWins) self.score[i] += 1; });
  this.result = { word: this.word, cat: this.cat, imp: this.imp, caught: caught, guessed: guessed, guess: this.guess, impWins: impWins, out: this.voteRes ? this.voteRes.out : -1, cnt: this.voteRes ? this.voteRes.cnt : {}, votes: this.votes };
  this.hist.push({ round: this.round, word: this.word, cat: this.cat, imp: this.imp, clues: this.clues.slice(), impWins: impWins, guessed: guessed, out: this.result.out });
  this.ph = "result";
  if (this.round >= this.rounds) { this.later(T_RESULT, function () { this.ph = "over"; this.over = true; this.push(); }); }
  else this.later(T_RESULT, this.newRound);
  this.push();
};
Host.prototype.view = function (seat) {
  var self = this, isImp = seat === this.imp, pub = this.ph === "result" || this.ph === "over";
  return {
    k: "s", ph: this.ph, round: this.round, rounds: this.rounds, score: this.score, left: Math.max(0, this.deadline - Date.now()),
    secret: isImp ? { imp: true, cat: this.help ? this.cat : null } : { imp: false, word: this.word, cat: this.cat },
    clues: this.clues, speaker: this.ph === "clues" ? this.order[this.turn] : -1, turn: this.turn, total: this.order.length,
    voted: Object.keys(this.votes).map(Number), myVote: this.votes[seat] != null ? this.votes[seat] : null, ready: Object.keys(this.ready).map(Number),
    guessing: this.ph === "guess" ? this.imp : -1, result: pub ? this.result : null, hist: this.hist, over: this.over
  };
};
Host.prototype.push = function () { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over) return;
  if (d.k === "clue" && this.ph === "clues" && this.order[this.turn] === seat) {
    var txt = String(d.txt || "").replace(/\s+/g, " ").trim().slice(0, 40); if (!txt) return;
    if (seat !== this.imp && saysWord(txt, this.word)) { this.api.send(from, { k: "bad", why: "¡No podés decir la palabra secreta!" }); return; }
    if (this.clues.some(function (c) { return norm(c.txt) === norm(txt); })) { this.api.send(from, { k: "bad", why: "Esa pista ya la dijeron. Probá con otra." }); return; }
    this.clues.push({ seat: seat, txt: txt }); this.turn++; this.nextClue(); return;
  }
  if (d.k === "ready" && this.ph === "debate") { this.ready[seat] = 1; if (Object.keys(this.ready).length > this.seats.length / 2) this.startVote(); else this.push(); return; }
  if (d.k === "vote" && this.ph === "vote" && Number.isInteger(d.t) && d.t >= -1 && d.t < this.seats.length && d.t !== seat) {
    this.votes[seat] = d.t; var self = this, all = this.seats.every(function (u, i) { return self.votes[i] != null || !self.api.online(u); });
    if (all) this.tally(); else this.push(); return;
  }
  if (d.k === "guess" && this.ph === "guess" && seat === this.imp) { this.guess = String(d.txt || "").slice(0, 40); this.finishRound(guessOk(this.guess, this.word), true); }
};
Host.prototype.onLeave = function () { this.push(); };
Host.prototype.onRejoin = function () { this.push(); };

if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }

/* ── Vista ── */
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.last = null; this.ov = null; this.iv = null;
  var w = el("div", "g-wrap ip"); w.style.position = "relative";
  this.head = el("div", "ip-head"); this.round = el("span", "ip-round"); this.clock = el("span", "ip-clock"); this.head.appendChild(this.round); this.head.appendChild(this.clock);
  this.card = el("div", "ip-card"); this.card.setAttribute("aria-live", "polite");
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  this.panel = el("div", "ip-panel");
  this.board = el("div", "ip-board"); this.board.appendChild(el("h4", null, "Pistas de esta ronda")); this.list = el("ol", "ip-clues"); this.board.appendChild(this.list);
  this.players = el("div", "ip-players");
  var hd = el("details", "ip-hist"); hd.appendChild(el("summary", null, "Historial de la partida")); this.histEl = el("div"); hd.appendChild(this.histEl);
  w.appendChild(this.head); w.appendChild(this.card); w.appendChild(this.status); w.appendChild(this.panel); w.appendChild(this.board); w.appendChild(this.players); w.appendChild(hd);
  this.w = w; root.appendChild(w);
  this.iv = setInterval(function () { self.tick(); }, 250);
}
View.prototype.buildCard = function () {
  var el = this.api.el, S = this.S, self = this, c = this.card; c.innerHTML = "";
  var face = el("div", "ip-face");
  if (S.imp) { face.appendChild(el("small", null, "Tu rol")); face.appendChild(el("b", null, "Sos el impostor 🤫")); face.appendChild(el("span", null, S.cat ? "Categoría: " + S.cat + ". Disimulá con pistas que suenen creíbles." : "No sabés ni la categoría. ¡Escuchá bien las pistas!")); }
  else { face.appendChild(el("small", null, "Palabra secreta · " + S.cat)); face.appendChild(el("b", null, S.word)); face.appendChild(el("span", null, "Uno de ustedes no la sabe. No la digas.")); }
  var back = el("div", "ip-back"); back.appendChild(el("small", null, "Carta tapada")); back.appendChild(el("b", null, "Tocá para ver tu carta")); back.appendChild(el("span", null, "Se tapa sola a los pocos segundos, así nadie la espía."));
  this.bar = el("i", "ip-cbar");
  c.appendChild(face); c.appendChild(back); c.appendChild(this.bar);
  c.setAttribute("role", "button"); c.tabIndex = 0;
  c.onclick = function () { if (self.shown) self.hide(); else self.reveal(5000); };
  c.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.onclick(); } };
};
View.prototype.reveal = function (ms) {
  var self = this; clearTimeout(this.hideT); this.shown = true;
  this.card.className = "ip-card" + (this.S.imp ? " imp" : "");
  this.card.setAttribute("aria-label", "Tu carta, visible. Tocá para taparla.");
  this.bar.style.animation = "none"; void this.bar.offsetWidth; this.bar.style.animation = "ipBar " + ms + "ms linear forwards";
  this.hideT = setTimeout(function () { self.hide(); }, ms);
};
View.prototype.hide = function () {
  clearTimeout(this.hideT); this.shown = false;
  this.card.className = "ip-card hid";                      // tapada se ve igual para todos (no delata al impostor por el color)
  this.card.setAttribute("aria-label", "Carta tapada. Tocá para verla unos segundos.");
};
View.prototype.tick = function () { if (!this.dl) { this.clock.textContent = ""; return; } var s = Math.max(0, Math.ceil((this.dl - Date.now()) / 1000)); this.clock.textContent = "⏱ " + s + " s"; this.clock.classList.toggle("hot", s <= 10); };
View.prototype.nm = function (i) { return "@" + this.api.seats[i] + (i === this.my ? " (vos)" : ""); };
View.prototype.recv = function (d) {
  var api = this.api, el = api.el, self = this;
  if (d && d.k === "bad") { api.toast(d.why); api.sfx("miss"); if (this.inp) { this.inp.disabled = false; this.inp.focus(); } return; }
  if (!d || d.k !== "s") return; var prev = this.last; this.last = d; this.dl = d.left ? Date.now() + d.left : 0;
  var newPh = !prev || prev.ph !== d.ph || prev.round !== d.round || prev.turn !== d.turn;
  this.round.textContent = "Ronda " + d.round + " de " + d.rounds;
  // carta secreta: se ve unos segundos al empezar la ronda y después queda tapada (que no la lea el de al lado)
  var S = d.secret, key = d.round + "|" + (S.imp ? "i" : S.word);
  if (key !== this.cardKey) { this.cardKey = key; this.S = S; this.buildCard(); this.reveal(8000); }
  // chat: cerrado en pistas y adivinanza
  api.chatLock(d.ph === "clues" ? "Turno de pistas: el chat se abre en el debate." : d.ph === "guess" ? "El impostor está intentando adivinar…" : null);
  // pistas
  this.list.innerHTML = ""; d.clues.forEach(function (c) { var li = el("li", c.skip ? "skip" : ""); li.appendChild(el("b", null, "@" + api.seats[c.seat])); li.appendChild(document.createTextNode(c.skip ? " no llegó a dar su pista" : " → " + c.txt)); self.list.appendChild(li); });
  if (d.ph === "clues" && d.speaker >= 0) { var li2 = el("li", "now"); li2.appendChild(el("b", null, "@" + api.seats[d.speaker])); li2.appendChild(document.createTextNode(" está escribiendo…")); this.list.appendChild(li2); }
  this.board.classList.toggle("on-hidden", d.ph === "reveal" && !d.clues.length);
  if (prev && d.clues.length > prev.clues.length) { var c = d.clues[d.clues.length - 1]; if (!c.skip) api.sys("🗣 @" + api.seats[c.seat] + ": " + c.txt); api.sfx("place"); }
  this.renderPanel(d, newPh); this.renderPlayers(d); this.renderHist(d);
  if (newPh) {
    if (d.ph === "clues" && d.speaker === this.my) api.sfx("turn");
    if (d.ph === "debate") { api.sys("💬 Debate: hablen en el chat y voten cuando quieran."); api.sfx("bell"); }
    if (d.ph === "vote") { api.sys("🗳 ¡A votar!"); api.sfx("bell"); }
    if (d.ph === "result" && d.result) { var R = d.result; api.sys("🔎 La palabra era «" + R.word + "» y el impostor era @" + api.seats[R.imp] + ". " + (R.impWins ? "Ganó el impostor." : "¡Lo atraparon!")); api.sfx(R.imp === this.my ? (R.impWins ? "win" : "lose") : (R.impWins ? "lose" : "win")); }
  }
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.renderPanel = function (d, newPh) {
  var api = this.api, el = api.el, self = this, P = this.panel;
  if (!newPh && d.ph !== "vote" && d.ph !== "debate") return;
  P.innerHTML = ""; this.inp = null;
  if (d.ph === "reveal") { this.status.textContent = "Mirá tu carta. En unos segundos arrancan las pistas."; return; }
  if (d.ph === "clues") {
    var sp = d.speaker;
    if (sp === this.my) {
      this.status.textContent = "¡Te toca! Escribí tu pista (una palabra o frase corta).";
      var f = el("form", "ip-form"), i = el("input"), b = el("button", "on-btn green", "Decir pista"); i.maxLength = 40; i.placeholder = "Tu pista…"; i.setAttribute("aria-label", "Tu pista"); i.autocomplete = "off"; b.type = "submit";
      f.onsubmit = function (e) { e.preventDefault(); var t = i.value.trim(); if (!t) return; i.disabled = true; api.act({ k: "clue", txt: t }); };
      f.appendChild(i); f.appendChild(b); P.appendChild(f); this.inp = i; setTimeout(function () { i.focus(); }, 50);
    } else this.status.textContent = "Turno de @" + api.seats[sp] + " (" + (d.turn + 1) + " de " + d.total + "). Esperá tu turno.";
    return;
  }
  if (d.ph === "debate") {
    this.status.textContent = "Debate: ¿quién es el impostor? Hablen en el chat.";
    var r = el("button", "on-btn", d.ready.indexOf(this.my) > -1 ? "Esperando a los demás…" : "Ya podemos votar"); r.type = "button"; r.disabled = d.ready.indexOf(this.my) > -1;
    r.onclick = function () { r.disabled = true; api.act({ k: "ready" }); }; P.appendChild(r);
    P.appendChild(el("p", "ip-sub", d.ready.length + " de " + api.seats.length + " listos para votar (se vota con la mitad + 1 o cuando se acaba el tiempo)"));
    return;
  }
  if (d.ph === "vote") {
    this.status.textContent = d.myVote != null ? "Votaste. Esperando a los demás…" : "¿Quién es el impostor? Votá.";
    var g = el("div", "ip-votes");
    api.seats.forEach(function (u, i) { if (i === self.my) return; var b = el("button", "ip-vote" + (d.myVote === i ? " on" : ""), "@" + u); b.type = "button"; b.setAttribute("aria-pressed", String(d.myVote === i)); b.onclick = function () { api.act({ k: "vote", t: i }); api.sfx("click"); }; g.appendChild(b); });
    var sk = el("button", "ip-vote skip" + (d.myVote === -1 ? " on" : ""), "No sé, salteo"); sk.type = "button"; sk.onclick = function () { api.act({ k: "vote", t: -1 }); }; g.appendChild(sk);
    P.appendChild(g); P.appendChild(el("p", "ip-sub", d.voted.length + " de " + api.seats.length + " votaron"));
    return;
  }
  if (d.ph === "guess") {
    if (d.guessing === this.my) {
      this.status.textContent = "¡Te descubrieron! Última chance: adiviná la palabra.";
      var f2 = el("form", "ip-form"), i2 = el("input"), b2 = el("button", "on-btn green", "Arriesgar"); i2.maxLength = 40; i2.placeholder = "¿Cuál era la palabra?"; i2.setAttribute("aria-label", "Adiviná la palabra"); b2.type = "submit";
      f2.onsubmit = function (e) { e.preventDefault(); if (!i2.value.trim()) return; i2.disabled = true; api.act({ k: "guess", txt: i2.value }); };
      f2.appendChild(i2); f2.appendChild(b2); P.appendChild(f2); setTimeout(function () { i2.focus(); }, 50);
    } else this.status.textContent = "¡Atraparon a @" + api.seats[d.guessing] + "! Tiene una chance de adivinar la palabra…";
    return;
  }
  if (d.ph === "result" && d.result) {
    var R = d.result, box = el("div", "ip-res " + (R.impWins ? "bad" : "good"));
    box.appendChild(el("b", null, R.impWins ? (R.guessed ? "¡El impostor adivinó la palabra!" : R.out === -1 ? "Empate en la votación: el impostor se salvó" : "Votaron mal: el impostor se salvó") : "¡Atraparon al impostor!"));
    box.appendChild(el("span", null, "Impostor: @" + api.seats[R.imp] + " · Palabra: «" + R.word + "» (" + R.cat + ")" + (R.guess ? " · Arriesgó: «" + R.guess + "»" : "")));
    var vl = el("ul", "ip-vl"); Object.keys(R.votes || {}).forEach(function (v) { var t = R.votes[v]; vl.appendChild(el("li", null, "@" + api.seats[v] + " votó a " + (t === -1 ? "nadie" : "@" + api.seats[t]))); }); box.appendChild(vl);
    P.appendChild(box); this.status.textContent = d.round >= d.rounds ? "Última ronda terminada." : "La próxima ronda arranca en unos segundos…";
  }
};
View.prototype.renderPlayers = function (d) {
  var api = this.api, el = api.el, P = this.players; P.innerHTML = "";
  var order = api.seats.map(function (u, i) { return i; }).sort(function (a, b) { return d.score[b] - d.score[a]; });
  order.forEach(function (i) {
    var c = el("div", "ip-pl" + (d.speaker === i ? " talk" : "") + (d.voted.indexOf(i) > -1 && d.ph === "vote" ? " done" : "") + (d.ready.indexOf(i) > -1 && d.ph === "debate" ? " done" : ""));
    c.appendChild(api.avatar(api.seats[i])); c.appendChild(el("span", "nm", "@" + api.seats[i])); c.appendChild(el("b", null, String(d.score[i])));
    P.appendChild(c);
  });
};
View.prototype.renderHist = function (d) {
  var api = this.api, el = api.el, H = this.histEl; if (this.hn === d.hist.length) return; this.hn = d.hist.length; H.innerHTML = "";
  if (!d.hist.length) { H.appendChild(el("p", "ip-sub", "Todavía no terminó ninguna ronda.")); return; }
  d.hist.slice().reverse().forEach(function (h) {
    var s = el("section", "ip-hr"); s.appendChild(el("b", null, "Ronda " + h.round + ": «" + h.word + "» · impostor @" + api.seats[h.imp] + (h.impWins ? " (se salvó)" : " (atrapado)")));
    var ul = el("ul"); h.clues.forEach(function (c) { ul.appendChild(el("li", null, "@" + api.seats[c.seat] + ": " + (c.skip ? "—" : c.txt))); }); s.appendChild(ul); H.appendChild(s);
  });
};
View.prototype.final = function (d) {
  var api = this.api, el = api.el, ov = el("div", "g-over"), b = el("div", "box"), max = Math.max.apply(null, d.score), win = api.seats.filter(function (u, i) { return d.score[i] === max; });
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Fin de la partida"); api.sfx(d.score[this.my] === max ? "win" : "lose");
  b.appendChild(el("h3", null, d.score[this.my] === max ? (win.length > 1 ? "¡Empate arriba!" : "¡Ganaste!") : "Ganó @" + win.join(" y @")));
  var ol = el("ol", "gd-rank"); api.seats.map(function (u, i) { return { u: u, s: d.score[i] }; }).sort(function (a, c) { return c.s - a.s; }).forEach(function (r) { ol.appendChild(el("li", null, "@" + r.u + " — " + r.s + " puntos")); }); b.appendChild(ol);
  var row = el("div", "row");
  if (api.isHost) { var r = el("button", "on-btn green", "Otra partida"), l = el("button", "on-btn ghost", "Volver a la sala"); r.type = l.type = "button"; r.onclick = api.rematch; l.onclick = api.toLobby; row.appendChild(r); row.appendChild(l); }
  else row.appendChild(el("p", null, "Esperando al host…"));
  b.appendChild(row); ov.appendChild(b); this.w.appendChild(ov); this.ov = ov;
};
View.prototype.destroy = function () { clearInterval(this.iv); clearTimeout(this.hideT); this.api.chatLock(null); };
root.OnlineGames.register("impostor", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
