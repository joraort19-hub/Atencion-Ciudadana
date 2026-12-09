// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Vista ciudadana: conversación con el asistente de trámites. No pide cuenta ni datos personales y todo
 * se contesta dentro del equipo. Portada de bienvenida (propuesta 1), asistente con rostro (2), tarjetas
 * con iconos (3, 4), burbujas suaves (5), «¿Quiso decir…?» (26), requisitos marcables con código (27),
 * llevarse el trámite en el celular (28), dictado por voz (29) y modo quiosco (30).
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Ficha } from "../componentes/Ficha";
import { useGlosador } from "../componentes/Glosario";
import { Icono, categoriaDe } from "../componentes/Iconos";
import { BotonInstalar, Cargando, Encabezado, Novedad, PieInstitucional, useEntradaInstalar, type EnlaceMenu } from "../componentes/Marco";
import { Atajos, AvisoDeEmergencia, BotonEscuchar, BotonPdf, Compartir, Dialogo, Explorador, Microfono, OpcionesConIcono, PasosDeGuia, Rostro, Visto, horaCorta, useReporte, type Gesto } from "../componentes/Piezas";
import type { Opcion, Tramite } from "../modelos/tipos";
import { useDatos } from "../servicios/datos";
import { borrarCharla, guardarCharla, leerCharla, olvidarVentanilla, useRecientes, vieneDeVentanilla } from "../servicios/local";
import { motor, type Codigo, type RespuestaMotor } from "../servicios/motor";
import { conTrato, detenerVoz, elegir, hayVoz, leerAjustesVoz, leerEnVoz, llenar, momentoDelDia, nombreAmable, respuestaPropia, textoDeFicha } from "../servicios/trato";
import { costoBreve, imprimirSolo } from "../utiles/formato";
import { HOJAS, TextoRico, enlaceSeguro, esRequisito, partirNombre, requisitosNumerados, useHojas } from "../utiles/texto";

type Parte = "requisitos" | "costo" | "donde" | "ficha";
type Contenido =
  | { de: "persona"; texto: string }
  | { de: "asistente"; texto: string; atajos?: string[]; enlace?: { texto: string; url: string } }
  | { de: "asistente"; respuesta: RespuestaMotor }
  | { de: "asistente"; parte: Parte; tramite: Tramite }
  | { de: "asistente"; tarjeta: Tramite }
  | { de: "asistente"; codigo: Codigo }
  | { de: "asistente"; oir: Tramite }
  | { de: "asistente"; escribiendo: true };
type Turno = Contenido & { clave: number; hora: number };
const TITULOS: Record<Parte, string> = { requisitos: "Requisitos", costo: "Costo", donde: "Dónde y horario", ficha: "Ficha completa" };

/** Lo que dice un turno del asistente, para leerlo en voz alta. */
function textoDeTurno(turno: Turno): string {
  if (turno.de === "persona" || "escribiendo" in turno) return "";
  if ("texto" in turno) return turno.texto + (turno.enlace ? ". " + turno.enlace.texto : "");
  if ("oir" in turno) return textoDeFicha(turno.oir, nombreAmable(turno.oir));
  if ("tarjeta" in turno) return textoDeTarjeta(turno.tarjeta);
  if ("codigo" in turno) {
    const c = turno.codigo;
    const deletreado = c.codigo.split("").filter((x) => x !== "-").join(" ");
    return `Su código de pre-chequeo es: ${deletreado}. ${c.faltan ? `Le faltan ${c.faltan} de ${c.total} requisitos.` : `Tiene los ${c.total} requisitos.`} Dígalo o muéstrelo en la ventanilla.`;
  }
  if ("parte" in turno) {
    const tr = turno.tramite;
    const nombre = nombreAmable(tr);
    if (turno.parte === "ficha") return textoDeFicha(tr, nombre);
    if (turno.parte === "costo") return `Costo de ${nombre}: ${tr.costo || "por confirmar en el área responsable"}.`;
    if (turno.parte === "donde") return [`${nombre} se tramita en ${tr.area}.`, tr.domicilio ? `Domicilio: ${tr.domicilio}.` : "", tr.horario ? `Horario: ${tr.horario}.` : "", tr.telefono ? `Teléfono: ${tr.telefono.replace(/\d{2,}/g, (g) => g.split("").join(" "))}.` : ""].filter(Boolean).join(" ");
    const lista = requisitosNumerados(tr.requisitos);
    return lista.length ? [`Requisitos de ${nombre}: son ${lista.length}.`, ...lista.map((r, i) => `Requisito ${i + 1}: ${r.replace(/^\d+\.\s*/, "")}.`)].join("\n") : `Requisitos de ${nombre}: ${tr.requisitos || "sin dato en el catálogo"}.`;
  }
  const r = turno.respuesta;
  const partes: string[] = [];
  if (r.aviso) partes.push(`${r.aviso.titulo}. ${r.aviso.texto}`);
  if (r.texto) partes.push(r.texto);
  if (r.tipo === "tramite" && r.tramite) {
    if (r.aspectos.length) r.aspectos.forEach((a) => partes.push(`${a.titulo}: ${a.texto}`));
    else partes.push(textoDeTarjeta(r.tramite));
    if (r.relacionados.length) partes.push("También puede interesarle: " + r.relacionados.slice(0, 4).map((o) => partirNombre(o.nombre).titulo).join("; ") + ".");
  } else if (r.tipo === "guia" && r.guia) {
    partes.push(r.guia.titulo + ". " + (r.guia.descripcion || ""));
    r.guia.pasos.forEach((p, i) => partes.push(`Paso ${i + 1}: ${p.titulo}. ${p.tramites.map((x) => partirNombre(x.nombre).titulo).join("; ")}.`));
  } else if (r.tipo === "area" && r.area) {
    r.area.areas.forEach((a) => partes.push([a.area + ".", a.domicilio ? `Domicilio: ${a.domicilio}.` : "", a.horario ? `Horario: ${a.horario}.` : ""].filter(Boolean).join(" ")));
  }
  if (r.opciones.length && r.tipo !== "tramite") partes.push("Opciones: " + r.opciones.slice(0, 6).map((o) => partirNombre(o.nombre).titulo).join("; ") + ".");
  return partes.join("\n");
}

