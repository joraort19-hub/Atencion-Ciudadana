// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * El asistente trabaja aquí, aparte de la pantalla (propuesta 14): así la página nunca se congela,
 * ni al cargar el catálogo ni al buscar en equipos modestos.
 */
import { atender } from "./motor-nucleo";

interface Ambito { onmessage: ((e: MessageEvent<{ id: number; metodo: string; args: unknown[] }>) => void) | null; postMessage(mensaje: unknown): void }
const ambito = self as unknown as Ambito;
ambito.onmessage = async (e) => {
  const { id, metodo, args } = e.data;
  try {
    ambito.postMessage({ id, ok: true, valor: await atender(metodo, args) });
  } catch (error) {
    ambito.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
