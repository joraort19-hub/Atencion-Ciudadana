// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// El buscador, el asistente y la ficha en PDF deben seguir contestando lo que ya se revisó y se dio por bueno.
// Las fichas, las listas y el PDF son los de la versión 2.1; las respuestas del asistente son las de la
// 2.1.0-light.4 (cuando se mejoró el buscador). Se usa una copia congelada del catálogo (referencia.json.gz):
// estas pruebas revisan el programa, no el catálogo vigente. Si el asistente se cambia a propósito, las
// respuestas de referencia se vuelven a fijar después de revisar qué cambió.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { crearCatalogo } from "../motor/catalogo.js";
import { generar } from "../motor/fichaPdf.js";

const aqui = dirname(fileURLToPath(import.meta.url));
// Las respuestas de referencia (catálogo, datos, respuestas y PDF esperados) en un solo archivo.
let referencias = null;
const referencia = (nombre) => (referencias ??= JSON.parse(gunzipSync(readFileSync(join(aqui, "referencia.json.gz"))).toString("utf8")))[nombre];
const ordenado = (o) => Array.isArray(o) ? o.map(ordenado) : o && typeof o === "object" ? Object.keys(o).sort().reduce((s, k) => ((s[k] = ordenado(o[k])), s), {}) : o;
const igual = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));

const catalogo = crearCatalogo(referencia("catalogo"), 2026);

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