/** Lo esencial de la tarjeta de un trámite, en voz alta. */
function textoDeTarjeta(tr: Tramite): string {
  const que = String(tr.facil_descripcion ?? "").trim() || breve(tr.informacion, 230);
  const cuantos = requisitosNumerados(tr.requisitos).length;
  return [`${nombreAmable(tr)}${tr.numero != null ? ", trámite número " + tr.numero : ""}.`, que,
    `Costo: ${costoBreve(tr)}.`, tr.tiempo_respuesta && tr.tiempo_respuesta.length <= 40 ? `Tiempo de respuesta: ${tr.tiempo_respuesta}.` : "",
    `Lo atiende ${tr.area}.`, cuantos ? `Pide ${cuantos === 1 ? "un requisito" : cuantos + " requisitos"}: puede pedirme la lista o escuchar la ficha completa.` : ""].filter(Boolean).join(" ");
}

/** Primera idea del texto, para no soltar un párrafo entero de entrada. */
function breve(texto: string, largo: number): string {
  const limpio = String(texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
  if (limpio.length <= largo) return limpio;
  const corte = limpio.slice(0, largo);
  const punto = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("; "));
  return punto > largo * 0.5 ? corte.slice(0, punto + 1) : corte.slice(0, corte.lastIndexOf(" ")) + "…";
}

/** Requisitos con casillas: la persona marca lo que ya tiene y obtiene un código para la ventanilla. */
function Requisitos({ tramite: t, alCodigo }: { tramite: Tramite; alCodigo(codigo: Codigo): void }) {
  const glosar = useGlosador();
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const total = requisitosNumerados(t.requisitos).length;
  const facil = String(t.facil_requisitos ?? "").trim();
  const alternar = (i: number) => setMarcados((antes) => { const s = new Set(antes); if (s.has(i)) s.delete(i); else s.add(i); return s; });
  const pedir = async () => alCodigo(await motor.codigo(t.id, [...marcados]));
  return (
    <div className="dato">
      <h4>Requisitos</h4>
      {facil ? <div className="texto-rico parte-facil en-sencillo" style={{ display: "block" }}><p className="subtitulo">En palabras sencillas</p><TextoRico texto={facil} glosar={glosar} /></div> : null}
      {!total ? <div className="texto-rico"><TextoRico texto={t.requisitos} glosar={glosar} /></div> : (
        <>
          <p className="titulo-menor">Marque lo que ya tiene</p>
          <div className="progreso" aria-hidden="true"><span style={{ width: `${(marcados.size / total) * 100}%` }} /></div>
          <p className="progreso-texto" aria-live="polite">{marcados.size === total ? "¡Ya tiene todo! Puede acudir con confianza." : `Tiene ${marcados.size} de ${total}`}</p>
          <div className="texto-rico prechequeo"><TextoRico texto={t.requisitos} casillas={{ marcados, alternar }} glosar={glosar} /></div>
          <div className="prechequeo-pie">
            <button className="boton" type="button" onClick={() => void pedir()}>Obtener mi código</button>
            <small>Dígalo o muéstrelo en la ventanilla: ahí verán qué le falta, sin volver a preguntar.</small>
          </div>
        </>
      )}
    </div>
  );
}

