// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Pequeñas ayudas de presentación compartidas por las pantallas. */
import type { Tramite } from "../modelos/tipos";

const plano = (t: string) => t.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase().trim();

/** Clase del costo (igual que en el motor, para no cargarlo en la pantalla). */
export function claseDeCosto(costo: string): "gratuito" | "pago" | "consultar" {
  const c = plano(String(costo ?? ""));
  if (!c || /^no aplica/.test(c)) return "consultar";
  if (/^(sin costo|gratuito|gratis|no tiene costo|no genera costo)/.test(c)) return "gratuito";
  if (/\$|uma|peso|\d/.test(c)) return "pago";
  return "consultar";
}

/** El costo en pocas palabras, para la tarjeta. */
export function costoBreve(t: Tramite): string {
  const costo = String(t.costo ?? "").trim();
  if (costo && costo.length <= 40 && !costo.includes("\n")) return costo;
  const clase = claseDeCosto(costo);
  if (clase === "gratuito") return "Sin costo";
  const montos = [...costo.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)/g)].map((m) => Number(m[1]!.replace(/,/g, ""))).filter((n) => n > 0);
  const pesos = (n: number) => "$" + n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (montos.length === 1) return pesos(montos[0]!);
  if (montos.length > 1) return "Desde " + pesos(Math.min(...montos));
  if (clase === "pago") return /seg[uú]n|variable|depende|sobre el valor|%/i.test(costo) ? "Variable: vea el costo" : "Con pago";
  return "Por confirmar";
}

/** Folio local para la ficha en PDF: fecha y cuatro letras al azar. */
export function folioLocal(): string {
  const d = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  const letras = "ACDEFGHJKMNPQRTUVWXY34679";
  const azar = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => letras[b % letras.length]).join("");
  return `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-${azar}`;
}

/** Descarga un archivo con el nombre indicado (PC, Android, iPhone y iPad con iOS 15 o posterior). */
export function descargar(archivo: Blob, nombre: string): void {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Entrega un archivo de la mejor manera según el equipo. En celulares y tabletas abre el menú de
 * compartir del sistema (guardar en Archivos, imprimir, WhatsApp, correo…), que funciona también con la
 * página instalada como aplicación; si el equipo no lo permite, o en una PC, lo descarga.
 * Para que el menú de compartir se abra, hay que llamarla en el mismo toque del botón (sin esperas antes).
 */
export async function entregarArchivo(archivo: Blob, nombre: string, titulo: string): Promise<"compartido" | "descargado" | "cancelado"> {
  const tactil = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const nav = navigator as Navigator & { canShare?(datos: ShareData): boolean };
  if (tactil && typeof nav.share === "function" && typeof File === "function") {
    try {
      const doc = new File([archivo], nombre, { type: archivo.type || "application/pdf" });
      if (!nav.canShare || nav.canShare({ files: [doc] })) {
        await nav.share({ files: [doc], title: titulo });
        return "compartido";
      }
    } catch (falla) {
      if (falla instanceof DOMException && falla.name === "AbortError") return "cancelado";
      // Sin permiso para compartir (o el sistema no aceptó el archivo): se descarga.
    }
  }
  descargar(archivo, nombre);
  return "descargado";
}

/**
 * Imprime solo un elemento (una ficha) y no toda la conversación. Se copia a una caja aparte que es lo
 * único que se ve al imprimir; al cerrar el cuadro de impresión, la caja se quita.
 */
export function imprimirSolo(elemento: Element | null | undefined): void {
  if (!elemento) { window.print(); return; }
  document.getElementById("ac-impresion")?.remove();
  const caja = document.createElement("div");
  caja.id = "ac-impresion";
  caja.appendChild(elemento.cloneNode(true));
  // En papel no hay nada que tocar: lo plegado («Solo si es su caso») sale abierto.
  caja.querySelectorAll("details.req-caso").forEach((d) => d.setAttribute("open", ""));
  document.body.appendChild(caja);
  const raiz = document.documentElement;
  raiz.classList.add("imprimiendo-uno");
  let listo = false;
  const limpiar = () => {
    if (listo) return;
    listo = true;
    raiz.classList.remove("imprimiendo-uno");
    caja.remove();
    window.removeEventListener("afterprint", despues);
    document.removeEventListener("pointerdown", limpiar, true);
    document.removeEventListener("keydown", limpiar, true);
  };
  // La copia solo se ve al imprimir, así que puede esperar: se quita cuando la persona vuelve a tocar la
  // página (en iPhone y iPad el aviso de «terminó de imprimir» llega antes de que el sistema tome la hoja).
  const despues = () => {
    window.setTimeout(() => {
      document.addEventListener("pointerdown", limpiar, true);
      document.addEventListener("keydown", limpiar, true);
    }, 400);
  };
  window.addEventListener("afterprint", despues);
  window.setTimeout(limpiar, 10 * 60 * 1000);
  window.print();
}

/**
 * Dirección de un formato oficial: un enlace completo (https://…) o un archivo de la carpeta
 * «formatos» del repositorio (solicitud.pdf), que se publica junto con la página.
 */
export function enlaceDeFormato(valor: string | null | undefined): string {
  const v = String(valor ?? "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) { try { return new URL(v).toString(); } catch { return ""; } }
  const nombre = v.replace(/^\.?\/?formatos\//i, "");
  if (!/^[\w\u00c0-\u024f .()-]{1,120}\.(pdf|docx?|xlsx?)$/i.test(nombre) || nombre.includes("..")) return "";
  const base = window.location.href.split("#")[0]!.split("?")[0]!;
  return new URL("formatos/" + encodeURIComponent(nombre), base).toString();
}

/** Dirección pública de un trámite, para los códigos QR y los enlaces. */
export function enlaceDeTramite(numero: number | null, escuchar = false, huella = ""): string {
  const base = window.location.href.split("#")[0]!.split("?")[0]!;
  // «v» lleva la huella de la ficha al imprimir: si después cambia, la página lo avisa al escanear.
  return `${base}#/ciudadano?t=${numero ?? ""}${escuchar ? "&escuchar=1" : ""}${huella ? "&v=" + huella : ""}`;
}
