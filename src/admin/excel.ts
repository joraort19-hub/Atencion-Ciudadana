/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * El Excel del catálogo dentro del panel: se revisa con las MISMAS reglas que usa la publicación
 * (herramientas/catalogo.mjs), así que si aquí pasa la revisión, la publicación no se detiene.
 * También corrige un renglón (un trámite o un área) sin tocar el resto del libro ni su formato.
 */
import ExcelJS from "exceljs";
import { HOJAS, claveDeEncabezado, leerExcel, revisar, type Problema, type Registro } from "../../herramientas/catalogo.mjs";

export interface Revision {
  errores: Problema[];
  avisos: Problema[];
  tramites: Registro[];
  areas: Registro[];
  publicados: number;
}

/** Lee y revisa un Excel del catálogo (el del repositorio o uno nuevo que se va a subir). */
export async function revisarExcel(bytes: Uint8Array): Promise<Revision> {
  const { tablas, problemas } = await leerExcel(bytes);
  const { errores, avisos } = revisar(tablas, problemas);
  const tramites = tablas.tramites ?? [];
  return { errores, avisos, tramites, areas: tablas.areas ?? [], publicados: tramites.filter((t) => t.activo === 1).length };
}

export type Tabla = "tramites" | "areas";
export interface Campo { campo: string; rotulo: string; forma: "linea" | "parrafo" | "publicado" | "entero"; ayuda?: string }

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
    { campo: "activo", rotulo: "Publicado", forma: "publicado" },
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
  const def = HOJAS.find((h) => h.tabla === tabla);
  if (!def) throw new Error("Tabla desconocida.");
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(bytes as unknown as ArrayBuffer);
  const hoja = libro.worksheets.find((h) => claveDeEncabezado(h.name) === claveDeEncabezado(def.hoja));
  if (!hoja) throw new Error(`El Excel no tiene la hoja «${def.hoja}».`);
  const texto = (v: unknown): string => {
    if (v == null) return "";
    if (typeof v === "object" && v !== null && "richText" in v) return (v as { richText: { text: string }[] }).richText.map((p) => p.text).join("");
    if (typeof v === "object" && v !== null && "text" in v) return String((v as { text: unknown }).text);
    if (typeof v === "object" && v !== null && "result" in v) return String((v as { result: unknown }).result ?? "");
    return String(v);
  };
  let filaEncabezado = 0;
  const primera = claveDeEncabezado(def.columnas[0]?.[1] ?? "");
  for (let r = 1; r <= Math.min(6, hoja.rowCount); r++) {
    const vals = (hoja.getRow(r).values as unknown[] | undefined) ?? [];
    if (vals.map((v) => claveDeEncabezado(texto(v))).includes(primera)) { filaEncabezado = r; break; }
  }
  if (!filaEncabezado) throw new Error(`No encuentro los encabezados de la hoja «${def.hoja}».`);
  const encabezados = ((hoja.getRow(filaEncabezado).values as unknown[] | undefined) ?? []).map((v) => claveDeEncabezado(texto(v)));
  const columna = (campo: string): number => {
    const c = def.columnas.find((x) => x[0] === campo);
    return c ? encabezados.indexOf(claveDeEncabezado(c[1])) : -1;
  };
  const colId = columna("id");
  let fila = 0;
  for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
    if (Number(texto(hoja.getRow(r).getCell(colId).value).trim()) === id) { fila = r; break; }
  }
  if (!fila) throw new Error(`No encontré el renglón con ID ${id} en la hoja «${def.hoja}».`);
  const renglon = hoja.getRow(fila);
  for (const [campo, valor] of Object.entries(cambios)) {
    const c = columna(campo);
    if (c < 0) throw new Error(`Falta la columna de «${campo}» en la hoja «${def.hoja}».`);
    renglon.getCell(c).value = typeof valor === "number" ? valor : String(valor).replace(/\r\n?/g, "\n").trim();
  }
  const fecha = columna("actualizado_en");
  if (fecha > 0) renglon.getCell(fecha).value = hoy();
  renglon.commit();
  return new Uint8Array(await libro.xlsx.writeBuffer());
}
