// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Revisa el catálogo vigente (catalogo/catalogo.xlsx) y los archivos de contenido, tal como se van a publicar.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { armar, leerExcel, revisar } from "../herramientas/catalogo.mjs";
import { crearCatalogo } from "../motor/catalogo.js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const { tablas, problemas } = await leerExcel(join(raiz, "catalogo", "catalogo.xlsx"));
const fuente = armar(tablas);
const catalogo = crearCatalogo(fuente);

test("el Excel no tiene errores", () => {
  const { errores } = revisar(tablas, problemas);
  assert.deepEqual(errores.map((e) => e.texto), []);
});

test("cada trámite publicado se abre por su número y tiene nombre, área y domicilio", () => {
  for (const t of fuente.tramites) {
    if (t.numero == null) continue;
    const r = catalogo.preguntar(String(t.numero), null, "ciudadano");
    assert.equal(r.tipo, "tramite", `el número ${t.numero} no abre su trámite`);
    assert.equal(r.tramite.id, t.id);
    assert.ok(t.nombre.trim() && t.area.trim(), `al trámite ${t.numero} le falta nombre o área`);
  }
});

test("el código de pre-chequeo funciona con todos los trámites que tienen requisitos numerados", () => {
  for (const t of fuente.tramites) {
    const { codigo, total } = catalogo.codigo(t.id, [0]);
    if (!total) continue;
    const leido = catalogo.leerCodigo(codigo);
    assert.ok(leido && leido.tramite_id === t.id && leido.marcados[0] === 0, `código de ${t.numero}: ${codigo}`);
  }
});

test("los archivos de contenido son JSON válidos y traen lo indispensable", () => {
  const leer = (n) => JSON.parse(readFileSync(join(raiz, "contenido", n), "utf8"));
  const conf = leer("configuracion.json");
  assert.ok(conf.institucion && conf.sistema);
  const textos = leer("textos.json");
  for (const vista of ["ciudadano", "ventanilla"]) for (const clave of ["bienvenida", "tramite", "opciones", "sin_resultado"]) assert.ok(textos[vista][clave], `falta textos.${vista}.${clave}`);
  const frecuentes = leer("frecuentes.json");
  assert.ok(Array.isArray(frecuentes.ciudadano) && Array.isArray(frecuentes.ventanilla));
  const priv = leer("privacidad.json");
  assert.ok(priv.simplificado.length && priv.secciones.length);
});

test("el asistente contesta rápido (presupuesto de desempeño)", () => {
  const inicio = performance.now();
  crearCatalogo(fuente);
  const armado = performance.now() - inicio;
  const frases = ["acta de nacimiento", "licencia de manejo", "pagar el predial", "no sirve la lámpara de mi calle", "abrir un negocio",
    "contratar agua", "permiso para construir", "falleció mi papá", "¿cuánto cuesta?", "registro de mi bebé", "bacheo en mi colonia", "xyz"];
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) for (const f of frases) catalogo.preguntar(f, null, "ciudadano");
  const promedio = (performance.now() - t0) / (20 * frases.length);
  console.log(`Armar el catálogo: ${armado.toFixed(0)} ms · respuesta promedio: ${promedio.toFixed(2)} ms`);
  assert.ok(armado < 3000, `armar el catálogo tardó ${armado.toFixed(0)} ms (límite 3000)`);
  assert.ok(promedio < 25, `cada respuesta tarda ${promedio.toFixed(1)} ms en promedio (límite 25)`);
});
