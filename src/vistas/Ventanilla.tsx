// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Ventanilla: mesa de atención del personal, con buscador, asistente y ficha del trámite. Sin cuentas ni
 * chat interno: todo se contesta en el equipo. Atajos de teclado (propuesta 21), frecuentes (22),
 * favoritos (23), historial del día (24), filtros (25), «¿Quisiste decir…?» (26), lista marcable (27),
 * QR para la persona (28), dictado (29) y reporte de dato incorrecto (39).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Ficha, Hoja, Pictograma } from "../componentes/Ficha";
import { Icono } from "../componentes/Iconos";
import { Cargando, Encabezado, Novedad, PieInstitucional, useEntradaInstalar, type EnlaceMenu } from "../componentes/Marco";
import { AvisoDeEmergencia, BotonLetraGrande, Compartir, Dialogo, Explorador, Microfono, Opciones, OpcionesConIcono, PasosDeGuia, useReporte } from "../componentes/Piezas";
import { TurnoDeAtencion, type Turno } from "../componentes/Turno";
import type { AreaRespuesta, Guia, Opcion, Respuesta, Tramite } from "../modelos/tipos";
import { useSinLeer } from "../chat/aviso";
import { useDatos } from "../servicios/datos";
import { marcarDesdeVentanilla, olvidarVentanilla, useFavoritos, useHistorial, useLetraGrande } from "../servicios/local";
import { crearPdfDeFicha, motor } from "../servicios/motor";
import { conTrato, elegir, llenar, momentoDelDia } from "../servicios/trato";
import { entregarArchivo } from "../utiles/formato";
import { pictogramasDe } from "../../motor/requisitos.js";
import { HOJAS, enlaceSeguro, partirNombre, requisitosNumerados, useHojas } from "../utiles/texto";

type Panel =
  | { tipo: "vacio" }
  | { tipo: "tramite"; tramite: Tramite }
  | { tipo: "guia"; guia: Guia }
  | { tipo: "area"; area: AreaRespuesta }
  | { tipo: "aviso"; aviso: NonNullable<Respuesta["aviso"]>; opciones: Opcion[] };
const CODIGO = /^\d{1,4}[-\s]?[A-Za-z0-9]{2,4}(?:[-\s]?[A-Za-z0-9]{1,8})?[-\s]?[A-Za-z0-9]{2}$/;
/** Código de «Mi carpeta» que la persona trae en su PDF o en su celular: C-158-11-86. */
const CARPETA = /^c[-\s]?(\d{1,4}(?:[-\s]\d{1,4}){0,5})$/i;
const RESPUESTA_VACIA: Respuesta = { tipo: "opciones", texto: "", aviso: null, guia: null, tramite: null, opciones: [], relacionados: [], sugerencias: [], consulta_id: null, contexto_tramite_id: null, aspectos: [], area: null };
const ATAJOS: [string, string][] = [
  ["/  o  Ctrl + K", "Ir al buscador"], ["Esc", "Nueva atención (limpia todo)"], ["Alt + I", "Imprimir la ficha"],
  ["Alt + F", "Media hoja con lo que le falta"], ["Alt + D", "Descargar la ficha en PDF"], ["Alt + E", "Marcar o quitar de favoritos"],
  ["Alt + Q", "Código QR para la persona"], ["Alt + 1 … 8", "Abrir un trámite frecuente"], ["?", "Ver esta ayuda"],
];

interface Equipo { nombre: string; modulo: string }
const leerEquipo = (): Equipo => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem("ac-equipo") ?? "null");
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const e = v as Record<string, unknown>;
      return { nombre: typeof e.nombre === "string" ? e.nombre.slice(0, 80) : "", modulo: typeof e.modulo === "string" ? e.modulo.slice(0, 40) : "" };
    }
  } catch { /* dato dañado: se empieza en blanco */ }
  return { nombre: "", modulo: "" };
};

