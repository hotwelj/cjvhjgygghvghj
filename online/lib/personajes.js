/* Personajes — cada jugador elige un personaje (dibujado, no fotos) que aparece sentado en la mesa,
   pone caras, mueve la boca cuando canta y habla con la voz del navegador (si hay una voz en español). */
(function (root) {
"use strict";
var LS = "js_pj", LSV = "js_pj_voz";
// rasgos: piel, pelo (estilo y color), ropa, accesorios, voz (f/m, tono, velocidad)
var LISTA = [
  {"id": "ramon", "nombre": "Don Ramón", "rasgo": "Zorro viejo", "origen": "Gaucho de la pampa", "lema": "Se calla las buenas y te espera.", "tipo": "zorro", "piel": "#e8b48f", "pelo": "canoso", "pc": "#d9d4cc", "ropa": "#7a3b22", "cuello": "panuelo", "acc": ["boina", "bigote"], "boina": "#22303f", "voz": {"g": "m", "p": 0.75, "r": 0.92}, "frases": {"hola": ["Buenas tardes. Arrímese, que el truco no espera."], "truco": ["Truco, mi amigo. Y no se me achique.", "Le canto truco, paisano."], "retruco": ["Quiero retruco, como Dios manda.", "Retruco. A ver si es tan guapo."], "vale4": ["Vale cuatro. Y que sea lo que Dios quiera."], "envido": ["Envido, como decía mi tata.", "Envido, nomás."], "real": ["Real envido, mozo."], "falta": ["Falta envido. Hasta la última gota."], "quiero": ["Quiero, che. Dios dirá.", "Quiero, paisano."], "noquiero": ["No quiero. Esta se la regalo.", "No quiero, mozo. No soy zonzo."], "mazo": ["Me voy al mazo. Hay días y días."], "flor": ["Flor, y de la buena."], "win": ["Así se juega en el campo.", "Despacito se llega lejos, mozo."], "winBluff": ["No tenía ni pa' un asado, je.", "Con nada le gané. Aprenda."], "lose": ["Bien jugado. Me ganó en buena ley.", "Me cacho en diez, qué mano de porquería."], "pillado": ["Ese cuento ya me lo sé, paisano."], "provoca": ["Usted juega como mi caballo: lento y sin ganas.", "Piense, mozo, que es gratis."], "senaVista": ["Le vi la seña, paisano. No se haga el zonzo."]}},
  {"id": "chola", "nombre": "Abuela Chola", "rasgo": "Pícara", "origen": "Del barrio de toda la vida", "lema": "Cara de santa, mañas de tahúr.", "tipo": "picara", "piel": "#f0c3a2", "pelo": "rodete", "pc": "#c9c5c2", "ropa": "#6b4f8a", "cuello": "perlas", "acc": ["anteojos", "aros"], "voz": {"g": "f", "p": 1.15, "r": 0.9}, "frases": {"hola": ["Vení, sentate, que la abuela te enseña."], "truco": ["Ay, nene… ¡truco!", "Truco, tesoro. Sin rencores, eh."], "retruco": ["¡Quiero retruco! ¿Qué te creías, que estaba gagá?"], "vale4": ["Vale cuatro, mi amor. La abuela no se achica."], "envido": ["Envido, corazón.", "Mirá lo que tiene la abuela: envido."], "real": ["Real envido, nene."], "falta": ["Falta envido, para que aprendas a respetar a los mayores."], "quiero": ["Quiero, tesoro. Quiero.", "Ay, sí, quiero, cómo no."], "noquiero": ["No, mi amor, la abuela no quiere.", "No quiero, que tengo la presión alta."], "mazo": ["Al mazo, que se me enfría el té."], "flor": ["Flor, como las de mi jardín."], "win": ["Tomá, para que aprendas.", "¿Viste? La abuela sabe, pendejo."], "winBluff": ["La abuela no tenía nada. Je, je, je.", "Te mentí, tesoro. Así es la vida."], "lose": ["Ay, me ganaste. Qué nene inteligente… y qué hijo de puta.", "Esta te la dejé ganar, eh."], "pillado": ["A la abuela no la engañás, nene."], "provoca": ["Jugás peor que tu abuelo, y tu abuelo está muerto.", "Apurate, nene, que a mi edad no hay tiempo."], "senaVista": ["Ay, nene, te vi la seña. La abuela ve todo."]}},
  {"id": "facu", "nombre": "Facu", "rasgo": "Picante", "origen": "Porteño de barrio", "lema": "Canta truco con un cuatro de copas.", "tipo": "picante", "piel": "#d39a72", "pelo": "corto", "pc": "#2b1d14", "ropa": "#1d7a46", "cuello": "remera", "acc": ["gorra"], "gorra": "#d6342c", "voz": {"g": "m", "p": 1.05, "r": 1.12}, "frases": {"hola": ["¿Arrancamos o qué? Dale que va."], "truco": ["¡Truco, papá!", "¡Truco! ¿Te bancás o te vas?"], "retruco": ["¡Quiero retruco, dale que va!"], "vale4": ["¡Vale cuatro, maestro! Todo o nada."], "envido": ["¡Envido, pa'!", "Envido. ¿Te bancás?"], "real": ["¡Real envido, hermano!"], "falta": ["¡Falta envido y a cobrar!"], "quiero": ["¡Obvio que quiero!", "Quiero, dale, dale."], "noquiero": ["Nah, esa no la quiero.", "Paso, paso, no soy boludo."], "mazo": ["Me voy al mazo, qué mano de mierda."], "flor": ["¡Flor, papá!"], "win": ["¡Tomaaá!", "¡Vamos, vamos, la concha de la lora!"], "winBluff": ["¡No tenía nada, jajaja!", "Con un cuatro te gané, boludo."], "lose": ["Uh, bien ahí. La próxima te como.", "No, no, no. Qué orto que tenés."], "pillado": ["¡Te vi venir, hermano!"], "provoca": ["¿Vas a jugar hoy o mañana?", "Dale, que se me enfría el fernet."], "senaVista": ["¡Te vi la seña, boludo!"]}},
  {"id": "lu", "nombre": "Lu", "rasgo": "Mentirosa", "origen": "Cordobesa", "lema": "Miente con una sonrisa y tonada.", "tipo": "chamuyero", "tonada": "cordoba", "piel": "#a8714e", "pelo": "rulos", "pc": "#22140c", "ropa": "#e08a1e", "cuello": "remera", "acc": ["aros"], "voz": {"g": "f", "p": 1.18, "r": 1.02}, "frases": {"hola": ["¡Qué hacé', loco! Vamo' a jugar un truquito."], "truco": ["¡Truco, loco!", "¡Truco, querido! ¿Qué vas a hacer, vo'?"], "retruco": ["¡Quiero retruco, nomá'!"], "vale4": ["¡Vale cuatro, querido, y aguantá!"], "envido": ["¡Envido, loco!", "Envido, que vengo con todo."], "real": ["¡Real envido, vo' sabé'!"], "falta": ["¡Falta envido, hermoso!"], "quiero": ["¡Quiero, dale nomá'!", "Quiero, loco, quiero."], "noquiero": ["Naaa, ¿qué vo' a querer?", "No quiero, ni en pedo."], "mazo": ["Me voy al mazo, culiao, qué mano."], "flor": ["¡Flor, como las sierra'!"], "win": ["¡Tomá, loco!", "¡Eeeeso, culiao!"], "winBluff": ["No tenía naaada, ¡te lo juro por mi vieja!", "Te chamuyé, loco. Siempre te chamuyo."], "lose": ["Uh, me ganaste, culiao.", "Bien jugado, vo'. Pero sos un fiaca."], "pillado": ["¡A mí no me chamuyá', loco!"], "provoca": ["¿Y? ¿Vas a tirar o te vas a casar con la carta?", "Mirá que yo miento, eh. O no. Je."], "senaVista": ["¡Te vi la seña, culiao! ¡No seá' tan obvio!"]}},
  {"id": "profe", "nombre": "El Profe", "rasgo": "Juega normal", "origen": "Platense", "lema": "Ni miente de más ni se achica: juega como se debe.", "tipo": "normal", "piel": "#f2c9a8", "pelo": "entradas", "pc": "#5b4636", "ropa": "#2f4e7a", "cuello": "camisa", "acc": ["anteojos", "barba"], "voz": {"g": "m", "p": 0.9, "r": 0.95}, "frases": {"hola": ["Buenas. Que gane el que mejor calcule."], "truco": ["Estadísticamente, me conviene: truco.", "Truco. Está calculado."], "retruco": ["Retruco. Los números me acompañan."], "vale4": ["Vale cuatro, con un noventa por ciento a favor."], "envido": ["Envido. Treinta y tantos, aproximadamente.", "Envido."], "real": ["Real envido, por cuestiones de probabilidad."], "falta": ["Falta envido. Lo demostré en el pizarrón."], "quiero": ["Quiero. Las probabilidades me acompañan.", "Quiero."], "noquiero": ["No quiero. No me cierran los números.", "Paso. Riesgo innecesario."], "mazo": ["Me retiro al mazo. Decisión racional."], "flor": ["Flor. Tres del mismo palo, como en el libro."], "win": ["Como lo calculé.", "Era lo esperable."], "winBluff": ["Fue un experimento. Salió bien.", "Tenía cero coma nada. Sorpresa."], "lose": ["Margen de error, nada más.", "Qué suerte de mierda, con perdón de la estadística."], "pillado": ["Su farol no resistía un análisis."], "provoca": ["Le recomiendo pensar. Es gratis.", "Usted juega con una lógica… interesante."], "senaVista": ["Observé su seña. Muy poco discreta."]}},
  {"id": "mecha", "nombre": "Mecha", "rasgo": "Siempre para adelante", "origen": "Rosarina", "lema": "Canta todo, quiere todo, sube todo.", "tipo": "picante", "piel": "#f5cfb3", "pelo": "largo", "pc": "#b8401f", "ropa": "#2a2a30", "cuello": "campera", "acc": ["pecas"], "voz": {"g": "f", "p": 1.05, "r": 1.05}, "raise": 1.9, "frases": {"hola": ["Todo o nada, ¿vamos?"], "truco": ["¡Truco y no me mires así!", "¡Truco, y vamos para arriba!"], "retruco": ["¡Quiero retruco, obvio!"], "vale4": ["¡Vale cuatro, hermano!", "¡Vale cuatro, de una!"], "envido": ["¡Envido, y no me achico!"], "real": ["¡Real envido, papá!"], "falta": ["¡Falta envido, a todo o nada!"], "quiero": ["¡Obvio que quiero!", "¡Siempre quiero!"], "noquiero": ["Bueno, esta no… pero no te agrandes."], "mazo": ["Al mazo. Solo por esta vez, eh."], "flor": ["¡Flor y a cobrar!"], "win": ["¡Así se juega, carajo!", "¡Arriba, siempre arriba!"], "winBluff": ["Ni una tenía. Pero el corazón, sí.", "¡Te comiste el amague, gil!"], "lose": ["Ufa. Revancha ya.", "La puta madre. Bien, pero no te acostumbres."], "pillado": ["¡Mentiroso, te vi!"], "provoca": ["¿Y? ¿Cantás o tengo que cantar yo?", "Dale que no tengo todo el día."], "senaVista": ["¡Te vi la seña, hermano! ¡Disimulá un poco!"]}},
  {"id": "tito", "nombre": "Tito", "rasgo": "Aguantador", "origen": "El del almacén", "lema": "Nunca se va al mazo. Nunca.", "tipo": "aguantador", "piel": "#e0a884", "pelo": "pelado", "pc": "#3a2a20", "ropa": "#c9c3b5", "cuello": "delantal", "acc": ["bigote"], "voz": {"g": "m", "p": 0.82, "r": 1.0}, "frases": {"hola": ["Pasá, pasá, que hay truco y salamín."], "truco": ["Truco… anotalo en la libreta.", "Truco, y te lo fío."], "retruco": ["Quiero retruco. Yo aguanto."], "vale4": ["Vale cuatro. Cerramos la caja."], "envido": ["Envido. ¿Cuánto tenés, pibe?"], "real": ["Real envido, de la casa."], "falta": ["Falta envido. Va por cuenta mía."], "quiero": ["Quiero. Yo no me voy al mazo ni loco.", "Quiero, siempre quiero."], "noquiero": ["Bueno, esta no… pero que conste.", "No quiero. Pero anotá que me dolió."], "mazo": ["Me voy al mazo. No lo cuenten en el barrio."], "flor": ["Flor, recién llegadita."], "win": ["¡Fiado no, pero ganado sí!", "Eso va a la libreta."], "winBluff": ["No tenía nada, pero tengo cara.", "Con esta cara te vendo cualquier cosa."], "lose": ["Bien jugado. Te debo una.", "Me cago en todo, mañana abro y me desquito."], "pillado": ["Eso lo vendo yo, pibe."], "provoca": ["Apurate, pibe, que cierro a las ocho.", "Pensás más que pagar la cuenta."], "senaVista": ["Esa seña la vi hasta yo, pibe."]}},
  {"id": "vale", "nombre": "Vale", "rasgo": "Cara de póker", "origen": "Mendocina", "lema": "Nunca sabés qué tiene.", "tipo": "poker", "piel": "#c68863", "pelo": "trenzas", "pc": "#3b2416", "ropa": "#2f8f9d", "cuello": "remera", "acc": [], "voz": {"g": "f", "p": 1.0, "r": 0.92}, "frases": {"hola": ["Hola."], "truco": ["Truco.", "Truco. ¿Y?"], "retruco": ["Retruco."], "vale4": ["Vale cuatro."], "envido": ["Envido."], "real": ["Real."], "falta": ["Falta."], "quiero": ["Quiero.", "Sí."], "noquiero": ["No.", "No quiero."], "mazo": ["Mazo."], "flor": ["Flor."], "win": ["Bien.", "Ajá."], "winBluff": ["Nunca sabés.", "¿Viste?"], "lose": ["Bueno.", "Ok. Igual sos malísimo."], "pillado": ["Te leí."], "provoca": ["…", "Tirá."], "senaVista": ["Vi la seña."]}},
  {"id": "cacho", "nombre": "Cacho", "rasgo": "Se cartea", "origen": "Tahúr de bar", "lema": "Hace trampa: casi siempre le tocan buenas.", "tipo": "zorro", "trampa": true, "piel": "#d9a37f", "pelo": "engominado", "pc": "#141414", "ropa": "#5a1f2a", "cuello": "camisa", "acc": ["lentes", "bigote"], "voz": {"g": "m", "p": 0.85, "r": 1.05}, "frases": {"hola": ["Sentate, sentate. Yo reparto, tranquilo."], "truco": ["Truco. Y no me mires las mangas.", "¡Truco! Qué casualidad, otra vez buenas."], "retruco": ["Quiero retruco. Hoy estoy con suerte… siempre."], "vale4": ["Vale cuatro. Las cartas me quieren."], "envido": ["Envido. Treinta y tres, qué raro, ¿no?", "Envido, papá."], "real": ["Real envido. Ni lo pienses."], "falta": ["Falta envido. Ya sé que tengo más."], "quiero": ["Quiero, obvio.", "Quiero, si total gano yo."], "noquiero": ["No quiero. Ahora. La próxima te mato.", "Paso, esta no la armé bien."], "mazo": ["Me voy al mazo… se me cayó una carta."], "flor": ["Flor. ¿Otra vez? Qué cosa."], "win": ["Así es la suerte, papá.", "¿Qué mirás? Son mis cartas."], "winBluff": ["Ganar con nada también es un arte.", "Ni las miré y gané."], "lose": ["¿Quién mezcló? Esto está arreglado.", "Imposible. Me cagaron las cartas."], "pillado": ["A un tramposo no le mentís, pibe."], "provoca": ["Tranquilo, que yo no hago trampa. Mucho.", "¿Querés que mezcle yo? Dale."], "senaVista": ["Seña vista. A un tramposo no le hacés señas en la cara."]}},
  {"id": "candidato", "nombre": "El Candidato", "rasgo": "Promete todo", "origen": "Político en campaña", "lema": "Miente más de lo que habla y grita todo como en un acto.", "tipo": "chamuyero", "piel": "#efc09a", "pelo": "peinado", "pc": "#6b5a48", "ropa": "#1f2937", "cuello": "traje", "acc": ["banda"], "voz": {"g": "m", "p": 0.9, "r": 1.0}, "frases": {"hola": ["¡Compañeros y compañeras! Hoy vengo a ganar este truco por el pueblo."], "truco": ["¡Truco! ¡Lo prometí en campaña!", "¡Truco, y esta vez es en serio!"], "retruco": ["¡Quiero retruco! ¡Con el apoyo de las bases!"], "vale4": ["¡Vale cuatro! ¡Por la patria!"], "envido": ["¡Envido! Y les prometo que tengo treinta y tres.", "¡Envido, señoras y señores!"], "real": ["¡Real envido, como en las encuestas!"], "falta": ["¡Falta envido! ¡Que lo pague el que menos tiene!"], "quiero": ["¡Quiero! Firmo ya mismo.", "¡Quiero, y que conste en actas!"], "noquiero": ["No quiero. Pero lo voy a negar en la tele.", "No quiero. Es culpa de la gestión anterior."], "mazo": ["Me voy al mazo. Renuncio, pero vuelvo en dos años."], "flor": ["¡Flor! ¡Un logro de este gobierno!"], "win": ["¡Ganamos! ¡Feriado nacional!", "¡Esto lo hicimos entre todos… o sea, yo!"], "winBluff": ["No tenía nada. Como el programa de gobierno.", "Prometí y no cumplí. Gané igual."], "lose": ["¡Fraude! ¡Exijo recuento de cartas!", "Perdimos, pero ganamos en la calle."], "pillado": ["Usted miente más que yo en campaña."], "provoca": ["Este truco va a ser recordado por los libros de historia.", "Si me votás, te regalo un envido."], "senaVista": ["¡Vi la seña! ¡Esto es un escándalo institucional!"]}},
  {"id": "relator", "nombre": "El Relator", "rasgo": "Grita todo", "origen": "Cabina de radio", "lema": "Relata cada mano como una final del mundo y va siempre al frente.", "tipo": "picante", "piel": "#e3b08a", "pelo": "entradas", "pc": "#4b3a2c", "ropa": "#334155", "cuello": "camisa", "acc": ["auris", "bigote"], "voz": {"g": "m", "p": 1.0, "r": 1.15}, "frases": {"hola": ["¡Buenas tardes, amigos de la radio! ¡Arranca el truco más importante del siglo!"], "truco": ["¡TRUUUCO! ¡Lo cantó, lo cantó, lo cantó!", "¡Truco, señores! ¡Se viene la noche!"], "retruco": ["¡Quiero retruco! ¡Esto no lo para nadie!"], "vale4": ["¡VALE CUATROOO! ¡Atención, que esto es historia!"], "envido": ["¡Envido! ¡Hay tensión en la mesa!", "Envido, y el estadio se viene abajo."], "real": ["¡Real envido! ¡Qué jugada, mamita!"], "falta": ["¡Falta envido! ¡Lo que vale este partido!"], "quiero": ["¡Quiero! ¡Acepta el desafío!", "¡Quiero, quiero, quiero!"], "noquiero": ["No quiere, no quiere. Se achica el visitante.", "No quiero. Silencio en la tribuna."], "mazo": ["Se va al mazo… lágrimas en la cabina de transmisión."], "flor": ["¡FLOR! ¡Qué belleza, qué espectáculo!"], "win": ["¡GOOOOL… digo, ganamos la mano!", "¡Barrilete cósmico de truco!"], "winBluff": ["¡No tenía nada y la ganó! ¡De otro planeta!", "¡Mentira histórica, para el museo!"], "lose": ["Duro golpe para el equipo. Vamos a la tanda.", "¡Qué cagada, señores, qué cagada!"], "pillado": ["¡Lo vio, lo vio! ¡Le leyó la mentira!"], "provoca": ["Estamos a minutos de que pase algo grande… o no.", "Juega lento, como lateral de ascenso."], "senaVista": ["¡Atención, cámara lenta: le vimos la seña!"]}},
  {"id": "tia", "nombre": "La Tía", "rasgo": "Opina de todo", "origen": "Almuerzo de los domingos", "lema": "Juega normal, pero no para de hablar y opinar de tu vida.", "tipo": "normal", "piel": "#f3c7a6", "pelo": "rulos", "pc": "#e0b450", "ropa": "#c2185b", "cuello": "perlas", "acc": ["anteojos", "aros"], "voz": {"g": "f", "p": 1.1, "r": 1.08}, "frases": {"hola": ["Ay, hola, querido. ¿Cómo estás? ¿Y la novia? ¿Seguís sin novia?"], "truco": ["Truco. Y no me mires con esa cara, que sos igualito a tu padre.", "¡Truco! Ay, me encanta este juego, es como la vida."], "retruco": ["Quiero retruco. Yo siempre tuve razón."], "vale4": ["Vale cuatro. Como cuando dejé a tu tío."], "envido": ["Envido. Y que quede claro que yo no opino, eh.", "Envido, mi vida."], "real": ["Real envido. Lo vi en la tele."], "falta": ["Falta envido. Total, la vida es una sola."], "quiero": ["Quiero, obvio. ¿Qué te pensabas?", "Quiero. Bueno, en realidad no sé, pero quiero."], "noquiero": ["No quiero. Y no es por nada, eh.", "No quiero, querido. Está muy caro todo."], "mazo": ["Me voy al mazo, que tengo que llamar a tu prima."], "flor": ["¡Flor! Como la que me regaló mi primer novio."], "win": ["¡Gané! Le voy a contar a toda la familia.", "¿Viste? Yo te dije."], "winBluff": ["No tenía nada, pero vos tampoco tenés novia.", "Mentí, como cuando digo que me encanta tu comida."], "lose": ["Ay, perdí. Bueno, el que pierde en el juego gana en el amor… ¿no?", "Me ganaste, pero ese corte de pelo no te queda."], "pillado": ["A mí no me mentís, que te cambié los pañales."], "provoca": ["¿Y? ¿Vas a tirar o vas a mirar el celular?", "Tirá, querido, que se enfría el puchero."], "senaVista": ["¡Te vi la seña! ¡Como cuando te vi fumando en el balcón!"]}},
  {"id": "chanta", "nombre": "El Chanta", "rasgo": "Vende humo", "origen": "Feria de los sábados", "lema": "Te vende cualquier cosa, sobre todo mentiras.", "tipo": "chamuyero", "piel": "#cf9670", "pelo": "peinado", "pc": "#2a1a10", "ropa": "#f59e0b", "cuello": "camisa", "acc": ["cadena"], "voz": {"g": "m", "p": 0.95, "r": 1.15}, "frases": {"hola": ["¡Hola, amigo! Tengo una oferta que no vas a poder rechazar."], "truco": ["Truco. Y te hago precio.", "¡Truco! Dos por uno, solo por hoy."], "retruco": ["Quiero retruco. Con garantía de fábrica."], "vale4": ["Vale cuatro, y te regalo un juego de cuchillos."], "envido": ["Envido. Treinta y tres, te lo firmo.", "Envido. Confiá en mí, hermano."], "real": ["Real envido, sin intereses."], "falta": ["Falta envido, en cuotas."], "quiero": ["Quiero. Cerramos trato.", "Quiero, pero pagás vos."], "noquiero": ["No quiero. Pero te dejo mi tarjeta.", "No quiero. Mala inversión."], "mazo": ["Me voy al mazo. Volvé mañana que hay liquidación."], "flor": ["Flor. Importada, original, nada trucho."], "win": ["Negocio redondo, hermano.", "Te dije que confíes en mí."], "winBluff": ["Te vendí humo y lo compraste.", "No tenía nada, pero el envoltorio era lindo."], "lose": ["Perdí, pero te vendo la revancha.", "Esto es una estafa. Y yo sé de estafas."], "pillado": ["Vos querés venderle a un vendedor, pibe."], "provoca": ["¿Querés comprar una carta? Tengo de todas.", "Pensalo con la almohada… que también te vendo."], "senaVista": ["Vi la seña. Esa información te la vendo cara."]}}
];
/* tonadas: se escribe distinto para que la voz del navegador lo "cante" parecido (estira la sílaba antes del acento, como en Córdoba) */
function estirar(w) {                     // estira la vocal de la sílaba de antes del acento: "querido" → "queeerido"
  var re = /[aeiouáéíóúü]+/gi, g = [], m; while ((m = re.exec(w))) g.push({ i: m.index, s: m[0] });
  if (g.length < 2) return w;
  var st = -1; g.forEach(function (x, k) { if (/[áéíóú]/i.test(x.s)) st = k; });
  if (st < 0) st = /[aeiouns]$/i.test(w) ? g.length - 2 : g.length - 1;
  var pre = st - 1; if (pre < 0) return w;
  var v = g[pre], ch = v.s.slice(-1); return w.slice(0, v.i + v.s.length) + ch + ch + w.slice(v.i + v.s.length);
}
function tonada(P, t) {
  if (P.tonada === "cordoba") return t.replace(/([A-Za-zÁÉÍÓÚáéíóúñÑü]{4,})(?=\s*[,.!?…¡¿]|\s*$)/g, function (w) { return estirar(w); });
  return t;
}
/* frases para los otros juegos: cada personaje con su muletilla ("paisano", "tesoro", "loco"…) */
var MUL = { ramon: "paisano", chola: "tesoro", facu: "papá", lu: "loco", profe: "", mecha: "hermano", tito: "pibe", vale: "", cacho: "papá", candidato: "compañero", relator: "señores", tia: "querido", chanta: "amigo" };
var GEN = {
  escoba: ["¡Escoba{,m}!", "¡Y escoba{,m}!", "¡Escobita! Barré la mesa."], levanto: ["Levanto estas{,m}.", "Esto es mío.", "Quince justito."], tiro: ["Tiro esta…", "Ahí va una.", "Esta la dejo."],
  generala: ["¡Generala{,m}!", "¡Generala servida! ¿Vieron?", "¡GENERALA!"], poker: ["¡Póker{,m}!", "Póker, y bien servido."], full: ["¡Full{,m}!", "Full, anotá."], escalera: ["¡Escalera{,m}!", "Escalera, de corrido."],
  tacho: ["Tacho esta… qué se le va a hacer.", "Anoto cero. Duele.", "Se tacha, {m}."], tirada: ["A ver los dados…", "¡Vamos, vamos!", "Que salgan buenos."],
  win: ["¡Gané{,m}!", "¡Vamos!"], lose: ["Bien jugado{,m}.", "La próxima es mía."], hola: ["¡A jugar{,m}!"]
};
function frase(id, k, n) {
  var P = BY[id] || LISTA[0], L = P.frases && P.frases[k], gen = false;
  if (!L || !L.length) { L = GEN[k]; gen = true; } if (!L || !L.length) return null;
  var t = L[(n == null ? Math.floor(Math.random() * L.length) : Math.abs(n)) % L.length];
  if (gen) { var m = MUL[P.id] || ""; t = t.replace(/\{,m\}/g, m ? ", " + m : "").replace(/\{m\}/g, m || "che"); if (P.id === "vale") t = t.replace(/[¡!]/g, "").replace(/,.*$/, ".") ; }
  return t;
}
/* reparte los personajes de una mesa: las personas el suyo, las compus el rival elegido y el resto sin repetir */
function asignar(seats, o, me) {
  var cpu = function (u) { return /^compu\d*$/.test(u || ""); }, out = seats.map(function (u) { return cpu(u) ? null : u === me ? mio(u) : porDefecto(u); }), bots = [];
  seats.forEach(function (u, i) { if (cpu(u)) bots.push(i); }); o = o || {};
  if (bots.length) { var first = BY[o.rival] ? [o.rival] : [], used = out.filter(Boolean).concat(first), list = first.concat(paraCompus(used, bots.length - first.length, seats.join(",") + Date.now())); bots.forEach(function (i, k) { out[i] = list[k]; }); }
  return out;
}
/* escena simple para juegos de mesa: pared, lámpara y los rivales sentados enfrente (arriba) */
function Escena(parent, cls) {
  var sc = document.createElement("div"); sc.className = "pj-escena" + (cls ? " " + cls : ""); var row = document.createElement("div"); row.className = "pj-rivales"; sc.appendChild(row);
  var lamp = document.createElement("div"); lamp.className = "tr-lamp"; lamp.setAttribute("aria-hidden", "true"); sc.appendChild(lamp);
  var body = document.createElement("div"); body.className = "pj-escena-body"; sc.appendChild(body); parent.appendChild(sc);
  this.el = sc; this.row = row; this.body = body; this.v = {}; this.key = "";
}
Escena.prototype.set = function (lista) {            // lista: [{ seat, id, nombre }] de los que se sientan enfrente
  var k = JSON.stringify(lista); if (k === this.key) return; this.key = k; var self = this, keep = {};
  lista.forEach(function (x) {
    keep[x.seat] = 1; var v = self.v[x.seat];
    if (!v) { var box = document.createElement("div"); box.className = "pj-asiento"; self.row.appendChild(box); v = self.v[x.seat] = new Vivo(box, x.id); v.box = box; v.tag = document.createElement("span"); v.tag.className = "pj-tag"; box.appendChild(v.tag); v.bub = document.createElement("div"); v.bub.className = "pj-bub"; box.appendChild(v.bub); }
    else v.set(x.id); v.tag.textContent = x.nombre;
  });
  Object.keys(this.v).forEach(function (s) { if (!keep[s]) { self.v[s].kill(); self.v[s].box.remove(); delete self.v[s]; } });
};
Escena.prototype.decir = function (seat, t, cara) {
  var v = this.v[seat]; if (!v) return false; v.decir(t, true); if (cara) v.cara(cara, 2200);
  var b = document.createElement("div"); b.className = "tr-say"; b.textContent = t; v.bub.innerHTML = ""; v.bub.appendChild(b); setTimeout(function () { if (b.parentNode) b.remove(); }, 2600); return true;
};
Escena.prototype.cara = function (seat, c, ms) { var v = this.v[seat]; if (v) v.cara(c, ms || 2000); };
Escena.prototype.salto = function (seat) { var v = this.v[seat]; if (v) v.salto(); };
Escena.prototype.turno = function (seat) { var self = this; Object.keys(this.v).forEach(function (s) { self.v[s].el.classList.toggle("turn", +s === seat); }); };
Escena.prototype.kill = function () { var self = this; Object.keys(this.v).forEach(function (s) { self.v[s].kill(); }); callar(); };
var BY = {}; LISTA.forEach(function (p) { BY[p.id] = p; });
function hash(s) { var h = 0; s = String(s || ""); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function get(id) { return BY[id] || null; }
function elegido() { var v = null; try { v = localStorage.getItem(LS); } catch (e) {} return BY[v] ? v : null; }
function elegir(id) { if (!BY[id]) return; try { localStorage.setItem(LS, id); } catch (e) {} }
function porDefecto(user) { return LISTA[hash(user) % LISTA.length].id; }
function mio(user) { return elegido() || porDefecto(user); }
/* reparte personajes a las compus sin repetir los que ya están en la mesa */
function paraCompus(usados, n, semilla) {
  var libres = LISTA.map(function (p) { return p.id; }).filter(function (id) { return usados.indexOf(id) < 0; }), out = [], h = hash(semilla || Math.random());
  for (var i = 0; i < n; i++) { if (!libres.length) libres = LISTA.map(function (p) { return p.id; }); var k = (h + i * 7) % libres.length; out.push(libres.splice(k, 1)[0]); }
  return out;
}

/* ── dibujo (SVG) ── */
var uid = 0;
function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; var t = f < 0 ? 0 : 255, p = Math.abs(f); r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b); return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1); }
function svg(id, o) {
  var P = BY[id] || LISTA[0]; o = o || {}; var u = "pj" + (++uid), sk = P.piel, hc = P.pc, cl = P.ropa, acc = P.acc;
  var has = function (a) { return acc.indexOf(a) > -1; };
  var s = '<svg class="pj-svg pj-' + P.id + '" viewBox="0 0 120 140" ' + (o.size ? 'width="' + o.size + '" height="' + Math.round(o.size * 140 / 120) + '"' : "") + ' aria-hidden="true" focusable="false">';
  s += '<defs><radialGradient id="' + u + 'f" cx="45%" cy="38%" r="65%"><stop offset="0" stop-color="' + shade(sk, 0.18) + '"/><stop offset="0.75" stop-color="' + sk + '"/><stop offset="1" stop-color="' + shade(sk, -0.18) + '"/></radialGradient>';
  s += '<linearGradient id="' + u + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(cl, 0.12) + '"/><stop offset="1" stop-color="' + shade(cl, -0.28) + '"/></linearGradient>';
  s += '<linearGradient id="' + u + 'h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(hc, 0.22) + '"/><stop offset="1" stop-color="' + shade(hc, -0.2) + '"/></linearGradient></defs>';
  // pelo de atrás (largo, trenzas, rulos)
  if (P.pelo === "largo") s += '<path d="M28 52 C24 86 26 112 34 124 L86 124 C94 112 96 86 92 52 Z" fill="url(#' + u + 'h)"/>';
  if (P.pelo === "trenzas") s += '<g fill="url(#' + u + 'h)"><path d="M30 62 q-8 22 -2 52 q4 8 9 0 q-3 -28 2 -50 z"/><path d="M90 62 q8 22 2 52 q-4 8 -9 0 q3 -28 -2 -50 z"/></g><g fill="' + shade(hc, -0.3) + '" opacity=".5"><path d="M27 80h8M26 92h9M27 104h8" stroke="' + shade(hc, -0.35) + '" stroke-width="2"/><path d="M85 80h8M85 92h9M85 104h8" stroke="' + shade(hc, -0.35) + '" stroke-width="2"/></g>';
  if (P.pelo === "rulos") s += '<g fill="url(#' + u + 'h)">' + [[30, 40, 13], [44, 28, 14], [60, 24, 15], [76, 28, 14], [90, 40, 13], [94, 56, 11], [26, 56, 11], [28, 70, 10], [92, 70, 10]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '"/>'; }).join("") + '</g>';
  // torso
  s += '<path d="M14 140 C16 112 32 100 60 100 C88 100 104 112 106 140 Z" fill="url(#' + u + 'c)"/>';
  if (P.cuello === "camisa") s += '<path d="M48 100 L60 116 L72 100 L66 98 L60 106 L54 98 Z" fill="#f4f1ea"/><path d="M60 106 L57 140 L63 140 Z" fill="#8b1e2d"/>';
  else if (P.cuello === "panuelo") s += '<path d="M44 100 Q60 116 76 100 L70 112 Q60 122 50 112 Z" fill="#b51f2b"/><path d="M57 112 l-6 16 l9 -6 l9 6 l-6 -16z" fill="#9b1925"/>';
  else if (P.cuello === "campera") s += '<path d="M42 102 L54 126 L60 140 M78 102 L66 126 L60 140" stroke="' + shade(cl, 0.25) + '" stroke-width="3" fill="none"/><path d="M52 101 L60 112 L68 101" fill="#e9e4da"/>';
  else if (P.cuello === "traje") s += '<path d="M40 102 L60 132 L80 102 L72 100 L60 116 L48 100 Z" fill="#f4f1ea"/><path d="M60 108 L56 116 L60 140 L64 116 Z" fill="#c1121f"/><path d="M38 104 L54 132 L48 140 M82 104 L66 132 L72 140" stroke="' + shade(cl, 0.3) + '" stroke-width="2.5" fill="none"/>';
  else if (P.cuello === "delantal") s += '<path d="M40 112 L80 112 L82 140 L38 140 Z" fill="#f5f2ea"/><path d="M44 112 L52 100 M76 112 L68 100" stroke="#f5f2ea" stroke-width="4"/>';
  else if (P.cuello === "perlas") s += '<path d="M48 101 Q60 112 72 101" fill="none" stroke="#f3eee6" stroke-width="4" stroke-dasharray="0.1 5.2" stroke-linecap="round"/>';
  else s += '<path d="M50 100 Q60 108 70 100" fill="none" stroke="' + shade(cl, -0.35) + '" stroke-width="3"/>';
  // cuello y orejas
  s += '<path d="M50 84 L50 102 Q60 108 70 102 L70 84 Z" fill="' + shade(sk, -0.12) + '"/>';
  s += '<ellipse cx="31" cy="66" rx="6" ry="9" fill="' + shade(sk, -0.06) + '"/><ellipse cx="89" cy="66" rx="6" ry="9" fill="' + shade(sk, -0.06) + '"/>';
  if (has("aros")) s += '<circle cx="31" cy="77" r="3.2" fill="none" stroke="#e7b93c" stroke-width="1.8"/><circle cx="89" cy="77" r="3.2" fill="none" stroke="#e7b93c" stroke-width="1.8"/>';
  // cabeza
  s += '<ellipse cx="60" cy="62" rx="29" ry="33" fill="url(#' + u + 'f)"/>';
  // pelo de adelante
  var H = { corto: '<path d="M31 56 C30 32 46 24 62 25 C80 26 92 36 89 56 C84 44 74 38 60 39 C47 39 37 45 31 56 Z"/>',
    entradas: '<path d="M32 58 C30 42 36 34 42 32 C40 42 38 48 36 60 Z"/><path d="M88 58 C90 42 84 34 78 32 C80 42 82 48 84 60 Z"/>',
    largo: '<path d="M30 60 C28 34 44 24 60 24 C78 24 93 34 90 60 C86 46 76 36 66 36 C60 44 46 48 34 50 Z"/>',
    rodete: '<circle cx="60" cy="24" r="12"/><path d="M31 58 C30 36 44 30 60 30 C76 30 90 36 89 58 C84 46 72 41 60 41 C48 41 36 46 31 58 Z"/>',
    trenzas: '<path d="M31 60 C29 34 44 26 60 26 C76 26 91 34 89 60 C85 46 72 38 60 38 C48 38 35 46 31 60 Z"/><path d="M60 26 L60 40" stroke="' + shade(hc, -0.35) + '" stroke-width="1.5"/>',
    rulos: '<g>' + [[40, 38, 9], [52, 33, 9], [64, 32, 9], [76, 36, 9], [84, 46, 7], [35, 47, 7]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '"/>'; }).join("") + '</g>',
    canoso: '<path d="M32 60 C30 44 36 38 42 36 C40 46 38 52 36 62 Z"/><path d="M88 60 C90 44 84 38 78 36 C80 46 82 52 84 62 Z"/>',
    engominado: '<path d="M31 58 C29 34 44 24 62 24 C80 24 92 34 89 58 C86 44 76 37 62 36 C48 36 38 42 31 58 Z"/>',
    peinado: '<path d="M31 58 C30 32 46 24 62 24 C80 25 92 35 89 56 C84 44 70 38 52 40 C44 41 36 48 31 58 Z"/>',
    pelado: '<path d="M32 62 C31 54 33 50 36 48 C35 54 35 58 36 64 Z"/><path d="M88 62 C89 54 87 50 84 48 C85 54 85 58 84 64 Z"/>' };
  s += '<g fill="url(#' + u + 'h)">' + (H[P.pelo] || "") + '</g>';
  if (P.pelo === "pelado") s += '<ellipse cx="52" cy="38" rx="9" ry="4" fill="#fff" opacity=".25" transform="rotate(-18 52 38)"/>';
  // cejas, ojos, nariz, boca (la boca y los ojos se animan con clases)
  var bro = shade(hc, -0.15);
  s += '<g class="pj-cejas" stroke="' + bro + '" stroke-width="3" stroke-linecap="round" fill="none"><path class="pj-ce-i" d="M41 50 Q47 46 53 49"/><path class="pj-ce-d" d="M67 49 Q73 46 79 50"/></g>';
  s += '<g class="pj-ojos"><ellipse cx="47" cy="60" rx="5" ry="5.6" fill="#fff"/><ellipse cx="73" cy="60" rx="5" ry="5.6" fill="#fff"/><circle class="pj-pu" cx="48" cy="61" r="3" fill="#2a1d16"/><circle class="pj-pu" cx="74" cy="61" r="3" fill="#2a1d16"/><circle cx="49" cy="59.6" r="1" fill="#fff"/><circle cx="75" cy="59.6" r="1" fill="#fff"/></g>';
  s += '<g class="pj-feliz" stroke="#2a1d16" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M42 61 Q47 56 52 61"/><path d="M68 61 Q73 56 78 61"/></g>';
  if (has("pecas")) s += '<g fill="' + shade(sk, -0.35) + '" opacity=".6"><circle cx="42" cy="70" r="1"/><circle cx="46" cy="72" r="1"/><circle cx="39" cy="73" r="1"/><circle cx="78" cy="70" r="1"/><circle cx="74" cy="72" r="1"/><circle cx="81" cy="73" r="1"/></g>';
  s += '<g class="pj-cach"><ellipse cx="41" cy="73" rx="6" ry="3.5" fill="#e2546a" opacity=".22"/><ellipse cx="79" cy="73" rx="6" ry="3.5" fill="#e2546a" opacity=".22"/></g>';
  s += '<path d="M60 62 Q57 72 60 75 Q63 76 65 74" fill="none" stroke="' + shade(sk, -0.3) + '" stroke-width="2" stroke-linecap="round"/>';
  if (has("barba")) s += '<path d="M33 70 C34 92 46 100 60 100 C74 100 86 92 87 70 C82 84 72 88 60 88 C48 88 38 84 33 70 Z" fill="url(#' + u + 'h)"/>';
  s += '<path class="pj-boca" d="M51 82 Q60 89 69 82" fill="none" stroke="#7a2e2a" stroke-width="2.6" stroke-linecap="round"/>';
  s += '<ellipse class="pj-boca2" cx="60" cy="84" rx="6" ry="4.5" fill="#5a1f1c"/>';
  if (has("bigote")) s += '<path d="M46 80 Q53 74 60 78 Q67 74 74 80 Q67 79 60 81 Q53 79 46 80 Z" fill="' + (P.pelo === "canoso" ? "#d9d4cc" : shade(hc, -0.1)) + '"/>';
  if (has("anteojos")) s += '<g fill="rgba(255,255,255,.12)" stroke="#2b2b33" stroke-width="2"><circle cx="47" cy="60" r="9"/><circle cx="73" cy="60" r="9"/><path d="M56 60 Q60 57 64 60" fill="none"/><path d="M38 58 L32 56 M82 58 L88 56" fill="none"/></g>';
  if (P.pelo === "engominado") s += '<path d="M40 34 Q60 26 82 36 M38 42 Q60 33 86 44" stroke="rgba(255,255,255,.35)" stroke-width="1.6" fill="none"/>';
  if (P.pelo === "peinado") s += '<path d="M50 30 Q49 36 52 40" stroke="' + shade(hc, -0.35) + '" stroke-width="1.5" fill="none"/>';
  if (has("lentes")) s += '<g><path d="M37 55 H57 Q57 67 47 67 Q37 67 37 55 Z M63 55 H83 Q83 67 73 67 Q63 67 63 55 Z" fill="#111827"/><path d="M57 57 Q60 54 63 57 M37 56 L31 54 M83 56 L89 54" stroke="#111827" stroke-width="2" fill="none"/><path d="M41 58 L46 58" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/><path d="M67 58 L72 58" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/></g>';
  if (has("cadena")) s += '<path d="M46 101 Q60 118 74 101" fill="none" stroke="#f5c542" stroke-width="3" stroke-dasharray="3 1.5"/><circle cx="60" cy="116" r="4" fill="#f5c542" stroke="#b8860b"/>';
  if (has("auris")) s += '<path d="M28 62 C26 22 94 22 92 62" fill="none" stroke="#1f2937" stroke-width="5"/><rect x="22" y="56" width="12" height="20" rx="5" fill="#111827"/><rect x="86" y="56" width="12" height="20" rx="5" fill="#111827"/><path d="M30 74 Q34 92 50 90" fill="none" stroke="#111827" stroke-width="3"/><circle cx="52" cy="90" r="4" fill="#111827"/>';
  if (has("banda")) s += '<path d="M30 104 L44 100 L92 140 L76 140 Z" fill="#7cc3ef"/><path d="M36 102 L40 101 L86 140 L81 140 Z" fill="#fff"/>';
  if (has("boina")) s += '<path d="M28 44 C30 26 48 20 64 21 C82 22 94 30 92 44 C86 38 72 35 60 35 C46 35 34 38 28 44 Z" fill="' + P.boina + '"/><circle cx="60" cy="21" r="2.5" fill="' + P.boina + '"/>';
  if (has("gorra")) s += '<path d="M30 48 C30 26 46 20 62 20 C80 20 92 30 90 48 Z" fill="' + P.gorra + '"/><path d="M60 44 C74 42 96 44 104 50 C94 54 74 52 58 50 Z" fill="' + shade(P.gorra, -0.25) + '"/><circle cx="60" cy="21" r="2.4" fill="' + shade(P.gorra, -0.3) + '"/>';
  return s + "</svg>";
}

