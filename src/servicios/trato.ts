// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Trato del asistente (propuesta 38): las frases salen de contenido/textos.json y se pueden reescribir
 * sin programar. El motor decide QUÉ contestar (y eso no cambia); aquí solo se decide CÓMO decirlo.
 */
import type { Respuesta, Tramite } from "../modelos/tipos";
import { partirNombre, requisitosNumerados } from "../utiles/texto";

export type Frase = string | string[];
export interface TextosDeVista {
  portada_titulo?: Frase; portada_texto?: Frase; bienvenida?: Frase; saludo?: Frase; gracias?: Frase; despedida?: Frase; cual?: Frase;
  tramite?: Frase; aspectos?: Frase; opciones?: Frase; duda?: Frase; sin_resultado?: Frase; quiso_decir?: Frase; guia?: Frase; area?: Frase;
  aviso?: Frase; pie_tramite?: Frase; escribiendo?: Frase; sin_conexion?: Frase;
  identidad?: Frase; nombre?: Frase; con_persona?: Frase; con_persona_sin_whatsapp?: Frase; retomar?: Frase; en_linea?: Frase; etiqueta?: Frase;
  /** Retroalimentación del buscador: qué entendió, cómo afinar una búsqueda amplia y qué hacer si no encuentra. */
  corregido?: Frase; afinar?: Frase; elija?: Frase; sin_resultado_largo?: Frase; sin_resultado_otra_vez?: Frase; lista?: Frase;
  hora?: Frase; fecha?: Frase; como_esta?: Frase;
}
export interface Textos { asistente?: string; ciudadano?: TextosDeVista; ventanilla?: TextosDeVista }
// Las frases de retroalimentación las completa herramientas/preparar.mjs si contenido/textos.json no las trae.

// Lo que el motor contesta de fábrica, para reconocer qué clase de mensaje es.
const DE_FABRICA: Record<string, RegExp> = {
  bienvenida: /^(Soy el asistente del catálogo|Hola\. Soy el asistente de trámites)/,
  saludo: /^Hola\. ¿Qué trámite o servicio necesita/,
  gracias: /^Con gusto\. (Puedes escribir otro|Si necesita otro)/,
  despedida: /^Hasta luego\.$/,
  cual: /^¿De qué trámite\?/,
  opciones: /^(Hay varios trámites que pueden corresponder|Encontré varios trámites parecidos)/,
  duda: /^No estoy seguro de cuál es/,
};

let vuelta = 0;
/** Elige una de las frases; si hay varias, las va alternando para no sonar repetitivo. */
export function elegir(frase: Frase | undefined, fija = false): string {
  if (frase === undefined) return "";
  if (typeof frase === "string") return frase;
  if (!frase.length) return "";
  if (fija) return frase[0]!;
  vuelta += 1;
  return frase[vuelta % frase.length]!;
}

export function momentoDelDia(fecha = new Date()): string {
  const h = fecha.getHours();
  return h >= 5 && h < 12 ? "Buenos días" : h >= 12 && h < 19 ? "Buenas tardes" : "Buenas noches";
}

export function llenar(plantilla: string, valores: Record<string, string | number | undefined>): string {
  return plantilla.replace(/\{(\w+)\}/g, (todo, clave: string) => (valores[clave] !== undefined ? String(valores[clave]) : todo));
}

/** Nombre corto del trámite, como lo dice la gente cuando el catálogo lo trae. */
export function nombreAmable(t: { nombre: string; nombre_ciudadano?: string }): string {
  return String(t.nombre_ciudadano ?? "").trim() || partirNombre(t.nombre).titulo;
}

