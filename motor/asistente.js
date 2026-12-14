// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Buscador y asistente del catálogo.
 *
 * Nació como la traducción de los módulos texto, buscador y chatbot de la versión 1.12.1. Desde la
 * 2.1.0-light.4 entiende mejor cómo escribe la gente: corrige faltas de ortografía por su sonido
 * («hacta», «lisensia», «cartiya»), abreviaturas y palabras pegadas; reconoce saludos y agradecimientos
 * aunque vengan con cortesías; contesta las preguntas de seguimiento sobre el trámite que se está viendo
 * («¿y dónde queda?», «¿se paga?»); no deja que una guía tape a un trámite concreto y, si la pregunta es
 * muy amplia («un permiso»), ayuda a afinarla. `pruebas/motor.test.mjs` fija estas respuestas en miles de
 * preguntas para que un cambio futuro no las descomponga sin que se note.
 */

// ------------------------------------------------------------------ texto
/** Cuántas palabras distintas recuerda el buscador con sus variantes ya calculadas (es solo para ahorrar trabajo: no cambia las respuestas). */
const MAXIMO_DE_VARIANTES_EN_MEMORIA = 20000;
const PALABRAS_VACIAS = new Set(
  (
    "a al algo algun alguna alguno ante aqui asi aun cada como con cual cuales cuando " +
    "de del desde donde dos el ella ellos en entre era es esa ese eso esta este esto " +
    "estoy fue ha hace hacer hago han hay la las le les lo los mas me mi mis muy ni no " +
    "nos o os otra otro para pero por porque que quien se sea ser si sin sobre son soy " +
    "su sus tambien te tengo tiene tienen tu tus un una uno unas unos y ya yo " +
    "quiero quisiera queria necesito necesita ocupo ocupa requiero requiere busco " +
    "puedo puede pueden podria debo debe deseo desea gustaria favor gracias hola " +
    "buenas buenos dias tardes noches " +
    "tramite tramites tramitar tramito sacar saco obtener obtengo solicitar solicito pedir " +
    "pido realizar realizo conseguir consigo informacion informes info saber " +
    "decir dime digame ayuda ayudar ayudame oiga disculpe senor senora senorita " +
    "ciudadano ciudadana persona viene vengo vine pregunta preguntar " +
    "acapulco municipio municipal ayuntamiento " +
    // Muletillas con que la gente empieza o adorna lo que pide (no dicen de qué trámite se trata).
    "fijese mire mira oye amigo amiga porfa porfavor urge urgente queremos quieren quiere necesitamos " +
    "necesitan voy vamos van ir estan estamos estaba tenemos tener tenia ahi aca alla hoy ayer ahora ahorita " +
    "entonces pues cosa mucho mucha muchos muchas poco nomas tan diga dice dicen dijeron dijo sabe " +
    "saben creo usted ustedes disculpa perdon quisieramos podrian podrias pudiera fui fuimos cuanto cuanta cuantos cuantas " +
    "puedes ayudas ayude ayuden da dan dar dio den doy dame deme"
  ).split(" ")
);
const ENCLITICO = /^(.{2,}(?:ar|er|ir))(?:me|se|nos|lo|la|los|las|le)$/;

function sinAcentos(texto) {
  return String(texto).normalize("NFD").replace(/\p{Mn}/gu, "");
}

function normalizar(texto) {
  if (!texto) return "";
  return sinAcentos(String(texto).toLowerCase()).replace(/[^a-z0-9]+/g, " ").trim();
}

const termina = (p, lista) => lista.some((x) => p.endsWith(x));

function raiz(palabra) {
  let p = palabra;
  if (p.length <= 3 || /^[0-9]+$/.test(p)) return p;
  const m = ENCLITICO.exec(p);
  if (m) p = m[1];
  if (p.endsWith("ces") && p.length > 4) p = p.slice(0, -3) + "z";
  else if (p.endsWith("s") && !termina(p, ["is", "us"])) p = p.slice(0, -1);
  if (p.length >= 4 && "aeo".includes(p[p.length - 1]) && !["ia", "io", "ea", "eo"].includes(p.slice(-2))) p = p.slice(0, -1);
  else if (p.length >= 6 && ["ia", "io"].includes(p.slice(-2))) p = p.slice(0, -1);
  if (p.length >= 9 && termina(p, ["acion", "icion"])) p = p.slice(0, -5);
  else if (p.length >= 6 && termina(p, ["ar", "er", "ir"])) p = p.slice(0, -2);
  return p;
}

function palabras(texto) {
  const n = normalizar(texto);
  return n ? n.split(" ") : [];
}

function terminos(texto, quitarVacias) {
  const salida = [];
  for (const p of palabras(texto)) {
    if (quitarVacias !== false) {
      if (PALABRAS_VACIAS.has(p)) continue;
      const conPronombre = ENCLITICO.exec(p); // «sacarla», «tramitarlo»: lo mismo que «sacar», «tramitar»
      if (conPronombre && PALABRAS_VACIAS.has(conPronombre[1])) continue;
    }
    salida.push(raiz(p));
  }
  return salida;
}

function prefijoComun(a, b) {
  let n = 0;
  const tope = Math.min(a.length, b.length);
  while (n < tope && a[n] === b[n]) n += 1;
  return n;
}

/** Parecido entre dos palabras (el mismo cálculo de bloques coincidentes que usa el servidor). */
function parecido(a, b) {
  const b2j = new Map();
  for (let j = 0; j < b.length; j += 1) {
    if (!b2j.has(b[j])) b2j.set(b[j], []);
    b2j.get(b[j]).push(j);
  }
  const masLargo = (alo, ahi, blo, bhi) => {
    let besti = alo, bestj = blo, bestsize = 0;
    let j2len = new Map();
    for (let i = alo; i < ahi; i += 1) {
      const nuevo = new Map();
      for (const j of b2j.get(a[i]) || []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (j2len.get(j - 1) || 0) + 1;
        nuevo.set(j, k);
        if (k > bestsize) {
          besti = i - k + 1;
          bestj = j - k + 1;
          bestsize = k;
        }
      }
      j2len = nuevo;
    }
    return [besti, bestj, bestsize];
  };
  let iguales = 0;
  const cola = [[0, a.length, 0, b.length]];
  while (cola.length) {
    const [alo, ahi, blo, bhi] = cola.pop();
    const [i, j, k] = masLargo(alo, ahi, blo, bhi);
    if (k) {
      iguales += k;
      if (alo < i && blo < j) cola.push([alo, i, blo, j]);
      if (i + k < ahi && j + k < bhi) cola.push([i + k, ahi, j + k, bhi]);
    }
  }
  const total = a.length + b.length;
  return total ? (2.0 * iguales) / total : 1.0;
}

/** Las `n` palabras más parecidas, de la más a la menos parecida. */
function masParecidas(palabra, posibles, n, corte) {
  const hallados = [];
  for (const x of posibles) {
    const r = parecido(x, palabra);
    if (r >= corte) hallados.push([r, x]);
  }
  hallados.sort((p, q) => q[0] - p[0] || (q[1] < p[1] ? -1 : q[1] > p[1] ? 1 : 0));
  return hallados.slice(0, n).map((h) => h[1]);
}

// ------------------------------------------------------ cómo suena una palabra
/**
 * La palabra como suena en el español de México, para reconocer faltas de ortografía que no cambian el
 * sonido: «hacta» y «acta», «bazura» y «basura», «cartiya» y «cartilla», «rejistro» y «registro».
 */
function fonetica(palabra) {
  let p = palabra;
  p = p.replace(/ph/g, "f").replace(/^ps/, "s").replace(/ch/g, "C").replace(/h/g, "");
  p = p.replace(/qu(?=[ei])/g, "k").replace(/q/g, "k").replace(/gu(?=[ei])/g, "G").replace(/g(?=[ei])/g, "j").replace(/G/g, "g");
  p = p.replace(/c(?=[ei])/g, "s").replace(/c/g, "k").replace(/z/g, "s").replace(/x(?=[^aeiou])/g, "s").replace(/x/g, "ks");
  p = p.replace(/v/g, "b").replace(/w/g, "u").replace(/ll/g, "y").replace(/i(?=[aeou])/g, "y").replace(/y(?![aeiou])/g, "i");
  p = p.replace(/n(?=[bp])/g, "m").replace(/(.)\1+/g, "$1");
  return p;
}

/** Distancia de edición (con letras cambiadas de lugar) acotada: deja de contar al pasar de `tope`. */
function distancia(a, b, tope) {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  const filas = [];
  for (let i = 0; i <= a.length; i += 1) filas.push([i]);
  for (let j = 1; j <= b.length; j += 1) filas[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let menor = Infinity;
    for (let j = 1; j <= b.length; j += 1) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(filas[i - 1][j] + 1, filas[i][j - 1] + 1, filas[i - 1][j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, filas[i - 2][j - 2] + 1);
      filas[i][j] = v;
      if (v < menor) menor = v;
    }
    if (menor > tope) return tope + 1;
  }
  return filas[a.length][b.length];
}

/**
 * Palabras de uso diario que están bien escritas aunque no aparezcan en el catálogo. Sirven para no
 * «corregir» lo que no es una falta: «dólar» no es «dolor», «queda» no es «quema», «caro» no es «carro».
 */
