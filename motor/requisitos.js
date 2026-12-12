// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Lo que se sabe de cada requisito de un trámite, en un solo lugar para la página, el PDF y la revisión
 * del Excel: su pictograma, si es otro trámite del catálogo y si solo aplica en ciertos casos.
 *
 * Las posiciones cuentan los requisitos numerados en el orden en que aparecen (el primero es el 1),
 * igual que las casillas de la ventanilla y el código de pre-chequeo.
 */

const sinAcentos = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
export const plano = (t) => sinAcentos(t).toLowerCase().replace(/\s+/g, " ").trim();
export const requisitosNumerados = (texto) => String(texto ?? "").split("\n").map((l) => l.trim()).filter((l) => /^\d+\.\s/.test(l));
export const sinNumero = (linea) => String(linea ?? "").replace(/^\d+\.\s*/, "").trim();

// ---------------------------------------------------------------------------------------- pictogramas
// Dibujos de línea en una cuadrícula de 24 × 24. Cada trazo es un camino («M x y L x y C … Z», solo
// con coordenadas absolutas) o un círculo ["c", cx, cy, r]: así el mismo dibujo sirve en la página (SVG)
// y en el PDF.
export const PICTOGRAMAS = {
  identificacion: { rotulo: "Identificación", trazos: ["M 3 6 L 21 6 L 21 18 L 3 18 Z", ["c", 8.5, 10.6, 2], "M 5.4 15.4 C 6 13.4 11 13.4 11.6 15.4", "M 14 10 L 18.6 10", "M 14 13.2 L 18.6 13.2"] },
  curp: { rotulo: "Clave", trazos: ["M 3 6 L 21 6 L 21 18 L 3 18 Z", "M 6.5 9.5 L 6.5 14.5", "M 9 9.5 L 9 14.5", "M 11.2 9.5 L 11.2 14.5", "M 13.6 9.5 L 13.6 14.5", "M 15.6 9.5 L 15.6 14.5", "M 17.6 9.5 L 17.6 14.5"] },
  acta: { rotulo: "Acta", trazos: ["M 6 3 L 15 3 L 19 7 L 19 21 L 6 21 Z", "M 15 3 L 15 7 L 19 7", "M 9 11 L 16 11", "M 9 14 L 12.4 14", ["c", 14.6, 17, 1.8]] },
  domicilio: { rotulo: "Domicilio", trazos: ["M 3.6 11.2 L 12 4 L 20.4 11.2", "M 6 9.6 L 6 20 L 18 20 L 18 9.6", "M 10.4 20 L 10.4 14.4 L 13.6 14.4 L 13.6 20"] },
  pago: { rotulo: "Pago", trazos: [["c", 12, 12, 8.6], "M 14.6 9.6 C 14 8.2 10 8.1 9.8 10.4 C 9.6 12.6 14.5 11.5 14.3 14 C 14.1 16.1 10 16.1 9.4 14.5", "M 12 6.6 L 12 17.4"] },
  foto: { rotulo: "Fotografía", trazos: ["M 5 3.5 L 19 3.5 L 19 20.5 L 5 20.5 Z", ["c", 12, 9.8, 2.6], "M 7.6 17.6 C 8.2 13.9 15.8 13.9 16.4 17.6"] },
  formato: { rotulo: "Formato", trazos: ["M 5 4.6 L 19 4.6 L 19 21 L 5 21 Z", "M 9 4.6 L 9 3 L 15 3 L 15 4.6", "M 8 10 L 16 10", "M 8 13.5 L 16 13.5", "M 8 17 L 12.6 17"] },
  constancia: { rotulo: "Constancia", trazos: ["M 3 4.5 L 21 4.5 L 21 16 L 3 16 Z", "M 6.4 8.4 L 13 8.4", "M 6.4 11.6 L 11 11.6", ["c", 16.2, 11.8, 2.2], "M 15 13.7 L 14.4 19.6 L 16.2 18.3 L 18 19.6 L 17.4 13.7"] },
  licencia: { rotulo: "Permiso", trazos: ["M 6 3 L 15 3 L 19 7 L 19 21 L 6 21 Z", "M 15 3 L 15 7 L 19 7", "M 9 14.2 L 11.6 16.8 L 16 11.2"] },
  plano: { rotulo: "Plano", trazos: ["M 4 20 L 4 5 L 19 20 Z", "M 7.4 17 L 7.4 12.6 L 11.8 17 Z", "M 4 9 L 5.8 9", "M 4 13 L 5.8 13", "M 4 17 L 5.8 17"] },
  propiedad: { rotulo: "Propiedad", trazos: [["c", 7.6, 12, 3.6], "M 11.2 12 L 20.4 12", "M 17 12 L 17 15.2", "M 20.4 12 L 20.4 14.6"] },
  vehiculo: { rotulo: "Vehículo", trazos: ["M 3.4 15.6 L 3.4 12.4 L 6 11.8 L 8 7.8 L 16 7.8 L 18 11.8 L 20.6 12.4 L 20.6 15.6 Z", "M 6 11.8 L 18 11.8", ["c", 7.6, 16.4, 1.9], ["c", 16.4, 16.4, 1.9]] },
  poder: { rotulo: "Representante", trazos: [["c", 8, 8.4, 2.5], ["c", 16, 8.4, 2.5], "M 3.4 19 C 4 14.4 12 14.4 12.6 19", "M 11.4 19 C 12 14.4 20 14.4 20.6 19"] },
  documento: { rotulo: "Requisito", trazos: ["M 6 3 L 15 3 L 19 7 L 19 21 L 6 21 Z", "M 15 3 L 15 7 L 19 7", "M 9 11.5 L 16 11.5", "M 9 14.8 L 16 14.8", "M 9 18 L 13 18"] },
};

