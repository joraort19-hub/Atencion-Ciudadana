// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Ficha: pictogramas, requisitos enlazados, grupos, formatos y trámites dados de baja; PDF en letra grande
// y de carpeta; buscar y reemplazar. Todo sobre el catálogo vigente y sobre copias en memoria.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { armar, leerExcel, revisar, sustitutoDe } from "../herramientas/catalogo.mjs";
import { agruparCambios, buscarEnCatalogo, reemplazar, tramos } from "../herramientas/reemplazar.mjs";
import { crearCatalogo } from "../motor/catalogo.js";
import { generarFichas } from "../motor/fichasPdf.js";
import { PICTOGRAMAS, archivoDeFormato, enlacesDe, estructuraDe, huellaDeFicha, leerPares, pictogramasDe, requisitosNumerados, soloSiEsSuCaso, sugerirEnlaces, tipoDeRequisito } from "../motor/requisitos.js";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const { tablas, problemas } = await leerExcel(join(raiz, "catalogo", "catalogo.xlsx"));
const copia = () => structuredClone(tablas);
const fuente = armar(tablas);

test("cada requisito numerado tiene un pictograma que existe, y la mayoría uno propio", () => {
  let total = 0; let genericos = 0;
  for (const t of fuente.tramites) {
    const lista = requisitosNumerados(t.requisitos);
    const tipos = pictogramasDe(t);
    assert.equal(tipos.length, lista.length, `trámite ${t.numero}`);
    for (const tipo of tipos) { assert.ok(PICTOGRAMAS[tipo], `pictograma desconocido «${tipo}»`); total++; if (tipo === "documento") genericos++; }
  }
  assert.ok(total > 1000 && genericos / total < 0.25, `${genericos} de ${total} requisitos con dibujo genérico`);
  for (const [clave, p] of Object.entries(PICTOGRAMAS)) assert.ok(p.rotulo && p.trazos.length, `pictograma ${clave} incompleto`);
});

test("los pictogramas se asignan por palabras y se corrigen con la columna del Excel", () => {
  assert.equal(tipoDeRequisito("1. Copia de la identificación oficial (INE)"), "identificacion");
  assert.equal(tipoDeRequisito("2. Comprobante de pago de derechos"), "pago");
  assert.equal(tipoDeRequisito("3. Acta de nacimiento"), "acta");
  assert.equal(tipoDeRequisito("4. Algo que no se parece a nada"), "documento");
  const t = { requisitos: "1. Uno\n2. Dos\n3. Tres", pictogramas: "2=pago; 3 = Foto; 9=acta; 1=inventado" };
  assert.deepEqual(pictogramasDe(t), ["documento", "pago", "foto"]);
  assert.deepEqual(leerPares("3=158; 5=27, x").pares, [[3, "158"], [5, "27"]]);
});

test("los enlaces entre trámites y el grupo «solo si es su caso» salen de sus columnas", () => {
  const t = { requisitos: "1. A\n2. B\n3. C\n4. D", requisitos_enlazados: "2=158; 9=3; 4=x", requisitos_caso: "3, 4" };
  assert.deepEqual([...enlacesDe(t)], [[1, 158]]);
  assert.deepEqual([...soloSiEsSuCaso(t)].sort(), [2, 3]);
  assert.equal(soloSiEsSuCaso({ requisitos: "1. A\n2. B", requisitos_caso: "ninguno" }).size, 0);
  // Sin columna, solo se agrupan listas largas y sencillas: nunca una lista corta.
  assert.equal(soloSiEsSuCaso({ requisitos: "1. A\n2. En su caso, B\n3. C" }).size, 0);
  for (const x of fuente.tramites) {
    const caso = soloSiEsSuCaso(x); const n = requisitosNumerados(x.requisitos).length;
    for (const p of caso) assert.ok(p >= 0 && p < n, `trámite ${x.numero}: posición ${p} fuera de la lista`);
    assert.ok(caso.size < Math.max(1, n), `trámite ${x.numero}: todos sus requisitos quedarían en «solo si es su caso»`);
    const numerados = estructuraDe(x.requisitos).filter((r) => r.clase === "requisito");
    assert.equal(numerados.length, n, `trámite ${x.numero}: la estructura pierde requisitos`);
  }
});

test("las sugerencias de enlace nunca apuntan al mismo trámite ni a uno que no existe", () => {
  const numeros = new Set(fuente.tramites.map((t) => t.numero));
  for (const s of sugerirEnlaces(fuente.tramites)) {
    assert.ok(numeros.has(s.destino) && s.destino !== s.numero, JSON.stringify(s));
    const t = fuente.tramites.find((x) => x.numero === s.numero);
    assert.ok(s.posicion >= 1 && s.posicion <= requisitosNumerados(t.requisitos).length);
  }
});

