/* Locutor — voces grabadas que relatan los juegos (relator de fútbol y del torneo, croupier del casino, cantor de la mesa).
   Uso: Locutor.decir("gol"). Elige una de las variantes grabadas al azar. Respeta el silencio general y el botón de voces.
   Si un audio no está, no dice nada (no rompe el juego). */
(function (root) {
"use strict";
var N = {}, VV = "1", cur = null, curPri = 0, ult = {};
function callado() {
  try { if (localStorage.getItem("on_mute") === "1" || localStorage.getItem("js_pj_voz") === "0") return true; } catch (e) {}
  return false;
}
/* pri: si ya está hablando algo más importante, no lo corta (un gol tapa al palo, el palo no tapa al gol) */
function decir(clave, pri) {
  var n = N[clave]; pri = pri || 1; if (!n || callado()) return false;
  var now = Date.now(); if (ult[clave] && now - ult[clave] < 2500) return false; ult[clave] = now;   // no repetir la misma frase encima
  if (cur && !cur.ended && !cur.paused && curPri > pri) return false;
  try {
    if (cur) cur.pause();
    var a = new Audio("online/voces/_loc/" + clave + "_" + Math.floor(Math.random() * n) + ".mp3?v=" + VV);
    a.volume = 0.9; cur = a; curPri = pri; a.onended = a.onerror = function () { if (cur === a) cur = null; };
    var p = a.play(); if (p && p.catch) p.catch(function () { if (cur === a) cur = null; });
    return true;
  } catch (e) { return false; }
}
function callar() { try { if (cur) cur.pause(); } catch (e) {} cur = null; }
root.Locutor = { decir: decir, callar: callar, _set: function (m, v) { N = m || {}; VV = v || VV; } };
})(window);
window.Locutor._set({"gol":6,"encontra":2,"palo":3,"inicio":3,"final":3,"empate":1,"oro":2,"tor_inicio":1,"tor_partido":2,"tor_final":1,"tor_pasa":2,"tor_vida":2,"tor_fuera":1,"tor_campeon":2,"rl_nova":2,"bj_blackjack":1,"bj_gana":2,"bj_empate":1,"bj_pierde":2,"bj_pasa":2,"rl_n0":1,"rl_n1":1,"rl_n2":1,"rl_n3":1,"rl_n4":1,"rl_n5":1,"rl_n6":1,"rl_n7":1,"rl_n8":1,"rl_n9":1,"rl_n10":1,"rl_n11":1,"rl_n12":1,"rl_n13":1,"rl_n14":1,"rl_n15":1,"rl_n16":1,"rl_n17":1,"rl_n18":1,"rl_n19":1,"rl_n20":1,"rl_n21":1,"rl_n22":1,"rl_n23":1,"rl_n24":1,"rl_n25":1,"rl_n26":1,"rl_n27":1,"rl_n28":1,"rl_n29":1,"rl_n30":1,"rl_n31":1,"rl_n32":1,"rl_n33":1,"rl_n34":1,"rl_n35":1,"rl_n36":1,"gen_esc":1,"gen_full":1,"gen_poker":1,"gen_gen":2,"gen_doble":1,"gen_s_esc":1,"gen_s_full":1,"gen_s_poker":1,"gen_s_gen":1,"escoba":3,"escoba_mano":1}, "67990c97"); /*LOC*/
