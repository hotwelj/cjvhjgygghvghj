/* app.js — pantalla de Juegos online: inicio, lobby, partida */
(function () {
"use strict";
var Net = window.OnlineNet, CAT = window.OnlineCatalog;
var $ = function (id) { return document.getElementById(id); };
function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
function byId(id) { for (var i = 0; i < CAT.length; i++) if (CAT[i].id === id) return CAT[i]; return null; }
var RM = function () { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); };

/* ───────── Registro de juegos (cada archivo de juego se registra acá) ───────── */
var Impl = {};
window.OnlineGames = { register: function (id, impl) { Impl[id] = impl; } };

/* ───────── Utilidades compartidas con los juegos ───────── */
var AVC = ["#2563eb", "#e11d48", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
function colorOf(u) { var h = 0; for (var i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) >>> 0; return AVC[h % AVC.length]; }
function avatar(u, off) { var a = el("span", "on-av" + (off ? " off" : ""), (u || "?").charAt(0)); a.style.setProperty("--av", colorOf(u)); a.setAttribute("aria-hidden", "true"); return a; }

var muted = false; try { muted = localStorage.getItem("on_mute") === "1"; } catch (e) {}
var AC = null;
function tone(f, d, type, vol, when, slideTo) {
  if (muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
    var t = AC.currentTime + (when || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
}
var SFX = {
  tick: function () { tone(520, .06, "triangle", .06); },
  click: function () { tone(380, .05, "square", .035); },
  deal: function () { tone(180, .08, "triangle", .09, 0, 90); },
  place: function () { tone(260, .09, "sine", .1, 0, 140); },
  turn: function () { tone(660, .08, "sine", .07); tone(880, .1, "sine", .07, .08); },
  win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, .18, "triangle", .09, i * .1); }); },
  lose: function () { [330, 262, 196].forEach(function (f, i) { tone(f, .22, "sawtooth", .05, i * .13); }); },
  hit: function () { tone(140, .25, "sawtooth", .09, 0, 60); },
  miss: function () { tone(500, .12, "sine", .05, 0, 250); },
  dice: function () { for (var i = 0; i < 5; i++) tone(200 + Math.random() * 200, .04, "square", .04, i * .05); },
  bell: function () { tone(880, .35, "sine", .09); tone(1320, .3, "sine", .05, .02); }
};
function sfx(n) { if (SFX[n]) SFX[n](); }
function toast(msg) {
  var t = el("div", "on-toast", msg); t.setAttribute("role", "status"); document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 2700);
}
function copyText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(function () { return true; }, function () { return false; });
  try { var ta = el("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = document.execCommand("copy"); ta.remove(); return Promise.resolve(ok); } catch (e) { return Promise.resolve(false); }
}
window.OnlineUI = { el: el, avatar: avatar, colorOf: colorOf, sfx: sfx, toast: toast, rm: RM };

/* ───────── Vistas ───────── */
var views = ["home", "lobby", "game"];
function show(name) { views.forEach(function (v) { $("v-" + v).classList.toggle("on-hidden", v !== name); }); $("quick").classList.add("on-hidden"); $("bubbles").classList.toggle("on-hidden", name !== "game"); if (name !== "game") closeQuick(); window.scrollTo(0, 0); }
var me = null, room = null, game = null, host = null, view = null, queue = null, starting = false;

/* ───────── Login (si entran directo a esta página) ───────── */
function isLogged() { var c = Net.creds(); return !!(c.un && c.st); }
function renderGate() {
  var logged = isLogged();
  $("home-login").classList.toggle("on-hidden", logged); $("join-form").classList.toggle("on-hidden", !logged);
  if (logged) { me = Net.creds().un; var l = $("session-label"); if (l) l.textContent = "@" + me; }
}
function doLogin(e) {
  e.preventDefault();
  var u = $("lg-user").value.trim(), p = $("lg-pass").value, err = $("lg-err"), b = $("lg-btn");
  err.textContent = ""; if (!u || !p) { err.textContent = "Completá usuario y contraseña."; return; }
  b.disabled = true; b.textContent = "Entrando…";
  fetch("/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login_user", username: u, password: p }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d.ok) { needLogin = null; try { sessionStorage.setItem(["js", "_u", "serna", "me"].join(""), d.username); sessionStorage.setItem(["js", "_ses", "sion", "_tok", "en"].join(""), d.sessionToken); } catch (x) {} renderGate(); renderRooms(); loadRooms(); autoJoin(); }
      else err.textContent = d.error || "No se pudo iniciar sesión.";
    })
    .catch(function () { err.textContent = "Error de conexión. Probá de nuevo."; })
    .then(function () { b.disabled = false; b.textContent = "Entrar"; });
}

/* ───────── Inicio: buscador y filtros ───────── */
var F = { q: "", modo: "", cat: "", jug: "" }, needLogin = null, pendingCode = null;
try { var sf = JSON.parse(localStorage.getItem("on_filtros") || "null"); if (sf) { F.modo = sf.modo || ""; F.cat = sf.cat || ""; F.jug = sf.jug || ""; } } catch (e) {}
function saveF() { try { localStorage.setItem("on_filtros", JSON.stringify({ modo: F.modo, cat: F.cat, jug: F.jug })); } catch (e) {} }
function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
var MODOS = [["", "Todos"], ["online", "Online"], ["compu", "Contra la compu"], ["solo", "Para jugar solo"], ["casino", "Casino"]];
function counts(c) {                                   // cantidades de jugadores posibles
  var out = [];
  c.options.forEach(function (o) { if (o.id === "modo") o.values.forEach(function (v) { out.push(v[0]); }); });
  if (!out.length) { var p = c.players(defaults(c)); for (var n = p[0]; n <= p[1]; n++) out.push(n); }
  if (c.online && byId(c.online)) out = out.concat(counts(byId(c.online)));   // la mesa online suma sus cantidades
  return out;
}
function matches(c) {
  if (F.modo === "online" && (!c.ready || !onlineOf(c))) return false;
  if (F.modo === "solo" && !c.solo) return false;
  if (F.modo === "casino" && !c.casino && !c.mesa) return false;
  if (F.modo === "compu" && !(c.ready && c.bot)) return false;
  if (F.cat && (c.cat || []).indexOf(F.cat) < 0) return false;
  if (F.jug) { var cs = counts(c), n = +F.jug; if (!cs.some(function (k) { return n >= 5 ? k >= 5 : k === n; })) return false; }
  if (F.q) {                                          // cada palabra buscada tiene que ser el comienzo de alguna palabra del juego
    var toks = norm([c.name, c.tagline, c.id, (c.cat || []).join(" "), c.bot ? "compu maquina bot offline" : "", c.solo ? "solo offline un jugador minijuego" : "", c.casino ? "casino apuestas fichas" : "", onlineOf(c) ? "online sala amigos" : "", c.online ? "mesa multijugador" : ""].join(" ")).split(/[^a-z0-9]+/), ok = true;
    var nm = norm(c.name).replace(/[^a-z0-9]/g, "");
    norm(F.q).split(/[^a-z0-9]+/).forEach(function (w) { if (w && !toks.some(function (t) { return t.indexOf(w) === 0; }) && !(w.length >= 3 && nm.indexOf(w) > -1)) ok = false; }); if (!ok) return false; }
  return true;
}
function chipRow(id, list, key) {
  var g = $(id); g.innerHTML = "";
  list.forEach(function (v) { var b = el("button", "on-chip", v[1]); b.type = "button"; b.setAttribute("aria-pressed", String(F[key] === v[0])); b.onclick = function () { F[key] = F[key] === v[0] && v[0] ? "" : v[0]; saveF(); buildFilters(); renderGrid(); SFX.click(); }; g.appendChild(b); });
}
function buildFilters() {
  chipRow("f-modo", MODOS, "modo");
  chipRow("f-cat", [["", "Todo"]].concat((window.OnlineCategories || []).map(function (k) { return [k, k]; })), "cat");
  $("f-jug").value = F.jug;
}
function askLogin(why) {
  needLogin = why || null; var b = $("home-login"); b.classList.remove("on-hidden");
  var p = b.querySelector("p.on-why"); if (!p) { p = el("p", "on-why"); b.insertBefore(p, b.querySelector("form")); } p.textContent = why || "";
  b.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function () { $("lg-user").focus(); }, 350);
}

