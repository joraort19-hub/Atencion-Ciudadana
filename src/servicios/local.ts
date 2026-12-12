// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Lo que se guarda en este equipo (y nada más): favoritos (propuesta 23), historial del día (24),
 * tamaño de letra (8), los últimos trámites que consultó la persona (para retomarlos desde la portada)
 * y la conversación de la pestaña abierta (se borra sola al cerrarla). Si el navegador no permite
 * guardar (navegación privada), todo sigue funcionando. En modo quiosco no se guarda nada de esto.
 */
import { useCallback, useEffect, useState } from "react";

/**
 * Lee un dato guardado. Si está dañado o tiene otra forma (por ejemplo, de una versión anterior o
 * editado a mano), se usa el valor por omisión: un dato raro nunca deja la página en blanco.
 */
const leer = <T,>(clave: string, porOmision: T, limpiar?: (v: unknown) => T | null): T => {
  try {
    const v = localStorage.getItem(clave);
    if (!v) return porOmision;
    const datos: unknown = JSON.parse(v);
    if (!limpiar) return datos as T;
    const limpio = limpiar(datos);
    return limpio === null ? porOmision : limpio;
  } catch { return porOmision; }
};
const guardar = (clave: string, valor: unknown): void => {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new CustomEvent("ac:local", { detail: clave }));
};

