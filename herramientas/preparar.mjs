// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Prepara los datos de la página a partir del Excel y de la carpeta «contenido».
//
//   1. Lee catalogo/catalogo.xlsx y lo revisa. Si hay errores, explica dónde y detiene la publicación.
//   2. Repite las frases de control para comprobar que el asistente sigue encontrando cada trámite.
//   3. Escribe public/datos/: catalogo.json, contenido.json, version.json y cambios.json.
//
// Uso: node herramientas/preparar.mjs            (prepara)
//      node herramientas/preparar.mjs --solo-revisar
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { armar, leerExcel, revisar } from "./catalogo.mjs";
import { crearCatalogo } from "../motor/catalogo.js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUTA_EXCEL = "catalogo/catalogo.xlsx";
const soloRevisar = process.argv.includes("--solo-revisar");
const enGitHub = process.env.GITHUB_ACTIONS === "true";
const resumen = [];
const anotar = (nivel, titulo, texto, archivo = RUTA_EXCEL) => {
  if (enGitHub) console.log(`::${nivel} file=${archivo},title=${titulo}::${texto.replace(/\n/g, "%0A")}`);
};
const huella = (texto) => createHash("sha256").update(texto).digest("hex").slice(0, 12);

// ---------------------------------------------------------------------------- 1. Excel
console.log("Revisando el catálogo…");
// Formatos oficiales: los archivos de la carpeta «formatos» (se publican en …/formatos/).
const carpetaFormatos = join(raiz, "formatos");
const formatos = new Map();
if (existsSync(carpetaFormatos)) {
  for (const nombre of readdirSync(carpetaFormatos)) {
    const info = statSync(join(carpetaFormatos, nombre));
    if (info.isFile() && !nombre.startsWith(".") && !/^leeme|^readme/i.test(nombre)) formatos.set(nombre, info.size);
  }
}
const { tablas, problemas } = await leerExcel(join(raiz, RUTA_EXCEL));
const { errores, avisos, sugerencias } = revisar(tablas, problemas, { formatos });
for (const a of avisos) { console.log("  Aviso: " + a.texto); anotar("warning", "Aviso del catálogo", a.texto); }
for (const e of errores) { console.log("  ERROR: " + e.texto); anotar("error", "Error en el catálogo", e.texto); }
resumen.push("## Revisión del catálogo", "");
if (errores.length) {
  resumen.push(`**La publicación se detuvo: hay ${errores.length} ${errores.length === 1 ? "error" : "errores"} en el Excel.** Corríjalos y vuelva a subir el archivo.`, "");
  for (const e of errores) resumen.push("- ❌ " + e.texto);
} else resumen.push("✅ Sin errores.");
if (avisos.length) {
  resumen.push("", `<details><summary>${avisos.length} ${avisos.length === 1 ? "aviso" : "avisos"} (no detienen la publicación)</summary>`, "");
  for (const a of avisos) resumen.push("- ⚠️ " + a.texto);
  resumen.push("", "</details>");
}
if (sugerencias.length) {
  resumen.push("", `<details><summary>${sugerencias.length} ${sugerencias.length === 1 ? "requisito parece" : "requisitos parecen"} ser otro trámite del catálogo (sugerencias)</summary>`, "",
    "Si es correcto, anótelo en la columna «Requisitos que son otro trámite» (o acéptelo en el panel, en «Trámites»):", "");
  for (const s of sugerencias) resumen.push(`- Trámite ${s.numero}, requisito ${s.posicion} («${s.requisito.slice(0, 80)}») → trámite ${s.destino} «${s.nombre}»: \`${s.posicion}=${s.destino}\``);
  resumen.push("", "</details>");
  console.log(`  ${sugerencias.length} requisitos parecen ser otro trámite del catálogo (se proponen en el panel).`);
}
const terminar = (codigo) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumen.join("\n") + "\n");
  process.exit(codigo);
};
if (errores.length) {
  console.log(`\nLa publicación se detuvo: ${errores.length} ${errores.length === 1 ? "error" : "errores"}.`);
  terminar(1);
}
const catalogo = armar(tablas);

