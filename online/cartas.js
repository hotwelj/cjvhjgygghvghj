/* Mazo español dibujado en SVG (arte propio). Lo usan Truco y Escoba. */
(function () {
"use strict";
/* ── Cartas dibujadas en SVG (arte propio) ── */
var INK = { o: "#b45309", c: "#b91c1c", e: "#1f2937", b: "#78350f" };
var EMB = {
  o: '<circle r="14" fill="#fbbf24" stroke="#b45309" stroke-width="2.4"/><circle r="7.5" fill="#fde68a" stroke="#b45309" stroke-width="1.8"/>',
  c: '<path d="M-12 -13h24c0 14-5 22-12 22s-12-8-12-22z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.4" stroke-linejoin="round"/><path d="M0 9v8M-8 17h16" stroke="#7f1d1d" stroke-width="3" stroke-linecap="round"/>',
  e: '<path d="M0 -17l5 22h-10z" fill="#e5e7eb" stroke="#1f2937" stroke-width="2.2" stroke-linejoin="round"/><path d="M-9 5h18M0 5v13" stroke="#92400e" stroke-width="3.2" stroke-linecap="round"/>',
  b: '<g transform="rotate(35)"><rect x="-5" y="-17" width="10" height="34" rx="5" fill="#a16207" stroke="#451a03" stroke-width="2"/><circle cy="-7" r="4.4" fill="#ca8a04" stroke="#451a03" stroke-width="1.6"/><circle cy="6" r="4.4" fill="#ca8a04" stroke="#451a03" stroke-width="1.6"/></g>'
};
var POS = {
  1: [[50, 70]], 2: [[50, 44], [50, 96]], 3: [[50, 38], [50, 70], [50, 102]],
  4: [[34, 46], [66, 46], [34, 94], [66, 94]], 5: [[34, 46], [66, 46], [50, 70], [34, 94], [66, 94]],
  6: [[34, 40], [66, 40], [34, 70], [66, 70], [34, 100], [66, 100]], 7: [[34, 40], [66, 40], [50, 55], [34, 70], [66, 70], [34, 100], [66, 100]]
};
var FIG = { 10: "SOTA", 11: "CABALLO", 12: "REY" };
var SN = { o: "oro", c: "copa", e: "espada", b: "basto" };
var cache = {};
function cardSvg(c) {
  if (cache[c]) return cache[c];
  var n = parseInt(c, 10), s = c.slice(-1), g = "", i, col = INK[s];
  if (n <= 7) { var P = POS[n], sc = n === 1 ? 2.3 : (n >= 6 ? 0.66 : 0.78); for (i = 0; i < P.length; i++) g += '<g transform="translate(' + P[i][0] + " " + P[i][1] + ") scale(" + sc + ')">' + EMB[s] + "</g>"; }
  else g += '<g transform="translate(50 58) scale(1.55)">' + EMB[s] + '</g><rect x="16" y="88" width="68" height="17" rx="4" fill="' + col + '" opacity=".9"/><text x="50" y="100.5" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" font-family="Arial,sans-serif">' + FIG[n] + "</text>";
  var out = '<svg viewBox="0 0 100 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect x="2" y="2" width="96" height="136" rx="10" fill="#fffdf5" stroke="#c8b98a" stroke-width="2.5"/><rect x="7" y="7" width="86" height="126" rx="7" fill="none" stroke="' + col + '" stroke-opacity=".25" stroke-width="1.5"/>' + g +
    '<text x="11" y="27" font-size="20" font-weight="800" fill="' + col + '" font-family="Arial,sans-serif">' + n + '</text><text x="11" y="27" font-size="20" font-weight="800" fill="' + col + '" font-family="Arial,sans-serif" transform="rotate(180 50 70)">' + n + "</text></svg>";
  return (cache[c] = out);
}
var BACK = '<svg viewBox="0 0 100 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><pattern id="trp" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#1e3a8a"/><path d="M0 7h14M7 0v14" stroke="#3b82f6" stroke-width="1.6" opacity=".7"/></pattern></defs><rect x="2" y="2" width="96" height="136" rx="10" fill="url(#trp)" stroke="#e2e8f0" stroke-width="4"/><rect x="14" y="14" width="72" height="112" rx="6" fill="none" stroke="#fbbf24" stroke-width="2.2"/><circle cx="50" cy="70" r="13" fill="#fbbf24" stroke="#b45309" stroke-width="2"/></svg>';
function cname(c) { return parseInt(c, 10) + " de " + SN[c.slice(-1)]; }

window.SpanishCards = { svg: cardSvg, back: BACK, name: cname };
})();
