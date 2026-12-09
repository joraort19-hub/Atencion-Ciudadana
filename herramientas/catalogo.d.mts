// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Tipos del módulo del catálogo (lo usa también el panel de administración en el navegador).
export interface Columna extends Array<unknown> { 0: string; 1: string; 2: "entero" | "texto"; 3: boolean; 4: number }
export interface Hoja { hoja: string; tabla: string; nota: string; columnas: [string, string, "entero" | "texto", boolean, number][] }
export interface Problema { hoja?: string; fila?: number | null; texto: string; grave?: boolean }
export type Registro = Record<string, string | number | null | undefined> & { _fila: number };
export const HOJAS: Hoja[];
export function claveDeEncabezado(texto: unknown): string;
export function leerExcel(rutaOBytes: string | Uint8Array | ArrayBuffer): Promise<{ tablas: Record<string, Registro[]>; problemas: Problema[] }>;
export function revisar(tablas: Record<string, Registro[]>, problemasDeLectura?: Problema[]): { errores: Problema[]; avisos: Problema[] };
export function armar(tablas: Record<string, Registro[]>): { tramites: Record<string, unknown>[]; areas: Record<string, unknown>[] } & Record<string, unknown>;
