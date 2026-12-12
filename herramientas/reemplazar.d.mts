// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
import type { Registro } from "./catalogo.mjs";
export interface OpcionesDeBusqueda { columnas?: string[]; palabraCompleta?: boolean; acentos?: boolean; mayusculas?: boolean }
export interface Hallazgo {
  clave: string; tabla: "areas" | "tramites"; id: number; numero: number | null; titulo: string; campo: string; rotulo: string;
  antes: string; despues: string; veces: number; tramos: [number, number][]; enArea: boolean; afecta: number;
}
export const COLUMNAS_DE_BUSQUEDA: Record<"areas" | "tramites", [string, string][]>;
export const DATOS_DEL_AREA: Set<string>;
export function tramos(texto: unknown, buscar: unknown, opciones?: OpcionesDeBusqueda): [number, number][];
export function tramosPendientes(texto: unknown, buscar: unknown, reemplazo: unknown, opciones?: OpcionesDeBusqueda): [number, number][];
export function reemplazar(texto: unknown, buscar: unknown, reemplazo: unknown, opciones?: OpcionesDeBusqueda): { texto: string; veces: number };
export function buscarEnCatalogo(tablas: Record<string, Registro[]>, buscar: string, reemplazo: string, opciones?: OpcionesDeBusqueda): Hallazgo[];
export function agruparCambios(hallazgos: Hallazgo[]): { tabla: "areas" | "tramites"; id: number; cambios: Record<string, string> }[];