test("formatos: nombres de archivo, y la revisión avisa si falta, pesa de más o cambia de mayúsculas", () => {
  assert.equal(archivoDeFormato("solicitud-licencia.pdf"), "solicitud-licencia.pdf");
  assert.equal(archivoDeFormato("https://ejemplo.gob.mx/f.pdf"), "");
  assert.equal(archivoDeFormato("../secreto.pdf"), "");
  assert.equal(archivoDeFormato("Pida el formato en ventanilla"), "");
  const con = (valor, formatos) => { const c = copia(); c.tramites[0].formato = valor; return revisar(c, [], { formatos }); };
  assert.equal(con("solicitud.pdf", new Map([["solicitud.pdf", 1000]])).errores.length, 0);
  assert.match(con("solicitud.pdf", new Map()).errores[0].texto, /no encuentro el archivo/);
  assert.match(con("solicitud.pdf", new Map([["Solicitud.pdf", 1000]])).errores[0].texto, /mismas mayúsculas/);
  assert.match(con("solicitud.pdf", new Map([["solicitud.pdf", 4 * 1024 * 1024]])).errores[0].texto, /máximo es 3 MB/);
  assert.equal(con("solicitud.pdf", null).errores.length, 0, "sin la lista de archivos no se revisa que existan");
  assert.equal(con("https://ejemplo.gob.mx/f.pdf", new Map()).errores.length, 0);
});

test("«este trámite cambió»: bajas con sustituto, cadenas y errores de captura", () => {
  const c = copia();
  const [a, b, d] = c.tramites.filter((t) => t.activo === 1).slice(-3);
  Object.assign(a, { activo: 0, sustituido_por: b.numero });                 // a → b → d
  Object.assign(b, { activo: 0, sustituido_por: d.numero, motivo_cambio: "Se unieron." });
  assert.equal(revisar(c, []).errores.length, 0);
  assert.equal(sustitutoDe(a, c.tramites).numero, d.numero);
  const armado = armar(c);
  const baja = (n) => armado.bajas.find((x) => x.numero === n);
  assert.equal(baja(a.numero).sustituto, d.numero);
  assert.equal(baja(b.numero).motivo, "Se unieron.");
  assert.ok(!armado.tramites.some((t) => t.numero === a.numero || "sustituido_por" in t));
  const servicio = crearCatalogo(armado);
  assert.equal(servicio.baja(a.numero).sustituto, d.numero);
  assert.equal(servicio.baja(d.numero), null);
  // un trámite no puede sustituirse a sí mismo ni por uno que no existe
  const malo = copia(); const m = malo.tramites.find((t) => t.activo === 1);
  Object.assign(m, { activo: 0, sustituido_por: m.numero });
  assert.ok(revisar(malo, []).errores.length >= 1);
  m.sustituido_por = 99999;
  assert.ok(revisar(malo, []).errores.length >= 1);
  // un ciclo (a → b → a) no cuelga la publicación
  const ciclo = copia(); const [x, y] = ciclo.tramites.filter((t) => t.activo === 1).slice(0, 2);
  Object.assign(x, { activo: 0, sustituido_por: y.numero }); Object.assign(y, { activo: 0, sustituido_por: x.numero });
  assert.equal(sustitutoDe(x, ciclo.tramites), null);
  armar(ciclo);
});

test("la huella de la ficha cambia cuando cambia lo que la persona lleva impreso", () => {
  const t = fuente.tramites.find((x) => requisitosNumerados(x.requisitos).length > 2);
  assert.match(t.huella, /^[a-z0-9]{5}$/);
  assert.equal(huellaDeFicha(t), t.huella);
  assert.notEqual(huellaDeFicha({ ...t, costo: t.costo + " (nuevo)" }), t.huella);
  assert.notEqual(huellaDeFicha({ ...t, requisitos: t.requisitos + "\n99. Otro" }), t.huella);
  assert.equal(new Set(fuente.tramites.map((x) => x.huella)).size, fuente.tramites.length);
});

