// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * PDF de una o varias fichas, con dos tamaños de letra y pictogramas en los requisitos.
 *
 *  - Letra grande: para personas mayores o con baja visión (cuerpo de 16 puntos).
 *  - «Mi carpeta»: varias fichas en un solo archivo, con una portada que trae el índice, los
 *    documentos que se piden en más de un trámite, el costo de cada uno y las oficinas a visitar.
 *
 * Lo esencial va primero (costo, dónde, horario, teléfono y qué llevar) para que quepa en pocas hojas.
 * La ficha de siempre (fichaPdf.js) no cambia: sigue idéntica a la versión 2.1.
 */
import { PICTOGRAMAS, enlacesDe, estructuraDe, pictogramasDe, sinNumero, soloSiEsSuCaso } from "./requisitos.js";
import { ancho, cadena, f, limpiar, partir } from "./fichaPdf.js";

const ANCHO = 612, ALTO = 792;
const GUINDA = [0.412, 0.110, 0.196], GUINDA2 = [0.624, 0.133, 0.255], DORADO = [0.737, 0.584, 0.361], DORADO_OSCURO = [0.561, 0.424, 0.227];
const BEIGE = [0.969, 0.945, 0.910], GRIS = [0.361, 0.318, 0.282], TINTA = [0.169, 0.106, 0.125], BLANCO = [1, 1, 1], ARENA = [0.867, 0.788, 0.639];

class Hoja {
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
  /** Pictograma de un tipo de requisito, con su esquina superior izquierda en (x, yArriba). */
  picto(tipo, x, yArriba, lado, rgb) {
    const dibujo = PICTOGRAMAS[tipo] ?? PICTOGRAMAS.documento;
    const s = lado / 24;
    this.color(rgb, false);
    this.ops.push("q 1 J 1 j " + f(s, 4) + " 0 0 " + f(-s, 4) + " " + f(x, 2) + " " + f(yArriba, 2) + " cm 1.70 w");
    for (const trazo of dibujo.trazos) {
      if (typeof trazo === "string") {
        const partes = trazo.trim().split(/\s+/);
        for (let i = 0; i < partes.length;) {
          const orden = partes[i++];
          if (orden === "M" || orden === "L") { this.ops.push(f(partes[i], 2) + " " + f(partes[i + 1], 2) + (orden === "M" ? " m" : " l")); i += 2; }
          else if (orden === "C") { this.ops.push(partes.slice(i, i + 6).map((n) => f(n, 2)).join(" ") + " c"); i += 6; }
          else if (orden === "Z") this.ops.push("h");
        }
        this.ops.push("S");
      } else {
        const [, cx, cy, r] = trazo;
        const k = 0.5523 * r;
        const n = (v) => f(v, 2);
        this.ops.push(`${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ` +
          `${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c h S`);
      }
    }
    this.ops.push("Q");
  }
  /** Código QR (módulos verdadero/falso) con su esquina inferior izquierda en (x0, y0). */
  qr(modulos, x0, y0, lado) {
    const n = modulos.length, celda = lado / (n + 8);
    this.rect(x0, y0, lado, lado, BLANCO);
    for (let fila = 0; fila < n; fila++) {
      let col = 0;
      while (col < n) {
        if (!modulos[fila][col]) { col++; continue; }
        let fin = col;
        while (fin + 1 < n && modulos[fila][fin + 1]) fin++;
        this.rect(x0 + (col + 4) * celda, y0 + lado - (fila + 5) * celda, (fin - col + 1) * celda + 0.05, celda + 0.05, TINTA);
        col = fin + 1;
      }
    }
  }
}