export function Ventanilla() {
  const datos = useDatos();
  const { salud, contenido, revision } = datos;
  // De vuelta en la ventanilla: la Vista para el ciudadano ya no necesita su botón de regreso (se vuelve
  // a marcar al abrirla desde el menú «Más»).
  useEffect(() => { olvidarVentanilla(); }, []);
  const [texto, setTexto] = useState("");
  const [sugerencias, setSugerencias] = useState<{ lista: Opcion[]; nota: string } | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [verInicio, setVerInicio] = useState(true);
  const [panel, setPanel] = useState<Panel>({ tipo: "vacio" });
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const [contexto, setContexto] = useState<number | null>(null);
  // Cuando se abre un trámite que era requisito de otro, se guarda de dónde se venía (con sus casillas).
  const [regreso, setRegreso] = useState<{ tramite: Tramite; marcados: number[] } | null>(null);
  const [grande, setGrande] = useLetraGrande();
  const [hoja, setHoja] = useState(false);
  const [aviso, setAviso] = useState("");
  const [ayuda, setAyuda] = useState(false);
  const [compartir, setCompartir] = useState<Tramite | null>(null);
  const [equipo, setEquipo] = useState<Equipo>(leerEquipo);
  const [editandoEquipo, setEditandoEquipo] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const consecutivo = useRef(0);
  const favoritos = useFavoritos();
  const historial = useHistorial();
  const anotarHistorial = historial.anotar;
  const reporte = useReporte();
  const textos = contenido?.textos ?? {};
  const tramite = panel.tipo === "tramite" ? panel.tramite : null;

  const listas = useHojas(HOJAS.ventanilla, "pagina-ventanilla", "Ventanilla — Atención Ciudadana");

  // ---------------------------------------------------------------- ficha
  const mostrarTramite = useCallback((t: Tramite, yaMarcados?: number[], desde?: { tramite: Tramite; marcados: number[] }) => {
    setRegreso(desde ?? null);
    setPanel({ tipo: "tramite", tramite: t });
    setMarcados(new Set(yaMarcados ?? []));
    setContexto(t.id);
    setAviso("");
    anotarHistorial({ id: t.id, numero: t.numero, nombre: partirNombre(t.nombre).titulo, area: t.area });
  }, [anotarHistorial]);
  const agregarTurno = useCallback((pregunta: string, respuesta: Respuesta | null, error = "") => {
    consecutivo.current += 1;
    setTurnos((antes) => [{ clave: consecutivo.current, pregunta, respuesta, error }, ...antes]);
    setVerInicio(false);
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
  }, []);
  const abrirTramite = useCallback(async (id: number) => {
    const t = await motor.tramite(id);
    if (t) mostrarTramite(t); else agregarTurno("", null, "Ese trámite ya no está en el catálogo.");
  }, [mostrarTramite, agregarTurno]);
  const abrirGuia = useCallback(async (id: number) => {
    const g = await motor.guia(id);
    if (g) { setPanel({ tipo: "guia", guia: g }); setContexto(null); setRegreso(null); }
  }, []);
  /** Un número de trámite que ya no se publica: se avisa y, si hay uno que lo reemplaza, se abre. */
  const avisarBaja = useCallback(async (numero: number, pregunta: string): Promise<boolean> => {
    const baja = await motor.baja(numero);
    if (!baja) return false;
    const nuevo = baja.sustituto != null ? await motor.tramitePorNumero(baja.sustituto) : null;
    const texto = `El trámite ${baja.numero}${baja.nombre ? " («" + baja.nombre + "»)" : ""} ya no se ofrece con ese número.${baja.motivo ? " " + baja.motivo : ""}`
      + (nuevo ? ` Ahora es el trámite ${nuevo.numero}: se abrió su ficha.` : " Busca el trámite vigente por su nombre.");
    agregarTurno(pregunta, { ...RESPUESTA_VACIA, texto, opciones: nuevo ? [{ id: nuevo.id, numero: nuevo.numero, nombre: partirNombre(nuevo.nombre).titulo, area: nuevo.area }] : [] });
    if (nuevo) mostrarTramite(nuevo);
    return true;
  }, [agregarTurno, mostrarTramite]);
  // Si el catálogo se actualizó mientras la ficha estaba abierta, se vuelve a leer.
  useEffect(() => {
    if (!tramite || revision < 2) return;
    void motor.tramite(tramite.id).then((t) => { if (t) setPanel({ tipo: "tramite", tramite: t }); });
  }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- asistente
  const decir = useCallback(async (frase: string, rotulo?: string) => {
    const limpio = frase.trim();
    if (!limpio) return;
    setTexto("");
    setSugerencias(null);
    // El código de «Mi carpeta» (C-158-11-86): la lista de trámites que la persona juntó.
    const carpeta = CARPETA.exec(limpio);
    if (carpeta) {
      const numeros = [...new Set(carpeta[1]!.split(/[-\s]/).map(Number))];
      const lista = await Promise.all(numeros.map((n) => motor.tramitePorNumero(n)));
      const vigentes = lista.filter((x): x is Tramite => Boolean(x));
      const idos = numeros.filter((_, i) => !lista[i]);
      const texto = (vigentes.length ? `Carpeta de la persona: ${vigentes.length === 1 ? "1 trámite" : vigentes.length + " trámites"}. Elige uno para abrir su ficha.` : "Ninguno de los trámites de esa carpeta está en el catálogo.")
        + (idos.length && vigentes.length ? ` Ya no se ${idos.length === 1 ? "ofrece el" : "ofrecen los"} ${idos.join(", ")}: escribe el número para ver qué ${idos.length === 1 ? "lo" : "los"} sustituyó.` : "");
      agregarTurno(limpio.toUpperCase(), { ...RESPUESTA_VACIA, texto, opciones: vigentes.map((x) => ({ id: x.id, numero: x.numero, nombre: partirNombre(x.nombre).titulo, area: x.area })) });
      if (vigentes.length === 1) mostrarTramite(vigentes[0]!);
      campo.current?.focus();
      return;
    }
    // Un código de pre-chequeo (86-K4M9-X) abre el trámite con lo que la persona ya marcó en su celular.
    if (CODIGO.test(limpio) && /[A-Za-z]/.test(limpio)) {
      const p = await motor.leerCodigo(limpio);
      const t = p ? await motor.tramite(p.tramite_id) : null;
      if (p && t) {
        mostrarTramite(t, p.cambio ? [] : p.marcados);
        setAviso(p.cambio ? `Código ${p.codigo}: los requisitos del trámite cambiaron después de que la persona los marcó. Revísalos de nuevo.` : `Código ${p.codigo}: la persona marcó ${p.marcados.length} de ${p.total} requisitos.`);
        campo.current?.focus();
        return;
      }
      // El código es de un trámite que ya se dio de baja.
      const delCodigo = Number(/^\d{1,4}/.exec(limpio)?.[0]);
      if (!p && delCodigo && await avisarBaja(delCodigo, limpio)) { campo.current?.focus(); return; }
    }
    if (/^\d{1,4}$/.test(limpio) && await avisarBaja(Number(limpio), limpio)) { campo.current?.focus(); return; }
    try {
      const crudo = await motor.preguntar(limpio, contexto, "ventanilla");
      const r = { ...conTrato(crudo, limpio, textos, "ventanilla", salud?.tramites ?? 0), quiso_decir: crudo.quiso_decir };
      agregarTurno(rotulo ?? limpio, r);
      if (r.aviso && r.tipo === "aviso") { setPanel({ tipo: "aviso", aviso: r.aviso, opciones: r.opciones }); setContexto(null); }
      else if (r.tipo === "tramite" && r.tramite) { if (tramite?.id !== r.tramite.id) mostrarTramite(r.tramite); }
      else if (r.tipo === "guia" && r.guia) { setPanel({ tipo: "guia", guia: r.guia }); setContexto(null); setRegreso(null); }
      else if (r.tipo === "area" && r.area) { setPanel({ tipo: "area", area: r.area }); setContexto(null); setRegreso(null); }
      if (r.contexto_tramite_id == null && r.tipo !== "tramite") setContexto(null);
    } catch (falla) { agregarTurno(rotulo ?? limpio, null, falla instanceof Error ? falla.message : "Ocurrió un error."); }
    campo.current?.focus();
  }, [contexto, tramite?.id, agregarTurno, mostrarTramite, avisarBaja, textos, salud]);

  const nuevaAtencion = useCallback(() => {
    setTurnos([]); setSugerencias(null); setVerInicio(true); setTexto(""); setPanel({ tipo: "vacio" }); setMarcados(new Set()); setContexto(null); setAviso(""); setRegreso(null);
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
    campo.current?.focus();
  }, []);

  // Resultados mientras se escribe (propuesta 13): en el equipo, sin esperar a la red.
  useEffect(() => {
    const q = texto.trim();
    if (q.length < 3 || /^\d+$/.test(q) || (CODIGO.test(q) && q.includes("-"))) { setSugerencias(null); return; }
    let vigente = true;
    const espera = setTimeout(() => {
      void motor.sugerencias(q, 10).then((d) => {
        if (!vigente) return;
        setSugerencias({ lista: d.sugerencias, nota: d.sugerencias.length ? "Elige un trámite, o presiona Enter para preguntar al asistente." : "Ningún trámite coincide todavía. Presiona Enter para preguntar al asistente." });
      });
    }, 90);
    return () => { vigente = false; clearTimeout(espera); };
  }, [texto]);

  // ---------------------------------------------------------------- acciones de la ficha
  const requisitos = useMemo(() => (tramite ? requisitosNumerados(tramite.requisitos).map((linea, i) => ({ texto: linea, trae: marcados.has(i), posicion: i })) : []), [tramite, marcados]);
  const pictos = useMemo(() => (tramite ? (pictogramasDe(tramite) as string[]) : []), [tramite]);
  const alternar = (posicion: number) => setMarcados((antes) => { const s = new Set(antes); if (s.has(posicion)) s.delete(posicion); else s.add(posicion); return s; });
  const bajarPDF = useCallback(async () => {
    if (!tramite) return;
    setAviso("Preparando el PDF…");
    try {
      // El generador del PDF se descarga solo cuando se usa (propuesta 15).
      const pdf = await crearPdfDeFicha(tramite, requisitos, { nombre: equipo.nombre, modulo: equipo.modulo }, { institucion: salud?.institucion ?? "", grande });
      const como = await entregarArchivo(pdf.archivo, pdf.nombre, partirNombre(tramite.nombre).titulo);
      setAviso(como === "cancelado" ? "PDF listo (no se compartió). Folio " + pdf.folio + "." : "PDF listo. Folio " + pdf.folio + ".");
    } catch (falla) { setAviso(falla instanceof Error ? falla.message : "No se pudo preparar el PDF."); }
  }, [tramite, requisitos, equipo, salud, grande]);
  const terminarHoja = useCallback(() => setHoja(false), []);
  const alternarFavorito = useCallback(() => {
    if (tramite) favoritos.alternar({ id: tramite.id, numero: tramite.numero, nombre: partirNombre(tramite.nombre).titulo, area: tramite.area });
  }, [tramite, favoritos]);
  const frecuentes = contenido?.frecuentes.ventanilla ?? [];
  const abrirFrecuente = useCallback(async (numero: number) => {
    const t = await motor.tramitePorNumero(numero);
    if (t) mostrarTramite(t);
  }, [mostrarTramite]);

  // ---------------------------------------------------------------- atajos de teclado (propuesta 21)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
      const escribiendo = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (e.key === "Escape") { if (!escribiendo || e.target === campo.current) { e.preventDefault(); nuevaAtencion(); } return; }
      if ((e.key === "/" && !escribiendo) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); campo.current?.focus(); campo.current?.select(); return; }
      if (e.key === "?" && !escribiendo) { e.preventDefault(); setAyuda(true); return; }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const n = /^Digit([1-9])$/.exec(e.code);
      if (n) { const f = frecuentes[Number(n[1]) - 1]; if (f) { e.preventDefault(); void abrirFrecuente(f.numero); } return; }
      const acciones: Record<string, () => void> = {
        KeyI: () => { if (tramite) window.print(); },
        KeyF: () => { if (tramite && requisitos.length) setHoja(true); },
        KeyD: () => { void bajarPDF(); },
        KeyE: alternarFavorito,
        KeyQ: () => { if (tramite) setCompartir(tramite); },
        KeyB: () => { campo.current?.focus(); },
      };
      const accion = acciones[e.code];
      if (accion) { e.preventDefault(); accion(); }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [nuevaAtencion, frecuentes, abrirFrecuente, tramite, requisitos.length, bajarPDF, alternarFavorito]);

  function enviar(e: FormEvent) { e.preventDefault(); void decir(texto); }

  const rotuloDeRuta = panel.tipo === "tramite" ? `Trámite ${panel.tramite.numero ?? ""}` : panel.tipo === "guia" ? "Guía: " + panel.guia.titulo : panel.tipo === "area" ? panel.area.nombre
    : panel.tipo === "aviso" ? "Aviso" : turnos.length && !verInicio ? "Atención en curso" : "Inicio";
  const conFicha = panel.tipo !== "vacio";
  const faltan = requisitos.filter((r) => !r.trae);
  const hoy = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const esFavorito = tramite ? favoritos.es(tramite.id) : false;
  const reportar = tramite ? reporte(tramite) : "";
  const tv = textos.ventanilla ?? {};
  const valores = { momento: momentoDelDia(), asistente: textos.asistente ?? "", total: salud?.tramites ?? 0 };
  const entradaInstalar = useEntradaInstalar();
  const sinLeer = useSinLeer();
  const enlaces: EnlaceMenu[] = [
    ...(entradaInstalar ? [entradaInstalar] : []),
    { a: "/chat", texto: "Chat interno" + (sinLeer ? ` (${sinLeer})` : ""), icono: "correo" },
    { a: "/ciudadano", texto: "Vista para el ciudadano", icono: "personas", accion: marcarDesdeVentanilla },
    { texto: "Atajos de teclado", icono: "teclado", accion: () => setAyuda(true) },
    { texto: "Datos de este módulo", icono: "documento", accion: () => setEditandoEquipo(true) },
    { a: "/privacidad", texto: "Aviso de privacidad", icono: "documento" },
    { a: "/cambios", texto: "Cambios del catálogo", icono: "historial" },
    { a: "/estado", texto: "Estado de la página", icono: "aviso" },
  ];

  if (!listas) return null;
  return (
    <>
      <a className="saltar" href="#/ventanilla" onClick={(e) => { e.preventDefault(); campo.current?.focus(); }}>Ir al buscador</a>
      <Encabezado sistema="Atención Ciudadana" inicio="/ventanilla" ventanilla enlaces={enlaces}
        extra={<>{equipo.modulo || equipo.nombre ? <span className="barra-sesion" title="Datos de este módulo (se imprimen en el PDF)">{[equipo.nombre, equipo.modulo].filter(Boolean).join(" · ")}</span> : null}
          <Link className="barra-volver barra-chat" to={tramite?.numero ? "/chat?ficha=" + tramite.numero : "/chat"} title={tramite?.numero ? "Abrir el chat interno con la ficha de este trámite lista para enviar" : "Chat interno del personal"}>
            <Icono nombre="correo" tam={18} /><span>Chat</span>{sinLeer ? <b className="chat-cuenta-barra">{sinLeer}</b> : null}</Link></>} />
      <nav className="ruta" aria-label="Ubicación de lo que se muestra"><span>Ventanilla</span><span>{rotuloDeRuta}</span></nav>
      <Novedad />

      {!datos.listo ? <Cargando /> : (
        <main id="mesa" className={"mesa" + (conFicha ? " con-ficha" : "")} aria-label="Mesa de atención">
          <section className="lado" aria-label="Buscador">
            <div className="buscador">
              <form autoComplete="off" role="search" onSubmit={enviar}>
                <label className="solo-lectores" htmlFor="mensaje">Qué necesita la persona</label>
                <input className="campo" id="mensaje" ref={campo} type="search" enterKeyHint="search" maxLength={300} placeholder="¿Qué necesita?" aria-describedby="ayuda-buscador" autoFocus
                  value={texto} onChange={(e) => setTexto(e.target.value)} />
                <Microfono chico alOir={setTexto} alTerminar={(f) => void decir(f)} />
                <button className="boton" type="submit">Buscar</button>
              </form>
              <div className="buscador-barra">
                <button className="boton boton-claro boton-chico" type="button" title="Limpia la búsqueda, la ficha y las casillas (tecla Esc)" onClick={nuevaAtencion}><Icono nombre="nuevo" tam={16} />Nueva atención</button>
                <button className="boton boton-claro boton-chico" type="button" aria-pressed={verInicio} onClick={() => setVerInicio(!verInicio)}>Inicio y catálogo</button>
                <button className="boton boton-claro boton-chico atajos-teclado" type="button" onClick={() => setAyuda(true)} title="Atajos de teclado (?)"><Icono nombre="teclado" tam={16} /><span className="solo-lectores">Atajos de teclado</span></button>
                <span className="solo-lectores" id="ayuda-buscador">Escribe y elige un resultado, o presiona Enter para preguntar al asistente. Esc inicia una nueva atención.</span>
              </div>
            </div>
            <div className="cuerpo" ref={cuerpo}>
              {sugerencias ? (
                <div id="resultados"><p className="pista">{sugerencias.nota}</p>{sugerencias.lista.length ? <OpcionesConIcono lista={sugerencias.lista} actual={contexto} alElegir={(id) => { setTexto(""); void abrirTramite(id); }} /> : null}</div>
              ) : null}
              <div id="atencion" aria-live="polite" hidden={Boolean(sugerencias) || verInicio || !turnos.length}>
                {turnos.map((t) => (
                  <div key={t.clave}>
                    <TurnoDeAtencion turno={t} actual={contexto} alElegir={(id) => void abrirTramite(id)} alAbrirGuia={(id) => void abrirGuia(id)} alDecir={(frase) => void decir(frase)} />
                    {t.respuesta && (t.respuesta as Respuesta & { quiso_decir?: string[] }).quiso_decir?.length ? (
                      <div className="quiso-decir"><p className="titulo-menor">{elegir(tv.quiso_decir, true) || "¿Quisiste decir…?"}</p>
                        <div className="atajos">{(t.respuesta as Respuesta & { quiso_decir: string[] }).quiso_decir.map((f) => <button key={f} className="atajo" type="button" onClick={() => void decir(f)}>{f}</button>)}</div></div>
                    ) : null}
                  </div>
                ))}
              </div>
              <div id="inicio" hidden={Boolean(sugerencias) || (!verInicio && turnos.length > 0)}>
                {frecuentes.length ? (
                  <>
                    <h2 className="rotulo">Frecuentes <small>Alt + 1 … {Math.min(9, frecuentes.length)}</small></h2>
                    <ul className="frecuentes">
                      {frecuentes.map((f, i) => (
                        <li key={f.numero}><button type="button" className="frecuente" onClick={() => void abrirFrecuente(f.numero)}>
                          <span className="frecuente-numero">{f.numero}</span><span>{f.rotulo}</span>{i < 9 ? <kbd>{i + 1}</kbd> : null}</button></li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {favoritos.lista.length ? (
                  <><h2 className="rotulo"><Icono nombre="estrella" tam={16} clase="icono-estrella" />Favoritos de este equipo</h2>
                    <OpcionesConIcono lista={favoritos.lista} actual={contexto} alElegir={(id) => void abrirTramite(id)} /></>
                ) : null}
                {historial.lista.length ? (
                  <><h2 className="rotulo"><Icono nombre="historial" tam={16} />Consultados hoy <button type="button" className="enlace-boton" onClick={historial.borrar}>Borrar</button></h2>
                    <OpcionesConIcono lista={historial.lista} actual={contexto} alElegir={(id) => void abrirTramite(id)}
                      extra={(t) => <span className="historial-hora"> · {historial.lista.find((h) => h.id === t.id)?.hora}</span>} /></>
                ) : null}
                {salud?.guias.length ? (
                  <>
                    <h2 className="rotulo">Guías por situación</h2>
                    <ul className="lista-opciones lista-guias">
                      {salud.guias.map((g) => (
                        <li key={g.id}><button className="opcion opcion-guia" type="button" onClick={() => void abrirGuia(g.id)}>
                          <span className="opcion-numero">Guía</span><span className="opcion-nombre">{g.titulo}</span><span className="opcion-area">{g.pasos} pasos</span></button></li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <h2 className="rotulo">Catálogo completo <small>{salud?.tramites} trámites</small></h2>
                <Explorador actual={contexto} alElegir={(id) => void abrirTramite(id)} />
              </div>
            </div>
          </section>

          <div className="ficha-marco" id="ficha-marco">
            <button className="volver" type="button" onClick={() => { setPanel({ tipo: "vacio" }); setContexto(null); setRegreso(null); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 12H5.5M11.5 5.5 5 12l6.5 6.5" /></svg><span>Volver a la búsqueda</span>
            </button>
            <div id="ficha-lugar">
              {panel.tipo === "vacio" ? (
                <div className="ficha-vacia">
                  <h1>{llenar(elegir(tv.portada_titulo, true) || "¿Qué necesita la persona?", valores)}</h1>
                  <p>{llenar(elegir(tv.portada_texto, true), valores)}</p>
                  <ul>
                    <li>La ficha trae requisitos, costo, horario y domicilio del área.</li>
                    <li>Puedes marcar los requisitos que la persona ya trae e imprimir lo que le falta.</li>
                    <li>Sobre el trámite abierto puedes preguntar: «¿cuánto cuesta?», «¿dónde es?», «¿cuánto tarda?».</li>
                    <li>Si conoces el número del trámite, escríbelo: por ejemplo, 86.</li>
                    <li>Si la persona trae un código de pre-chequeo (como 158-AC-7K), escríbelo en el buscador.</li>
                    <li>Al terminar con cada persona, «Nueva atención» o la tecla <kbd>Esc</kbd>. Pulsa <kbd>?</kbd> para ver todos los atajos.</li>
                  </ul>
                </div>
              ) : panel.tipo === "tramite" ? (
                <Ficha tramite={panel.tramite} salud={salud} marcados={marcados} alMarcar={alternar}
                  alAbrirTramite={(otro) => mostrarTramite(otro, undefined, { tramite: panel.tramite, marcados: [...marcados] })}
                  volver={regreso ? { nombre: partirNombre(regreso.tramite.nombre).titulo, accion: () => mostrarTramite(regreso.tramite, regreso.marcados) } : undefined} marca={
                  <button className={"boton boton-claro boton-estrella" + (esFavorito ? " activo" : "")} type="button" aria-pressed={esFavorito} title={(esFavorito ? "Quitar de" : "Agregar a") + " favoritos de este equipo (Alt + E)"} onClick={alternarFavorito}>
                    <Icono nombre="estrella" tam={20} /><span className="solo-lectores">{esFavorito ? "Quitar de favoritos" : "Agregar a favoritos"}</span></button>
                } acciones={
                  <>
                    <button className="boton" type="button" onClick={() => window.print()} title="Alt + I"><Icono nombre="imprimir" tam={18} />Imprimir ficha</button>
                    {requisitos.length ? <button className="boton boton-claro" type="button" title="Media hoja con lo que la persona todavía debe traer (Alt + F)" onClick={() => setHoja(true)}><Icono nombre="lista" tam={18} />Lo que le falta</button> : null}
                    <button className="boton boton-claro" type="button" title="PDF de esta ficha con los requisitos como estén marcados (Alt + D)" onClick={() => void bajarPDF()}><Icono nombre="pdf" tam={18} />Descargar PDF</button>
                    <BotonLetraGrande grande={grande} alCambiar={setGrande} />
                    <button className="boton boton-claro" type="button" title="Código QR para que la persona se lleve la ficha en su celular (Alt + Q)" onClick={() => setCompartir(panel.tramite)}><Icono nombre="compartir" tam={18} />QR para la persona</button>
                    {reportar ? <a className="boton boton-claro" href={reportar} title="Abre un correo ya redactado para el responsable del catálogo"><Icono nombre="correo" tam={18} />Reportar un dato</a> : null}
                    <span className="aviso-copiado" role="status">{aviso}</span>
                  </>
                } />
              ) : panel.tipo === "guia" ? (
                <article className="ficha">
                  <div className="ficha-cabecera">
                    <div className="ficha-placa ficha-placa-texto"><span>Guía</span><strong>{panel.guia.pasos.length}</strong><span>{panel.guia.pasos.length === 1 ? "paso" : "pasos"}</span></div>
                    <div className="ficha-titulo"><h1 className={panel.guia.titulo.length > 32 ? "titulo-medio" : undefined}>{panel.guia.titulo}</h1>
                      {panel.guia.descripcion ? <p className="ficha-area"><span>{panel.guia.descripcion}</span></p> : null}</div>
                  </div>
                  <div className="ficha-acciones"><button className="boton" type="button" onClick={() => window.print()}><Icono nombre="imprimir" tam={18} />Imprimir guía</button></div>
                  <div className="guia-cuerpo"><PasosDeGuia guia={panel.guia} alElegir={(id) => void abrirTramite(id)} /></div>
                </article>
              ) : panel.tipo === "area" ? (
                <article className="ficha">
                  <div className="ficha-cabecera"><div className="ficha-titulo"><span className="ficha-numero">Dependencia</span>
                    <h1 className={panel.area.nombre.length > 70 ? "titulo-largo" : panel.area.nombre.length > 32 ? "titulo-medio" : undefined}>{panel.area.nombre}</h1>
                    {panel.area.secretaria && panel.area.secretaria !== panel.area.nombre ? <p className="ficha-area"><span>{panel.area.secretaria}</span></p> : null}</div></div>
                  <section className="ficha-seccion"><h2>Dónde y cuándo</h2><div className="ficha-contenido">
                    {panel.area.areas.map((a, i) => (
                      <div key={a.id ?? i} className="area-bloque">
                        {panel.area.areas.length > 1 ? <h3>{a.area} ({a.total})</h3> : null}
                        <dl className="datos-clave">
                          <div><dt>Domicilio</dt><dd>{a.domicilio || "Sin dato en el catálogo"}</dd></div>
                          <div><dt>Horario</dt><dd>{a.horario || "Sin dato en el catálogo"}</dd></div>
                          {a.telefono ? <div><dt>Teléfono</dt><dd>{a.telefono}</dd></div> : null}
                          {a.correo ? <div><dt>Correo</dt><dd><a href={"mailto:" + a.correo}>{a.correo}</a></dd></div> : null}
                        </dl>
                        {enlaceSeguro(a.mapa) ? <p className="ver-mapa"><a href={enlaceSeguro(a.mapa)} target="_blank" rel="noopener noreferrer">Ver la ubicación en el mapa</a></p> : null}
                      </div>
                    ))}
                  </div></section>
                  <section className="ficha-seccion"><h2>Trámites<small>{panel.area.tramites.length} en el catálogo</small></h2>
                    <div className="ficha-contenido"><Opciones lista={panel.area.tramites} alElegir={(id) => void abrirTramite(id)} /></div></section>
                </article>
              ) : (
                <article className="ficha ficha-aviso">
                  <AvisoDeEmergencia aviso={panel.aviso} />
                  {panel.opciones.length ? <section className="ficha-seccion"><h2>Áreas que atienden</h2><div className="ficha-contenido"><Opciones lista={panel.opciones} alElegir={(id) => void abrirTramite(id)} /></div></section> : null}
                </article>
              )}
            </div>
          </div>
        </main>
      )}
      {datos.listo ? <PieInstitucional vista="ventanilla" /> : null}

      <Dialogo abierto={ayuda} alCerrar={() => setAyuda(false)} titulo="Atajos de teclado" clase="dialogo-atajos">
        <dl className="lista-atajos">{ATAJOS.map(([k, v]) => <div key={k}><dt>{k.split(/\s+/).map((p, i) => (p === "+" || p === "o" || p === "…" ? <span key={i}> {p} </span> : <kbd key={i}>{p}</kbd>))}</dt><dd>{v}</dd></div>)}</dl>
        {frecuentes.length ? <p className="nota-atajos">Frecuentes: {frecuentes.slice(0, 9).map((f, i) => `Alt + ${i + 1} = ${f.rotulo}`).join(" · ")}</p> : null}
      </Dialogo>
      <Dialogo abierto={editandoEquipo} alCerrar={() => setEditandoEquipo(false)} titulo="Datos de este módulo">
        <form className="forma-equipo" onSubmit={(e) => { e.preventDefault(); try { localStorage.setItem("ac-equipo", JSON.stringify(equipo)); } catch { /* sin almacenamiento */ } setEditandoEquipo(false); }}>
          <p>Se imprimen en la ficha en PDF como «Revisado por». Se guardan solo en este equipo.</p>
          <label><span>Nombre de quien atiende</span><input className="campo" value={equipo.nombre} maxLength={80} onChange={(e) => setEquipo({ ...equipo, nombre: e.target.value })} /></label>
          <label><span>Módulo o ventanilla</span><input className="campo" value={equipo.modulo} maxLength={80} placeholder="Por ejemplo: Módulo 3, Palacio Municipal" onChange={(e) => setEquipo({ ...equipo, modulo: e.target.value })} /></label>
          <p className="dialogo-acciones"><button className="boton" type="submit">Guardar</button></p>
        </form>
      </Dialogo>
      {compartir ? <Compartir tramite={compartir} alCerrar={() => setCompartir(null)} /> : null}

      {hoja && tramite ? (
        <Hoja clase="hoja-falta" alTerminar={terminarHoja}>
          <header className="hoja-cabecera">
            <div><strong>{salud?.institucion ?? ""}</strong><span>Atención Ciudadana · {hoy}</span></div>
            <div className="hoja-placa"><span>Trámite</span><strong>{tramite.numero ?? ""}</strong></div>
          </header>
          <h1>{partirNombre(tramite.nombre).titulo}</h1>
          {!faltan.length ? <p className="hoja-listo">Ya trae todos los requisitos de la lista ({requisitos.length}).</p> : (
            <>
              <h2>Le falta traer <span>{faltan.length} de {requisitos.length}</span></h2>
              <ul className="hoja-faltan con-pictos">{faltan.map((r) => <li key={r.texto}><span className="hoja-picto"><Pictograma tipo={pictos[r.posicion] ?? "documento"} tam={22} /></span><span>{r.texto.replace(/^\d+\.\s*/, "")}</span></li>)}</ul>
              {faltan.length < requisitos.length ? <p className="hoja-trae"><strong>Ya trae:</strong> {requisitos.filter((r) => r.trae).map((r) => r.texto.replace(/^\d+\.\s*/, "")).join("; ")}</p> : null}
            </>
          )}
          <div className="hoja-pie-datos"><dl>
            {tramite.costo ? <div><dt>Costo</dt><dd>{tramite.costo}</dd></div> : null}
            <div><dt>Dónde</dt><dd>{tramite.area}{tramite.domicilio ? <><br />{tramite.domicilio}</> : null}</dd></div>
            {tramite.horario ? <div><dt>Horario</dt><dd>{tramite.horario}</dd></div> : null}
            {tramite.telefono ? <div><dt>Teléfono</dt><dd>{tramite.telefono}</dd></div> : null}
            {tramite.tiempo_respuesta ? <div><dt>Tiempo de respuesta</dt><dd>{tramite.tiempo_respuesta}</dd></div> : null}
          </dl></div>
          <p className="hoja-nota">{salud?.costos.nota && /\$|UMA/.test(tramite.costo ?? "") ? salud.costos.nota + " " : ""}Confirme costos y requisitos en el área responsable.</p>
        </Hoja>
      ) : null}
    </>
  );
}
