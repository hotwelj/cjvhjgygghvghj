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
window.CasinoUI.poker = { eval5: eval5, cmp: cmp, best: best, name: name, rank: rk };
})();