const COMUNES = new Set((
  "abajo abierta abre abuela acaban acabar acaso aceptan afuera agarrar aguanta alguien algunos almuerzo alumna alumno amplio anda andan andar anoche " +
  "aparecen aparte apenas aproximadamente aquella arriba asunto atras aunque ayudan ayudeme ayudo bailar banco barata barco barrio bastante bastantes " +
  "bicicleta bonita bonito buena buscan caballo cabe cabeza calor cambia cambian camina caminar cantar capaz cara caras carne caros carrera casi centavos " +
  "cerca cerrado chiste chistes cielo cierra cierta clara clima cobrar come compran computadora conmigo conoce contenta contento contesta contestan " +
  "contigo corre correr corta creen crees cuadra cuadras cuentame cuida cuidar daba dado dale dando debajo debes decia decirle dedo dejan dejar dejo dela " +
  "demasiado derecha detras deuda dicho dieron diferente dificil digamos digo doctora dolar dolares dudas duele duelen duran echar efectivo ejemplo ellas " +
  "empieza empiezan encima enfrente enojada enojado enseguida entiende entienden entra entran envia enviar eran eres esas escribe escribir escucha esos " +
  "espera esperar esposa estaban estes estuve estuvo euros exactamente exacto excepto explique extendida facil faltan feliz fijate fondo fuera fuerte " +
  "fuerza futuro gana ganar gano gatos gente gran grandes gusta gustan guste gusto habia hablan hablar hablo hacemos hacen hagan hamburguesa hecho " +
  "hermana hermano hicieron hizo idea importa importante incluso jamas jefa jefe juego jueves jugar juntos ladron larga largo leer lejos lentamente lento " +
  "ligero limpio llama llamada llaman llega llena maestra malo mama mandan mandar mano martes mejor menos mensaje mente mero mete meter metio mexicano " +
  "mias miedo miercoles mios misma mismas mitad modo molesta molestia mueve mundo nadie ningun ninguna normal novia novio nuestra nuestro nunca oido oigo " +
  "ojala pagan pagina palabra palabras parece parecen pared partido patio patron pena pendiente peor pequenos perdio perros pesar pesos piensa piensan " +
  "pienso pizza platicame pobre poca pocas pocos podemos pollo pone ponen pongo pozole pregunto prima primero primo profesion pronto pude pudo puerta " +
  "punto pura puro quedan quedar quedo querian quita quitan quito quiza quizas rapidamente rato recetas recomienda recomiendame refresco regresar resto " +
  "ropa sabia saca sacan salario salen salgo salio salir salvo senal sencillo sentido sera sigo sigue siguen sino sirven solamente solos suerte suya suyo " +
  "tampoco tanta tarea taxi techo temprano tendra termina toca todas todavia toman tomo trae traen tras triste turista turistas tuvo universidad usan " +
  "valen vaya vecina venia venir ventana verano verdad viaje video videos vieja viejo viendo vienen vino viven vuelta vuelve vuelvo zapatos"
).split(" "));

/** Abreviaturas y formas de escribir con prisa (mensajes de celular). */
const ABREVIATURAS = new Map(Object.entries({
  lic: "licencia", lics: "licencias", nac: "nacimiento", def: "defuncion", mat: "matrimonio", reg: "registro", req: "requisitos", reqs: "requisitos",
  tel: "telefono", cel: "telefono", hrs: "horario", dir: "direccion", ubic: "ubicacion", doc: "documento", docs: "documentos", num: "numero",
  q: "que", k: "que", ke: "que", d: "de", pa: "para", xa: "para", x: "por", xq: "porque", pq: "porque", tb: "tambien", tmb: "tambien",
  dnd: "donde", ps: "pues", bn: "bien", ola: "hola", grax: "gracias", grasias: "gracias", kiero: "quiero", nesesito: "necesito", nesecito: "necesito",
  onde: "donde", ande: "donde", pos: "pues", pal: "para", ta: "esta", toy: "estoy", tons: "entonces", porfis: "porfa", info: "informacion",
}));
/** Pronombres que anuncian un verbo: «me caso», «nos casamos», «se murió». */
const ANTES_DE_VERBO = new Set(["me", "nos", "se", "te"]);
/** Terminaciones de verbo y el infinitivo que les toca. Las de una o dos letras solo valen tras un pronombre. */
const CONJUGACIONES = [
  ["ariamos", "ar"], ["abamos", "ar"], ["aremos", "ar"], ["ieron", "er"], ["ieron", "ir"], ["iendo", "er"], ["iendo", "ir"], ["amos", "ar"], ["emos", "er"],
  ["imos", "ir"], ["aron", "ar"], ["aste", "ar"], ["iste", "er"], ["iste", "ir"], ["ando", "ar"], ["aban", "ar"], ["aria", "ar"], ["aba", "ar"],
  ["are", "ar"], ["io", "er"], ["io", "ir"], ["as", "ar"], ["an", "ar"], ["en", "er"], ["en", "ir"], ["es", "er"], ["es", "ir"],
  ["o", "ar"], ["o", "er"], ["o", "ir"], ["e", "ar"], ["a", "ar"], ["i", "er"], ["i", "ir"],
];

// --------------------------------------------------------------- buscador
const PESOS = [
  ["nombre", 4.0], ["nombre_ciudadano", 4.0], ["palabras_clave", 4.0], ["documento_generado", 1.5],
  ["area", 1.2], ["secretaria", 0.8], ["informacion", 1.2], ["requisitos", 0.25],
];
const K1 = 1.4, B = 0.45;
/** Lo que sube un trámite cuando la pregunta nombra a su dependencia («… de protección civil»). */
const IMPULSO_DE_AREA = 2.5;
const unicos = (lista) => Array.from(new Set(lista));
const RAICES_COMUNES = new Set(Array.from(COMUNES, raiz));
const clave = (lista) => lista.join("\u0001");
const nPalabras = (frase) => frase.split(" ").filter(Boolean).length;
const frase = (texto) => " " + terminos(texto).join(" ") + " ";

class Indice {
  /** `extras` son otros textos del catálogo (guías, orientaciones, áreas, frases del asistente): [texto, importancia]. */
  constructor(tramites, sinonimos, extras) {
    this.tramites = new Map(tramites.map((t) => [t.id, t]));
    this.tf = new Map();
    this.largo = new Map();
    this.frases = new Map();
    for (const t of tramites) {
      const cuenta = new Map();
      let largo = 0.0;
      for (const [campo, peso] of PESOS) {
        const ts = terminos(t[campo]);
        largo += peso * ts.length;
        for (const termino of ts) cuenta.set(termino, (cuenta.get(termino) || 0) + peso);
      }
      for (const [termino, valor] of cuenta) {
        if (!this.tf.has(termino)) this.tf.set(termino, new Map());
        this.tf.get(termino).set(t.id, valor);
      }
      this.largo.set(t.id, largo);
      const frases = [[frase(t.nombre), true]];
      if ((t.nombre_ciudadano || "").trim()) frases.push([frase(t.nombre_ciudadano), true]);
      for (const c of (t.palabras_clave || "").split(",")) {
        const f = frase(c);
        if (nPalabras(f) >= 2 || nPalabras(normalizar(c)) === 1) frases.push([f, false]);
      }
      this.frases.set(t.id, frases.filter((f) => f[0].trim()));
    }
    const n = Math.max(tramites.length, 1);
    let suma = 0;
    for (const v of this.largo.values()) suma += v;
    this.largoMedio = suma / n || 1.0;
    this.idf = new Map();
    for (const [termino, docs] of this.tf) this.idf.set(termino, Math.log(1 + (n - docs.size + 0.5) / (docs.size + 0.5)));
    this.vocabulario = Array.from(this.tf.keys()).sort();
    this.porInicial = new Map();
    for (const termino of this.vocabulario) {
      const ini = termino.slice(0, 2);
      if (!this.porInicial.has(ini)) this.porInicial.set(ini, []);
      this.porInicial.get(ini).push(termino);
    }
    this.sinonimos = new Map();
    this.reemplazos = [];
    this.equivalencias = new Map();
    for (const s of sinonimos || []) {
      let claveT = terminos(s.termino);
      if (!claveT.length) claveT = terminos(s.termino, false);
      let primero = "";
      for (const e of s.equivalentes.split(",")) {
        if (e.trim()) {
          primero = e.split(/\s+/).filter(Boolean).join(" ");
          break;
        }
      }
      if (claveT.length && primero && (claveT.length > 1 || !this.tf.has(claveT[0])) && !this.equivalencias.has(clave(claveT))) {
        this.equivalencias.set(clave(claveT), primero);
      }
      const sueltos = [];
      let frases = [];
      for (const e of s.equivalentes.split(",")) {
        const t = terminos(e);
        if (t.length === 1 && claveT.length === 1) sueltos.push(...t);
        else if (t.length) frases.push(t);
      }
      if (claveT.length === 1 && sueltos.length) {
        this.sinonimos.set(claveT[0], unicos((this.sinonimos.get(claveT[0]) || []).concat(sueltos)));
        if (!this.tf.has(claveT[0])) frases = frases.concat(sueltos.map((x) => [x]));
      }
      if (claveT.length && frases.length) this.reemplazos.push([claveT, frases]);
    }
    this.cacheVariantes = new Map();
    this.prepararCorreccion(tramites, sinonimos || [], extras || []);
  }

  // ------------------------------------------------------------ faltas de ortografía
  /**
   * Junta las palabras tal como se escriben en el catálogo. «reales» son las que existen (no se corrigen);
   * «destinos», las que nombran trámites y a las que una palabra mal escrita se puede corregir.
   */
  prepararCorreccion(tramites, sinonimos, extras) {
    this.reales = new Set();
    this.destinos = new Map();
    const cortas = new Map(); // de tres letras («gas», «luz», «vez»): solo se corrige hacia ellas si suenan igual
    const anotar = (texto, peso) => {
      for (const p of palabras(texto)) {
        if (p.length < 3 || /^\d+$/.test(p)) continue;
        this.reales.add(p);
        if (peso <= 0 || PALABRAS_VACIAS.has(p)) continue;
        if (p.length >= 4) this.destinos.set(p, (this.destinos.get(p) || 0) + peso);
        else cortas.set(p, (cortas.get(p) || 0) + peso);
      }
    };
    for (const t of tramites) {
      anotar(t.nombre, 3); anotar(t.nombre_ciudadano, 3); anotar(t.palabras_clave, 2); anotar(t.documento_generado, 1);
      anotar(t.area, 1); anotar(t.secretaria, 1); anotar(t.informacion, 0); anotar(t.requisitos, 0); anotar(t.facil_descripcion, 0);
    }
    // Un sinónimo que solo arregla una falta («lisencia» → «licencia») no es una palabra a la cual corregir.
    this.erratas = new Map();
    for (const s of sinonimos) {
      const de = palabras(s.termino);
      const a = String(s.equivalentes || "").split(",").map((e) => palabras(e)).filter((e) => e.length);
      if (de.length === 1 && a.length === 1 && a[0].length === 1 && (fonetica(de[0]) === fonetica(a[0][0]) || distancia(de[0], a[0][0], 1) <= 1)) {
        this.erratas.set(de[0], a[0][0]);
        anotar(s.equivalentes, 1);
        continue;
      }
      anotar(s.termino, 2);
      anotar(s.equivalentes, 1);
    }
    for (const [texto, peso] of extras) anotar(texto, peso);
    for (const errata of this.erratas.keys()) { this.destinos.delete(errata); this.reales.delete(errata); }
    this.sonidoDe = new Map();
    this.porSonido = new Map();
    const conSonido = (palabra, peso) => {
      const k = fonetica(palabra);
      this.sonidoDe.set(palabra, k);
      const antes = this.porSonido.get(k);
      if (!antes || peso > antes[1]) this.porSonido.set(k, [palabra, peso]);
    };
    for (const v of PALABRAS_VACIAS) if (v.length >= 4) conSonido(v, 0.1);
    for (const [palabra, peso] of this.destinos) conSonido(palabra, peso);
    for (const [palabra, peso] of cortas) if (!this.erratas.has(palabra)) conSonido(palabra, peso);
    this.verbos = new Set();
    for (const palabra of this.destinos.keys()) if (palabra.length >= 5 && /(ar|er|ir)$/.test(palabra)) this.verbos.add(palabra);
    for (const s of sinonimos) for (const palabra of palabras(s.termino)) if (palabra.length >= 5 && /(ar|er|ir)$/.test(palabra)) this.verbos.add(palabra);
    this.cacheCorreccion = new Map();
  }

