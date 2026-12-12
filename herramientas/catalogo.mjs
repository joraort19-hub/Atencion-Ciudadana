// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Catálogo: lectura y escritura del Excel, revisión de errores y armado del archivo que usa la página.
//
// El Excel (catalogo/catalogo.xlsx) es la fuente: se edita en la computadora y se sube al repositorio.
// En cada publicación, este módulo lo lee, lo revisa y, si no hay errores, arma public/datos/catalogo.json.
import ExcelJS from "exceljs";
import { PICTOGRAMAS, archivoDeFormato, enlacesDe, huellaDeFicha, leerPares, plano, requisitosNumerados as numerados, sugerirEnlaces } from "../motor/requisitos.js";

// ---------------------------------------------------------------------------------------------- hojas
// Cada hoja: nombre visible, tabla interna, columnas [campo, encabezado, tipo, obligatoria, ancho, opcional].
// Los encabezados se reconocen sin importar mayúsculas, acentos ni espacios de más.
// «opcional» (true) marca las columnas que se agregaron después: un Excel anterior que no las tenga
// sigue siendo válido (se leen como vacías).
export const HOJAS = [
  {
    hoja: "Trámites", tabla: "tramites",
    nota: "Un renglón por trámite. El ID no se cambia nunca; para un trámite nuevo use el siguiente ID libre (lo indica la hoja «Instrucciones» y el revisor).",
    columnas: [
      ["id", "ID (no cambiar)", "entero", true, 10],
      ["numero", "Número", "entero", false, 9],
      ["area_id", "ID del área", "entero", true, 9],
      ["nombre", "Nombre oficial", "texto", true, 48],
      ["nombre_ciudadano", "Nombre como lo dice la gente", "texto", false, 32],
      ["informacion", "Descripción", "texto", false, 60],
      ["facil_descripcion", "Descripción en palabras sencillas", "texto", false, 40],
      ["requisitos", "Requisitos (numerados: 1. 2. 3.)", "texto", false, 70],
      ["facil_requisitos", "Requisitos en palabras sencillas", "texto", false, 40],
      ["costo", "Costo", "texto", false, 50],
      ["tiempo_respuesta", "Tiempo de respuesta", "texto", false, 22],
      ["vigencia", "Vigencia", "texto", false, 22],
      ["documento_generado", "Documento que se obtiene", "texto", false, 28],
      ["presencial", "Presencial (Sí o vacío)", "texto", false, 12],
      ["digital", "En línea (Sí o vacío)", "texto", false, 12],
      ["enlace", "Enlace del trámite en línea", "texto", false, 30],
      ["formato", "Formato", "texto", false, 20],
      ["inspeccion", "Requiere inspección", "texto", false, 12],
      ["autoridad_responsable", "Autoridad responsable", "texto", false, 30],
      ["prevencion", "Prevención", "texto", false, 24],
      ["fundamento_tramite", "Fundamento del trámite", "texto", false, 40],
      ["fundamento_requisitos", "Fundamento de los requisitos", "texto", false, 40],
      ["palabras_clave", "Palabras clave para el buscador", "texto", false, 30],
      ["domicilio_propio", "Domicilio (solo si es distinto al del área)", "texto", false, 30],
      ["horario_propio", "Horario (solo si es distinto al del área)", "texto", false, 24],
      ["revisado_en", "Revisado el", "texto", false, 14],
      ["activo", "Publicado (1 = sí, 0 = no)", "entero", true, 12],
      ["actualizado_en", "Actualizado el", "texto", false, 18],
      ["formato_vigente", "Formato vigente desde", "texto", false, 16, true],
      ["formato_ejemplo", "Ejemplo llenado del formato", "texto", false, 26, true],
      ["requisitos_enlazados", "Requisitos que son otro trámite", "texto", false, 24, true],
      ["requisitos_caso", "Requisitos solo si es su caso", "texto", false, 18, true],
      ["pictogramas", "Pictogramas de los requisitos", "texto", false, 24, true],
      ["sustituido_por", "Sustituido por", "entero", false, 12, true],
      ["motivo_cambio", "Motivo del cambio", "texto", false, 36, true],
    ],
  },
  {
    hoja: "Áreas", tabla: "areas",
    nota: "Dependencias que atienden los trámites. Un trámite se liga a su área con el «ID del área».",
    columnas: [
      ["id", "ID (no cambiar)", "entero", true, 10],
      ["secretaria", "Secretaría", "texto", true, 40],
      ["nombre", "Nombre del área", "texto", true, 44],
      ["siglas", "Siglas", "texto", false, 10],
      ["domicilio", "Domicilio", "texto", false, 50],
      ["horario", "Horario", "texto", false, 28],
      ["telefono", "Teléfono", "texto", false, 18],
      ["correo", "Correo", "texto", false, 28],
      ["mapa", "Enlace del mapa", "texto", false, 30],
      ["piso", "Piso", "texto", false, 10],
      ["modulo", "Módulo", "texto", false, 10],
      ["como_llegar", "Cómo llegar", "texto", false, 30],
      ["actualizado_en", "Actualizado el", "texto", false, 18],
    ],
  },
  {
    hoja: "Glosario", tabla: "glosario",
    nota: "Palabras difíciles que la página explica al pasar el dedo o el ratón encima.",
    columnas: [
      ["termino", "Término", "texto", true, 26],
      ["definicion", "Definición en palabras sencillas", "texto", true, 70],
      ["variantes", "Otras formas de escribirlo (separadas por coma)", "texto", false, 36],
    ],
  },
  {
    hoja: "Sinónimos", tabla: "sinonimos",
    nota: "Palabras que el buscador trata como iguales. Ejemplo: «predial» = «impuesto predial».",
    columnas: [
      ["termino", "Palabra", "texto", true, 26],
      ["equivalentes", "Equivale a (separadas por coma)", "texto", true, 60],
    ],
  },
  {
    hoja: "Guías", tabla: "guias",
    nota: "Guías por situación («Abrir un negocio»): agrupan varios trámites en orden.",
    columnas: [
      ["id", "ID (no cambiar)", "entero", true, 10],
      ["titulo", "Título", "texto", true, 30],
      ["descripcion", "Descripción", "texto", false, 50],
      ["frases", "Frases que la activan (separadas por coma)", "texto", false, 50],
      ["orden", "Orden", "entero", false, 8],
      ["activo", "Publicada (1 = sí, 0 = no)", "entero", true, 12],
    ],
  },
  {
    hoja: "Pasos de guías", tabla: "guia_pasos",
    nota: "Los pasos de cada guía. «Trámites» lleva los números de trámite separados por coma.",
    columnas: [
      ["guia_id", "ID de la guía", "entero", true, 10],
      ["orden", "Orden", "entero", true, 8],
      ["titulo", "Título del paso", "texto", true, 36],
      ["nota", "Nota", "texto", false, 50],
      ["tramites", "Trámites (números separados por coma)", "texto", false, 24],
    ],
  },
  {
    hoja: "Orientaciones", tabla: "orientaciones",
    nota: "Respuestas para temas que no son trámites municipales y avisos de emergencia.",
    columnas: [
      ["id", "ID (no cambiar)", "entero", true, 10],
      ["tipo", "Tipo (emergencia u orientacion)", "texto", true, 14],
      ["titulo", "Título (para avisos de emergencia)", "texto", false, 30],
      ["frases", "Frases que la activan (separadas por coma)", "texto", true, 50],
      ["respuesta", "Respuesta", "texto", true, 60],
      ["tramites", "Trámites relacionados (números)", "texto", false, 20],
    ],
  },
  {
    hoja: "Frases de control", tabla: "examen",
    nota: "Preguntas de prueba con el trámite que deben encontrar. En cada publicación se repiten para asegurar que el asistente sigue contestando bien.",
    columnas: [
      ["frase", "Pregunta de prueba", "texto", true, 44],
      ["tramite_id", "ID del trámite que debe salir", "entero", true, 12],
    ],
  },
  {
    hoja: "Ajustes", tabla: "ajustes",
    nota: "Datos generales del catálogo.",
    columnas: [
      ["clave", "Clave (no cambiar)", "texto", true, 22],
      ["valor", "Valor", "texto", false, 22],
      ["descripcion", "Para qué sirve", "texto", false, 60],
    ],
  },
];

