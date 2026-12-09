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
}
export interface Textos { asistente?: string; ciudadano?: TextosDeVista; ventanilla?: TextosDeVista }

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
      texto = DE_FABRICA.duda!.test(r.texto) ? decir("duda") : decir("opciones");
      break;
    case "sin_resultado": texto = decir("sin_resultado"); break;
    case "guia": if (r.guia) texto = decir("guia", { titulo: r.guia.titulo }); break;
    case "area": texto = decir("area"); break;
    case "aviso": texto = r.texto ? decir("aviso") : ""; break;
    default: break; // orientaciones: el texto viene del catálogo tal cual
  }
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
function plano(frase: string): string {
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

/** Si la frase pregunta por el asistente mismo, la respuesta; si no, null (la contesta el catálogo). */
export function respuestaPropia(
  frase: string,
  textos: TextosDeVista,
  valores: { nombre_asistente: string; total: number; whatsapp?: { visible: string; enlace: string } | null },
): RespuestaPropia | null {
  const f = plano(frase);
  if (!f || f.length > 140) return null;
  const llenos = { ...valores, whatsapp: valores.whatsapp?.visible ?? "" };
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

/** Todo lo que dice la ficha de un trámite, en el orden en que una persona lo explicaría. */
export function textoDeFicha(t: Tramite, nombre: string): string {
  const p: string[] = [];
  p.push(`${t.numero != null ? "Trámite número " + t.numero + ": " : ""}${nombre}.`);
  if (t.area) p.push(`Lo atiende ${t.area}${t.secretaria && t.secretaria !== t.area ? ", de la " + t.secretaria : ""}.`);
  const que = String(t.facil_descripcion || t.informacion || "").trim();
  if (que) p.push(`Qué es: ${que}`);
  const requisitos = requisitosNumerados(t.requisitos ?? "");
  if (requisitos.length) {
    p.push(requisitos.length === 1 ? "Necesita un requisito." : `Necesita ${requisitos.length} requisitos.`);
    requisitos.forEach((r, i) => p.push(`Requisito ${i + 1}: ${sinNumero(r)}.`));
  } else if (String(t.requisitos ?? "").trim()) {
    p.push(`Requisitos: ${String(t.requisitos).trim()}`);
  }
  if (String(t.costo ?? "").trim()) p.push(`Costo: ${String(t.costo).trim()}`);
  if (String(t.tiempo_respuesta ?? "").trim()) p.push(`Tiempo de respuesta: ${String(t.tiempo_respuesta).trim()}`);
  if (String(t.vigencia ?? "").trim()) p.push(`Vigencia: ${String(t.vigencia).trim()}`);
  if (String(t.domicilio ?? "").trim()) p.push(`Dónde: ${String(t.domicilio).trim()}`);
  if (String(t.horario ?? "").trim()) p.push(`Horario: ${String(t.horario).trim()}`);
  if (String(t.telefono ?? "").trim()) p.push(`Teléfono: ${digitosSeparados(String(t.telefono).trim())}`);
  p.push("Le recomendamos confirmar los costos y requisitos en el área responsable.");
  return p.map((x) => x.trim().replace(/([^.!?:])$/, "$1.")).join("\n");
}

// ---- quién está leyendo (los botones se enteran por aquí)
export interface EstadoVoz { leyendo: string | null; ultimo: string | null; pausado: boolean; error: string | null }
let estadoVoz: EstadoVoz = { leyendo: null, ultimo: null, pausado: false, error: null };
const oyentesVoz = new Set<() => void>();
function avisarVoz(): void { oyentesVoz.forEach((f) => f()); }
export function suscribirVoz(f: () => void): () => void { oyentesVoz.add(f); return () => { oyentesVoz.delete(f); }; }
export function verEstadoVoz(): EstadoVoz { return estadoVoz; }
function ponerEstado(e: Partial<EstadoVoz>): void { estadoVoz = { ...estadoVoz, ...e }; avisarVoz(); }

let partesVoz: string[] = [];
let indiceVoz = 0;
let rondaVoz = 0;
let vivas: SpeechSynthesisUtterance[] = []; // Chrome borra las frases en cola si nadie las sostiene
let despierta = 0;

function hablarDesde(desde: number): void {
  const s = window.speechSynthesis;
  const ronda = ++rondaVoz;
  const ajustes = leerAjustesVoz();
  const voz = vozElegida(ajustes.voz);
  vivas = [];
  for (let k = desde; k < partesVoz.length; k++) {
    const u = new SpeechSynthesisUtterance(partesVoz[k]!);
    u.lang = voz?.lang || "es-MX";
    if (voz) u.voice = voz;
    u.rate = ajustes.velocidad;
    u.pitch = 1;
    u.onstart = () => { if (ronda === rondaVoz) indiceVoz = k; };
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
  ponerEstado({ leyendo: null, pausado: false, error });
}

/** Lee en voz alta. «id» dice qué botón lo pidió (para mostrar su estado). Devuelve false si no hay voz. */
export function leerEnVoz(id: string, texto: string): boolean {
  if (!hayVoz()) return false;
  const partes = trocear(paraLeer(texto));
  if (!partes.length) return false;
  rondaVoz++;
  try { window.speechSynthesis.cancel(); } catch { /* nada en cola */ }
  partesVoz = partes;
  indiceVoz = 0;
  ponerEstado({ leyendo: id, ultimo: id, pausado: false, error: null });
  hablarDesde(0);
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
  if (estadoVoz.leyendo || estadoVoz.pausado) ponerEstado({ leyendo: null, pausado: false });
}

// Al salir de la página o esconderla, se calla (los celulares seguirían hablando con la pantalla apagada).
if (hayVoz()) {
  window.addEventListener("pagehide", () => detenerVoz());
}