  /** ¿La palabra existe (en el catálogo o en el habla diaria) tal como está escrita? */
  conocida(p) {
    if (PALABRAS_VACIAS.has(p) || this.reales.has(p) || COMUNES.has(p)) return true;
    const r = raiz(p);
    if (this.tf.has(r) || this.sinonimos.has(r)) return true;
    // Una forma de un verbo conocido («registraron», «casamos») o de una palabra del catálogo («multaron» ~ «multa»).
    for (const [fin, inf] of CONJUGACIONES) {
      if (p.endsWith(fin) && p.length - fin.length >= 3 && this.verbos.has(p.slice(0, -fin.length) + inf)) return true;
    }
    // El comienzo de una palabra del catálogo («licen», «constanc»): la persona la dejó a medias.
    if (p.length >= 5) for (const real of this.destinos.keys()) if (real.length > p.length && real.startsWith(p)) return true;
    return false;
  }

  /** Parte una palabra pegada en palabras del catálogo: «actanacimiento» → «acta nacimiento». */
  despegar(p, nivel) {
    for (let i = 2; i <= p.length - 3; i += 1) {
      const a = p.slice(0, i);
      const b = p.slice(i);
      const aVale = (i >= 4 && this.destinos.has(a)) || (i <= 3 && ["de", "del", "la", "el", "en", "por", "mi"].includes(a) && nivel > 0);
      if (!aVale) continue;
      if (b.length >= 4 && this.destinos.has(b)) return a + " " + b;
      if (nivel < 2 && b.length >= 6) { const resto = this.despegar(b, nivel + 1); if (resto) return a + " " + resto; }
    }
    return null;
  }

  /** La palabra del catálogo que la persona quiso escribir, o null si no hay una clara. */
  parecida(p) {
    const k = fonetica(p);
    const igual = this.porSonido.get(k);
    if (p.length < 5) return igual ? igual[0] : null;
    // De menor a mayor duda: a una letra y con el mismo sonido; a una letra («bahce» → «bache»); el mismo sonido
    // («cartiya» → «cartilla»); y, en palabras largas, a dos letras.
    const tope = p.length >= 9 ? 2 : 1;
    let mejor = null, mejorD = 99, mejorPeso = -1;
    for (const [d, peso] of this.destinos) {
      if (Math.abs(d.length - p.length) > tope) continue;
      const kd = this.sonidoDe.get(d);
      if (d[0] !== p[0] && kd[0] !== k[0]) continue;
      let dist = distancia(p, d, tope);
      if (dist <= tope) { if (kd === k) dist -= 0.5; }
      else {
        // Por el sonido, a una letra de distancia: solo en palabras largas («pizza» no es «piso»).
        if (kd !== k && p.length < 7) continue;
        dist = distancia(k, kd, tope);
        if (dist > tope) continue;
        dist += 1.1;
      }
      // Por parecido (no por sonido) solo se corrige hacia palabras que nombran trámites, no hacia cualquiera.
      if (kd !== k && peso < 2) continue;
      if (dist < mejorD || (dist === mejorD && peso > mejorPeso)) { mejor = d; mejorD = dist; mejorPeso = peso; }
    }
    if (mejor && mejorD <= 1) return mejor;
    if (igual) return igual[0];
    if (mejor) return mejor;
    return p.length >= 8 ? this.despegar(p, 0) : null;
  }

  /** Corrección de una palabra: [lo que quiso decir, si vale la pena avisarlo] o null si está bien. */
  corregirPalabra(p) {
    if (this.cacheCorreccion.has(p)) return this.cacheCorreccion.get(p);
    let r = null;
    if (this.erratas.has(p)) r = [this.erratas.get(p), true];
    else if (ABREVIATURAS.has(p) && !this.reales.has(p)) { const a = ABREVIATURAS.get(p); r = [a, !PALABRAS_VACIAS.has(a)]; }
    else if (p.length >= 3 && !/\d/.test(p) && !this.conocida(p)) { const c = this.parecida(p); if (c && c !== p) r = [c, !PALABRAS_VACIAS.has(c)]; }
    if (this.cacheCorreccion.size >= MAXIMO_DE_VARIANTES_EN_MEMORIA) this.cacheCorreccion.delete(this.cacheCorreccion.keys().next().value);
    this.cacheCorreccion.set(p, r);
    return r;
  }

  /** «caso» (tras «me») → «casar»; «casamos» → «casar»: el infinitivo, si el catálogo lo conoce. */
  infinitivo(p, trasPronombre) {
    if (p.length < 4 || this.verbos.has(p)) return null;
    // Si la forma escrita ya está en el catálogo («me quitaron la licencia»), se busca tal cual; la excepción
    // es un verbo con sinónimo dicho tras un pronombre: «me caso» es casarse, no «caso» ni «casa».
    const enCatalogo = this.tf.has(raiz(p));
    for (const [fin, inf] of CONJUGACIONES) {
      if (fin.length <= 2 && !trasPronombre) continue;
      if (!p.endsWith(fin) || p.length - fin.length < 2) continue;
      const candidato = p.slice(0, -fin.length) + inf;
      if (!this.verbos.has(candidato)) continue;
      if (!enCatalogo || (trasPronombre && this.sinonimos.has(raiz(candidato)))) return candidato;
    }
    return null;
  }

  /**
   * Arregla lo que la persona escribió antes de buscar. Devuelve «interna» (lo que se busca), «visible»
   * (lo que se le dice que se entendió) y «cambio» (si hubo una corrección que vale la pena avisar).
   * Con `sinUltima` no toca la última palabra: la persona todavía la está escribiendo.
   */
  corregir(texto, sinUltima) {
    const ps = palabras(texto);
    const interna = [];
    const visible = [];
    const arregladas = [];
    let cambio = false;
    for (let i = 0; i < ps.length; i += 1) {
      let v = ps[i];
      if (!(sinUltima && i === ps.length - 1)) {
        const c = this.corregirPalabra(v);
        if (c) { v = c[0]; if (c[1]) { cambio = true; arregladas.push(v); } }
      }
      visible.push(v);
      const inf = v.includes(" ") ? null : this.infinitivo(v, i > 0 && ANTES_DE_VERBO.has(ps[i - 1]));
      interna.push(inf || v);
    }
    // Lo que se le dice a la persona que se entendió: la frase sin el relleno de los extremos («quiero mi acta de
    // nacimiento» → «acta de nacimiento»); si aun así es larga, solo las palabras que se corrigieron.
    let entendido = "";
    if (cambio) {
      const frase = visible.join(" ").split(" ");
      while (frase.length && PALABRAS_VACIAS.has(frase[0])) frase.shift();
      while (frase.length && PALABRAS_VACIAS.has(frase[frase.length - 1])) frase.pop();
      entendido = frase.length && frase.length <= 6 ? frase.join(" ") : unicos(arregladas).join(", ");
    }
    return { interna: interna.join(" "), visible: visible.join(" "), cambio: cambio, entendido: entendido };
  }

  variantes(termino) {
    if (this.cacheVariantes.has(termino)) return this.cacheVariantes.get(termino);
    const encontradas = new Map();
    const debiles = new Set();
    const exacta = this.tf.has(termino);
    if (exacta) encontradas.set(termino, 1.0);
    if (termino.length >= 4) {
      for (const candidato of this.porInicial.get(termino.slice(0, 2)) || []) {
        if (candidato === termino) continue;
        const corto = Math.min(termino.length, candidato.length);
        if (corto < 4 || prefijoComun(termino, candidato) !== corto) continue;
        if (!encontradas.has(candidato)) {
          if (corto >= 5) encontradas.set(candidato, exacta ? 0.3 : 0.6);
          else encontradas.set(candidato, exacta ? 0.2 : 0.45);
          // «clima» no es «climático»: un comienzo bastante más corto que la palabra es una coincidencia débil.
          if (Math.abs(termino.length - candidato.length) >= 3) debiles.add(candidato);
        }
      }
    }
    if (!encontradas.size && termino.length >= 5 && !RAICES_COMUNES.has(termino)) {
      const corte = termino.length >= 6 ? 0.84 : 0.8;
      const parecidos = this.vocabulario.filter((v) => v[0] === termino[0] && Math.abs(v.length - termino.length) <= 2);
      for (const candidato of masParecidas(termino, parecidos, 3, corte)) {
        if (!encontradas.has(candidato)) { encontradas.set(candidato, 0.65); debiles.add(candidato); }
      }
    }
    for (const equivalente of this.sinonimos.get(termino) || []) {
      if (this.tf.has(equivalente)) encontradas.set(equivalente, Math.max(encontradas.get(equivalente) || 0, exacta ? 0.7 : 1.0));
    }
    const resultado = Array.from(encontradas.entries()).sort((p, q) => q[1] - p[1]).map(([v, peso]) => [v, peso, debiles.has(v) && peso < 0.7]);
    // La memoria de variantes tiene tope: al llenarse sale la entrada más antigua. Sin tope, quien enviara
    // palabras inventadas sin parar haría crecer la memoria del servicio indefinidamente.
    if (this.cacheVariantes.size >= MAXIMO_DE_VARIANTES_EN_MEMORIA) this.cacheVariantes.delete(this.cacheVariantes.keys().next().value);
    this.cacheVariantes.set(termino, resultado);
    return resultado;
  }