/** Estado que vive en el equipo y se comparte entre pantallas abiertas. */
function useLocal<T>(clave: string, porOmision: T, limpiar?: (v: unknown) => T | null): [T, (v: T | ((antes: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => leer(clave, porOmision, limpiar));
  useEffect(() => {
    const alCambiar = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (k === clave || k === "*") setValor(leer(clave, porOmision, limpiar));
    };
    window.addEventListener("storage", alCambiar);
    window.addEventListener("ac:local", alCambiar);
    return () => { window.removeEventListener("storage", alCambiar); window.removeEventListener("ac:local", alCambiar); };
    // porOmision es una constante de cada llamada
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const poner = useCallback((v: T | ((antes: T) => T)) => {
    const nuevo = typeof v === "function" ? (v as (antes: T) => T)(leer(clave, porOmision, limpiar)) : v;
    guardar(clave, nuevo);
    setValor(nuevo);
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return [valor, poner];
}

export interface Recordado { id: number; numero: number | null; nombre: string; area: string }

// Formas válidas de lo guardado: lo que no las cumple se descarta sin romper nada.
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
function recordado(x: unknown): Recordado | null {
  if (!esObjeto(x) || typeof x.id !== "number" || !Number.isFinite(x.id) || typeof x.nombre !== "string") return null;
  return { id: x.id, numero: typeof x.numero === "number" ? x.numero : null, nombre: x.nombre, area: typeof x.area === "string" ? x.area : "" };
}
const listaDe = <T,>(v: unknown, cada: (x: unknown) => T | null): T[] | null =>
  Array.isArray(v) ? v.map(cada).filter((x): x is T => x !== null) : null;

export function useFavoritos() {
  const [lista, setLista] = useLocal<Recordado[]>("ac-favoritos", [], (v) => listaDe(v, recordado));
  const es = useCallback((id: number) => lista.some((f) => f.id === id), [lista]);
  const alternar = useCallback((t: Recordado) => setLista((antes) => antes.some((f) => f.id === t.id) ? antes.filter((f) => f.id !== t.id) : [...antes, t].slice(-24)), [setLista]);
  return { lista, es, alternar };
}

const hoy = () => new Date().toLocaleDateString("en-CA");
export function useHistorial() {
  const [guardado, setGuardado] = useLocal<{ dia: string; lista: (Recordado & { hora: string })[] }>("ac-historial", { dia: "", lista: [] }, (v) => {
    if (!esObjeto(v) || typeof v.dia !== "string") return null;
    const lista = listaDe(v.lista, (x) => { const r = recordado(x); return r && esObjeto(x) && typeof x.hora === "string" ? { ...r, hora: x.hora } : null; });
    return lista ? { dia: v.dia, lista } : null;
  });
  const lista = guardado.dia === hoy() ? guardado.lista : [];
  const anotar = useCallback((t: Recordado) => setGuardado((antes) => {
    const previos = antes.dia === hoy() ? antes.lista.filter((x) => x.id !== t.id) : [];
    const hora = new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    return { dia: hoy(), lista: [{ ...t, hora }, ...previos].slice(0, 12) };
  }), [setGuardado]);
  const borrar = useCallback(() => setGuardado({ dia: hoy(), lista: [] }), [setGuardado]);
  return { lista, anotar, borrar };
}

/** Los últimos trámites que vio la persona en la vista ciudadana (hasta 4, por 30 días). */
const TREINTA_DIAS = 30 * 24 * 3600 * 1000;
export function useRecientes() {
  const [guardado, setGuardado] = useLocal<(Recordado & { cuando: number })[]>("ac-recientes", [], (v) =>
    listaDe(v, (x) => { const r = recordado(x); return r && esObjeto(x) && typeof x.cuando === "number" ? { ...r, cuando: x.cuando } : null; }));
  const lista = guardado.filter((r) => Date.now() - r.cuando < TREINTA_DIAS);
  const anotar = useCallback((t: Recordado) => setGuardado((antes) => [{ ...t, cuando: Date.now() }, ...antes.filter((x) => x.id !== t.id)].slice(0, 4)), [setGuardado]);
  const borrar = useCallback(() => setGuardado([]), [setGuardado]);
  return { lista, anotar, borrar };
}

/** «Mi carpeta»: hasta seis trámites para llevarlos juntos en un solo PDF (se guarda solo en este equipo). */
export const MAXIMO_EN_CARPETA = 6;
export function useCarpeta() {
  const [lista, setLista] = useLocal<Recordado[]>("ac-carpeta", [], (v) => listaDe(v, recordado)?.filter((x) => x.numero != null).slice(0, MAXIMO_EN_CARPETA) ?? null);
  const tiene = useCallback((id: number) => lista.some((f) => f.id === id), [lista]);
  const alternar = useCallback((t: Recordado) => setLista((antes) => antes.some((f) => f.id === t.id) ? antes.filter((f) => f.id !== t.id)
    : antes.length >= MAXIMO_EN_CARPETA || t.numero == null ? antes : [...antes, t]), [setLista]);
  const poner = useCallback((nueva: Recordado[]) => setLista(nueva.filter((x) => x.numero != null).slice(0, MAXIMO_EN_CARPETA)), [setLista]);
  const vaciar = useCallback(() => setLista([]), [setLista]);
  return { lista, tiene, alternar, poner, vaciar, llena: lista.length >= MAXIMO_EN_CARPETA };
}

/** PDF e impresión en letra grande: lo que la persona eligió o, si no ha elegido, según el tamaño de letra de la página. */
export function useLetraGrande(): [boolean, (v: boolean) => void] {
  const [elegido, setElegido] = useLocal<"si" | "no" | "">("ac-pdf-grande", "", (v) => (v === "si" || v === "no" ? v : null));
  const [letra] = useLocal<Letra>("ac-letra", "normal", limpiarLetra);
  const grande = elegido ? elegido === "si" : letra !== "normal";
  // La impresión de la página sigue al mismo ajuste que el PDF.
  useEffect(() => { document.documentElement.classList.toggle("impresion-grande", grande); }, [grande]);
  return [grande, useCallback((v: boolean) => setElegido(v ? "si" : "no"), [setElegido])];
}

/** La conversación de la pestaña abierta: si la persona recarga la página, la encuentra donde la dejó. */
const CHARLA = "ac-charla";
const DOS_HORAS = 2 * 3600 * 1000;
export function leerCharla<T>(): { turnos: T[]; contexto: number | null } | null {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(CHARLA) ?? "null");
    if (!esObjeto(v) || !Array.isArray(v.turnos) || typeof v.hora !== "number" || !(Date.now() - v.hora <= DOS_HORAS)) return null;
    // Cada turno debe tener la forma que la pantalla sabe mostrar; si uno no la tiene, no se recupera nada.
    if (!v.turnos.every(turnoValido)) return null;
    return { turnos: v.turnos as T[], contexto: typeof v.contexto === "number" ? v.contexto : null };
  } catch { return null; }
}
function turnoValido(x: unknown): boolean {
  if (!esObjeto(x) || typeof x.clave !== "number") return false;
  if (x.de === "persona") return typeof x.texto === "string";
  if (x.de !== "asistente") return false;
  if ("escribiendo" in x) return false;
  if (typeof x.texto === "string") return true;
  if (esObjeto(x.respuesta)) {
    const r = x.respuesta;
    return typeof r.tipo === "string" && ["opciones", "relacionados", "aspectos", "sugerencias"].every((k) => Array.isArray(r[k]));
  }
  if (esObjeto(x.tramite) && typeof x.parte === "string") return typeof x.tramite.id === "number";
  for (const k of ["tarjeta", "oir"]) if (k in x) return esObjeto(x[k]) && typeof (x[k] as Record<string, unknown>).id === "number";
  if (esObjeto(x.baja)) return typeof x.baja.numero === "number" && typeof x.baja.nombre === "string";
  if (esObjeto(x.codigo)) return typeof x.codigo.codigo === "string";
  return false;
}
export function guardarCharla(turnos: unknown[], contexto: number | null): void {
  try {
    if (!turnos.length) { sessionStorage.removeItem(CHARLA); return; }
    const texto = JSON.stringify({ hora: Date.now(), turnos, contexto });
    if (texto.length < 600_000) sessionStorage.setItem(CHARLA, texto);
  } catch { /* sin almacenamiento o sin espacio: no pasa nada */ }
}
export function borrarCharla(): void {
  try { sessionStorage.removeItem(CHARLA); } catch { /* sin almacenamiento */ }
}

/**
 * «Vista para el ciudadano» abierta desde la ventanilla: esa pestaña muestra un botón visible para volver.
 * Vive solo en esta pestaña (sessionStorage), así que quien abre un trámite desde el QR de su PDF no lo ve.
 */
const DESDE_VENTANILLA = "ac-desde-ventanilla";
export function marcarDesdeVentanilla(): void {
  try { sessionStorage.setItem(DESDE_VENTANILLA, "1"); } catch { /* sin almacenamiento */ }
}
export function vieneDeVentanilla(): boolean {
  try { return sessionStorage.getItem(DESDE_VENTANILLA) === "1"; } catch { return false; }
}
export function olvidarVentanilla(): void {
  try { sessionStorage.removeItem(DESDE_VENTANILLA); } catch { /* sin almacenamiento */ }
}

export type Letra = "normal" | "grande" | "muy-grande";
const LETRAS: Letra[] = ["normal", "grande", "muy-grande"];
export function aplicarLetraGuardada(): void {
  document.documentElement.dataset.letra = leer<Letra>("ac-letra", "normal", limpiarLetra);
}
const limpiarLetra = (v: unknown): Letra | null => (LETRAS.includes(v as Letra) ? (v as Letra) : null);
export function useLetra() {
  const [letra, setLetra] = useLocal<Letra>("ac-letra", "normal", limpiarLetra);
  useEffect(() => { document.documentElement.dataset.letra = letra; }, [letra]);
  const siguiente = useCallback(() => setLetra(LETRAS[(LETRAS.indexOf(letra) + 1) % LETRAS.length]!), [letra, setLetra]);
  return { letra, siguiente, poner: setLetra };
}

/** Borra todo lo que la página guardó en este equipo (lo ofrece el aviso de privacidad). */
export function borrarTodo(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("ac-")) localStorage.removeItem(k);
    for (const k of Object.keys(sessionStorage)) if (k.startsWith("ac-")) sessionStorage.removeItem(k);
  } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new CustomEvent("ac:local", { detail: "*" }));
}

