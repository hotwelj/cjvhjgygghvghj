/* Mazo español: imágenes de la baraja de Basquetteur (Wikimedia Commons, CC BY-SA 3.0),
   rasterizadas y montadas sobre fondo de carta. Las usan Truco y Escoba. */
(function () {
"use strict";
var BASE = "online/cartas/", V = "?v=1";
var SN = { o: "oro", c: "copa", e: "espada", b: "basto" };
function cname(c) { return parseInt(c, 10) + " de " + SN[c.slice(-1)]; }
function img(file) { return '<img src="' + BASE + file + ".webp" + V + '" alt="" draggable="false" decoding="async">'; }
function cardSvg(c) { return img(c); }
var BACK = img("dorso");
var loaded = false;
function preload() {                      // se precargan todas al abrir un juego de cartas, así no parpadean al repartir
  if (loaded) return; loaded = true;
  var s = ["o", "c", "e", "b"], n = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12], list = ["dorso"];
  s.forEach(function (x) { n.forEach(function (k) { list.push(k + x); }); });
  list.forEach(function (f) { var i = new Image(); i.decoding = "async"; i.src = BASE + f + ".webp" + V; });
}
window.SpanishCards = { svg: cardSvg, back: BACK, name: cname, preload: preload, credit: "Cartas: baraja de Basquetteur (Wikimedia Commons), licencia CC BY-SA 3.0, adaptada." };
})();
/* Mazo francés (póker): "Vector Playing Cards" de Byron Knoll, dominio público. Ids: rango + palo, p. ej. "AS", "10H", "KD". */
(function () {
"use strict";
var BASE = "online/cartas_fr/", V = "?v=1", RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], SUITS = ["S", "H", "D", "C"];
var RN = { A: "As", J: "J", Q: "Q", K: "K" }, SN = { S: "picas", H: "corazones", D: "diamantes", C: "tréboles" };
function img(file) { return '<img src="' + BASE + file + ".webp" + V + '" alt="" draggable="false" decoding="async">'; }
function name(c) { var r = c.slice(0, -1); return (RN[r] || r) + " de " + SN[c.slice(-1)]; }
var loaded = false;
function preload() { if (loaded) return; loaded = true; var l = ["back"]; RANKS.forEach(function (r) { SUITS.forEach(function (s) { l.push(r + s); }); }); l.forEach(function (f) { var i = new Image(); i.decoding = "async"; i.src = BASE + f + ".webp" + V; }); }
function deck() { var d = []; SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + s); }); }); return d; }
window.FrenchCards = { svg: function (c) { return img(c); }, back: img("back"), name: name, preload: preload, deck: deck, red: function (c) { var s = c.slice(-1); return s === "H" || s === "D"; },
  credit: "Cartas francesas: Vector Playing Cards de Byron Knoll (dominio público)." };
})();