  expandir(mensaje) {
    if (!this.equivalencias.size) return mensaje;
    const k = clave(terminos(mensaje));
    return this.equivalencias.has(k) ? this.equivalencias.get(k) : mensaje;
  }

  orden(lista) {
    return lista.sort((p, q) => q.puntaje - p.puntaje || (this.tramites.get(p.id).numero || 0) - (this.tramites.get(q.id).numero || 0));
  }

  /** `impulso` (opcional) son trámites que suben un poco: los del área que la pregunta nombra. */
  buscar(consulta, limite, sinUltima, impulso) {
    if (limite === undefined) limite = 8;
    const todos = terminos(this.corregir(consulta, sinUltima).interna);
    if (!todos.length) return [];
    const resultados = this.buscarTerminos(todos, limite, impulso);
    let alternas = [];
    for (const [claveT, frases] of this.reemplazos) {
      const n = claveT.length;
      for (let i = 0; i + n <= todos.length; i += 1) {
        if (clave(todos.slice(i, i + n)) === clave(claveT)) {
          alternas = alternas.concat(frases.map((f) => todos.slice(0, i).concat(f, todos.slice(i + n))));
          break;
        }
      }
    }
    if (!alternas.length) return resultados;
    const mejores = new Map(resultados.map((r) => [r.id, r]));
    for (const alterna of alternas.slice(0, 6)) {
      for (const r of this.buscarTerminos(alterna, limite, impulso)) {
        if (!mejores.has(r.id) || r.puntaje > mejores.get(r.id).puntaje) mejores.set(r.id, r);
      }
    }
    return this.orden(Array.from(mejores.values())).slice(0, limite);
  }

  buscarTerminos(todos, limite, impulso) {
    const ts = unicos(todos);
    const puntos = new Map();
    const aciertos = new Map();
    const exactos = new Map(); // por trámite: cuántas palabras coinciden bien (tal cual, por plural o por sinónimo), no solo por parecido
    let desconocidos = 0;
    for (const termino of ts) {
      const mejor = new Map();
      const pesoDe = new Map();
      const formas = this.variantes(termino);
      if (!formas.length) desconocidos += 1;
      for (const [variante, peso, debil] of formas) {
        const idf = this.idf.get(variante);
        for (const [doc, tf] of this.tf.get(variante)) {
          const norma = 1 - B + (B * this.largo.get(doc)) / this.largoMedio;
          const valor = (peso * idf * tf * (K1 + 1)) / (tf + K1 * norma);
          if (valor > (mejor.get(doc) || 0)) { mejor.set(doc, valor); pesoDe.set(doc, debil ? 0 : 1); }
        }
      }
      for (const [doc, valor] of mejor) {
        puntos.set(doc, (puntos.get(doc) || 0) + valor);
        if (!aciertos.has(doc)) aciertos.set(doc, new Set());
        aciertos.get(doc).add(termino);
        if (pesoDe.get(doc)) exactos.set(doc, (exactos.get(doc) || 0) + 1);
      }
    }
    // Una palabra que el catálogo no conoce de ninguna forma pesa la mitad al medir cuánto de la pregunta se cubrió.
    const aCubrir = Math.max(1, ts.length - 0.5 * desconocidos);
    const fraseConsulta = " " + todos.join(" ") + " ";
    const nConsulta = nPalabras(fraseConsulta);
    const resultados = [];
    for (const [doc, puntajeBase] of puntos) {
      const cobertura = Math.min(1, aciertos.get(doc).size / aCubrir);
      const puntaje = puntajeBase * (0.35 + 0.65 * Math.pow(cobertura, 1.5));
      let bono = 0.0;
      let fraseHallada = "";
      let nombreExacto = false;
      for (const [f, esNombre] of this.frases.get(doc)) {
        const nFrase = nPalabras(f);
        let b = 0.0;
        if (f === fraseConsulta) b = 9.0 + nFrase;
        else if (fraseConsulta.includes(f) && (nFrase >= 2 || esNombre)) b = 5.0 + nFrase;
        else if (fraseConsulta.includes(f)) b = 3.0;
        else if (f.includes(fraseConsulta) && nConsulta >= 2) b = Math.min(4.5, 2.5 + 0.5 * nConsulta);
        if (b > bono) { bono = b; fraseHallada = f; nombreExacto = esNombre && f === fraseConsulta; }
      }
      resultados.push({ id: doc, puntaje: puntaje + bono + (impulso && impulso.has(doc) ? IMPULSO_DE_AREA : 0), cobertura: cobertura, frase: bono, fraseHallada: fraseHallada, nombreExacto: nombreExacto,
        aciertos: aciertos.get(doc), aprox: !bono && !exactos.get(doc) });
    }
    return this.orden(resultados).slice(0, limite);
  }

  sugerir(consulta, limite) {
    if (limite === undefined) limite = 6;
    const pc = palabras(consulta);
    if (!pc.length) return [];
    let resultados = this.buscar(consulta, limite, true);
    const ultima = pc[pc.length - 1];
    if (ultima.length >= 3 && !PALABRAS_VACIAS.has(ultima)) {
      const inicio = ultima.length > 4 ? ultima.slice(0, -1) : ultima;
      const completadas = (this.porInicial.get(ultima.slice(0, 2)) || []).filter((t) => t.startsWith(inicio));
      const vistos = new Set(resultados.map((r) => r.id));
      const base = pc.slice(0, -1).join(" ");
      for (const termino of completadas.slice(0, 4)) {
        for (const r of this.buscar(base + " " + termino, limite)) {
          if (!vistos.has(r.id)) {
            vistos.add(r.id);
            r.puntaje *= 0.8;
            resultados.push(r);
          }
        }
      }
      resultados = resultados.sort((p, q) => q.puntaje - p.puntaje);
    }
    return resultados.slice(0, limite).map((r) => {
      const t = this.tramites.get(r.id);
      return { id: r.id, numero: t.numero, nombre: t.nombre, area: t.area };
    });
  }
}

// --------------------------------------------------------------- asistente
const PUNTAJE_MINIMO = 3.0;
const ASPECTOS = {
  requisitos: {
    titulo: "Requisitos", campos: [["requisitos", null]],
    frases: ["requisitos", "requisito", "que necesito", "que se necesita", "que necesita", "que piden",
      "que me piden", "que ocupo", "que se ocupa", "que debo llevar", "que tengo que llevar",
      "que hay que llevar", "que llevo", "que se requiere", "que requiero", "que documentos",
      "cuales documentos", "documentos necesito", "documentos piden", "documentos se necesitan",
      "documentos para", "papeles", "que papeles", "que pide", "que pidan", "que tengo que presentar",
      "que debo presentar", "que hay que presentar", "que necesito llevar", "que tengo que traer", "que hay que traer",
      "que debo traer", "que traigo", "que documentacion", "documentacion"],
  },
  costo: {
    titulo: "Costo", campos: [["costo", null]],
    frases: ["cuanto cuesta", "cuanto cuestan", "costo", "costos", "precio", "cuanto cobran", "cuanto me cobran",
      "cuanto es", "cuanto sale", "cuanto vale", "cuanto se paga", "cuanto pago", "cuanto hay que pagar",
      "tarifa", "es gratis", "es gratuito", "tiene costo", "cuanto seria", "cuanto me cuesta", "cuanto me sale",
      "cuanto voy a pagar", "cuanto tengo que pagar", "cuanto debo pagar", "hay que pagar", "se paga", "se cobra",
      "cobran", "cuesta", "caro", "barato", "cuanto dinero", "que precio", "que costo", "sin costo", "gratis", "gratuito"],
  },
  lugar: {
    titulo: "Dónde y en qué horario",
    campos: [["area", "Área"], ["domicilio", "Domicilio"], ["horario", "Horario"], ["telefono", "Teléfono"], ["correo", "Correo"]],
    frases: ["donde", "en donde", "a donde", "adonde", "ubicacion", "cual es la direccion", "que direccion",
      "oficina", "oficinas", "que horario", "horario de atencion", "horarios de atencion", "en que horario",
      "cual es el horario", "horario", "horarios", "a que hora", "a que horas", "que dias", "abren", "cierran",
      "atienden", "con quien", "a que area", "que area", "que dependencia", "direccion", "domicilio",
      "como llego", "como llegar", "hasta que hora", "los sabados", "sabados", "sabado", "domingos", "domingo",
      "fines de semana", "fin de semana", "en la tarde", "por la tarde", "en la manana", "por la manana", "abierto",
      "donde pago", "donde se paga", "donde pagar", "en donde pago", "donde lo pago"],
  },
  tiempo: {
    titulo: "Tiempo de respuesta", campos: [["tiempo_respuesta", null]],
    frases: ["cuanto tarda", "cuanto tardan", "cuanto tiempo", "cuantos dias", "tiempo de respuesta",
      "en cuanto tiempo", "cuanto se tarda", "cuanto demora", "cuando me lo entregan", "cuando esta listo",
      "tardan", "se tardan", "cuanto se tardan", "tarda", "se tarda", "demoran", "demora", "cuando me lo dan",
      "el mismo dia", "mismo dia", "cuando sale", "cuando queda", "es rapido", "rapido"],
  },
  vigencia: {
    titulo: "Vigencia", campos: [["vigencia", null]],
    frases: ["vigencia", "cuanto dura", "cuando vence", "cuando caduca", "cada cuanto se renueva", "por cuanto tiempo sirve",
      "cada cuando se renueva", "cada cuando", "cada cuanto", "se renueva", "vence", "caduca", "cuanto tiempo dura",
      "cuanto tiempo sirve", "por cuanto tiempo"],
  },
  contacto: {
    titulo: "Contacto", campos: [["telefono", "Teléfono"], ["correo", "Correo"], ["area", "Área"]],
    frases: ["correo", "email", "e mail", "contacto", "a quien escribo", "telefono", "telefonos", "a que numero",
      "numero de telefono", "numero telefonico", "llamo", "llamar", "marcar", "whatsapp", "a quien llamo"],
  },
  modalidad: {
    titulo: "Modalidad", campos: [],
    frases: ["en linea", "por internet", "por linea", "es digital", "tramite digital", "desde mi casa",
      "es presencial", "en persona", "tengo que ir", "hay que ir"],
  },
  fundamento: {
    titulo: "Fundamento jurídico", campos: [["fundamento_tramite", "Del trámite"], ["fundamento_requisitos", "De los requisitos"]],
    frases: ["fundamento", "fundamento juridico", "que ley", "en que ley", "base legal", "articulo"],
  },
  documento: {
    titulo: "Documento que se entrega", campos: [["documento_generado", null]],
    frases: ["que me dan", "que me entregan", "que documento me dan", "que obtengo", "que entregan"],
  },
  cita: {
    titulo: "Cita", campos: [],
    frases: ["necesito cita", "se necesita cita", "con cita", "sin cita", "previa cita", "sacar cita", "hacer cita", "agendar cita",
      "agendar", "cita", "citas"],
  },
};
/** Las frases de todos los aspectos, de la más larga a la más corta: «por cuánto tiempo sirve» antes que «cuánto tiempo». */
const FRASES_DE_ASPECTO = Object.keys(ASPECTOS)
  .flatMap((aspecto) => ASPECTOS[aspecto].frases.map((f) => [f, aspecto]))
  .sort((p, q) => q[0].length - p[0].length);
