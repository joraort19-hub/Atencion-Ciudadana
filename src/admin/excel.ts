/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * El Excel del catálogo dentro del panel: se revisa con las MISMAS reglas que usa la publicación
 * (herramientas/catalogo.mjs), así que si aquí pasa la revisión, la publicación no se detiene.
 * También corrige un renglón (un trámite o un área) sin tocar el resto del libro ni su formato.
 */
import ExcelJS from "exceljs";
import { HOJAS, armar, asegurarColumnas, claveDeEncabezado, leerExcel, revisar, type Problema, type Registro, type SugerenciaDeEnlace } from "../../herramientas/catalogo.mjs";
import { agruparCambios, buscarEnCatalogo, COLUMNAS_DE_BUSQUEDA, type Hallazgo, type OpcionesDeBusqueda } from "../../herramientas/reemplazar.mjs";
import { crearCatalogo } from "../../motor/catalogo.js";
import { PICTOGRAMAS, archivoDeFormato, leerPares, pictogramasDe, requisitosNumerados } from "../../motor/requisitos.js";

export { agruparCambios, COLUMNAS_DE_BUSQUEDA };
export type { Hallazgo, OpcionesDeBusqueda, SugerenciaDeEnlace };

export interface Revision {
  errores: Problema[];
  avisos: Problema[];
  /** Requisitos que parecen ser otro trámite del catálogo (para enlazarlos con un clic). */
  sugerencias: SugerenciaDeEnlace[];
  tramites: Registro[];
  areas: Registro[];
  publicados: number;
}

/**
 * Lee y revisa un Excel del catálogo (el del repositorio o uno nuevo que se va a subir).
 * `formatos`: archivos de la carpeta «formatos» (nombre → bytes); si no se pasa, no se revisa que existan.
 */
export async function revisarExcel(bytes: Uint8Array, formatos?: Map<string, number> | null): Promise<Revision> {
  const { tablas, problemas } = await leerExcel(bytes);
  const { errores, avisos, sugerencias } = revisar(tablas, problemas, { formatos: formatos ?? null });
  const tramites = tablas.tramites ?? [];
  return { errores, avisos, sugerencias, tramites, areas: tablas.areas ?? [], publicados: tramites.filter((t) => t.activo === 1).length };
}

/** Coincidencias de un texto en todo el catálogo, con su «antes → después». */
export async function buscarEnExcel(bytes: Uint8Array, buscar: string, reemplazo: string, opciones: OpcionesDeBusqueda): Promise<Hallazgo[]> {
  const { tablas } = await leerExcel(bytes);
  return buscarEnCatalogo(tablas, buscar, reemplazo, opciones);
}

export interface Examen { aciertos: number; total: number; porcentaje: number; fallas: { frase: string; numero: number | null; nombre: string }[] }
/**
 * Repite las frases de control sobre un Excel, igual que la publicación: cada pregunta de prueba debe
 * seguir llevando a su trámite. Sirve para saber, antes de publicar, si un cambio empeoró al asistente.
 */
export async function examinar(bytes: Uint8Array): Promise<Examen> {
  const { tablas } = await leerExcel(bytes);
  const catalogo = armar(tablas) as unknown as { examen: { frase: string; tramite_id: number }[] };
  const servicio = crearCatalogo(catalogo) as {
    preguntar(frase: string, contexto: null, vista: string): { tramite?: { id: number } | null; opciones: { id: number }[]; relacionados: { id: number }[]; guia?: { pasos: { tramites: { id: number }[] }[] } | null; area?: { tramites: { id: number }[] } | null };
    tramite(id: number): { numero: number | null; nombre: string } | null;
  };
  const fallas: Examen["fallas"] = [];
  let aciertos = 0;
  for (const e of catalogo.examen) {
    const r = servicio.preguntar(e.frase, null, "ciudadano");
    const ids = [r.tramite?.id, ...r.opciones.map((o) => o.id), ...r.relacionados.map((o) => o.id),
      ...(r.guia ? r.guia.pasos.flatMap((p) => p.tramites.map((t) => t.id)) : []), ...(r.area ? r.area.tramites.map((t) => t.id) : [])];
    if (ids.includes(e.tramite_id)) aciertos++;
    else { const t = servicio.tramite(e.tramite_id); fallas.push({ frase: e.frase, numero: t?.numero ?? null, nombre: (t?.nombre ?? "").split("\n")[0]!.slice(0, 70) }); }
  }
  const total = catalogo.examen.length;
  return { aciertos, total, porcentaje: total ? Math.round((aciertos / total) * 1000) / 10 : 100, fallas };
}