// ------------------------------------------------------------------ entrada oculta al panel de administración
/**
 * Entrada oculta al panel de administración: cinco toques (o clics) seguidos sobre la casa que está en
 * la cima de la quebrada. Es la única manera de que aparezca el inicio de sesión: si alguien escribe
 * la dirección del panel a mano, la página lo regresa al inicio.
 *
 * El paisaje está detrás de todo y no recibe toques, así que aquí se mira dónde cayó cada toque y si
 * ese punto está sobre la casa (y no sobre un botón, un campo o la barra).
 */

const TOQUES = 5;
const PAUSA_MAXIMA = 1600; // milisegundos entre un toque y el siguiente
const VIGENCIA = 3 * 60 * 1000; // la seña abre el panel durante 3 minutos
const MARGEN = 10; // un poco de holgura alrededor de la casa para el dedo

let abiertoHasta = 0;
let vigilando = false;

/** ¿Se hizo la seña hace poco? */
export function adminAbierto(): boolean {
  return Date.now() < abiertoHasta;
}

/** Vuelve a ocultar el panel (al salir). */
export function cerrarAdmin(): void {
  abiertoHasta = 0;
}

const INTERACTIVO = "button, a, input, textarea, select, label, summary, [role='button'], [role='menuitem'], [contenteditable], dialog, .barra, .redactar";

