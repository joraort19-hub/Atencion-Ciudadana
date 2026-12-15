// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Cuántos mensajes del chat interno están sin leer, sin descargar el chat completo: lo usa la ventanilla para
 * pintar el contador junto a «Chat interno». Solo pregunta si en este equipo hay una sesión vigente del chat.
 */
import { useEffect, useState } from "react";
import { LLAVE_PUBLICA, LLAVE_SESION, SERVICIO } from "./config";

async function contar(): Promise<number> {
  let ficha = "";
  try {
    const s = JSON.parse(localStorage.getItem(LLAVE_SESION) ?? "null") as { access_token?: string; expires_at?: number } | null;
    if (s?.access_token && (s.expires_at ?? 0) * 1000 > Date.now() + 5000) ficha = s.access_token;
  } catch { /* sin sesión */ }
  if (!ficha) return 0;
  const r = await fetch(SERVICIO + "/rest/v1/rpc/mis_conversaciones", { method: "POST", headers: { apikey: LLAVE_PUBLICA, Authorization: "Bearer " + ficha, "Content-Type": "application/json" }, body: "{}" });
  if (!r.ok) return 0;
  return ((await r.json()) as { sin_leer: number }[]).reduce((s, c) => s + (c.sin_leer || 0), 0);
}

export function useSinLeer(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    const ver = () => { if (document.visibilityState === "visible" && navigator.onLine) contar().then((x) => vivo && setN(x)).catch(() => undefined); };
    ver();
    const reloj = window.setInterval(ver, 60_000);
    document.addEventListener("visibilitychange", ver);
    return () => { vivo = false; window.clearInterval(reloj); document.removeEventListener("visibilitychange", ver); };
  }, []);
  return n;
}