test("el asistente contesta lo mismo que la referencia en 4,529 preguntas", () => {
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
  for (const t of referencia("catalogo").tramites) {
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

const numero = (id) => referencia("catalogo").tramites.find((t) => t.id === id)?.numero ?? null;
const idDe = (n) => referencia("catalogo").tramites.find((t) => t.numero === n).id;
const pregunta = (q, ctx = null) => catalogo.preguntar(q, ctx ? idDe(ctx) : null, "ciudadano");

test("corrige las faltas de ortografía al buscar y dice qué entendió", () => {
  const casos = { "hacta de nasimiento": [86, "acta de nacimiento"], "lisensia de manejo": [158, "licencia de manejo"], "cartiya militar": [62, "cartilla militar"],
    "permizo de construxion": [11, "permiso de construccion"], "sicologo": [200, "psicologo"], "actanacimiento": [86, "acta nacimiento"], "lic de manejo": [158, "licencia de manejo"],
    "quiero mi hacta de nasimiento": [86, "acta de nacimiento"], "buenas tardes señorita fijese que quiero sacar una copia de mi hacta de nacimiento porque me la piden": [86, "acta"] };
  for (const [mal, [esperado, entendido]] of Object.entries(casos)) {
    const r = pregunta(mal);
    const hallados = [r.tramite?.numero, ...r.opciones.map((o) => o.numero)];
    assert.ok(hallados.includes(esperado), `${mal} → ${r.tipo} ${hallados}`);
    assert.equal(r.corregido, entendido, mal);
  }
  // Lo que está bien escrito no se «corrige», aunque no sea del catálogo.
  for (const bien of ["cuanto cuesta el dolar", "donde queda transito", "no entiendo", "me lo dan el mismo dia", "es muy caro", "horario extendido"]) {
    assert.equal(pregunta(bien).corregido, "", bien);
    assert.deepEqual(catalogo.quisoDecir(bien), [], bien);
  }
  assert.deepEqual(catalogo.quisoDecir("xyzw qwerty"), []);
});

test("reconoce la charla aunque venga con cortesías y no la confunde con un trámite", () => {
  for (const q of ["hola", "buenos dias señorita", "muchas gracias joven", "muy amable gracias", "hola buenas tardes disculpe una pregunta", "ok", "no entiendo", "adios", "necesito informacion", "me puedes ayudar"]) {
    assert.equal(pregunta(q).tipo, "mensaje", q);
  }
  // Un saludo con petición sí se atiende.
  assert.equal(pregunta("hola, quiero mi acta de nacimiento").tramite?.numero, 86);
});

test("contesta las preguntas de seguimiento sobre el trámite que se está viendo", () => {
  const casos = [["¿Qué requisitos pide?", 21, "requisitos"], ["¿Cuánto cuesta?", 86, "costo"], ["¿Dónde y en qué horario?", 158, "lugar"], ["¿Cuánto tarda?", 11, "tiempo"],
    ["y donde queda", 199, "lugar"], ["hay que pagar algo", 92, "costo"], ["que necesito llevar", 80, "requisitos"], ["me lo dan el mismo dia", 86, "tiempo"],
    ["a que numero llamo", 94, "contacto"], ["por cuanto tiempo sirve", 159, "vigencia"], ["cuanto cuesta y que requisitos piden", 86, "costo"], ["necesito cita", 86, "cita"]];
  for (const [q, ctx, aspecto] of casos) {
    const r = pregunta(q, ctx);
    assert.equal(r.tipo, "tramite", `${q} [${ctx}] → ${r.tipo}`);
    assert.equal(r.tramite.numero, ctx, q);
    assert.ok(r.aspectos.some((a) => a.clave === aspecto), `${q}: ${r.aspectos.map((a) => a.clave)}`);
  }
  // Las preguntas que el propio asistente sugiere tienen que funcionar siempre.
  for (const t of referencia("catalogo").tramites.slice(0, 60)) {
    for (const sugerida of catalogo.preguntar(String(t.numero), null, "ciudadano").sugerencias) {
      const r = catalogo.preguntar(sugerida, t.id, "ciudadano");
      assert.ok(r.tipo === "tramite" && r.tramite.id === t.id && r.aspectos.length, `«${sugerida}» sobre el trámite ${t.numero} → ${r.tipo}`);
    }
  }
  // Si en la pregunta se nombra otro trámite, se cambia de tema.
  assert.equal(pregunta("cuanto cuesta la licencia de funcionamiento", 86).tramite?.numero, 21);
  // Sin trámite a la vista, se pregunta de cuál.
  assert.match(pregunta("cuanto cuesta").texto, /^¿De qué trámite\?/);
});

test("una guía no tapa a un trámite concreto, y una búsqueda amplia ayuda a afinar", () => {
  assert.equal(pregunta("abrir un negocio").tipo, "guia");
  assert.equal(pregunta("fallecio mi papa que tengo que hacer").tipo, "guia");
  assert.equal(pregunta("construir una cripta").tramite?.numero, 117);
  const local = pregunta("mi mama fallecio y tenia un local en el mercado");
  assert.ok([local.tramite?.numero, ...local.opciones.map((o) => o.numero)].some((n) => n === 99 || n === 100), "local del mercado por fallecimiento");
  assert.ok(local.sugerencias.includes("Falleció un familiar"), "la guía queda como sugerencia");
  for (const amplia of ["permiso", "licencia", "una constancia"]) {
    const r = pregunta(amplia);
    assert.equal(r.tipo, "opciones", amplia);
    assert.ok(r.afinar.length >= 4 && r.total_parecidos >= 7, `${amplia}: ${r.afinar}`);
  }
  // Preguntó un dato de un trámite que todavía no se sabe cuál es: queda pendiente para cuando lo elija.
  const varias = pregunta("cuanto cuesta una constancia");
  assert.equal(varias.tipo, "opciones");
  assert.deepEqual(varias.pendientes, ["costo"]);
});

test("los avisos de emergencia no se pierden, y «plan de emergencia» (un trámite) no alarma", () => {
  for (const q of ["emergencia", "hay una emergencia", "me estan asaltando", "se esta kemando mi casa", "mi esposo me pega", "fuga de gaz", "me kiero morir",
    "tengo una emergencia y no tengo plan de emergencia"]) {
    const r = pregunta(q);
    assert.ok(r.aviso, q);
    assert.equal(r.tipo, "aviso", q);
  }
  const plan = pregunta("plan de emergencia para mi negocio");
  assert.ok(!plan.aviso && plan.tramite?.numero === 41, "plan de emergencia");
});
