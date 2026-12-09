// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Buscador y asistente del catálogo.
 *
 * Es la traducción línea por línea de los módulos texto, buscador y chatbot de la versión 1.12.1 (Python).
 * Se conserva sin retoques para que conteste exactamente lo mismo: `pruebas/asistente.test.ts` lo compara
 * contra miles de respuestas reales de la 1.12.1. Por eso la comprobación de tipos está relajada en este
 * archivo; la interfaz con tipos que usa el resto del sistema está en `nucleo/index.ts`.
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
    "acapulco municipio municipal ayuntamiento"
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
    if (quitarVacias !== false && PALABRAS_VACIAS.has(p)) continue;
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

// --------------------------------------------------------------- buscador
const PESOS = [
  ["nombre", 4.0], ["nombre_ciudadano", 4.0], ["palabras_clave", 4.0], ["documento_generado", 1.5],
  ["area", 1.2], ["secretaria", 0.8], ["informacion", 1.2], ["requisitos", 0.25],
];
const K1 = 1.4, B = 0.45;
const unicos = (lista) => Array.from(new Set(lista));
const clave = (lista) => lista.join("\u0001");
const nPalabras = (frase) => frase.split(" ").filter(Boolean).length;
const frase = (texto) => " " + terminos(texto).join(" ") + " ";

class Indice {
  constructor(tramites, sinonimos) {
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
  }

