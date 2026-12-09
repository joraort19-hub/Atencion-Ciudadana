// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Comunicación con el motor del asistente. Corre en un Worker (propuesta 14); si el navegador no
 * lo permite, corre en la página misma. Las pantallas lo usan como antes usaban la API.
 */
import type { Guia, Opcion, Respuesta, Tramite, TramiteEnLista } from "../modelos/tipos";
import { enlaceDeTramite, folioLocal } from "../utiles/formato";

type Pendiente = { resolver(v: unknown): void; rechazar(e: Error): void };
let trabajador: Worker | null = null;
let consecutivo = 0;
const pendientes = new Map<number, Pendiente>();
let enPagina: ((metodo: string, args: unknown[]) => Promise<unknown>) | null = null;

function iniciar(): void {
  if (trabajador || enPagina) return;
  try {
    trabajador = new Worker(new URL("./motor.worker.ts", import.meta.url), { type: "module", name: "asistente" });
    trabajador.onmessage = (e: MessageEvent<{ id: number; ok: boolean; valor?: unknown; error?: string }>) => {
      const p = pendientes.get(e.data.id);
      if (!p) return;
      pendientes.delete(e.data.id);
      if (e.data.ok) p.resolver(e.data.valor); else p.rechazar(new Error(e.data.error));
    };
    trabajador.onerror = () => pasarAPagina();
  } catch { pasarAPagina(); }
}

/** Si el Worker no arranca (navegadores viejos o bloqueados), el motor se carga en la página. */
function pasarAPagina(): void {
  trabajador?.terminate();
  trabajador = null;
  const espera = import("./motor-nucleo").then((m) => m.atender);
  enPagina = async (metodo, args) => (await espera)(metodo, args);
  // Lo que estaba pendiente en el Worker se vuelve a pedir aquí.
  const reintentos = [...pendientes.entries()];
  pendientes.clear();
  for (const [, p] of reintentos) p.rechazar(new Error("reintentar"));
}

async function llamar<T>(metodo: string, ...args: unknown[]): Promise<T> {
  iniciar();
  if (enPagina) return (await enPagina(metodo, args)) as T;
  try {
    return await new Promise<T>((resolver, rechazar) => {
      const id = ++consecutivo;
      pendientes.set(id, { resolver: resolver as (v: unknown) => void, rechazar });
      trabajador!.postMessage({ id, metodo, args });
    });
  } catch (error) {
    const respaldo = enPagina as ((metodo: string, args: unknown[]) => Promise<unknown>) | null;
    if ((error as Error).message === "reintentar" && respaldo) {
      // El catálogo se carga de nuevo en la página antes de contestar.
      if (metodo !== "cargar" && ultimaCarga) await respaldo("cargar", ultimaCarga);
      return (await respaldo(metodo, args)) as T;
    }
    throw error;
  }
}

let ultimaCarga: [string, string] | null = null;

export interface RespuestaMotor extends Respuesta { quiso_decir: string[] }
export interface FiltroExplorar { secretaria?: string; costo?: "" | "gratuito" | "pago" | "consultar"; modalidad?: "" | "presencial" | "linea"; texto?: string }
export interface TramiteExplorado extends Opcion { secretaria: string; costo: "gratuito" | "pago" | "consultar"; presencial: boolean; digital: boolean }
export interface Codigo { codigo: string; total: number; faltan: number }
export interface CodigoLeido { codigo: string; tramite_id: number; numero: number; marcados: number[]; total: number; cambio: boolean }

export const motor = {
  cargar(url: string, huella: string) { ultimaCarga = [url, huella]; return llamar<{ total: number; huella: string }>("cargar", url, huella); },
  salud: () => llamar<{ tramites: number; costos: { uma: string; ejercicio: string; nota: string; vencido: boolean }; guias: { id: number; titulo: string; pasos: number }[] }>("salud"),
  lista: (opciones: { q?: string; areaId?: number; limite?: number } = {}) => llamar<{ total: number; tramites: TramiteEnLista[] }>("lista", opciones),
  explorar: (filtro: FiltroExplorar) => llamar<TramiteExplorado[]>("explorar", filtro),
  tramite: (id: number) => llamar<Tramite | null>("tramite", id),
  tramitePorNumero: (numero: number) => llamar<Tramite | null>("tramitePorNumero", numero),
  glosario: () => llamar<{ glosario: { termino: string; definicion: string; formas: string[] }[] }>("glosario"),
  guia: (id: number) => llamar<Guia | null>("guia", id),
  sugerencias: (texto: string, limite = 10) => llamar<{ sugerencias: Opcion[] }>("sugerencias", texto, limite),
  preguntar: (mensaje: string, contexto: number | null, origen: "ciudadano" | "ventanilla") => llamar<RespuestaMotor>("preguntar", mensaje, contexto, origen),
  fichaRevisada: (id: number, requisitos: { texto: string; trae: boolean }[], revisado: { nombre: string; modulo: string }) => llamar<Record<string, unknown>>("fichaRevisada", id, requisitos, revisado),
  codigo: (id: number, marcados: number[]) => llamar<Codigo>("codigo", id, marcados),
  leerCodigo: (texto: string) => llamar<CodigoLeido | null>("leerCodigo", texto),
};

type GeneradorQR = (tipo: number, correccion: "L" | "M" | "Q" | "H") => { addData(t: string): void; make(): void; getModuleCount(): number; isDark(f: number, c: number): boolean };

/**
 * El PDF de la ficha de un trámite: el mismo generador de la versión 2.1, más (si el trámite tiene
 * número) un código QR al final para abrir la ficha en la página y escucharla en voz alta.
 */
export async function crearPdfDeFicha(
  tramite: Tramite,
  requisitos: { texto: string; trae: boolean }[],
  revisado: { nombre: string; modulo: string },
  opciones: { titulo?: string; institucion: string; consulta?: boolean },
): Promise<{ archivo: Blob; nombre: string; folio: string }> {
  const [{ generar }, ficha, qr] = await Promise.all([
    import("../../motor/fichaPdf.js"),
    motor.fichaRevisada(tramite.id, requisitos, revisado),
    tramite.numero != null ? import("qrcode-generator") : Promise.resolve(null),
  ]);
  let escuchar: { url: string; modulos: boolean[][] } | undefined;
  if (qr && tramite.numero != null) {
    try {
      const fabrica = ((qr as unknown as { default?: GeneradorQR }).default ?? qr) as unknown as GeneradorQR;
      const url = enlaceDeTramite(tramite.numero, true);
      const codigo = fabrica(0, "M");
      codigo.addData(url);
      codigo.make();
      const n = codigo.getModuleCount();
      escuchar = { url, modulos: Array.from({ length: n }, (_, f) => Array.from({ length: n }, (_, c) => codigo.isDark(f, c))) };
    } catch { escuchar = undefined; /* sin QR, el resto del PDF sigue igual */ }
  }
  const folio = folioLocal();
  const bytes = generar(ficha, folio, opciones.institucion, __VERSION__, opciones.titulo, { consulta: opciones.consulta === true, escuchar }) as Uint8Array;
  return { archivo: new Blob([bytes as BlobPart], { type: "application/pdf" }), nombre: `ficha-${tramite.numero ?? tramite.id}-${folio}.pdf`, folio };
}