// ---------------------------------------------------------------------------- 2. Frases de control
const servicio = crearCatalogo(catalogo);
let aciertos = 0;
const fallas = [];
for (const e of catalogo.examen) {
  const r = servicio.preguntar(e.frase, null, "ciudadano");
  const ids = [r.tramite?.id, ...r.opciones.map((o) => o.id), ...r.relacionados.map((o) => o.id),
    ...(r.guia ? r.guia.pasos.flatMap((p) => p.tramites.map((t) => t.id)) : []), ...(r.area ? r.area.tramites.map((t) => t.id) : [])];
  if (ids.includes(e.tramite_id)) aciertos++;
  else fallas.push(e);
}
const total = catalogo.examen.length;
const porcentaje = total ? Math.round((aciertos / total) * 1000) / 10 : 100;
console.log(`Frases de control: ${aciertos} de ${total} encuentran su trámite (${porcentaje} %).`);
resumen.push("", "## Frases de control", "", `${aciertos} de ${total} preguntas de prueba encuentran su trámite (${porcentaje} %).`);
for (const f of fallas) {
  const t = servicio.tramite(f.tramite_id);
  const texto = `La pregunta «${f.frase}» ya no lleva al trámite ${t?.numero ?? f.tramite_id} (${(t?.nombre ?? "").slice(0, 60)}). Revise su nombre o sus «Palabras clave para el buscador», o corrija la frase en la hoja «Frases de control».`;
  console.log("  Aviso: " + texto);
  anotar("warning", "Frase de control", texto);
  resumen.push("- ⚠️ " + texto);
}
const MINIMO = 95;
if (porcentaje < MINIMO) {
  const texto = `Menos del ${MINIMO} % de las frases de control encuentra su trámite: el asistente empeoró con este cambio. Revise los avisos de arriba antes de publicar.`;
  console.log("ERROR: " + texto);
  anotar("error", "Frases de control", texto);
  resumen.push("", "❌ " + texto);
  terminar(1);
}
if (soloRevisar) { console.log("Revisión terminada."); terminar(0); }

