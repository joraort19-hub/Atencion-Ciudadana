// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Notificaciones del dispositivo: los mensajes del chat llegan a la bandeja del celular o la
 * computadora con sus propias herramientas (Web Push), aunque la página esté cerrada. El aviso dice
 * quién escribió y dónde; nunca lleva el texto del mensaje.
 */
import { useSyncExternalStore } from "react";
import { nube } from "./servicio";

/** «instalar»: iPhone o iPad con la página en Safari; ahí solo funcionan desde la pantalla de inicio. */
export type EstadoAvisos = "viendo" | "sin" | "instalar" | "bloqueado" | "apagado" | "encendido";
let estado: EstadoAvisos = "viendo";
const oyentes = new Set<() => void>();
const poner = (e: EstadoAvisos) => { if (e !== estado) { estado = e; oyentes.forEach((f) => f()); } };
export const useAvisos = (): EstadoAvisos => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f); }; }, () => estado);
export const avisosEncendidos = (): boolean => estado === "encendido";

const hay = () => "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
const esApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const conTope = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<T>((_, no) => window.setTimeout(() => no(new Error("avisos_tardo")), ms))]);
const listo = () => conTope(navigator.serviceWorker.ready, 20_000);

async function guardar(s: PushSubscription): Promise<void> {
  const k = s.toJSON().keys ?? {};
  const r = await nube.rpc("avisos_guardar", { p_endpoint: s.endpoint, p_p256dh: k["p256dh"], p_auth: k["auth"] });
  if (r.error) throw r.error;
}
async function llave(): Promise<Uint8Array<ArrayBuffer>> {
  const r = await nube.rpc("avisos_llave");
  if (r.error || !r.data) throw r.error ?? new Error("avisos_sin_llave");
  const t = atob(String(r.data).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}

/** Al entrar al chat: ve cómo está este dispositivo y renueva su registro a nombre de quien entró. */
export async function revisarAvisos(): Promise<void> {
  if (!hay()) { poner(esApple() && !instalada() ? "instalar" : "sin"); return; }
  if (Notification.permission === "denied") { poner("bloqueado"); return; }
  try {
    const s = await (await listo()).pushManager.getSubscription();
    if (!s || Notification.permission !== "granted") { poner("apagado"); return; }
    await guardar(s); poner("encendido");
  } catch { poner("apagado"); }
}

/** Debe llamarse al tocar un botón: el navegador pregunta si se permiten. */
export async function encenderAvisos(): Promise<void> {
  if (!hay()) { await revisarAvisos(); return; }
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") { poner(permiso === "denied" ? "bloqueado" : "apagado"); return; }
  const [registro, clave] = await Promise.all([listo(), llave()]);
  let s = await registro.pushManager.getSubscription();
  const actual = s?.options.applicationServerKey;
  if (s && actual && !new Uint8Array(actual).every((x, i) => x === clave[i])) { await s.unsubscribe(); s = null; }
  s ??= await conTope(registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave }), 30_000);
  await guardar(s); poner("encendido");
}

/** Deja de avisar en este dispositivo. También se hace al cerrar sesión, por si el equipo es compartido. */
export async function apagarAvisos(): Promise<void> {
  if (!hay()) return;
  const s = await (await conTope(navigator.serviceWorker.ready, 3000)).pushManager.getSubscription();
  if (s) {
    await conTope(Promise.resolve(nube.rpc("avisos_quitar", { p_endpoint: s.endpoint })), 5000).catch(() => undefined);
    await s.unsubscribe();
  }
  poner(Notification.permission === "denied" ? "bloqueado" : "apagado");
}
export async function salirDelChat(salir: () => Promise<void>): Promise<void> { await apagarAvisos().catch(() => undefined); await salir(); }

/**
 * Conversación con el service worker. Antes de mostrar un aviso, pregunta a las ventanas abiertas si
 * alguien ya está viendo esa conversación (no hace falta) o si la página va a sonar (el aviso llega callado).
 * Al tocar un aviso, pide abrir su conversación.
 */
export function atenderAvisos(viendo: (conv: string) => boolean, suena: (conv: string) => boolean, abrir: (conv: string) => void): () => void {
  if (!("serviceWorker" in navigator)) return () => undefined;
  const oir = (e: MessageEvent) => {
    const d = e.data as { tipo?: string; conv?: string } | null; if (!d?.conv) return;
    if (d.tipo === "chat-pregunta") e.ports[0]?.postMessage({ viendo: viendo(d.conv), suena: suena(d.conv) });
    else if (d.tipo === "chat-abrir") abrir(d.conv);
  };
  navigator.serviceWorker.addEventListener("message", oir); navigator.serviceWorker.startMessages();
  return () => navigator.serviceWorker.removeEventListener("message", oir);
}
