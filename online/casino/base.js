/* Piezas comunes del casino: barra de fichas, selector de apuesta, cartas y carteles. Las fichas viven en el servidor. */
(function () {
"use strict";
var FC = window.FrenchCards; if (FC && FC.preload) FC.preload();
function fmt(n) { return Number(n || 0).toLocaleString("es-AR"); }
function header(api, root, title) {
  var el = api.el, bar = el("div", "cx-bar"), chip = el("div", "cx-saldo"), note = el("div", "cx-note");
  chip.innerHTML = '<span class="cx-coin" aria-hidden="true"></span><span><small>Tus fichas</small><b>…</b></span>';
  note.textContent = "Fichas de juego, sin valor real: no se compran ni se cambian. Si arrancás el día con menos de 5.000, vuelven a 15.000.";
  bar.appendChild(chip); bar.appendChild(note); root.appendChild(bar);
  var b = chip.querySelector("b"), last = null;
  return { set: function (s, recarga) { if (last != null && s !== last) { chip.classList.remove("up", "down"); void chip.offsetWidth; chip.classList.add(s > last ? "up" : "down"); } last = s; b.textContent = fmt(s); if (recarga) api.toast("¡Día nuevo! Te recargamos las fichas a 15.000."); }, get: function () { return last; } };
}
var CHIPS = [10, 50, 100, 500, 1000, 5000];
function betPicker(api, opts) {
  opts = opts || {}; var el = api.el, w = el("div", "cx-bet"), val = opts.def || 100, max = opts.max || 5000;
  var lab = el("div", "cx-betv"); lab.innerHTML = "<small>" + (opts.label || "Apuesta") + "</small><b></b>";
  var row = el("div", "cx-chips"); w.appendChild(row); w.appendChild(lab);
  var btns = CHIPS.filter(function (v) { return v <= max; }).map(function (v) { var b = el("button", "cx-chip c" + v, v >= 1000 ? (v / 1000) + "k" : String(v)); b.type = "button"; b.setAttribute("aria-label", "Sumar " + v); b.onclick = function () { set(Math.min(max, (w._fresh ? 0 : val) + v)); w._fresh = false; api.sfx("click"); }; row.appendChild(b); return b; });
  var clr = el("button", "on-btn small ghost", "Borrar"); clr.type = "button"; clr.onclick = function () { set(opts.min || 10); w._fresh = true; }; row.appendChild(clr);
  function set(v) { val = Math.max(opts.min || 10, Math.min(max, v)); lab.querySelector("b").textContent = fmt(val); if (opts.onChange) opts.onChange(val); }
  set(val); w._fresh = true;
  return { el: w, get: function () { return val; }, set: set, disable: function (d) { btns.concat([clr]).forEach(function (b) { b.disabled = d; }); } };
}
function card(c, opts) {
  var d = document.createElement("div"); d.className = "cx-card" + (c === "??" ? " back" : "") + (opts && opts.cls ? " " + opts.cls : "");
  d.innerHTML = c === "??" ? FC.back : FC.svg(c); d.setAttribute("role", "img"); d.setAttribute("aria-label", c === "??" ? "Carta tapada" : FC.name(c));
  if (opts && opts.delay != null) d.style.animationDelay = opts.delay + "ms";
  return d;
}
function hand(elm, cards, prev, opts) {                  // pinta una mano; anima solo las cartas nuevas
  prev = prev || []; elm.innerHTML = "";
  cards.forEach(function (c, i) { var n = i >= prev.length || prev[i] !== c; elm.appendChild(card(c, { cls: n ? "deal" : "", delay: n ? (i - prev.length) * 130 : null })); });
}
function banner(api, root) {
  var b = api.el("div", "cx-banner"); b.setAttribute("aria-live", "polite"); root.appendChild(b);
  return { show: function (txt, kind) { b.textContent = txt; b.className = "cx-banner on " + (kind || ""); }, hide: function () { b.className = "cx-banner"; } };
}
function call(api, action, data) {
  return api.casino(action, data).then(function (r) {
    if (!r || !r.ok) throw new Error((r && r.error) || "No se pudo completar");
    // si quedaron fichas en una mesa abandonada, se le pide al servidor que la revise y se vuelve a leer el saldo
    if (action === "casino_estado" && r.mesaPendiente) return api.casino("mesa_estado", { mesa: r.mesaPendiente }).catch(function () {}).then(function () { return api.casino("casino_estado"); }).then(function (r2) { return r2 && r2.ok ? r2 : r; });
    return r;
  });
}
window.CasinoUI = { fmt: fmt, header: header, betPicker: betPicker, card: card, hand: hand, banner: banner, call: call };
/* cuánto suma una mano de blackjack, bien a la vista: "7 / 17" si el as puede valer 1 u 11, "¡Blackjack!", "Te pasaste" */
function bjInfo(cards) { var t = 0, a = 0, hid = 0; cards.forEach(function (c) { var r = c.slice(0, -1); if (c === "??") { hid++; return; } if (r === "A") { a++; t += 11; } else t += /[JQK]/.test(r) ? 10 : +r; }); while (t > 21 && a) { t -= 10; a--; } return { t: t, soft: a > 0 && t <= 21, hid: hid, n: cards.length - hid }; }
function bjBadge(elm, cards, opts) {
  opts = opts || {}; elm.innerHTML = ""; if (!cards || !cards.length) { elm.className = "cx-val"; return; }
  var i = bjInfo(cards), b = document.createElement("span"), txt, cls = "";
  if (i.n === 2 && !i.hid && i.t === 21 && !opts.split) { txt = "¡Blackjack!"; cls = "bj"; }
  else if (i.t > 21) { txt = i.t + " · te pasaste"; cls = "bust"; if (opts.dealer) txt = i.t + " · se pasó"; }
  else if (i.t === 21) { txt = "21"; cls = "bj"; }
  else txt = i.soft && i.t > 11 ? (i.t - 10) + " / " + i.t : String(i.t);
  if (i.hid) txt += " + ?";
  b.className = "cx-pill " + cls; b.textContent = txt; elm.className = "cx-val has"; elm.appendChild(b);
  if (elm._last !== txt) { b.classList.add("pop"); elm._last = txt; }
}
/* machete de jugadas de póker, de la mejor a la peor, con cartitas de ejemplo; marca la que tenés ahora */
var JUGADAS = [
  ["Escalera real", ["AS", "KS", "QS", "JS", "10S"], 5, "A-K-Q-J-10 del mismo palo. La mejor de todas."],
  ["Escalera de color", ["9H", "8H", "7H", "6H", "5H"], 5, "Cinco seguidas del mismo palo."],
  ["Póker", ["KC", "KD", "KH", "KS", "3D"], 4, "Cuatro cartas del mismo número."],
  ["Full", ["QH", "QD", "QS", "7C", "7H"], 5, "Un trío y un par."],
  ["Color", ["AD", "JD", "8D", "5D", "2D"], 5, "Cinco del mismo palo, no seguidas."],
  ["Escalera", ["10C", "9D", "8S", "7H", "6C"], 5, "Cinco seguidas de cualquier palo. El as puede ir arriba (A-K-Q-J-10) o abajo (5-4-3-2-A)."],
  ["Trío", ["8S", "8H", "8D", "KC", "4S"], 3, "Tres del mismo número."],
  ["Doble par", ["JH", "JC", "5D", "5S", "AC"], 4, "Dos pares distintos."],
  ["Par", ["10H", "10D", "KS", "6C", "3H"], 2, "Dos del mismo número."],
  ["Carta alta", ["AH", "QC", "9D", "6S", "2C"], 1, "Nada de lo anterior: gana la carta más alta."]
];
function pokerSheet(api, parent, opts) {
  opts = opts || {}; var el = api.el, box = el("details", "ps-sheet"), sm = el("summary", null, "🃏 Machete de jugadas"), now = el("span", "ps-now"); sm.appendChild(now); box.appendChild(sm);
  try { if (api.store && api.store("ps_open")) box.open = true; } catch (e) {}
  box.addEventListener("toggle", function () { try { api.store && api.store("ps_open", box.open ? 1 : 0); } catch (e) {} });
  var ol = el("ol", "ps-list"), rows = {};
  JUGADAS.forEach(function (j, k) { var li = el("li"), hd = el("div", "ps-h"); hd.appendChild(el("b", null, j[0])); if (opts.pays && opts.pays[j[0]]) hd.appendChild(el("em", null, opts.pays[j[0]])); li.appendChild(hd);
    var cs = el("div", "ps-cards"); j[1].forEach(function (c, i) { var r = c.slice(0, -1), su = c.slice(-1), d = el("span", "ps-c " + (su === "H" || su === "D" ? "red" : "blk") + (i >= j[2] ? " kick" : "")); d.appendChild(el("b", null, r)); d.appendChild(el("i", null, { S: "♠", H: "♥", D: "♦", C: "♣" }[su])); d.setAttribute("aria-label", FC && FC.name ? FC.name(c) : c); cs.appendChild(d); }); li.appendChild(cs); li.appendChild(el("p", null, j[3])); ol.appendChild(li); rows[j[0]] = li; });
  box.appendChild(ol); if (opts.note) box.appendChild(el("p", "ps-note", opts.note)); parent.appendChild(box);
  return { el: box, mark: function (name) { Object.keys(rows).forEach(function (k) { rows[k].classList.toggle("on", k === name); }); now.textContent = name ? " · ahora tenés: " + name : ""; } };
}
window.CasinoUI.bjBadge = bjBadge; window.CasinoUI.bjInfo = bjInfo; window.CasinoUI.pokerSheet = pokerSheet;

})();
/* Evaluador de póker (mismo criterio que el del servidor) */
(function () {
"use strict";
function rk(c) { return ({ A: 14, K: 13, Q: 12, J: 11 })[c.slice(0, -1)] || parseInt(c, 10); }
function eval5(cs) {
  var r = cs.map(rk).sort(function (a, b) { return b - a; }), fl = cs.every(function (c) { return c.slice(-1) === cs[0].slice(-1); }), cnt = {};
  r.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
  var g = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; }), f = g.map(function (x) { return cnt[x]; });
  var u = r.filter(function (x, i) { return r.indexOf(x) === i; }), st = 0;
  if (u.length === 5) { if (u[0] - u[4] === 4) st = u[0]; else if (u.join() === "14,5,4,3,2") st = 5; }
  if (st && fl) return [8, st]; if (f[0] === 4) return [7].concat(g); if (f[0] === 3 && f[1] === 2) return [6].concat(g); if (fl) return [5].concat(r); if (st) return [4, st];
  if (f[0] === 3) return [3].concat(g); if (f[0] === 2 && f[1] === 2) return [2].concat(g); if (f[0] === 2) return [1].concat(g); return [0].concat(r);
}
function cmp(a, b) { for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
function best(cs) { var b = null, bc = null; (function rec(s, sel) { if (sel.length === 5) { var v = eval5(sel); if (!b || cmp(v, b) > 0) { b = v; bc = sel.slice(); } return; } for (var i = s; i <= cs.length - (5 - sel.length); i++) { sel.push(cs[i]); rec(i + 1, sel); sel.pop(); } })(0, []); return { v: b, cartas: bc }; }
var N = ["Carta alta", "Par", "Doble par", "Trío", "Escalera", "Color", "Full", "Póker", "Escalera de color"];
function name(v) { return v[0] === 8 && v[1] === 14 ? "Escalera real" : N[v[0]]; }
function current(cs) {                                     // la mejor jugada con las cartas que hay (2 a 7 cartas)
  cs = (cs || []).filter(function (c) { return c && c !== "??"; }); if (cs.length >= 5) return name(best(cs).v); if (!cs.length) return "";
  var cnt = {}; cs.forEach(function (c) { var r = rk(c); cnt[r] = (cnt[r] || 0) + 1; }); var f = Object.keys(cnt).map(function (k) { return cnt[k]; }).sort(function (a, b) { return b - a; });
  return f[0] === 4 ? "Póker" : f[0] === 3 && f[1] >= 2 ? "Full" : f[0] === 3 ? "Trío" : f[0] === 2 && f[1] === 2 ? "Doble par" : f[0] === 2 ? "Par" : "Carta alta"; }
window.CasinoUI.poker = { eval5: eval5, cmp: cmp, best: best, name: name, rank: rk, current: current };
})();