// ---------------------------------------------------------------------------- 3. contenido
const leerJSON = (ruta) => {
  try { return JSON.parse(readFileSync(join(raiz, ruta), "utf8")); }
  catch (error) {
    const texto = `El archivo ${ruta} no es un JSON válido: ${error.message}. Revise comas y comillas.`;
    console.log("ERROR: " + texto);
    anotar("error", "Contenido", texto, ruta);
    resumen.push("", "❌ " + texto);
    terminar(1);
  }
};
const contenido = {
  configuracion: leerJSON("contenido/configuracion.json"),
  textos: leerJSON("contenido/textos.json"),
  frecuentes: leerJSON("contenido/frecuentes.json"),
  privacidad: leerJSON("contenido/privacidad.json"),
};
// Frases que el asistente necesita y que un textos.json anterior (o uno restaurado desde el panel) podría no traer:
// se completan aquí, al preparar los datos, para que la página no tenga que cargar frases de respaldo.
const FRASES_DE_FABRICA = {
  ciudadano: {
    corregido: "Entendí «{corregido}».",
    afinar: "Hay {total} trámites que tienen que ver con «{palabra}». Para darle el correcto, dígame cuál necesita; por ejemplo:",
    elija: "O elija uno de estos:",
    sin_resultado_largo: "Disculpe, no encontré un trámite municipal para lo que me cuenta. ¿Me lo podría decir en pocas palabras? Por ejemplo, «acta de nacimiento» o «permiso para construir».",
    sin_resultado_otra_vez: "Sigo sin encontrar un trámite municipal para eso; puede que no sea del Ayuntamiento o que yo no lo esté entendiendo. Puede revisar la lista completa de trámites o pedir que le atienda una persona.",
    lista: "Con gusto. Aquí tiene la lista completa; puede filtrarla por dependencia, por costo o por si se hace en línea.",
    hora: "Son las {hora}, según el reloj de este equipo. ¿Qué trámite o servicio necesita?",
    fecha: "Hoy es {fecha}. ¿Qué trámite o servicio necesita?",
    como_esta: "Muy bien, gracias por preguntar. Aquí estoy para ayudarle: ¿qué trámite o servicio necesita?",
  },
  ventanilla: {
    corregido: "Busqué «{corregido}».",
    afinar: "Hay {total} trámites de «{palabra}». Afina la búsqueda; por ejemplo:",
    elija: "O elige de esta lista:",
    sin_resultado_largo: "No encontré un trámite municipal para eso. Prueba con pocas palabras: lo que la persona quiere lograr.",
  },
};
for (const vista of Object.keys(FRASES_DE_FABRICA)) {
  contenido.textos[vista] = { ...FRASES_DE_FABRICA[vista], ...(contenido.textos[vista] ?? {}) };
  for (const [clave, frase] of Object.entries(FRASES_DE_FABRICA[vista])) {
    const puesta = contenido.textos[vista][clave];
    if (!(typeof puesta === "string" ? puesta.trim() : Array.isArray(puesta) && puesta.length)) contenido.textos[vista][clave] = frase;
  }
}
for (const f of contenido.frecuentes.ventanilla ?? []) {
  if (!servicio.tramitePorNumero(f.numero)) {
    const texto = `El trámite ${f.numero} de «ventanilla» no existe o no está publicado; no se mostrará.`;
    console.log("  Aviso: " + texto);
    anotar("warning", "Frecuentes", texto, "contenido/frecuentes.json");
  }
}
if (!contenido.configuracion.correo_reportes) {
  console.log("  Aviso: falta «correo_reportes» en contenido/configuracion.json: el botón «Reportar un dato incorrecto» no aparecerá.");
  anotar("warning", "Configuración", "Falta «correo_reportes»: el botón «Reportar un dato incorrecto» no aparecerá.", "contenido/configuracion.json");
}