const DATOS_QUE_TAMBIEN_SON_NOMBRE = new Set(["domicilio", "direccion", "horario", "horarios", "telefono", "correo"]);
/** Palabras que acompañan a una pregunta sobre un dato y no nombran un trámite: «¿y cuánto me cobran ahí?». */
const RELLENO_DE_PREGUNTA = new Set((
  "y o pues entonces me lo la le les se te nos dan den da dar dices decir dime diga digame sabes sabe puedes puede podria " +
  "tienen tiene hay algo eso esto ese esta este es son seria sera queda quedan ubicado ubicada ubican llevo llevar lleva " +
  "traer traigo presentar pide piden pida pidan voy ir vaya acudir acudo muy mas menos aproximadamente tambien " +
  "ahi alla aqui ahora cuanto cuanta cuantos cuantas cual cuales que como cuando tengo a de del el los las un una por para en al " +
  "si no ya solo nada tramite tramites tramitar tramito hace hacer hago sacar saco sacarlo sacarla ello el ella"
).split(" "));
const sinRelleno = (texto) => texto.split(" ").filter((p) => p && !RELLENO_DE_PREGUNTA.has(p)).join(" ");
const SALUDOS = new Set(["hola", "buenas", "buenos dias", "buen dia", "buenas tardes", "buenas noches", "que tal", "hola buenas tardes",
  "hola buenos dias", "hola buenas", "hey", "saludos"]);
const GRACIAS = new Set(["gracias", "muchas gracias", "mil gracias", "ok gracias", "gracias muy amable", "muy amable", "perfecto gracias",
  "ok", "vale", "listo", "de acuerdo", "perfecto", "excelente"]);
const DESPEDIDAS = new Set(["adios", "hasta luego", "bye", "nos vemos", "es todo", "seria todo", "es todo gracias", "nada mas"]);
const AYUDA = new Set(["ayuda", "que puedes hacer", "como funciona", "como funcionas", "que haces", "para que sirves", "instrucciones",
  "menu", "inicio", "opciones", "no entiendo", "no entendi", "no le entiendo", "no te entiendo", "no comprendo", "no se", "no se que hacer",
  "que hago", "como le hago", "explicame", "como te uso", "que sabes hacer", "en que me ayudas", "en que me puedes ayudar", "que puedo preguntar"]);
// Para reconocer la charla aunque venga con cortesías: «buenos días, señorita», «muchas gracias, joven».
const CORTESIAS = new Set(("joven senorita senor senora seno don dona licenciado licenciada lic amigo amiga jefe jefa disculpe disculpa perdon oiga oye " +
  "mire fijese por favor porfa porfavor usted a de la el y muy una un tengo que es le lo se te me su tu mi pues eh mmm ah oh ustedes todos todo").split(" "));
const P_SALUDO = new Set("hola holaa holi buenas buenos buen dia dias tardes tarde noches noche tal hey saludos como esta estas estan".split(" "));
const P_GRACIAS = new Set("gracias muchas muchisimas mil amable amables agradezco agradecido agradecida agradecemos bendiciones igualmente".split(" "));
const P_ACUSE = new Set("ok okay okey vale listo perfecto excelente entendido enterado bien sale va claro genial super si".split(" "));
const P_ADIOS = new Set("adios bye chao chau".split(" "));
const P_PREGUNTA = new Set("pregunta preguntas duda dudas consulta preguntar preguntarle".split(" "));
const P_NEGACION = new Set("no nada mas ninguno ninguna seria".split(" "));
const FRASES_ADIOS = ["hasta luego", "hasta pronto", "hasta manana", "nos vemos", "es todo", "seria todo", "nada mas", "eso es todo"];
/** Qué clase de charla es un mensaje sin petición: "ayuda", "saludo", "gracias", "despedida" o null si pide algo. */
function clasificarCharla(n) {
  if (!n || AYUDA.has(n)) return "ayuda";
  if (SALUDOS.has(n)) return "saludo";
  if (GRACIAS.has(n)) return "gracias";
  if (DESPEDIDAS.has(n)) return "despedida";
  const ps = n.split(" ");
  if (ps.length > 10) return null;
  let saludo = 0, gracias = 0, acuse = 0, adios = 0, pregunta = 0, negacion = 0, cortesia = 0;
  for (const p of ps) {
    if (P_ADIOS.has(p)) adios += 1;
    else if (P_GRACIAS.has(p)) gracias += 1;
    else if (P_PREGUNTA.has(p)) pregunta += 1;
    else if (P_SALUDO.has(p)) saludo += 1;
    else if (P_ACUSE.has(p)) acuse += 1;
    else if (P_NEGACION.has(p)) negacion += 1;
    else if (p === "hasta" || p === "luego" || p === "pronto" || p === "vemos" || p === "nos" || p === "manana") cortesia += 0;
    else if (CORTESIAS.has(p)) cortesia += 1;
    else return null;
  }
  const texto = " " + n + " ";
  if (adios || FRASES_ADIOS.some((f) => texto.includes(" " + f + " "))) return "despedida";
  if (ps.includes("gracias") || ps.includes("agradezco") || ps.includes("amable") || ps.includes("amables") || ps.includes("bendiciones")) return "gracias";
  if (pregunta) return "saludo";
  if (ps.some((p) => ["hola", "holaa", "holi", "buenas", "buenos", "buen", "hey", "saludos"].includes(p))) return "saludo";
  if (negacion && !saludo) return "gracias";
  if (acuse) return "gracias";
  return saludo || cortesia ? "saludo" : null;
}
const TEXTOS = {
  ventanilla: {
    bienvenida: "Soy el asistente del catálogo de trámites y servicios ({total} trámites). " +
      "Escribe lo que necesita la persona con sus propias palabras, por ejemplo «quiero sacar mi acta» " +
      "o «no sirve la lámpara de mi calle». También puedes preguntar «¿cuánto cuesta?», " +
      "«¿qué requisitos pide?» o «¿dónde es?» sobre el trámite que estés viendo.",
    saludo: "Hola. ¿Qué trámite o servicio necesita la persona?",
    gracias: "Con gusto. Puedes escribir otro trámite cuando quieras.",
    cual: "¿De qué trámite? Escribe su nombre o lo que necesita la persona.",
    opciones: "Hay varios trámites que pueden corresponder. ¿Cuál necesita la persona?",
    duda: "No estoy seguro de cuál es. Esto es lo más parecido que hay en el catálogo:",
    nada: "No encontré un trámite municipal para «{mensaje}». Prueba con otras palabras " +
      "(por ejemplo, lo que la persona quiere lograr) o búscalo en el catálogo por dependencia.",
  },
  ciudadano: {
    bienvenida: "Hola. Soy el asistente de trámites y servicios del Ayuntamiento. Escriba con sus palabras " +
      "lo que necesita, por ejemplo «quiero sacar mi acta de nacimiento» o «no sirve la lámpara de mi calle». " +
      "Le digo los requisitos, el costo y a dónde acudir.",
    saludo: "Hola. ¿Qué trámite o servicio necesita?",
    gracias: "Con gusto. Si necesita otro trámite, escríbalo.",
    cual: "¿De qué trámite? Escriba su nombre o lo que necesita.",
    opciones: "Encontré varios trámites parecidos. ¿Cuál necesita?",
    duda: "No estoy seguro de cuál es. Esto es lo más parecido que hay en el catálogo:",
    nada: "No encontré un trámite municipal para «{mensaje}». Intente con otras palabras o describa lo que quiere lograr.",
  },
};
const EJEMPLOS = ["Acta de nacimiento", "Licencia de manejo", "Abrir un negocio", "Contratar agua", "Permiso para construir"];
const ALIAS_AREAS = [
  ["catastro", "catastro"], ["panteon", "panteones"], ["panteones", "panteones"], ["transito", "movilidad y transporte"],
  ["transito municipal", "movilidad y transporte"], ["movilidad", "movilidad y transporte"], ["proteccion civil", "proteccion civil"],
  ["reglamentos", "reglamentos y espectaculos"], ["reglamentos y espectaculos", "reglamentos y espectaculos"], ["ecologia", "ecologia"],
  ["medio ambiente", "ecologia"], ["instituto de la mujer", "instituto municipal de la mujer"], ["immujer", "instituto municipal de la mujer"],
  ["instituto de la juventud", "instituto municipal de la juventud"], ["imjuve", "instituto municipal de la juventud"],
  ["desarrollo urbano", "desarrollo urbano y obras publicas"], ["obras publicas", "desarrollo urbano y obras publicas"],
  ["seguridad publica", "seguridad publica"], ["servicios publicos", "servicios publicos"], ["salud municipal", "salud municipal"],
  ["finanzas", "administracion y finanzas"], ["tesoreria", "administracion y finanzas"], ["desarrollo economico", "desarrollo economico sostenible"],
  ["deportes", "promocion deportiva"], ["deporte", "promocion deportiva"], ["mercados", "direccion de mercados"],
  ["registro civil", "registro civil"], ["grupos vulnerables", "grupos vulnerables y migrantes"], ["ingresos", "direccion de ingresos"],
  ["via publica", "via publica"], ["gobernacion", "gobernacion"], ["desarrollo rural", "desarrollo rural"],
  ["saneamiento", "saneamiento basico"], ["alumbrado", "alumbrado publico"], ["areas verdes", "areas verdes"],
  ["capama", "capama"], ["agua potable", "capama"], ["comision de agua", "capama"], ["dif", "dif"], ["dif municipal", "dif"], ["dif acapulco", "dif"],
  ["transito y vialidad", "movilidad y transporte"],
  ["turismo", "turismo municipal"], ["rastro", "direccion de rastro"], ["rastro municipal", "direccion de rastro"],
  ["juventud", "instituto municipal de la juventud"], ["mujer", "instituto municipal de la mujer"], ["limpia", "saneamiento basico"],
  ["urbanismo", "desarrollo urbano y obras publicas"], ["sanidad", "fomento sanitario"],
  ["regulacion sanitaria", "fomento sanitario"],
  ["economia", "desarrollo economico sostenible"], ["fomento economico", "desarrollo economico sostenible"], ["panteon municipal", "panteones"],
  ["panteones municipales", "panteones"], ["registro civil municipal", "registro civil"], ["oficialia del registro civil", "registro civil"],
  ["reglamentos municipales", "reglamentos y espectaculos"], ["fiscalizacion", "fiscalizacion"],
];
const RELLENO_AREA = new Set(["direccion", "secretari", "coordinacion", "general", "institut", "oficin", "departament", "are", "dependenci", "jefatur"]);
const PREFIJOS_AREA = new RegExp(
  "^(secretaria|subsecretaria|direccion general|direccion|coordinacion general|coordinacion|instituto municipal|" +
    "centro municipal|jefatura|departamento)\\s+(de la|de los|de las|del|de|para la|para el)\\s+"
);
const fraseTerminos = (texto) => " " + terminos(texto).join(" ") + " ";
const fraseLiteral = (texto) => " " + normalizar(texto) + " ";
const junta = (texto) => String(texto).split(/\s+/).filter(Boolean).join(" ");
const deCiudadano = (origen) => origen === "ciudadano" || (origen || "").startsWith("canal:");
const llevaMontos = (costo) => (costo || "").includes("$") || (costo || "").includes("UMA");