/** Devuelve la respuesta con el texto dicho con el trato configurado. Los datos no se tocan. */
export function conTrato(r: Respuesta, mensaje: string, textos: Textos, vista: "ciudadano" | "ventanilla", total: number): Respuesta {
  const t = textos[vista] ?? {};
  const base = { momento: momentoDelDia(), asistente: textos.asistente ?? "asistente", nombre_asistente: textos.asistente || "Asistente de Trámites", mensaje, total, texto: r.texto };
  const decir = (clave: keyof TextosDeVista, extra: Record<string, string | number | undefined> = {}) => {
    const plantilla = elegir(t[clave]);
    return plantilla ? llenar(plantilla, { ...base, ...extra }) : r.texto;
  };
  let texto = r.texto;
  switch (r.tipo) {
    case "mensaje": {
      const cual = Object.keys(DE_FABRICA).find((k) => DE_FABRICA[k]!.test(r.texto)) as keyof TextosDeVista | undefined;
      if (cual) texto = decir(cual);
      break;
    }
    case "tramite":
      if (r.tramite) texto = decir(r.aspectos.length ? "aspectos" : "tramite", { nombre: nombreAmable(r.tramite) });
      break;
    case "opciones":
      if (r.afinar?.length && t.afinar) texto = decir("afinar", { total: r.total_parecidos ?? r.opciones.length, palabra: r.palabra || mensaje.trim() });
      else texto = DE_FABRICA.duda!.test(r.texto) ? decir("duda") : decir("opciones");
      break;
    // Un mensaje largo no se repite entero entre comillas: se pide decirlo en pocas palabras.
    case "sin_resultado": texto = decir(mensaje.trim().length > 70 && t.sin_resultado_largo ? "sin_resultado_largo" : "sin_resultado"); break;
    case "guia": if (r.guia) texto = decir("guia", { titulo: r.guia.titulo }); break;
    case "area": texto = decir("area"); break;
    case "aviso": texto = r.texto ? decir("aviso") : ""; break;
    default: break; // orientaciones: el texto viene del catálogo tal cual
  }
  // Si se corrigió lo escrito («hacta» → «acta»), se dice primero qué se entendió.
  if (r.corregido && t.corregido) texto = [llenar(elegir(t.corregido, true), { corregido: r.corregido }), texto].filter(Boolean).join(" ");
  return { ...r, texto };
}

// ------------------------------------------------------------------ lo que el asistente contesta de sí mismo
/**
 * Lo que el asistente contesta por sí mismo, antes de consultar el catálogo: quién es (siempre con la
 * verdad: es un asistente virtual), cómo se llama y cómo hablar con alguien del personal. Las frases
 * salen de contenido/textos.json, como las demás.
 */
export interface RespuestaPropia {
  texto: string;
  atajos?: string[];
  enlace?: { texto: string; url: string };
}

