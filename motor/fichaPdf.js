// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Ficha en PDF, escrita a mano (Helvetica, sin dependencias).
 *
 * Es la traducción del generador de la versión 1.12.1 y produce el mismo archivo byte por byte
 * (`pruebas/ficha.test.ts`). La comprobación de tipos está relajada aquí por esa razón; la interfaz con
 * tipos está en `nucleo/index.ts`.
 */
import { ANCHOS } from "./anchos.js";

const ANCHO = 612, ALTO = 792, MARGEN = 54;
const GUINDA = [0.412, 0.110, 0.196], GUINDA2 = [0.624, 0.133, 0.255], DORADO = [0.737, 0.584, 0.361];
const BEIGE = [0.969, 0.945, 0.910], GRIS = [0.361, 0.318, 0.282], TINTA = [0.169, 0.106, 0.125];
const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94,
  0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };

function cp(texto) {
  texto = String(texto || "").replace(/[–—]/g, "-").replace(/’/g, "'").replace(/[“”]/g, '"');
  const salida = [];
  for (const letra of texto) {
    const c = letra.codePointAt(0);
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) salida.push(c);
    else if (CP1252[c] !== undefined) salida.push(CP1252[c]);
    else salida.push(63);
  }
  return salida;
}
const ancho = (texto, fuente, tam) => cp(texto).reduce((s, b) => s + (b >= 32 && b <= 255 ? ANCHOS[fuente][b - 32] : 500), 0) * tam / 1000;
function cadena(texto) {
  let s = "(";
  for (const b of cp(texto)) {
    if (b === 40 || b === 41 || b === 92) s += "\\" + String.fromCharCode(b);
    else if (b >= 32 && b < 127) s += String.fromCharCode(b);
    else s += "\\" + b.toString(8).padStart(3, "0");
  }
  return s + ")";
}
function partir(texto, fuente, tam, anchoMax) {
  const renglones = [];
  for (const parrafo of String(texto || "").split("\n")) {
    const palabras = parrafo.split(/\s+/).filter(Boolean);
    if (!palabras.length) continue;
    let actual = "";
    for (const p of palabras) {
      let prueba = (actual + " " + p).trim();
      if (ancho(prueba, fuente, tam) <= anchoMax || !actual) {
        while (ancho(prueba, fuente, tam) > anchoMax && prueba.length > 1) {
          let corte = prueba.length;
          while (corte > 1 && ancho(prueba.slice(0, corte), fuente, tam) > anchoMax) corte -= 1;
          renglones.push(prueba.slice(0, corte));
          prueba = prueba.slice(corte);
        }
        actual = prueba;
      } else {
        renglones.push(actual);
        actual = p;
      }
    }
    if (actual) renglones.push(actual);
  }
  return renglones;
}
function limpiar(texto) {
  texto = String(texto || "").replace(/\*\*/g, "").replace(/__/g, "");
  texto = texto.replace(/^\s*[-*]\s+/gm, "• ").replace(/^\s*#+\s*/gm, "");
  return texto.trim();
}
/** Redondeo como el del servidor: en un empate exacto (…125) gana el dígito par. */
const f = (n, d) => {
  n = Number(n);
  const largo = n.toFixed(d + 25); // desarrollo decimal exacto del número
  const cola = largo.slice(largo.indexOf(".") + 1 + d);
  if (/^50*$/.test(cola)) {
    const m = Math.pow(10, d);
    const piso = Math.floor(Math.abs(n) * m);
    const par = piso % 2 === 0 ? piso : piso + 1;
    return ((n < 0 ? -par : par) / m).toFixed(d);
  }
  return n.toFixed(d);
};

class Pagina {
  constructor() { this.ops = []; }
  color(rgb, relleno) { this.ops.push(f(rgb[0], 3) + " " + f(rgb[1], 3) + " " + f(rgb[2], 3) + " " + (relleno === false ? "RG" : "rg")); }
  rect(x, y, w, h, rgb, relleno, grosor) {
    this.color(rgb, relleno);
    if (relleno === false) this.ops.push(f(grosor || 1, 2) + " w");
    this.ops.push(f(x, 2) + " " + f(y, 2) + " " + f(w, 2) + " " + f(h, 2) + " re " + (relleno === false ? "S" : "f"));
  }
  linea(x1, y1, x2, y2, rgb, grosor) {
    this.color(rgb, false);
    this.ops.push(f(grosor || 1, 2) + " w " + f(x1, 2) + " " + f(y1, 2) + " m " + f(x2, 2) + " " + f(y2, 2) + " l S");
  }
  texto(x, y, txt, fuente, tam, rgb) {
    this.color(rgb || TINTA);
    this.ops.push("BT /" + (fuente || "F1") + " " + f(tam || 10, 1) + " Tf " + f(x, 2) + " " + f(y, 2) + " Td " + cadena(txt) + " Tj ET");
  }
}

class Documento {
  constructor(pie) { this.paginas = []; this.pie = pie; this.y = 0; this.nueva(); }
  get p() { return this.paginas[this.paginas.length - 1]; }
  nueva() { this.paginas.push(new Pagina()); this.y = ALTO - MARGEN; }
  espacio(alto) { if (this.y - alto < MARGEN + 30) this.nueva(); }
  parrafo(texto, fuente, tam, rgb, interlinea) {
    fuente = fuente || "F1"; tam = tam || 10; interlinea = interlinea || 1.35;
    for (const r of partir(texto, fuente, tam, ANCHO - 2 * MARGEN)) {
      this.espacio(tam * interlinea);
      this.y -= tam * interlinea;
      this.p.texto(MARGEN, this.y, r, fuente, tam, rgb || TINTA);
    }
  }
  titulo(texto) {
    this.espacio(34);
    this.y -= 20;
    this.p.texto(MARGEN, this.y, texto, "F2", 12, GUINDA);
    this.y -= 5;
    this.p.linea(MARGEN, this.y, MARGEN + 40, this.y, DORADO, 2);
    this.y -= 4;
  }
  bytes() {
    const total = this.paginas.length;
    this.paginas.forEach((pagina, i) => {
      pagina.linea(MARGEN, MARGEN + 14, ANCHO - MARGEN, MARGEN + 14, DORADO, 0.8);
      pagina.texto(MARGEN, MARGEN, this.pie, "F1", 7.5, GRIS);
      const numero = "Página " + (i + 1) + " de " + total;
      pagina.texto(ANCHO - MARGEN - ancho(numero, "F1", 7.5), MARGEN, numero, "F1", 7.5, GRIS);
    });
    const objetos = [];
    const agregar = (c) => objetos.push(c);
    const catalogo = agregar(""), arbol = agregar("");
    const f1 = agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f2 = agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const hijos = [];
    for (const pagina of this.paginas) {
      const datos = pagina.ops.join("\n");
      const flujo = agregar("<< /Length " + datos.length + " >>\nstream\n" + datos + "\nendstream");
      hijos.push(agregar("<< /Type /Page /Parent " + arbol + " 0 R /MediaBox [0 0 " + ANCHO + " " + ALTO + "] /Resources << /Font << /F1 " + f1 +
        " 0 R /F2 " + f2 + " 0 R >> >> /Contents " + flujo + " 0 R >>"));
    }
    objetos[catalogo - 1] = "<< /Type /Catalog /Pages " + arbol + " 0 R >>";
    objetos[arbol - 1] = "<< /Type /Pages /Count " + hijos.length + " /Kids [" + hijos.map((h) => h + " 0 R").join(" ") + "] >>";
    let salida = "%PDF-1.4\n%âãÏÓ\n";
    const posiciones = [];
    objetos.forEach((contenido, i) => {
      posiciones.push(salida.length);
      salida += (i + 1) + " 0 obj\n" + contenido + "\nendobj\n";
    });
    const inicio = salida.length;
    salida += "xref\n0 " + (objetos.length + 1) + "\n0000000000 65535 f \n";
    for (const pos of posiciones) salida += String(pos).padStart(10, "0") + " 00000 n \n";
    salida += "trailer\n<< /Size " + (objetos.length + 1) + " /Root " + catalogo + " 0 R >>\nstartxref\n" + inicio + "\n%%EOF\n";
    const bytes = new Uint8Array(salida.length);
    for (let i = 0; i < salida.length; i += 1) bytes[i] = salida.charCodeAt(i) & 0xff;
    return bytes;
  }
}

/**
 * extra (opcional, para la versión light):
 *   consulta: true  → «Consultada el …» en lugar de «Revisada el …» (la ficha que baja la ciudadanía);
 *   escuchar: { url, modulos } → al final, un código QR para abrir la ficha en la página y escucharla.
 * Sin «extra», el PDF es idéntico al de la versión 2.1.
 */
function generar(ficha, folio, institucion, version, titulo, extra) {
  titulo = titulo || "Ficha revisada en ventanilla";
  const d = new Documento("Atención Ciudadana " + version + " · Ficha de orientación. Confirme costos y requisitos en el área responsable.");
  const p = d.p;
  p.rect(0, ALTO - 84, ANCHO, 84, GUINDA);
  p.rect(0, ALTO - 88, ANCHO, 4, DORADO);
  p.texto(MARGEN, ALTO - 34, institucion || "H. Ayuntamiento de Acapulco de Juárez", "F1", 9, [0.867, 0.788, 0.639]);
  p.texto(MARGEN, ALTO - 60, titulo, "F2", 19, [1, 1, 1]);
  if (folio) {
    const etiqueta = "Folio " + folio;
    p.texto(ANCHO - MARGEN - ancho(etiqueta, "F2", 11), ALTO - 60, etiqueta, "F2", 11, [1, 1, 1]);
  }
  d.y = ALTO - 88 - 16;
  d.y -= 12;
  p.texto(MARGEN, d.y, "TRÁMITE " + (ficha.numero != null ? ficha.numero : ""), "F2", 9, DORADO);
  d.parrafo(ficha.nombre || "", "F2", 15, GUINDA, 1.25);
  d.parrafo(Array.from(new Set([ficha.area, ficha.secretaria].filter(Boolean))).join(" · "), "F1", 9.5, GRIS);
  const r = ficha.revisado || {};
  const quien = [r.nombre, r.modulo, r.equipo].filter(Boolean).join(" · ");
  let fecha = ficha.fecha || "";
  if (fecha.length >= 16) fecha = fecha.slice(8, 10) + "/" + fecha.slice(5, 7) + "/" + fecha.slice(0, 4) + " " + fecha.slice(11, 16);
  d.parrafo((extra && extra.consulta ? "Consultada el " : "Revisada el ") + fecha + (quien ? " por " + quien : ""), "F1", 9, GRIS);
  if (ficha.aviso_version) d.parrafo(ficha.aviso_version, "F2", 9.5, GUINDA);
  const trae = ficha.trae || 0, total = ficha.total || 0;
  const faltan = total - trae;
  const marcado = trae > 0;
  d.espacio(44);
  d.y -= 40;
  d.p.rect(MARGEN, d.y, ANCHO - 2 * MARGEN, 32, BEIGE);
  d.p.rect(MARGEN, d.y, 5, 32, GUINDA2);
  let frase;
  if (!total) frase = "Este trámite no tiene una lista de requisitos en el catálogo.";
  else if (!marcado) frase = "Requisitos que debe presentar: " + (total === 1 ? "1." : total + ".");
  else frase = faltan === 0 ? "Trae todos los requisitos de la lista." : "Trae " + trae + " de " + total + " requisitos. " + (faltan === 1 ? "Le falta 1." : "Le faltan " + faltan + ".");
  d.p.texto(MARGEN + 16, d.y + 12, frase, "F2", 11.5, GUINDA);
  const que = limpiar(ficha.informacion);
  if (que) {
    d.titulo("Qué es");
    d.parrafo(que, "F1", 10, TINTA);
  }
  if (total) d.titulo("Requisitos");
  let grupo = null;
  for (const req of ficha.requisitos || []) {
    if (req.grupo && req.grupo !== grupo) {
      grupo = req.grupo;
      d.y -= 4;
      d.parrafo(grupo, "F2", 9.5, GRIS);
    }
    const negrita = marcado && !req.trae;
    const renglones = partir(req.texto || "", negrita ? "F2" : "F1", 10, ANCHO - 2 * MARGEN - 26 - (marcado ? 58 : 0));
    d.espacio(14 * renglones.length + 6);
    d.y -= 15;
    const cajaY = d.y - 2;
    d.p.rect(MARGEN, cajaY, 11, 11, req.trae ? GUINDA : GRIS, false, 1.1);
    if (req.trae) {
      d.p.linea(MARGEN + 2.2, cajaY + 5.8, MARGEN + 4.8, cajaY + 2.6, GUINDA, 1.8);
      d.p.linea(MARGEN + 4.8, cajaY + 2.6, MARGEN + 9.4, cajaY + 9.2, GUINDA, 1.8);
    }
    renglones.forEach((renglon, k) => {
      if (k) d.y -= 13.5;
      d.p.texto(MARGEN + 22, d.y, renglon, negrita ? "F2" : "F1", 10, req.trae ? GRIS : TINTA);
    });
    if (marcado) {
      const etiqueta = req.trae ? "Ya lo trae" : "Le falta";
      d.p.texto(ANCHO - MARGEN - ancho(etiqueta, "F2", 7.5), cajaY + 2, etiqueta, "F2", 7.5, req.trae ? GRIS : GUINDA2);
    }
    d.y -= 3;
  }
  for (const [rotulo, valor0] of [["Costo", ficha.costo], ["Tiempo de respuesta", ficha.tiempo], ["Vigencia", ficha.vigencia],
    ["Dónde se hace", ficha.domicilio], ["Horario", ficha.horario], ["Teléfono", ficha.telefono], ["Correo", ficha.correo], ["En línea", ficha.en_linea]]) {
    const valor = limpiar(valor0);
    if (!valor) continue;
    d.titulo(rotulo);
    d.parrafo(valor, "F1", 10, TINTA);
  }
  const oir = extra && extra.escuchar;
  if (oir && oir.url && Array.isArray(oir.modulos) && oir.modulos.length) {
    const n = oir.modulos.length, lado = 96, celda = lado / (n + 8);
    d.titulo("Escuchar este trámite");
    d.espacio(lado + 12);
    d.y -= lado + 8;
    const x0 = MARGEN, y0 = d.y;
    d.p.rect(x0, y0, lado, lado, [1, 1, 1]);
    for (let fila = 0; fila < n; fila++) {
      let col = 0;
      while (col < n) {
        if (!oir.modulos[fila][col]) { col++; continue; }
        let fin = col;
        while (fin + 1 < n && oir.modulos[fila][fin + 1]) fin++;
        d.p.rect(x0 + (col + 4) * celda, y0 + lado - (fila + 5) * celda, (fin - col + 1) * celda + 0.05, celda + 0.05, TINTA);
        col = fin + 1;
      }
    }
    const xt = x0 + lado + 16, anchoTexto = ANCHO - MARGEN - xt;
    let yt = y0 + lado - 22;
    for (const r of partir("Escanee este código con la cámara de su celular: la ficha se abre en la página y puede escucharla en voz alta.", "F2", 10.5, anchoTexto)) {
      d.p.texto(xt, yt, r, "F2", 10.5, GUINDA);
      yt -= 14;
    }
    yt -= 4;
    d.p.texto(xt, yt, oir.url.length > 92 ? oir.url.slice(0, 89) + "..." : oir.url, "F1", 7.5, GRIS);
  }
  return d.bytes();
}

// Las piezas de bajo nivel también las usa fichasPdf.js (letra grande y «Mi carpeta»); exportarlas no cambia el PDF.
export { generar, ancho, cadena, f, limpiar, partir };
