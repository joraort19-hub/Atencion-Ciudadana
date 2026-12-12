// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * El catálogo ya cargado en la página: hace lo que en la versión 2.1 hacía la API
 * (servicios/catalogo.ts y servicios/ficha.ts), pero dentro del navegador y sin servidor.
 *
 * La lógica del buscador y del asistente (asistente.js) y la ficha en PDF (fichaPdf.js) se conservan
 * idénticas a la 2.1: pruebas/motor.test.mjs las compara contra miles de respuestas reales.
 */
import { Asistente, normalizar, sinAcentos } from "./asistente.js";

const enUnRenglon = (texto) => String(texto ?? "").split(/\s+/).filter(Boolean).join(" ");
const numerosDe = (texto) => (String(texto ?? "").match(/\d+/g) ?? []).map(Number);
const requisitosNumerados = (texto) => String(texto ?? "").split("\n").map((l) => l.trim()).filter((l) => /^\d+\.\s/.test(l));

function pesos(texto) {
  const n = Number(texto);
  return Number.isFinite(n) ? n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : texto;
}
function notaDeCostos(c) {
  if (!c.ejercicio) return "";
  let texto = `Montos del ejercicio fiscal ${c.ejercicio}`;
  if (c.uma) texto += ` (1 UMA = $${pesos(c.uma)})`;
  texto += ".";
  if (c.vencido) texto += ` Pueden haber cambiado en ${c.anio_actual}: confirme el costo vigente en el área.`;
  return texto;
}

/** Clase de costo para el filtro: gratuito, con pago o por confirmar. */
export function claseDeCosto(costo) {
  const c = sinAcentos(String(costo ?? "")).toLowerCase().trim();
  if (!c || /^no aplica/.test(c)) return "consultar";
  if (/^(sin costo|gratuito|gratis|no tiene costo|no genera costo)/.test(c)) return "gratuito";
  if (/\$|uma|peso|\d/.test(c)) return "pago";
  return "consultar";
}