const DESCRIPCION_AJUSTES = {
  ejercicio_fiscal: "Año de la Ley de Ingresos con que se calcularon los montos (por ejemplo 2026).",
  uma: "Valor de la UMA usado en los montos, en pesos (por ejemplo 117.31).",
};

// ---------------------------------------------------------------------------------------------- utilerías
const sinAcentos = (t) => String(t).normalize("NFD").replace(/\p{Mn}/gu, "");
export const claveDeEncabezado = (t) => sinAcentos(String(t ?? "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const dos = (n) => String(n).padStart(2, "0");

/** Lo que trae una celda de Excel, como texto o número. */
function valorDeCelda(valor) {
  if (valor == null) return null;
  if (valor instanceof Date) {
    const f = valor;
    const fecha = `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}`;
    const hora = f.getUTCHours() || f.getUTCMinutes() || f.getUTCSeconds() ? ` ${dos(f.getUTCHours())}:${dos(f.getUTCMinutes())}:${dos(f.getUTCSeconds())}` : "";
    return fecha + hora;
  }
  if (typeof valor === "object") {
    if (Array.isArray(valor.richText)) return valor.richText.map((p) => p.text).join("");
    if ("result" in valor) return valorDeCelda(valor.result);
    if ("text" in valor) return valorDeCelda(valor.text);
    if ("error" in valor) return null;
    return String(valor);
  }
  return valor;
}

const limpiarTexto = (t) => String(t).replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").trim();

// ---------------------------------------------------------------------------------------------- lectura
/**
 * Lee el Excel. Devuelve { tablas, problemas } donde cada fila trae también su número de renglón
 * en Excel (_fila) para poder decir exactamente dónde está un error.
 */
export async function leerExcel(rutaOBytes) {
  const libro = new ExcelJS.Workbook();
  if (typeof rutaOBytes === "string") await libro.xlsx.readFile(rutaOBytes);
  else await libro.xlsx.load(rutaOBytes);
  const tablas = {};
  const problemas = [];
  for (const def of HOJAS) {
    const hoja = libro.worksheets.find((h) => claveDeEncabezado(h.name) === claveDeEncabezado(def.hoja));
    tablas[def.tabla] = [];
    if (!hoja) {
      problemas.push({ grave: true, hoja: def.hoja, texto: `Falta la hoja «${def.hoja}». No la borre ni le cambie el nombre.` });
      continue;
    }
    // El renglón de encabezados es el primero que tenga la primera columna obligatoria.
    let filaEncabezado = 0;
    for (let r = 1; r <= Math.min(6, hoja.rowCount); r++) {
      const textos = (hoja.getRow(r).values || []).map((v) => claveDeEncabezado(valorDeCelda(v)));
      if (textos.includes(claveDeEncabezado(def.columnas[0][1]))) { filaEncabezado = r; break; }
    }
    if (!filaEncabezado) {
      problemas.push({ grave: true, hoja: def.hoja, texto: `No encuentro los encabezados de la hoja «${def.hoja}». El primero debe decir «${def.columnas[0][1]}».` });
      continue;
    }
    const encabezados = (hoja.getRow(filaEncabezado).values || []).map((v) => claveDeEncabezado(valorDeCelda(v)));
    const posicion = {};
    for (const [campo, rotulo, , obligatoria, , opcional] of def.columnas) {
      const i = encabezados.indexOf(claveDeEncabezado(rotulo));
      if (i < 0) {
        if (!opcional && (obligatoria || def.tabla === "tramites" || def.tabla === "areas")) problemas.push({ grave: true, hoja: def.hoja, texto: `Falta la columna «${rotulo}» en la hoja «${def.hoja}».` });
        continue;
      }
      posicion[campo] = i;
    }
    for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
      const fila = hoja.getRow(r);
      const registro = { _fila: r };
      let vacia = true;
      for (const [campo, rotulo, tipo] of def.columnas) {
        if (posicion[campo] === undefined) { registro[campo] = tipo === "entero" ? null : ""; continue; }
        const crudo = valorDeCelda(fila.getCell(posicion[campo]).value);
        if (crudo !== null && String(crudo).trim() !== "") vacia = false;
        if (tipo === "entero") {
          if (crudo === null || String(crudo).trim() === "") registro[campo] = null;
          else {
            const n = Number(String(crudo).trim());
            if (Number.isInteger(n)) registro[campo] = n;
            else { registro[campo] = null; registro._malos ??= []; registro._malos.push({ campo, rotulo, crudo }); }
          }
        } else {
          registro[campo] = crudo === null ? "" : limpiarTexto(crudo);
        }
      }
      if (!vacia) tablas[def.tabla].push(registro);
    }
  }
  return { tablas, problemas };
}

// ---------------------------------------------------------------------------------------------- columnas nuevas
/**
 * Agrega al final de cada hoja las columnas opcionales que le falten (con el mismo estilo del encabezado).
 * Así un Excel de antes puede recibir los datos nuevos sin rehacerlo. Devuelve los rótulos agregados.
 */
export function asegurarColumnas(libro) {
  const agregadas = [];
  for (const def of HOJAS) {
    const faltantes = def.columnas.filter((c) => c[5]);
    if (!faltantes.length) continue;
    const hoja = libro.worksheets.find((h) => claveDeEncabezado(h.name) === claveDeEncabezado(def.hoja));
    if (!hoja) continue;
    let filaEncabezado = 0;
    for (let r = 1; r <= Math.min(6, hoja.rowCount); r++) {
      const textos = (hoja.getRow(r).values || []).map((v) => claveDeEncabezado(valorDeCelda(v)));
      if (textos.includes(claveDeEncabezado(def.columnas[0][1]))) { filaEncabezado = r; break; }
    }
    if (!filaEncabezado) continue;
    const renglon = hoja.getRow(filaEncabezado);
    const encabezados = (renglon.values || []).map((v) => claveDeEncabezado(valorDeCelda(v)));
    let ultima = 0;
    encabezados.forEach((texto, i) => { if (texto) ultima = i; });
    const modelo = ultima ? renglon.getCell(ultima) : null;
    for (const [, rotulo, tipo, , ancho] of faltantes) {
      if (encabezados.includes(claveDeEncabezado(rotulo))) continue;
      ultima += 1;
      const celda = renglon.getCell(ultima);
      celda.value = rotulo;
      if (modelo) celda.style = { ...modelo.style };
      const columna = hoja.getColumn(ultima);
      columna.width = ancho;
      // Las celdas de esa columna, como texto y con ajuste de línea (igual que las demás).
      for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
        const c = hoja.getRow(r).getCell(ultima);
        const vecina = hoja.getRow(r).getCell(ultima - 1);
        c.style = { ...vecina.style, numFmt: tipo === "texto" ? "@" : vecina.style?.numFmt, alignment: tipo === "texto" ? { wrapText: true, vertical: "top" } : { vertical: "top", horizontal: "center" } };
      }
      encabezados[ultima] = claveDeEncabezado(rotulo);
      agregadas.push(`${def.hoja}: ${rotulo}`);
    }
    if (hoja.autoFilter && typeof hoja.autoFilter === "object" && hoja.autoFilter.to) hoja.autoFilter = { from: { row: filaEncabezado, column: 1 }, to: { row: filaEncabezado, column: ultima } };
  }
  return agregadas;
}