/** Empieza a escuchar la seña. Al completarla llama a «alAbrir». */
export function vigilarCasa(alAbrir: () => void): void {
  if (vigilando || typeof document === "undefined") return;
  vigilando = true;
  let cuenta = 0;
  let ultimo = 0;
  document.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const casa = document.querySelector<HTMLElement>(".paisaje.listo .q-pieza-mirador");
      if (!casa) return;
      const r = casa.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      const dentro = e.clientX >= r.left - MARGEN && e.clientX <= r.right + MARGEN && e.clientY >= r.top - MARGEN && e.clientY <= r.bottom + MARGEN;
      const sobreControl = e.target instanceof Element && Boolean(e.target.closest(INTERACTIVO));
      if (!dentro || sobreControl) { cuenta = 0; return; }
      const ahora = Date.now();
      cuenta = ahora - ultimo <= PAUSA_MAXIMA ? cuenta + 1 : 1;
      ultimo = ahora;
      // Una respuesta mínima de la casa a cada toque (casi imperceptible para quien no sabe).
      casa.classList.remove("casa-toque");
      void casa.offsetWidth;
      casa.classList.add("casa-toque");
      if (cuenta >= TOQUES) {
        cuenta = 0;
        abiertoHasta = Date.now() + VIGENCIA;
        casa.classList.add("casa-abierta");
        window.setTimeout(() => casa.classList.remove("casa-abierta"), 1400);
        alAbrir();
      }
    },
    { capture: true, passive: true },
  );
}

// ------------------------------------------------------------------ instalar la página como aplicación
/*
 * En Chrome, Edge y Android el navegador ofrece instalar con un aviso propio («beforeinstallprompt»):
 * se guarda para lanzarlo cuando la persona toca «Instalar». En iPhone y iPad no existe ese aviso: se
 * instala con Compartir › Agregar a inicio, y aquí solo se explican los pasos. Si la página ya se abrió
 * como aplicación instalada, no se ofrece nada.
 */
interface AvisoDeInstalacion extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
export type FormaDeInstalar = "nativa" | "iphone" | "ipad" | "mac" | "android-firefox" | null;
let avisoGuardado: AvisoDeInstalacion | null = null;
let instalada = false;
const avisarInstalacion = () => window.dispatchEvent(new Event("ac:instalacion"));

export function yaInstalada(): boolean {
  if (instalada) return true;
  try {
    return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: minimal-ui)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

export function vigilarInstalacion(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); avisoGuardado = e as AvisoDeInstalacion; avisarInstalacion(); });
  window.addEventListener("appinstalled", () => { instalada = true; avisoGuardado = null; avisarInstalacion(); });
}

/** Cómo se puede instalar en este equipo (o null si ya está instalada o el navegador no lo permite). */
export function formaDeInstalar(): FormaDeInstalar {
  if (yaInstalada()) return null;
  if (avisoGuardado) return "nativa";
  const ua = navigator.userAgent;
  // El iPad se presenta como Mac; se le distingue porque tiene pantalla táctil.
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && ((navigator.maxTouchPoints ?? 0) > 1 || "ontouchend" in document));
  if (/iPhone|iPod/.test(ua)) return "iphone";
  if (ipad) return "ipad";
  if (/Android/.test(ua) && /Firefox/.test(ua)) return "android-firefox";
  // Safari de Mac (17 o posterior): Archivo › Agregar al Dock.
  if (/Macintosh/.test(ua) && /Version\/1[7-9]|Version\/[2-9]\d/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return "mac";
  return null;
}

/** Lanza el aviso del navegador. Devuelve true si la persona aceptó. */
export async function instalarAhora(): Promise<boolean> {
  const aviso = avisoGuardado;
  if (!aviso) return false;
  avisoGuardado = null;
  try {
    await aviso.prompt();
    const { outcome } = await aviso.userChoice;
    if (outcome === "accepted") instalada = true;
    return outcome === "accepted";
  } catch { return false; } finally { avisarInstalacion(); }
}

/** Para los botones: la forma de instalar, al día. */
export function useInstalacion(): FormaDeInstalar {
  const [forma, setForma] = useState<FormaDeInstalar>(() => (typeof window === "undefined" ? null : formaDeInstalar()));
  useEffect(() => {
    const actualizar = () => setForma(formaDeInstalar());
    window.addEventListener("ac:instalacion", actualizar);
    actualizar();
    return () => window.removeEventListener("ac:instalacion", actualizar);
  }, []);
  return forma;
}