/** Minúsculas, sin acentos ni signos: «¿Eres un robot?» → «eres un robot». */
export function plano(frase: string): string {
  return frase.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[¿?¡!.,;:"«»()]/g, " ").replace(/\s+/g, " ").trim();
}

const COMIENZO = "(?:oye|oiga|disculpa|disculpe|perdon|una pregunta|pregunta|y|pero|entonces|hola)?\\s*";
const ES_QUIEN = new RegExp(
  "^" + COMIENZO + "(?:eres|es usted|usted es|tu eres|sos|eres tu|me atiende|me esta atendiendo|estoy hablando con|hablo con|me contesta|me responde|esto es)\\b" +
    ".{0,40}\\b(?:robot|bot|chatbot|maquina|humano|humana|una persona|persona real|alguien real|de verdad|real|ia|inteligencia artificial|programa|computadora|asistente virtual)\\b",
);
const SOLO_PALABRA = /^(?:robot|bot|chatbot|eres real|eres humano|eres humana|eres persona|humano|ia)$/;
const SU_NOMBRE = /\b(?:como te llamas|como se llama usted|como se llama|cual es tu nombre|cual es su nombre|quien eres|quien es usted|con quien hablo|con quien tengo el gusto|tu nombre)\b/;
const CON_PERSONA = new RegExp(
  "\\b(?:quiero|quisiera|necesito|puedo|podria|me gustaria|deseo|prefiero|me pasas|me pasa|me comunica|me comunicas|comunicame|comuniqueme)\\b.{0,30}" +
    "\\b(?:hablar|platicar|comunicarme|que me atienda|atencion|pasar|pases|comunique|comuniques)?\\b.{0,30}" +
    "\\b(?:una persona|persona real|un humano|una humana|humano|alguien del personal|alguien|asesor|asesora|agente|operador|operadora|funcionario|funcionaria|empleado|empleada|licenciado|licenciada)\\b",
);
const SOLO_PERSONA = /^(?:asesor|asesora|agente|operador|operadora|una persona|persona|humano|hablar con una persona|hablar con alguien|hablar con un humano)$/;
// Preguntas de cortesía que no son de trámites y que conviene contestar con naturalidad.
const LA_HORA = new RegExp("^" + COMIENZO + "(?:me dice |me dices |me puede decir |sabe |sabes )?(?:que hora es|que horas son|que hora tiene|que hora tienes|que hora sera|tiene hora|tienes hora|me da la hora|la hora)$");
const LA_FECHA = new RegExp("^" + COMIENZO + "(?:que dia es hoy|que dia es|que fecha es hoy|que fecha es|a que estamos|a cuanto estamos|a que dia estamos|que dia estamos|fecha de hoy|que dia es hoy por favor)$");
const COMO_ESTA = new RegExp("^(?:hola |buenas |buenos dias |buenas tardes |buenas noches )?(?:y )?(?:como esta|como estas|como esta usted|como le va|como te va|que tal esta|que tal estas|como andas|como anda|como amanecio|como has estado|como ha estado)(?: hoy| usted| tu)?$");
/** Lo que pide ver la lista completa de trámites. */
export const VER_TODOS = /^(?:quiero |me muestras |muestrame |puedo |ensename |dame )?(?:ver |mostrar )?(?:(?:todos|todas) (?:los|las) tramites(?: y servicios)?|la lista(?: completa)?(?: de tramites)?|lista de tramites|el catalogo(?: completo| de tramites)?|catalogo(?: completo| de tramites)?|todos los tramites que hay|que tramites hay|que tramites tienen|que tramites manejan)$/;

/** Si la frase pregunta por el asistente mismo, la respuesta; si no, null (la contesta el catálogo). */
export function respuestaPropia(
  frase: string,
  textos: TextosDeVista,
  valores: { nombre_asistente: string; total: number; whatsapp?: { visible: string; enlace: string } | null },
): RespuestaPropia | null {
  const f = plano(frase);
  if (!f || f.length > 140) return null;
  // En textos.json el nombre del asistente se escribe {asistente} (y también se acepta {nombre_asistente}).
  const llenos = { ...valores, asistente: valores.nombre_asistente, whatsapp: valores.whatsapp?.visible ?? "" };
  const conPersona = (): RespuestaPropia => {
    const texto = llenar(elegir(valores.whatsapp ? textos.con_persona : textos.con_persona_sin_whatsapp ?? textos.con_persona), llenos);
    return {
      texto: texto || "Con mucho gusto. Puede acudir a la ventanilla del área responsable de su trámite y ahí le atiende el personal.",
      enlace: valores.whatsapp ? { texto: "Escribir por WhatsApp", url: valores.whatsapp.enlace } : undefined,
      atajos: ["¿Dónde está la oficina?"],
    };
  };
  if (CON_PERSONA.test(f) || SOLO_PERSONA.test(f)) return conPersona();
  if (ES_QUIEN.test(f) || SOLO_PALABRA.test(f)) {
    return {
      texto: llenar(elegir(textos.identidad), llenos) ||
        `Soy el ${valores.nombre_asistente}, el asistente virtual del Ayuntamiento. No soy una persona, pero estoy aquí para atenderle con mucho gusto.`,
      atajos: ["Quiero hablar con una persona"],
    };
  }
  if (SU_NOMBRE.test(f)) {
    return { texto: llenar(elegir(textos.nombre), llenos) || `Soy el ${valores.nombre_asistente}, el asistente virtual del Ayuntamiento. ¿En qué le puedo ayudar?` };
  }
  if (LA_HORA.test(f)) {
    const hora = new Date().toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", hour12: true });
    return { texto: llenar(elegir(textos.hora) || "Son las {hora}.", { ...llenos, hora }) };
  }
  if (LA_FECHA.test(f)) {
    const fecha = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return { texto: llenar(elegir(textos.fecha) || "Hoy es {fecha}.", { ...llenos, fecha }) };
  }
  if (COMO_ESTA.test(f)) {
    return { texto: llenar(elegir(textos.como_esta) || "Muy bien, gracias. ¿Qué trámite necesita?", llenos) };
  }
  return null;
}

// ================================================================================ la voz del asistente
/*
 * Lectura en voz alta con las voces que ya trae el equipo (Web Speech API): en Windows las de Edge y
 * Chrome (incluidas las «naturales»), en iPhone, iPad y Mac las de Apple (Paulina, Mónica…), en
 * Android las de Google. Se elige la mejor voz en español disponible (primero de México), el texto se
 * lee por frases cortas (Chrome corta las frases muy largas) y se puede pausar, continuar y detener.
 * Si el navegador no trae voces, los botones de escuchar no aparecen; la página sigue funcionando con
 * los lectores de pantalla del equipo (VoiceOver, TalkBack, Narrador, NVDA).
 */

export interface AjustesVoz { voz: string | null; velocidad: number; auto: boolean }
const CLAVE_VOZ = "ac-voz";
const AJUSTES_INICIALES: AjustesVoz = { voz: null, velocidad: 1, auto: false };

/** ¿Este navegador puede leer en voz alta? */
export function hayVoz(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

export function leerAjustesVoz(): AjustesVoz {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_VOZ) ?? "null") as Partial<AjustesVoz> | null;
    if (!v || typeof v !== "object") return { ...AJUSTES_INICIALES };
    const velocidad = Number(v.velocidad);
    return {
      voz: typeof v.voz === "string" && v.voz ? v.voz : null,
      velocidad: Number.isFinite(velocidad) ? Math.min(1.5, Math.max(0.6, velocidad)) : 1,
      auto: v.auto === true,
    };
  } catch { return { ...AJUSTES_INICIALES }; }
}

