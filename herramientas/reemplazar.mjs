// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
//
// Buscar y reemplazar en todo el catálogo. Este módulo solo calcula: dice en qué renglones y columnas
// aparece un texto y cómo quedaría cada uno («antes → después»). Quien lo usa (el panel) muestra la
// vista previa, deja excluir renglones y solo entonces aplica los cambios al Excel.
//
// Reglas:
//   • Sin distinguir acentos ni mayúsculas (a menos que se pida), pero el texto que NO se toca queda
//     exactamente igual: solo cambia el tramo encontrado.
//   • «Palabra completa»: «Av» no cambia «Avenida».
//   • Nunca se tocan identificadores, números de trámite ni columnas que usa el sistema (ID, Publicado…).

/** Columnas de texto en las que se puede buscar, por hoja. El orden es el de la vista previa. */
export const COLUMNAS_DE_BUSQUEDA = {
  areas: [
    ["nombre", "Nombre del área"], ["secretaria", "Secretaría"], ["domicilio", "Domicilio"], ["horario", "Horario"], ["telefono", "Teléfono"],
    ["correo", "Correo"], ["piso", "Piso"], ["modulo", "Módulo"], ["como_llegar", "Cómo llegar"],
  ],
  tramites: [
    ["nombre_ciudadano", "Nombre como lo dice la gente"], ["nombre", "Nombre oficial"], ["informacion", "Descripción oficial"], ["facil_descripcion", "Descripción en palabras sencillas"],
    ["requisitos", "Requisitos"], ["facil_requisitos", "Requisitos en palabras sencillas"], ["costo", "Costo"], ["tiempo_respuesta", "Tiempo de respuesta"],
    ["vigencia", "Vigencia"], ["documento_generado", "Documento que se obtiene"], ["domicilio_propio", "Domicilio propio del trámite"],
    ["horario_propio", "Horario propio del trámite"], ["palabras_clave", "Palabras clave"], ["motivo_cambio", "Motivo del cambio"],
  ],
};
/** Datos que viven en la hoja «Áreas»: cambiarlos ahí los corrige en todos los trámites del área. */
export const DATOS_DEL_AREA = new Set(["domicilio", "horario", "telefono", "correo", "piso", "modulo", "como_llegar", "nombre"]);

const esLetra = (c) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);

/** Texto para comparar y, por cada letra de ese texto, la posición de la letra original de la que salió. */
function comparable(texto, { acentos, mayusculas }) {
  let salida = "";
  const origen = [];
  let i = 0;
  for (const letra of texto) {
    let c = letra;
    if (!acentos) c = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!mayusculas) c = c.toLowerCase();
    for (const parte of c) { salida += parte; for (let k = 0; k < parte.length; k++) origen.push(i); }
    i += letra.length;
  }
  origen.push(texto.length);
  return { salida, origen };
}

/**
 * Tramos de `texto` donde aparece `buscar`. Devuelve [inicio, fin) sobre el texto original.
 * opciones: { palabraCompleta, acentos (distinguirlos), mayusculas (distinguirlas) }
 */
export function tramos(texto, buscar, opciones = {}) {
  const fuente = String(texto ?? "");
  const aguja = comparable(String(buscar ?? ""), opciones).salida;
  if (!aguja.trim()) return [];
  const { salida, origen } = comparable(fuente, opciones);
  const lista = [];
  let desde = 0;
  while (desde <= salida.length - aguja.length) {
    const p = salida.indexOf(aguja, desde);
    if (p < 0) break;
    const inicio = origen[p];
    // El fin es donde empieza la letra original siguiente a la última letra encontrada.
    let fin = origen[p + aguja.length];
    // Una letra original que se abrió en varias (por ejemplo «ﬁ») no se parte a la mitad.
    if (p > 0 && origen[p - 1] === inicio) { desde = p + 1; continue; }
    if (p + aguja.length < salida.length && origen[p + aguja.length - 1] === fin) { desde = p + 1; continue; }
    // Los acentos sueltos que siguen a la última letra van con ella.
    while (fin < fuente.length && /[̀-ͯ]/.test(fuente[fin])) fin++;
    if (opciones.palabraCompleta) {
      const antes = [...fuente.slice(0, inicio)].pop();
      const despues = [...fuente.slice(fin)][0];
      if ((esLetra(antes) && esLetra([...fuente.slice(inicio, fin)][0])) || (esLetra(despues) && esLetra([...fuente.slice(inicio, fin)].pop()))) { desde = p + 1; continue; }
    }
    lista.push([inicio, fin]);
    desde = p + aguja.length;
  }
  return lista;
}