/* ───────── Salas públicas abiertas ───────── */
var roomsT = null, roomsData = [], roomsBusy = false;
function loadRooms(manual) {
  if (!isLogged() || room || roomsBusy) return; roomsBusy = true;
  if (manual) $("rooms-refresh").textContent = "Actualizando…";
  Net.Room.list().then(function (l) { roomsData = l; renderRooms(); })
    .catch(function () { if (manual) toast("No se pudieron cargar las salas"); })
    .then(function () { roomsBusy = false; $("rooms-refresh").textContent = "Actualizar"; });
}
function renderRooms() {
  var box = $("rooms-box"), list = $("rooms-list"); box.classList.toggle("on-hidden", !isLogged());
  if (!isLogged()) return; list.innerHTML = "";
  var vis = roomsData.filter(function (s) { var c = byId(s.juego); if (!c || !c.ready) return false; var keep = F.modo; if (F.modo !== "online") F.modo = ""; var m = matches(c); F.modo = keep; return m; });
  $("rooms-count").textContent = vis.length ? "(" + vis.length + ")" : "";
  if (!vis.length) { list.appendChild(el("p", "on-rooms-empty", roomsData.length ? "No hay salas abiertas con esos filtros." : "Ahora no hay nadie esperando. Creá una sala pública y vas a aparecer acá para que se sumen.")); return; }
  vis.forEach(function (s) {
    var c = byId(s.juego), it = el("div", "on-room"); var im = el("img"); im.src = "online/img/portadas/" + (c.cover || c.id) + ".webp?v=1"; im.alt = ""; im.width = 96; im.height = 44; im.loading = "lazy"; it.appendChild(im);
    var tx = el("div", "on-room-t"); tx.appendChild(el("b", null, s.info || c.name)); tx.appendChild(el("small", null, "Host @" + s.host + " · " + s.jugadores + "/" + s.max + " jugadores")); it.appendChild(tx);
    var b = el("button", "on-btn small green", "Entrar"); b.type = "button"; b.setAttribute("aria-label", "Entrar a la sala de @" + s.host + ": " + (s.info || c.name)); b.onclick = function () { b.disabled = true; joinCode(s.codigo); };
    if (s.host === me) { b.disabled = true; b.textContent = "Tu sala"; }
    it.appendChild(b); list.appendChild(it);
  });
}
function roomsLoop() { clearInterval(roomsT); roomsT = setInterval(function () { if (!document.hidden && !$("v-home").classList.contains("on-hidden")) loadRooms(); }, 15000); }