// La primera regla que coincide decide el pictograma. Lo que no coincide con ninguna lleva «documento».
const REGLAS = [
  ["poder", /carta poder|poder notarial|representante legal|apoderad[oa]|representacion legal|acredit\w+ (de )?(la |su )?personalidad/],
  ["curp", /\bcurp\b|\brfc\b|clave unica de registro|registro federal de contribuyentes|situacion fiscal/],
  ["identificacion", /identificacion|credencial|\bine\b|\bife\b|pasaporte|cartilla|llave mx/],
  ["domicilio", /comprobante de domicilio|recibo de (luz|agua|telefono)|constancia de (residencia|domicilio|vecindad)|comprobante domiciliario/],
  ["foto", /fotografias?|\bfotos?\b/],
  ["acta", /\bactas?\b/],
  ["formato", /^(formato|solicitud|formulario|escrito|oficio|llenar|presentar (solicitud|escrito|oficio|formato))/],
  ["pago", /\bpagos?\b|\brecibos?\b|derechos|\bboleta/],
  ["propiedad", /escrituras?|titulo de propiedad|predial|arrendamiento|posesion|acredit[ea] la propiedad/],
  ["vehiculo", /factura|tarjeta de circulacion|vehicul|\bplacas?\b/],
  ["plano", /\bplanos?\b|croquis|proyecto|memoria (de calculo|descriptiva)|levantamiento/],
  ["licencia", /licencias?|permisos?|autorizacion|dictamen|visto bueno|anuencia|factibilidad/],
  ["constancia", /constancias?|certificad[oa]s?|\bcartas?\b|comprobantes?|\btitulo\b|cedula|\bestudios?\b|diagnostico|poliza|\baviso de\b|\bcontrato\b|\bregistro\b/],
  ["formato", /formato|solicitud|formulario|escrito libre|\boficio\b/],
];

/** Pictograma que le toca a un requisito por lo que dice su texto. */
export function tipoDeRequisito(texto) {
  const t = plano(sinNumero(texto));
  for (const [clave, regla] of REGLAS) if (regla.test(t)) return clave;
  return "documento";
}

// ---------------------------------------------------------------------------------------- columnas opcionales
/** Lee «3=158; 5=27» (o con comas o saltos de renglón). Devuelve pares [posición, valor] y lo que no se entendió. */
export function leerPares(texto) {
  const pares = [];
  const malos = [];
  for (const trozo of String(texto ?? "").split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d{1,3})\s*[=:>-]+\s*(.+)$/.exec(trozo);
    if (m) pares.push([Number(m[1]), m[2].trim()]); else malos.push(trozo);
  }
  return { pares, malos };
}
const posicionesDe = (texto) => (String(texto ?? "").match(/\d+/g) ?? []).map(Number);