class Asistente {
  constructor(datos) {
    this.notaCostos = datos.nota_costos || "";
    // Palabras de guías, orientaciones, áreas y de las propias preguntas: también se reconocen mal escritas.
    const extras = [];
    for (const g of datos.guias_frases || []) extras.push([g.titulo + ", " + g.frases, 2]);
    for (const o of datos.orientaciones || []) extras.push([o.frases, 1]);
    for (const a of datos.areas_bd || []) extras.push([a.nombre + " " + a.secretaria + " " + (a.siglas || ""), 1]);
    for (const [alias] of ALIAS_AREAS) extras.push([alias, 1]);
    extras.push([FRASES_DE_ASPECTO.map((f) => f[0]).join(" "), 0.5]);
    extras.push([[...SALUDOS, ...GRACIAS, ...DESPEDIDAS, ...AYUDA, ...P_SALUDO, ...P_GRACIAS, ...P_ACUSE].join(" "), 0.5]);
    this.indice = new Indice(datos.tramites, datos.sinonimos, extras);
    this.porNumero = new Map(datos.tramites.map((t) => [t.numero, t]));
    this.orientaciones = [];
    this.emergencias = [];
    for (const o of datos.orientaciones) {
      if (o.tipo === "emergencia") {
        const fr = o.frases.split(",").map(fraseLiteral).filter((f) => f.trim());
        this.emergencias.push([fr, { titulo: o.titulo, texto: o.respuesta, numeros: o.numeros }]);
      } else {
        const fr = o.frases.split(",").map(fraseTerminos).filter((f) => f.trim());
        this.orientaciones.push([fr, o.respuesta]);
      }
    }
    this.armarAreas(datos.tramites, datos.areas_bd);
    this.armarGuias(datos.guias, datos.guias_frases);
  }

  armarGuias(guias, frases) {
    this.guias = new Map();
    this.frasesGuia = [];
    for (const g of frases) {
      const guia = guias[String(g.id)];
      this.guias.set(g.id, guia);
      for (const fr of [g.titulo].concat(g.frases.split(","))) {
        const f = fraseTerminos(fr);
        if (nPalabras(f) >= 2 || (f.trim() && nPalabras(normalizar(fr)) === 1)) this.frasesGuia.push([f, g.id]);
      }
    }
    this.frasesGuia.sort((p, q) => q[0].length - p[0].length);
  }

  /** La guía que corresponde a la pregunta y la frase que la activó, o null. */
  guiaDe(fraseTotal) {
    for (const [f, id] of this.frasesGuia) if (fraseTotal.includes(f)) return [this.guias.get(id), f];
    return null;
  }

  /** El aviso de emergencia que corresponde a lo escrito (con la frase que lo activó), o null. */
  avisoDe(mensaje) {
    const literal = fraseLiteral(mensaje);
    for (const [frases, aviso] of this.emergencias) {
      const activo = frases.find((f) => literal.includes(f));
      if (activo) return Object.assign({ activo: activo.trim() }, aviso);
    }
    return null;
  }

  armarAreas(tramites, areas) {
    this.areas = new Map();
    const k = (sec, nombre) => sec + "\u0001" + nombre;
    for (const a of areas) {
      this.areas.set(k(a.secretaria, a.nombre), {
        secretaria: a.secretaria, area: a.nombre, domicilio: a.domicilio, horario: a.horario,
        correo: a.correo, telefono: a.telefono, mapa: a.mapa, ids: [],
      });
    }
    for (const t of tramites) this.areas.get(k(t.secretaria, t.area)).ids.push(t.id);
    this.alias = new Map();
    const registrar = (alias, claves) => {
      const f = fraseTerminos(alias);
      if (f.trim() && claves.length && !this.alias.has(f)) this.alias.set(f, claves);
    };
    const porSecretaria = new Map();
    for (const [c, a] of this.areas) {
      if (!porSecretaria.has(a.secretaria)) porSecretaria.set(a.secretaria, []);
      porSecretaria.get(a.secretaria).push(c);
    }
    for (const [c, a] of this.areas) {
      const nombre = normalizar(a.area);
      registrar(nombre, [c]);
      registrar(nombre.replace(PREFIJOS_AREA, ""), [c]);
    }
    for (const a of areas) if (normalizar(a.siglas || "").length >= 3) registrar(normalizar(a.siglas), [k(a.secretaria, a.nombre)]);
    for (const [secretaria, claves] of porSecretaria) {
      const nombre = normalizar(secretaria);
      registrar(nombre, claves);
      registrar(nombre.replace(PREFIJOS_AREA, ""), claves);
    }
    for (const [alias, trozo] of ALIAS_AREAS) {
      let claves = [];
      for (const [c, a] of this.areas) if (normalizar(a.area).includes(trozo)) claves.push(c);
      if (!claves.length) for (const [c, a] of this.areas) if (normalizar(a.secretaria).includes(trozo)) claves.push(c);
      if (claves.length) this.alias.set(fraseTerminos(alias), claves);
    }
  }

  /** Los trámites de la dependencia que la pregunta nombra de paso («el visto bueno de protección civil para mi local»). */
  delAreaNombrada(fraseTotal) {
    let mejor = null;
    for (const [alias, claves] of this.alias) {
      // Solo nombres de dos o más palabras («protección civil», «registro civil»): una sola («ingresos», «mercado») es ambigua.
      if (nPalabras(alias) < 2 || !fraseTotal.includes(alias) || fraseTotal === alias) continue;
      if (!mejor || alias.length > mejor[0].length) mejor = [alias, claves];
    }
    if (!mejor) return null;
    const ids = new Set();
    for (const c of mejor[1]) for (const id of this.areas.get(c).ids) ids.add(id);
    return ids.size && ids.size < this.indice.tramites.size / 3 ? ids : null;
  }

  areaDe(f) {
    if (this.alias.has(f)) return this.alias.get(f);
    const partes = f.split(" ").filter(Boolean);
    const sinRelleno = partes.filter((p) => !RELLENO_AREA.has(p));
    if (sinRelleno.length && sinRelleno.length < partes.length) return this.alias.get(" " + sinRelleno.join(" ") + " ") || null;
    return null;
  }

  static nombreCorto(t) {
    const nombre = junta(t.nombre);
    const corto = nombre.split(/,? (?:con|en) las (?:siguientes )?modalidades|:/)[0].trim();
    return corto.length >= 8 ? corto : nombre;
  }

  static resumen(t) {
    return { id: t.id, numero: t.numero, nombre: junta(t.nombre), area: t.area };
  }

  static modalidad(t) {
    const partes = [];
    if (t.presencial === "Sí") partes.push("presencial");
    if (t.digital === "Sí") partes.push("en línea");
    if (!partes.length) return "El catálogo no indica la modalidad de este trámite.";
    return "Se realiza de forma " + partes.join(" y ") + ".";
  }