// ---------------------------------------------------------------------------------------------- escritura
const GUINDA = "FF691C32";
const CREMA = "FFFAF6F0";
const DORADO = "FFBC955C";

/** Explicación de las columnas opcionales, para la hoja «Instrucciones». */
export const INSTRUCCIONES_OPCIONALES = [
    ["", ""],
    ["Columnas opcionales de la hoja «Trámites» (se pueden dejar vacías):", "negrita"],
    ["• «Formato»: el enlace del formato oficial, o el nombre de un archivo PDF guardado en la carpeta «formatos» del repositorio (por ejemplo: solicitud-licencia.pdf). «Formato vigente desde» lleva la fecha; «Ejemplo llenado del formato», otro archivo o enlace.", ""],
    ["• «Requisitos que son otro trámite»: posición del requisito = número del trámite. Ejemplo: 3=158; 5=27 (el tercer requisito es el trámite 158 y el quinto, el 27).", ""],
    ["• «Requisitos solo si es su caso»: posiciones de los requisitos que no aplican a todas las personas, separadas por coma (4, 7). Vacío: la página lo deduce en las listas largas. 0: no separar.", ""],
    ["• «Pictogramas de los requisitos»: solo para corregir el dibujo que la página eligió. Ejemplo: 2=pago; 4=acta. Dibujos: " + Object.values(PICTOGRAMAS).map((x) => x.rotulo.toLowerCase()).join(", ") + ".", ""],
    ["• «Sustituido por» y «Motivo del cambio»: al dejar de publicar un trámite (0 en «Publicado»), anote el número del trámite que lo reemplaza y el motivo en una línea. Quien llegue con un código QR o un enlace viejo verá el aviso y el trámite nuevo.", ""],
    ["• El «Número» de un trámite dado de baja no se vuelve a usar en otro trámite.", ""],
];