  variantes(termino) {
    if (this.cacheVariantes.has(termino)) return this.cacheVariantes.get(termino);
    const encontradas = new Map();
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
        }
      }
    }
    if (!encontradas.size && termino.length >= 5) {
      const corte = termino.length >= 6 ? 0.84 : 0.8;
      const parecidos = this.vocabulario.filter((v) => v[0] === termino[0] && Math.abs(v.length - termino.length) <= 2);
      for (const candidato of masParecidas(termino, parecidos, 3, corte)) {
        if (!encontradas.has(candidato)) encontradas.set(candidato, 0.65);
      }
    }
    for (const equivalente of this.sinonimos.get(termino) || []) {
      if (this.tf.has(equivalente)) encontradas.set(equivalente, Math.max(encontradas.get(equivalente) || 0, exacta ? 0.7 : 1.0));
    }
    const resultado = Array.from(encontradas.entries()).sort((p, q) => q[1] - p[1]);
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

  buscar(consulta, limite) {
    if (limite === undefined) limite = 8;
    const todos = terminos(consulta);
    if (!todos.length) return [];
    const resultados = this.buscarTerminos(todos, limite);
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
      for (const r of this.buscarTerminos(alterna, limite)) {
        if (!mejores.has(r.id) || r.puntaje > mejores.get(r.id).puntaje) mejores.set(r.id, r);
      }
    }
    return this.orden(Array.from(mejores.values())).slice(0, limite);
  }

  buscarTerminos(todos, limite) {
    const ts = unicos(todos);
    const puntos = new Map();
    const aciertos = new Map();
    for (const termino of ts) {
      const mejor = new Map();
      for (const [variante, peso] of this.variantes(termino)) {
        const idf = this.idf.get(variante);
        for (const [doc, tf] of this.tf.get(variante)) {
          const norma = 1 - B + (B * this.largo.get(doc)) / this.largoMedio;
          const valor = (peso * idf * tf * (K1 + 1)) / (tf + K1 * norma);
          if (valor > (mejor.get(doc) || 0)) mejor.set(doc, valor);
        }
      }
      for (const [doc, valor] of mejor) {
        puntos.set(doc, (puntos.get(doc) || 0) + valor);
        if (!aciertos.has(doc)) aciertos.set(doc, new Set());
        aciertos.get(doc).add(termino);
      }
    }
    const fraseConsulta = " " + todos.join(" ") + " ";
    const nConsulta = nPalabras(fraseConsulta);
    const resultados = [];
    for (const [doc, puntajeBase] of puntos) {
      const cobertura = aciertos.get(doc).size / ts.length;
      const puntaje = puntajeBase * (0.35 + 0.65 * Math.pow(cobertura, 1.5));
      let bono = 0.0;
      for (const [f, esNombre] of this.frases.get(doc)) {
        const nFrase = nPalabras(f);
        if (f === fraseConsulta) bono = Math.max(bono, 9.0 + nFrase);
        else if (fraseConsulta.includes(f) && (nFrase >= 2 || esNombre)) bono = Math.max(bono, 5.0 + nFrase);
        else if (fraseConsulta.includes(f)) bono = Math.max(bono, 3.0);
        else if (f.includes(fraseConsulta) && nConsulta >= 2) bono = Math.max(bono, Math.min(4.5, 2.5 + 0.5 * nConsulta));
      }
      resultados.push({ id: doc, puntaje: puntaje + bono, cobertura: cobertura, frase: bono });
    }
    return this.orden(resultados).slice(0, limite);
  }

  sugerir(consulta, limite) {
    if (limite === undefined) limite = 6;
    const pc = palabras(consulta);
    if (!pc.length) return [];
    let resultados = this.buscar(consulta, limite);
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
      "documentos para", "papeles", "que papeles"],
  },
  costo: {
    titulo: "Costo", campos: [["costo", null]],
    frases: ["cuanto cuesta", "cuanto cuestan", "costo", "costos", "precio", "cuanto cobran", "cuanto me cobran",
      "cuanto es", "cuanto sale", "cuanto vale", "cuanto se paga", "cuanto pago", "cuanto hay que pagar",
      "tarifa", "es gratis", "es gratuito", "tiene costo", "cuanto seria"],
  },
  lugar: {
    titulo: "Dónde y en qué horario",
    campos: [["area", "Área"], ["domicilio", "Domicilio"], ["horario", "Horario"], ["telefono", "Teléfono"], ["correo", "Correo"]],
    frases: ["donde", "en donde", "a donde", "adonde", "ubicacion", "cual es la direccion", "que direccion",
      "oficina", "oficinas", "que horario", "horario de atencion", "horarios de atencion", "en que horario",
      "cual es el horario", "horario", "horarios", "a que hora", "a que horas", "que dias", "abren", "cierran",
      "atienden", "con quien", "a que area", "que area", "que dependencia"],
  },
  tiempo: {
    titulo: "Tiempo de respuesta", campos: [["tiempo_respuesta", null]],
    frases: ["cuanto tarda", "cuanto tardan", "cuanto tiempo", "cuantos dias", "tiempo de respuesta",
      "en cuanto tiempo", "cuanto se tarda", "cuanto demora", "cuando me lo entregan", "cuando esta listo",
      "tardan", "se tardan"],
  },
  vigencia: {
    titulo: "Vigencia", campos: [["vigencia", null]],
    frases: ["vigencia", "cuanto dura", "cuando vence", "cuando caduca", "cada cuanto se renueva", "por cuanto tiempo sirve"],
  },
  contacto: {
    titulo: "Contacto", campos: [["telefono", "Teléfono"], ["correo", "Correo"], ["area", "Área"]],
    frases: ["correo", "email", "e mail", "contacto", "a quien escribo", "telefono"],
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
};
const SALUDOS = new Set(["hola", "buenas", "buenos dias", "buen dia", "buenas tardes", "buenas noches", "que tal", "hola buenas tardes",
  "hola buenos dias", "hola buenas", "hey", "saludos"]);
const GRACIAS = new Set(["gracias", "muchas gracias", "mil gracias", "ok gracias", "gracias muy amable", "muy amable", "perfecto gracias",
  "ok", "vale", "listo", "de acuerdo", "perfecto", "excelente"]);