  textoAspecto(t, aspecto) {
    if (aspecto === "modalidad") {
      const enlace = (t.enlace || "").trim();
      return Asistente.modalidad(t) + (enlace ? "\nTrámite en línea: " + enlace : "");
    }
    // A quién preguntar cuando el catálogo no trae el dato.
    const contacto = [(t.telefono || "").trim() ? "Teléfono: " + t.telefono.trim() : "", (t.horario || "").trim() ? "Horario: " + junta(t.horario) : ""].filter(Boolean);
    const confirmar = contacto.length ? "\nPuede confirmarlo en " + (t.area || "el área responsable") + ". " + contacto.join(". ") + "." : "";
    if (aspecto === "cita") {
      // Si la ficha habla de citas, se dice lo que dice; si no, se dice con franqueza que el catálogo no lo indica.
      const renglones = [t.informacion, t.requisitos, t.horario, t.tiempo_respuesta].join("\n").split("\n").map((l) => l.trim())
        .filter((l) => /\bcitas?\b/.test(normalizar(l))).slice(0, 2);
      if (renglones.length) return "La ficha del trámite dice:\n" + renglones.join("\n");
      return "El catálogo no indica si este trámite requiere cita." + confirmar;
    }
    const lineas = [];
    for (const [campo, etiqueta] of ASPECTOS[aspecto].campos) {
      const valor = (t[campo] || "").trim();
      if (!valor) continue;
      lineas.push(etiqueta ? etiqueta + ": " + valor : valor);
    }
    if (aspecto === "contacto" && !(t.telefono || "").trim()) lineas.unshift("El catálogo no tiene teléfono registrado para esta área.");
    if (aspecto === "costo" && llevaMontos(t.costo) && this.notaCostos) lineas.push(this.notaCostos);
    return lineas.join("\n") || "El catálogo no tiene este dato para el trámite." + (aspecto === "contacto" || aspecto === "lugar" ? "" : confirmar);
  }

  responder(mensaje, contextoId, origen, escrito, registrar) {
    mensaje = (mensaje || "").trim().slice(0, 500);
    origen = origen || "ventanilla";
    // Antes de buscar se arregla lo escrito (faltas, abreviaturas, palabras pegadas). Un número se deja tal cual.
    const arreglo = /^[\d\s]*$/.test(mensaje) ? { interna: mensaje, visible: mensaje, cambio: false, entendido: "" } : this.indice.corregir(mensaje);
    const aviso = this.avisoDe(mensaje) || this.avisoDe(arreglo.visible) || this.avisoDe(arreglo.interna);
    const r = this.contestar(aviso ? arreglo.interna : this.indice.expandir(arreglo.interna), contextoId || null, origen, registrar, mensaje, arreglo.visible);
    // Si se corrigió algo y hubo respuesta, se dice qué se entendió.
    if (arreglo.cambio && r.tipo !== "mensaje" && r.tipo !== "sin_resultado") r.corregido = arreglo.entendido;
    const seguro = r._seguro === undefined ? true : r._seguro;
    delete r._seguro;
    if (!aviso) { delete r._frase; return r; }
    const indicados = (aviso.numeros || []).filter((n) => this.porNumero.has(n)).map((n) => Asistente.resumen(this.porNumero.get(n)));
    // «Plan de emergencia» es el nombre de un trámite, no una emergencia: si las palabras que activarían el aviso
    // están dentro de la frase con que se halló el trámite y no se repiten fuera de ella, se contesta el trámite
    // sin alarmar. (No aplica a los servicios de emergencia que el propio aviso señala: ahí manda el aviso.)
    const dichas = terminos(arreglo.visible);
    const esDelTramite = r.tipo === "tramite" && r._frase && r.tramite && !(aviso.numeros || []).includes(r.tramite.numero) &&
      terminos(aviso.activo).every((x) => r._frase.includes(" " + x + " ") && dichas.filter((d) => d === x).length === 1);
    delete r._frase;
    if (esDelTramite) return r;
    r.aviso = { titulo: aviso.titulo, texto: aviso.texto };
    if (indicados.length || !seguro || r.tipo === "sin_resultado" || r.tipo === "guia") {
      Object.assign(r, { tipo: "aviso", texto: indicados.length ? "Áreas que atienden:" : "", opciones: indicados, tramite: null,
        guia: null, aspectos: [], relacionados: [], area: null, sugerencias: [], afinar: [], total_parecidos: 0, palabra: "", pendientes: [], contexto_tramite_id: null });
    }
    return r;
  }

  contestar(mensaje, contextoId, origen, registrar, original, visible) {
    const base = () => ({ tipo: "mensaje", texto: "", aviso: null, guia: null, tramite: null, aspectos: [],
      opciones: [], relacionados: [], area: null, sugerencias: [], por_sentido: false,
      contexto_tramite_id: contextoId, consulta_id: null, corregido: "", afinar: [], total_parecidos: 0, palabra: "", pendientes: [] });
    const anotar = (r) => {
      if (origen !== "prueba" && registrar) r.consulta_id = registrar(r);
      return r;
    };
    const n = normalizar(mensaje);
    const textos = TEXTOS[deCiudadano(origen) ? "ciudadano" : "ventanilla"];
    const tr = this.indice.tramites;
    const escrito = original === undefined ? mensaje : original;

    // Charla sin petición: saludos, agradecimientos y despedidas, aunque vengan con cortesías.
    const charla = clasificarCharla(n);
    if (charla === "ayuda") return Object.assign(base(), { texto: textos.bienvenida.replace("{total}", tr.size), sugerencias: EJEMPLOS.slice() });
    if (charla === "saludo") return Object.assign(base(), { texto: textos.saludo, sugerencias: EJEMPLOS.slice() });
    if (charla === "gracias") return Object.assign(base(), { texto: textos.gracias });
    if (charla === "despedida") return Object.assign(base(), { texto: "Hasta luego.", contexto_tramite_id: null });

    const m = /^(?:tramite|numero|num|no|n)?\s*(\d{1,4})$/.exec(n);
    if (m) {
      const t = this.porNumero.get(parseInt(m[1], 10));
      if (t) return anotar(this.respuestaTramite(base(), t, [], []));
    }

    const [aspectos0, resto0] = this.detectarAspectos(n);
    let aspectos = aspectos0;
    // En una pregunta sobre un dato, lo que queda después de quitar la pregunta puede traer relleno («¿y dónde queda?»).
    const resto = aspectos0.length ? sinRelleno(resto0) : resto0;
    const contexto = contextoId ? tr.get(contextoId) : null;
    const fraseResto = fraseTerminos(resto);
    const fraseTotal = fraseTerminos(mensaje);
    // Las frases de guías y orientaciones se buscan también en lo escrito tal cual («se está tirando el agua»).
    const fraseEscrita = visible === undefined || visible === mensaje ? fraseTotal : fraseTerminos(visible);

    // Solo palabras de relleno («necesito ayuda», «quiero información»): se pregunta qué necesita.
    if (!aspectos.length && !fraseTotal.trim()) return Object.assign(base(), { texto: textos.saludo, sugerencias: EJEMPLOS.slice() });

    const conGuia = this.guiaDe(fraseTotal) || (fraseEscrita !== fraseTotal ? this.guiaDe(fraseEscrita) : null);
    // Una guía contesta lo general («falleció un familiar»). Si la pregunta trae además algo concreto que un trámite
    // nombra con claridad («…y tenía un local en el mercado»), manda el trámite y la guía queda como sugerencia.
    let guiaSugerida = "";
    if (conGuia) {
      const [guia, fraseGuia] = conGuia;
      const deLaGuia = new Set(fraseGuia.split(" ").filter(Boolean));
      const aparte = unicos(fraseTotal.split(" ").filter((x) => x && !deLaGuia.has(x)));
      const hallados = aparte.length ? this.indice.buscar(mensaje, 6).slice(0, 2) : [];
      const soloAparte = aparte.length ? this.indice.buscar(aparte.join(" "), 3) : [];
      // Una sola palabra aparte solo cuenta si es poco común («cripta»), no un adorno («de comida»).
      const rara = aparte.length !== 1 || (this.indice.tf.get(aparte[0]) || new Map()).size <= 4;
      const concreto = rara && hallados.some((h) => !h.aprox && Asistente.convence(h) && h.puntaje >= 8 &&
        soloAparte.some((x) => x.id === h.id && !x.aprox && (x.frase >= 3 || x.puntaje >= 6)));
      if (!concreto) {
        const coinciden = this.indice.buscar(mensaje, 3).filter((x) => x.frase >= 5).map((x) => Asistente.resumen(tr.get(x.id)));
        return anotar(Object.assign(base(), { tipo: "guia", guia: guia, opciones: coinciden, contexto_tramite_id: null,
          texto: "«" + guia.titulo + "» lleva varios trámites. Este es el orden sugerido:" }));
      }
      guiaSugerida = guia.titulo;
    }

    const clavesArea = this.areaDe(fraseResto);
    if (clavesArea) {
      const delArea = clavesArea.reduce((s, c) => s.concat(this.areas.get(c).ids), []);
      // Un trámite que se llama igual que su área («Conservación y mantenimiento»): si preguntan un dato, es del trámite.
      // (Si solo preguntan dónde está o su teléfono, se entiende que buscan la oficina.)
      const tocayo = aspectos.some((a) => a !== "lugar" && a !== "contacto") ? this.indice.buscar(resto, 1)[0] : null;
      if (tocayo && tocayo.nombreExacto) return anotar(this.respuestaTramite(base(), tr.get(tocayo.id), aspectos, []));
      if (delArea.length > 1) return anotar(this.respuestaArea(base(), clavesArea, resto));
      // El área atiende un solo trámite: se muestra ese trámite (con el dato que se preguntó, si lo hubo).
      if (delArea.length === 1 && clavesArea.length === 1) {
        const nombre = normalizar(this.areas.get(clavesArea[0]).area);
        if ([fraseTerminos(nombre), fraseTerminos(nombre.replace(PREFIJOS_AREA, ""))].includes(fraseResto)) {
          return anotar(this.respuestaTramite(base(), tr.get(delArea[0]), aspectos, []));
        }
      }
    }

    if (aspectos.length && !fraseResto.trim()) {
      if (contexto) return anotar(this.respuestaTramite(base(), contexto, aspectos, []));
      return Object.assign(base(), { texto: textos.cual, sugerencias: EJEMPLOS.slice() });
    }

    const impulso = this.delAreaNombrada(fraseTotal);
    let resultados = this.indice.buscar(fraseResto.trim() ? resto : mensaje, 6, false, impulso);
    const completos = aspectos.length ? this.indice.buscar(mensaje, 6, false, impulso) : resultados;
    if (completos.length && completos[0].frase >= 5 && (!resultados.length || resultados[0].frase < 5 || completos[0].frase > resultados[0].frase)) {
      // El nombre de un trámite puede llevar palabras de pregunta («cambio de domicilio», «ampliación de horario»):
      // si la frase hallada usa alguna de esas palabras, la pregunta entera es el nombre del trámite.
      const delResto = new Set(fraseResto.split(" ").filter(Boolean));
      if (!aspectos.length || completos[0].fraseHallada.split(" ").some((x) => x && !delResto.has(x))) {
        resultados = completos;
        aspectos = [];
      }
    }
    // «¿Dónde saco el cambio de domicilio?»: «domicilio» se tomó por pregunta, pero es parte del nombre. Si la frase
    // entera cubre todo y puntúa claramente mejor, se usa (y se conserva lo que se preguntó).
    if (aspectos.length && completos.length && Asistente.convence(completos[0]) && !completos[0].aprox && completos[0].cobertura === 1 &&
      completos[0].puntaje >= 8 && (!resultados.length || completos[0].puntaje >= 1.3 * resultados[0].puntaje)) {
      resultados = completos;
    }
    const mejor = resultados.length ? resultados[0] : null;

    // Pregunta de seguimiento con palabras de más («¿y cuánto me cobran ahí?»): si lo demás no nombra con
    // claridad otro trámite, la pregunta es sobre el que se está viendo.
    if (aspectos.length && contexto && !(mejor && (mejor.frase >= 5 || (Asistente.convence(mejor) && mejor.cobertura === 1 && !mejor.aprox)))) {
      return anotar(this.respuestaTramite(base(), contexto, aspectos, []));
    }

    if (!(mejor && mejor.frase >= 5)) {
      for (const [frases, respuesta] of this.orientaciones) {
        if (frases.some((f) => fraseTotal.includes(f) || fraseEscrita.includes(f))) {
          return anotar(Object.assign(base(), { tipo: "orientacion", texto: respuesta,
            opciones: resultados.slice(0, 3).filter((x) => x.puntaje >= 8).map((x) => Asistente.resumen(tr.get(x.id))) }));
        }
      }
    }

    if (!mejor || !Asistente.convence(mejor)) {
      // Preguntó un dato («¿cuánto cuesta?») de algo que no se reconoce: se pregunta de qué trámite.
      if (aspectos.length && !contexto && !fraseResto.trim()) return Object.assign(base(), { texto: textos.cual, sugerencias: EJEMPLOS.slice() });
      return anotar(Object.assign(base(), { tipo: "sin_resultado", contexto_tramite_id: contextoId,
        texto: textos.nada.replace("{mensaje}", escrito), sugerencias: EJEMPLOS.slice(0, 3) }));
    }

    const segundo = resultados.length > 1 ? resultados[1].puntaje : 0.0;
    const ventaja = segundo ? mejor.puntaje / segundo : 99.0;
    const directo = (mejor.frase >= 5 && ventaja >= 1.25) || (mejor.puntaje >= 8 && ventaja >= 1.6);
    const parecidos = resultados.slice(1).filter((x) => x.puntaje >= Math.max(PUNTAJE_MINIMO, 0.4 * mejor.puntaje) && Asistente.convence(x));
    const conGuiaSugerida = (r) => { if (guiaSugerida) r.sugerencias = r.sugerencias.concat([guiaSugerida]); return r; };

    if (directo) {
      const relacionados = parecidos.slice(0, 3).map((x) => Asistente.resumen(tr.get(x.id)));
      const r = this.respuestaTramite(base(), tr.get(mejor.id), aspectos, relacionados);
      if (mejor.frase >= 5) r._frase = mejor.fraseHallada;
      return anotar(conGuiaSugerida(r));
    }
    const opciones = [mejor].concat(parecidos).slice(0, 5).map((x) => Asistente.resumen(tr.get(x.id)));
    const seguro = mejor.frase > 0 || mejor.cobertura === 1;
    if (opciones.length === 1 && (mejor.frase > 0 || mejor.puntaje >= 6)) {
      return anotar(conGuiaSugerida(this.respuestaTramite(base(), tr.get(mejor.id), aspectos, [])));
    }
    const r = Object.assign(base(), { tipo: "opciones", opciones: opciones, _seguro: seguro, pendientes: aspectos.slice(),
      texto: seguro && opciones.length > 1 ? textos.opciones : textos.duda });
    // Una sola palabra que abarca muchos trámites («permiso», «constancia»): se ayuda a afinar la búsqueda.
    const unica = unicos(terminos(fraseResto.trim() ? resto : mensaje));
    if (unica.length === 1 && !aspectos.length) {
      const amplio = this.afinar(unica[0]);
      if (amplio) {
        const escrita = palabras(fraseResto.trim() ? resto : mensaje).find((p) => !PALABRAS_VACIAS.has(p) && raiz(p) === unica[0]);
        Object.assign(r, { afinar: amplio.frases, total_parecidos: amplio.total, palabra: escrita || unica[0] });
      }
    }
    return anotar(conGuiaSugerida(r));
  }