class Libro {
  constructor(grande) { this.paginas = []; this.g = Boolean(grande); this.M = grande ? 46 : 54; this.y = 0; this.nueva(); }
  get p() { return this.paginas[this.paginas.length - 1]; }
  get W() { return ANCHO - 2 * this.M; }
  nueva() { this.paginas.push(new Hoja()); this.y = ALTO - this.M; }
  /** Si no cabe «alto», pasa a una hoja nueva. Devuelve true si cambió de hoja. */
  espacio(alto) { if (this.y - alto < this.M + 30) { this.nueva(); return true; } return false; }
  parrafo(texto, fuente, tam, rgb, interlinea, x, anchoMax) {
    fuente = fuente || "F1"; tam = tam || 10; interlinea = interlinea || 1.35; x = x ?? this.M;
    for (const r of partir(texto, fuente, tam, anchoMax ?? ANCHO - this.M - x)) {
      this.espacio(tam * interlinea);
      this.y -= tam * interlinea;
      this.p.texto(x, this.y, r, fuente, tam, rgb || TINTA);
    }
  }
  titulo(texto) {
    const tam = this.g ? 17 : 12.5;
    this.espacio(tam * 2.6 + (this.g ? 30 : 20));
    this.y -= tam * 1.55;
    this.p.texto(this.M, this.y, texto, "F2", tam, GUINDA);
    this.y -= 5;
    this.p.linea(this.M, this.y, this.M + (this.g ? 56 : 40), this.y, DORADO, 2);
    this.y -= this.g ? 5 : 4;
  }
}