export function guardarAjustesVoz(a: AjustesVoz): void {
  try { localStorage.setItem(CLAVE_VOZ, JSON.stringify(a)); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new CustomEvent("ac:local", { detail: CLAVE_VOZ }));
  avisarVoz();
}

// ---- voces del equipo
let voces: SpeechSynthesisVoice[] = [];
function cargarVoces(): void {
  try { voces = window.speechSynthesis.getVoices() ?? []; } catch { voces = []; }
}
if (hayVoz()) {
  cargarVoces();
  try { window.speechSynthesis.addEventListener("voiceschanged", () => { cargarVoces(); avisarVoz(); }); } catch { /* navegador antiguo */ }
}

function puntaje(v: SpeechSynthesisVoice): number {
  const lang = (v.lang || "").toLowerCase().replace("_", "-");
  let p = 0;
  if (lang === "es-mx") p += 60;
  else if (lang === "es-us" || lang === "es-419") p += 45;
  else if (lang.startsWith("es")) p += 25;
  if (/natural|neural|online|enhanced|mejorad|premium|siri/i.test(v.name)) p += 30;
  if (/google/i.test(v.name)) p += 12;
  if (/paulina|dalia|jorge|sabina|raul|raúl|juan|mónica|monica/i.test(v.name)) p += 8;
  if (v.default) p += 2;
  return p;
}

/** Las voces en español del equipo, de la mejor a la menos buena. */
export function vocesEnEspanol(): SpeechSynthesisVoice[] {
  if (!voces.length) cargarVoces();
  return voces.filter((v) => /^es([-_]|$)/i.test(v.lang || "")).sort((a, b) => puntaje(b) - puntaje(a));
}

