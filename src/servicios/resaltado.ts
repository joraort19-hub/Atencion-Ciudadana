// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Resalta en pantalla lo que se está leyendo en voz alta, para seguir la lectura con la vista.
 *
 * - Marca el renglón o la parte de la ficha que suena (funciona en cualquier navegador).
 * - Donde el navegador lo permite (resaltes de texto sin tocar la página), subraya la frase exacta y,
 *   si la voz avisa cada palabra, la palabra que va sonando.
 * - Mantiene a la vista lo que se lee, sin pelear con quien desliza la pantalla por su cuenta.
 * - Al tocar otro renglón de la ficha, la lectura sigue desde ahí.
 *
 * Se descarga solo cuando alguien pide escuchar (no pesa en el arranque de la página).
 */
import { leerDesdeClave, suscribirLectura, verLectura, type Lectura } from "./trato";

type Registro = { set(nombre: string, valor: unknown): void; delete(nombre: string): void };
const registro = (): Registro | null => {
  const css = (globalThis as { CSS?: { highlights?: Registro } }).CSS;
  return css?.highlights && typeof (globalThis as { Highlight?: unknown }).Highlight === "function" ? css.highlights : null;
};
const nuevoResalte = (rango: Range): unknown => new (globalThis as unknown as { Highlight: new (r: Range) => unknown }).Highlight(rango);

let listo = false;
let ambito: Element | null = null;
let bloque: Element | null = null;
let manual = 0;

/** Empieza a escuchar a la voz (una sola vez). */
export function prepararResaltado(): void {
  if (listo) return;
  listo = true;
  const tocar = () => { manual = Date.now(); };
  window.addEventListener("wheel", tocar, { passive: true });
  window.addEventListener("touchmove", tocar, { passive: true });
  window.addEventListener("keydown", (e) => { if (/^(Arrow|Page|Home|End| )/.test(e.key)) tocar(); }, { passive: true });
  suscribirLectura(pintar);
  pintar(verLectura());
}

function limpiar(): void {
  const r = registro();
  r?.delete("ac-frase");
  r?.delete("ac-palabra");
  bloque?.removeAttribute("data-leyendo");
  bloque = null;
  if (ambito) {
    ambito.removeAttribute("data-lectura-activa");
    ambito.removeEventListener("click", alTocar);
    ambito = null;
  }
}

/** Tocar otro renglón de lo que se está leyendo: la lectura sigue desde ahí. */
function alTocar(e: Event): void {
  const objetivo = e.target instanceof Element ? e.target : null;
  if (!objetivo || !ambito || objetivo.closest("button, a, input, label, summary, select, textarea, [role='button']")) return;
  const tocado = objetivo.closest<HTMLElement>("[data-leer]");
  if (!tocado || !ambito.contains(tocado) || tocado === bloque) return;
  if (leerDesdeClave(tocado.dataset.leer ?? "")) manual = 0;
}

const visible = (el: Element): boolean => el instanceof HTMLElement && el.offsetParent !== null;

function pintar(l: Lectura | null): void {
  if (!l || !l.ambito || !document.contains(l.ambito)) { limpiar(); return; }
  if (l.ambito !== ambito) {
    limpiar();
    ambito = l.ambito;
    ambito.setAttribute("data-lectura-activa", "");
    ambito.addEventListener("click", alTocar);
  }
  const marcas = [...ambito.querySelectorAll<HTMLElement>(`[data-leer="${l.clave.replace(/["\\]/g, "")}"]`)];
  // Si lo que se lee está dentro de un apartado plegado («Solo si es su caso»), se abre para que se vea.
  const plegado = marcas.map((el) => (el.closest("summary") ? null : el.closest("details:not([open])"))).find((d): d is HTMLDetailsElement => d instanceof HTMLDetailsElement);
  if (plegado) plegado.open = true;
  const hallado = marcas.find(visible) ?? null;
  if (hallado !== bloque) {
    bloque?.removeAttribute("data-leyendo");
    bloque = hallado;
    bloque?.setAttribute("data-leyendo", "");
    if (bloque) aLaVista(bloque);
  }
  const r = registro();
  if (!r) return;
  const frase = bloque && l.escrito ? rangoDe(bloque, l.escrito, null) : null;
  if (frase) r.set("ac-frase", nuevoResalte(frase)); else r.delete("ac-frase");
  const palabra = bloque && l.escrito && l.palabra ? rangoDe(bloque, l.escrito, l.palabra) : null;
  if (palabra) r.set("ac-palabra", nuevoResalte(palabra)); else r.delete("ac-palabra");
}

/** Lleva a la vista lo que se lee, salvo que la persona acabe de mover la pantalla por su cuenta. */
function aLaVista(el: Element): void {
  if (Date.now() - manual < 4000) return;
  const caja = el.getBoundingClientRect();
  const alto = window.innerHeight;
  if (caja.top >= 96 && caja.bottom <= alto - 120) return;
  const calmado = document.documentElement.classList.contains("equipo-modesto") || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  try { el.scrollIntoView({ block: caja.height > alto * 0.55 ? "start" : "center", behavior: calmado ? "auto" : "smooth" }); } catch { el.scrollIntoView(); }
}

/**
 * El lugar exacto de un texto dentro de un bloque de la página, aunque esté repartido en varios
 * elementos (palabras del glosario, negritas). Los espacios seguidos cuentan como uno.
 * «tramo» limita el resultado a una parte del texto (la palabra que suena).
 */
function rangoDe(raiz: Element, texto: string, tramo: [number, number] | null): Range | null {
  const buscado = texto.replace(/\s+/g, " ").trim();
  if (!buscado || (tramo && buscado !== texto)) return null;
  const nodos: Text[] = [];
  const caminante = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = caminante.nextNode(); n; n = caminante.nextNode()) {
    if (!(n.parentElement?.closest("[data-no-leer]"))) nodos.push(n as Text);
  }
  let junto = "";
  const origen: [Text, number][] = [];
  let espacio = true;
  for (const nodo of nodos) {
    const valor = nodo.data;
    for (let i = 0; i < valor.length; i++) {
      const esEspacio = /\s/.test(valor[i]!);
      if (esEspacio && espacio) continue;
      junto += esEspacio ? " " : valor[i];
      origen.push([nodo, i]);
      espacio = esEspacio;
    }
  }
  let inicio = junto.indexOf(buscado);
  let largo = buscado.length;
  if (inicio < 0) {
    const sinFinal = buscado.replace(/[.;:,!?]+$/, "");
    inicio = sinFinal ? junto.indexOf(sinFinal) : -1;
    largo = sinFinal.length;
  }
  if (inicio < 0 || !largo) return null;
  let desde = inicio;
  let hasta = inicio + largo;
  if (tramo) { desde = inicio + tramo[0]; hasta = Math.min(inicio + tramo[1], inicio + largo); }
  const a = origen[desde];
  const b = origen[hasta - 1];
  if (!a || !b || hasta <= desde) return null;
  try {
    const rango = document.createRange();
    rango.setStart(a[0], a[1]);
    rango.setEnd(b[0], b[1] + 1);
    return rango;
  } catch { return null; }
}
