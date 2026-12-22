// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * «No soy un robot» del registro. El servidor entrega un reto firmado y la página debe resolverlo
 * con trabajo de cálculo (unas décimas de segundo para una persona; caro para quien quiera pedir
 * miles de cuentas). El servidor comprueba la respuesta antes de crear la cuenta. Todo es propio:
 * no se carga nada de otras empresas.
 */
export interface Reto { n: string; v: number; d: number; f: string }
export interface RetoResuelto extends Reto { s: string }

const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
const W = new Int32Array(64), H = new Int32Array(8), B = new Uint8Array(64);

/** SHA-256 de un texto corto (hasta 55 letras sin acentos): cabe en un solo bloque. Deja el resultado en H. */
function sha(largo: number): void {
  B[largo] = 0x80; for (let i = largo + 1; i < 62; i++) B[i] = 0;
  B[62] = (largo * 8) >>> 8; B[63] = (largo * 8) & 255;
  for (let i = 0; i < 16; i++) W[i] = (B[i * 4]! << 24) | (B[i * 4 + 1]! << 16) | (B[i * 4 + 2]! << 8) | B[i * 4 + 3]!;
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15]!, y = W[i - 2]!;
    W[i] = (W[i - 16]! + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7]! + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
  }
  let a = 0x6a09e667, b = 0xbb67ae85 | 0, c = 0x3c6ef372, d = 0xa54ff53a | 0, e = 0x510e527f, f = 0x9b05688c | 0, g = 0x1f83d9ab, h = 0x5be0cd19;
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i]! + W[i]!) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  H[0] = (0x6a09e667 + a) | 0; H[1] = (0xbb67ae85 + b) | 0; H[2] = (0x3c6ef372 + c) | 0; H[3] = (0xa54ff53a + d) | 0;
  H[4] = (0x510e527f + e) | 0; H[5] = (0x9b05688c + f) | 0; H[6] = (0x1f83d9ab + g) | 0; H[7] = (0x5be0cd19 + h) | 0;
}
function poner(texto: string, desde = 0): number {
  if (desde + texto.length > 55) throw new Error("texto largo");
  for (let i = 0; i < texto.length; i++) B[desde + i] = texto.charCodeAt(i) & 127;
  return desde + texto.length;
}
/** SHA-256 en hexadecimal de un texto corto sin acentos. */
export function huella(texto: string): string {
  sha(poner(texto));
  let s = ""; for (let i = 0; i < 8; i++) s += (H[i]! >>> 0).toString(16).padStart(8, "0");
  return s;
}

/** Busca el número que resuelve el reto. Trabaja a ratos para no trabar la pantalla. */
export async function resolver(reto: Reto, sigue: () => boolean = () => true): Promise<RetoResuelto | null> {
  const base = reto.n + ":", corte = 32 - reto.d;
  for (let n = 0; n < 4e9;) {
    const hasta = n + 4000;
    for (; n < hasta; n++) {
      const fin = poner(String(n), poner(base)); sha(fin);
      if (H[0]! >>> corte === 0) return { ...reto, s: String(n) };
    }
    await new Promise((r) => setTimeout(r, 0));
    if (!sigue()) return null;
  }
  return null;
}
/** El código de invitación viaja ligado al reto, nunca tal cual. */
export const limpiarCodigo = (c: string): string => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const sobreCodigo = (reto: Reto, codigo: string): string => huella(reto.n + ":" + limpiarCodigo(codigo).slice(0, 20));