function vozElegida(nombre: string | null): SpeechSynthesisVoice | null {
  const lista = vocesEnEspanol();
  return (nombre ? lista.find((v) => v.name === nombre) : undefined) ?? lista[0] ?? null;
}

// ---- texto que se lee
const numeroLegible = (n: string) => n.replace(/,/g, "");
/** Ajusta lo escrito para que se escuche bien: pesos, abreviaturas, teléfonos y enlaces. */
export function paraLeer(texto: string): string {
  return String(texto ?? "")
    .replace(/https?:\/\/\S+/gi, " (enlace en la ficha) ")
    .replace(/\$\s?([\d,]+)\.(\d{2})\b/g, (_m, p: string, c: string) => `${numeroLegible(p)} pesos${c === "00" ? "" : " con " + Number(c) + " centavos"}`)
    .replace(/\$\s?([\d,]+)/g, (_m, p: string) => `${numeroLegible(p)} pesos`)
    .replace(/\b(\d{1,3}(?:,\d{3})+)\b/g, (m) => numeroLegible(m))
    .replace(/\bN\.?\s?[º°o]\.?\s?(?=\d)/g, "número ")
    .replace(/\bUMAs?\b/g, "U M A")
    .replace(/\bhrs?\.?(?=\s|$|,|;)/gi, "horas")
    .replace(/\bTel(?:éfono)?s?\.?:?\s/gi, "teléfono ")
    .replace(/\bC\.\s?P\.\s?/g, "código postal ")
    .replace(/\bCol\.\s/g, "colonia ")
    .replace(/\bAv\.\s/g, "avenida ")
    .replace(/\bBlvd\.\s/g, "bulevar ")
    .replace(/\bs\/n\b/gi, "sin número")
    .replace(/\bL\s?-\s?V\b/g, "de lunes a viernes")
    .replace(/[•·▪●◦■□►▶✓✔→]/g, " ")
    .replace(/\s*\n+\s*/g, ". ")
    .replace(/\s{2,}/g, " ")
    .replace(/(\.\s*){2,}/g, ". ")
    .trim();
}

/** Parte el texto en frases de hasta 170 letras (sin cortar palabras). */
export function trocear(texto: string, maximo = 170): string[] {
  const frases = texto.replace(/([.!?;:])\s+/g, "$1\n").split("\n").map((f) => f.trim()).filter(Boolean);
  const partes: string[] = [];
  for (const frase of frases) {
    if (frase.length <= maximo) { partes.push(frase); continue; }
    let resto = frase;
    while (resto.length > maximo) {
      let corte = resto.lastIndexOf(", ", maximo);
      if (corte < maximo * 0.4) corte = resto.lastIndexOf(" ", maximo);
      if (corte < 1) corte = maximo;
      partes.push(resto.slice(0, corte + 1).trim());
      resto = resto.slice(corte + 1).trim();
    }
    if (resto) partes.push(resto);
  }
  return partes;
}

const sinNumero = (linea: string) => linea.replace(/^\d+\.\s*/, "").trim();
const digitosSeparados = (tel: string) => tel.replace(/\d{2,}/g, (g) => g.split("").join(" "));

/**
 * Un tramo de lo que se lee en voz alta. «clave» dice qué parte de la pantalla es (para resaltarla
 * mientras se lee), «decir» es lo que solo se pronuncia («Requisito 3:») y «texto» lo que también está escrito.
 */
export interface Segmento { clave: string; decir?: string; texto: string }