/** Pictograma de cada requisito numerado: el automático, o el que diga la columna «Pictogramas de los requisitos». */
export function pictogramasDe(tramite) {
  const lista = requisitosNumerados(tramite?.requisitos).map(tipoDeRequisito);
  for (const [posicion, valor] of leerPares(tramite?.pictogramas).pares) {
    const clave = plano(valor).replace(/[^a-z]/g, "");
    const real = Object.keys(PICTOGRAMAS).find((k) => k === clave || plano(PICTOGRAMAS[k].rotulo).replace(/[^a-z]/g, "") === clave);
    if (real && posicion >= 1 && posicion <= lista.length) lista[posicion - 1] = real;
  }
  return lista;
}

/** Requisitos que son otro trámite: Map(posición desde 0 → número de trámite). */
export function enlacesDe(tramite) {
  const total = requisitosNumerados(tramite?.requisitos).length;
  const enlaces = new Map();
  for (const [posicion, valor] of leerPares(tramite?.requisitos_enlazados).pares) {
    const numero = Number(valor);
    if (Number.isInteger(numero) && numero > 0 && posicion >= 1 && posicion <= total && numero !== tramite?.numero) enlaces.set(posicion - 1, numero);
  }
  return enlaces;
}

const CONDICION = /^(en (su )?caso|si (el|la|los|las|es|se|no|cuenta|aplica|tiene|existe|esta|fuera|procede|hay)\b|cuando\b|de ser\b|tratandose|solo (si|cuando|en)|unicamente (si|cuando|en)|para (el caso|los casos|personas? morales?|personas? fisicas?|extranjeros|menores|quienes)|opcional)|\((en su caso|si aplica|de ser el caso|cuando aplique|si procede|en caso de)[^)]*\)|[,;] (en su caso|si aplica|de ser el caso|cuando aplique|si procede)\.?$/;
/** ¿Este requisito solo aplica en ciertos casos? (por lo que dice su texto) */
export const esCondicional = (texto) => CONDICION.test(plano(sinNumero(texto)));

/**
 * El texto de requisitos, renglón por renglón, con la clase de cada uno (igual que lo dibuja la página):
 * requisito numerado (con su posición desde 0), renglón con sangría (2.1, viñetas), nota, subtítulo o párrafo.
 */
export function estructuraDe(texto) {
  let posicion = -1;
  return String(texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).map((linea) => {
    if (/^\d+\.\d+\.?\s/.test(linea) || /^[•·\-–]\s/.test(linea)) return { clase: "sangria", linea };
    if (/^\d+\.\s/.test(linea)) { posicion += 1; return { clase: "requisito", linea, posicion }; }
    if (/^nota\b/i.test(linea)) return { clase: "nota", linea };
    if ((/:$/.test(linea) || /^[A-Z]\)\s/.test(linea)) && linea.length < 130) return { clase: "subtitulo", linea };
    return { clase: "parrafo", linea };
  });
}
/** ¿La lista es una sola, numerada de corrido (1, 2, 3…) y sin subtítulos en medio? Solo así se puede reagrupar sin desordenarla. */
export function listaSencilla(texto) {
  const e = estructuraDe(texto);
  const requisitos = e.filter((x) => x.clase === "requisito");
  if (!requisitos.length) return false;
  const primero = e.findIndex((x) => x.clase === "requisito");
  const ultimo = e.length - 1 - [...e].reverse().findIndex((x) => x.clase === "requisito" || x.clase === "sangria");
  if (e.slice(primero, ultimo + 1).some((x) => x.clase === "subtitulo" || x.clase === "parrafo")) return false;
  return requisitos.every((x, i) => Number(/^\d+/.exec(x.linea)[0]) === i + 1);
}