/* ── voz ── */
var voces = [], vozOn = true; try { vozOn = localStorage.getItem(LSV) !== "0"; } catch (e) {}
var FEM = /(helena|laura|sabina|paulina|elvira|dalia|elena|m[oó]nica|paloma|luc[ií]a|francisca|valentina|camila|sof[ií]a|ximena|marisol|esperanza|female|mujer|isabela|conchita|lupe|penelope|ines)/i, MASC = /(pablo|ra[uú]l|jorge|[aá]lvaro|diego|juan|carlos|tom[aá]s|gonzalo|federico|enrique|miguel|male|hombre|andr[eé]s|alonso|jorgito)/i;
function cargarVoces() { try { voces = (root.speechSynthesis && root.speechSynthesis.getVoices()) || []; } catch (e) { voces = []; } }
if (root.speechSynthesis) { cargarVoces(); try { root.speechSynthesis.addEventListener("voiceschanged", cargarVoces); } catch (e) {} }
function vozPara(g) {
  var es = voces.filter(function (v) { return /^es/i.test(v.lang); }); if (!es.length) return null;
  var rank = function (v) { var l = v.lang.toLowerCase(), r = l === "es-ar" ? 0 : /es-(419|us|mx|uy|cl|co)/.test(l) ? 1 : l === "es-es" ? 2 : 3; var gm = g === "f" ? FEM.test(v.name) : MASC.test(v.name), go = g === "f" ? MASC.test(v.name) : FEM.test(v.name); return r + (gm ? -0.5 : 0) + (go ? 0.7 : 0); };
  return es.slice().sort(function (a, b) { return rank(a) - rank(b); })[0];
}
function muteGlobal() { try { return localStorage.getItem("on_mute") === "1"; } catch (e) { return false; } }
function puedeHablar() { return !!root.speechSynthesis && !!root.SpeechSynthesisUtterance && vozOn && !muteGlobal() && voces.some(function (v) { return /^es/i.test(v.lang); }); }
/* voces grabadas (generadas con Gemini, una por frase); si una frase no tiene audio, se usa la voz del navegador */
var AUD = {}, VV = "1", cur = null;          // AUD se completa abajo con las frases que tienen audio
function audioDe(P, texto) { var F = P.frases || {}; for (var k in F) { var i = F[k].indexOf(texto); if (i > -1 && AUD[P.id + "/" + k + "_" + i]) return "online/voces/" + P.id + "/" + k + "_" + i + ".mp3?v=" + VV; } return null; }
function hablar(id, texto, onFin) {
  var P = BY[id] || LISTA[0], url = vozOn && !muteGlobal() ? audioDe(P, String(texto)) : null;
  if (url) {
    try { if (cur) { cur.pause(); cur = null; } var a = new Audio(url); a.volume = 0.95; cur = a; var fin = function () { if (cur === a) cur = null; if (onFin) { var f = onFin; onFin = null; f(); } };
      a.onended = fin; a.onerror = fin; var pr = a.play(); if (pr && pr.catch) pr.catch(fin); return true; } catch (e) {}
  }
  if (!puedeHablar()) { if (onFin) setTimeout(onFin, 900); return false; }
  try {
    var t = tonada(P, String(texto)).replace(/[¡!¿?…]/g, function (c) { return c === "…" ? "," : c; }).replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, "");
    var u = new root.SpeechSynthesisUtterance(t), v = vozPara(P.voz.g); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "es-AR";
    var genOk = v && (P.voz.g === "f" ? !MASC.test(v.name) : !FEM.test(v.name));
    u.pitch = Math.max(0.1, Math.min(2, P.voz.p * (genOk ? 1 : P.voz.g === "f" ? 1.25 : 0.72))); u.rate = P.voz.r; u.volume = 0.95;
    if (onFin) { u.onend = onFin; u.onerror = onFin; }
    root.speechSynthesis.speak(u); return true;
  } catch (e) { if (onFin) setTimeout(onFin, 900); return false; }
}
function callar() { try { if (cur) { cur.pause(); cur = null; } if (root.speechSynthesis) root.speechSynthesis.cancel(); } catch (e) {} }
function setVoz(on) { vozOn = !!on; try { localStorage.setItem(LSV, on ? "1" : "0"); } catch (e) {} if (!on) callar(); }