export interface Calidad {
  /** Requisitos que salen con el dibujo genérico («Requisito»): candidatos a la columna «Pictogramas de los requisitos». */
  genericos: { numero: number; id: number; titulo: string; posicion: number; texto: string }[];
  requisitos: number;
  sinPalabrasSencillas: number;
  conFormato: number;
  publicados: number;
  tipos: { clave: string; rotulo: string }[];
}
/** Lo que falta por pulir en el catálogo publicado (no impide publicar). */
export function calidadDe(revision: Revision): Calidad {
  const publicados = revision.tramites.filter((t) => t.activo === 1);
  const genericos: Calidad["genericos"] = [];
  let requisitos = 0;
  for (const t of publicados) {
    const lista = requisitosNumerados(t.requisitos) as string[];
    const tipos = pictogramasDe(t) as string[];
    requisitos += lista.length;
    lista.forEach((texto, i) => {
      if ((tipos[i] ?? "documento") === "documento") genericos.push({ numero: Number(t.numero), id: Number(t.id), titulo: String(t.nombre_ciudadano || t.nombre || "").split("\n")[0]!.trim(), posicion: i + 1, texto: texto.replace(/^\d+\.\s*/, "") });
    });
  }
  const dibujos = PICTOGRAMAS as Record<string, { rotulo: string }>;
  return {
    genericos, requisitos, publicados: publicados.length,
    sinPalabrasSencillas: publicados.filter((t) => !String(t.facil_descripcion ?? "").trim() && !String(t.facil_requisitos ?? "").trim()).length,
    conFormato: publicados.filter((t) => String(t.formato ?? "").trim()).length,
    tipos: Object.entries(dibujos).map(([clave, d]) => ({ clave, rotulo: d.rotulo })),
  };
}

/** «3=158; 5=27» con un par más (o cambiado): así se acepta una sugerencia de enlace. */
export function conPar(valor: unknown, posicion: number, dato: number | string): string {
  const pares = new Map<number, string>((leerPares(valor) as unknown as { pares: [number, string][] }).pares);
  pares.set(posicion, String(dato));
  return [...pares.entries()].sort((a, b) => a[0] - b[0]).map(([p, v]) => `${p}=${v}`).join("; ");
}