/** Todo lo que dice la ficha de un trámite, en el orden en que una persona lo explicaría, parte por parte. */
export function guionDeFicha(t: Tramite, nombre: string, esencialPrimero = false): Segmento[] {
  const dato = (v: unknown) => String(v ?? "").trim();
  const cabeza: Segmento[] = [{ clave: "titulo", decir: t.numero != null ? "Trámite número " + t.numero + ": " : "", texto: nombre }];
  if (t.area) cabeza.push({ clave: "area", decir: `Lo atiende ${t.area}${t.secretaria && t.secretaria !== t.area ? ", de la " + t.secretaria : ""}.`, texto: "" });
  const que = dato(t.facil_descripcion || t.informacion);
  if (que) cabeza.push({ clave: "que", decir: "Qué es: ", texto: que });
  const lista: Segmento[] = [];
  const requisitos = requisitosNumerados(t.requisitos ?? "");
  if (requisitos.length) {
    lista.push({ clave: "requisitos", decir: requisitos.length === 1 ? "Necesita un requisito." : `Necesita ${requisitos.length} requisitos.`, texto: "" });
    requisitos.forEach((r, i) => lista.push({ clave: "req-" + i, decir: `Requisito ${i + 1}: `, texto: sinNumero(r) }));
  } else if (dato(t.requisitos)) {
    lista.push({ clave: "requisitos", decir: "Requisitos: ", texto: dato(t.requisitos) });
  }
  const costo: Segmento[] = dato(t.costo) ? [{ clave: "costo", decir: "Costo: ", texto: dato(t.costo) }] : [];
  const plazos: Segmento[] = [];
  if (dato(t.tiempo_respuesta)) plazos.push({ clave: "tiempo", decir: "Tiempo de respuesta: ", texto: dato(t.tiempo_respuesta) });
  if (dato(t.vigencia)) plazos.push({ clave: "vigencia", decir: "Vigencia: ", texto: dato(t.vigencia) });
  const lugar: Segmento[] = [];
  if (dato(t.domicilio)) lugar.push({ clave: "domicilio", decir: "Dónde: ", texto: dato(t.domicilio) });
  if (dato(t.horario)) lugar.push({ clave: "horario", decir: "Horario: ", texto: dato(t.horario) });
  if (dato(t.telefono)) lugar.push({ clave: "telefono", decir: `Teléfono: ${digitosSeparados(dato(t.telefono))}`, texto: "" });
  const pie: Segmento = { clave: "pie", decir: "Le recomendamos confirmar los costos y requisitos en el área responsable.", texto: "" };
  // En la ficha de dos niveles (celular) se lee en el orden en que está en pantalla: costo y lugar antes
  // de los requisitos; así el resaltado baja por la ficha sin saltos. En lo demás, el orden de siempre.
  return esencialPrimero ? [...cabeza, ...costo, ...lugar, ...lista, ...plazos, pie] : [...cabeza, ...lista, ...costo, ...plazos, ...lugar, pie];
}

/** El mismo guion, como un solo texto (para quien solo necesita leerlo de corrido). */
export function textoDeGuion(segmentos: Segmento[]): string {
  return segmentos.map((x) => ((x.decir ?? "") + x.texto).trim().replace(/([^.!?:])$/, "$1.")).join("\n");
}
export function textoDeFicha(t: Tramite, nombre: string): string {
  return textoDeGuion(guionDeFicha(t, nombre));
}

// ---- quién está leyendo (los botones se enteran por aquí)
export interface EstadoVoz { leyendo: string | null; ultimo: string | null; pausado: boolean; error: string | null }
let estadoVoz: EstadoVoz = { leyendo: null, ultimo: null, pausado: false, error: null };
const oyentesVoz = new Set<() => void>();
function avisarVoz(): void { oyentesVoz.forEach((f) => f()); }
export function suscribirVoz(f: () => void): () => void { oyentesVoz.add(f); return () => { oyentesVoz.delete(f); }; }
export function verEstadoVoz(): EstadoVoz { return estadoVoz; }
function ponerEstado(e: Partial<EstadoVoz>): void { estadoVoz = { ...estadoVoz, ...e }; avisarVoz(); }