/**
 * Los tramos que todavía falta cambiar. Si el texto nuevo contiene al buscado («oficial» → «oficial
 * vigente»), los lugares donde ya está el texto nuevo se dejan en paz: aplicar dos veces el mismo
 * reemplazo no duplica nada.
 */
export function tramosPendientes(texto, buscar, reemplazo, opciones = {}) {
  const lista = tramos(texto, buscar, opciones);
  const nuevo = String(reemplazo ?? "");
  if (!lista.length || !nuevo.trim() || !tramos(nuevo, buscar, opciones).length) return lista;
  const hechos = tramos(texto, nuevo, { ...opciones, palabraCompleta: false });
  return lista.filter(([a, b]) => !hechos.some(([c, d]) => a >= c && b <= d));
}

/** `texto` con cada tramo encontrado cambiado por `reemplazo`. */
export function reemplazar(texto, buscar, reemplazo, opciones = {}) {
  const fuente = String(texto ?? "");
  const lista = tramosPendientes(fuente, buscar, reemplazo, opciones);
  if (!lista.length) return { texto: fuente, veces: 0 };
  let salida = "";
  let cursor = 0;
  for (const [a, b] of lista) { salida += fuente.slice(cursor, a) + String(reemplazo ?? ""); cursor = b; }
  return { texto: salida + fuente.slice(cursor), veces: lista.length };
}

/**
 * Todas las coincidencias en el catálogo, con su «antes» y su «después».
 * tablas: { areas: Registro[], tramites: Registro[] } (lo que devuelve leerExcel)
 * opciones: { columnas?: string[] ("tramites.costo", "areas.domicilio"…; vacío = todas), palabraCompleta, acentos, mayusculas }
 * Devuelve [{ clave, tabla, id, numero, titulo, campo, rotulo, antes, despues, veces, tramos, enArea, afecta }]
 */
export function buscarEnCatalogo(tablas, buscar, reemplazo, opciones = {}) {
  const pedidas = opciones.columnas?.length ? new Set(opciones.columnas) : null;
  const hallazgos = [];
  const tramites = tablas.tramites ?? [];
  const porArea = new Map();
  for (const t of tramites) if (t.area_id != null) porArea.set(Number(t.area_id), (porArea.get(Number(t.area_id)) ?? 0) + 1);
  for (const tabla of ["areas", "tramites"]) {
    for (const fila of tablas[tabla] ?? []) {
      for (const [campo, rotulo] of COLUMNAS_DE_BUSQUEDA[tabla]) {
        if (pedidas && !pedidas.has(`${tabla}.${campo}`)) continue;
        const antes = fila[campo];
        if (typeof antes !== "string" || !antes) continue;
        const lista = tramosPendientes(antes, buscar, reemplazo, opciones);
        if (!lista.length) continue;
        const despues = reemplazar(antes, buscar, reemplazo, opciones).texto.replace(/\r\n?/g, "\n").trim();
        if (despues === antes.trim()) continue;
        const id = Number(fila.id);
        hallazgos.push({
          clave: `${tabla}:${id}:${campo}`, tabla, id, numero: tabla === "tramites" && fila.numero != null ? Number(fila.numero) : null,
          titulo: String((tabla === "tramites" ? fila.nombre_ciudadano || fila.nombre : fila.nombre) ?? "").split("\n")[0].trim(),
          campo, rotulo, antes, despues, veces: lista.length, tramos: lista,
          enArea: tabla === "areas" && DATOS_DEL_AREA.has(campo), afecta: tabla === "areas" ? porArea.get(id) ?? 0 : 1,
        });
      }
    }
  }
  return hallazgos;
}

/** Los cambios elegidos, agrupados por renglón: [{ tabla, id, cambios: { campo: texto } }]. */
export function agruparCambios(hallazgos) {
  const grupos = new Map();
  for (const h of hallazgos) {
    const k = `${h.tabla}:${h.id}`;
    if (!grupos.has(k)) grupos.set(k, { tabla: h.tabla, id: h.id, cambios: {} });
    grupos.get(k).cambios[h.campo] = h.despues;
  }
  return [...grupos.values()];
}
