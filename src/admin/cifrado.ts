// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Llave del panel de administración (contenido/acceso.json).
 *
 * Del usuario y la contraseña se deriva una clave maestra con PBKDF2-SHA256 (un millón de vueltas, con
 * sal al azar). De esa clave salen dos cosas que no se pueden convertir una en la otra:
 *   · el «verificador», que se publica y solo sirve para comprobar que el usuario y la contraseña son
 *     los correctos (la contraseña nunca se guarda, ni a la vista ni cifrada);
 *   · la llave AES-GCM de 256 bits que cifra el token de GitHub (el permiso para guardar cambios).
 * El token puede faltar: entonces, tras el primer ingreso, el panel lo pide y lo guarda cifrado.
 * La versión 1 (sin verificador) se sigue leyendo: el usuario y la contraseña se comprobaban al descifrar.
 */

export interface Acceso {
  _instrucciones?: string;
  version: 1 | 2;
  kdf: "PBKDF2-SHA256";
  iteraciones: number;
  sal: string;
  verificador?: string;
  iv?: string;
  token?: string;
  repositorio: string;
  creado: string;
  vence?: string;
}

/** Vueltas de PBKDF2 para lo que se crea de ahora en adelante (los archivos guardan las suyas). */
export const VUELTAS = 1_000_000;
const CONTEXTO_V1 = new TextEncoder().encode("atencion-ciudadana/admin/v1");
const CONTEXTO_V2 = new TextEncoder().encode("atencion-ciudadana/admin/v2");
const ETIQUETA_VERIFICADOR = new TextEncoder().encode("atencion-ciudadana/verificador/v2");
const ETIQUETA_LLAVE = new TextEncoder().encode("atencion-ciudadana/llave/v2");
const INSTRUCCIONES = "Acceso cifrado del panel de administración. No contiene la contraseña ni el token a la vista. Si lo borra, el panel pedirá configurarse de nuevo.";

const aBase64 = (bytes: Uint8Array): string => {
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
};
const deBase64 = (texto: string): Uint8Array => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
const juntar = (a: Uint8Array, b: Uint8Array): Uint8Array => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };

function sutil(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) throw new Error("Este navegador no permite cifrar. Abra el panel desde la dirección https de la página.");
  return crypto.subtle;
}

/** El usuario no distingue mayúsculas ni espacios de los extremos; la contraseña sí, letra por letra. */
function secreto(usuario: string, contrasena: string): Uint8Array {
  return new TextEncoder().encode(usuario.trim().toLowerCase() + "\u0000" + contrasena);
}