/* ── un personaje "vivo": parpadea, mira, habla (mueve la boca), festeja ── */
function Vivo(host, id, o) {
  o = o || {}; this.id = id; this.el = document.createElement("div"); this.el.className = "pj-vivo" + (o.cls ? " " + o.cls : "");
  this.el.innerHTML = svg(id); host.appendChild(this.el); var self = this; this.tm = [];
  var blink = function () { if (self.dead) return; self.el.classList.add("blink"); self.tm.push(setTimeout(function () { self.el.classList.remove("blink"); }, 140)); self.tm.push(setTimeout(blink, 2200 + Math.random() * 3200)); };
  this.tm.push(setTimeout(blink, 800 + Math.random() * 2000));
}
Vivo.prototype.set = function (id) { if (id === this.id || !BY[id]) return; this.id = id; this.el.innerHTML = svg(id); };
Vivo.prototype.cara = function (c, ms) {          // "feliz", "pensando", "enojado" o "" (normal)
  var e = this.el; ["feliz", "pensando", "enojado"].forEach(function (k) { e.classList.toggle("c-" + k, k === c); });
  if (ms) { var self = this; clearTimeout(this.ct); this.ct = setTimeout(function () { self.cara(""); }, ms); this.tm.push(this.ct); }
};
Vivo.prototype.decir = function (texto, conVoz) {
  var e = this.el, self = this; e.classList.add("talk"); clearTimeout(this.tt);
  var fin = function () { e.classList.remove("talk"); };
  var dur = Math.min(2600, 500 + String(texto).length * 55);
  if (conVoz && hablar(this.id, texto, function () { clearTimeout(self.tt); fin(); })) { this.tt = setTimeout(fin, dur + 2500); }
  else this.tt = setTimeout(fin, dur);
  this.tm.push(this.tt);
};
Vivo.prototype.salto = function () { var e = this.el; e.classList.remove("hop"); void e.offsetWidth; e.classList.add("hop"); };
Vivo.prototype.kill = function () { this.dead = true; this.tm.forEach(clearTimeout); };

