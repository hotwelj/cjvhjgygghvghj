/* Aprende — las compus aprenden de cómo juega la gente, solas.
   1) En este navegador: cada partida anota lo que hacen las personas (cuánto mienten en el truco, de dónde patean…)
      y la compu arranca la próxima partida sabiendo cómo jugás vos. Con el tiempo se olvida lo viejo y sigue tu estilo actual.
   2) Entre todos: al terminar, se manda un resumen anónimo (solo conteos, nada de nombres ni cartas) y se baja el
      promedio de todos los jugadores para que las compus jueguen "como juega la gente".
   Cada dato es una tasa: s aciertos sobre n veces (o un valor entre 0 y 1 promediado). */
(function (root) {
"use strict";
var LS = "apr1", MAXN_LOCAL = 60, MAXN_GLOBAL = 120, MAX_PEND = 30;
var mem = null, glob = null, pend = {}, asked = false;
// solo estas claves se anotan (y son las únicas que acepta el servidor)
var KEYS = {
  truco: ["tcall_bluff", "tans_fold", "eans_fold", "ecall_lie", "p1_top"],
  futbol: ["shot", "shot_d", "aim_top", "power"],
  cabezazo: ["gol_alto", "riv_lejos"],
  texas: ["fold_raise", "raise_bluff"]
};
function load() {
  if (mem) return mem;
  try { mem = JSON.parse(root.localStorage.getItem(LS) || "{}") || {}; } catch (e) { mem = {}; }
  return mem;
}
function save() { try { root.localStorage.setItem(LS, JSON.stringify(mem)); } catch (e) {} }
function ok(g, k) { return KEYS[g] && KEYS[g].indexOf(k) > -1; }
function clamp01(v) { v = +v; return v > 1 ? 1 : v < 0 || v !== v ? 0 : v; }

/* anotar una observación de una persona (v = 1/0 o un valor entre 0 y 1) */
function obs(g, k, v) {
  if (!ok(g, k)) return; v = clamp01(v === true ? 1 : v === false ? 0 : v);
  var m = load(), G = m[g] || (m[g] = {}), e = G[k] || (G[k] = [0, 0]);
  if (e[1] >= MAXN_LOCAL) { var f = (MAXN_LOCAL - 1) / e[1]; e[0] *= f; e[1] *= f; }   // memoria que se va olvidando: pesa más lo reciente
  e[0] += v; e[1] += 1; e[0] = Math.round(e[0] * 1000) / 1000; e[1] = Math.round(e[1] * 1000) / 1000;
  var P = pend[g] || (pend[g] = {}), q = P[k] || (P[k] = [0, 0]);
  if (q[1] < MAX_PEND) { q[0] += v; q[1] += 1; }
  save();
}
/* tasa aprendida: mezcla lo que trae la compu de fábrica (prior, con peso w), lo de todos y lo tuyo (que pesa doble) */
function rate(g, k, prior, w) {
  w = w == null ? 8 : w;
  var s = prior * w, n = w, L = (load()[g] || {})[k], Gl = glob && glob[g] && glob[g][k];
  if (Gl && Gl[1] > 0) { var gn = Math.min(Gl[1], MAXN_GLOBAL), gf = gn / Gl[1]; s += Gl[0] * gf; n += gn; }
  if (L && L[1] > 0) { s += L[0] * 2; n += L[1] * 2; }
  return s / n;
}
/* cuántas veces se vio (para saber si ya hay datos de verdad) */
function seen(g, k) { var L = (load()[g] || {})[k], Gl = glob && glob[g] && glob[g][k]; return (L ? L[1] : 0) + (Gl ? Gl[1] : 0); }
function net() { return root.OnlineNet && root.OnlineNet.api; }
/* bajar el promedio de todos (una vez por visita; queda guardado en la pestaña) */
function fetchGlobal() {
  if (asked) return; asked = true;
  try { var c = root.sessionStorage.getItem("apr_g"); if (c) { glob = JSON.parse(c); return; } } catch (e) {}
  var api = net(); if (!api) return;
  api("aprende_leer").then(function (r) { if (r && r.ok && r.d) { glob = r.d; try { root.sessionStorage.setItem("apr_g", JSON.stringify(glob)); } catch (e) {} } }).catch(function () {});
}
/* mandar el resumen de la partida (anónimo: solo conteos por clave) */
function flush(g) {
  var P = pend[g]; if (!P) return; delete pend[g];
  var d = {}, any = false; Object.keys(P).forEach(function (k) { if (P[k][1] > 0) { d[k] = [Math.round(P[k][0] * 100) / 100, P[k][1]]; any = true; } });
  var api = net(); if (!any || !api) return;
  api("aprende_enviar", { juego: g, d: d }).then(function (r) {
    if (r && r.ok && r.d) { glob = glob || {}; glob[g] = r.d; try { root.sessionStorage.setItem("apr_g", JSON.stringify(glob)); } catch (e) {} }
  }).catch(function () {});
}
/* mapas de calor (solo en este navegador): dónde pone los barcos, dónde tira primero… n = veces que se sumó */
function heat(g, cells, size) {
  var m = load(), H = m["h_" + g] || (m["h_" + g] = { n: 0, v: [] }), i;
  for (i = 0; i < size; i++) if (H.v[i] == null) H.v[i] = 0;
  if (H.n >= 25) { var f = 24 / H.n; H.n *= f; for (i = 0; i < size; i++) H.v[i] *= f; }      // pesa más lo reciente
  H.n += 1; cells.forEach(function (c) { if (c >= 0 && c < size) H.v[c] += 1; });
  for (i = 0; i < size; i++) H.v[i] = Math.round(H.v[i] * 1000) / 1000; H.n = Math.round(H.n * 1000) / 1000;
  save();
}
function heatGet(g) { var H = load()["h_" + g]; return H && H.n >= 1 ? H : null; }
/* listas cortas (solo en este navegador): por ejemplo las partidas que la compu perdió, para no repetir el error */
function remember(g, item, max) { var m = load(), L = m["l_" + g] || (m["l_" + g] = []); if (L.indexOf(item) < 0) { L.push(item); if (L.length > (max || 40)) L.shift(); save(); } }
function recall(g) { return (load()["l_" + g] || []).slice(); }
function reset(g) { var m = load(); if (g) delete m[g]; else mem = {}; save(); }
function peso(dif) { return dif === "dificil" ? 1 : dif === "facil" ? 0 : 0.5; }   // cuánto usa la compu lo que aprendió: fácil nada, normal algo, difícil todo
root.Aprende = { peso: peso, remember: remember, recall: recall, heat: heat, heatGet: heatGet, obs: obs, rate: rate, seen: seen, flush: flush, fetchGlobal: fetchGlobal, reset: reset, KEYS: KEYS, _set: function (g) { glob = g; } };
if (root.addEventListener) root.addEventListener("pagehide", function () { Object.keys(pend).forEach(flush); });
})(typeof window !== "undefined" ? window : globalThis);
