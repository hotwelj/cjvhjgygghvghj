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
  $("home-login").classList.toggle("on-hidden", logged); $("home-main").classList.toggle("on-hidden", !logged);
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
      if (d.ok) { try { sessionStorage.setItem(["js", "_u", "serna", "me"].join(""), d.username); sessionStorage.setItem(["js", "_ses", "sion", "_tok", "en"].join(""), d.sessionToken); } catch (x) {} renderGate(); autoJoin(); }
      else err.textContent = d.error || "No se pudo iniciar sesión.";
    })
    .catch(function () { err.textContent = "Error de conexión. Probá de nuevo."; })
    .then(function () { b.disabled = false; b.textContent = "Entrar"; });
}

/* ───────── Inicio: tarjetas ───────── */
function renderGrid() {
  var g = $("grid"); g.innerHTML = "";
  CAT.forEach(function (c, i) {
    var card = el("article", "on-card" + (c.ready ? "" : " is-soon")); card.style.setProperty("--i", i);
    var art = el("div", "on-art"); art.style.setProperty("--c1", c.c1); art.style.setProperty("--c2", c.c2); art.innerHTML = '<svg viewBox="0 0 240 118" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + c.art + "</svg>";
    if (!c.ready) art.appendChild(el("span", "on-soon", "Pronto"));
    var b = el("div", "on-card-b"); b.appendChild(el("h3", null, c.name)); b.appendChild(el("p", null, c.tagline));
    var pr = c.players(defaults(c)), mx = 0, mn = 99;
    c.options.forEach(function (o) { if (o.id === "modo") o.values.forEach(function (v) { mx = Math.max(mx, v[0]); mn = Math.min(mn, v[0]); }); });
    var tags = el("div", "on-tags");
    tags.appendChild(el("span", "on-tag", mx ? (mn + "–" + mx + " jugadores").replace(/^(\d)–\1 /, "$1 ") : (pr[0] === pr[1] ? pr[0] + " jugadores" : pr[0] + "–" + pr[1] + " jugadores")));
    b.appendChild(tags);
    var btn = el("button", "on-btn", c.ready ? "Crear sala" : "Muy pronto"); btn.type = "button"; btn.disabled = !c.ready;
    btn.setAttribute("aria-label", c.ready ? "Crear sala de " + c.name : c.name + ", muy pronto");
    btn.onclick = function () { openCreate(c); };
    var hw = el("button", "on-link", "¿Cómo se juega?"); hw.type = "button"; hw.setAttribute("aria-label", "Cómo se juega " + c.name); hw.onclick = function () { howto(c); };
    var brow = el("div", "on-cardrow"); brow.appendChild(btn); if (c.howto) brow.appendChild(hw); b.appendChild(brow); card.appendChild(art); card.appendChild(b); g.appendChild(card);
  });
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
function openCreate(c) {
  var opts = defaults(c);
  modal(function (box, close) {
    box.setAttribute("aria-label", "Crear sala de " + c.name);
    box.appendChild(el("h3", null, c.name)); box.appendChild(el("p", "sub", "Vos sos el host: la partida corre en tu navegador. Después compartís el código."));
    c.options.forEach(function (o) {
      var w = el("div", "on-opt"); w.appendChild(el("span", null, o.label)); var s = el("div", "on-seg"); s.setAttribute("role", "group"); s.setAttribute("aria-label", o.label);
      o.values.forEach(function (v) { var b = el("button", null, v[1]); b.type = "button"; b.setAttribute("aria-pressed", String(opts[o.id] === v[0])); b.onclick = function () { opts[o.id] = v[0]; [].forEach.call(s.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); SFX.click(); }; s.appendChild(b); });
      w.appendChild(s); box.appendChild(w);
    });
    var err = el("p", "on-err"); err.setAttribute("role", "alert"); box.appendChild(err);
    var row = el("div", "row"), no = el("button", "on-btn ghost", "Cancelar"), ok = el("button", "on-btn", "Crear sala"); no.type = ok.type = "button";
    no.onclick = close;
    ok.onclick = function () {
      ok.disabled = true; ok.textContent = "Creando…"; err.textContent = "";
      var pr = c.players(opts);
      Net.Room.create(c.id, pr[1]).then(function (r) { r.gopts = opts; r.opts = opts; r.gmin = pr[0]; close(); setRoom(r); enterLobby(); })
        .catch(function (e) { err.textContent = e.message; ok.disabled = false; ok.textContent = "Crear sala"; });
    };
    row.appendChild(no); row.appendChild(ok); box.appendChild(row);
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
  var code = (p || saved || "").toUpperCase();
  if (p) history.replaceState(null, "", location.pathname);
  if (code && /^[A-HJ-NP-Z2-9]{5}$/.test(code) && !room && isLogged()) { $("join-code").value = code; joinCode(code, !p); }
}

/* ───────── Sala ───────── */
function setRoom(r) {
  room = r; var c = byId(r.juego);
  r.on("players", function () { renderLobby(); if (game) renderBar(); });
  r.on("chat", onChat);
  r.on("closed", function (why) { cleanup(); toast(why || "La sala se cerró"); });
  r.on("warn", function (m) { toast(m); });
  r.on("status", function (s, why) { if (s === "relay") { $("join-hint").textContent = "La conexión directa no anduvo: probando la conexión alternativa… (unos segundos más)"; return; } $("banner").classList.toggle("on-hidden", s === "ok"); if (s !== "ok") $("banner").textContent = "Reconectando con el host… " + (why || ""); else toast("¡Reconectado!"); });
  r.on("start", function (opts, seats, rejoin) { startGame(opts, seats, rejoin); });
  r.on("end", function () { stopGame(); enterLobby(); });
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
function leaveRoom() { var r = room; room = null; if (r) { try { r.leave(); } catch (e) {} } stopGame(); try { sessionStorage.removeItem("js_online_room"); } catch (e) {} $("banner").classList.add("on-hidden"); show("home"); }

/* ───────── Lobby ───────── */
function optSummary(r) {
  var c = byId(r.juego), parts = [];
  if (!c) return "";
  var o = r.isHost ? r.gopts : r.opts;
  if (!o) return c.name;
  c.options.forEach(function (op) { op.values.forEach(function (v) { if (o[op.id] === v[0]) parts.push(v[1]); }); });
  return parts.join(" · ");
}
function enterLobby() { show("lobby"); renderLobby(); var c = room && byId(room.juego); if (c) maybeHowto(c); }
function renderLobby() {
  if (!room) return; var r = room, c = byId(r.juego); if (!c) return;
  $("lb-title").textContent = c.name; $("lb-sub").textContent = optSummary(r);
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
  if (game && !gchatOpen) { var bub = el("div", "on-bubble"); var b2 = el("b", null, "@" + u + " "); bub.appendChild(b2); bub.appendChild(document.createTextNode(m)); var bx = $("bubbles"); bx.appendChild(bub); while (bx.children.length > 4) bx.firstChild.remove(); setTimeout(function () { bub.remove(); }, 3700); sfx("tick"); }
}

/* ───────── Partida ───────── */
function loadScript(src) {
  return new Promise(function (res, rej) {
    var s = el("script"); s.src = src; s.async = true; s.onload = res; s.onerror = function () { rej(new Error("No se pudo cargar el juego")); }; document.head.appendChild(s);
  });
}
function startGame(opts, seats, rejoin) {
  if (!room) return; if ((game || starting) && rejoin) return; if (starting) return;
  var r = room, c = byId(r.juego); starting = true; queue = queue || [];
  var ready = Impl[c.id] ? Promise.resolve() : loadScript(c.file + "?v=" + (window.ONLINE_V || "4"));
  ready.then(function () {
    if (room !== r) return; var G = Impl[c.id];
    if (!G) throw new Error("Juego no disponible");
    game = c; show("game"); $("on-gameroot").innerHTML = ""; renderBar();
    var hostApi = {
      seats: seats.slice(), opts: opts, me: me,
      send: function (u, d, unrel) { return r.sendTo(u, d, unrel); },
      all: function (d, unrel) { r.broadcast(d, unrel); },
      online: function (u) { var p = r.players.filter(function (x) { return x.u === u; })[0]; return !!(p && p.on); },
      timer: function (fn, ms) { return setTimeout(function () { if (room === r && host) fn(); }, ms); },
      interval: function (fn, ms) { var id = setInterval(function () { if (room === r && host) fn(); }, ms); hostTimers.push(id); return id; },
      chatGate: function (fn) { r.chatGate = fn || null; }
    };
    var viewApi = {
      me: me, seats: seats.slice(), opts: opts, isHost: r.isHost, room: r,
      act: function (d, unrel) { return r.send(d, unrel); },
      sfx: sfx, toast: toast, avatar: avatar, el: el, colorOf: colorOf, rm: RM,
      toLobby: function () { if (r.isHost) r.endGame(); },
      rematch: function () { if (r.isHost) { r.endGame(); setTimeout(function () { r.startGame(r.gopts); }, 50); } },
      sys: function (t) { logLine(el("div", "on-msg game", t)); },
      chatLock: function (why) { setChatLock(why); }
    };
    if (r.isHost) host = new G.Host(hostApi);
    view = new G.View($("on-gameroot"), viewApi); starting = false;
    var q = queue || []; queue = null; q.forEach(function (d) { try { view.recv(d); } catch (e) { console.error("[view]", e); } });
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
  hostTimers.forEach(clearInterval); hostTimers = []; if (room) room.chatGate = null; setChatLock(null);
  view = null; host = null; game = null; queue = null; starting = false; $("on-gameroot").innerHTML = ""; $("bubbles").innerHTML = "";
}
function renderBar() {
  if (!room || !game) return;
  $("bar-title").textContent = game.name; $("bar-code").textContent = room.code;
  $("bar-players").textContent = room.players.map(function (p) { return "@" + p.u + (p.on ? "" : " (off)"); }).join(" · ");
}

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
function init() {
  var th = (function () { try { return localStorage.getItem("theme") || "light"; } catch (e) { return "light"; } })();
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); $("header-theme-btn").textContent = t === "dark" ? "☀️" : "🌙"; }
  applyTheme(th);
  $("header-theme-btn").onclick = function () { th = th === "light" ? "dark" : "light"; try { localStorage.setItem("theme", th); } catch (e) {} applyTheme(th); };
  renderGate(); renderGrid(); buildQuick();
  $("lg-form").addEventListener("submit", doLogin);
  $("join-form").addEventListener("submit", function (e) { e.preventDefault(); joinCode($("join-code").value); });
  $("join-code").addEventListener("input", function () { var v = this.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5); this.value = v; });
  $("lb-copy").onclick = function () { copyText(room.code).then(function (ok) { toast(ok ? "Código copiado" : "Copialo a mano: " + room.code); }); };
  $("lb-link").onclick = function () { var u = location.origin + location.pathname + "?sala=" + room.code; copyText(u).then(function (ok) { toast(ok ? "Link copiado" : u); }); };
  $("lb-start").onclick = function () { if (room && room.isHost) { sfx("turn"); room.startGame(room.gopts); } };
  $("lb-leave").onclick = leaveRoom;
  $("lb-howto").onclick = function () { if (room) howto(byId(room.juego)); };
  $("bar-howto").onclick = function () { if (game) howto(game); };
  $("gchat-form").addEventListener("submit", function (e) { e.preventDefault(); var i = $("gchat-in"); if (room && i.value.trim() && !i.disabled) { room.say(i.value); i.value = ""; } });
  var mq = window.matchMedia("(max-width: 999px)");
  var setOpen = function (open) { gchatOpen = open; $("g-chat").classList.toggle("closed", !open); $("gchat-toggle").setAttribute("aria-expanded", String(open)); if (open) { unread = 0; $("gchat-badge").classList.add("on-hidden"); var g = $("glog"); g.scrollTop = g.scrollHeight; } };
  $("gchat-toggle").onclick = function () { setOpen(!gchatOpen); };
  setOpen(!mq.matches || window.innerWidth > 640);
  $("bar-leave").onclick = function () {
    modal(function (box, close) {
      box.setAttribute("aria-label", "Salir de la partida"); box.appendChild(el("h3", null, "¿Salir de la partida?"));
      box.appendChild(el("p", "sub", room && room.isHost ? "Sos el host: si salís, la sala se cierra para todos." : "Podés volver a entrar con el mismo código mientras la sala siga abierta."));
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