/** Nombre de archivo limpio para la carpeta «formatos»: sin acentos, espacios ni signos raros. */
export function nombreDeFormato(nombre: string): string {
  const punto = nombre.lastIndexOf(".");
  const base = (punto > 0 ? nombre.slice(0, punto) : nombre).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "formato";
  const extension = (punto > 0 ? nombre.slice(punto + 1) : "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return extension ? `${base}.${extension}` : base;
}
export const esArchivoDeFormato = (valor: unknown): string => String(archivoDeFormato(valor) ?? "");
/** Tipos de archivo que se aceptan como formato oficial y peso máximo (igual que la publicación). */
export const EXTENSIONES_DE_FORMATO = ["pdf", "docx", "doc", "xlsx", "xls", "odt"];
export const PESO_MAXIMO_DE_FORMATO = 3 * 1024 * 1024;

export type Tabla = "tramites" | "areas";
export interface Campo { campo: string; rotulo: string; forma: "linea" | "parrafo" | "publicado" | "entero" | "formato"; ayuda?: string }

/** Lo que se puede corregir desde el panel. Lo demás (IDs, fundamentos) se cambia en el Excel. */
export const EDITABLES: Record<Tabla, Campo[]> = {
  tramites: [
    { campo: "nombre_ciudadano", rotulo: "Nombre como lo dice la gente", forma: "linea", ayuda: "Ejemplo: «Acta de nacimiento». Es el que ve primero la persona." },
    { campo: "facil_descripcion", rotulo: "Descripción en palabras sencillas", forma: "parrafo" },
    { campo: "informacion", rotulo: "Descripción oficial", forma: "parrafo" },
    { campo: "requisitos", rotulo: "Requisitos", forma: "parrafo", ayuda: "Uno por renglón y numerados: 1. 2. 3." },
    { campo: "facil_requisitos", rotulo: "Requisitos en palabras sencillas", forma: "parrafo" },
    { campo: "costo", rotulo: "Costo", forma: "parrafo" },
    { campo: "tiempo_respuesta", rotulo: "Tiempo de respuesta", forma: "linea" },
    { campo: "vigencia", rotulo: "Vigencia", forma: "linea" },
    { campo: "documento_generado", rotulo: "Documento que se obtiene", forma: "linea" },
    { campo: "domicilio_propio", rotulo: "Domicilio (solo si es distinto al del área)", forma: "linea" },
    { campo: "horario_propio", rotulo: "Horario (solo si es distinto al del área)", forma: "linea" },
    { campo: "enlace", rotulo: "Enlace del trámite en línea", forma: "linea" },
    { campo: "palabras_clave", rotulo: "Palabras clave para el buscador", forma: "linea", ayuda: "Separadas por coma: así lo encuentran aunque lo escriban distinto." },
    { campo: "formato", rotulo: "Formato oficial", forma: "formato", ayuda: "Un enlace (https://…) o un archivo que usted suba aquí. La ficha muestra el botón «Descargar formato»." },
    { campo: "formato_vigente", rotulo: "Formato vigente desde", forma: "linea", ayuda: "Fecha desde la que vale este formato. Ejemplo: 2027-01-15." },
    { campo: "formato_ejemplo", rotulo: "Ejemplo llenado del formato", forma: "formato", ayuda: "Un enlace o un archivo con el formato ya llenado, de muestra." },
    { campo: "requisitos_enlazados", rotulo: "Requisitos que son otro trámite", forma: "linea", ayuda: "Número de requisito = número del otro trámite. Ejemplo: 3=158; 5=27. La persona abre ese trámite con un toque." },
    { campo: "requisitos_caso", rotulo: "Requisitos solo si es su caso", forma: "linea", ayuda: "Números de los requisitos que no llevan todas las personas. Ejemplo: 4, 6, 7. Escriba «ninguno» para que la lista no se divida." },
    { campo: "pictogramas", rotulo: "Pictogramas de los requisitos", forma: "linea", ayuda: "Solo para corregir un dibujo: número de requisito = tipo. Ejemplo: 2=pago; 4=foto. Tipos: identificacion, curp, acta, domicilio, pago, foto, formato, constancia, licencia, plano, propiedad, vehiculo, poder, documento." },
    { campo: "activo", rotulo: "Publicado", forma: "publicado" },
    { campo: "sustituido_por", rotulo: "Sustituido por (número del trámite que lo reemplaza)", forma: "entero", ayuda: "Solo si el trámite ya no se publica: quien llegue con un código o impreso viejo verá el aviso «Este trámite cambió» y el trámite nuevo." },
    { campo: "motivo_cambio", rotulo: "Motivo del cambio", forma: "linea", ayuda: "Una frase para la gente. Ejemplo: «Se unió con el trámite de renovación»." },
  ],
  areas: [
    { campo: "nombre", rotulo: "Nombre del área", forma: "linea" },
    { campo: "domicilio", rotulo: "Domicilio", forma: "parrafo" },
    { campo: "horario", rotulo: "Horario", forma: "linea" },
    { campo: "telefono", rotulo: "Teléfono", forma: "linea" },
    { campo: "correo", rotulo: "Correo", forma: "linea" },
    { campo: "mapa", rotulo: "Enlace del mapa", forma: "linea" },
    { campo: "piso", rotulo: "Piso", forma: "linea" },
    { campo: "modulo", rotulo: "Módulo", forma: "linea" },
    { campo: "como_llegar", rotulo: "Cómo llegar", forma: "parrafo" },
  ],
};

const hoy = () => new Date().toLocaleDateString("en-CA");

/** Cambia los campos de un renglón (por su ID) y devuelve el libro nuevo, con el formato intacto. */
export async function editarRenglon(bytes: Uint8Array, tabla: Tabla, id: number, cambios: Record<string, string | number>): Promise<Uint8Array> {
  return editarRenglones(bytes, [{ tabla, id, cambios }]);
}

const textoDeCelda = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object" && v !== null && "richText" in v) return (v as { richText: { text: string }[] }).richText.map((p) => p.text).join("");
  if (typeof v === "object" && v !== null && "text" in v) return String((v as { text: unknown }).text);
  if (typeof v === "object" && v !== null && "result" in v) return String((v as { result: unknown }).result ?? "");
  return String(v);
};