  /**
   * Para una palabra que nombra muchos trámites: cuántos son y frases cortas, de áreas distintas, con las que
   * la persona puede afinar («licencia de manejo», «licencia de funcionamiento», «licencia de construcción»).
   */
  afinar(termino) {
    const hallados = this.indice.buscar(termino, 80).filter((x) => !x.aprox);
    const conNombre = [];
    for (const x of hallados) {
      const t = this.indice.tramites.get(x.id);
      const frases = [t.nombre_ciudadano || ""].concat((t.palabras_clave || "").split(","), [Asistente.nombreCorto(t)]).map((f) => junta(f)).filter((f) => {
        const ps = palabras(f);
        return ps.length >= 2 && ps.length <= 5 && f.length <= 42 && terminos(f).includes(termino) && !/[():]/.test(f);
      });
      if (!frases.length) continue;
      // Se prefiere la frase que empieza con la palabra buscada: «licencia de manejo» antes que «perdí mi licencia».
      const empieza = frases.find((f) => terminos(f)[0] === termino);
      conNombre.push({ frase: empieza || frases[0], empieza: Boolean(empieza), area: t.area, clave: terminos(empieza || frases[0]).join(" ") });
    }
    if (conNombre.length < 7) return null;
    const frases = [];
    const vistas = new Set();
    const areas = new Set();
    // Primero una frase por área de las que empiezan con la palabra; luego las demás, hasta juntar seis.
    for (const pasada of [1, 2, 3]) {
      for (const c of conNombre) {
        if (frases.length >= 6) break;
        if (vistas.has(c.clave) || (pasada === 1 && (!c.empieza || areas.has(c.area))) || (pasada === 2 && !c.empieza)) continue;
        vistas.add(c.clave);
        areas.add(c.area);
        frases.push(c.frase.charAt(0).toUpperCase() + c.frase.slice(1));
      }
    }
    return { total: conNombre.length, frases: frases };
  }

  detectarAspectos(n) {
    let texto = " " + n + " ";
    const hallados = new Set();
    const nombraUnArea = /\b(direccion|oficina|oficinas) (general |especializada |municipal )?(de|del)\b/.test(n) || /^(direccion|coordinacion|secretaria|subsecretaria|instituto) /.test(n);
    for (const [f, aspecto] of FRASES_DE_ASPECTO) {
      if (f === "direccion" && nombraUnArea) continue;
      // «cambio de domicilio», «ampliación de horario»: ahí la palabra es parte del nombre de un trámite, no una pregunta.
      if (DATOS_QUE_TAMBIEN_SON_NOMBRE.has(f) && texto.includes(" de " + f + " ")) continue;
      if (!texto.includes(" " + f + " ")) continue;
      hallados.add(aspecto);
      texto = texto.split(" " + f + " ").join(" ").replace(/\s+/g, " ");
      if (!texto.startsWith(" ")) texto = " " + texto;
      if (!texto.endsWith(" ")) texto += " ";
    }
    return [Object.keys(ASPECTOS).filter((a) => hallados.has(a)), texto.split(" ").filter(Boolean).join(" ")];
  }

  respuestaTramite(base, t, aspectos, relacionados) {
    const nombre = Asistente.nombreCorto(t);
    const detalle = aspectos.map((a) => ({ clave: a, titulo: ASPECTOS[a].titulo, texto: this.textoAspecto(t, a) }));
    const pendientes = ["requisitos", "costo", "lugar", "tiempo"].filter((a) => !aspectos.includes(a));
    const preguntas = { requisitos: "¿Qué requisitos pide?", costo: "¿Cuánto cuesta?", lugar: "¿Dónde y en qué horario?", tiempo: "¿Cuánto tarda?" };
    return Object.assign(base, { tipo: "tramite", texto: detalle.length ? "Sobre «" + nombre + "»:" : "Este es el trámite:", tramite: t,
      aspectos: detalle, relacionados: relacionados, sugerencias: pendientes.map((a) => preguntas[a]), contexto_tramite_id: t.id });
  }

  respuestaArea(base, claves, resto) {
    const areas = claves.map((c) => this.areas.get(c));
    const ids = [];
    for (const a of areas) ids.push(...a.ids);
    const principal = areas[0];
    const nombre = areas.length === 1 ? principal.area : principal.secretaria;
    const tr = this.indice.tramites;
    const tramites = ids.map((i) => Asistente.resumen(tr.get(i)));
    const otros = this.indice.buscar(resto, 4).filter((x) => x.frase >= 5 && !ids.includes(x.id)).map((x) => Asistente.resumen(tr.get(x.id)));
    const ficha = {
      nombre: nombre, secretaria: principal.secretaria,
      areas: areas.map((a) => ({ area: a.area, domicilio: a.domicilio, horario: a.horario, correo: a.correo, telefono: a.telefono, mapa: a.mapa, total: a.ids.length })),
      tramites: tramites,
    };
    const texto = areas.length === 1
      ? nombre + " atiende " + ids.length + " trámites del catálogo."
      : nombre + " tiene " + areas.length + " áreas con " + ids.length + " trámites en el catálogo.";
    return Object.assign(base, { tipo: "area", texto: texto, area: ficha, relacionados: otros, contexto_tramite_id: null });
  }

  /** ¿El resultado es lo bastante bueno para mostrarlo? Si solo coincide por parecido, se le exige más. */
  static convence(r) {
    return r.puntaje >= PUNTAJE_MINIMO && (r.cobertura > 0.5 || r.frase > 0 || (r.puntaje >= 4.5 && r.cobertura >= 0.4)) && (!r.aprox || r.puntaje >= 6);
  }
}

export { Asistente, Indice, normalizar, terminos, sinAcentos, distancia, fonetica, COMUNES };