// ---------------------------------------------------------------------------- 4. historial de cambios
/** Versiones anteriores del Excel en el historial de git, de la más reciente a la más antigua. */
function versionesEnGit(limite) {
  try {
    const salida = execFileSync("git", ["log", `-n${limite}`, "--format=%H%x09%cI%x09%s", "--", RUTA_EXCEL], { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return salida.trim().split("\n").filter(Boolean).map((l) => { const [hash, fecha, ...asunto] = l.split("\t"); return { hash, fecha, asunto: asunto.join("\t") }; });
  } catch { return []; }
}
const CAMPOS_VISIBLES = {
  nombre: "nombre", nombre_ciudadano: "nombre común", informacion: "descripción", requisitos: "requisitos", costo: "costo",
  tiempo_respuesta: "tiempo de respuesta", vigencia: "vigencia", domicilio: "domicilio", horario: "horario", telefono: "teléfono",
  correo: "correo", enlace: "enlace en línea", presencial: "modalidad", digital: "modalidad", area: "área", facil_descripcion: "descripción sencilla",
  facil_requisitos: "requisitos sencillos", documento_generado: "documento que se obtiene", palabras_clave: "palabras clave",
  formato: "formato oficial", formato_vigente: "formato oficial", formato_ejemplo: "formato oficial", requisitos_enlazados: "requisitos",
};
function diferencias(antes, despues) {
  const a = new Map(antes.tramites.map((t) => [t.id, t]));
  const d = new Map(despues.tramites.map((t) => [t.id, t]));
  const corto = (t) => ({ id: t.id, numero: t.numero, nombre: t.nombre.split("\n")[0].slice(0, 120) });
  const agregados = [...d.values()].filter((t) => !a.has(t.id)).map(corto);
  const quitados = [...a.values()].filter((t) => !d.has(t.id)).map(corto);
  const cambiados = [];
  for (const [id, t] of d) {
    const previo = a.get(id);
    if (!previo) continue;
    const campos = [...new Set(Object.keys(CAMPOS_VISIBLES).filter((c) => String(previo[c] ?? "") !== String(t[c] ?? "")).map((c) => CAMPOS_VISIBLES[c]))];
    if (campos.length) cambiados.push({ ...corto(t), campos });
  }
  const otros = [];
  if (JSON.stringify(antes.glosario) !== JSON.stringify(despues.glosario)) otros.push("glosario");
  if (JSON.stringify(antes.sinonimos) !== JSON.stringify(despues.sinonimos)) otros.push("sinónimos del buscador");
  if (JSON.stringify([antes.guias, antes.pasos]) !== JSON.stringify([despues.guias, despues.pasos])) otros.push("guías");
  if (JSON.stringify(antes.orientaciones) !== JSON.stringify(despues.orientaciones)) otros.push("orientaciones");
  if (JSON.stringify(antes.ajustes) !== JSON.stringify(despues.ajustes)) otros.push("ajustes (UMA o ejercicio fiscal)");
  const areasCambiadas = despues.areas.filter((x) => { const y = antes.areas.find((z) => z.id === x.id); return !y || ["nombre", "domicilio", "horario", "telefono", "correo"].some((c) => y[c] !== x[c]); }).length;
  if (areasCambiadas) otros.push(`${areasCambiadas} ${areasCambiadas === 1 ? "área" : "áreas"}`);
  return { agregados, quitados, cambiados, otros };
}
async function historial() {
  const versiones = versionesEnGit(30);
  if (!versiones.length) return [];
  const armadas = [];
  for (const v of versiones) {
    try {
      const bytes = execFileSync("git", ["show", `${v.hash}:${RUTA_EXCEL}`], { cwd: raiz, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
      const leido = await leerExcel(bytes);
      if (revisar(leido.tablas, leido.problemas).errores.length) continue;
      armadas.push({ ...v, catalogo: armar(leido.tablas) });
    } catch { /* una versión que no se pudo leer no impide publicar */ }
  }
  return armadas.map((v, i) => {
    const anterior = armadas[i + 1];
    const base = { version: v.hash.slice(0, 7), fecha: v.fecha, asunto: v.asunto, tramites: v.catalogo.tramites.length };
    return anterior ? { ...base, ...diferencias(anterior.catalogo, v.catalogo) } : { ...base, inicial: true };
  });
}

// ---------------------------------------------------------------------------- 5. escribir
const destino = join(raiz, "public", "datos");
mkdirSync(destino, { recursive: true });
const textoCatalogo = JSON.stringify(catalogo);
const textoContenido = JSON.stringify(contenido);
const cambios = await historial();
const ultima = versionesEnGit(1)[0];
const paquete = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
const version = {
  catalogo: huella(textoCatalogo),
  contenido: huella(textoContenido),
  fecha_catalogo: ultima?.fecha ?? new Date().toISOString(),
  version_catalogo: ultima?.hash.slice(0, 7) ?? "local",
  tramites: catalogo.tramites.length,
  aplicacion: paquete.version,
  repositorio: process.env.GITHUB_REPOSITORY ?? null,
  publicado: new Date().toISOString(),
  frases_control: { aciertos, total },
};
// Formatos oficiales: se copian tal cual a la página (…/formatos/nombre.pdf).
const destinoFormatos = join(raiz, "public", "formatos");
rmSync(destinoFormatos, { recursive: true, force: true });
if (formatos.size) {
  mkdirSync(destinoFormatos, { recursive: true });
  for (const nombre of formatos.keys()) copyFileSync(join(carpetaFormatos, nombre), join(destinoFormatos, nombre));
}
// Avenir con licencia (opcional): si el Ayuntamiento sube a la carpeta «fuentes» los archivos .woff2 o .woff de
// su licencia web de Avenir, la página los usa en todos los equipos. Sin archivos, se usa la Avenir del equipo
// (iPhone, iPad y Mac) o Nunito Sans. El peso se toma del nombre del archivo (Regular, Medium, Demi, Bold, Heavy…).
const carpetaFuentes = join(raiz, "fuentes");
const destinoFuentes = join(raiz, "src", "estilos", "fuentes", "avenir");
rmSync(destinoFuentes, { recursive: true, force: true });
const caras = new Map();
if (existsSync(carpetaFuentes)) {
  for (const nombre of readdirSync(carpetaFuentes).sort()) {
    const n = nombre.toLowerCase();
    if (!/avenir/.test(n) || !/\.(woff2?)$/.test(n)) continue;
    const peso = /black|negra/.test(n) ? 900 : /heavy|pesada/.test(n) ? 800 : /demi|semi/.test(n) ? 600 : /bold|negrita/.test(n) ? 700
      : /medium|media/.test(n) ? 500 : /ultralight|ultra.?ligera/.test(n) ? 200 : /light|ligera/.test(n) ? 300 : 400;
    const estilo = /italic|oblique|cursiva/.test(n) ? "italic" : "normal";
    const tipo = n.endsWith(".woff2") ? "woff2" : "woff";
    const clave = `${peso}-${estilo}`;
    if (caras.has(clave) && caras.get(clave).tipo === "woff2") continue; // si hay las dos, manda la .woff2
    caras.set(clave, { nombre, peso, estilo, tipo, archivo: `avenir-${clave}.${tipo}` });
  }
}
if (caras.size) mkdirSync(destinoFuentes, { recursive: true });
const reglasAvenir = [...caras.values()].map((c) => {
  copyFileSync(join(carpetaFuentes, c.nombre), join(destinoFuentes, c.archivo));
  return `@font-face { font-family: "Avenir Licenciada"; font-style: ${c.estilo}; font-weight: ${c.peso}; font-display: swap; src: url("./fuentes/avenir/${c.archivo}") format("${c.tipo}"); }`;
});
writeFileSync(join(raiz, "src", "estilos", "avenir-licenciada.css"),
  "/* Archivo generado por herramientas/preparar.mjs a partir de la carpeta «fuentes». No se edita a mano. */\n" + reglasAvenir.join("\n") + "\n");
if (caras.size) console.log(`Avenir con licencia: ${caras.size} ${caras.size === 1 ? "archivo" : "archivos"} (${[...caras.values()].map((c) => c.peso + (c.estilo === "italic" ? " cursiva" : "")).join(", ")}).`);

writeFileSync(join(destino, "catalogo.json"), textoCatalogo);
writeFileSync(join(destino, "contenido.json"), textoContenido);
writeFileSync(join(destino, "cambios.json"), JSON.stringify(cambios));
writeFileSync(join(destino, "version.json"), JSON.stringify(version));
// Acceso cifrado del panel de administración (si ya se configuró). Va aparte del contenido para que
// las personas que consultan trámites no lo descarguen; solo lo pide el panel.
const rutaAcceso = join(raiz, "contenido", "acceso.json");
if (existsSync(rutaAcceso)) writeFileSync(join(destino, "acceso.json"), readFileSync(rutaAcceso));
else rmSync(join(destino, "acceso.json"), { force: true });
console.log(`Listo: ${catalogo.tramites.length} trámites, ${(textoCatalogo.length / 1024).toFixed(0)} KB; ${cambios.length} versiones en el registro de cambios; ${formatos.size} formatos; ${catalogo.bajas.length} trámites dados de baja con aviso.`);
resumen.push("", "## Publicación", "", `${catalogo.tramites.length} trámites publicados. Versión del catálogo: \`${version.version_catalogo}\`.`);
terminar(0);