export function Ciudadano() {
  const listas = useHojas(HOJAS.ciudadano, "pagina-ciudadano", "Trámites y servicios — Atención Ciudadana");
  const datos = useDatos();
  const { salud, contenido, revision } = datos;
  const glosar = useGlosador();
  const reporte = useReporte();
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const [quiosco, setQuiosco] = useState(() => { try { return localStorage.getItem("ac-quiosco") === "1"; } catch { return false; } });
  const [desdeVentanilla] = useState(vieneDeVentanilla);
  // Si la persona recarga la página, encuentra su conversación donde la dejó (no en modo quiosco).
  const [guardada] = useState(() => (quiosco ? null : leerCharla<Turno>()));
  const [turnos, setTurnos] = useState<Turno[]>(() => guardada?.turnos.filter((x) => !("escribiendo" in x)) ?? []);
  const [texto, setTexto] = useState("");
  const [contexto, setContexto] = useState<number | null>(() => guardada?.contexto ?? null);
  const [esperando, setEsperando] = useState(false);
  const [explorar, setExplorar] = useState(false);
  const [compartir, setCompartir] = useState<Tramite | null>(null);
  const [salida, setSalida] = useState(false);
  const [cuentaAtras, setCuentaAtras] = useState(0);
  const charla = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const consecutivo = useRef(guardada?.turnos.reduce((mayor, x) => Math.max(mayor, x.clave), 0) ?? 0);
  const recientes = useRecientes();
  const arranque = useRef(false);
  const textos = contenido?.textos ?? {};
  const t = textos.ciudadano ?? {};
  const portada = turnos.length === 0;
  const nombreAsistente = textos.asistente || "Asistente de Trámites";

  const agregar = useCallback((turno: Contenido) => {
    consecutivo.current += 1;
    const clave = consecutivo.current;
    setTurnos((antes) => [...antes.filter((x) => !("escribiendo" in x)), { ...turno, clave, hora: Date.now() } as Turno]);
  }, []);
  // La conversación de esta pestaña se guarda mientras está abierta (y nunca en modo quiosco).
  useEffect(() => {
    if (quiosco) { borrarCharla(); return; }
    guardarCharla(turnos.filter((x) => !("escribiendo" in x)), contexto);
  }, [turnos, contexto, quiosco]);
  // Los trámites que ve la persona quedan a la mano en la portada para retomarlos (no en quiosco).
  const anotarReciente = recientes.anotar;
  const recordar = useCallback((tr: Tramite | null | undefined) => {
    if (!tr || quiosco) return;
    anotarReciente({ id: tr.id, numero: tr.numero ?? null, nombre: nombreAmable(tr), area: tr.area });
  }, [quiosco, anotarReciente]);
  // Si la persona activó «Leer cada respuesta», se lee cada respuesta nueva (no las de una conversación recuperada).
  const ultimoLeido = useRef(guardada?.turnos.reduce((mayor, x) => Math.max(mayor, x.clave), 0) ?? 0);
  useEffect(() => {
    const ultimo = turnos[turnos.length - 1];
    if (!ultimo || ultimo.de !== "asistente" || "escribiendo" in ultimo || ultimo.clave <= ultimoLeido.current) return;
    ultimoLeido.current = ultimo.clave;
    if (hayVoz() && leerAjustesVoz().auto && !("oir" in ultimo)) leerEnVoz("turno-" + ultimo.clave, textoDeTurno(ultimo));
  }, [turnos]);
  // Al salir de esta pantalla, se calla.
  useEffect(() => () => detenerVoz(), []);
  useEffect(() => {
    const ultimo = charla.current?.lastElementChild;
    if (ultimo && turnos.length > 1) ultimo.scrollIntoView({ block: turnos[turnos.length - 1]!.de === "persona" ? "end" : "start", behavior: document.documentElement.classList.contains("equipo-modesto") ? "auto" : "smooth" });
  }, [turnos]);

  const decir = useCallback(async (frase: string, mostrar = true) => {
    const limpio = frase.trim();
    if (!limpio || esperando || !contenido) return;
    detenerVoz();
    setTexto("");
    if (mostrar) agregar({ de: "persona", texto: limpio });
    setEsperando(true);
    // Un instante de «escribiendo…», como lo haría una persona: un poco más largo si la respuesta es
    // larga, pero nunca más de un segundo y fracción (la búsqueda en sí tarda milésimas).
    const inicio = performance.now();
    const pausa = async (texto: string) => {
      const palabras = texto.split(/\s+/).filter(Boolean).length;
      const espera = Math.max(0, Math.min(1150, 420 + palabras * 14) - (performance.now() - inicio));
      if (espera) await new Promise((listo) => setTimeout(listo, espera));
    };
    agregar({ de: "asistente", escribiendo: true });
    try {
      // Preguntas sobre el asistente mismo (¿eres un robot?, ¿cómo te llamas?, quiero hablar con una persona).
      const propia = respuestaPropia(limpio, t, { nombre_asistente: nombreAsistente, total: salud?.tramites ?? 0, whatsapp: salud?.whatsapp ?? null });
      if (propia) {
        await pausa(propia.texto);
        agregar({ de: "asistente", texto: propia.texto, atajos: propia.atajos, enlace: propia.enlace });
        return;
      }
      const r = await motor.preguntar(limpio, contexto, "ciudadano");
      const conFrase = conTrato(r, limpio, textos, "ciudadano", salud?.tramites ?? 0) as RespuestaMotor;
      await pausa(conFrase.texto ?? "");
      agregar({ de: "asistente", respuesta: { ...conFrase, quiso_decir: r.quiso_decir } });
      if (r.tipo === "tramite") recordar(r.tramite);
      setContexto(r.contexto_tramite_id);
    } catch (falla) { agregar({ de: "asistente", texto: falla instanceof Error ? falla.message : "Ocurrió un error inesperado." }); } finally { setEsperando(false); }
  }, [agregar, contexto, esperando, contenido, textos, salud, t, nombreAsistente, recordar]);

  /** La persona eligió un trámite de una lista: se le muestra su tarjeta. */
  const abrir = useCallback(async (o: Pick<Opcion, "id" | "numero" | "nombre">) => {
    setExplorar(false);
    agregar({ de: "persona", texto: partirNombre(o.nombre).titulo });
    if (o.numero != null) { await decir(String(o.numero), false); return; }
    const tr = await motor.tramite(o.id);
    if (tr) { agregar({ de: "asistente", tarjeta: tr }); setContexto(o.id); recordar(tr); }
  }, [agregar, decir, recordar]);

  // El QR de un trámite trae su número: #/ciudadano?t=86
  useEffect(() => {
    if (!revision || arranque.current) return;
    const numero = parametros.get("t");
    if (parametros.get("quiosco") === "1") ponerQuiosco(true);
    if (numero && /^\d{1,4}$/.test(numero)) {
      arranque.current = true;
      const oir = parametros.get("escuchar") === "1";
      void decir(numero, false).then(async () => {
        if (!oir || !hayVoz()) return;
        const tr = await motor.tramitePorNumero(Number(numero));
        if (tr) agregar({ de: "asistente", oir: tr });
      });
    }
    // Efecto de arranque: se ejecuta una vez que el catálogo está listo.
  }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------------------------- modo quiosco
  const ponerQuiosco = (activo: boolean) => {
    // El quiosco es una pantalla pública: empieza siempre en la portada, sin la conversación anterior.
    if (activo) { detenerVoz(); setTurnos([]); setContexto(null); setTexto(""); setExplorar(false); setCompartir(null); borrarCharla(); }
    setQuiosco(activo);
    try { localStorage.setItem("ac-quiosco", activo ? "1" : "0"); } catch { /* sin almacenamiento */ }
    if (!activo && parametros.get("quiosco")) { parametros.delete("quiosco"); setParametros(parametros, { replace: true }); }
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?(): void };
    const raiz = document.documentElement as HTMLElement & { webkitRequestFullscreen?(): void };
    try {
      if (activo && !document.fullscreenElement && !doc.webkitFullscreenElement) (raiz.requestFullscreen?.() ?? raiz.webkitRequestFullscreen?.())?.catch?.(() => undefined);
      if (!activo && (document.fullscreenElement || doc.webkitFullscreenElement)) (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())?.catch?.(() => undefined);
    } catch { /* el equipo no permite pantalla completa (iPhone): se queda en la ventana */ }
  };
  useEffect(() => { document.body.classList.toggle("modo-quiosco", quiosco); }, [quiosco, listas]);
  // Si se llega a «?quiosco=1» sin recargar la página (por ejemplo, desde un enlace interno), también se activa.
  const pideQuiosco = parametros.get("quiosco") === "1";
  useEffect(() => { if (pideQuiosco && !quiosco && revision) ponerQuiosco(true); }, [pideQuiosco, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const nuevaConsulta = useCallback(() => {
    detenerVoz();
    setTurnos([]); setContexto(null); setTexto(""); setExplorar(false); setCompartir(null); setCuentaAtras(0); borrarCharla();
    window.scrollTo({ top: 0 });
  }, []);
  // Sin uso por un rato, el quiosco vuelve solo a la portada (y borra la conversación anterior).
  useEffect(() => {
    if (!quiosco) return;
    const espera = Math.max(30, Number(contenido?.configuracion.quiosco_espera_segundos ?? 90)) * 1000;
    let ultimo = Date.now();
    const tocar = () => { ultimo = Date.now(); setCuentaAtras(0); };
    const reloj = setInterval(() => {
      const quieto = Date.now() - ultimo;
      if (turnos.length === 0 && !explorar) return;
      if (quieto > espera) { nuevaConsulta(); ultimo = Date.now(); }
      else if (quieto > espera - 10_000) setCuentaAtras(Math.ceil((espera - quieto) / 1000));
    }, 500);
    const eventos = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    eventos.forEach((e) => document.addEventListener(e, tocar, { passive: true }));
    return () => { clearInterval(reloj); eventos.forEach((e) => document.removeEventListener(e, tocar)); };
  }, [quiosco, turnos.length, explorar, contenido, nuevaConsulta]);
  // En quiosco, la salida es mantener presionado el título 3 segundos.
  const presion = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alTocarMarca = quiosco ? {
    abajo: () => { presion.current = setTimeout(() => setSalida(true), 3000); },
    arriba: () => { if (presion.current) clearTimeout(presion.current); },
  } : undefined;

  function enviar(e: FormEvent) { e.preventDefault(); void decir(texto); }
  const parte = (tr: Tramite, cual: Parte) => { agregar({ de: "persona", texto: TITULOS[cual] }); agregar({ de: "asistente", parte: cual, tramite: tr }); };

  function tarjeta(tr: Tramite): ReactNode {
    const oficial = partirNombre(tr.nombre).titulo;
    const visible = nombreAmable(tr);
    const queEs = String(tr.facil_descripcion ?? "").trim() || breve(tr.informacion, 230);
    const cuantos = String(tr.requisitos ?? "").split("\n").filter((l) => esRequisito(l.trim())).length;
    const datosClave: [string, string, string][] = [["costo", "Costo", costoBreve(tr)]];
    if (tr.tiempo_respuesta && tr.tiempo_respuesta.length <= 40) datosClave.push(["reloj", "Tiempo de respuesta", tr.tiempo_respuesta]);
    datosClave.push(["lugar", "Dónde", tr.area]);
    const reportar = reporte(tr);
    return (
      <article className="tarjeta-tramite" data-id={tr.id}>
        <header>
          <span className="tarjeta-icono"><Icono nombre={categoriaDe(tr.area, tr.secretaria)} tam={26} /></span>
          <div><h3>{visible}</h3>{visible !== oficial ? <p className="tarjeta-oficial">Nombre oficial: {oficial}</p> : null}</div>
          <span className="tarjeta-placa" title="Número de trámite">{tr.numero ?? ""}</span>
        </header>
        {queEs ? <p>{glosar ? glosar(queEs, new Set()) : queEs}</p> : null}
        <dl className="tarjeta-datos">{datosClave.map(([icono, e, v]) => <div key={e}><dt><Icono nombre={icono} tam={16} />{e}</dt><dd>{v}</dd></div>)}</dl>
        <div className="tarjeta-botones" role="group" aria-label="Más sobre este trámite">
          <button className="boton" type="button" onClick={() => parte(tr, "requisitos")}><Icono nombre="lista" tam={18} />Requisitos{cuantos ? ` (${cuantos})` : ""}</button>
          <button className="boton boton-claro" type="button" onClick={() => parte(tr, "costo")}>Costo</button>
          <button className="boton boton-claro" type="button" onClick={() => parte(tr, "donde")}>Dónde y horario</button>
          <button className="boton boton-claro" type="button" onClick={() => parte(tr, "ficha")}>Ficha completa</button>
        </div>
        <div className="tarjeta-secundarias">
          <BotonEscuchar texto={() => textoDeFicha(tr, visible)} etiqueta="Escuchar el trámite" />
          <BotonPdf tramite={tr} compacto />
          <button type="button" className="enlace-boton" onClick={() => setCompartir(tr)}><Icono nombre="compartir" tam={16} />Llevármelo en el celular</button>
          {reportar ? <a className="enlace-boton" href={reportar}><Icono nombre="correo" tam={16} />Reportar un dato incorrecto</a> : null}
        </div>
      </article>
    );
  }

  function contenidoDe(turno: Turno): ReactNode {
    if (turno.de === "persona") return <p>{turno.texto}</p>;
    if ("escribiendo" in turno) return <p className="escribiendo" aria-label={elegir(t.escribiendo, true) || "Escribiendo…"}><span /><span /><span /></p>;
    if ("texto" in turno) {
      return (
        <>
          <p>{turno.texto}</p>
          {turno.enlace ? <p className="enlace-respuesta"><a className="boton" href={turno.enlace.url} target="_blank" rel="noopener noreferrer"><Icono nombre="personas" tam={18} />{turno.enlace.texto}</a></p> : null}
          {turno.atajos ? <Atajos frases={turno.atajos} alDecir={(f) => void decir(f)} /> : null}
        </>
      );
    }
    if ("tarjeta" in turno) return tarjeta(turno.tarjeta);
    if ("oir" in turno) {
      return (
        <div className="dato oir-tramite">
          <p>Toque el botón para escuchar en voz alta la ficha de «{nombreAmable(turno.oir)}».</p>
          <BotonEscuchar destacado id={"turno-" + turno.clave} texto={() => textoDeFicha(turno.oir, nombreAmable(turno.oir))} etiqueta="Escuchar el trámite" />
        </div>
      );
    }
    if ("codigo" in turno) {
      const c = turno.codigo;
      return (
        <div className="dato"><h4>Su código de pre-chequeo</h4>
          <div className="codigo-grande"><strong>{c.codigo}</strong><span>{c.faltan ? `Le falta: ${c.faltan} de ${c.total}` : `Tiene los ${c.total}`}</span></div>
          <p>Dígalo o muéstrelo en la ventanilla. Ahí verán qué le falta, sin volver a preguntar. El código no guarda datos personales.</p></div>
      );
    }
    if ("parte" in turno) {
      const tr = turno.tramite;
      if (turno.parte === "requisitos") return <Requisitos tramite={tr} alCodigo={(codigo) => agregar({ de: "asistente", codigo })} />;
      if (turno.parte === "costo") {
        return (
          <div className="dato"><h4>Costo</h4><div className="texto-rico"><TextoRico texto={tr.costo} glosar={glosar} /></div>
            {salud?.costos.nota && /\$|UMA/.test(tr.costo ?? "") ? <p className={"nota-costo" + (salud.costos.vencido ? " vencido" : "")}>{salud.costos.nota}</p> : null}</div>
        );
      }
      if (turno.parte === "donde") {
        return (
          <div className="dato"><h4>Dónde y horario</h4>
            <dl className="datos-clave">
              <div><dt>Área</dt><dd>{tr.area}</dd></div>
              <div><dt>Domicilio</dt><dd>{tr.domicilio || "Sin dato en el catálogo"}</dd></div>
              <div><dt>Horario</dt><dd>{tr.horario || "Sin dato en el catálogo"}</dd></div>
              {tr.telefono ? <div><dt>Teléfono</dt><dd><a href={"tel:" + tr.telefono.replace(/[^\d+]/g, "")}>{tr.telefono}</a></dd></div> : null}
              {tr.correo ? <div><dt>Correo</dt><dd><a href={"mailto:" + tr.correo}>{tr.correo}</a></dd></div> : null}
            </dl>
            {enlaceSeguro(tr.mapa) ? <p className="ver-mapa"><a href={enlaceSeguro(tr.mapa)} target="_blank" rel="noopener noreferrer">Ver la ubicación en el mapa</a></p> : null}</div>
        );
      }
      const reportar = reporte(tr);
      return <Ficha tramite={tr} salud={salud} ciudadano acciones={
        <>
          <button className="boton" type="button" onClick={(e) => imprimirSolo(e.currentTarget.closest(".ficha"))}><Icono nombre="imprimir" tam={18} />Imprimir</button>
          <BotonPdf tramite={tr} />
          <button className="boton boton-claro" type="button" onClick={() => setCompartir(tr)}><Icono nombre="compartir" tam={18} />Llevármelo</button>
          {reportar ? <a className="boton boton-claro" href={reportar}><Icono nombre="correo" tam={18} />Reportar un dato</a> : null}
        </>
      } />;
    }
    const r = turno.respuesta;
    const lista = (opciones: Opcion[]) => <OpcionesConIcono lista={opciones} alElegir={(id) => void abrir(opciones.find((x) => x.id === id)!)} />;
    const conTarjeta = r.tipo === "tramite" && r.tramite && !r.aspectos.length;
    return (
      <>
        <AvisoDeEmergencia aviso={r.aviso} />
        {r.texto ? <p>{r.texto}</p> : null}
        {r.tipo === "guia" && r.guia ? (
          <div className="dato guia-en-chat"><h4>{r.guia.titulo}</h4>{r.guia.descripcion ? <p>{r.guia.descripcion}</p> : null}
            <PasosDeGuia guia={r.guia} alElegir={(id) => void abrir(r.guia!.pasos.flatMap((p) => p.tramites).find((x) => x.id === id)!)} /></div>
        ) : r.tipo === "tramite" && r.tramite ? (
          <>
            {r.aspectos.length ? <>{r.aspectos.map((a) => <div key={a.titulo} className="dato"><h4>{a.titulo}</h4><div className="texto-rico"><TextoRico texto={a.texto} glosar={glosar} /></div></div>)}{lista([r.tramite])}</> : tarjeta(r.tramite)}
            {r.relacionados.length ? <><p className="titulo-menor">También puede interesarle</p>{lista(r.relacionados)}</> : null}
          </>
        ) : r.tipo === "area" && r.area ? (
          <>
            {r.area.areas.map((a, i) => (
              <div key={a.id ?? i} className="dato"><h4>{a.area}</h4>
                <dl className="datos-clave"><div><dt>Domicilio</dt><dd>{a.domicilio}</dd></div><div><dt>Horario</dt><dd>{a.horario}</dd></div>
                  {a.telefono ? <div><dt>Teléfono</dt><dd>{a.telefono}</dd></div> : null}{a.correo ? <div><dt>Correo</dt><dd>{a.correo}</dd></div> : null}</dl>
                {enlaceSeguro(a.mapa) ? <p className="ver-mapa"><a href={enlaceSeguro(a.mapa)} target="_blank" rel="noopener noreferrer">Ver la ubicación en el mapa</a></p> : null}</div>
            ))}
            <p className="titulo-menor">Trámites de esta dependencia</p>{lista(r.area.tramites)}
          </>
        ) : r.opciones.length ? lista(r.opciones) : null}
        {r.quiso_decir?.length ? <div className="quiso-decir"><p className="titulo-menor">{elegir(t.quiso_decir, true) || "¿Quiso decir…?"}</p><Atajos frases={r.quiso_decir} alDecir={(f) => void decir(f)} /></div> : null}
        <Atajos frases={r.sugerencias} alDecir={(f) => void decir(f)} />
        {conTarjeta && t.pie_tramite ? <p className="pie-respuesta">{elegir(t.pie_tramite, true)}</p> : null}
      </>
    );
  }

  const entradaInstalar = useEntradaInstalar();
  // Abierta desde la ventanilla («Vista para el ciudadano»): un botón visible para regresar, sin depender del menú.
  const volverAVentanilla = desdeVentanilla && !quiosco ? (
    <Link className="barra-volver" to="/ventanilla" onClick={olvidarVentanilla} title="Volver a la ventanilla">
      <Icono nombre="teclado" tam={18} /><span>Volver a la ventanilla</span>
    </Link>
  ) : null;
  const enlaces: EnlaceMenu[] = quiosco
    ? [{ a: "/privacidad", texto: "Aviso de privacidad", icono: "documento" }]
    : [
      ...(entradaInstalar ? [entradaInstalar] : []),
      { texto: "Ver todos los trámites", icono: "filtro", accion: () => setExplorar(true) },
      { a: "/ventanilla", texto: "Ventanilla (personal)", icono: "teclado" },
      { a: "/privacidad", texto: "Aviso de privacidad", icono: "documento" },
      { a: "/cambios", texto: "Cambios del catálogo", icono: "historial" },
      { a: "/estado", texto: "Estado de la página", icono: "aviso" },
      { texto: "Modo quiosco", icono: "pantalla", accion: () => ponerQuiosco(true) },
    ];

  // El gesto del asistente: piensa mientras busca, escucha mientras la persona escribe y, recién
  // contestado, habla un momento.
  const [hablando, setHablando] = useState(false);
  const ultimaClave = turnos.length ? turnos[turnos.length - 1]!.clave : 0;
  const ultimoEsRespuesta = turnos.length > 0 && turnos[turnos.length - 1]!.de === "asistente" && !esperando;
  useEffect(() => {
    if (!ultimoEsRespuesta) return;
    setHablando(true);
    const fin = setTimeout(() => setHablando(false), 1400);
    return () => clearTimeout(fin);
  }, [ultimaClave, ultimoEsRespuesta]);
  const gesto: Gesto = esperando ? "pensando" : texto.trim() ? "escuchando" : hablando ? "hablando" : "atenta";

  // Al entrar o salir de la portada cambia lo que tapa al paisaje: que se vuelva a medir.
  useEffect(() => { document.dispatchEvent(new Event("ac:contexto")); }, [portada, listas, datos.listo]);

  if (!listas) return null;
  const valores = { momento: momentoDelDia(), asistente: textos.asistente ?? "asistente", total: salud?.tramites ?? 0 };
  return (
    <>
      <a className="saltar" href="#/" onClick={(e) => { e.preventDefault(); campo.current?.focus(); }}>Ir a escribir</a>
      <Encabezado sistema="Trámites y servicios" inicio="/" enlaces={enlaces} extra={volverAVentanilla} alTocarMarca={alTocarMarca} />
      <div className="franja" />
      <Novedad />
      {!datos.listo ? <Cargando /> : (
        <main className={"publico" + (portada ? " en-portada" : "")}>
          {portada ? (
            <section className="portada" aria-labelledby="portada-titulo">
              <Rostro grande gesto={texto.trim() ? "escuchando" : "atenta"} />
              <p className="portada-asistente">{nombreAsistente} · {elegir(t.etiqueta, true) || "Asistente virtual"}</p>
              <h1 id="portada-titulo">{llenar(elegir(t.portada_titulo, true), valores)}</h1>
              <p className="portada-texto">{llenar(elegir(t.portada_texto, true), valores)}</p>
              <form className="portada-buscar" autoComplete="off" onSubmit={enviar}>
                <label className="solo-lectores" htmlFor="mensaje">Escriba lo que necesita</label>
                <Icono nombre="buscar" tam={22} clase="portada-lupa" />
                <input className="campo" id="mensaje" ref={campo} type="text" enterKeyHint="send" maxLength={300} placeholder="Por ejemplo: quiero sacar mi licencia de manejo" value={texto} onChange={(e) => setTexto(e.target.value)} />
                <Microfono alOir={setTexto} alTerminar={(f) => void decir(f)} />
                <button className="boton portada-enviar" type="submit" disabled={!texto.trim()} aria-label="Preguntar"><Icono nombre="enviar" tam={20} /><span>Preguntar</span></button>
              </form>
              {contenido?.frecuentes.ciudadano.length ? (
                <div className="portada-frecuentes">
                  <p>Lo más consultado</p>
                  <Atajos frases={contenido.frecuentes.ciudadano} alDecir={(f) => void decir(f)} />
                </div>
              ) : null}
              {!quiosco && recientes.lista.length ? (
                <div className="portada-recientes">
                  <p>{elegir(t.retomar, true) || "Retome donde se quedó"}<button type="button" className="enlace-boton" onClick={recientes.borrar}>Borrar</button></p>
                  <div className="recientes-lista">
                    {recientes.lista.map((r) => (
                      <button key={r.id} type="button" className="reciente" onClick={() => void abrir({ id: r.id, numero: r.numero, nombre: r.nombre })}>
                        <Icono nombre={categoriaDe(r.area, "")} tam={18} /><span>{r.nombre}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="portada-pie">
                <button type="button" className="portada-explorar" onClick={() => setExplorar(true)}><Icono nombre="filtro" tam={18} />Ver todos los trámites ({salud?.tramites})</button>
                {!quiosco ? <BotonInstalar clase="portada-explorar portada-instalar" /> : null}
              </div>
            </section>
          ) : (
            <>
              <header className="presencia">
                <Rostro gesto={gesto} />
                <div className="presencia-texto">
                  <strong>{nombreAsistente}</strong>
                  <span className={"presencia-estado" + (esperando ? " escribe" : "")} aria-live="polite">
                    {esperando ? `${nombreAsistente} está escribiendo…` : elegir(t.en_linea, true) || "En línea"}
                  </span>
                </div>
                <span className="presencia-etiqueta">{elegir(t.etiqueta, true) || "Asistente virtual"}</span>
              </header>
              <div className="charla" ref={charla} aria-live="polite">
                {turnos.map((x, i) => {
                  const ultimoDeLaAsistente = x.de === "asistente" && !turnos.slice(i + 1).some((y) => y.de === "asistente");
                  const leido = x.de === "persona" && turnos.slice(i + 1).some((y) => y.de === "asistente" && !("escribiendo" in y));
                  return (
                    <div key={x.clave} className={"turno turno-" + x.de + ("escribiendo" in x ? " turno-escribiendo" : "")}>
                      {x.de === "asistente" ? <Rostro quieta={!ultimoDeLaAsistente} gesto={ultimoDeLaAsistente && "escribiendo" in x ? "pensando" : "atenta"} /> : null}
                      <div className="turno-cuerpo">
                        {contenidoDe(x)}
                        {"escribiendo" in x ? null : (
                          <span className="turno-hora"><time dateTime={new Date(x.hora || Date.now()).toISOString()}>{horaCorta(x.hora || Date.now())}</time>{x.de === "persona" ? <Visto leido={leido} /> : null}
                            {x.de === "asistente" && !("oir" in x) ? <BotonEscuchar compacto id={"turno-" + x.clave} texto={() => textoDeTurno(x)} etiqueta="Escuchar esta respuesta" /> : null}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="redactar">
                <form autoComplete="off" onSubmit={enviar}>
                  <button type="button" className="boton-inicio" onClick={nuevaConsulta} title="Empezar de nuevo" aria-label="Empezar una consulta nueva"><Icono nombre="nuevo" tam={22} /></button>
                  {/* En PC la cápsula no se dibuja (display: contents); en celular y tableta reúne campo, micrófono y enviar. */}
                  <div className="redactar-capsula">
                    <label className="solo-lectores" htmlFor="mensaje">Escriba lo que necesita</label>
                    <input className="campo" id="mensaje" ref={campo} type="text" enterKeyHint="send" maxLength={300} placeholder="Escriba lo que necesita" value={texto} onChange={(e) => setTexto(e.target.value)} />
                    <Microfono chico alOir={setTexto} alTerminar={(f) => void decir(f)} />
                    <button className="boton boton-enviar" type="submit" disabled={esperando || !texto.trim()} aria-label="Enviar"><Icono nombre="enviar" tam={20} /><span className="texto">Enviar</span></button>
                  </div>
                </form>
              </div>
            </>
          )}
          <p className="publico-aviso">Información del catálogo municipal de trámites y servicios. Confirme costos y requisitos en el área responsable. Lo que escribe se contesta en este equipo y no se guarda en ningún servidor.{" "}
            <a href="#/privacidad" onClick={(e) => { e.preventDefault(); navegar("/privacidad"); }}>Aviso de privacidad</a></p>
          <PieInstitucional vista="ciudadano" />
        </main>
      )}

      <Dialogo abierto={explorar} alCerrar={() => setExplorar(false)} titulo="Todos los trámites" clase="dialogo-explorar">
        <Explorador alElegir={(id) => { void motor.tramite(id).then((tr) => tr && void abrir(tr)); }} />
      </Dialogo>
      {compartir ? <Compartir tramite={compartir} alCerrar={() => setCompartir(null)} /> : null}
      {cuentaAtras > 0 ? (
        <div className="quiosco-aviso" role="alertdialog" aria-live="assertive">
          <p>¿Sigue ahí? En {cuentaAtras} segundos volveremos al inicio para cuidar su privacidad.</p>
          <button className="boton" type="button" onClick={() => setCuentaAtras(0)}>Sigo aquí</button>
        </div>
      ) : null}
      <Dialogo abierto={salida} alCerrar={() => setSalida(false)} titulo="Modo quiosco">
        <p>¿Salir del modo quiosco en este equipo?</p>
        <p className="dialogo-acciones"><button className="boton" type="button" onClick={() => { setSalida(false); ponerQuiosco(false); }}>Salir del modo quiosco</button>
          <button className="boton boton-claro" type="button" onClick={() => setSalida(false)}>Seguir en quiosco</button></p>
      </Dialogo>
    </>
  );
}