/** Una frase de la cola: lo que se pronuncia y, si viene de un guion, a qué parte de la pantalla corresponde. */
interface FraseDeVoz { habla: string; clave?: string; escrito?: string; prefijo: number; igual: boolean }
let partesVoz: FraseDeVoz[] = [];
let indiceVoz = 0;
let rondaVoz = 0;
let vivas: SpeechSynthesisUtterance[] = []; // Chrome borra las frases en cola si nadie las sostiene
let despierta = 0;

// ---- qué se está leyendo ahora mismo (para resaltarlo en pantalla)
/** La frase que suena: parte de la pantalla («clave»), el trozo escrito y, si el navegador lo avisa, la palabra. */
export interface Lectura { id: string; ambito: Element | null; clave: string; escrito: string; palabra: [number, number] | null }
let lectura: Lectura | null = null;
let ambitoVoz: Element | null = null;
const oyentesLectura = new Set<(l: Lectura | null) => void>();
export function suscribirLectura(f: (l: Lectura | null) => void): () => void { oyentesLectura.add(f); return () => { oyentesLectura.delete(f); }; }
export function verLectura(): Lectura | null { return lectura; }
function ponerLectura(l: Lectura | null): void { lectura = l; oyentesLectura.forEach((f) => f(l)); }

function hablarDesde(desde: number): void {
  const s = window.speechSynthesis;
  const ronda = ++rondaVoz;
  const ajustes = leerAjustesVoz();
  const voz = vozElegida(ajustes.voz);
  const id = estadoVoz.leyendo ?? "";
  vivas = [];
  for (let k = desde; k < partesVoz.length; k++) {
    const frase = partesVoz[k]!;
    const u = new SpeechSynthesisUtterance(frase.habla);
    u.lang = voz?.lang || "es-MX";
    if (voz) u.voice = voz;
    u.rate = ajustes.velocidad;
    u.pitch = 1;
    u.onstart = () => {
      if (ronda !== rondaVoz) return;
      indiceVoz = k;
      if (frase.clave) ponerLectura({ id, ambito: ambitoVoz, clave: frase.clave, escrito: frase.escrito ?? "", palabra: null });
    };
    // Palabra por palabra, donde el navegador lo avisa y lo que suena es igual a lo escrito.
    u.onboundary = (e) => {
      if (ronda !== rondaVoz || !frase.clave || !frase.igual || !frase.escrito || (e.name && e.name !== "word")) return;
      const inicio = e.charIndex - frase.prefijo;
      if (inicio < 0 || inicio >= frase.escrito.length) return;
      const resto = /^[^\s]+/.exec(frase.escrito.slice(inicio));
      if (resto) ponerLectura({ id, ambito: ambitoVoz, clave: frase.clave, escrito: frase.escrito, palabra: [inicio, inicio + resto[0].length] });
    };
    u.onend = () => { if (ronda === rondaVoz && k === partesVoz.length - 1) acabar(null); };
    u.onerror = (e) => {
      if (ronda !== rondaVoz || e.error === "interrupted" || e.error === "canceled") return;
      acabar(e.error === "not-allowed" ? "El navegador pidió un toque antes de hablar: pulse otra vez el botón." : "No se pudo leer en voz alta en este equipo.");
    };
    vivas.push(u);
    s.speak(u);
  }
  try { s.resume(); } catch { /* nada que reanudar */ }
  // Chrome deja de hablar a los 15 segundos con sus voces en línea si no se le «despierta».
  window.clearInterval(despierta);
  if (voz && /google/i.test(voz.name)) {
    despierta = window.setInterval(() => {
      if (ronda !== rondaVoz || !s.speaking) { window.clearInterval(despierta); return; }
      if (!s.paused) { s.pause(); s.resume(); }
    }, 9000);
  }
}

function acabar(error: string | null): void {
  rondaVoz++;
  vivas = [];
  window.clearInterval(despierta);
  ponerLectura(null);
  ambitoVoz = null;
  ponerEstado({ leyendo: null, pausado: false, error });
}