async function maestra(usuario: string, contrasena: string, sal: Uint8Array, vueltas: number): Promise<Uint8Array> {
  const s = sutil();
  const base = await s.importKey("raw", secreto(usuario, contrasena) as BufferSource, "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await s.deriveBits({ name: "PBKDF2", salt: sal as BufferSource, iterations: vueltas, hash: "SHA-256" }, base, 256));
}

async function verificadorDe(m: Uint8Array): Promise<string> {
  return aBase64(new Uint8Array(await sutil().digest("SHA-256", juntar(ETIQUETA_VERIFICADOR, m) as BufferSource)));
}

async function llaveDe(m: Uint8Array): Promise<CryptoKey> {
  const s = sutil();
  const bruto = new Uint8Array(await s.digest("SHA-256", juntar(ETIQUETA_LLAVE, m) as BufferSource));
  return s.importKey("raw", bruto as BufferSource, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Compara sin delatar en cuánto tiempo se encontró la primera diferencia. */
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Crea el acceso (versión 2). El token es opcional: sin él, el panel lo pide después del primer ingreso. */
export async function crearAcceso(usuario: string, contrasena: string, repositorio: string, token?: string, vence?: string): Promise<Acceso> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const m = await maestra(usuario, contrasena, sal, VUELTAS);
  const acceso: Acceso = {
    _instrucciones: INSTRUCCIONES,
    version: 2,
    kdf: "PBKDF2-SHA256",
    iteraciones: VUELTAS,
    sal: aBase64(sal),
    verificador: await verificadorDe(m),
    repositorio,
    creado: new Date().toISOString(),
  };
  if (token) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = await sutil().encrypt({ name: "AES-GCM", iv: iv as BufferSource, additionalData: CONTEXTO_V2 }, await llaveDe(m), new TextEncoder().encode(token));
    acceso.iv = aBase64(iv);
    acceso.token = aBase64(new Uint8Array(cifrado));
  }
  if (vence) acceso.vence = vence;
  return acceso;
}

/** Nombre anterior de crearAcceso con token, por compatibilidad. */
export const cifrarToken = (usuario: string, contrasena: string, token: string, repositorio: string, vence?: string) =>
  crearAcceso(usuario, contrasena, repositorio, token, vence);

/**
 * Comprueba el usuario y la contraseña. «valido» dice si son los correctos; «token» trae el token de
 * GitHub si ya está guardado (o null si todavía no se conecta el panel con el repositorio).
 */
export async function abrirAcceso(usuario: string, contrasena: string, acceso: Acceso): Promise<{ valido: boolean; token: string | null }> {
  try {
    const sal = deBase64(acceso.sal);
    if (acceso.version === 2 || acceso.verificador) {
      const m = await maestra(usuario, contrasena, sal, acceso.iteraciones || VUELTAS);
      if (!acceso.verificador || !iguales(await verificadorDe(m), acceso.verificador)) return { valido: false, token: null };
      if (!acceso.token || !acceso.iv) return { valido: true, token: null };
      try {
        const claro = await sutil().decrypt({ name: "AES-GCM", iv: deBase64(acceso.iv) as BufferSource, additionalData: CONTEXTO_V2 }, await llaveDe(m), deBase64(acceso.token) as BufferSource);
        return { valido: true, token: new TextDecoder().decode(claro) };
      } catch {
        return { valido: true, token: null }; // el token guardado no se pudo leer: se pide uno nuevo
      }
    }
    // Versión 1: la llave AES sale directo de PBKDF2 y el usuario y la contraseña se comprueban al descifrar.
    const s = sutil();
    const base = await s.importKey("raw", secreto(usuario, contrasena) as BufferSource, "PBKDF2", false, ["deriveKey"]);
    const k = await s.deriveKey({ name: "PBKDF2", salt: sal as BufferSource, iterations: acceso.iteraciones || 600_000, hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const claro = await s.decrypt({ name: "AES-GCM", iv: deBase64(acceso.iv ?? "") as BufferSource, additionalData: CONTEXTO_V1 }, k, deBase64(acceso.token ?? "") as BufferSource);
    return { valido: true, token: new TextDecoder().decode(claro) };
  } catch {
    return { valido: false, token: null };
  }
}

/** Devuelve el token si el usuario y la contraseña son correctos y ya hay uno guardado; si no, null. */
export async function descifrarToken(usuario: string, contrasena: string, acceso: Acceso): Promise<string | null> {
  return (await abrirAcceso(usuario, contrasena, acceso)).token;
}

/** ¿El archivo tiene la forma de un acceso válido? */
export function esAcceso(a: unknown): a is Acceso {
  const x = a as Partial<Acceso> | null;
  if (!x || typeof x !== "object" || typeof x.sal !== "string" || typeof x.repositorio !== "string") return false;
  if (x.version === 2) return typeof x.verificador === "string";
  return x.version === 1 && typeof x.token === "string" && typeof x.iv === "string";
}

/** Qué tan segura es una contraseña (0 a 4) y qué le falta. Se exigen 12 caracteres con letras y números. */
export function fuerza(contrasena: string, usuario = ""): { nivel: number; falta: string[] } {
  const falta: string[] = [];
  if (contrasena.length < 12) falta.push("al menos 12 caracteres");
  if (!/[a-záéíóúñü]/i.test(contrasena)) falta.push("letras");
  if (!/\d/.test(contrasena)) falta.push("algún número");
  if (usuario.trim() && contrasena.toLowerCase().includes(usuario.trim().toLowerCase())) falta.push("que no contenga el usuario");
  let nivel = 0;
  if (contrasena.length >= 12) nivel++;
  if (contrasena.length >= 16) nivel++;
  if (/[a-z]/.test(contrasena) && /[A-Z]/.test(contrasena) && /\d/.test(contrasena)) nivel++;
  if (/[^A-Za-z0-9]/.test(contrasena)) nivel++;
  return { nivel: falta.length ? Math.min(nivel, 1) : Math.max(nivel, 2), falta };
}

export { aBase64, deBase64 };