/** Escribe el Excel a partir de las tablas (se usó para armar el primero; también sirve para exportar). */
export async function escribirExcel(tablas, ruta, fecha = new Date()) {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Atención Ciudadana";
  libro.created = fecha;
  libro.modified = fecha;

  const inst = libro.addWorksheet("Instrucciones", { properties: { tabColor: { argb: DORADO } } });
  inst.columns = [{ width: 4 }, { width: 120 }];
  const siguiente = Math.max(0, ...(tablas.tramites ?? []).map((t) => t.id)) + 1;
  const renglones = [
    ["Catálogo de Trámites y Servicios — Atención Ciudadana (versión light)", "titulo"],
    ["", ""],
    ["Este archivo es la base de datos de la página. Para actualizar el catálogo:", "negrita"],
    ["1. Abra este archivo en Excel, haga los cambios y guárdelo con el mismo nombre (catalogo.xlsx).", ""],
    ["2. En GitHub, entre a la carpeta «catalogo», elija «Add file» › «Upload files», arrastre el archivo y presione «Commit changes».", ""],
    ["3. En unos minutos la página se actualiza sola. Si el archivo tiene un error, la publicación se detiene y GitHub le dice en qué hoja y renglón está.", ""],
    ["", ""],
    ["Reglas para no romper nada:", "negrita"],
    ["• No cambie el nombre de las hojas ni de los encabezados (el renglón guinda). Sí puede cambiar el ancho de las columnas y el orden de los renglones.", ""],
    ["• El «ID» de un trámite, un área o una guía no se cambia nunca: con él se ligan las hojas entre sí.", ""],
    [`• Para un trámite nuevo use el siguiente ID libre: ${siguiente} (luego ${siguiente + 1}, ${siguiente + 2}…).`, ""],
    ["• Para dejar de publicar un trámite sin borrarlo, ponga 0 en «Publicado».", ""],
    ["• Los requisitos se escriben numerados (1. 2. 3.), uno por renglón de la celda (Alt + Enter): así la ventanilla puede marcarlos.", ""],
    ["• «Presencial» y «En línea» llevan «Sí» o se dejan vacíos.", ""],
    ["• Los números de trámite de «Pasos de guías» y «Orientaciones» van separados por coma: 86, 87, 90.", ""],
    ...INSTRUCCIONES_OPCIONALES,
    ["", ""],
    ["Qué hay en cada hoja:", "negrita"],
    ...HOJAS.map((h) => [`• ${h.hoja}: ${h.nota}`, ""]),
  ];
  renglones.forEach(([texto, estilo], i) => {
    const celda = inst.getCell(i + 1, 2);
    celda.value = texto;
    celda.alignment = { wrapText: true, vertical: "top" };
    if (estilo === "titulo") celda.font = { bold: true, size: 15, color: { argb: GUINDA } };
    else if (estilo === "negrita") celda.font = { bold: true, size: 11, color: { argb: GUINDA } };
    else celda.font = { size: 11 };
  });

  for (const def of HOJAS) {
    const hoja = libro.addWorksheet(def.hoja, { views: [{ state: "frozen", ySplit: 1, xSplit: def.tabla === "tramites" ? 4 : 0 }] });
    hoja.columns = def.columnas.map(([campo, rotulo, tipo, , ancho]) => ({ header: rotulo, key: campo, width: ancho, style: tipo === "texto" ? { numFmt: "@", alignment: { wrapText: true, vertical: "top" } } : { alignment: { vertical: "top", horizontal: "center" } } }));
    const encabezado = hoja.getRow(1);
    encabezado.height = 34;
    encabezado.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GUINDA } };
      c.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
      c.border = { bottom: { style: "medium", color: { argb: DORADO } } };
    });
    const filas = (tablas[def.tabla] ?? []).map((r) => {
      const fila = {};
      for (const [campo, , tipo] of def.columnas) {
        let v = r[campo];
        if (def.tabla === "ajustes" && campo === "descripcion") v = DESCRIPCION_AJUSTES[r.clave] ?? "";
        fila[campo] = v == null ? (tipo === "texto" ? "" : null) : tipo === "texto" ? String(v) : v;
      }
      return fila;
    });
    hoja.addRows(filas);
    for (let r = 2; r <= filas.length + 1; r++) {
      const fila = hoja.getRow(r);
      if (r % 2 === 0) fila.eachCell({ includeEmpty: true }, (c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CREMA } }; });
    }
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: def.columnas.length } };
  }
  await libro.xlsx.writeFile(ruta);
}

