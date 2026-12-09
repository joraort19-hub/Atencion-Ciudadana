// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// El buscador, el asistente y la ficha en PDF deben contestar exactamente lo mismo que la versión 2.1
// (que a su vez contesta igual que la 1.12.1). Se usa una copia congelada del catálogo original
// (referencia-2.1.json.gz): estas pruebas revisan el programa, no el catálogo vigente.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { crearCatalogo } from "../motor/catalogo.js";
import { generar } from "../motor/fichaPdf.js";

const aqui = dirname(fileURLToPath(import.meta.url));
// Las respuestas de referencia de la versión 2.1 (catálogo, datos, respuestas y PDF esperados) en un solo archivo.
let referencias = null;
const referencia = (nombre) => (referencias ??= JSON.parse(gunzipSync(readFileSync(join(aqui, "referencia-2.1.json.gz"))).toString("utf8")))[nombre];
const ordenado = (o) => Array.isArray(o) ? o.map(ordenado) : o && typeof o === "object" ? Object.keys(o).sort().reduce((s, k) => ((s[k] = ordenado(o[k])), s), {}) : o;
const igual = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));

const catalogo = crearCatalogo(referencia("catalogo-2.1"), 2026);

test("las 237 fichas, la lista, las áreas, el glosario y las guías coinciden con la 2.1", () => {
  const d = referencia("datos");
  let distintas = 0;
  for (const t of d.tramites) {
    const mia = catalogo.tramite(t.id);
    if (!igual({ ...mia, actualizado_en: "" }, { ...t, actualizado_en: "" })) distintas++;
  }
  assert.equal(distintas, 0, "fichas distintas");
  assert.ok(igual(catalogo.lista({ limite: 500 }), d.lista), "difiere la lista");
  assert.ok(igual(catalogo.areas(), d.areas), "difieren las áreas");
  const formas = (g) => g.glosario.map((x) => ({ ...x, formas: [...x.formas].sort() }));
  assert.ok(igual(formas(catalogo.glosario()), formas(d.glosario)), "difiere el glosario");
  for (const id of Object.keys(d.guias)) assert.ok(igual(catalogo.guia(Number(id)), d.guias[id]), "difiere la guía " + id);
  const salud = catalogo.salud();
  assert.ok(igual(salud.guias, d.salud.guias), "difieren las guías de la portada");
  assert.ok(igual({ ...salud.costos }, d.salud.costos), "difiere la nota de costos");
});

test("el asistente contesta igual que la 2.1 en 4,529 preguntas", () => {
  const e = referencia("esperado");
  let distintas = 0;
  const ejemplos = [];
  for (const c of e.casos) {
    const r = catalogo.preguntar(c.q, c.ctx, c.origen === "ventanilla" ? "prueba" : "ciudadano");
    const mia = { ...r, tramite: r.tramite ? r.tramite.id : r.tramite };
    delete mia.consulta_id;
    if (!igual(mia, c.r)) { distintas++; if (ejemplos.length < 3) ejemplos.push({ q: c.q, mia, esperada: c.r }); }
  }
  assert.equal(e.casos.length, 4529);
  assert.equal(distintas, 0, JSON.stringify(ejemplos).slice(0, 2000));
});

test("las sugerencias mientras se escribe coinciden en 1,223 búsquedas", () => {
  const e = referencia("esperado");
  let distintas = 0;
  for (const s of e.sug) if (!igual(catalogo.sugerencias(s.q, 10).sugerencias, s.q.trim().length >= 3 ? s.r : [])) distintas++;
  assert.equal(distintas, 0);
});

test("la ficha revisada y su PDF coinciden con la 2.1 en 711 casos", () => {
  const e = referencia("esperado_pdf");
  const latino = (bytes) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  let fichas = 0;
  let paginas = 0;
  for (const c of e) {
    const f = catalogo.fichaRevisada(c.id, c.reqs, c.rev);
    f.fecha = c.ficha.fecha;
    if (igual(f, c.ficha)) fichas++;
    const pdf = latino(generar(f, c.folio, "H. Ayuntamiento de Acapulco de Juárez", "1.12.1", c.titulo));
    const ops = [...pdf.matchAll(/<< \/Length \d+ >>\nstream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]);
    if (ops.length === c.ops.length && ops.every((o, i) => o === c.ops[i])) paginas++;
    const inicio = Number(/startxref\n(\d+)/.exec(pdf)[1]);
    assert.equal(pdf.slice(inicio, inicio + 4), "xref", "tabla de referencias del PDF del trámite " + c.id);
  }
  assert.equal(e.length, 711);
  assert.equal(fichas, 711, "fichas iguales");
  assert.equal(paginas, 711, "PDF con páginas idénticas");
});

test("el código de pre-chequeo se lee de vuelta con las mismas casillas", () => {
  let probados = 0;
  for (const t of referencia("catalogo-2.1").tramites) {
    const total = t.requisitos.split("\n").filter((l) => /^\d+\.\s/.test(l.trim())).length;
    if (!total) continue;
    for (const marcados of [[], [0], Array.from({ length: total }, (_, i) => i), Array.from({ length: total }, (_, i) => i).filter((i) => i % 2)]) {
      const { codigo } = catalogo.codigo(t.id, marcados);
      const leido = catalogo.leerCodigo(codigo.toLowerCase().replace(/-/g, " "));
      assert.ok(leido, "no se pudo leer " + codigo);
      assert.equal(leido.tramite_id, t.id);
      assert.deepEqual(leido.marcados, marcados);
      assert.equal(leido.cambio, false);
      probados++;
    }
  }
  assert.ok(probados > 800);
  assert.equal(catalogo.leerCodigo("hola"), null);
  assert.equal(catalogo.leerCodigo("9999-AAAA-AA"), null);
  // Una búsqueda que parece código no se confunde con uno (la letra de verificación no coincide).
  for (const q of ["86 acta", "158 lic3", "21 abrir", "77 bebe", "11 casa"]) assert.equal(catalogo.leerCodigo(q), null, q);
  // Un código con una letra mal escrita no se acepta.
  const bueno = catalogo.codigo(158, [0, 2]).codigo;
  const malo = bueno.slice(0, -2) + (bueno.at(-2) === "A" ? "C" : "A") + bueno.at(-1);
  assert.equal(catalogo.leerCodigo(malo), null);
});

test("«¿Quiso decir…?» corrige faltas comunes sin inventar", () => {
  const casos = { "lisensia de manejo": "licencia", "acta de nasimeinto": "nacimiento", "permizo de construccion": "permiso", "liscencia de funcionamiento": "licencia" };
  for (const [mal, esperada] of Object.entries(casos)) {
    const r = catalogo.quisoDecir(mal);
    assert.ok(r.length && r[0].includes(esperada), `${mal} → ${JSON.stringify(r)}`);
  }
  assert.deepEqual(catalogo.quisoDecir("xyzw qwerty"), []);
});