/* ───────── Inicio: tarjetas ───────── */
function renderGrid() {
  var g = $("grid"); g.innerHTML = ""; var shown = 0, filt = !!(F.q || F.modo || F.cat || F.jug);
  CAT.forEach(function (c, i) {
    if (c.hidden || !matches(c) || (!c.ready && filt)) return; shown++;
    var card = el("article", "on-card" + (c.ready ? "" : " is-soon")); card.style.setProperty("--i", i);
    var art = el("div", "on-art"); art.style.setProperty("--c1", c.c1); art.style.setProperty("--c2", c.c2); var im = el("img"); im.src = "online/img/portadas/" + (c.cover || c.id) + ".webp?v=1"; im.alt = ""; im.loading = "lazy"; im.decoding = "async"; im.width = 400; im.height = 180; im.onerror = function () { art.innerHTML = '<svg viewBox="0 0 240 118" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + c.art + "</svg>"; }; art.appendChild(im);
    if (!c.ready) art.appendChild(el("span", "on-soon", "Pronto"));
    var b = el("div", "on-card-b"); b.appendChild(el("h3", null, c.name)); b.appendChild(el("p", null, c.tagline));
    var pr = c.players(defaults(c)), mx = 0, mn = 99;
    c.options.forEach(function (o) { if (o.id === "modo") o.values.forEach(function (v) { mx = Math.max(mx, v[0]); mn = Math.min(mn, v[0]); }); });
    var tags = el("div", "on-tags"), onl = onlineOf(c), offl = hasOffline(c);
    var rng = function (p) { return p[0] === p[1] ? p[0] + " jugadores" : p[0] + "–" + p[1] + " jugadores"; };
    if (c.casino) { tags.appendChild(el("span", "on-tag gold", c.practice ? "Práctica · sin apostar" : "Fichas de juego")); if (onl) tags.appendChild(el("span", "on-tag", "Mesa online " + onl.players(defaults(onl)).join("–"))); }
    else if (c.solo) tags.appendChild(el("span", "on-tag", "1 jugador"));
    else { tags.appendChild(el("span", "on-tag", mx ? (mn + "–" + mx + " jugadores").replace(/^(\d)–\1 /, "$1 ") : rng(pr))); if (offl) tags.appendChild(el("span", "on-tag", "vs compu")); }
    b.appendChild(tags);
    var btn = el("button", "on-btn" + (c.casino ? " gold" : ""), c.ready ? "Jugar" : "Muy pronto"); btn.type = "button"; btn.disabled = !c.ready;
    btn.setAttribute("aria-label", c.ready ? "Jugar " + c.name : c.name + ", muy pronto");
    btn.onclick = function () { openPlay(c); };
    var bb = null;
    var hw = el("button", "on-link", "¿Cómo se juega?"); hw.type = "button"; hw.setAttribute("aria-label", "Cómo se juega " + c.name); hw.onclick = function () { howto(c); };
    var brow = el("div", "on-cardrow"); brow.appendChild(btn); if (bb) brow.appendChild(bb); b.appendChild(brow); if (c.howto) b.appendChild(hw); card.appendChild(art); card.appendChild(b); g.appendChild(card);
  });
  $("grid-empty").classList.toggle("on-hidden", shown > 0); $("f-reset").classList.toggle("on-hidden", !filt); renderRooms();
  $("grid-title").textContent = filt ? (shown === 1 ? "1 juego" : shown + " juegos") : "Elegí un juego";
}
function howto(c, auto) {
  if (!c || !c.howto) return; var H = c.howto;
  try { localStorage.setItem("js_howto_" + c.id, "1"); } catch (e) {}
  modal(function (box, close) {
    box.classList.add("on-howto"); box.setAttribute("aria-label", "Cómo se juega " + c.name);
    box.appendChild(el("h3", null, "Cómo se juega " + c.name)); if (H.goal) box.appendChild(el("p", "sub", H.goal));
    var ol = el("ol", "on-steps"); H.steps.forEach(function (t) { var li = el("li"); var parts = String(t).split("**"); parts.forEach(function (p, k) { li.appendChild(k % 2 ? el("b", null, p) : document.createTextNode(p)); }); ol.appendChild(li); }); box.appendChild(ol);
    if (H.table) { var tb = el("table", "on-htable"); H.table.forEach(function (row, k) { var tr = el("tr"); row.forEach(function (cell) { tr.appendChild(el(k ? "td" : "th", null, cell)); }); tb.appendChild(tr); }); var tw = el("div", "on-htw"); tw.appendChild(tb); box.appendChild(tw); }
    if (H.keys) box.appendChild(el("p", "on-keys", H.keys));
    var row = el("div", "row"), ok = el("button", "on-btn", auto ? "¡Entendido, a jugar!" : "Entendido"); ok.type = "button"; ok.onclick = close; row.appendChild(ok); box.appendChild(row);
  });
}
function maybeHowto(c) { var seen = false; try { seen = !!localStorage.getItem("js_howto_" + c.id); } catch (e) { seen = true; } if (!seen && c.howto) howto(c, true); }
function defaults(c) { var o = {}; c.options.forEach(function (x) { o[x.id] = x.def; }); return o; }

/* ───────── Modal de creación ───────── */
function modal(build) {
  var back = el("div", "on-back"), box = el("div", "on-modal"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.tabIndex = -1;
  back.appendChild(box); document.body.appendChild(back); var prev = document.activeElement;
  var close = function () { document.removeEventListener("keydown", key, true); back.remove(); if (prev && prev.focus) prev.focus(); };
  var key = function (e) { if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "Tab") { var f = [].slice.call(box.querySelectorAll("button:not([disabled]),input,select")); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === box)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
  back.addEventListener("mousedown", function (e) { if (e.target === back) close(); });
  document.addEventListener("keydown", key, true); build(box, close); box.focus(); return close;
}
function openCreate(c) { openPlay(c, "on"); }

/* ───────── Jugar: una sola card por juego, el modo se elige en la configuración ───────── */
function onlineOf(c) { if (c.online) return byId(c.online); return c.ready && !c.solo && !c.casino ? c : null; }   // a qué juego en sala lleva el modo online
function hasOffline(c) { return !!(c.ready && (c.bot || c.solo || c.casino)); }
function optText(op, v) {                              // texto de una opción elegida (para el resumen de la sala)
  if (op.type === "num") return op.fmt ? op.fmt(v) : op.label + ": " + v;
  if (op.type === "bool") return v ? (op.on || op.label) : "";
  var t = ""; (op.values || []).forEach(function (x) { if (x[0] === v) t = x[1]; }); return t;
}
/* dibujito de un estadio de Haxball: pasto (o cemento en hockey), líneas, arcos y postes */
function mapaSvg(m) {
  var w = m[0], h = m[1], fw = m[2], fh = m[3], gh = m[4], ko = m[5], cr = m[6], hk = m[7] > 0, gx = fw - m[7];
  var bg = hk ? "#4d4d4d" : "#718C5A", fd = hk ? "#7b7b7b" : "#718C5A", ln = hk ? "#E9CC6E" : "#C7E6BD";
  var net = function (x, d) { return '<path d="M' + (x + 8 * d) + ' ' + (-gh) + 'h' + (22 * d) + 'v' + (2 * gh) + 'h' + (-22 * d) + '" fill="none" stroke="#000" stroke-width="5"/>' +
    '<circle cx="' + x + '" cy="' + (-gh) + '" r="10" fill="' + (d > 0 ? "#CCCCFF" : "#FFCCCC") + '" stroke="#000" stroke-width="3"/><circle cx="' + x + '" cy="' + gh + '" r="10" fill="' + (d > 0 ? "#CCCCFF" : "#FFCCCC") + '" stroke="#000" stroke-width="3"/>'; };
  return '<svg viewBox="' + (-w) + ' ' + (-h) + ' ' + (2 * w) + ' ' + (2 * h) + '" aria-hidden="true"><rect x="' + (-w) + '" y="' + (-h) + '" width="' + (2 * w) + '" height="' + (2 * h) + '" fill="' + bg + '"/>' +
    '<rect x="' + (-fw) + '" y="' + (-fh) + '" width="' + (2 * fw) + '" height="' + (2 * fh) + '" rx="' + cr + '" fill="' + fd + '" stroke="' + ln + '" stroke-width="7"/>' +
    '<path d="M0 ' + (-fh) + 'V' + fh + '" stroke="' + ln + '" stroke-width="7"' + (hk ? ' stroke-dasharray="20 20"' : '') + '/><circle r="' + ko + '" fill="none" stroke="' + ln + '" stroke-width="7"/>' +
    (hk ? '<path d="M' + gx + ' ' + (-fh) + 'V' + fh + '" stroke="#85ACF3" stroke-width="6"/><path d="M' + (-gx) + ' ' + (-fh) + 'V' + fh + '" stroke="#E18977" stroke-width="6"/>' : '') +
    net(gx, 1) + net(-gx, -1) + '</svg>';
}
function segOpt(box, o, opts, onPick) {
  if (o.group) { var lg = box.querySelectorAll(".on-opt-g"), last = lg.length ? lg[lg.length - 1].textContent : null; if (last !== o.group) box.appendChild(el("div", "on-opt-g", o.group)); }
  var w = el("div", "on-opt" + (o.type ? " t-" + o.type : "")); w.appendChild(el("span", null, o.label));
  if (opts[o.id] == null && o.def != null) opts[o.id] = o.def;
  if (o.type === "num") {                               // contador − valor +
    var st = el("div", "on-step"), mn = el("button", null, "−"), val = el("b"), pl = el("button", null, "+"); mn.type = pl.type = "button";
    mn.setAttribute("aria-label", "Menos " + o.label); pl.setAttribute("aria-label", "Más " + o.label); val.setAttribute("aria-live", "polite");
    var upd = function () { var v = opts[o.id]; val.textContent = o.fmt ? o.fmt(v) : String(v); mn.disabled = v <= o.min; pl.disabled = v >= o.max; };
    var step = function (d) { var v = Math.max(o.min, Math.min(o.max, (opts[o.id] || 0) + d * (o.step || 1))); if (v === opts[o.id]) return; opts[o.id] = v; upd(); SFX.click(); if (onPick) onPick(v); };
    mn.onclick = function () { step(-1); }; pl.onclick = function () { step(1); };
    st.appendChild(mn); st.appendChild(val); st.appendChild(pl); w.appendChild(st); upd();
  } else if (o.type === "mapa") {                       // estadios con dibujito, como la lista de Haxball
    var gr = el("div", "on-mapas"); gr.setAttribute("role", "group"); gr.setAttribute("aria-label", o.label);
    o.values.forEach(function (v) {
      var b = el("button", "on-mapa"); b.type = "button"; b.setAttribute("aria-pressed", String(opts[o.id] === v[0])); b.title = v[1];
      var m = o.maps && o.maps[v[0]];
      if (m) b.innerHTML = mapaSvg(m); else b.appendChild(el("span", "on-mapa-auto", "⚙"));
      b.appendChild(el("b", null, v[1]));
      b.onclick = function () { opts[o.id] = v[0]; [].forEach.call(gr.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); SFX.click(); if (onPick) onPick(v[0]); };
      gr.appendChild(b);
    });
    w.appendChild(gr);
  } else if (o.type === "bool") {                       // interruptor
    var sw = el("button", "on-switch"); sw.type = "button"; sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", o.label);
    var paintSw = function () { sw.setAttribute("aria-checked", String(!!opts[o.id])); };
    sw.onclick = function () { opts[o.id] = !opts[o.id]; paintSw(); SFX.click(); if (onPick) onPick(opts[o.id]); }; paintSw(); w.appendChild(sw);
  } else {
    var sg = el("div", "on-seg"); sg.setAttribute("role", "group"); sg.setAttribute("aria-label", o.label);
    o.values.forEach(function (v) { var b = el("button", null, v[1]); b.type = "button"; b.setAttribute("aria-pressed", String(opts[o.id] === v[0])); b.onclick = function () { opts[o.id] = v[0]; [].forEach.call(sg.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); SFX.click(); if (onPick) onPick(v[0]); }; sg.appendChild(b); });
    w.appendChild(sg);
  }
  if (o.hint) w.appendChild(el("small", "on-opt-h", o.hint));
  box.appendChild(w); return w;
}
function openPlay(c, force) {
  if (!c.ready) return;
  var onl = onlineOf(c), offl = hasOffline(c);
  if (!isLogged()) { askLogin("Para jugar " + c.name + " necesitás entrar con tu usuario."); return; }
  if (offl && (c.solo || c.casino) && !onl) { openSolo(c); return; }   // minijuegos y casino sin mesa: directo
  var mode = force || null; try { mode = mode || localStorage.getItem("on_modo_" + c.id); } catch (e) {}
  if (mode !== "on" && mode !== "off") mode = c.casino ? "off" : "on";
  if (!offl) mode = "on"; if (!onl) mode = "off";
  var offLabel = c.casino ? (c.practice ? "Contra compus (práctica)" : "Contra la casa") : "Contra la compu";
  var onLabel = c.online ? "Online en mesa" : "Online con amigos";
  var pub = true; try { pub = localStorage.getItem("on_pub") !== "0"; } catch (e) {}
  modal(function (box, close) {
    box.setAttribute("aria-label", "Jugar " + c.name);
    box.appendChild(el("h3", null, c.name)); var sub = el("p", "sub"); box.appendChild(sub);
    if (offl && onl) segOpt(box, { id: "m", label: "Cómo querés jugar", values: [["off", offLabel], ["on", onLabel]] }, { m: mode }, function (v) { mode = v; try { localStorage.setItem("on_modo_" + c.id, v); } catch (e) {} paint(); }).classList.add("on-modepick");
    var body = el("div", "on-modebody"); box.appendChild(body);
    var err = el("p", "on-err"); err.setAttribute("role", "alert"); box.appendChild(err);
    var row = el("div", "row"), no = el("button", "on-btn ghost", "Cancelar"), ok = el("button", "on-btn"); no.type = ok.type = "button"; no.onclick = close;
    row.appendChild(no); row.appendChild(ok); box.appendChild(row);
    var optsOff = defaults(c), optsOn = null, T = null;
    (c.botOptions || []).forEach(function (o) { optsOff[o.id] = o.def; });
    function paint() {
      body.innerHTML = ""; err.textContent = "";
      if (mode === "off") {
        sub.textContent = c.casino ? (c.practice ? "Jugás contra compus con fichas de práctica." : "Jugás solo contra la casa con tus fichas del casino.") : "Jugás solo contra rivales manejados por la compu. No hace falta internet una vez cargada la página.";
        if (!(c.solo || c.casino)) (c.options || []).concat(c.botOptions || []).forEach(function (o) { segOpt(body, o, optsOff); });
        if (c.pj && window.Personajes) {                              // elegís tu personaje y contra quién jugás (cada uno con su forma de jugar y su voz)
          var tus = Personajes.picker(body, me, null, { voz: false });
          if (!optsOff.rival || optsOff.rival === Personajes.mio(me)) optsOff.rival = Personajes.paraCompus([Personajes.mio(me)], 1, String(Date.now()))[0];
          Personajes.picker(body, me, function (id) { optsOff.rival = id; }, { titulo: (c.pjRival || "Tu rival"), cur: optsOff.rival, cls: "riv" });
        }
        ok.className = "on-btn green"; ok.textContent = "¡Jugar!";
      } else {
        T = onl; if (!optsOn) { optsOn = defaults(T); (T.onlineOptions || []).forEach(function (o) { optsOn[o.id] = o.def; }); if (T.mesa) optsOn.fichas = "reales"; }   // en mesa online arrancan las fichas del casino
        sub.textContent = c.online ? "Abrís una mesa y tus amigos se sientan con el código. Con «las del casino» se juega con las fichas de verdad." : "Vos sos el host: la partida corre en tu navegador. Después compartís el código.";
        T.options.concat(T.onlineOptions || []).forEach(function (o) { segOpt(body, o, optsOn); });
        segOpt(body, { id: "pub", label: "Sala", values: [[true, "Pública (aparece en Salas abiertas)"], [false, "Privada (solo con código)"]] }, { pub: pub }, function (v) { pub = v; try { localStorage.setItem("on_pub", pub ? "1" : "0"); } catch (e) {} });
        if (c.pj && window.Personajes) Personajes.picker(body, me);
        ok.className = "on-btn"; ok.textContent = "Crear sala";
      }
    }
    ok.onclick = function () {
      if (mode === "off") {
        close(); if (c.solo || c.casino) { openSolo(c); return; }
        var n = c.bots ? c.bots(optsOff) : c.players(optsOff)[0] - 1; if (room) leaveRoom();
        var bn = BOTNAMES.slice(0, Math.max(1, n)); if (c.hostBots) optsOff.cpu = bn;                   // en estos juegos las compus las maneja el host
        var r = new Net.LocalRoom(c.id, optsOff, bn); setRoom(r); r.startGame(optsOff); return;
      }
      ok.disabled = true; ok.textContent = "Creando…"; err.textContent = "";
      var opts = optsOn, pr = T.players(opts), parts = [T.name]; T.options.concat(T.onlineOptions || []).forEach(function (op) { var t = optText(op, opts[op.id]); if (t) parts.push(t); });
      var info = parts.join(" · ").replace(/[^\p{L}\p{N} ·,.:()\-–]/gu, "").slice(0, 60);
      Net.Room.create(T.id, pr[1], pub, info).then(function (r) { r.gopts = opts; r.opts = opts; r.gmin = pr[0]; close(); setRoom(r); enterLobby(); })
        .catch(function (e) { err.textContent = e.message; ok.disabled = false; ok.textContent = "Crear sala"; });
    };
    paint();
  });
}

/* ───────── Unirse ───────── */
var joining = false;
function joinCode(code, silent) {
  if (joining) return Promise.resolve(); code = (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  var err = $("join-err"), btn = $("join-btn"); err.textContent = "";
  if (code.length !== 5) { err.textContent = "El código tiene 5 letras o números."; return Promise.resolve(); }
  joining = true; btn.disabled = true; btn.textContent = "Conectando…"; $("join-hint").textContent = "Buscando la sala y conectando con el host… (puede tardar unos segundos)";
  return Net.Room.join(code, setRoom).then(function (r) { try { sessionStorage.setItem("js_online_room", code); } catch (e) {} if (r.state === "playing") startGame(r.opts, r.seats, true); else enterLobby(); })
    .catch(function (e) { room = null; try { console.warn("net join:", e && e.message); } catch (x) {} if (!silent) err.textContent = e.message; try { sessionStorage.removeItem("js_online_room"); } catch (x) {} })
    .then(function () { joining = false; btn.disabled = false; btn.textContent = "Entrar"; $("join-hint").textContent = ""; });
}
function autoJoin() {
  var p = new URLSearchParams(location.search).get("sala"), saved = null;
  try { saved = sessionStorage.getItem("js_online_room"); } catch (e) {}
  var code = (p || pendingCode || saved || "").toUpperCase(), ok = /^[A-HJ-NP-Z2-9]{5}$/.test(code);
  if (p) history.replaceState(null, "", location.pathname);
  if (ok && !room && !isLogged() && (p || pendingCode)) { pendingCode = code; askLogin("Te invitaron a la sala " + code + ": entrá con tu usuario y te metemos directo."); return; }
  if (ok && !room && isLogged()) { var fresh = !!(p || pendingCode); pendingCode = null; $("join-code").value = code; joinCode(code, !fresh); }
}

/* ───────── Sala ───────── */
function setRoom(r) {
  room = r; var c = byId(r.juego); $("v-game").classList.toggle("is-local", !!r.local);
  r.on("players", function () { renderLobby(); if (game) renderBar(); });
  r.on("chat", onChat);
  r.on("closed", function (why) { cleanup(); toast(why || "La sala se cerró"); });
  r.on("warn", function (m) { toast(m); });
  r.on("status", function (s, why) { if (s === "relay") { $("join-hint").textContent = "La conexión directa no anduvo: probando la conexión alternativa… (unos segundos más)"; return; } $("banner").classList.toggle("on-hidden", s === "ok"); if (s !== "ok") $("banner").textContent = "Reconectando con el host… " + (why || ""); else toast("¡Reconectado!"); });
  r.on("start", function (opts, seats, rejoin) { startGame(opts, seats, rejoin); });
  r.on("end", function () { stopGame(); if (r.local) { if (!r._rem) leaveRoom(); return; } enterLobby(); });
  r.on("msg", function (d) { if (d && d.k === "chatno") { toast(d.why); return; } if (!view) { (queue = queue || []).push(d); return; } if (view.recv) { try { view.recv(d); } catch (e) { console.error("[view]", e); } } });
  r.on("leave", function (u) { toast("@" + u + " se desconectó"); if (host && host.onLeave) host.onLeave(u); });
  r.on("rejoin", function (u) { toast("@" + u + " volvió"); if (host && host.onRejoin) host.onRejoin(u); });
  r.on("join", function (u) { if (r.state === "lobby" && u !== me) { sfx("turn"); logSys("@" + u + " entró a la sala"); } });
  if (r.isHost) r.onHostMsg = function (from, d) { if (host && host.onMsg) host.onMsg(from, d); };
  $("log").innerHTML = ""; $("glog").innerHTML = ""; r.on("chatno", function (why) { toast(why); }); renderLobby();
}
function cleanup() {
  stopGame(); if (room) { try { room.leave(); } catch (e) {} } room = null;
  try { sessionStorage.removeItem("js_online_room"); } catch (e) {}
  $("banner").classList.add("on-hidden"); show("home");
}
/* si te vas a la mitad de un partido del torneo, cuenta como perdido (una vida menos) */
function torneoAbandono() {
  if (torneoJugando == null) return; var k = torneoJugando, t = tEstado(); torneoJugando = null;
  if (k !== t.i || t.vidas <= 0) return; t.vidas = Math.max(0, t.vidas - 1); tGuardar(t);
  toast(t.vidas > 0 ? "💔 Abandonaste el partido del torneo: perdiste una vida (te quedan " + t.vidas + ")." : "💔 Abandonaste y te quedaste sin vidas: el torneo termina acá.");
}
function leaveRoom() { torneoAbandono(); setPaused(false, true); $("bar-pause").classList.add("on-hidden"); var r = room; room = null; if (r) { try { r.leave(); } catch (e) {} } stopGame(); try { sessionStorage.removeItem("js_online_room"); } catch (e) {} $("banner").classList.add("on-hidden"); show("home"); setTimeout(loadRooms, 300); }

/* ───────── Lobby ───────── */
function optSummary(r) {
  var c = byId(r.juego), parts = [];
  if (!c) return "";
  var o = r.isHost ? r.gopts : r.opts;
  if (!o) return c.name;
  c.options.concat(c.onlineOptions || []).forEach(function (op) { var t = optText(op, o[op.id]); if (t) parts.push(t); });
  return parts.join(" · ");
}
/* ───────── Contra la compu ───────── */
var BOTNAMES = ["compu", "compu2", "compu3", "compu4", "compu5"];
function openLocal(c) { openPlay(c, "off"); }
/* ───────── Minijuegos para jugar solo ───────── */
function soloBest(key, val, low) {
  var k = "so_best_" + key, cur = null; try { cur = localStorage.getItem(k); } catch (e) {} cur = cur == null ? null : +cur;
  if (val != null && (cur == null || (low ? val < cur : val > cur))) { cur = val; try { localStorage.setItem(k, String(val)); } catch (e) {} }
  return cur == null ? (low ? "–" : 0) : cur;
}
function soloStore(key, val) {
  var k = "so_" + key;
  if (arguments.length > 1) { try { localStorage.setItem(k, JSON.stringify(val)); } catch (e) {} return val; }
  try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; }
}
function openSolo(c) {
  if (!isLogged()) { askLogin("Para jugar " + c.name + " necesitás entrar con tu usuario."); return; }
  if (room) leaveRoom();
  var r = { local: true, solo: true, juego: c.id, code: "", me: Net.creds().un, players: [], leave: function () {}, on: function () {} };
  room = r; game = c; $("v-game").classList.add("is-local"); show("game");
  $("bar-title").textContent = c.name; $("bar-code").textContent = c.casino ? "casino" : "solo"; $("bar-players").textContent = ""; $("bar-pause").classList.remove("on-hidden");
  var V = "?v=" + ONV(), base = loadDeps(c.casino && !c.deps ? { deps: ["online/casino/base.js"] } : c);
  var ready = base.then(function () { return Impl[c.id] ? null : loadScript(c.file + V); });
  ready.then(function () {
    if (room !== r) return; var G = Impl[c.id]; if (!G || !G.Solo) throw new Error("no disponible");
    view = new G.Solo($("on-gameroot"), { el: el, sfx: function (n) { sfx(n); if (n === "win" && !c.casino) { var gr = $("on-gameroot"); setTimeout(function () { confetti(gr); }, 250); } }, toast: toast, best: soloBest, store: soloStore, me: r.me, casino: function (action, data) { return Net.api(action, data); } });
    maybeHowto(c);
  }).catch(function () { toast("No se pudo cargar el juego. Revisá la conexión."); leaveRoom(); });
}
function enterLobby() { show("lobby"); renderLobby(); var c = room && byId(room.juego); if (c) maybeHowto(c); }
function renderLobby() {
  if (!room) return; var r = room, c = byId(r.juego); if (!c) return;
  $("lb-title").textContent = c.name; $("lb-sub").textContent = optSummary(r) + (r.isHost ? (r.pub ? " · Sala pública: aparece en Salas abiertas" : " · Sala privada: solo con el código") : "");
  $("lb-code").textContent = r.code;
  var ul = $("lb-players"); ul.innerHTML = "";
  var o = r.isHost ? r.gopts : r.opts, teams = o && c.teams && c.teams(o);
  for (var i = 0; i < r.max; i++) {
    var p = r.players[i], li = el("li", "on-pl" + (p ? "" : " empty"));
    if (p) {
      li.appendChild(avatar(p.u, !p.on));
      var nm = el("div", "nm"); nm.appendChild(document.createTextNode("@" + p.u));
      if (i === 0) { var cr = el("span", "on-crown"); cr.title = "Host"; cr.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 18l-1-10 5.5 4L12 5l4.5 7L22 8l-1 10z" fill="#f59e0b" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/></svg>'; nm.appendChild(cr); }
      nm.appendChild(el("small", null, (i === 0 ? "Host" : "Jugador") + (p.u === me ? " · vos" : "") + (p.on ? "" : " · desconectado")));
      li.appendChild(nm);
      if (teams) li.appendChild(el("span", "on-team t" + (i % 2), "Equipo " + (i % 2 + 1)));
      if (r.isHost && i > 0) {
        var ctl = el("div", "ctl"), up = el("button", null, "↑"), dn = el("button", null, "↓"), kk = el("button", null, "✕");
        up.type = dn.type = kk.type = "button"; up.title = "Subir"; dn.title = "Bajar"; kk.title = "Sacar de la sala";
        up.setAttribute("aria-label", "Subir a " + p.u); dn.setAttribute("aria-label", "Bajar a " + p.u); kk.setAttribute("aria-label", "Sacar a " + p.u);
        up.disabled = i <= 1; dn.disabled = i >= r.players.length - 1;
        (function (u) { up.onclick = function () { r.reorder(u, -1); }; dn.onclick = function () { r.reorder(u, 1); }; kk.onclick = function () { r.kick(u); }; })(p.u);
        ctl.appendChild(up); ctl.appendChild(dn); ctl.appendChild(kk); li.appendChild(ctl);
      }
    } else { var ph = el("span", "on-av off", "?"); ph.setAttribute("aria-hidden", "true"); li.appendChild(ph); var n2 = el("div", "nm"); n2.appendChild(document.createTextNode("Esperando jugador…")); li.appendChild(n2); }
    ul.appendChild(li);
  }
  var pjBox = $("lb-pj"); if (!pjBox) { pjBox = el("div", "on-lbpj"); pjBox.id = "lb-pj"; ul.parentNode.insertBefore(pjBox, ul.nextSibling); }
  if (c.pj && window.Personajes) { if (pjBox.dataset.g !== r.code) { pjBox.innerHTML = ""; pjBox.dataset.g = r.code; Personajes.picker(pjBox, me); } pjBox.hidden = false; } else { pjBox.hidden = true; pjBox.dataset.g = ""; }
  var st = $("lb-start"), wait = $("lb-wait");
  if (r.isHost) {
    var need = Math.max(r.gmin || 2, 2) - r.players.length, ok = r.players.length >= (r.gmin || 2) && r.players.every(function (p) { return p.on; });
    st.classList.remove("on-hidden"); st.disabled = !ok; st.textContent = ok ? "Empezar partida" : (need > 0 ? "Faltan " + need + " jugador" + (need > 1 ? "es" : "") : "Esperando conexión…");
    wait.textContent = ok ? "" : "Compartí el código o el link con tus amigos.";
  } else { st.classList.add("on-hidden"); wait.textContent = "Esperando a que @" + r.hostUser + " empiece la partida…"; }
}
function logLine(node) {
  [$("log"), $("glog")].forEach(function (l, k) { l.appendChild(k ? node.cloneNode(true) : node); while (l.children.length > 300) l.firstChild.remove(); l.scrollTop = l.scrollHeight; });
  if (game && !gchatOpen) { unread++; var bd = $("gchat-badge"); bd.textContent = unread > 9 ? "9+" : String(unread); bd.classList.remove("on-hidden"); }
}
function logSys(t) { logLine(el("div", "on-msg sys", t)); }
function onChat(u, m) {
  var d = el("div", "on-msg"), b = el("b", null, "@" + u); d.appendChild(b); d.appendChild(document.createTextNode(": " + m)); logLine(d);
  if (game && (!gchatOpen || (room && room.local))) { var bub = el("div", "on-bubble"); var b2 = el("b", null, "@" + u + " "); bub.appendChild(b2); bub.appendChild(document.createTextNode(m)); var bx = $("bubbles"); bx.appendChild(bub); while (bx.children.length > 4) bx.firstChild.remove(); setTimeout(function () { bub.remove(); }, 3700); sfx("tick"); }
}

/* ───────── Partida ───────── */
function ONV() { return window.ONLINE_V || "25"; }
var depLoaded = {};
function loadDeps(c) {                                // scripts compartidos que necesita un juego (se cargan una sola vez y en orden)
  var p = Promise.resolve();
  (c.deps || []).forEach(function (d) { p = p.then(function () { if (!depLoaded[d]) depLoaded[d] = loadScript(d + "?v=" + ONV()); return depLoaded[d]; }); });
  return p;
}
function loadScript(src) {
  return new Promise(function (res, rej) {
    var s = el("script"); s.src = src; s.async = true; s.onload = res; s.onerror = function () { rej(new Error("No se pudo cargar el juego")); }; document.head.appendChild(s);
  });
}
function startGame(opts, seats, rejoin) {
  if (!room) return; if ((game || starting) && rejoin) return; if (starting) return;
  var r = room, c = byId(r.juego); starting = true; queue = queue || [];
  var ready = loadDeps(c).then(function () { return Impl[c.id] ? null : loadScript(c.file + "?v=" + ONV()); });
  ready.then(function () {
    if (room !== r) return; var G = Impl[c.id];
    if (!G) throw new Error("Juego no disponible");
    game = c; show("game"); $("on-gameroot").innerHTML = ""; renderBar();
    var hostApi = {
      seats: seats.slice(), opts: opts, me: r.me || me, code: r.code, juego: c.id, server: function (action, data) { return Net.api(action, data); },
      send: function (u, d, unrel) { return r.sendTo(u, d, unrel); },
      all: function (d, unrel) { r.broadcast(d, unrel); },
      online: function (u) { var p = r.players.filter(function (x) { return x.u === u; })[0]; return !!(p && p.on); },
      timer: function (fn, ms) { var f = function () { if (room === r && host) fn(); }; return r.local ? r._later(f, ms) : setTimeout(f, ms); },
      interval: function (fn, ms) { var it = { fn: function () { if (room === r && host && !paused) fn(); }, ms: ms }; it.id = setInterval(it.fn, ms); hostTimers.push(it); return it; },
      chatGate: function (fn) { r.chatGate = fn || null; }
    };
    var viewApi = {
      me: r.me || me, seats: seats.slice(), opts: opts, isHost: r.isHost, room: r, juego: c.id, server: function (action, data) { return Net.api(action, data); },
      act: function (d, unrel) { return r.send(d, unrel); },
      sfx: sfx, toast: toast, avatar: avatar, el: el, colorOf: colorOf, rm: RM,
      toLobby: function () { if (r.isHost) r.endGame(); },
      rematch: function () { if (r.isHost) { r._rem = true; r.endGame(); r._rem = false; setTimeout(function () { if (room === r) r.startGame(r.gopts); }, 50); } },
      sys: function (t) { logLine(el("div", "on-msg game", t)); },
      chatLock: function (why) { setChatLock(why); }
    };
    if (r.isHost) host = new G.Host(hostApi);
    view = new G.View($("on-gameroot"), viewApi); starting = false;
    var q = queue || []; queue = null; q.forEach(function (d) { try { view.recv(d); } catch (e) { console.error("[view]", e); } });
    if (r.local && G.Bot) r.players.forEach(function (p) { if (!p.bot) return;   // rivales de la compu
      r.bots[p.u] = new G.Bot({ me: p.u, seats: seats.slice(), opts: opts, act: function (d, ms) { r.botAct(p.u, d, ms == null ? 650 + Math.random() * 750 : ms, G.esperaVoz); }, say: function (m) { if (r.botSay) r.botSay(p.u, m); } }); });
    if (r.isHost) host.start();

  }).catch(function (e) { starting = false; queue = null; toast(e.message); leaveRoom(); });
}
var hostTimers = [], gchatOpen = true, unread = 0;
function setChatLock(why) {
  var i = $("gchat-in"), f = $("gchat-form"), lk = $("gchat-lock");
  i.disabled = !!why; f.querySelector("button").disabled = !!why; [].forEach.call(document.querySelectorAll(".on-qchips button"), function (b) { b.disabled = !!why; }); lk.textContent = why || ""; lk.classList.toggle("on-hidden", !why);
}
function stopGame() {
  if (view && view.destroy) { try { view.destroy(); } catch (e) {} }
  hostTimers.forEach(function (it) { clearInterval(it.id); }); hostTimers = []; setPaused(false, true); if (room) room.chatGate = null; setChatLock(null);
  view = null; host = null; game = null; queue = null; starting = false; $("on-gameroot").innerHTML = ""; $("bubbles").innerHTML = "";
}
function renderBar() {
  $("bar-pause").classList.toggle("on-hidden", !canPause());
  if (!room || !game) return;
  $("bar-title").textContent = game.name; $("bar-code").textContent = room.local ? "vs compu" : room.code;
  $("bar-players").textContent = room.players.map(function (p) { return "@" + p.u + (p.on ? "" : " (off)"); }).join(" · "); nombrarTodo();
}

/* ───────── Pausa (solo juegos offline: contra la compu, minijuegos y casino solo) ───────── */
var paused = false;
function canPause() { return !!(room && room.local && (game || room.solo)); }
function setPaused(on, silent) {
  on = !!on && canPause(); if (on === paused) return; paused = on;
  if (room && room.pause) { if (on) room.pause(); else room.resume(); }
  if (host && host.onPause) { try { host.onPause(on); } catch (e) {} }
  if (view) { try { if (on && view.pause) view.pause(); else if (!on && view.resume) view.resume(); } catch (e) { console.error("[pausa]", e); } }
  if (!on && host && host.last != null) host.last = (root.performance && performance.now) ? performance.now() : Date.now();   // que la física no "salte" al volver
  $("pause-ov").classList.toggle("on-hidden", !on); $("bar-pause").textContent = on ? "▶ Seguir" : "⏸ Pausa"; $("bar-pause").setAttribute("aria-pressed", String(on));
  if (on) { $("pause-go").focus(); if (!silent) sfx("click"); } else if (!silent) sfx("tick");
}
var root = window;
/* ───────── Chat rápido ───────── */
var QUICK = ["¡Buena!", "GG", "Uy…", "¡Dale!", "Jajaja", "¡Qué suerte!", "Pará, pará…", "Revancha?"];
function buildQuick() {
  var pop = $("quick-pop"); pop.innerHTML = "";
  QUICK.forEach(function (q) { var b = el("button", null, q); b.type = "button"; b.onclick = function () { if (room) room.say(q); closeQuick(); }; pop.appendChild(b); });
  var chips = el("div", "on-qchips"); chips.setAttribute("aria-label", "Frases rápidas");
  QUICK.forEach(function (q) { var b = el("button", null, q); b.type = "button"; b.onclick = function () { if (room && !$("gchat-in").disabled) room.say(q); }; chips.appendChild(b); });
  $("gchat-body").insertBefore(chips, $("gchat-lock"));
}
function closeQuick() { $("quick-pop").classList.add("on-hidden"); $("quick-fab").setAttribute("aria-expanded", "false"); }

/* ───────── Arranque ───────── */
/* papelitos cuando ganás (en cualquier juego): se dispara al aparecer el cartel de fin si dice que ganaste */
function confetti(host) {
  try { if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
  var cv = el("canvas", "gm-confetti"), r = host.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return;
  cv.width = r.width * dpr; cv.height = r.height * dpr; host.appendChild(cv); var g = cv.getContext("2d"), P = [], cols = ["#f472b6", "#facc15", "#38bdf8", "#4ade80", "#fb923c", "#a78bfa"], t0 = performance.now();
  for (var i = 0; i < 140; i++) P.push({ x: r.width * (0.2 + Math.random() * 0.6), y: r.height * 0.35, vx: (Math.random() - 0.5) * 9, vy: -4 - Math.random() * 9, s: 5 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length] });
  (function f(now) { var k = (now - t0) / 1000; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
    P.forEach(function (p) { p.vy += 0.22; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = Math.max(0, 1 - Math.max(0, k - 2) / 1); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); });
    if (k < 3 && cv.isConnected) requestAnimationFrame(f); else cv.remove(); })(t0);
}
/* ───────── Torneo contra la compu: varios juegos, un personaje por partido, hasta el jefe final ───────── */
var TORNEO = [
  { juego: "cuatro", rival: "tito", opts: { serie: 1, dif: "normal" }, txt: "Tito no se va nunca: ganale un 4 en línea." },
  { juego: "naval", rival: "lu", opts: { racha: 0, dif: "normal" }, txt: "Lucho jura que sus barcos están en otro lado. Hundilos." },
  { juego: "cabezazo", rival: "facu", opts: { tiempo: 90, empate: "oro", dif: "normal", cmodo: 2 }, txt: "Facu se agranda con la pelota. Callalo a cabezazos." },
  { juego: "futbol", rival: "mecha", opts: { tiempo: 0, goles: 3, empate: "oro", power: false, comba: false, mates: 0, rivals: 1, dif: "normal" }, txt: "Mecha va siempre para adelante. El primero a 3 goles gana." },
  { juego: "escoba", rival: "chola", opts: { puntos: 15, dif: "dificil" }, txt: "La abuela Chola barre la mesa con cara de santa." },
  { juego: "truco", rival: "cacho", opts: { modo: 2, puntos: 15, flor: 0, dif: "dificil" }, txt: "FINAL: Cacho se cartea. Ganale igual.", final: true }
];
var TKEY = "js_torneo1", torneoJugando = null;
function tEstado() { var t = null; try { t = JSON.parse(localStorage.getItem(TKEY) || "null"); } catch (e) {} return t && t.v === 1 ? t : { v: 1, i: 0, vidas: 3, res: [], camp: (t && t.camp) || 0, dif: (t && t.dif) || "normal" }; }
function tGuardar(t) { try { localStorage.setItem(TKEY, JSON.stringify(t)); } catch (e) {} }
function pjCara(id, size) { var P = window.Personajes; return P ? P.svg(id, { size: size || 44 }) : ""; }
function startLocal(c, opts) {
  var n = c.bots ? c.bots(opts) : c.players(opts)[0] - 1; if (room) leaveRoom();
  var bn = BOTNAMES.slice(0, Math.max(1, n)); if (c.hostBots) opts.cpu = bn;
  var r = new Net.LocalRoom(c.id, opts, bn); setRoom(r); r.startGame(opts);
}
function openTorneo() {
  if (!isLogged()) { askLogin("Para jugar el torneo tenés que iniciar sesión."); return; }
  var t = tEstado(), P = window.Personajes;
  modal(function (box, close) {
    box.classList.add("on-torneo-m"); box.setAttribute("aria-label", "Torneo contra la compu");
    box.appendChild(el("h3", null, "🏆 Torneo de la casa"));
    var sub = el("p", "sub", "Seis partidos contra los personajes, cada uno en un juego distinto. Tenés 3 vidas: si perdés un partido, lo volvés a jugar."); box.appendChild(sub);
    var vid = el("div", "on-t-vidas"); vid.setAttribute("aria-label", "Vidas: " + t.vidas); for (var v = 0; v < 3; v++) vid.appendChild(el("span", v < t.vidas ? "on" : "", v < t.vidas ? "❤️" : "🖤")); if (t.camp) vid.appendChild(el("em", null, "Campeón " + t.camp + (t.camp > 1 ? " veces" : " vez"))); box.appendChild(vid);
    // dificultad del torneo: se elige al empezar (todas las compus del torneo juegan así)
    var DIFS = [["facil", "Fácil"], ["normal", "Normal"], ["dificil", "Difícil"]], dr = el("div", "on-t-dif"), seg = el("div", "on-seg"), enCurso = t.i > 0 && t.i < TORNEO.length && t.vidas > 0;
    dr.appendChild(el("span", null, "Dificultad"));
    DIFS.forEach(function (d) { var b = el("button", null, d[1]); b.type = "button"; b.setAttribute("aria-pressed", String((t.dif || "normal") === d[0])); b.disabled = enCurso && (t.dif || "normal") !== d[0];
      b.onclick = function () { var n = tEstado(); n.dif = d[0]; tGuardar(n); close(); openTorneo(); }; seg.appendChild(b); });
    dr.appendChild(seg); if (enCurso) dr.appendChild(el("small", null, "Para cambiarla, empezá de nuevo el torneo")); box.appendChild(dr);
    var ol = el("ol", "on-t-lista");
    TORNEO.forEach(function (x, k) {
      var c = byId(x.juego), pj = P && P.get(x.rival), li = el("li", "on-t-p" + (k < t.i ? " ok" : k === t.i ? " cur" : "") + (x.final ? " fin" : ""));
      var cara = el("span", "on-t-cara"); cara.innerHTML = pjCara(x.rival); li.appendChild(cara);
      var tx = el("div", "on-t-tx"); tx.appendChild(el("b", null, (x.final ? "Final · " : k + 1 + ". ") + (c ? c.name : x.juego) + " contra " + (pj ? pj.nombre : x.rival))); tx.appendChild(el("small", null, x.txt)); li.appendChild(tx);
      li.appendChild(el("span", "on-t-st", k < t.i ? "✓" : k === t.i ? "▶" : "🔒")); ol.appendChild(li);
    });
    box.appendChild(ol);
    var row = el("div", "row"), again = el("button", "on-btn ghost", "Empezar de nuevo"), go = el("button", "on-btn green"); again.type = go.type = "button";
    if (t.i >= TORNEO.length) { go.textContent = "Jugar otro torneo"; go.onclick = function () { var n = tEstado(); tGuardar({ v: 1, i: 0, vidas: 3, res: [], camp: n.camp, dif: n.dif }); close(); openTorneo(); }; }
    else if (t.vidas <= 0) { sub.textContent = "Te quedaste sin vidas. ¡A empezar de nuevo!"; go.textContent = "Empezar de nuevo"; go.onclick = function () { tGuardar({ v: 1, i: 0, vidas: 3, res: [], camp: t.camp, dif: t.dif }); close(); openTorneo(); }; }
    else { var X = TORNEO[t.i], C = byId(X.juego); go.textContent = "Jugar: " + (C ? C.name : X.juego); go.onclick = function () { close(); jugarTorneo(t.i); }; }
    again.onclick = function () { tGuardar({ v: 1, i: 0, vidas: 3, res: [], camp: t.camp, dif: t.dif }); close(); openTorneo(); };
    if (t.i > 0 && t.i < TORNEO.length) row.appendChild(again);
    var no = el("button", "on-btn ghost", "Cerrar"); no.type = "button"; no.onclick = close; row.appendChild(no); row.appendChild(go); box.appendChild(row);
  });
}
function jugarTorneo(k) {
  var X = TORNEO[k], c = byId(X.juego), t = tEstado(); if (!c || t.vidas <= 0 || k !== t.i) { openTorneo(); return; }
  var opts = defaults(c); (c.botOptions || []).forEach(function (o) { opts[o.id] = o.def; }); for (var key in X.opts) opts[key] = X.opts[key]; opts.rival = X.rival;
  opts.dif = t.dif || "normal";                                        // la dificultad que eligió para el torneo
  torneoJugando = null; startLocal(c, opts); torneoJugando = k; nombrarTodo(); setTimeout(nombrarTodo, 600);   // se marca después de arrancar, así no cuenta como abandono del partido anterior
  var P = window.Personajes, pj = P && P.get(X.rival); toast((X.final ? "🏆 Final del torneo: " : "Torneo · partido " + (k + 1) + ": ") + c.name + " contra " + (pj ? pj.nombre : X.rival) + " · " + corazones(tEstado().vidas));
  if (window.Locutor) Locutor.decir(X.final ? "tor_final" : k === 0 ? "tor_inicio" : "tor_partido", 2);   // el relator presenta el partido
}
/* el cartel de fin de partido dice si ganaste: se anota en el torneo y aparece el botón para volver */
function corazones(n) { var s = ""; for (var i = 0; i < 3; i++) s += i < n ? "❤️" : "🖤"; return s; }
function torneoFin(ov, res) {
  if (torneoJugando == null) return; var k = torneoJugando, t = tEstado(); torneoJugando = null; if (k !== t.i || t.vidas <= 0) return;
  var gano = res === "gano", box = ov.querySelector(".box, .g-over-b") || ov, msg = el("p", "on-t-res");
  if (gano) { t.res[k] = 1; t.i++; if (t.i >= TORNEO.length) { t.camp = (t.camp || 0) + 1; msg.textContent = "🏆 ¡CAMPEÓN DEL TORNEO!"; } else msg.textContent = "✓ ¡Pasaste al siguiente partido del torneo! " + corazones(t.vidas); }
  else if (res === "empate") msg.textContent = "🤝 Empate: no perdés vida, pero hay que volver a jugarlo. " + corazones(t.vidas);
  else { t.vidas = Math.max(0, t.vidas - 1); msg.textContent = t.vidas > 0 ? "💔 Perdiste una vida en el torneo. Te quedan " + t.vidas + " " + corazones(t.vidas) : "💔 Te quedaste sin vidas: el torneo termina acá. " + corazones(0); }
  tGuardar(t);
  // el relator canta el resultado y después el rival dice lo suyo (con su voz)
  if (window.Locutor && res !== "empate") Locutor.decir(gano ? (t.i >= TORNEO.length ? "tor_campeon" : "tor_pasa") : (t.vidas > 0 ? "tor_vida" : "tor_fuera"), 3);
  var P = window.Personajes, riv = TORNEO[k].rival; if (P && P.get(riv)) setTimeout(function () { var f = P.frase(riv, gano ? "lose" : "win"); if (f) P.hablar(riv, f); }, 3600);
  var b = el("button", "on-btn gold", "🏆 Volver al torneo"); b.type = "button"; b.onclick = function () { leaveRoom(); show("home"); openTorneo(); };
  box.appendChild(msg); box.appendChild(b); setTimeout(function () { b.focus(); }, 50);
}
/* en el torneo, donde diría "@compu" aparece el nombre del personaje rival */
function torneoRival() { if (torneoJugando == null) return null; var P = window.Personajes, X = TORNEO[torneoJugando], pj = X && P && P.get(X.rival); return pj ? pj.nombre : null; }
function nombrarRival(rootEl) {
  var nm = torneoRival(); if (!nm || !rootEl) return;
  var w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null), n, re = /@compu\d*\b/g;
  while ((n = w.nextNode())) { var v = n.nodeValue; if (v.indexOf("compu") < 0) continue; var nv = v.replace(re, nm); if (/^\s*compu\d*\s*$/.test(nv)) nv = nv.replace(/compu\d*/, nm); if (nv !== v) n.nodeValue = nv; }
  [].forEach.call(rootEl.querySelectorAll ? rootEl.querySelectorAll("[aria-label*='compu'],[title*='compu']") : [], function (e) { ["aria-label", "title"].forEach(function (a) { var v = e.getAttribute(a); if (v && /@compu/.test(v)) e.setAttribute(a, v.replace(re, nm)); }); });
}
/* para los juegos que dibujan los nombres en el canvas: "@usuario" o, en el torneo, el nombre del personaje */
window.nombreVisible = function (u) { var nm = torneoRival(); return nm && /^compu\d*$/.test(String(u || "")) ? nm : "@" + u; };
var nombrarPend = false;
function nombrarTodo() { if (nombrarPend || torneoJugando == null) return; nombrarPend = true; setTimeout(function () { nombrarPend = false; ["on-gameroot", "bar-players", "bubbles"].forEach(function (id) { nombrarRival($(id)); }); }, 0); }
function watchWins() {
  var root = $("on-gameroot"); if (!root || !window.MutationObserver) return;
  new MutationObserver(function () { nombrarTodo(); }).observe(root, { childList: true, subtree: true, characterData: true });
  new MutationObserver(function (ms) { ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType !== 1) return; var ov = n.classList && n.classList.contains("g-over") ? n : n.querySelector && n.querySelector(".g-over"); if (!ov) return;
    var h = ov.querySelector("h3"), ht = h ? h.textContent : "", gano = !!(/gan(aste|amos|aron)|¡ganaron vos|primero/i.test(ht) && !/^gan[oó] /i.test(ht)); if (gano) confetti(ov);
    var res = gano ? "gano" : /empate/i.test(ht) ? "empate" : "perdio";
    if (torneoJugando != null && room && room.local) torneoFin(ov, res); }); }); }).observe(root, { childList: true, subtree: true });
}
function init() {
  watchWins();
  var th = (function () { try { return localStorage.getItem("theme") || "light"; } catch (e) { return "light"; } })();
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); $("header-theme-btn").textContent = t === "dark" ? "☀️" : "🌙"; }
  applyTheme(th);
  $("header-theme-btn").onclick = function () { th = th === "light" ? "dark" : "light"; try { localStorage.setItem("theme", th); } catch (e) {} applyTheme(th); };
  renderGate(); buildFilters(); renderGrid(); buildQuick(); loadRooms(); roomsLoop();
  var tb = $("torneo-btn"); if (tb) { tb.onclick = openTorneo; var tc = tb.querySelector(".on-tor-caras"); if (tc && window.Personajes) tc.innerHTML = TORNEO.map(function (x) { return '<span>' + pjCara(x.rival, 34) + '</span>'; }).join(""); }
  $("rooms-refresh").onclick = function () { loadRooms(true); };
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !$("v-home").classList.contains("on-hidden")) loadRooms(); });
  var qT = null; $("q").addEventListener("input", function () { var v = this.value; clearTimeout(qT); qT = setTimeout(function () { F.q = v.trim().slice(0, 40); renderGrid(); }, 120); });
  $("f-jug").addEventListener("change", function () { F.jug = this.value; saveF(); renderGrid(); });
  $("f-reset").onclick = $("f-clear").onclick = function () { F = { q: "", modo: "", cat: "", jug: "" }; $("q").value = ""; saveF(); buildFilters(); renderGrid(); };
  $("lg-form").addEventListener("submit", doLogin);
  $("join-form").addEventListener("submit", function (e) { e.preventDefault(); joinCode($("join-code").value); });
  $("join-code").addEventListener("input", function () { var v = this.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5); this.value = v; });
  $("lb-copy").onclick = function () { copyText(room.code).then(function (ok) { toast(ok ? "Código copiado" : "Copialo a mano: " + room.code); }); };
  $("lb-link").onclick = function () { var u = location.origin + location.pathname + "?sala=" + room.code; copyText(u).then(function (ok) { toast(ok ? "Link copiado" : u); }); };
  $("lb-start").onclick = function () { if (room && room.isHost) { sfx("turn"); room.startGame(room.gopts); } };
  $("lb-leave").onclick = leaveRoom;
  $("lb-howto").onclick = function () { if (room) howto(byId(room.juego)); };
  $("bar-howto").onclick = function () { if (game) howto(game); };
  $("bar-pause").onclick = function () { setPaused(!paused); };
  $("pause-go").onclick = function () { setPaused(false); };
  $("pause-how").onclick = function () { if (game) howto(game); };
  $("pause-exit").onclick = function () { setPaused(false, true); $("bar-leave").click(); };
  document.addEventListener("keydown", function (e) {
    if (!canPause() || $("v-game").classList.contains("on-hidden") || document.querySelector(".on-modal")) return;
    var tg = e.target, typing = tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable);
    if ((e.key === "p" || e.key === "P") && !typing && game && game.rt || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setPaused(!paused); return; }
    if (paused && !(["Tab", "Enter", " "].indexOf(e.key) > -1 && $("pause-ov").contains(document.activeElement))) { e.stopPropagation(); if (e.key !== "Tab") e.preventDefault(); }   // en pausa, el juego no recibe teclas
  }, true);
  document.addEventListener("visibilitychange", function () { if (document.hidden && canPause() && !paused && game && game.rt) setPaused(true, true); });   // si cambiás de pestaña en un juego en tiempo real, se pausa solo
  $("gchat-form").addEventListener("submit", function (e) { e.preventDefault(); var i = $("gchat-in"); if (room && i.value.trim() && !i.disabled) { room.say(i.value); i.value = ""; } });
  var mq = window.matchMedia("(max-width: 999px)");
  var setOpen = function (open) { gchatOpen = open; $("g-chat").classList.toggle("closed", !open); $("gchat-toggle").setAttribute("aria-expanded", String(open)); if (open) { unread = 0; $("gchat-badge").classList.add("on-hidden"); var g = $("glog"); g.scrollTop = g.scrollHeight; } };
  $("gchat-toggle").onclick = function () { setOpen(!gchatOpen); };
  setOpen(!mq.matches || window.innerWidth > 640);
  $("bar-leave").onclick = function () {
    modal(function (box, close) {
      box.setAttribute("aria-label", "Salir de la partida"); box.appendChild(el("h3", null, "¿Salir de la partida?"));
      box.appendChild(el("p", "sub", room && room.solo && game && game.casino ? (game.practice ? "Se termina la partida de práctica." : "Tus fichas quedan guardadas. Si dejaste una mano abierta, la retomás cuando vuelvas.") : room && room.solo ? "Volvés al catálogo (tu récord queda guardado en este navegador)." : room && room.local && torneoJugando != null ? "Es un partido del torneo: si te vas ahora, perdés una vida." : room && room.local ? "Se termina la partida contra la compu." : room && room.isHost ? "Sos el host: si salís, la sala se cierra para todos." : "Podés volver a entrar con el mismo código mientras la sala siga abierta."));
      var row = el("div", "row"), no = el("button", "on-btn ghost", "Quedarme"), ok = el("button", "on-btn red", "Salir"); no.type = ok.type = "button";
      no.onclick = close; ok.onclick = function () { close(); leaveRoom(); }; row.appendChild(no); row.appendChild(ok); box.appendChild(row);
    });
  };
  $("bar-mute").onclick = function () { muted = !muted; try { localStorage.setItem("on_mute", muted ? "1" : "0"); } catch (e) {} $("bar-mute").textContent = muted ? "🔇" : "🔊"; $("bar-mute").setAttribute("aria-label", muted ? "Activar sonido" : "Silenciar"); };
  $("bar-mute").textContent = muted ? "🔇" : "🔊";
  $("chat-form").addEventListener("submit", function (e) { e.preventDefault(); var i = $("chat-in"); if (room && i.value.trim()) { room.say(i.value); i.value = ""; } });
  $("quick-fab").onclick = function () { var p = $("quick-pop"), open = p.classList.toggle("on-hidden") === false; $("quick-fab").setAttribute("aria-expanded", String(open)); };
  window.addEventListener("pagehide", function () { if (room) { try { room.leave(); } catch (e) {} } });
  autoJoin();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