// ------------------------------------------------------------------------------------- código de pre-chequeo
// La persona marca en su celular lo que ya tiene y recibe un código para la ventanilla. En la 2.1 el
// código se guardaba en la base; aquí el propio código lleva el trámite y las casillas marcadas:
// «86-K4M9-X». No hay servidor que lo guarde, así que no caduca ni sale del equipo de la persona.
const ALFABETO = "ACDEFGHJKMNPQRTUVWXY34679"; // letras y números que no se confunden al dictarlos
const BASE = ALFABETO.length;
function huella(texto) {
  let h = 2166136261;
  for (const letra of requisitosNumerados(texto).join("\n")) { h ^= letra.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function enLetras(n, cifras) {
  let s = "";
  for (let i = 0; i < cifras; i++) { s = ALFABETO[n % BASE] + s; n = Math.floor(n / BASE); }
  return s;
}
const cifrasPara = (total) => Math.max(2, Math.ceil(total / 4.6));
/** Letra de verificación del código: detecta un error al escribirlo (no depende de los requisitos). */
function verificacion(numero, cuerpo) {
  let h = 7;
  for (const letra of String(numero) + "|" + cuerpo) h = (h * 31 + letra.charCodeAt(0)) % 1000003;
  return ALFABETO[h % BASE];
}
/** Arma el código. `marcados` son las posiciones (desde 0) de los requisitos que la persona tiene.
    Forma: número-casillas-VR, donde V verifica lo escrito y R cambia si el trámite cambia de requisitos. */
export function codigoDePrechequeo(tramite, marcados) {
  const total = requisitosNumerados(tramite.requisitos).length;
  let mascara = 0n;
  for (const i of marcados) if (i >= 0 && i < total) mascara |= 1n << BigInt(i);
  let cuerpo = "";
  let resto = mascara;
  for (let i = 0; i < cifrasPara(total); i++) { cuerpo = ALFABETO[Number(resto % BigInt(BASE))] + cuerpo; resto /= BigInt(BASE); }
  const partes = cuerpo.length > 4 ? cuerpo.slice(0, 4) + "-" + cuerpo.slice(4) : cuerpo;
  return `${tramite.numero}-${partes}-${verificacion(tramite.numero, cuerpo)}${enLetras(huella(tramite.requisitos) % BASE, 1)}`;
}
/** Lee un código. Devuelve null si no es un código válido (así una búsqueda como «86 acta» no se confunde). */
export function leerPrechequeo(crudo, porNumero) {
  const limpio = String(crudo ?? "").toUpperCase().replace(/[\s.]/g, "").replace(/-/g, "");
  const m = /^(\d{1,4})([A-Z0-9]{2,12})([A-Z0-9])([A-Z0-9])$/.exec(limpio);
  if (!m) return null;
  const t = porNumero.get(Number(m[1]));
  if (!t) return null;
  const cuerpo = m[2];
  if ([...cuerpo].some((l) => ALFABETO.indexOf(l) < 0) || verificacion(t.numero, cuerpo) !== m[3]) return null;
  const total = requisitosNumerados(t.requisitos).length;
  const codigo = `${t.numero}-${cuerpo.length > 4 ? cuerpo.slice(0, 4) + "-" + cuerpo.slice(4) : cuerpo}-${m[3]}${m[4]}`;
  const cambio = cuerpo.length !== cifrasPara(total) || enLetras(huella(t.requisitos) % BASE, 1) !== m[4];
  if (cambio) return { codigo, tramite_id: t.id, numero: t.numero, marcados: [], total, cambio: true };
  let mascara = 0n;
  for (const letra of cuerpo) mascara = mascara * BigInt(BASE) + BigInt(ALFABETO.indexOf(letra));
  const marcados = [];
  for (let i = 0; i < total; i++) if (mascara & (1n << BigInt(i))) marcados.push(i);
  return { codigo, tramite_id: t.id, numero: t.numero, marcados, total, cambio: false };
}

// ------------------------------------------------------------------------------------- «¿Quiso decir…?»
/** Distancia de edición (con transposición) acotada: deja de contar al pasar de `tope`. */
function distancia(a, b, tope) {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  const filas = [];
  for (let i = 0; i <= a.length; i++) filas.push([i]);
  for (let j = 1; j <= b.length; j++) filas[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let menor = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(filas[i - 1][j] + 1, filas[i][j - 1] + 1, filas[i - 1][j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, filas[i - 2][j - 2] + 1);
      filas[i][j] = v;
      if (v < menor) menor = v;
    }
    if (menor > tope) return tope + 1;
  }
  return filas[a.length][b.length];
}
const VACIAS = new Set("a al de del el la las los en y o para por con mi mis su sus un una que se me quiero necesito como donde cuanto".split(" "));

// ------------------------------------------------------------------------------------- catálogo
/**
 * Arma el catálogo en memoria a partir de lo que descargó la página (public/datos/catalogo.json).
 * `anio` permite fijar el año en las pruebas.
 */
export function crearCatalogo(fuente, anio = new Date().getFullYear()) {
  const tramites = fuente.tramites;
  const areas = fuente.areas;
  const porNumero = new Map(tramites.filter((t) => t.numero !== null).map((t) => [t.numero, t]));
  const resumen = (t) => ({ id: t.id, numero: t.numero, nombre: enUnRenglon(t.nombre), area: t.area });

  const guiasCompletas = new Map();
  for (const g of fuente.guias) {
    guiasCompletas.set(g.id, { id: g.id, titulo: g.titulo, descripcion: g.descripcion,
      pasos: fuente.pasos.filter((p) => p.guia_id === g.id).map((p) => ({ titulo: p.titulo, nota: p.nota,
        tramites: numerosDe(p.tramites).filter((n) => porNumero.has(n)).map((n) => resumen(porNumero.get(n))) })) });
  }
  const ajustes = fuente.ajustes ?? {};
  const base = { uma: ajustes.uma ?? "", ejercicio: ajustes.ejercicio_fiscal ?? "", anio_actual: anio, vencido: Boolean(ajustes.ejercicio_fiscal) && Number(ajustes.ejercicio_fiscal) < anio };
  const costos = { ...base, nota: notaDeCostos(base) };

  const datos = {
    tramites, sinonimos: fuente.sinonimos,
    orientaciones: fuente.orientaciones.map((o) => ({ ...o, numeros: numerosDe(o.tramites) })),
    areas_bd: areas.filter((a) => a.total > 0),
    guias: Object.fromEntries([...guiasCompletas].map(([id, g]) => [String(id), g])),
    guias_frases: fuente.guias.map((g) => ({ id: g.id, titulo: g.titulo, frases: g.frases })),
    nota_costos: costos.nota,
  };

  const secretarias = new Map();
  for (const a of areas.filter((x) => x.total > 0)) {
    let s = secretarias.get(a.secretaria);
    if (!s) secretarias.set(a.secretaria, (s = { secretaria: a.secretaria, total: 0, areas: [] }));
    s.total += a.total;
    s.areas.push({ id: a.id, area: a.nombre, domicilio: a.domicilio, horario: a.horario, correo: a.correo, telefono: a.telefono, mapa: a.mapa, total: a.total });
  }
  const glosario = fuente.glosario.map((g) => {
    const formas = [g.termino, ...String(g.variantes ?? "").split(",").map((v) => v.trim()).filter(Boolean)].map(normalizar).filter(Boolean);
    return { termino: g.termino, definicion: g.definicion, formas: [...new Set(formas)].sort((a, b) => b.length - a.length) };
  });
  const asistente = new Asistente(datos);
  const lista = tramites.map((t) => ({ ...resumen(t), secretaria: t.secretaria, presencial: String(t.presencial ?? ""), digital: String(t.digital ?? ""), costo_resumen: t.costo.slice(0, 80) }));

  // Vocabulario para «¿Quiso decir…?»: palabras de los nombres, nombres comunes, palabras clave y sinónimos.
  const vocabulario = new Map();
  const anotarPalabras = (texto, peso) => {
    for (const p of normalizar(texto).split(" ")) {
      if (p.length < 4 || VACIAS.has(p) || /^\d+$/.test(p)) continue;
      vocabulario.set(p, (vocabulario.get(p) ?? 0) + peso);
    }
  };
  for (const t of tramites) { anotarPalabras(t.nombre, 3); anotarPalabras(t.nombre_ciudadano, 3); anotarPalabras(t.palabras_clave, 2); }
  for (const s of fuente.sinonimos) { anotarPalabras(s.termino, 2); anotarPalabras(s.equivalentes, 1); }
  for (const g of fuente.guias) anotarPalabras(g.titulo, 2);
  for (const a of areas) anotarPalabras(a.nombre, 1);

  const servicio = {
    total: tramites.length,
    costos,
    porNumero,
    asistente,
    salud() {
      return { tramites: tramites.length, costos, guias: [...guiasCompletas.values()].map((g) => ({ id: g.id, titulo: g.titulo, pasos: g.pasos.length })), prechequeo: true };
    },
    lista(opciones = {}) {
      let l = lista;
      if (opciones.areaId) {
        const ids = new Set(tramites.filter((t) => t.area_id === opciones.areaId).map((t) => t.id));
        l = l.filter((t) => ids.has(t.id));
      }
      if (opciones.q && opciones.q.trim().length >= 2) {
        const orden = asistente.indice.buscar(opciones.q, 60).map((r) => r.id);
        const porId = new Map(l.map((t) => [t.id, t]));
        l = orden.map((id) => porId.get(id)).filter((t) => t !== undefined);
      }
      return { total: l.length, tramites: l.slice(0, opciones.limite ?? 500) };
    },
    /** Lista con filtros por dependencia, costo y modalidad (propuesta 25). */
    explorar({ secretaria = "", costo = "", modalidad = "", texto = "" } = {}) {
      let l = tramites;
      if (texto && texto.trim().length >= 2) {
        const orden = asistente.indice.buscar(texto, 80).map((r) => r.id);
        const porId = new Map(l.map((t) => [t.id, t]));
        l = orden.map((id) => porId.get(id)).filter(Boolean);
      }
      if (secretaria) l = l.filter((t) => t.secretaria === secretaria);
      if (costo) l = l.filter((t) => claseDeCosto(t.costo) === costo);
      if (modalidad === "presencial") l = l.filter((t) => t.presencial === "Sí");
      if (modalidad === "linea") l = l.filter((t) => t.digital === "Sí");
      return l.map((t) => ({ ...resumen(t), secretaria: t.secretaria, costo: claseDeCosto(t.costo), presencial: t.presencial === "Sí", digital: t.digital === "Sí" }));
    },
    tramite(id) { return asistente.indice.tramites.get(id) ?? null; },
    tramitePorNumero(numero) { return porNumero.get(numero) ?? null; },
    /** Un trámite que ya no se publica: { numero, nombre, sustituto, motivo } o null (para los avisos de «este trámite cambió»). */
    baja(numero) { return (fuente.bajas ?? []).find((b) => b.numero === Number(numero)) ?? null; },
    areas() { return { secretarias: [...secretarias.values()] }; },
    glosario() { return { glosario }; },
    guias() { return { guias: [...guiasCompletas.values()].map((g) => ({ id: g.id, titulo: g.titulo, pasos: g.pasos.length })) }; },
    guia(id) { return guiasCompletas.get(id) ?? null; },
    sugerencias(texto, limite = 10) { return { sugerencias: texto.trim().length >= 3 ? asistente.indice.sugerir(texto, limite) : [] }; },
    preguntar(mensaje, contexto, origen) {
      const r = asistente.responder(mensaje, contexto, origen, "", () => null);
      r.consulta_id = null;
      return r;
    },
    /** Palabras parecidas a las que no se encontraron (propuesta 26). Devuelve frases corregidas. */
    quisoDecir(texto) {
      const palabras = normalizar(texto).split(" ").filter(Boolean);
      if (!palabras.length || palabras.length > 8) return [];
      let cambio = false;
      const corregidas = palabras.map((p) => {
        if (p.length < 4 || VACIAS.has(p) || vocabulario.has(p)) return p;
        const tope = p.length >= 8 ? 2 : 1;
        let mejor = null;
        let mejorDist = tope + 1;
        let mejorPeso = 0;
        for (const [v, peso] of vocabulario) {
          if (Math.abs(v.length - p.length) > tope || v[0] !== p[0] && distancia(v.slice(0, 2), p.slice(0, 2), 1) > 1) continue;
          const d = distancia(p, v, tope);
          if (d > tope) continue;
          if (d < mejorDist || (d === mejorDist && peso > mejorPeso)) { mejor = v; mejorDist = d; mejorPeso = peso; }
        }
        if (mejor) { cambio = true; return mejor; }
        return p;
      });
      if (!cambio) return [];
      const frase = corregidas.join(" ");
      const r = asistente.responder(frase, null, "prueba", "", null);
      return r.tipo === "sin_resultado" || r.tipo === "mensaje" ? [] : [frase];
    },
    /** Ficha revisada en ventanilla: los requisitos que la persona ya trae (de servicios/ficha.ts). */
    fichaRevisada(tramiteId, requisitos, revisado) {
      const t = asistente.indice.tramites.get(tramiteId);
      if (!t) throw new Error("Ese trámite no existe.");
      const a = areas.find((x) => x.id === t.area_id) ?? {};
      const sinFormato = (texto) => sinAcentos(String(texto ?? "")).toLowerCase().replace(/[^a-z0-9]+/g, "");
      const junta = (v) => String(v ?? "").split(/\s+/).filter(Boolean).join(" ");
      const fuenteReq = sinFormato(t.requisitos);
      const lista = [];
      for (const r of (Array.isArray(requisitos) ? requisitos : []).slice(0, 80)) {
        const texto = junta(r?.texto).slice(0, 3000);
        const clave = sinFormato(texto);
        if (!clave || !fuenteReq.includes(clave)) continue;
        lista.push({ texto, trae: Boolean(r.trae), grupo: junta(r.grupo).slice(0, 120) });
      }
      const s = (v) => String(v ?? "");
      const d = new Date();
      const dos = (n) => String(n).padStart(2, "0");
      return {
        tipo: "ficha", tramite_id: Number(t.id), numero: t.numero, nombre: junta(t.nombre), area: junta(a.nombre), secretaria: junta(a.secretaria),
        requisitos: lista, trae: lista.filter((r) => r.trae).length, total: lista.length,
        costo: s(t.costo).slice(0, 1500), tiempo: junta(t.tiempo_respuesta).slice(0, 300), vigencia: junta(t.vigencia).slice(0, 300),
        domicilio: s(a.domicilio).slice(0, 400), horario: junta(a.horario).slice(0, 300), telefono: junta(a.telefono).slice(0, 200),
        correo: junta(a.correo).slice(0, 200), en_linea: junta(t.enlace).slice(0, 400), informacion: s(t.informacion).slice(0, 1500),
        revisado: { nombre: s(revisado?.nombre).slice(0, 80), modulo: s(revisado?.modulo).slice(0, 80), equipo: s(revisado?.equipo).slice(0, 80) },
        fecha: `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`,
      };
    },
    codigo(tramiteId, marcados) {
      const t = asistente.indice.tramites.get(tramiteId);
      if (!t) throw new Error("Ese trámite no existe.");
      const total = requisitosNumerados(t.requisitos).length;
      return { codigo: codigoDePrechequeo(t, marcados), total, faltan: total - new Set(marcados).size };
    },
    leerCodigo(crudo) { return leerPrechequeo(crudo, porNumero); },
  };
  return servicio;
}

export { normalizar, sinAcentos, requisitosNumerados };