test("PDF en letra grande y de carpeta: se generan para todos los trámites y son PDF bien formados", () => {
  const opciones = { institucion: "H. Ayuntamiento de Acapulco de Juárez", version: "prueba", folio: "20260101-AAAA", fecha: "01/01/2026 09:00" };
  const paginas = (bytes) => (new TextDecoder("latin1").decode(bytes).match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  for (const t of fuente.tramites) {
    for (const grande of [false, true]) {
      const bytes = generarFichas([{ tramite: t, nombres: {}, costoBreve: "" }], { ...opciones, grande });
      assert.equal(new TextDecoder("latin1").decode(bytes.slice(0, 5)), "%PDF-", `trámite ${t.numero}`);
      assert.ok(paginas(bytes) >= 1 && paginas(bytes) <= 12, `trámite ${t.numero}: ${paginas(bytes)} hojas`);
    }
  }
  const seis = fuente.tramites.slice(0, 6).map((tramite) => ({ tramite, nombres: {}, costoBreve: "Sin costo" }));
  const carpeta = generarFichas(seis, { ...opciones, portada: true, codigo: "C-1-2-3-4-5-6", qr: { url: "https://ejemplo.gob.mx/#/ciudadano?c=1-2-3-4-5-6", modulos: [[true, false, true], [false, true, false], [true, false, true]] } });
  assert.ok(paginas(carpeta) >= 7, "la carpeta lleva portada y una hoja por trámite al menos");
  assert.ok(new TextDecoder("latin1").decode(carpeta).includes("C-1-2-3-4-5-6"));
  // con casillas marcadas (ventanilla) también
  const t = fuente.tramites.find((x) => requisitosNumerados(x.requisitos).length > 3);
  assert.ok(generarFichas([{ tramite: t, marcados: new Set([0, 2]), quien: "Ana · Módulo 3", nombres: {}, costoBreve: "" }], { ...opciones, grande: true }).length > 2000);
});

test("buscar y reemplazar: solo cambia el tramo encontrado y respeta las opciones", () => {
  assert.deepEqual(reemplazar("Identificación oficial y IDENTIFICACION", "identificacion", "INE"), { texto: "INE oficial y INE", veces: 2 });
  assert.equal(reemplazar("Identificación", "identificacion", "INE", { acentos: true }).veces, 0);
  assert.equal(reemplazar("ABC abc", "abc", "x", { mayusculas: true }).texto, "ABC x");
  assert.equal(reemplazar("Av. Costera y Avenida", "Av", "Avenida", { palabraCompleta: true }).texto, "Avenida. Costera y Avenida");
  assert.equal(reemplazar("fotocopia y copia", "copia", "X", { palabraCompleta: true }).texto, "fotocopia y X");
  assert.equal(reemplazar("$ 1,200.00 (pesos)", "$ 1,200.00", "$ 1,350.00").texto, "$ 1,350.00 (pesos)");
  assert.equal(reemplazar("Café y café", "cafe", "té").texto, "té y té");
  assert.equal(reemplazar("aaa", "aa", "b").texto, "ba");
  for (const vacio of ["", "   ", null, undefined]) assert.equal(reemplazar("texto", vacio, "y").veces, 0);
  assert.deepEqual(tramos("a.b.a", "a"), [[0, 1], [4, 5]]);
  // aplicar dos veces el mismo reemplazo no duplica nada
  const una = reemplazar("identificación oficial", "oficial", "oficial vigente").texto;
  assert.equal(una, "identificación oficial vigente");
  assert.equal(reemplazar(una, "oficial", "oficial vigente").veces, 0);
  // signos de expresiones regulares se buscan tal cual
  assert.equal(reemplazar("costo (UMA) x 1.5 [aprox.]", "(UMA)", "UMA").texto, "costo UMA x 1.5 [aprox.]");
  assert.equal(reemplazar("a.c", "a.c", "x").veces, 1);
  assert.equal(reemplazar("abc", "a.c", "x").veces, 0);
});

test("buscar y reemplazar en el catálogo: vista previa exacta, sin tocar identificadores", () => {
  const hallazgos = buscarEnCatalogo(tablas, "9:00", "8:30");
  assert.ok(hallazgos.length > 5);
  for (const h of hallazgos) {
    assert.notEqual(h.antes.trim(), h.despues);
    assert.ok(!["id", "numero", "area_id", "activo", "sustituido_por"].includes(h.campo));
    assert.equal(h.despues, reemplazar(h.antes, "9:00", "8:30").texto.trim());
    for (const [a, b] of h.tramos) assert.equal(h.antes.slice(a, b), "9:00");
  }
  assert.ok(hallazgos.filter((h) => h.tabla === "areas").every((h) => h.enArea && h.afecta >= 0));
  assert.equal(hallazgos.findIndex((h) => h.tabla === "tramites") === -1 || hallazgos.findIndex((h) => h.tabla === "tramites") > hallazgos.findLastIndex((h) => h.tabla === "areas"), true, "las áreas van primero");
  const grupos = agruparCambios(hallazgos);
  assert.equal(grupos.reduce((s, g) => s + Object.keys(g.cambios).length, 0), hallazgos.length);
  assert.equal(buscarEnCatalogo(tablas, "9:00", "8:30", { columnas: ["tramites.costo"] }).length, 0);
  assert.equal(buscarEnCatalogo(tablas, "zzzz-no-existe", "x").length, 0);
  // aplicar los cambios y volver a buscar no encuentra nada más
  const c = copia();
  for (const g of grupos) Object.assign(c[g.tabla].find((f) => Number(f.id) === g.id), g.cambios);
  assert.equal(buscarEnCatalogo(c, "9:00", "8:30").length, 0);
  assert.equal(revisar(c, []).errores.length, 0);
});