// ---------------------------------------------------------------------------------------------- revisión
const SI_NO = new Set(["", "Sí", "No"]);
const numerosDe = (texto) => (String(texto ?? "").match(/\d+/g) ?? []).map(Number);
const esEnlace = (t) => /^https?:\/\/[^\s]+$/i.test(t);
const esCorreo = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
const requisitosNumerados = numerados;

/**
 * Revisa el catálogo. Los errores detienen la publicación; los avisos solo se informan.
 * Cada problema dice la hoja, el renglón de Excel y qué hacer.
 */
export function revisar(tablas, problemasDeLectura = [], opciones = {}) {
  const errores = [];
  const avisos = [];
  // Archivos de la carpeta «formatos» (nombre → bytes). Si no se pasa, no se revisa que existan.
  const formatos = opciones.formatos ?? null;
  const LIMITE_FORMATO = 3 * 1024 * 1024;
  const lugar = (hoja, fila) => (fila ? `Hoja «${hoja}», renglón ${fila}` : `Hoja «${hoja}»`);
  const error = (hoja, fila, texto) => errores.push({ hoja, fila, texto: `${lugar(hoja, fila)}: ${texto}` });
  const aviso = (hoja, fila, texto) => avisos.push({ hoja, fila, texto: `${lugar(hoja, fila)}: ${texto}` });
  for (const p of problemasDeLectura) (p.grave ? errores : avisos).push({ hoja: p.hoja, fila: null, texto: p.texto });

  for (const def of HOJAS) {
    for (const r of tablas[def.tabla] ?? []) {
      for (const m of r._malos ?? []) error(def.hoja, r._fila, `«${m.rotulo}» debe ser un número entero y dice «${m.crudo}».`);
      for (const [campo, rotulo, , obligatoria] of def.columnas) {
        if (!obligatoria) continue;
        const v = r[campo];
        if (v === null || v === undefined || v === "") {
          if (!(r._malos ?? []).some((m) => m.campo === campo)) error(def.hoja, r._fila, `falta «${rotulo}».`);
        }
      }
    }
  }
  const unicos = (def, campo, rotulo) => {
    const vistos = new Map();
    for (const r of tablas[def] ?? []) {
      if (r[campo] == null || r[campo] === "") continue;
      const clave = typeof r[campo] === "string" ? claveDeEncabezado(r[campo]) : r[campo];
      if (vistos.has(clave)) error(HOJAS.find((h) => h.tabla === def).hoja, r._fila, `«${rotulo}» ${r[campo]} está repetido (también en el renglón ${vistos.get(clave)}).`);
      else vistos.set(clave, r._fila);
    }
  };
  unicos("tramites", "id", "ID");
  unicos("tramites", "numero", "Número");
  unicos("areas", "id", "ID");
  unicos("guias", "id", "ID");
  unicos("orientaciones", "id", "ID");
  unicos("glosario", "termino", "Término");
  unicos("ajustes", "clave", "Clave");

  const areas = new Map((tablas.areas ?? []).map((a) => [a.id, a]));
  const tramites = tablas.tramites ?? [];
  const activos = tramites.filter((t) => t.activo === 1);
  const porNumero = new Map(activos.filter((t) => t.numero != null).map((t) => [t.numero, t]));
  const porId = new Map(tramites.map((t) => [t.id, t]));
  const sustitutoFinal = (t) => sustitutoDe(t, tramites);

  for (const t of tramites) {
    const H = "Trámites";
    if (t.area_id != null && !areas.has(t.area_id)) error(H, t._fila, `el «ID del área» ${t.area_id} no existe en la hoja «Áreas».`);
    if (t.activo != null && t.activo !== 0 && t.activo !== 1) error(H, t._fila, `«Publicado» debe ser 1 o 0 y dice ${t.activo}.`);
    for (const campo of ["presencial", "digital", "inspeccion"]) {
      const v = t[campo];
      if (!SI_NO.has(v)) {
        const arreglado = /^s[ií]$/i.test(v) ? "Sí" : /^no$/i.test(v) ? "No" : null;
        if (arreglado) { t[campo] = arreglado; }
        else aviso(H, t._fila, `«${HOJAS[0].columnas.find((c) => c[0] === campo)[1]}» dice «${v}»; lo esperado es «Sí», «No» o vacío.`);
      }
    }
    if (t.activo === 1) {
      if (t.numero == null) aviso(H, t._fila, "el trámite no tiene «Número»: no se podrá buscar por número ni poner en guías.");
      if (t.requisitos && !requisitosNumerados(t.requisitos).length) aviso(H, t._fila, "los requisitos no están numerados (1. 2. 3.): la ventanilla no podrá marcarlos uno por uno.");
      if (!t.requisitos) aviso(H, t._fila, "el trámite no tiene requisitos.");
      if (!t.costo) aviso(H, t._fila, "el trámite no tiene costo; si es gratuito escriba «Sin costo».");
      if (t.enlace && !esEnlace(t.enlace)) aviso(H, t._fila, `el enlace en línea «${t.enlace}» no empieza con https://.`);
      // ---- formatos oficiales
      for (const [campo, rotulo] of [["formato", "Formato"], ["formato_ejemplo", "Ejemplo llenado del formato"]]) {
        const valor = String(t[campo] ?? "").trim();
        if (!valor || esEnlace(valor)) continue;
        const archivo = archivoDeFormato(valor);
        if (!archivo) { aviso(H, t._fila, `«${rotulo}» dice «${valor}»: debe ser un enlace (https://…) o el nombre de un archivo de la carpeta «formatos» (por ejemplo solicitud.pdf). No se mostrará.`); continue; }
        if (!formatos) continue;
        const real = [...formatos.keys()].find((n) => n.toLowerCase() === archivo.toLowerCase());
        if (!real) error(H, t._fila, `«${rotulo}»: no encuentro el archivo «${archivo}» en la carpeta «formatos» del repositorio. Súbalo o corrija el nombre.`);
        else if (real !== archivo) error(H, t._fila, `«${rotulo}»: el archivo se llama «${real}» y la celda dice «${archivo}». Escríbalo igual, con las mismas mayúsculas.`);
        else if (formatos.get(real) > LIMITE_FORMATO) error(H, t._fila, `«${rotulo}»: el archivo «${real}» pesa ${(formatos.get(real) / 1048576).toFixed(1)} MB; el máximo es 3 MB para que abra rápido en un celular.`);
        else if (!/\.pdf$/i.test(real)) aviso(H, t._fila, `«${rotulo}»: «${real}» no es PDF; en un celular puede no abrirse. Conviene guardarlo como PDF.`);
      }
      if (t.formato_vigente && !t.formato) aviso(H, t._fila, "tiene «Formato vigente desde» pero no tiene «Formato».");
      // ---- requisitos: enlaces a otros trámites, grupo «solo si es su caso» y pictogramas
      const totalReq = requisitosNumerados(t.requisitos).length;
      const pares = leerPares(t.requisitos_enlazados);
      for (const malo of pares.malos) aviso(H, t._fila, `«Requisitos que son otro trámite»: no entiendo «${malo}». Se escribe posición=número, por ejemplo 3=158.`);
      for (const [posicion, valor] of pares.pares) {
        const destino = Number(valor);
        if (posicion < 1 || posicion > totalReq) aviso(H, t._fila, `«Requisitos que son otro trámite»: el trámite tiene ${totalReq} requisitos numerados y la celda nombra el ${posicion}.`);
        else if (!Number.isInteger(destino) || !porNumero.has(destino)) aviso(H, t._fila, `«Requisitos que son otro trámite»: el trámite número ${valor} no existe o no está publicado; ese requisito no llevará enlace.`);
        else if (destino === t.numero) aviso(H, t._fila, "«Requisitos que son otro trámite»: un trámite no puede pedirse a sí mismo.");
      }
      for (const p of (String(t.requisitos_caso ?? "").match(/\d+/g) ?? []).map(Number)) {
        if (p > totalReq) aviso(H, t._fila, `«Requisitos solo si es su caso»: el trámite tiene ${totalReq} requisitos numerados y la celda nombra el ${p}.`);
      }
      const dibujos = leerPares(t.pictogramas);
      for (const malo of dibujos.malos) aviso(H, t._fila, `«Pictogramas de los requisitos»: no entiendo «${malo}». Se escribe posición=dibujo, por ejemplo 2=pago.`);
      for (const [posicion, valor] of dibujos.pares) {
        const clave = plano(valor).replace(/[^a-z]/g, "");
        const existe = Object.keys(PICTOGRAMAS).some((k) => k === clave || plano(PICTOGRAMAS[k].rotulo).replace(/[^a-z]/g, "") === clave);
        if (!existe) aviso(H, t._fila, `«Pictogramas de los requisitos»: no hay un dibujo llamado «${valor}». Los que hay: ${Object.values(PICTOGRAMAS).map((x) => x.rotulo.toLowerCase()).join(", ")}.`);
        else if (posicion < 1 || posicion > totalReq) aviso(H, t._fila, `«Pictogramas de los requisitos»: el trámite tiene ${totalReq} requisitos numerados y la celda nombra el ${posicion}.`);
      }
      if (t.sustituido_por != null) aviso(H, t._fila, "«Sustituido por» solo se usa en trámites que ya no se publican (0 en «Publicado»); en este se ignora.");
    } else if (t.activo === 0) {
      // ---- trámite dado de baja: a cuál lleva
      if (t.sustituido_por != null) {
        if (t.sustituido_por === t.numero) error(H, t._fila, "«Sustituido por» no puede ser el número del mismo trámite.");
        else if (!tramites.some((x) => x.numero === t.sustituido_por)) error(H, t._fila, `«Sustituido por»: el trámite número ${t.sustituido_por} no existe.`);
        else if (!sustitutoFinal(t)) aviso(H, t._fila, `«Sustituido por»: el trámite ${t.sustituido_por} tampoco está publicado; quien llegue con un enlace viejo solo verá que el trámite ya no se ofrece.`);
      }
    }
  }
  // Dos trámites que se piden entre sí: la persona no sabría por cuál empezar.
  const pedidos = new Map(activos.filter((t) => t.numero != null).map((t) => [t.numero, new Set(enlacesDe(t).values())]));
  for (const t of activos) {
    for (const destino of pedidos.get(t.numero) ?? []) {
      if (destino > t.numero && pedidos.get(destino)?.has(t.numero)) aviso("Trámites", t._fila, `los trámites ${t.numero} y ${destino} se piden uno al otro como requisito: revise «Requisitos que son otro trámite».`);
    }
  }
  const nombres = new Map();
  for (const t of activos) {
    const n = claveDeEncabezado(t.nombre);
    if (nombres.has(n)) aviso("Trámites", t._fila, `el nombre «${t.nombre}» se repite (renglón ${nombres.get(n)}); la gente no sabrá cuál elegir.`);
    else nombres.set(n, t._fila);
  }
  for (const a of tablas.areas ?? []) {
    if (a.correo && !esCorreo(a.correo)) aviso("Áreas", a._fila, `el correo «${a.correo}» no parece válido.`);
    if (a.mapa && !esEnlace(a.mapa)) aviso("Áreas", a._fila, `el enlace del mapa «${a.mapa}» no empieza con https://.`);
  }
  const guias = new Set((tablas.guias ?? []).map((g) => g.id));
  for (const p of tablas.guia_pasos ?? []) {
    if (p.guia_id != null && !guias.has(p.guia_id)) error("Pasos de guías", p._fila, `la guía ${p.guia_id} no existe en la hoja «Guías».`);
    for (const n of numerosDe(p.tramites)) if (!porNumero.has(n)) aviso("Pasos de guías", p._fila, `el trámite número ${n} no existe o no está publicado; no aparecerá en la guía.`);
  }
  for (const g of tablas.guias ?? []) {
    if (g.activo === 1 && !(tablas.guia_pasos ?? []).some((p) => p.guia_id === g.id)) aviso("Guías", g._fila, `la guía «${g.titulo}» no tiene pasos.`);
  }
  for (const o of tablas.orientaciones ?? []) {
    for (const n of numerosDe(o.tramites)) if (!porNumero.has(n)) aviso("Orientaciones", o._fila, `el trámite número ${n} no existe o no está publicado.`);
  }
  for (const e of tablas.examen ?? []) {
    const t = porId.get(e.tramite_id);
    if (e.tramite_id != null && !t) error("Frases de control", e._fila, `el trámite con ID ${e.tramite_id} no existe. Corrija el ID o quite la frase.`);
    else if (t && t.activo !== 1) aviso("Frases de control", e._fila, `el trámite ${e.tramite_id} no está publicado; esta frase no se revisará.`);
  }
  const ajustes = Object.fromEntries((tablas.ajustes ?? []).map((a) => [a.clave, a]));
  if (ajustes.ejercicio_fiscal && ajustes.ejercicio_fiscal.valor && !/^\d{4}$/.test(ajustes.ejercicio_fiscal.valor)) error("Ajustes", ajustes.ejercicio_fiscal._fila, "«ejercicio_fiscal» debe ser un año de cuatro cifras.");
  if (ajustes.uma && ajustes.uma.valor && !/^\d+(\.\d+)?$/.test(ajustes.uma.valor)) error("Ajustes", ajustes.uma._fila, "«uma» debe ser un número, por ejemplo 117.31.");
  if (!activos.length) error("Trámites", null, "no hay ningún trámite publicado.");

  // Requisitos que parecen ser otro trámite: solo se proponen (no detienen ni cambian nada).
  const sugerencias = sugerirEnlaces(activos).map((s) => {
    const origen = activos.find((t) => t.numero === s.numero);
    return { ...s, id: origen?.id ?? null, fila: origen?._fila ?? null, requisito: requisitosNumerados(origen?.requisitos)[s.posicion - 1] ?? "" };
  });
  return { errores, avisos, sugerencias };
}