/**
 * Posiciones (desde 0) de los requisitos que van en el grupo «Solo si es su caso».
 * - Si la columna «Requisitos solo si es su caso» trae posiciones, mandan esas (0 = no agrupar).
 * - Si no, solo se agrupan las listas largas (8 o más) que tengan requisitos de las dos clases.
 * - Nunca se reagrupa una lista con subtítulos o con la numeración reiniciada (varias modalidades).
 */
export function soloSiEsSuCaso(tramite) {
  const lista = requisitosNumerados(tramite?.requisitos);
  if (!listaSencilla(tramite?.requisitos)) return new Set();
  const dicho = String(tramite?.requisitos_caso ?? "").trim();
  if (dicho) return new Set(posicionesDe(dicho).filter((p) => p >= 1 && p <= lista.length).map((p) => p - 1));
  if (lista.length < 8) return new Set();
  const caso = lista.map((r, i) => (esCondicional(r) ? i : -1)).filter((i) => i >= 0);
  return caso.length >= 2 && lista.length - caso.length >= 2 ? new Set(caso) : new Set();
}

// ---------------------------------------------------------------------------------------- formatos
/** Nombre de archivo de un formato guardado en la carpeta «formatos» del repositorio (o "" si no lo es). */
export function archivoDeFormato(valor) {
  const v = String(valor ?? "").trim();
  if (!v || /^https?:\/\//i.test(v)) return "";
  const nombre = v.replace(/^\.?\/?formatos\//i, "");
  return /^[\wÀ-ɏ .()-]{1,120}\.(pdf|docx?|xlsx?)$/i.test(nombre) && !nombre.includes("..") ? nombre : "";
}

// ---------------------------------------------------------------------------------------- huella de la ficha
const CAMPOS_DE_HUELLA = ["nombre", "requisitos", "costo", "tiempo_respuesta", "vigencia", "domicilio", "horario", "telefono", "formato"];
/** Cinco letras que cambian cuando cambia lo importante de la ficha: van en el QR de los impresos. */
export function huellaDeFicha(tramite) {
  let h = 2166136261;
  for (const campo of CAMPOS_DE_HUELLA) {
    for (const letra of String(tramite?.[campo] ?? "").replace(/\s+/g, " ").trim() + "|") { h ^= letra.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  }
  return h.toString(36).padStart(7, "0").slice(-5);
}

// ---------------------------------------------------------------------------------------- sugerencias de enlaces
const VACIAS = new Set("de del la las el los y o a en para por con su sus un una al que se lo".split(" "));
const palabrasDe = (t) => plano(t).replace(/[^a-z0-9ñ ]/g, " ").split(" ").filter((p) => p && !VACIAS.has(p));

/**
 * Requisitos que parecen ser otro trámite del catálogo (porque nombran su título). Solo propone: quien
 * administra el catálogo decide si lo anota en «Requisitos que son otro trámite».
 * Devuelve [{ numero, posicion (desde 1), destino, nombre }].
 */
export function sugerirEnlaces(tramites) {
  const candidatos = [];
  for (const t of tramites) {
    if (t.numero == null) continue;
    for (const nombre of [String(t.nombre_ciudadano ?? ""), String(t.nombre ?? "").split("\n")[0]]) {
      const palabras = palabrasDe(nombre);
      // Nombres de una o dos palabras («Licencia») coincidirían con casi todo: no se proponen.
      if (palabras.length >= 3 && palabras.join(" ").length >= 16) candidatos.push({ numero: t.numero, frase: " " + palabras.join(" ") + " ", nombre: nombre.trim() });
    }
  }
  const sugerencias = [];
  for (const t of tramites) {
    if (t.numero == null) continue;
    const ya = enlacesDe(t);
    requisitosNumerados(t.requisitos).forEach((req, i) => {
      if (ya.has(i)) return;
      const texto = " " + palabrasDe(req).join(" ") + " ";
      const hallado = candidatos.filter((c) => c.numero !== t.numero && texto.includes(c.frase)).sort((a, b) => b.frase.length - a.frase.length)[0];
      if (hallado) sugerencias.push({ numero: t.numero, posicion: i + 1, destino: hallado.numero, nombre: hallado.nombre });
    });
  }
  return sugerencias;
}
