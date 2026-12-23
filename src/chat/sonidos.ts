// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Los sonidos de alerta del chat interno. Se generan en el equipo (no se descarga ningún archivo de audio). */
export const SONIDOS = [
  ["burbuja", "Burbuja", "Un «pop» corto y discreto"],
  ["grillo", "Grillo", "Tres cantos agudos"],
  ["suave", "Alerta suave", "Dos notas tranquilas"],
  ["fuerte", "Alerta fuerte", "Para no dejar pasar ningún mensaje"],
  ["equipo", "El de este dispositivo", "El sonido de avisos que ya tiene su celular o computadora"],
] as const;
export type Sonido = (typeof SONIDOS)[number][0];
const LLAVE = "ac-chat-sonido";

export function sonidoElegido(): Sonido {
  try { const v = localStorage.getItem(LLAVE); if (SONIDOS.some(([s]) => s === v)) return v as Sonido; } catch { /* sin almacén */ }
  return "burbuja";
}
export function elegirSonido(s: Sonido): void { try { localStorage.setItem(LLAVE, s); } catch { /* sin almacén */ } }

let audio: AudioContext | null = null;
/** Una nota: de la frecuencia «de» a «a», con entrada y salida suaves para que no truene. */
function nota(c: AudioContext, salida: AudioNode, forma: OscillatorType, de: number, a: number, inicio: number, dura: number, fuerza: number) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + inicio;
  o.type = forma; o.frequency.setValueAtTime(de, t); if (a !== de) o.frequency.exponentialRampToValueAtTime(a, t + dura);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(fuerza, t + Math.min(0.012, dura / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g).connect(salida); o.start(t); o.stop(t + dura + 0.02);
}

/** ¿Este navegador deja mostrar avisos del sistema? (son los que hacen sonar el tono propio del equipo). */
export const hayAvisosDelEquipo = (): boolean => typeof Notification !== "undefined";

/** Pide permiso para los avisos del sistema. Debe llamarse al tocar un botón. */
export async function permisoDelEquipo(): Promise<"si" | "no" | "sin"> {
  if (!hayAvisosDelEquipo()) return "sin";
  try { return (Notification.permission === "granted" ? "granted" : await Notification.requestPermission()) === "granted" ? "si" : "no"; } catch { return "sin"; }
}

/** Muestra un aviso del sistema: el equipo lo anuncia con su propio sonido y volumen. No lleva el texto del mensaje. */
async function avisoDelEquipo(): Promise<boolean> {
  if (!hayAvisosDelEquipo() || Notification.permission !== "granted") return false;
  const texto = "Tiene un mensaje nuevo.";
  const opciones: NotificationOptions & { renotify?: boolean } = { body: texto, tag: "ac-chat", renotify: true, silent: false, icon: new URL("static/iconos/icono-192.png", document.baseURI).href };
  try {
    const registro = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (registro?.active) { await registro.showNotification("Chat interno", opciones); return true; }
  } catch { /* se intenta de la otra forma */ }
  try { new Notification("Chat interno", opciones); return true; } catch { return false; }
}

/** ¿La página puede sonar ahora mismo? (los navegadores callan a las páginas que nadie ha tocado). */
export const puedeSonar = (): boolean => sonidoElegido() !== "equipo" && audio?.state === "running";

export function sonar(cual: Sonido = sonidoElegido()): void {
  // Si el equipo no deja (permiso retirado, navegador sin avisos), suena la burbuja para no perder el aviso.
  if (cual === "equipo") { void avisoDelEquipo().then((ok) => { if (!ok) sonar("burbuja"); }); return; }
  try {
    const c = (audio ??= new AudioContext());
    if (c.state === "suspended") void c.resume();
    // El compresor evita que la alerta fuerte sature la bocina.
    const tope = c.createDynamicsCompressor(); tope.connect(c.destination);
    if (cual === "burbuja") { nota(c, tope, "sine", 380, 920, 0, 0.11, 0.5); nota(c, tope, "sine", 520, 1250, 0.13, 0.09, 0.4); }
    else if (cual === "grillo") { for (let canto = 0; canto < 3; canto++) for (let p = 0; p < 7; p++) nota(c, tope, "sine", 4300, 4300, canto * 0.3 + p * 0.022, 0.014, 0.32); }
    else if (cual === "suave") { nota(c, tope, "sine", 659.25, 659.25, 0, 0.32, 0.3); nota(c, tope, "sine", 880, 880, 0.2, 0.5, 0.3); }
    else { for (let i = 0; i < 3; i++) { nota(c, tope, "square", 988, 988, i * 0.36, 0.16, 0.55); nota(c, tope, "square", 740, 740, i * 0.36 + 0.17, 0.16, 0.55); } }
  } catch { /* este equipo no deja sonar */ }
}