/** El trámite publicado que reemplaza a uno dado de baja (siguiendo la cadena, hasta 6 pasos), o null. */
export function sustitutoDe(tramite, tramites) {
  let actual = tramite;
  for (let paso = 0; paso < 6; paso++) {
    if (actual.sustituido_por == null) return null;
    const siguiente = tramites.find((x) => x.numero === actual.sustituido_por);
    if (!siguiente || siguiente === tramite) return null;
    if (siguiente.activo === 1) return siguiente;
    actual = siguiente;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------- armado
const TEXTOS_LARGOS = ["informacion", "requisitos", "fundamento_requisitos", "fundamento_tramite", "costo", "facil_descripcion", "facil_requisitos"];
const CAMPOS_TRAMITE = HOJAS[0].columnas.map((c) => c[0]);
const CAMPOS_AREA = ["id", "secretaria", "nombre", "domicilio", "horario", "correo", "telefono", "mapa", "edificio_id", "piso", "modulo", "como_llegar", "siglas", "actualizado_en"];
const sinFila = (r, campos) => Object.fromEntries(campos.map((c) => [c, r[c] ?? (c === "edificio_id" ? null : "")]));

/**
 * Arma lo que descarga la página: trámites ya unidos con su área (como los entregaba la API 2.1),
 * áreas con su total de trámites, glosario, sinónimos, guías, orientaciones, frases de control y ajustes.
 */
export function armar(tablas) {
  const areas = new Map((tablas.areas ?? []).map((a) => [a.id, sinFila(a, CAMPOS_AREA)]));
  const tramites = (tablas.tramites ?? [])
    .filter((t) => t.activo === 1 && areas.has(t.area_id))
    .map((t) => {
      const a = areas.get(t.area_id);
      const f = sinFila(t, CAMPOS_TRAMITE);
      for (const c of TEXTOS_LARGOS) f[c] = f[c] ?? "";
      const completo = {
        ...f,
        secretaria: a.secretaria, area: a.nombre,
        domicilio: t.domicilio_propio || a.domicilio, horario: t.horario_propio || a.horario,
        correo: a.correo, telefono: a.telefono, mapa: a.mapa, piso: a.piso, modulo: a.modulo, como_llegar: a.como_llegar,
        edificio_id: a.edificio_id ?? null, edificio: null, edificio_niveles: null, edificio_entrada: null, edificio_referencias: null, calculo: null,
      };
      // Lo que solo sirve a los trámites dados de baja no viaja con los publicados.
      delete completo.sustituido_por; delete completo.motivo_cambio;
      // Cinco letras que cambian cuando cambia lo importante de la ficha (van en el QR de los impresos).
      completo.huella = huellaDeFicha(completo);
      return completo;
    })
    .sort((p, q) => (p.numero == null) - (q.numero == null) || (p.numero ?? 0) - (q.numero ?? 0) || p.id - q.id);

  const totales = new Map();
  for (const t of tramites) {
    const x = totales.get(t.area_id) ?? { total: 0, primero: null };
    x.total += 1;
    if (t.numero != null && (x.primero == null || t.numero < x.primero)) x.primero = t.numero;
    totales.set(t.area_id, x);
  }
  const listaAreas = [...areas.values()]
    .map((a) => ({ ...a, total: totales.get(a.id)?.total ?? 0, primero: totales.get(a.id)?.primero ?? null }))
    .sort((p, q) => (p.primero == null) - (q.primero == null) || (p.primero ?? 0) - (q.primero ?? 0)
      || p.secretaria.localeCompare(q.secretaria, "es") || p.nombre.localeCompare(q.nombre, "es"));

  const guias = (tablas.guias ?? []).filter((g) => g.activo === 1)
    .map((g, i) => ({ id: g.id, titulo: g.titulo, descripcion: g.descripcion, frases: g.frases, _orden: g.orden ?? 0, _i: i }))
    .sort((p, q) => p._orden - q._orden || p.id - q.id)
    .map(({ _orden, _i, ...g }) => g);
  const pasos = (tablas.guia_pasos ?? [])
    .map((p, i) => ({ guia_id: p.guia_id, titulo: p.titulo, nota: p.nota, tramites: p.tramites, _orden: p.orden ?? 0, _i: i }))
    .sort((p, q) => p.guia_id - q.guia_id || p._orden - q._orden || p._i - q._i)
    .map(({ _orden, _i, ...p }) => p);
  const activos = new Set(tramites.map((t) => t.id));
  // Trámites que ya no se publican: con su número se avisa a quien llega con un QR o un enlace viejo.
  const publicados = new Set(tramites.map((t) => t.numero));
  const bajas = (tablas.tramites ?? [])
    .filter((t) => t.numero != null && !publicados.has(t.numero))
    .map((t) => {
      const nuevo = sustitutoDe(t, tablas.tramites ?? []);
      return { numero: t.numero, nombre: String(t.nombre_ciudadano || t.nombre || "").split("\n")[0].trim().slice(0, 160),
        sustituto: nuevo && publicados.has(nuevo.numero) ? nuevo.numero : null, motivo: String(t.motivo_cambio ?? "").split("\n")[0].trim().slice(0, 240) };
    });

  return {
    formato: 1,
    tramites,
    bajas,
    areas: listaAreas,
    glosario: (tablas.glosario ?? []).map((g) => ({ termino: g.termino, definicion: g.definicion, variantes: g.variantes ?? "" })),
    sinonimos: (tablas.sinonimos ?? []).map((s) => ({ termino: s.termino, equivalentes: s.equivalentes })),
    orientaciones: (tablas.orientaciones ?? []).map((o) => ({ id: o.id, tipo: o.tipo, titulo: o.titulo, frases: o.frases, respuesta: o.respuesta, tramites: o.tramites ?? "" })),
    guias,
    pasos,
    examen: (tablas.examen ?? []).filter((e) => activos.has(e.tramite_id)).map((e) => ({ frase: e.frase, tramite_id: e.tramite_id })),
    ajustes: Object.fromEntries((tablas.ajustes ?? []).map((a) => [a.clave, a.valor ?? ""])),
  };
}
