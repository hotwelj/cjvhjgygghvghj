/* Palabra del día — adiviná la palabra de 5 letras en 6 intentos */
(function () {
"use strict";
var WORDS = ("abeja abril acero actor afuera agudo ahora aire? alado album aldea almas altar alumno amigo ancho angel anillo antes apodo arbol arena argot aroma arroz asado atlas audio avena avion ayuda azote azucar bahia baile balde banco banda barco barro basta bebes besos bicho billar bingo blusa bolsa bombo borde bosque brazo brisa broma bruja buceo bueno burla burro cable cabra cacao cagar? caida calle calma calor campo canal canto capaz carne carro carta casco casas causa cazar ceder cejas celda cerdo cerca cesta chapa charco chile chino choza cielo cifra cinco cinta circo citas clave clima cobre coche cofre colas color comer conde copas coral corte cosas costa crema cruce cuero cueva culpa curso dados dedos delta deseo dicha dieta disco doble dolor drama ducha dueño dulce duque echar ellos enano enero envio epoca error esqui estar etapa exito facil falda falta fango farol fauna feliz feria fibra ficha fideo fiera filas final finca firma flaco flora fondo forma fotos freno fresa frio? fruta fuego fuera fuerte fumar furia gafas gallo ganas ganso garra gasto gatos gemas genio gente gesto girar globo golpe gorra gotas grado grano grasa grave grito grupo guapo guiño guiso gusto habla hacha hacer harto hasta hecho heroe hielo hiena hijos hilos hogar hojas hongo horas horno hotel huevo humor ideal idolo igual islas jabon jamon jaula jefes joven joyas juego jueves jugar julio junio junto juzgar labio lados lapiz largo latas lavar lazos leche lejos lenta letra libre libro lider limon linea lindo listo llama llave lleno lluvia lobos local locos logro lomas lucha lugar lunes madre mafia magia malla mambo manga mango mania manos manta mapas marca marzo matar mates mayor medio mejor menos menta mesas metal metro miedo miel? milla mirar mitad modos mojar molde momia mono? monte moral morir mosca motor mover mucho mueble mujer mulas mundo museo musgo nacer nadar naipe naves negro nieto nieve niños noble noche norte notas novio nubes nudos nueve nuevo nunca obras ocaso ollas olvido ondas opera orden oreja orgia? osito otoño padre pagar pajas palco palma panza papas papel parar pared parte pasar paseo pasta patio patos pausa pavor pecho pedal peine pelea pelos pense? perla perro pesca pesos piano picar pieza pilas pinta pisar pista pizza plaza plata plato playa plomo pluma pobre pocos poder poema polvo pollo poner porta posta prado presa prima prisa punto queso quien quizas radio rampa ranas rasgo ratas rayos razon redes regla reina reloj remar renta reyes rezar ricos riego risas ritmo robar rocas rodar rojos rollo romper ronda ropas rosas rubio rueda ruido rumbo sabio sacar salas salsa salto salud santo sapos sauce secar selva señal señor serie siete siglo signo silla sitio sobre soler solos sonar sopas suave sucio sueño suelo suerte sumar tabla tacos talla tango tapas tarde tarta tazas techo tecla telas temas tenis terco tieso tigre timbre tinta tiras toalla tocar todos tomar tonto toros torre tosca trapo trato trece tregua tribu trigo tropa trozo tumba turno union untar usado vacas valle vapor vasos veces velas venta verde vidas video viejo viento villa vinos virus vista viuda vivir volar votar yegua yerba zarpa zona? zorro").split(" ").filter(function (w) { return /^[a-zñ]{5}$/.test(w); });
var KB = ["qwertyuiop", "asdfghjklñ", "↵zxcvbnm⌫"];
function dayNum() { var d = new Date(Date.now() - 3 * 3600e3); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 864e5); }
function norm(s) { return s.toLowerCase().replace(/[áàä]/g, "a").replace(/[éèë]/g, "e").replace(/[íìï]/g, "i").replace(/[óòö]/g, "o").replace(/[úùü]/g, "u"); }
function score(g, a) {                                      // 2 = en su lugar, 1 = está en otro lado, 0 = no está
  var r = [0, 0, 0, 0, 0], left = {}, i;
  for (i = 0; i < 5; i++) { if (g[i] === a[i]) r[i] = 2; else left[a[i]] = (left[a[i]] || 0) + 1; }
  for (i = 0; i < 5; i++) if (r[i] !== 2 && left[g[i]]) { r[i] = 1; left[g[i]]--; }
  return r;
}
function Solo(root, api) {
  var el = api.el, self = this; this.api = api; this.mode = "dia";
  var w = el("div", "so-wrap pw"), top = el("div", "so-top");
  this.ms = el("div", "on-seg"); [["dia", "Palabra del día"], ["prac", "Práctica"]].forEach(function (x) { var b = el("button", null, x[1]); b.type = "button"; b.dataset.k = x[0]; b.onclick = function () { self.mode = x[0]; self.reset(); }; self.ms.appendChild(b); });
  this.st = el("div", "so-stat"); top.appendChild(this.ms); top.appendChild(this.st);
  this.g = el("div", "pw-grid"); this.g.setAttribute("aria-label", "Intentos"); this.rows = [];
  for (var r = 0; r < 6; r++) { var row = el("div", "pw-row"), cs = []; for (var c = 0; c < 5; c++) { var t = el("div", "pw-t"); row.appendChild(t); cs.push(t); } this.g.appendChild(row); this.rows.push({ el: row, cs: cs }); }
  this.msg = el("div", "so-msg"); this.msg.setAttribute("aria-live", "polite");
  this.kb = el("div", "pw-kb"); this.keys = {};
  KB.forEach(function (line) { var rw = el("div", "pw-kr"); line.split("").forEach(function (k) { var b = el("button", "pw-k" + (k === "↵" || k === "⌫" ? " wide" : ""), k === "↵" ? "Enviar" : k); b.type = "button"; b.setAttribute("aria-label", k === "↵" ? "Enviar" : k === "⌫" ? "Borrar" : k); b.onclick = function () { self.press(k); }; rw.appendChild(b); self.keys[k] = b; }); self.kb.appendChild(rw); });
  w.appendChild(top); w.appendChild(this.g); w.appendChild(this.msg); w.appendChild(this.kb); root.appendChild(w);
  this.key = function (e) { if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === "INPUT") return; var k = norm(e.key); if (e.key === "Enter") k = "↵"; else if (e.key === "Backspace") k = "⌫"; if (/^[a-zñ↵⌫]$/.test(k)) { e.preventDefault(); self.press(k); } };
  document.addEventListener("keydown", this.key); this.reset();
}
Solo.prototype.reset = function () {
  var self = this; this.day = dayNum();
  this.ans = this.mode === "dia" ? WORDS[(this.day * 7919) % WORDS.length] : WORDS[Math.floor(Math.random() * WORDS.length)];
  this.tries = []; this.cur = ""; this.done = false;
  if (this.mode === "dia") { var sv = this.api.store("pal_" + this.day); if (sv && sv.a === this.ans) { this.tries = sv.t || []; this.done = !!sv.d; } }
  [].forEach.call(this.ms.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.k === self.mode)); });
  this.msg.textContent = this.done ? this.endText() : ""; this.paint();
};
Solo.prototype.press = function (k) {
  if (this.done) return;
  if (k === "⌫") this.cur = this.cur.slice(0, -1);
  else if (k === "↵") return this.submit();
  else if (this.cur.length < 5) this.cur += k;
  this.paint();
};
Solo.prototype.submit = function () {
  if (this.cur.length < 5) { this.msg.textContent = "Faltan letras"; this.shake(); return; }
  this.tries.push(this.cur); var won = this.cur === this.ans; this.cur = "";
  if (won || this.tries.length === 6) { this.done = true; this.api.sfx(won ? "win" : "lose");
    if (this.mode === "dia") { var st = this.api.store("pal_stats") || { j: 0, g: 0, racha: 0, mejor: 0, last: 0 }; st.j++; if (won) { st.g++; st.racha = st.last === this.day - 1 ? st.racha + 1 : 1; st.mejor = Math.max(st.mejor, st.racha); } else st.racha = 0; st.last = won ? this.day : st.last; this.api.store("pal_stats", st); }
    this.msg.textContent = this.endText(); } else { this.msg.textContent = ""; this.api.sfx("place"); }
  if (this.mode === "dia") this.api.store("pal_" + this.day, { a: this.ans, t: this.tries, d: this.done });
  this.paint();
};
Solo.prototype.endText = function () { var won = this.tries[this.tries.length - 1] === this.ans; return (won ? "¡Bien! La sacaste en " + this.tries.length + (this.tries.length === 1 ? " intento" : " intentos") + "." : "Era «" + this.ans.toUpperCase() + "».") + (this.mode === "dia" ? " Mañana hay otra." : " Tocá Práctica para otra."); };
Solo.prototype.shake = function () { var r = this.rows[this.tries.length]; if (!r) return; r.el.classList.remove("shake"); void r.el.offsetWidth; r.el.classList.add("shake"); };
Solo.prototype.paint = function () {
  var self = this, best = {};
  this.rows.forEach(function (row, i) {
    var w = i < self.tries.length ? self.tries[i] : i === self.tries.length ? self.cur : "", sc = i < self.tries.length ? score(w, self.ans) : null;
    var win = !!sc && w === self.ans; row.el.classList.toggle("win", win);
    row.cs.forEach(function (t, j) { var ch = w[j] || ""; t.textContent = ch.toUpperCase(); t.className = "pw-t" + (ch ? " fill" : "") + (sc ? " r" + sc[j] : ""); if (sc) t.style.animationDelay = win ? "" : j * 90 + "ms"; t.style.setProperty("--i", j); if (sc) best[ch] = Math.max(best[ch] == null ? -1 : best[ch], sc[j]); });
    row.el.setAttribute("aria-label", w ? "Intento " + (i + 1) + ": " + w + (sc ? " — " + sc.map(function (v) { return ["no está", "en otro lugar", "bien"][v]; }).join(", ") : "") : "Intento " + (i + 1) + " vacío");
  });
  Object.keys(this.keys).forEach(function (k) { var b = self.keys[k]; b.className = "pw-k" + (k === "↵" || k === "⌫" ? " wide" : "") + (best[k] != null ? " r" + best[k] : ""); });
  var st = this.api.store("pal_stats"); this.st.innerHTML = st ? "<small>Racha</small><b>" + st.racha + "</b>" : "<small>Racha</small><b>0</b>";
};
Solo.prototype.destroy = function () { document.removeEventListener("keydown", this.key); };
window.OnlineGames.register("palabra", { Solo: Solo, _words: WORDS, _score: score });
})();
