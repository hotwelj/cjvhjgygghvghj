/* Locutor — voces grabadas que relatan los juegos (relator de fútbol y del torneo, croupier del casino, cantor de la mesa).
   Uso: Locutor.decir("gol"). Elige una de las variantes grabadas al azar. Respeta el silencio general y el botón de voces.
   Si un audio no está, no dice nada (no rompe el juego). */
(function (root) {
"use strict";
var N = {}, VV = "1", cur = null, pend = null, ult = {}, BOLSA = {};
function callado() {
  try { if (localStorage.getItem("on_mute") === "1" || localStorage.getItem("js_pj_voz") === "0") return true; } catch (e) {}
  return false;
}
/* al azar sin repetir: usa todas las variantes antes de volver a empezar y nunca la misma dos veces seguidas */
function azar(clave, n) {
  var b = BOLSA[clave] || (BOLSA[clave] = { q: [], last: -1 });
  if (!b.q.length) { for (var i = 0; i < n; i++) if (i !== b.last || n === 1) b.q.push(i); for (var j = b.q.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), x = b.q[j]; b.q[j] = b.q[r]; b.q[r] = x; } }
  b.last = b.q.pop(); return b.last;
}
function ocupado() { return !!(cur && !cur.ended && !cur.paused); }
function personajeHablando() { return !!(root.Personajes && root.Personajes.ocupado && root.Personajes.ocupado()); }
/* nadie habla encima de otro: si ya hay algo sonando, la frase nueva espera a que termine (queda una sola en espera,
   la más importante; pri más alta gana el lugar). Si espera más de 4 s, ya no tiene sentido y se descarta. */
function decir(clave, pri) {
  var n = N[clave]; pri = pri || 1; if (!n || callado()) return false;
  var now = Date.now(); if (ult[clave] && now - ult[clave] < 2500) return false; ult[clave] = now;
  if (ocupado() || personajeHablando()) {
    if (!pend || pri >= pend.pri) pend = { clave: clave, pri: pri, t: now };
    esperar(); return true;
  }
  return sonar(clave);
}
var espera = null;
function esperar() { if (espera) return; espera = setTimeout(function () { espera = null; if (!pend) return;
  if (Date.now() - pend.t > 4000) { pend = null; return; }
  if (ocupado() || personajeHablando()) { esperar(); return; }
  var p = pend; pend = null; sonar(p.clave); }, 200); }
function sonar(clave) {
  try {
    var a = new Audio("online/voces/_loc/" + clave + "_" + azar(clave, N[clave]) + ".mp3?v=" + VV);
    a.volume = 1; cur = a; a.onended = a.onerror = function () { if (cur === a) cur = null; if (pend) esperar(); };
    var p = a.play(); if (p && p.catch) p.catch(function () { if (cur === a) cur = null; });
    return true;
  } catch (e) { return false; }
}
function callar() { pend = null; try { if (cur) cur.pause(); } catch (e) {} cur = null; }
root.Locutor = { decir: decir, callar: callar, ocupado: ocupado, _set: function (m, v) { N = m || {}; VV = v || VV; } };
})(window);
window.Locutor._set({"gol":6,"encontra":2,"palo":3,"inicio":3,"final":3,"empate":1,"oro":2,"tor_inicio":1,"tor_partido":2,"tor_final":1,"tor_pasa":2,"tor_vida":2,"tor_fuera":1,"tor_campeon":2,"rl_nova":2,"bj_blackjack":1,"bj_gana":2,"bj_empate":1,"bj_pierde":2,"bj_pasa":2,"rl_n0":1,"rl_n1":1,"rl_n2":1,"rl_n3":1,"rl_n4":1,"rl_n5":1,"rl_n6":1,"rl_n7":1,"rl_n8":1,"rl_n9":1,"rl_n10":1,"rl_n11":1,"rl_n12":1,"rl_n13":1,"rl_n14":1,"rl_n15":1,"rl_n16":1,"rl_n17":1,"rl_n18":1,"rl_n19":1,"rl_n20":1,"rl_n21":1,"rl_n22":1,"rl_n23":1,"rl_n24":1,"rl_n25":1,"rl_n26":1,"rl_n27":1,"rl_n28":1,"rl_n29":1,"rl_n30":1,"rl_n31":1,"rl_n32":1,"rl_n33":1,"rl_n34":1,"rl_n35":1,"rl_n36":1,"gen_esc":1,"gen_full":1,"gen_poker":1,"gen_gen":2,"gen_doble":1,"gen_s_esc":1,"gen_s_full":1,"gen_s_poker":1,"gen_s_gen":1,"escoba":3,"escoba_mano":1}, "67990c97"); /*LOC*/
/* Hinchada — ruido de cancha de fondo para Pelotazo y Cabezazo (sin cortes, con Web Audio) y una ovación en cada gol.
   Respeta el botón de silencio. Se apaga sola al terminar el partido o al salir. */
(function (root) {
"use strict";
var ctx = null, gain = null, src = null, buf = {}, on = false, base = 0.1, mutIv = null, golN = 0, V = "1";
function mudo() { try { return localStorage.getItem("on_mute") === "1"; } catch (e) { return false; } }
function cargar(nombre) {
  if (buf[nombre]) return buf[nombre];
  buf[nombre] = fetch("online/voces/_hinchada/" + nombre + ".mp3?v=" + V).then(function (r) { return r.arrayBuffer(); })
    .then(function (ab) { return new Promise(function (ok, no) { ctx.decodeAudioData(ab, ok, no); }); }).catch(function () { buf[nombre] = null; return null; });
  return buf[nombre];
}
function nivel(v, seg) { if (!gain) return; var t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(mudo() ? 0 : v, t + (seg || 0.5)); }
function start() {
  if (on) return; on = true;
  try { var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return; ctx = ctx || new AC(); if (ctx.state === "suspended") ctx.resume(); } catch (e) { return; }
  gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
  cargar("hinchada_loop").then(function (b) { if (!b || !on) return; src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.connect(gain); src.start(); nivel(base, 1.5); });
  ["hinchada_gol_0", "hinchada_gol_1", "hinchada_gol_2"].forEach(cargar);
  // la hinchada queda de fondo: cuando habla el relator baja todavía más, para que siempre se le entienda
  clearInterval(mutIv); mutIv = setInterval(function () { if (gain && on) { var rel = root.Locutor && root.Locutor.ocupado && root.Locutor.ocupado(), want = mudo() ? 0 : rel ? base * 0.45 : base;
    if (Math.abs(gain.gain.value - want) > 0.015 && !golN) nivel(want, rel ? 0.25 : 0.8); } }, 250);
}
function gol() {
  if (!on || !ctx || mudo()) return; golN++;
  nivel(0.3, 0.25); setTimeout(function () { golN--; if (on) nivel(base, 3); }, 3500);
  cargar("hinchada_gol_" + Math.floor(Math.random() * 3)).then(function (b) { if (!b || !on) return; var s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0.38; s.buffer = b; s.connect(g); g.connect(ctx.destination); s.start(); });
}
function fin() { if (!on) return; nivel(0.2, 0.4); setTimeout(function () { if (on) nivel(0, 4); }, 1500); setTimeout(stop, 6000); }
function stop() { on = false; clearInterval(mutIv); try { if (src) src.stop(); } catch (e) {} src = null; if (gain) { try { gain.disconnect(); } catch (e) {} gain = null; } }
root.Hinchada = { start: start, gol: gol, fin: fin, stop: stop, sonando: function () { return on && !!src; } };
})(window);