/** Junta las hojas en un PDF (misma estructura que el generador de siempre). */
function serializar(paginas, pie, M) {
  const total = paginas.length;
  paginas.forEach((pagina, i) => {
    pagina.linea(M, M + 14, ANCHO - M, M + 14, DORADO, 0.8);
    pagina.texto(M, M, pie, "F1", 7.5, GRIS);
    const numero = "Página " + (i + 1) + " de " + total;
    pagina.texto(ANCHO - M - ancho(numero, "F1", 7.5), M, numero, "F1", 7.5, GRIS);
  });
  const objetos = [];
  const agregar = (c) => objetos.push(c);
  const catalogo = agregar(""), arbol = agregar("");
  const f1 = agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f2 = agregar("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const hijos = [];
  for (const pagina of paginas) {
    const datos = pagina.ops.join("\n");
    const flujo = agregar("<< /Length " + datos.length + " >>\nstream\n" + datos + "\nendstream");
    hijos.push(agregar("<< /Type /Page /Parent " + arbol + " 0 R /MediaBox [0 0 " + ANCHO + " " + ALTO + "] /Resources << /Font << /F1 " + f1 + " 0 R /F2 " + f2 + " 0 R >> >> /Contents " + flujo + " 0 R >>"));
  }
  objetos[catalogo - 1] = "<< /Type /Catalog /Pages " + arbol + " 0 R >>";
  objetos[arbol - 1] = "<< /Type /Pages /Count " + hijos.length + " /Kids [" + hijos.map((h) => h + " 0 R").join(" ") + "] >>";
  let salida = "%PDF-1.4\n%âãÏÓ\n";
  const posiciones = [];
  objetos.forEach((contenido, i) => { posiciones.push(salida.length); salida += (i + 1) + " 0 obj\n" + contenido + "\nendobj\n"; });
  const inicio = salida.length;
  salida += "xref\n0 " + (objetos.length + 1) + "\n0000000000 65535 f \n";
  for (const pos of posiciones) salida += String(pos).padStart(10, "0") + " 00000 n \n";
  salida += "trailer\n<< /Size " + (objetos.length + 1) + " /Root " + catalogo + " 0 R >>\nstartxref\n" + inicio + "\n%%EOF\n";
  const bytes = new Uint8Array(salida.length);
  for (let i = 0; i < salida.length; i += 1) bytes[i] = salida.charCodeAt(i) & 0xff;
  return bytes;
}

const enUnRenglon = (texto) => String(texto ?? "").split(/\s+/).filter(Boolean).join(" ");
const tituloDe = (t) => enUnRenglon(String(t.nombre_ciudadano || "").trim() || String(t.nombre ?? "").split("\n")[0]);

function banda(d, institucion, titulo, derecha) {
  const p = d.p, M = d.M, alto = d.g ? 78 : 70;
  p.rect(0, ALTO - alto, ANCHO, alto, GUINDA);
  p.rect(0, ALTO - alto - 4, ANCHO, 4, DORADO);
  p.texto(M, ALTO - 28, institucion || "H. Ayuntamiento de Acapulco de Juárez", "F1", 9, ARENA);
  p.texto(M, ALTO - (d.g ? 58 : 52), titulo, "F2", d.g ? 21 : 18, BLANCO);
  if (derecha) p.texto(ANCHO - M - ancho(derecha, "F2", 10.5), ALTO - 28, derecha, "F2", 10.5, BLANCO);
  d.y = ALTO - alto - 4 - 12;
}

/** Una ficha, empezando en la hoja actual (que debe estar recién abierta). */
function dibujarFicha(d, x, o) {
  const t = x.tramite, g = d.g, M = d.M;
  const B = g ? 16 : 10.5, S = g ? 12 : 9;
  banda(d, o.institucion, o.titulo || "Ficha de trámite", o.folio ? "Folio " + o.folio : "");
  d.y -= S + 2;
  d.p.texto(M, d.y, "TRÁMITE " + (t.numero != null ? t.numero : ""), "F2", S, DORADO_OSCURO);
  d.parrafo(tituloDe(t), "F2", g ? 22 : 15.5, GUINDA, 1.2);
  const oficial = enUnRenglon(String(t.nombre ?? "").split("\n")[0]);
  if (oficial && oficial !== tituloDe(t)) d.parrafo("Nombre oficial: " + oficial, "F1", S, GRIS);
  d.parrafo(Array.from(new Set([t.area, t.secretaria].filter(Boolean))).join(" · "), "F1", S + 0.5, GRIS);
  d.parrafo("Consultada el " + (o.fecha || "") + (x.quien ? " por " + x.quien : ""), "F1", S, GRIS);
  if (x.aviso) d.parrafo(x.aviso, "F2", S + 0.5, GUINDA2);

  const seccion = (rotulo, valor0, tam) => {
    const valor = limpiar(valor0);
    if (!valor) return;
    d.titulo(rotulo);
    d.parrafo(valor, "F1", tam || B, TINTA, g ? 1.32 : 1.35);
  };
  // ---- lo esencial primero
  seccion("Cuánto cuesta", t.costo);
  seccion("Dónde se hace", [t.area, t.domicilio].filter(Boolean).join("\n"));
  seccion("Horario", t.horario);
  if (limpiar(t.telefono)) { d.titulo("Teléfono"); d.parrafo(limpiar(t.telefono), "F2", g ? 20 : 12, TINTA, 1.3); }

  // ---- qué llevar
  const estructura = estructuraDe(t.requisitos);
  const hayLista = estructura.some((r) => r.clase === "requisito");
  if (hayLista) {
    const tipos = pictogramasDe(t), enlaces = enlacesDe(t), caso = soloSiEsSuCaso(t);
    const marcados = x.marcados instanceof Set ? x.marcados : null;
    const total = estructura.filter((r) => r.clase === "requisito").length;
    d.titulo("Qué llevar" + (total ? ` (${total === 1 ? "1 requisito" : total + " requisitos"})` : ""));
    const lado = g ? 27 : 17, caja = g ? 15 : 11;
    const xTexto = M + caja + 7 + lado + 9, anchoTexto = ANCHO - M - xTexto, paso = B * (g ? 1.28 : 1.32);
    const fila = (r, hijos) => {
      const trae = marcados ? marcados.has(r.posicion) : false;
      const renglones = partir(r.linea, "F1", B, anchoTexto);
      const extra = hijos.flatMap((h) => partir(h, "F1", B - (g ? 2 : 0.5), anchoTexto - 12));
      const destino = enlaces.get(r.posicion);
      const nota = destino != null ? partir("Es otro trámite: " + destino + (x.nombres?.[destino] ? ". " + x.nombres[destino] : ""), "F2", B - (g ? 3 : 1), anchoTexto) : [];
      const alto = Math.max(lado + 4, (renglones.length + extra.length + nota.length) * paso + 4);
      if (alto < ALTO - 2 * M - 120) d.espacio(alto + 4);
      d.y -= 6;
      const arriba = d.y;
      d.p.rect(M, arriba - caja - 2, caja, caja, trae ? GUINDA : GRIS, false, 1.1);
      if (trae) {
        d.p.linea(M + caja * 0.2, arriba - 2 - caja * 0.47, M + caja * 0.44, arriba - 2 - caja * 0.76, GUINDA, 1.8);
        d.p.linea(M + caja * 0.44, arriba - 2 - caja * 0.76, M + caja * 0.86, arriba - 2 - caja * 0.16, GUINDA, 1.8);
      }
      d.p.picto(tipos[r.posicion] ?? "documento", M + caja + 7, arriba, lado, GUINDA2);
      let primera = true;
      const escribir = (texto, fuente, tam, rgb, sangria) => {
        if (!primera && d.espacio(paso)) d.y -= 4;
        d.y -= primera ? B * 0.98 : paso;
        primera = false;
        d.p.texto(xTexto + (sangria || 0), d.y, texto, fuente, tam, rgb);
      };
      for (const renglon of renglones) escribir(renglon, "F1", B, trae ? GRIS : TINTA);
      for (const renglon of extra) escribir(renglon, "F1", B - (g ? 2 : 0.5), GRIS, 12);
      for (const renglon of nota) escribir(renglon, "F2", B - (g ? 3 : 1), GUINDA2);
      d.y = Math.min(d.y - 4, arriba - lado - 2);
    };
    const grupo = (texto) => { d.espacio(B * 3 + lado); d.y -= B * 1.5; d.p.rect(M, d.y - 4, 4, B + 6, DORADO); d.p.texto(M + 10, d.y, texto, "F2", B, GRIS); d.y -= 4; };
    // Cada requisito con sus renglones de detalle.
    const piezas = [];
    for (const r of estructura) {
      const ultima = piezas[piezas.length - 1];
      if (r.clase === "requisito") piezas.push({ r, hijos: [] });
      else if (r.clase === "sangria" && ultima && ultima.hijos) ultima.hijos.push(r.linea);
      else piezas.push({ suelto: r });
    }
    const suelto = (r) => { d.y -= 3; d.parrafo(r.linea, r.clase === "subtitulo" ? "F2" : "F1", B - (g ? 2 : 0.5), GRIS, 1.3); };
    if (caso.size) {
      grupo("Lo que lleva siempre");
      for (const p of piezas) if (p.r && !caso.has(p.r.posicion)) fila(p.r, p.hijos);
      grupo("Solo si es su caso");
      for (const p of piezas) if (p.r && caso.has(p.r.posicion)) fila(p.r, p.hijos);
      for (const p of piezas) if (p.suelto) suelto(p.suelto);
    } else {
      for (const p of piezas) { if (p.r) fila(p.r, p.hijos); else suelto(p.suelto); }
    }
  } else seccion("Qué llevar", t.requisitos);

  // ---- lo demás
  seccion("Qué es", String(t.facil_descripcion || "").trim() || t.informacion);
  seccion("Tiempo de respuesta", t.tiempo_respuesta);
  seccion("Vigencia", t.vigencia);
  seccion("Documento que se entrega", t.documento_generado);
  seccion("Correo", t.correo);
  seccion("En línea", t.enlace);
  if (x.formato) seccion("Formato oficial", x.formato, g ? 12 : 9);

  const oir = x.qr;
  if (oir && oir.url && Array.isArray(oir.modulos) && oir.modulos.length) {
    const lado = g ? 132 : 96;
    d.espacio(lado + (g ? 70 : 50)); // el título no se queda solo al pie de la hoja
    d.titulo("Escuchar este trámite");
    d.y -= lado + 8;
    d.p.qr(oir.modulos, M, d.y, lado);
    const xt = M + lado + 16;
    let yt = d.y + lado - (g ? 26 : 22);
    for (const r of partir("Escanee este código con la cámara de su celular: la ficha se abre en la página y puede escucharla en voz alta.", "F2", g ? 14 : 10.5, ANCHO - M - xt)) {
      d.p.texto(xt, yt, r, "F2", g ? 14 : 10.5, GUINDA);
      yt -= g ? 18 : 14;
    }
    yt -= 4;
    d.p.texto(xt, yt, oir.url.length > 92 ? oir.url.slice(0, 89) + "..." : oir.url, "F1", 7.5, GRIS);
  }
}

/** Portada de «Mi carpeta»: índice, lo que se pide en más de un trámite, costos y oficinas. */
function dibujarPortada(d, fichas, o, paginaDe) {
  const g = d.g, M = d.M, B = g ? 15 : 10.5, S = g ? 12 : 9;
  banda(d, o.institucion, "Mi carpeta de trámites", o.folio ? "Folio " + o.folio : "");
  d.parrafo((fichas.length === 1 ? "1 trámite" : fichas.length + " trámites") + " · Preparada el " + (o.fecha || ""), "F1", S + 0.5, GRIS);

  d.titulo("Índice");
  fichas.forEach((x, i) => {
    const t = x.tramite;
    const hoja = "Página " + paginaDe(i);
    const anchoHoja = ancho(hoja, "F2", B) + 10;
    const renglones = partir(`${t.numero ?? ""}. ${tituloDe(t)}`, "F2", B, d.W - anchoHoja - 8);
    d.espacio(renglones.length * B * 1.3 + 6);
    d.y -= 4;
    renglones.forEach((r, k) => {
      d.y -= B * 1.3;
      d.p.texto(M, d.y, r, "F2", B, TINTA);
      if (!k) d.p.texto(ANCHO - M - ancho(hoja, "F2", B), d.y, hoja, "F2", B, GUINDA2);
    });
  });

  // Documentos del mismo tipo que se piden en más de un trámite: conviene llevar copias suficientes.
  const porTipo = new Map();
  for (const x of fichas) {
    for (const tipo of new Set(pictogramasDe(x.tramite))) {
      if (tipo === "documento") continue;
      if (!porTipo.has(tipo)) porTipo.set(tipo, []);
      porTipo.get(tipo).push(x.tramite.numero);
    }
  }
  const repetidos = [...porTipo].filter(([, numeros]) => numeros.length > 1);
  if (repetidos.length) {
    d.titulo("Se lo piden en más de un trámite");
    d.parrafo("Lleve original y copias suficientes de estos documentos. El detalle exacto está en cada ficha.", "F1", S + 0.5, GRIS);
    const lado = g ? 24 : 16;
    for (const [tipo, numeros] of repetidos) {
      d.espacio(lado + 8);
      d.y -= 6;
      d.p.picto(tipo, M, d.y, lado, GUINDA2);
      const texto = `${PICTOGRAMAS[tipo].rotulo}: trámites ${numeros.slice(0, -1).join(", ")}${numeros.length > 1 ? " y " : ""}${numeros[numeros.length - 1]}.`;
      d.p.texto(M + lado + 9, d.y - lado * 0.66, texto, "F1", B, TINTA);
      d.y -= lado + 2;
    }
  }

  d.titulo("Cuánto cuesta cada uno");
  for (const x of fichas) d.parrafo(`${x.tramite.numero ?? ""}. ${tituloDe(x.tramite)}: ${x.costoBreve || "por confirmar"}`, "F1", B, TINTA, 1.4);

  // Oficinas: los trámites que se hacen en el mismo domicilio van juntos, para hacer un solo viaje.
  const oficinas = new Map();
  for (const x of fichas) {
    const t = x.tramite;
    const clave = enUnRenglon(t.domicilio || t.area).toLowerCase();
    if (!oficinas.has(clave)) oficinas.set(clave, { domicilio: enUnRenglon(t.domicilio), areas: new Set(), horarios: new Set(), numeros: [] });
    const of = oficinas.get(clave);
    if (t.area) of.areas.add(enUnRenglon(t.area));
    if (t.horario) of.horarios.add(enUnRenglon(t.horario));
    of.numeros.push(t.numero);
  }
  d.titulo(oficinas.size === 1 ? "Todo se hace en un mismo lugar" : "Oficinas que va a visitar");
  for (const of of oficinas.values()) {
    d.espacio(B * 4);
    d.y -= 4;
    d.parrafo(`Trámite${of.numeros.length > 1 ? "s" : ""} ${of.numeros.join(", ")} · ${[...of.areas].join("; ")}`, "F2", B, TINTA, 1.35);
    if (of.domicilio) d.parrafo(of.domicilio, "F1", B, TINTA, 1.3);
    if (of.horarios.size) d.parrafo("Horario: " + [...of.horarios].join("; "), "F1", B - (g ? 1 : 0.5), GRIS, 1.3);
  }

  const qr = o.qr;
  if (qr && qr.url && Array.isArray(qr.modulos) && qr.modulos.length) {
    const lado = g ? 120 : 92;
    d.espacio(lado + (g ? 70 : 50));
    d.titulo("Su carpeta en el celular");
    d.y -= lado + 8;
    d.p.qr(qr.modulos, M, d.y, lado);
    const xt = M + lado + 16;
    let yt = d.y + lado - (g ? 24 : 20);
    for (const r of partir("Escanee este código para abrir estos trámites en su celular." + (o.codigo ? " En la ventanilla puede decir el código de su carpeta:" : ""), "F2", g ? 13 : 10.5, ANCHO - M - xt)) {
      d.p.texto(xt, yt, r, "F2", g ? 13 : 10.5, GUINDA);
      yt -= g ? 17 : 14;
    }
    if (o.codigo) { yt -= g ? 8 : 4; d.p.texto(xt, yt, o.codigo, "F2", g ? 20 : 15, TINTA); }
  }
}

/**
 * Arma el PDF.
 *   fichas: [{ tramite, marcados?: Set, quien?, aviso?, qr?: { url, modulos }, costoBreve?, nombres?: { numero: nombre }, formato? }]
 *   opciones: { institucion, version, folio, fecha, titulo?, grande?, portada?: true, qr?, codigo? }
 */
export function generarFichas(fichas, opciones) {
  const o = opciones || {};
  const grande = Boolean(o.grande);
  const cuerpo = new Libro(grande);
  const inicios = [];
  fichas.forEach((x, i) => {
    if (i) cuerpo.nueva();
    inicios.push(cuerpo.paginas.length);
    dibujarFicha(cuerpo, x, o);
  });
  let paginas = cuerpo.paginas;
  if (o.portada && fichas.length) {
    // La portada se arma dos veces: la primera para saber cuántas hojas ocupa y numerar bien el índice.
    let hojas = 1;
    let portada = null;
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      portada = new Libro(grande);
      dibujarPortada(portada, fichas, o, (i) => hojas + inicios[i]);
      if (portada.paginas.length === hojas) break;
      hojas = portada.paginas.length;
    }
    paginas = [...portada.paginas, ...cuerpo.paginas];
  }
  const pie = "Atención Ciudadana " + (o.version || "") + " · " + (o.portada ? "Carpeta" : "Ficha") + " de orientación. Confirme costos y requisitos en el área responsable.";
  return serializar(paginas, pie, cuerpo.M);
}