function empezar(id: string, partes: FraseDeVoz[], ambito: Element | null): boolean {
  if (!partes.length) return false;
  rondaVoz++;
  try { window.speechSynthesis.cancel(); } catch { /* nada en cola */ }
  ponerLectura(null);
  partesVoz = partes;
  indiceVoz = 0;
  ambitoVoz = ambito;
  ponerEstado({ leyendo: id, ultimo: id, pausado: false, error: null });
  hablarDesde(0);
  return true;
}

/** Lee en voz alta. «id» dice qué botón lo pidió (para mostrar su estado). Devuelve false si no hay voz. */
export function leerEnVoz(id: string, texto: string): boolean {
  if (!hayVoz()) return false;
  return empezar(id, trocear(paraLeer(texto)).map((habla) => ({ habla, prefijo: 0, igual: false })), null);
}

/**
 * Lee un guion (por partes) y avisa qué parte suena en cada momento, para resaltarla dentro de «ambito»
 * (la ficha o la respuesta donde está el botón). Lo que se resalta se carga aparte, solo cuando se usa.
 */
export function leerGuion(id: string, segmentos: Segmento[], ambito: Element | null): boolean {
  if (!hayVoz()) return false;
  const frases: FraseDeVoz[] = [];
  for (const seg of segmentos) {
    const antes = paraLeer(seg.decir ?? "");
    const trozos = String(seg.texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).flatMap((l) => trocear(l));
    if (!trozos.length) { if (antes) trocear(antes).forEach((habla) => frases.push({ habla, clave: seg.clave, escrito: "", prefijo: 0, igual: false })); continue; }
    trozos.forEach((escrito, i) => {
      const dicho = paraLeer(escrito);
      if (!dicho) return;
      const prefijo = i === 0 && antes ? antes + " " : "";
      frases.push({ habla: prefijo + dicho, clave: seg.clave, escrito, prefijo: prefijo.length, igual: dicho === escrito });
    });
  }
  if (ambito) void import("./resaltado").then((m) => m.prepararResaltado()).catch(() => undefined);
  return empezar(id, frases, ambito);
}

/** Durante la lectura de un guion: salta a la parte indicada (la persona tocó ese renglón). */
export function leerDesdeClave(clave: string): boolean {
  if (!estadoVoz.leyendo) return false;
  const k = partesVoz.findIndex((f) => f.clave === clave);
  if (k < 0) return false;
  window.clearInterval(despierta);
  rondaVoz++;
  try { window.speechSynthesis.cancel(); } catch { /* nada */ }
  ponerEstado({ pausado: false });
  indiceVoz = k;
  hablarDesde(k);
  return true;
}

/** Pausa (se continúa desde la frase en que iba; así funciona igual en todos los navegadores). */
export function pausarVoz(): void {
  if (!estadoVoz.leyendo || estadoVoz.pausado) return;
  rondaVoz++;
  window.clearInterval(despierta);
  try { window.speechSynthesis.cancel(); } catch { /* nada */ }
  ponerEstado({ pausado: true });
}

export function continuarVoz(): void {
  if (!estadoVoz.leyendo || !estadoVoz.pausado) return;
  ponerEstado({ pausado: false });
  hablarDesde(Math.min(indiceVoz, Math.max(0, partesVoz.length - 1)));
}

export function detenerVoz(): void {
  if (!hayVoz()) return;
  rondaVoz++;
  window.clearInterval(despierta);
  try { window.speechSynthesis.cancel(); } catch { /* nada */ }
  ponerLectura(null);
  ambitoVoz = null;
  if (estadoVoz.leyendo || estadoVoz.pausado) ponerEstado({ leyendo: null, pausado: false });
}

// Al salir de la página o esconderla, se calla (los celulares seguirían hablando con la pantalla apagada).
if (hayVoz()) {
  window.addEventListener("pagehide", () => detenerVoz());
}