const DESPEDIDAS = new Set(["adios", "hasta luego", "bye", "nos vemos", "es todo", "seria todo", "es todo gracias", "nada mas"]);
const AYUDA = new Set(["ayuda", "que puedes hacer", "como funciona", "como funcionas", "que haces", "para que sirves", "instrucciones",
  "menu", "inicio", "opciones"]);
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
    this.indice = new Indice(datos.tramites, datos.sinonimos);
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

  guiaDe(fraseTotal) {
    for (const [f, id] of this.frasesGuia) if (fraseTotal.includes(f)) return this.guias.get(id);
    return null;
  }

  avisoDe(mensaje) {
    const literal = fraseLiteral(mensaje);
    for (const [frases, aviso] of this.emergencias) if (frases.some((f) => literal.includes(f))) return aviso;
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
    const lineas = [];
    for (const [campo, etiqueta] of ASPECTOS[aspecto].campos) {
      const valor = (t[campo] || "").trim();
      if (!valor) continue;
      lineas.push(etiqueta ? etiqueta + ": " + valor : valor);
    }
    if (aspecto === "contacto" && !(t.telefono || "").trim()) lineas.unshift("El catálogo no tiene teléfono registrado para esta área.");
    if (aspecto === "costo" && llevaMontos(t.costo) && this.notaCostos) lineas.push(this.notaCostos);
    return lineas.join("\n") || "El catálogo no tiene este dato para el trámite.";
  }

  responder(mensaje, contextoId, origen, escrito, registrar) {
    mensaje = (mensaje || "").trim().slice(0, 500);
    origen = origen || "ventanilla";
    const aviso = this.avisoDe(mensaje);
    const r = this.contestar(aviso ? mensaje : this.indice.expandir(mensaje), contextoId || null, origen, registrar);
    const seguro = r._seguro === undefined ? true : r._seguro;
    delete r._seguro;
    if (!aviso) return r;
    const indicados = (aviso.numeros || []).filter((n) => this.porNumero.has(n)).map((n) => Asistente.resumen(this.porNumero.get(n)));
    r.aviso = { titulo: aviso.titulo, texto: aviso.texto };
    if (indicados.length || !seguro || r.tipo === "sin_resultado" || r.tipo === "guia") {
      Object.assign(r, { tipo: "aviso", texto: indicados.length ? "Áreas que atienden:" : "", opciones: indicados, tramite: null,
        guia: null, aspectos: [], relacionados: [], area: null, sugerencias: [], contexto_tramite_id: null });
    }
    return r;
  }

  contestar(mensaje, contextoId, origen, registrar) {
    const base = () => ({ tipo: "mensaje", texto: "", aviso: null, guia: null, tramite: null, aspectos: [],
      opciones: [], relacionados: [], area: null, sugerencias: [], por_sentido: false,
      contexto_tramite_id: contextoId, consulta_id: null });
    const anotar = (r) => {
      if (origen !== "prueba" && registrar) r.consulta_id = registrar(r);
      return r;
    };
    const n = normalizar(mensaje);
    const textos = TEXTOS[deCiudadano(origen) ? "ciudadano" : "ventanilla"];
    const tr = this.indice.tramites;

    if (!n || AYUDA.has(n)) return Object.assign(base(), { texto: textos.bienvenida.replace("{total}", tr.size), sugerencias: EJEMPLOS.slice() });
    if (SALUDOS.has(n)) return Object.assign(base(), { texto: textos.saludo, sugerencias: EJEMPLOS.slice() });
    if (GRACIAS.has(n)) return Object.assign(base(), { texto: textos.gracias });
    if (DESPEDIDAS.has(n)) return Object.assign(base(), { texto: "Hasta luego.", contexto_tramite_id: null });

    const m = /^(?:tramite|numero|num|no|n)?\s*(\d{1,4})$/.exec(n);
    if (m) {
      const t = this.porNumero.get(parseInt(m[1], 10));
      if (t) return anotar(this.respuestaTramite(base(), t, [], []));
    }

    const [aspectos0, resto] = this.detectarAspectos(n);
    let aspectos = aspectos0;
    const contexto = contextoId ? tr.get(contextoId) : null;
    const fraseResto = fraseTerminos(resto);
    const fraseTotal = fraseTerminos(mensaje);

    const guia = this.guiaDe(fraseTotal);
    if (guia) {
      const coinciden = this.indice.buscar(mensaje, 3).filter((x) => x.frase >= 5).map((x) => Asistente.resumen(tr.get(x.id)));
      return anotar(Object.assign(base(), { tipo: "guia", guia: guia, opciones: coinciden, contexto_tramite_id: null,
        texto: "«" + guia.titulo + "» lleva varios trámites. Este es el orden sugerido:" }));
    }

    const clavesArea = this.areaDe(fraseResto);
    if (clavesArea && clavesArea.reduce((s, c) => s + this.areas.get(c).ids.length, 0) > 1) {
      return anotar(this.respuestaArea(base(), clavesArea, resto));
    }

    if (aspectos.length && !fraseResto.trim()) {
      if (contexto) return anotar(this.respuestaTramite(base(), contexto, aspectos, []));
      return Object.assign(base(), { texto: textos.cual, sugerencias: EJEMPLOS.slice() });
    }

    let resultados = this.indice.buscar(fraseResto.trim() ? resto : mensaje, 6);
    const completos = aspectos.length ? this.indice.buscar(mensaje, 6) : resultados;
    if (completos.length && completos[0].frase >= 5 && (!resultados.length || resultados[0].frase < 5)) {
      resultados = completos;
      aspectos = [];
    }
    const mejor = resultados.length ? resultados[0] : null;

    if (!(mejor && mejor.frase >= 5)) {
      for (const [frases, respuesta] of this.orientaciones) {
        if (frases.some((f) => fraseTotal.includes(f))) {
          return anotar(Object.assign(base(), { tipo: "orientacion", texto: respuesta,
            opciones: resultados.slice(0, 3).filter((x) => x.puntaje >= 8).map((x) => Asistente.resumen(tr.get(x.id))) }));
        }
      }
    }

    if (!mejor || !Asistente.convence(mejor)) {
      return anotar(Object.assign(base(), { tipo: "sin_resultado", contexto_tramite_id: contextoId,
        texto: textos.nada.replace("{mensaje}", mensaje), sugerencias: EJEMPLOS.slice(0, 3) }));
    }

    const segundo = resultados.length > 1 ? resultados[1].puntaje : 0.0;
    const ventaja = segundo ? mejor.puntaje / segundo : 99.0;
    const directo = (mejor.frase >= 5 && ventaja >= 1.25) || (mejor.puntaje >= 8 && ventaja >= 1.6);
    const parecidos = resultados.slice(1).filter((x) => x.puntaje >= Math.max(PUNTAJE_MINIMO, 0.4 * mejor.puntaje) && Asistente.convence(x));

    if (directo) {
      const relacionados = parecidos.slice(0, 3).map((x) => Asistente.resumen(tr.get(x.id)));
      return anotar(this.respuestaTramite(base(), tr.get(mejor.id), aspectos, relacionados));
    }
    const opciones = [mejor].concat(parecidos).slice(0, 5).map((x) => Asistente.resumen(tr.get(x.id)));
    const seguro = mejor.frase > 0 || mejor.cobertura === 1;
    if (opciones.length === 1 && (mejor.frase > 0 || mejor.puntaje >= 6)) {
      return anotar(this.respuestaTramite(base(), tr.get(mejor.id), aspectos, []));
    }
    return anotar(Object.assign(base(), { tipo: "opciones", opciones: opciones, _seguro: seguro,
      texto: seguro && opciones.length > 1 ? textos.opciones : textos.duda }));
  }

  detectarAspectos(n) {
    let texto = " " + n + " ";
    const encontrados = [];
    for (const aspecto of Object.keys(ASPECTOS)) {
      const frases = ASPECTOS[aspecto].frases.slice().sort((p, q) => q.length - p.length);
      for (const f of frases) {
        if (texto.includes(" " + f + " ")) {
          if (!encontrados.includes(aspecto)) encontrados.push(aspecto);
          texto = texto.split(" " + f + " ").join("  ");
        }
      }
    }
    return [encontrados, texto.split(" ").filter(Boolean).join(" ")];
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

  static convence(r) {
    return r.puntaje >= PUNTAJE_MINIMO && (r.cobertura > 0.5 || r.frase > 0 || r.puntaje >= 4.5);
  }
}

export { Asistente, Indice, normalizar, terminos, sinAcentos };