/* ── selector (opciones de la partida y sala) ── */
function picker(parent, user, onPick, o) {
  o = o || {}; var mine = o.cur == null;
  var wrap = document.createElement("div"); wrap.className = "pj-pick" + (o.cls ? " " + o.cls : ""); var h = document.createElement("p"); h.className = "pj-pick-t"; h.textContent = o.titulo || "Tu personaje"; wrap.appendChild(h);
  var row = document.createElement("div"); row.className = "pj-row"; row.setAttribute("role", "radiogroup"); row.setAttribute("aria-label", o.titulo || "Elegí tu personaje"); wrap.appendChild(row);
  var lema = document.createElement("p"); lema.className = "pj-lema"; wrap.appendChild(lema);
  var cur = mine ? mio(user) : o.cur, btns = [];
  var paint = function () { btns.forEach(function (b) { var on = b.dataset.id === cur; b.setAttribute("aria-checked", String(on)); b.classList.toggle("on", on); }); var P = BY[cur]; lema.innerHTML = "<b>" + P.nombre + "</b> · " + P.rasgo + " · " + P.origen + ". " + P.lema; var sel = row.querySelector(".on"); if (sel && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, sel.offsetLeft - row.clientWidth / 2 + sel.offsetWidth / 2); };
  LISTA.forEach(function (P) {
    var b = document.createElement("button"); b.type = "button"; b.className = "pj-opt"; b.dataset.id = P.id; b.setAttribute("role", "radio"); b.setAttribute("aria-label", P.nombre + ", " + P.rasgo);
    b.innerHTML = svg(P.id) + '<span>' + P.nombre + '</span><small>' + P.rasgo + '</small>';
    b.onclick = function () { cur = P.id; if (mine) elegir(P.id); paint(); callar(); hablar(P.id, frase(P.id, "hola", 0) || "¡Vamos!"); if (onPick) onPick(P.id); };
    row.appendChild(b); btns.push(b);
  });
  if (o.voz !== false && root.speechSynthesis && root.SpeechSynthesisUtterance) {
    var vz = document.createElement("label"); vz.className = "pj-voz"; var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = vozOn;
    cb.onchange = function () { setVoz(cb.checked); }; vz.appendChild(cb); vz.appendChild(document.createTextNode(" Voces de los personajes")); wrap.appendChild(vz);
  }
  paint(); parent.appendChild(wrap); wrap.value = function () { return cur; }; return wrap;
}

root.Personajes = { _aud: function (m, v) { AUD = m || {}; VV = v || VV; }, asignar: asignar, Escena: Escena, frase: frase, LISTA: LISTA, get: get, svg: svg, mio: mio, elegido: elegido, elegir: elegir, porDefecto: porDefecto, paraCompus: paraCompus, hablar: hablar, callar: callar, puedeHablar: puedeHablar, setVoz: setVoz, Vivo: Vivo, picker: picker };
if (root.Personajes) root.Personajes._aud({"ramon/envido_0":1,"ramon/envido_1":1,"ramon/falta_0":1,"ramon/flor_0":1,"ramon/hola_0":1,"ramon/lose_0":1,"ramon/lose_1":1,"ramon/mazo_0":1,"ramon/noquiero_0":1,"ramon/noquiero_1":1,"ramon/pillado_0":1,"ramon/quiero_0":1,"ramon/quiero_1":1,"ramon/real_0":1,"ramon/retruco_0":1,"ramon/retruco_1":1,"ramon/truco_0":1,"ramon/truco_1":1,"ramon/vale4_0":1,"ramon/winBluff_0":1,"ramon/winBluff_1":1,"ramon/win_0":1,"ramon/win_1":1}, "1eb4f661"); /*AUD*/
})(window);
