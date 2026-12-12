// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Presentación del texto del catálogo y de las fechas, igual que en la versión anterior. */
import { useLayoutEffect, type ReactNode } from "react";
import type { Tramite } from "../modelos/tipos";

const lineasDe = (texto: string | null | undefined): string[] => String(texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
export const esRequisito = (linea: string): boolean => /^\d+\.\s/.test(linea);
export const requisitosNumerados = (texto: string): string[] => lineasDe(texto).filter(esRequisito);

export type Glosador = (linea: string, vistos: Set<number>) => ReactNode;
interface Casillas { marcados: Set<number>; alternar(posicion: number): void }

/** Convierte el texto del catálogo (con saltos y numeración) en párrafos ordenados. React escapa todo el contenido. */
export function TextoRico({ texto, casillas, glosar }: { texto: string; casillas?: Casillas; glosar?: Glosador }): ReactNode {
  const lineas = lineasDe(texto);
  if (!lineas.length) return <p className="sin-dato">El catálogo no tiene este dato.</p>;
  const vistos = new Set<number>();
  const con = (linea: string): ReactNode => (glosar ? glosar(linea, vistos) : linea);
  let posicion = -1;
  return lineas.map((linea, i) => {
    if (/^\d+\.\d+\.?\s/.test(linea) || /^[•·\-–]\s/.test(linea)) return <p key={i} className="sangria">{con(linea)}</p>;
    if (esRequisito(linea)) {
      posicion += 1;
      if (!casillas) return <p key={i}>{con(linea)}</p>;
      const mia = posicion;
      return (
        <label key={i} className="requisito">
          <input type="checkbox" checked={casillas.marcados.has(mia)} onChange={() => casillas.alternar(mia)} />
          <span>{con(linea)}</span>
        </label>
      );
    }
    if (/^nota\b/i.test(linea)) return <p key={i} className="nota">{con(linea)}</p>;
    if ((/:$/.test(linea) || /^[A-Z]\)\s/.test(linea)) && linea.length < 130) return <p key={i} className="subtitulo">{con(linea)}</p>;
    return <p key={i}>{con(linea)}</p>;
  });
}

/** Primera idea del texto, para no soltar un párrafo entero de entrada. */
export function breve(texto: string, largo: number): string {
  const limpio = String(texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo);
  const punto = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("; "));
  return punto > largo * 0.5 ? corte.slice(0, punto + 1) : corte.slice(0, corte.lastIndexOf(" ")) + "…";
}

/** Separa el nombre del trámite de su lista de modalidades (A, B, C…). */
export function partirNombre(nombre: string): { titulo: string; modalidades: string[] } {
  const lineas = lineasDe(nombre);
  if (lineas.length <= 1) return { titulo: lineas[0] ?? "", modalidades: [] };
  const titulo = lineas[0]!.replace(/,?\s*(?:con|en)\s+(?:las|sus)\s+(?:siguientes\s+)?modalidad(?:es)?(?:\s+de)?\s*(?::\s*)?$/i, "");
  return { titulo, modalidades: lineas.slice(1) };
}
export const nombreEnLinea = (nombre: string): string => String(nombre ?? "").replace(/\s+/g, " ").trim();
export function modalidad(t: Tramite): string {
  return [t.presencial === "Sí" ? "Presencial" : "", t.digital === "Sí" ? "En línea" : ""].filter(Boolean).join(" y ");
}
/** Solo se enlazan direcciones http(s); cualquier otra cosa se descarta. */
export function enlaceSeguro(url: string | null | undefined): string {
  try {
    const u = new URL(String(url ?? ""));
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch { return ""; }
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const hora = (fecha: string): string => String(fecha ?? "").slice(11, 16);
export function dia(fecha: string, hoy: string): string {
  const d = String(fecha ?? "").slice(0, 10);
  if (!d) return "";
  if (d === hoy) return "Hoy";
  const ayer = new Date(hoy + "T12:00:00");
  ayer.setDate(ayer.getDate() - 1);
  if (d === ayer.toISOString().slice(0, 10)) return "Ayer";
  return `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1] ?? ""}${d.slice(0, 4) === hoy.slice(0, 4) ? "" : " de " + d.slice(0, 4)}`;
}
export const cuando = (fecha: string | null | undefined, hoy: string): string => (!fecha ? "" : fecha.slice(0, 10) === hoy ? hora(fecha) : dia(fecha, hoy));
export const fechaLarga = (fecha: string): string => `${Number(fecha.slice(8, 10))} de ${MESES[Number(fecha.slice(5, 7)) - 1] ?? ""} de ${fecha.slice(0, 4)}`;
export const idDeEnvio = (): string => "c-" + crypto.getRandomValues(new Uint32Array(3)).reduce((s, n) => s + n.toString(36), "");

// ------------------------------------------------------------------ título de la pestaña y clase de la página
/** Clase del cuerpo y título de cada pantalla. Los estilos ya vienen en un solo paquete (sin parpadeo entre pantallas). */

export const HOJAS = { ventanilla: [], ciudadano: [] } as const;

export function useHojas(_nombres: readonly string[], claseDelCuerpo: string, titulo: string): boolean {
  useLayoutEffect(() => {
    const quiosco = document.body.classList.contains("modo-quiosco");
    document.body.className = claseDelCuerpo + (quiosco ? " modo-quiosco" : "");
    document.title = titulo;
    document.dispatchEvent(new Event("ac:contexto"));
  }, [claseDelCuerpo, titulo]);
  return true;
}