/**
 * Cambia campos de varios renglones en un solo paso (lo usa «Buscar y reemplazar»). Si el Excel es de
 * antes y le falta alguna de las columnas opcionales, se le agregan al final con su encabezado.
 */
export async function editarRenglones(bytes: Uint8Array, lista: { tabla: Tabla; id: number; cambios: Record<string, string | number> }[]): Promise<Uint8Array> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(bytes as unknown as ArrayBuffer);
  let completado = false;
  for (const tabla of ["areas", "tramites"] as Tabla[]) {
    const deEsta = lista.filter((x) => x.tabla === tabla);
    if (!deEsta.length) continue;
    const def = HOJAS.find((h) => h.tabla === tabla);
    if (!def) throw new Error("Tabla desconocida.");
    const hoja = libro.worksheets.find((h) => claveDeEncabezado(h.name) === claveDeEncabezado(def.hoja));
    if (!hoja) throw new Error(`El Excel no tiene la hoja «${def.hoja}».`);
    let filaEncabezado = 0;
    const primera = claveDeEncabezado(def.columnas[0]?.[1] ?? "");
    for (let r = 1; r <= Math.min(6, hoja.rowCount); r++) {
      const vals = (hoja.getRow(r).values as unknown[] | undefined) ?? [];
      if (vals.map((v) => claveDeEncabezado(textoDeCelda(v))).includes(primera)) { filaEncabezado = r; break; }
    }
    if (!filaEncabezado) throw new Error(`No encuentro los encabezados de la hoja «${def.hoja}».`);
    const leerEncabezados = () => ((hoja.getRow(filaEncabezado).values as unknown[] | undefined) ?? []).map((v) => claveDeEncabezado(textoDeCelda(v)));
    let encabezados = leerEncabezados();
    const columna = (campo: string): number => {
      const c = def.columnas.find((x) => x[0] === campo);
      return c ? encabezados.indexOf(claveDeEncabezado(c[1])) : -1;
    };
    const colId = columna("id");
    const filaDe = new Map<number, number>();
    for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
      const valor = Number(textoDeCelda(hoja.getRow(r).getCell(colId).value).trim());
      if (valor && !filaDe.has(valor)) filaDe.set(valor, r);
    }
    for (const { id, cambios } of deEsta) {
      const fila = filaDe.get(id);
      if (!fila) throw new Error(`No encontré el renglón con ID ${id} en la hoja «${def.hoja}».`);
      const renglon = hoja.getRow(fila);
      for (const [campo, valor] of Object.entries(cambios)) {
        let c = columna(campo);
        if (c < 0 && !completado) { asegurarColumnas(libro); completado = true; encabezados = leerEncabezados(); c = columna(campo); }
        if (c < 0) throw new Error(`Falta la columna de «${campo}» en la hoja «${def.hoja}».`);
        const entero = def.columnas.find((x) => x[0] === campo)?.[2] === "entero";
        const limpio = typeof valor === "number" ? valor : String(valor).replace(/\r\n?/g, "\n").trim();
        renglon.getCell(c).value = entero && typeof limpio === "string" ? (limpio === "" ? null : /^\d+$/.test(limpio) ? Number(limpio) : limpio) : limpio;
      }
      const fecha = columna("actualizado_en");
      if (fecha > 0) renglon.getCell(fecha).value = hoy();
      renglon.commit();
    }
  }
  return new Uint8Array(await libro.xlsx.writeBuffer());
}
