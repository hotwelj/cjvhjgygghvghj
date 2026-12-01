/* Tutti Frutti — 2 a 8 jugadores. Letra al azar, categorías, ¡Basta!, revisión por votos. */
(function (root) {
"use strict";
var CATS = ["Nombre", "Apellido", "Animal", "Comida", "Color", "Cosa", "País o ciudad", "Fruta o verdura"];
var LETTERS = "ABCDEFGHIJLMNOPRSTUV".split("");
var T_STOP = 6000, T_REVIEW = 45000, T_RESULT = 7000;
function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zñ0-9 ]/g, "").replace(/\s+/g, " ").trim(); }
function startsOk(word, L) { var n = norm(word); return n.length >= 2 && n[0] === L.toLowerCase(); }
function rnd(n) { if (root.crypto && root.crypto.getRandomValues) { var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
/* puntaje de una categoría: answers = [texto por jugador], valid = [bool] */
function scoreCat(answers, valid) {
  var groups = {}, pts = answers.map(function () { return 0; }), nValid = 0;
  answers.forEach(function (a, i) { if (!valid[i]) return; nValid++; var k = norm(a); (groups[k] = groups[k] || []).push(i); });
  answers.forEach(function (a, i) { if (!valid[i]) return; pts[i] = nValid === 1 ? 20 : groups[norm(a)].length > 1 ? 5 : 10; });
  return pts;
}
var core = { CATS: CATS, norm: norm, startsOk: startsOk, scoreCat: scoreCat };

/* ── Host ── */
function Host(api) { this.api = api; this.seats = api.seats; var o = api.opts || {}; this.rounds = [3, 5, 8].indexOf(o.rondas) > -1 ? o.rondas : 5; this.time = [60, 90, 120].indexOf(o.tiempo) > -1 ? o.tiempo : 90; }
Host.prototype.start = function () { this.score = this.seats.map(function () { return 0; }); this.round = 0; this.usedL = {}; this.over = null; this.tid = 0; this.hist = []; this.newRound(); };
Host.prototype.later = function (ms, fn) { var self = this, id = ++this.tid; this.deadline = Date.now() + ms; this.api.timer(function () { if (self.tid === id) fn.call(self); }, ms); };
Host.prototype.newRound = function () {
  this.round++; var pool = LETTERS.filter(function (l) { return !this.usedL[l]; }, this); if (!pool.length) { this.usedL = {}; pool = LETTERS.slice(); }
  this.letter = pool[rnd(pool.length)]; this.usedL[this.letter] = 1;
  var n = CATS.length; this.ans = this.seats.map(function () { var a = []; for (var i = 0; i < n; i++) a.push(""); return a; });
  this.rej = {}; this.done = {}; this.basta = -1; this.ph = "write"; this.later(this.time * 1000, this.startStop); this.push();
};
Host.prototype.startStop = function () { if (this.ph !== "write") return; this.ph = "stop"; this.later(T_STOP, this.startReview); this.push(); };
Host.prototype.startReview = function () {
  var self = this; this.ph = "review"; this.valid0 = this.ans.map(function (a) { return a.map(function (x) { return startsOk(x, self.letter); }); });
  this.later(T_REVIEW, this.score_); this.push();
};
Host.prototype.isValid = function (p, c) {                    // vale si empieza bien y no la rechazó la mayoría de los demás
  if (!this.valid0[p][c]) return false; var k = p + "_" + c, r = this.rej[k] ? Object.keys(this.rej[k]).length : 0, others = this.seats.length - 1;
  return !(others > 0 && r > others / 2);
};
Host.prototype.score_ = function () {
  var self = this, n = CATS.length, round = this.seats.map(function () { return 0; }), detail = [];
  for (var c = 0; c < n; c++) {
    var answers = this.ans.map(function (a) { return a[c]; }), valid = this.seats.map(function (u, p) { return self.isValid(p, c); }), pts = scoreCat(answers, valid);
    pts.forEach(function (v, p) { round[p] += v; }); detail.push(pts);
  }
  round.forEach(function (v, p) { self.score[p] += v; });
  this.last = { round: round, detail: detail, letter: this.letter }; this.hist.push({ round: this.round, letter: this.letter, pts: round });
  this.ph = "result";
  if (this.round >= this.rounds) this.later(T_RESULT, function () { this.ph = "over"; this.over = true; this.push(); }); else this.later(T_RESULT, this.newRound);
  this.push();
};
Host.prototype.view = function (seat) {
  var self = this, pub = this.ph === "review" || this.ph === "result" || this.ph === "over";
  var rejCount = {}, mine = {}; Object.keys(this.rej).forEach(function (k) { rejCount[k] = Object.keys(self.rej[k]).length; if (self.rej[k][seat]) mine[k] = 1; });
  return {
    k: "s", ph: this.ph, round: this.round, rounds: this.rounds, letter: this.letter, cats: CATS, score: this.score, left: Math.max(0, this.deadline - Date.now()), basta: this.basta,
    mine: this.ans[seat], all: pub ? this.ans : null, valid0: pub ? this.valid0 : null, rej: pub ? rejCount : null, myRej: mine,
    valid: pub ? this.seats.map(function (u, p) { return CATS.map(function (c, ci) { return self.isValid(p, ci); }); }) : null,
    done: Object.keys(this.done).map(Number), last: this.ph === "result" || this.ph === "over" ? this.last : null, hist: this.hist, over: this.over
  };
};
Host.prototype.push = function () { var self = this; this.seats.forEach(function (u, i) { self.api.send(u, self.view(i)); }); };
Host.prototype.onMsg = function (from, d) {
  var seat = this.seats.indexOf(from); if (seat < 0 || !d || this.over) return;
  if (d.k === "ans" && (this.ph === "write" || this.ph === "stop") && Array.isArray(d.a)) {
    var a = this.ans[seat]; for (var i = 0; i < CATS.length; i++) a[i] = String(d.a[i] == null ? "" : d.a[i]).replace(/\s+/g, " ").slice(0, 30); return;
  }
  if (d.k === "basta" && this.ph === "write") {
    var self = this, me = this.ans[seat]; if (!me.every(function (x) { return startsOk(x, self.letter); })) { this.api.send(from, { k: "bad", why: "Para cantar ¡Basta! tenés que completar todo con la letra " + this.letter }); return; }
    this.basta = seat; this.startStop(); return;
  }
  if (d.k === "rej" && this.ph === "review" && Number.isInteger(d.p) && Number.isInteger(d.c) && d.p !== seat && d.p >= 0 && d.p < this.seats.length && d.c >= 0 && d.c < CATS.length) {
    var k = d.p + "_" + d.c; this.rej[k] = this.rej[k] || {}; if (this.rej[k][seat]) delete this.rej[k][seat]; else this.rej[k][seat] = 1; this.push(); return;
  }
  if (d.k === "done" && this.ph === "review") { this.done[seat] = 1; var all = this.seats.every(function (u, i) { return this.done[i] || !this.api.online(u); }, this); if (all) this.score_(); else this.push(); }
};
Host.prototype.onLeave = function () { this.push(); };
Host.prototype.onRejoin = function () { this.push(); };

if (typeof module !== "undefined" && module.exports) { module.exports = { core: core, Host: Host }; return; }

/* ── Vista ── */
function View(root, api) {
  var el = api.el, self = this; this.api = api; this.my = api.seats.indexOf(api.me); this.last = null; this.ov = null;
  var w = el("div", "g-wrap tf"); w.style.position = "relative";
  var head = el("div", "tf-head"); this.letterEl = el("div", "tf-letter"); var hi = el("div", "tf-hi"); this.roundEl = el("span"); this.clock = el("span", "tf-clock"); hi.appendChild(this.roundEl); hi.appendChild(this.clock); head.appendChild(this.letterEl); head.appendChild(hi);
  this.status = el("div", "g-status"); this.status.setAttribute("aria-live", "polite");
  this.form = el("form", "tf-form"); this.form.onsubmit = function (e) { e.preventDefault(); };
  this.inputs = CATS.map(function (c, i) {
    var lab = el("label", "tf-f"), sp = el("span", null, c), inp = el("input"); inp.maxLength = 30; inp.autocomplete = "off"; inp.setAttribute("autocapitalize", "words"); inp.spellcheck = false;
    inp.oninput = function () { self.mark(i); self.queueSend(); };
    inp.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); var n = self.inputs[i + 1]; if (n) n.focus(); else self.bastaBtn.focus(); } };
    lab.appendChild(sp); lab.appendChild(inp); self.form.appendChild(lab); return inp;
  });
  this.bastaBtn = el("button", "on-btn red tf-basta", "¡Basta para mí, basta para todos!"); this.bastaBtn.type = "button"; this.bastaBtn.onclick = function () { self.sendNow(); api.act({ k: "basta" }); };
  this.review = el("div", "tf-review"); this.scoreEl = el("div", "tf-score");
  w.appendChild(head); w.appendChild(this.status); w.appendChild(this.form); w.appendChild(this.bastaBtn); w.appendChild(this.review); w.appendChild(this.scoreEl);
  this.w = w; root.appendChild(w);
  this.iv = setInterval(function () { self.tick(); }, 250);
}
View.prototype.tick = function () { if (!this.dl) { this.clock.textContent = ""; return; } var s = Math.max(0, Math.ceil((this.dl - Date.now()) / 1000)); this.clock.textContent = "⏱ " + s + " s"; this.clock.classList.toggle("hot", s <= 10); };
View.prototype.queueSend = function () { var self = this; clearTimeout(this.st); this.st = setTimeout(function () { self.sendNow(); }, 350); };
View.prototype.sendNow = function () { clearTimeout(this.st); this.api.act({ k: "ans", a: this.inputs.map(function (i) { return i.value; }) }); };
View.prototype.mark = function (i) {
  var d = this.last, inp = this.inputs[i], v = inp.value.trim(); if (!d) return;
  inp.classList.toggle("ok", startsOk(v, d.letter)); inp.classList.toggle("bad", v.length > 0 && !startsOk(v, d.letter));
  var all = this.inputs.every(function (x) { return startsOk(x.value, d.letter); }); this.bastaBtn.disabled = !all || d.ph !== "write";
};
View.prototype.recv = function (d) {
  var api = this.api, el = api.el, self = this;
  if (d && d.k === "bad") { api.toast(d.why); return; }
  if (!d || d.k !== "s") return; var prev = this.last; this.last = d; this.dl = d.left ? Date.now() + d.left : 0;
  var newRound = !prev || prev.round !== d.round, newPh = !prev || prev.ph !== d.ph || newRound;
  this.letterEl.textContent = d.letter; this.roundEl.textContent = "Ronda " + d.round + " de " + d.rounds;
  if (newRound) { this.letterEl.classList.remove("spin"); void this.letterEl.offsetWidth; this.letterEl.classList.add("spin"); api.sfx("dice");
    this.inputs.forEach(function (inp, i) { inp.value = d.mine[i] || ""; inp.placeholder = d.letter + "…"; inp.className = ""; });
    if (d.ph === "write") setTimeout(function () { self.inputs[0].focus(); }, 300); }
  var writing = d.ph === "write" || d.ph === "stop";
  this.form.classList.toggle("on-hidden", !writing); this.bastaBtn.classList.toggle("on-hidden", d.ph !== "write");
  this.inputs.forEach(function (inp) { inp.disabled = !writing; });
  for (var i = 0; i < CATS.length; i++) this.mark(i);
  if (d.ph === "write") this.status.textContent = "Completá todo con la letra " + d.letter + ". El primero que termina canta ¡Basta!";
  else if (d.ph === "stop") { this.status.textContent = d.basta >= 0 ? "¡@" + api.seats[d.basta] + " cantó Basta! Últimos segundos…" : "¡Se terminó el tiempo! Últimos segundos…"; if (newPh) { api.sfx("bell"); if (d.basta >= 0) api.sys("✋ @" + api.seats[d.basta] + " cantó ¡Basta! con la " + d.letter); } }
  else if (d.ph === "review") { this.status.textContent = "Revisen las respuestas. Tocá ❌ en las que no valen (se anula con la mayoría)."; if (newPh) this.sendNow(); }
  else if (d.ph === "result") this.status.textContent = d.round >= d.rounds ? "¡Última ronda!" : "Puntos de la ronda. La próxima arranca en unos segundos…";
  if (d.ph === "stop" && newPh) this.sendNow();
  this.renderReview(d); this.renderScore(d);
  if (d.ph === "result" && newPh && d.last) api.sys("🔤 Ronda " + d.round + " (" + d.letter + "): " + api.seats.map(function (u, p) { return "@" + u + " +" + d.last.round[p]; }).join(" · "));
  if (d.over && !this.ov) this.final(d);
  if (!d.over && this.ov) { this.ov.remove(); this.ov = null; }
};
View.prototype.renderReview = function (d) {
  var api = this.api, el = api.el, self = this, R = this.review; R.innerHTML = "";
  if (!(d.ph === "review" || d.ph === "result" || d.ph === "over") || !d.all) return;
  var tw = el("div", "tf-tw"), t = el("table", "tf-table"), hr = el("tr"); hr.appendChild(el("th", null, "Categoría"));
  api.seats.forEach(function (u, p) { hr.appendChild(el("th", null, "@" + u + (p === self.my ? " (vos)" : ""))); }); t.appendChild(hr);
  d.cats.forEach(function (c, ci) {
    var tr = el("tr"); tr.appendChild(el("th", null, c));
    api.seats.forEach(function (u, p) {
      var a = d.all[p][ci], td = el("td"), ok = d.valid[p][ci], k = p + "_" + ci, r = d.rej[k] || 0;
      td.className = !a ? "empty" : ok ? "ok" : "no";
      var tx = el("span", "w", a || "—"); td.appendChild(tx);
      if (d.last && d.last.detail) td.appendChild(el("b", "pts", "+" + d.last.detail[ci][p]));
      else if (a && d.valid0[p][ci]) {
        if (p !== self.my) { var b = el("button", "tf-x" + (d.myRej[k] ? " on" : ""), "❌" + (r ? " " + r : "")); b.type = "button"; b.title = "No vale"; b.setAttribute("aria-label", "Anular «" + a + "» de @" + u); b.setAttribute("aria-pressed", String(!!d.myRej[k])); b.onclick = function () { api.act({ k: "rej", p: p, c: ci }); api.sfx("click"); }; td.appendChild(b); }
        else if (r) td.appendChild(el("small", "rc", "❌ " + r));
      } else if (a && !d.valid0[p][ci]) td.appendChild(el("small", "rc", "no empieza con " + d.letter));
      tr.appendChild(td);
    });
    t.appendChild(tr);
  });
  tw.appendChild(t); R.appendChild(tw);
  if (d.ph === "review") { var mine = d.done.indexOf(this.my) > -1, b2 = el("button", "on-btn green", mine ? "Esperando a los demás… (" + d.done.length + "/" + api.seats.length + ")" : "Listo, ya revisé"); b2.type = "button"; b2.disabled = mine; b2.onclick = function () { api.act({ k: "done" }); }; R.appendChild(b2); }
};
View.prototype.renderScore = function (d) {
  var api = this.api, el = api.el, S = this.scoreEl; S.innerHTML = "";
  api.seats.map(function (u, i) { return { u: u, s: d.score[i], i: i }; }).sort(function (a, b) { return b.s - a.s; }).forEach(function (r) {
    var c = el("div", "ip-pl"); c.appendChild(api.avatar(r.u)); c.appendChild(el("span", "nm", "@" + r.u)); c.appendChild(el("b", null, String(r.s))); S.appendChild(c);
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
View.prototype.destroy = function () { clearInterval(this.iv); clearTimeout(this.st); };
root.OnlineGames.register("tutti", { Host: Host, View: View });
})(typeof window !== "undefined" ? window : globalThis);
