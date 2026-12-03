/* Mesa3D — escenas 3D livianas para los juegos de mesa (Ta-Te-Ti, 4 en línea, Generala…).
   Usa el three.js propio (three3d.js). Dibuja solo cuando algo se mueve (ahorra batería).
   Los botones del juego siguen existiendo (teclado, lectores de pantalla): se acomodan invisibles encima de cada casilla 3D.
   Si el equipo no tiene placa de video, el juego queda en 2D como siempre. */
(function (root) {
"use strict";
var waiting = [];
function gpuOk() {
  try { var f = localStorage.getItem("m3d"); if (f === "0") return false; var c = document.createElement("canvas"), g = c.getContext("webgl2") || c.getContext("webgl"); if (!g) return false; if (f === "1") return true;
    var ext = g.getExtension("WEBGL_debug_renderer_info"), name = ext ? String(g.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ""; var lose = g.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name); } catch (e) { return false; }
}
var OK = null;
function supported() { if (OK === null) OK = gpuOk(); return OK; }
function load(cb) {
  if (root.THREE3) return cb(true); if (!supported()) return cb(false);
  waiting.push(cb); if (waiting.length > 1) return;
  var s = document.querySelector("script[data-three3d]");
  var done = function (ok) { var w = waiting; waiting = []; w.forEach(function (f) { f(ok && !!root.THREE3); }); };
  if (!s) { s = document.createElement("script"); s.src = "online/lib/three3d.js?v=2"; s.async = true; s.setAttribute("data-three3d", "1"); document.head.appendChild(s); }
  s.addEventListener("load", function () { done(true); }); s.addEventListener("error", function () { done(false); });
}
function ctex(T, w, h, draw) { var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
function noise(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
var EASE = {
  out: function (t) { return 1 - Math.pow(1 - t, 3); },
  inOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  back: function (t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  bounce: function (t) { var n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  lin: function (t) { return t; }
};

function Scene(host, o) {
  o = o || {}; var T = root.THREE3, self = this; this.T = T; this.host = host; this.tw = []; this.fx = []; this.until = 0; this.dead = false;
  var small = Math.min(screen.width, screen.height) < 700;
  this.loop = function (now) { self.frame(now); };
  var r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: small ? "low-power" : "high-performance" });
  r.setPixelRatio(Math.min(small ? 1.75 : 2, root.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = o.exposure || 1.1; r.outputColorSpace = T.SRGBColorSpace;
  r.domElement.className = "m3-cv"; r.domElement.setAttribute("aria-hidden", "true"); host.insertBefore(r.domElement, host.firstChild);
  this.scene = new T.Scene();
  this.cam = new T.PerspectiveCamera(o.fov || 36, 1, 0.1, 100);
  var c = o.cam || [0, 6, 4], l = o.look || [0, 0, 0]; this.cam.position.set(c[0], c[1], c[2]); this.look = new T.Vector3(l[0], l[1], l[2]); this.cam.lookAt(this.look);
  // luz de lámpara de bar: cálida desde arriba, con sombras suaves
  this.scene.add(new T.HemisphereLight(0xfff4e6, 0x3b2a1a, 0.75));
  var sp = this.lamp = new T.SpotLight(0xffe2b8, o.lamp || 90, 0, 0.75, 0.6, 1.4); sp.position.set(-2.2, 9, 3.5); sp.target.position.set(0, 0, 0);
  sp.castShadow = true; sp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sp.shadow.bias = -0.0004; sp.shadow.normalBias = 0.02; sp.shadow.radius = 4; this.scene.add(sp, sp.target);
  var fill = new T.DirectionalLight(0xc7d7ff, 0.35); fill.position.set(4, 5, -3); this.scene.add(fill);
  this.ro = root.ResizeObserver ? new ResizeObserver(function () { self.resize(); }) : null; if (this.ro) this.ro.observe(host); else root.addEventListener("resize", this._rs = function () { self.resize(); });
  this.loop = function (now) { self.frame(now); }; this.resize();
}
Scene.prototype.resize = function () {
  var w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.W = w; this.H = h;
  this.r.setSize(w, h, false); this.cam.aspect = w / h;
  if (this.fit) { var f = this.fit(w / h); if (f) { this.cam.position.set(f[0], f[1], f[2]); this.cam.lookAt(this.look); } }
  this.cam.updateProjectionMatrix(); this.kick(60); if (this.onResize) this.onResize(w, h);
};
Scene.prototype.kick = function (ms) { var t = performance.now() + (ms || 16); if (t > this.until) this.until = t; if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.loop); };
Scene.prototype.frame = function (now) {
  this.raf = 0; if (this.dead) return; var self = this;
  this.tw = this.tw.filter(function (t) { var k = Math.min(1, (now - t.t0) / t.ms); if (k < 0) return true; var e = t.ease(k); t.fn(e, k); if (k >= 1) { if (t.done) t.done(); return false; } return true; });
  this.fx = this.fx.filter(function (f) { return f(now) !== false; });
  this.r.render(this.scene, this.cam);
  if (this.tw.length || this.fx.length || now < this.until) this.raf = requestAnimationFrame(this.loop);
};
/* animación genérica: fn(e) recibe el avance ya suavizado de 0 a 1 */
Scene.prototype.anim = function (ms, fn, ease, delay, done) { var t = { t0: performance.now() + (delay || 0), ms: Math.max(1, ms), fn: fn, ease: EASE[ease || "out"] || ease, done: done }; this.tw.push(t); this.kick(); return t; };
Scene.prototype.loopFx = function (f) { this.fx.push(f); this.kick(); };
Scene.prototype.project = function (x, y, z) { var v = new this.T.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H }; };
Scene.prototype.rectOf = function (pts) { var self = this, xs = [], ys = []; pts.forEach(function (p) { var q = self.project(p[0], p[1], p[2]); xs.push(q.x); ys.push(q.y); }); var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys); return { left: x0, top: y0, width: Math.max.apply(null, xs) - x0, height: Math.max.apply(null, ys) - y0 }; };
Scene.prototype.place = function (elm, r) { elm.style.left = r.left + "px"; elm.style.top = r.top + "px"; elm.style.width = r.width + "px"; elm.style.height = r.height + "px"; };
Scene.prototype.add = function (m, x, y, z) { if (x != null) m.position.set(x, y, z); m.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.scene.add(m); this.kick(); return m; };
Scene.prototype.mesh = function (g, m, parent, x, y, z) { var o = new this.T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = o.receiveShadow = true; (parent || this.scene).add(o); return o; };
Scene.prototype.rbox = function (w, h, d, r) { var T = this.T; return new T.RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.05, h / 2.05, d / 2.05)); };
Scene.prototype.tex = function (w, h, draw) { return ctex(this.T, w, h, draw); };
/* materiales */
Scene.prototype.wood = function (base, opt) {
  opt = opt || {}; var R = noise(opt.seed || 7), b = base || [140, 92, 52];
  var t = ctex(this.T, 512, 512, function (g, w, h) { g.fillStyle = "rgb(" + b + ")"; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 140; i++) { var y = R() * h, a = 0.05 + R() * 0.12, dk = R() < 0.6; g.strokeStyle = dk ? "rgba(60,30,10," + a + ")" : "rgba(255,230,190," + a * 0.7 + ")"; g.lineWidth = 0.6 + R() * 2.4; g.beginPath(); g.moveTo(0, y); for (var x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / (40 + R() * 60) + i) * (2 + R() * 5)); g.stroke(); }
    for (var k = 0; k < 4; k++) { var cx = R() * w, cy = R() * h; for (var r2 = 2; r2 < 18; r2 += 3) { g.strokeStyle = "rgba(70,35,12,.18)"; g.beginPath(); g.ellipse(cx, cy, r2 * 2.2, r2 * 0.7, 0, 0, 7); g.stroke(); } } });
  t.wrapS = t.wrapT = this.T.RepeatWrapping; if (opt.rep) t.repeat.set(opt.rep, opt.rep);
  return new this.T.MeshPhysicalMaterial({ map: t, roughness: opt.rough == null ? 0.42 : opt.rough, clearcoat: opt.coat == null ? 0.55 : opt.coat, clearcoatRoughness: 0.35 });
};
Scene.prototype.felt = function (base) {
  var R = noise(3), b = base || [21, 101, 52];
  var t = ctex(this.T, 256, 256, function (g, w, h) { g.fillStyle = "rgb(" + b + ")"; g.fillRect(0, 0, w, h); var d = g.getImageData(0, 0, w, h); for (var i = 0; i < d.data.length; i += 4) { var n = (R() - 0.5) * 26; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); });
  t.wrapS = t.wrapT = this.T.RepeatWrapping; t.repeat.set(6, 6);
  return new this.T.MeshStandardMaterial({ map: t, roughness: 1 });
};
Scene.prototype.plastic = function (hex, rough) { return new this.T.MeshPhysicalMaterial({ color: hex, roughness: rough == null ? 0.28 : rough, clearcoat: 0.6, clearcoatRoughness: 0.25 }); };
/* una mesa de fondo que llena la escena (madera oscura o paño) */
Scene.prototype.table = function (mat, size) { var m = new this.T.Mesh(new this.T.PlaneGeometry(size || 30, size || 30), mat); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; this.scene.add(m); return m; };
Scene.prototype.dispose = function () {
  this.dead = true; cancelAnimationFrame(this.raf); if (this.ro) this.ro.disconnect(); if (this._rs) root.removeEventListener("resize", this._rs);
  this.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); });
  this.r.dispose(); try { this.r.forceContextLoss(); } catch (e) {} if (this.r.domElement.parentNode) this.r.domElement.remove();
};
root.Mesa3D = { supported: supported, load: load, Scene: Scene, ease: EASE };
})(typeof window !== "undefined" ? window : globalThis);
