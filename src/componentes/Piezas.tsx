/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * Piezas de manejo: cuadro de diálogo, explorador con filtros (propuesta 25), compartir con QR y enlace
 * (28), dictado por voz (29), reporte de dato incorrecto (39), estado vacío amable (9) y el rostro del
 * asistente (el escudo vivo), con la hora y las palomitas de cada mensaje.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { Guia, Opcion, Respuesta, Tramite } from "../modelos/tipos";
import { useDatos } from "../servicios/datos";
import { useCarpeta, useLetraGrande } from "../servicios/local";
import {
  continuarVoz, detenerVoz, guardarAjustesVoz, hayVoz, leerAjustesVoz, leerEnVoz, leerGuion, nombreAmable, pausarVoz, suscribirVoz, verEstadoVoz, vocesEnEspanol,
  type AjustesVoz, type EstadoVoz, type Segmento,
} from "../servicios/trato";
import { crearPdfDeFicha, motor, type FiltroExplorar, type TramiteExplorado } from "../servicios/motor";
import { enlaceDeTramite, entregarArchivo } from "../utiles/formato";
import { TextoRico, nombreEnLinea, partirNombre, requisitosNumerados } from "../utiles/texto";
import { Icono, categoriaDe } from "./Iconos";

// ------------------------------------------------------------------------------------- piezas que se descargan al usarse
const piezasListas = new Map<unknown, unknown>();
/**
 * Una parte de la pantalla que se descarga cuando se usa (la ficha completa, la carpeta). Si la descarga
 * falla (conexión que se corta, página recién actualizada), lo intenta dos veces más por su cuenta y, si
 * aun así no llega, lo dice ahí mismo con un botón para reintentar: el resto de la página sigue funcionando.
 */
export function Diferida<P extends object>({ pieza, datos, espera }: { pieza: () => Promise<ComponentType<P>>; datos: P; espera?: ReactNode }) {
  const [lista, setLista] = useState<ComponentType<P> | null>(() => (piezasListas.get(pieza) as ComponentType<P> | undefined) ?? null);
  const [falla, setFalla] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (lista) return;
    let vivo = true;
    let reloj = 0;
    // Safari no vuelve a pedir por la red una pieza que falló: antes de reintentar se le vuelve a pedir
    // «a mano» (las piezas pendientes quedan anotadas en la página), y con eso el reintento ya la encuentra.
    const calentar = () => Promise.all([...document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].slice(-12)
      .map((e) => fetch(e.href, { cache: "reload" }).catch(() => null))).catch(() => null);
    const probar = (quedan: number) => {
      pieza().then(
        (c) => { piezasListas.set(pieza, c); try { sessionStorage.removeItem("ac-recarga-pieza"); } catch { /* sin almacenamiento */ } if (vivo) setLista(() => c); },
        () => {
          if (!vivo) return;
          if (quedan > 0) { reloj = window.setTimeout(() => { void calentar().then(() => { if (vivo) probar(quedan - 1); }); }, 700); return; }
          // Safari recuerda una descarga fallida y ya no la repite: si la persona pidió reintentar y hay
          // conexión, se recarga la página (la conversación se conserva y la ficha vuelve a su lugar).
          if (vuelta > 0 && navigator.onLine !== false) {
            let yaRecargo = true;
            try { yaRecargo = sessionStorage.getItem("ac-recarga-pieza") === "1"; if (!yaRecargo) sessionStorage.setItem("ac-recarga-pieza", "1"); } catch { /* sin almacenamiento: no se recarga */ }
            if (!yaRecargo) { window.location.reload(); return; }
          }
          setFalla(true);
        },
      );
    };
    setFalla(false);
    probar(2);
    return () => { vivo = false; window.clearTimeout(reloj); };
  }, [vuelta]); // eslint-disable-line react-hooks/exhaustive-deps
  if (lista) { const Pieza = lista; return <Pieza {...datos} />; }
  if (falla) {
    return (
      <p className="cargando-parte pieza-falla" role="alert">
        No se pudo abrir esta parte. Revise su conexión.{" "}
        <button type="button" className="enlace-boton" onClick={() => setVuelta((n) => n + 1)}>Intentar de nuevo</button>
      </p>
    );
  }
  return <>{espera ?? null}</>;
}

// ------------------------------------------------------------------------------------- diálogo
export function Dialogo({ abierto, alCerrar, titulo, clase, children }: { abierto: boolean; alCerrar(): void; titulo: string; clase?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const abiertoEn = useRef(0);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) { abiertoEn.current = performance.now(); try { d.showModal(); } catch { d.setAttribute("open", ""); } }
    if (!abierto && d.open) d.close();
  }, [abierto]);
  // Tocar fuera del cuadro lo cierra, salvo en el primer instante: en pantallas táctiles, el mismo toque
  // que abrió el cuadro a veces llega otra vez una fracción de segundo después y lo cerraría solo.
  const fuera = (e: { target: EventTarget }) => { if (e.target === ref.current && performance.now() - abiertoEn.current > 400) alCerrar(); };
  return (
    <dialog ref={ref} className={"dialogo " + (clase ?? "")} aria-label={titulo} onClose={alCerrar} onClick={fuera}
      // La tecla Esc cierra siempre, también en los navegadores que no la atienden solos en un diálogo.
      onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); alCerrar(); } }}>
      <header className="dialogo-cabeza"><h2>{titulo}</h2><button type="button" className="dialogo-cerrar" onClick={alCerrar} aria-label="Cerrar"><Icono nombre="cerrar" tam={20} /></button></header>
      <div className="franja" />
      <div className="dialogo-cuerpo">{abierto ? children : null}</div>
    </dialog>
  );
}

// ------------------------------------------------------------------------------------- explorador
const COSTOS = { gratuito: "Sin costo", pago: "Con pago", consultar: "Por confirmar" } as const;
const PASO = 40;

/** Todos los trámites con filtros. La lista se dibuja por partes conforme se baja (propuesta 19). */
export function Explorador({ alElegir, actual }: { alElegir(id: number): void; actual?: number | null }) {
  const { salud, revision } = useDatos();
  const [filtro, setFiltro] = useState<FiltroExplorar>({ secretaria: "", costo: "", modalidad: "", texto: "" });
  const [lista, setLista] = useState<TramiteExplorado[] | null>(null);
  const [mostrar, setMostrar] = useState(PASO);
  const [secretarias, setSecretarias] = useState<string[]>([]);
  const fin = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!revision) return;
    motor.lista({ limite: 1000 }).then((r) => setSecretarias([...new Set(r.tramites.map((t) => t.secretaria))])).catch(() => undefined);
  }, [revision]);
  useEffect(() => {
    if (!revision) return;
    let vigente = true;
    const espera = setTimeout(() => {
      motor.explorar(filtro).then((r) => { if (vigente) { setLista(r); setMostrar(PASO); } }).catch(() => undefined);
    }, filtro.texto ? 160 : 0);
    return () => { vigente = false; clearTimeout(espera); };
  }, [filtro, revision]);
  useEffect(() => {
    const el = fin.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setMostrar((n) => n + PASO); }, { rootMargin: "400px" });
    o.observe(el);
    return () => o.disconnect();
  }, [lista, mostrar]);

  const poner = (cambio: Partial<FiltroExplorar>) => setFiltro((f) => ({ ...f, ...cambio }));
  const activos = [filtro.secretaria, filtro.costo, filtro.modalidad, filtro.texto].filter(Boolean).length;
  return (
    <div className="explorador">
      <div className="explorador-filtros" role="group" aria-label="Filtros">
        <label className="filtro filtro-texto"><span>Buscar</span>
          <input className="campo" type="search" value={filtro.texto} placeholder="Nombre o palabra" onChange={(e) => poner({ texto: e.target.value })} /></label>
        <label className="filtro"><span>Dependencia</span>
          <select className="campo" value={filtro.secretaria} onChange={(e) => poner({ secretaria: e.target.value })}>
            <option value="">Todas</option>{secretarias.map((s) => <option key={s} value={s}>{s}</option>)}
          </select></label>
        <label className="filtro"><span>Costo</span>
          <select className="campo" value={filtro.costo} onChange={(e) => poner({ costo: e.target.value as FiltroExplorar["costo"] })}>
            <option value="">Todos</option><option value="gratuito">Sin costo</option><option value="pago">Con pago</option><option value="consultar">Por confirmar</option>
          </select></label>
        <label className="filtro"><span>Modalidad</span>
          <select className="campo" value={filtro.modalidad} onChange={(e) => poner({ modalidad: e.target.value as FiltroExplorar["modalidad"] })}>
            <option value="">Todas</option><option value="presencial">Presencial</option><option value="linea">En línea</option>
          </select></label>
      </div>
      <p className="explorador-cuenta" role="status">
        {lista ? `${lista.length} de ${salud?.tramites ?? lista.length} trámites` : "Cargando…"}
        {activos ? <button type="button" className="enlace-boton" onClick={() => setFiltro({ secretaria: "", costo: "", modalidad: "", texto: "" })}>Quitar filtros</button> : null}
      </p>
      {lista && !lista.length ? (
        <Vacio icono="filtro" titulo="Ningún trámite cumple con esos filtros" texto="Pruebe quitando un filtro o con otra palabra." />
      ) : (
        <ul className="lista-opciones explorador-lista">
          {(lista ?? []).slice(0, mostrar).map((t) => (
            <li key={t.id}>
              <button className={"opcion opcion-con-icono"} type="button" aria-current={t.id === actual ? "true" : undefined} onClick={() => alElegir(t.id)}>
                <span className="opcion-icono"><Icono nombre={categoriaDe(t.area, t.secretaria)} tam={22} /></span>
                <span className="opcion-numero">{t.numero ?? ""}</span>
                <span className="opcion-nombre">{nombreEnLinea(t.nombre)}</span>
                <span className="opcion-area">{t.area}</span>
                <span className="opcion-etiquetas">
                  <span className={"etiqueta etiqueta-" + t.costo}>{COSTOS[t.costo]}</span>
                  {t.digital ? <span className="etiqueta etiqueta-linea">En línea</span> : null}
                </span>
              </button>
            </li>
          ))}
          {lista && mostrar < lista.length ? <li ref={fin} className="explorador-mas"><button type="button" className="boton boton-claro" onClick={() => setMostrar((n) => n + PASO)}>Ver más ({lista.length - mostrar})</button></li> : null}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------- compartir
export { enlaceDeTramite } from "../utiles/formato";

export function Compartir({ tramite, alCerrar }: { tramite: Tramite; alCerrar(): void }) {
  const enlace = enlaceDeTramite(tramite.numero, false, tramite.huella ?? "");
  const [copiado, setCopiado] = useState("");
  const nombre = String(tramite.nombre_ciudadano ?? "").trim() || partirNombre(tramite.nombre).titulo;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(enlace); setCopiado("Enlace copiado"); }
    catch {
      // Respaldo para navegadores sin portapapeles: se selecciona el texto para copiarlo a mano.
      const campo = document.getElementById("compartir-enlace") as HTMLInputElement | null;
      campo?.select();
      setCopiado("Selecciónelo y cópielo");
    }
    setTimeout(() => setCopiado(""), 2500);
  };
  const compartir = async () => {
    try { await navigator.share({ title: nombre, text: `Trámite ${tramite.numero ?? ""}: ${nombre}`, url: enlace }); } catch { /* la persona canceló */ }
  };
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Llevarse este trámite" clase="dialogo-compartir">
      <div className="compartir">
        <div className="compartir-qr"><QR texto={enlace} lado={210} /></div>
        <div className="compartir-texto">
          <p className="compartir-guia">Escanee el código con la cámara del celular para abrir la ficha de <strong>«{nombre}»</strong> en su teléfono.</p>
          <label className="solo-lectores" htmlFor="compartir-enlace">Enlace del trámite</label>
          <input id="compartir-enlace" className="campo compartir-enlace" readOnly value={enlace} onFocus={(e) => e.target.select()} />
          <div className="compartir-acciones">
            {"share" in navigator ? <button className="boton" type="button" onClick={() => void compartir()}><Icono nombre="compartir" tam={18} />Compartir</button> : null}
            <button className={"boton" + ("share" in navigator ? " boton-claro" : "")} type="button" onClick={() => void copiar()}>{copiado || "Copiar enlace"}</button>
          </div>
        </div>
      </div>
    </Dialogo>
  );
}

// ------------------------------------------------------------------------------------- voz
interface Reconocimiento {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void;
}
type ConstructorReconocimiento = new () => Reconocimiento;
const Reconocedor = (): ConstructorReconocimiento | undefined => {
  const w = window as unknown as { SpeechRecognition?: ConstructorReconocimiento; webkitSpeechRecognition?: ConstructorReconocimiento };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const hayDictado = (): boolean => Boolean(Reconocedor());

/** Botón de micrófono: dicta en español de México. Solo aparece si el navegador lo permite (propuesta 29). */
export function Microfono({ alOir, alTerminar, chico }: { alOir(texto: string): void; alTerminar(texto: string): void; chico?: boolean }) {
  const [oyendo, setOyendo] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef<Reconocimiento | null>(null);
  const ultimo = useRef("");
  useEffect(() => () => rec.current?.abort(), []);
  const C = Reconocedor();
  if (!C) return null;
  const empezar = () => {
    if (oyendo) { rec.current?.stop(); return; }
    setError("");
    const r = new C();
    r.lang = "es-MX";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    ultimo.current = "";
    r.onresult = (e) => {
      const texto = Array.from(e.results).map((x) => x[0]?.transcript ?? "").join(" ").trim();
      ultimo.current = texto;
      alOir(texto);
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Permita el uso del micrófono para dictar." : e.error === "no-speech" ? "No escuché nada. Intente de nuevo." : "No se pudo usar el micrófono.");
    };
    r.onend = () => { setOyendo(false); if (ultimo.current) alTerminar(ultimo.current); };
    rec.current = r;
    try { r.start(); setOyendo(true); } catch { setError("No se pudo usar el micrófono."); }
  };
  return (
    <>
      <button type="button" className={"boton-microfono" + (oyendo ? " oyendo" : "") + (chico ? " chico" : "")} onClick={empezar}
        aria-pressed={oyendo} aria-label={oyendo ? "Dejar de escuchar" : "Dictar con la voz"} title={oyendo ? "Escuchando… toque para terminar" : "Dictar con la voz"}>
        <Icono nombre="microfono" tam={chico ? 20 : 24} />
        {oyendo ? <span className="onda" aria-hidden="true" /> : null}
      </button>
      {error ? <span className="microfono-error" role="alert">{error}</span> : null}
    </>
  );
}

// ------------------------------------------------------------------------------------- reporte
/** Correo ya redactado al responsable del catálogo (propuesta 39). Devuelve "" si no hay correo configurado. */
export function useReporte() {
  const { contenido, version } = useDatos();
  return useCallback((t: Tramite | Opcion) => {
    const correo = contenido?.configuracion.correo_reportes?.trim();
    if (!correo) return "";
    const asunto = `Dato incorrecto en el trámite ${t.numero ?? ""}: ${partirNombre(t.nombre).titulo}`.slice(0, 150);
    const cuerpo = [
      "Hola. Encontré un dato que parece incorrecto en el catálogo de trámites.", "",
      `Trámite: ${t.numero ?? ""} — ${nombreEnLinea(t.nombre)}`, `Área: ${t.area}`,
      `Versión del catálogo: ${version?.version_catalogo ?? ""}`, `Enlace: ${enlaceDeTramite(t.numero)}`, "",
      "¿Qué dato está mal? (requisitos, costo, horario, domicilio, teléfono…):", "", "",
      "¿Cuál es el dato correcto y de dónde lo sabe?:", "", "",
    ].join("\n");
    return `mailto:${encodeURIComponent(correo)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
  }, [contenido, version]);
}

// ------------------------------------------------------------------------------------- vacío
/** Estado vacío amable (propuesta 9). */
export function Vacio({ icono, titulo, texto, children }: { icono: string; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="vacio">
      <span className="vacio-icono"><Icono nombre={icono} tam={34} /></span>
      <p className="vacio-titulo">{titulo}</p>
      {texto ? <p className="vacio-texto">{texto}</p> : null}
      {children}
    </div>
  );
}

/** Lista de trámites con icono de categoría. */
export function OpcionesConIcono({ lista, actual, alElegir, extra }: { lista: (Opcion & { secretaria?: string })[]; actual?: number | null; alElegir(id: number): void; extra?(t: Opcion): ReactNode }) {
  const filas = useMemo(() => lista, [lista]);
  return (
    <ul className="lista-opciones">
      {filas.map((t) => (
        <li key={t.id}>
          <button className="opcion opcion-con-icono" type="button" aria-current={t.id === actual ? "true" : undefined} onClick={() => alElegir(t.id)}>
            <span className="opcion-icono"><Icono nombre={categoriaDe(t.area, t.secretaria)} tam={22} /></span>
            <span className="opcion-numero">{t.numero ?? ""}</span>
            <span className="opcion-nombre">{nombreEnLinea(t.nombre)}</span>
            <span className="opcion-area">{t.area}{extra ? extra(t) : null}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ rostro del asistente (el escudo vivo)
/**
 * Rostro del asistente: el escudo del Ayuntamiento en un medallón dorado que está vivo. Respira en
 * reposo, se inclina y lanza ondas mientras la persona escribe (escucha), un arco dorado gira
 * mientras busca (piensa) y un destello lo recorre cuando contesta (habla). Es decorativo: quién es
 * y qué hace lo dicen los textos.
 */
export type Gesto = "atenta" | "escuchando" | "pensando" | "hablando";

export function Rostro({ grande, gesto = "atenta", quieta }: { grande?: boolean; gesto?: Gesto; quieta?: boolean }) {
  return (
    <span className={"rostro" + (grande ? " rostro-grande" : "") + (quieta ? " rostro-quieta" : "")} data-gesto={gesto} aria-hidden="true">
      <span className="rostro-onda" />
      <span className="rostro-onda rostro-onda-2" />
      <span className="rostro-arco" />
      <span className="rostro-escudo" />
      <span className="rostro-destello" />
    </span>
  );
}

/** Hora corta de un mensaje: «10:42». */
export function horaCorta(instante: number): string {
  try {
    return new Date(instante).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  } catch {
    const f = new Date(instante);
    return f.getHours() + ":" + String(f.getMinutes()).padStart(2, "0");
  }
}

/** Palomitas de «enviado» (una) y «leído» (dos, en dorado), como en los chats que la gente ya conoce. */
export function Visto({ leido }: { leido: boolean }) {
  return (
    <svg className={"visto" + (leido ? " leido" : "")} viewBox="0 0 18 11" width="17" height="11" role="img" aria-label={leido ? "Leído" : "Enviado"} focusable="false">
      <path d="M1 6 L4.6 9.4 L11 1.6" />
      {leido ? <path d="M7.2 8.6 L8 9.4 L14.6 1.6" /> : null}
    </svg>
  );
}

// ------------------------------------------------------------------ lectura en voz alta
function useEstadoVoz(): EstadoVoz {
  const [estado, setEstado] = useState(verEstadoVoz);
  useEffect(() => suscribirVoz(() => setEstado(verEstadoVoz())), []);
  return estado;
}

/**
 * «Escuchar»: lee en voz alta con la voz del equipo. Mientras lee, el mismo lugar ofrece pausar,
 * continuar y detener. Si el navegador no trae voces, no aparece.
 */
export function BotonEscuchar({ texto, guion, etiqueta = "Escuchar", compacto, destacado, id: idFijo }: {
  /** Texto corrido, o un guion por partes: con guion, lo que suena se resalta en la ficha o respuesta donde está el botón. */
  texto?: () => string; guion?: () => Segmento[] | null; etiqueta?: string; compacto?: boolean; destacado?: boolean; id?: string;
}) {
  const idPropio = useId();
  const id = idFijo ?? idPropio;
  const estado = useEstadoVoz();
  if (!hayVoz()) return null;
  const clase = "boton-voz" + (compacto ? " compacto" : "") + (destacado ? " destacado" : "");
  const fallo = estado.error && estado.ultimo === id && !estado.leyendo ? <span className="voz-error" role="status">{estado.error}</span> : null;
  if (estado.leyendo !== id) {
    return (
      <span className="voz-controles">
        <button type="button" className={clase} aria-label={etiqueta} title={etiqueta} onClick={(e) => {
          const partes = guion?.();
          if (partes) leerGuion(id, partes, e.currentTarget.closest("[data-ambito-lectura]"));
          else leerEnVoz(id, texto?.() ?? "");
        }}>
          <Icono nombre="bocina" tam={compacto ? 16 : 18} />{compacto ? null : <span>{etiqueta}</span>}
        </button>
        {fallo}
      </span>
    );
  }
  return (
    <span className="voz-controles leyendo" role="group" aria-label="Lectura en voz alta">
      {estado.pausado ? (
        <button type="button" className={clase + " activo"} onClick={continuarVoz} aria-label="Continuar la lectura" title="Continuar">
          <Icono nombre="reproducir" tam={16} />{compacto ? null : <span>Continuar</span>}
        </button>
      ) : (
        <button type="button" className={clase + " activo"} onClick={pausarVoz} aria-label="Pausar la lectura" title="Pausar">
          <span className="voz-ondas" aria-hidden="true"><i /><i /><i /><i /></span>{compacto ? null : <span>Pausar</span>}
        </button>
      )}
      <button type="button" className={clase} onClick={detenerVoz} aria-label="Detener la lectura" title="Detener">
        <Icono nombre="detener" tam={16} />{compacto ? null : <span>Detener</span>}
      </button>
    </span>
  );
}

const VELOCIDADES: [string, number][] = [["Lenta", 0.8], ["Normal", 1], ["Rápida", 1.25]];

/** Botón de la barra: voz, velocidad y lectura automática de cada respuesta. */
export function AjustesDeVoz() {
  const [abierto, setAbierto] = useState(false);
  const [ajustes, setAjustes] = useState<AjustesVoz>(leerAjustesVoz);
  const [, refrescar] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => suscribirVoz(() => refrescar((n) => n + 1)), []);
  useEffect(() => {
    const alCambiar = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (k === "ac-voz" || k === "*") setAjustes(leerAjustesVoz());
    };
    window.addEventListener("storage", alCambiar);
    window.addEventListener("ac:local", alCambiar);
    return () => { window.removeEventListener("storage", alCambiar); window.removeEventListener("ac:local", alCambiar); };
  }, []);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: Event) => { if (!(e.target instanceof Node && caja.current?.contains(e.target))) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setAbierto(false); boton.current?.focus(); } };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);
  if (!hayVoz()) return null;
  const voces = vocesEnEspanol();
  const cambiar = (c: Partial<AjustesVoz>) => { const nuevo = { ...ajustes, ...c }; setAjustes(nuevo); guardarAjustesVoz(nuevo); };
  return (
    <div className="selector-tema selector-voz" ref={caja}>
      <button type="button" ref={boton} className={"tema-boton boton-letra boton-voz-barra" + (ajustes.auto ? " activo" : "")} aria-haspopup="dialog" aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)} aria-label={"Lectura en voz alta" + (ajustes.auto ? " (lee cada respuesta)" : "")} title="Lectura en voz alta">
        <Icono nombre="bocina" tam={18} />
      </button>
      {abierto ? (
        <div className="tema-panel voz-panel" role="dialog" aria-label="Lectura en voz alta">
          <p className="tema-panel-titulo">Lectura en voz alta</p>
          <label className="tema-contraste">
            <input type="checkbox" checked={ajustes.auto} onChange={(e) => {
              cambiar({ auto: e.target.checked });
              if (e.target.checked) leerEnVoz("ajustes", "Listo. Leeré en voz alta cada respuesta.");
              else detenerVoz();
            }} />
            <span><strong>Leer cada respuesta</strong><small>El asistente lee en voz alta lo que contesta</small></span>
          </label>
          {voces.length > 1 ? (
            <label className="voz-campo">Voz
              <select className="campo" value={ajustes.voz ?? ""} onChange={(e) => cambiar({ voz: e.target.value || null })}>
                <option value="">La mejor disponible ({voces[0]!.name})</option>
                {voces.map((v) => <option key={v.voiceURI || v.name} value={v.name}>{v.name} · {v.lang}</option>)}
              </select>
            </label>
          ) : null}
          <div className="voz-velocidad" role="group" aria-label="Velocidad de la voz">
            {VELOCIDADES.map(([nombre, valor]) => (
              <button key={nombre} type="button" aria-pressed={Math.abs(ajustes.velocidad - valor) < 0.01} onClick={() => cambiar({ velocidad: valor })}>{nombre}</button>
            ))}
          </div>
          <button type="button" className="boton boton-claro voz-probar" onClick={() => leerEnVoz("ajustes", "Buen día. Así se escucha la lectura de los trámites y servicios del Ayuntamiento.")}>
            <Icono nombre="bocina" tam={16} />Probar la voz</button>
          <p className="voz-nota">{voces.length ? "Se usan las voces en español de este equipo." : "Este equipo aún no muestra voces en español; se usará la que tenga."} También funciona con el lector de pantalla del equipo: VoiceOver, TalkBack, Narrador o NVDA.</p>
          <button type="button" className="tema-cerrar" onClick={() => { setAbierto(false); boton.current?.focus(); }}><Icono nombre="cerrar" tam={16} />Cerrar</button>
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ PDF de la ficha para la ciudadanía
type PdfListo = { archivo: Blob; nombre: string };

/**
 * «Descargar PDF» de la ficha. El PDF se prepara en cuanto el botón se ve en pantalla, para que al
 * tocarlo el celular pueda abrir enseguida su menú de compartir (guardar en Archivos, imprimir,
 * WhatsApp…). En una PC se descarga. En equipos modestos se prepara hasta que se toca.
 */
export function BotonPdf({ tramite, compacto }: { tramite: Tramite; compacto?: boolean }) {
  const { salud } = useDatos();
  const boton = useRef<HTMLButtonElement>(null);
  const [grande, setGrande] = useLetraGrande();
  const [pdf, setPdf] = useState<{ grande: boolean; listo: PdfListo } | null>(null);
  const [estado, setEstado] = useState<"" | "preparando" | "error" | "hecho">("");
  const promesa = useRef<{ grande: boolean; espera: Promise<PdfListo | null> } | null>(null);
  const institucion = salud?.institucion ?? "";
  const preparar = useCallback((): Promise<PdfListo | null> => {
    if (!promesa.current || promesa.current.grande !== grande) {
      setEstado("preparando");
      const requisitos = requisitosNumerados(tramite.requisitos ?? "").map((texto) => ({ texto, trae: false }));
      const para = grande;
      const espera = crearPdfDeFicha(tramite, requisitos, { nombre: "", modulo: "" }, { titulo: "Ficha de trámite", institucion, consulta: true, grande: para })
        .then((r) => { if (promesa.current?.espera === espera) { setPdf({ grande: para, listo: r }); setEstado(""); } return r; })
        .catch(() => { if (promesa.current?.espera === espera) { promesa.current = null; setEstado("error"); } return null; });
      promesa.current = { grande: para, espera };
    }
    return promesa.current.espera;
  }, [tramite, institucion, grande]);
  useEffect(() => {
    const el = boton.current;
    if (!el || document.documentElement.classList.contains("equipo-modesto")) return;
    if (typeof IntersectionObserver !== "function") { void preparar(); return; }
    const vigia = new IntersectionObserver((v) => { if (v.some((x) => x.isIntersecting)) { vigia.disconnect(); void preparar(); } }, { rootMargin: "240px" });
    vigia.observe(el);
    return () => vigia.disconnect();
  }, [preparar]);
  const alDia = pdf && pdf.grande === grande ? pdf.listo : null;
  const bajar = async () => {
    const listo = alDia ?? (await preparar());
    if (!listo) return;
    const como = await entregarArchivo(listo.archivo, listo.nombre, nombreAmable(tramite));
    if (como !== "cancelado") setEstado("hecho");
  };
  const rotulo = estado === "error" ? "Reintentar el PDF" : estado === "preparando" && !alDia ? "Preparando el PDF…" : "Descargar PDF";
  return (
    <span className={"pdf-grupo" + (compacto ? " compacto" : "")}>
      <button ref={boton} type="button" className={compacto ? "enlace-boton" : "boton boton-claro"} onClick={() => void bajar()} aria-busy={estado === "preparando"}
        title="La ficha en PDF: se guarda en el equipo o se comparte para imprimirla">
        <Icono nombre="pdf" tam={compacto ? 16 : 18} />{rotulo}
        {estado === "hecho" ? <span className="solo-lectores" role="status">PDF listo</span> : null}
      </button>
      <BotonLetraGrande grande={grande} alCambiar={setGrande} compacto={compacto} />
    </span>
  );
}

/** «Letra grande»: el PDF y la impresión salen con letra de 16 puntos, para personas mayores o con baja visión. */
export function BotonLetraGrande({ grande, alCambiar, compacto }: { grande: boolean; alCambiar(v: boolean): void; compacto?: boolean }) {
  return (
    <button type="button" className={"pdf-letra" + (grande ? " activo" : "") + (compacto ? " compacto" : "")} aria-pressed={grande} onClick={() => alCambiar(!grande)}
      title={grande ? "El PDF y la impresión salen en letra grande. Toque para volver a la letra normal." : "Que el PDF y la impresión salgan en letra grande"}>
      <Icono nombre="letra" tam={compacto ? 15 : 17} /><span>Letra grande</span>
    </button>
  );
}

/** «Agregar a mi carpeta»: junta varios trámites para llevarlos en un solo PDF. */
export function BotonCarpeta({ tramite, compacto }: { tramite: Tramite; compacto?: boolean }) {
  const carpeta = useCarpeta();
  if (tramite.numero == null) return null;
  const dentro = carpeta.tiene(tramite.id);
  const llena = !dentro && carpeta.llena;
  return (
    <button type="button" className={(compacto ? "enlace-boton" : "boton boton-claro") + " boton-carpeta" + (dentro ? " activo" : "")} aria-pressed={dentro} disabled={llena}
      title={dentro ? "Quitar este trámite de mi carpeta" : llena ? "La carpeta ya tiene seis trámites" : "Juntar varios trámites para llevarlos en un solo PDF"}
      onClick={() => carpeta.alternar({ id: tramite.id, numero: tramite.numero, nombre: nombreAmable(tramite), area: tramite.area })}>
      <Icono nombre="carpeta" tam={compacto ? 16 : 18} />{dentro ? "En mi carpeta" : llena ? "Carpeta llena" : "Agregar a mi carpeta"}
    </button>
  );
}

// ------------------------------------------------------------------ listas de opciones, pasos de guía y atajos
/** Lista de trámites para elegir, como en resultados, guías y catálogo. */

export function Opciones({ lista, actual, alElegir }: { lista: Opcion[]; actual?: number | null; alElegir(id: number): void }) {
  return (
    <ul className="lista-opciones">
      {lista.map((t) => (
        <li key={t.id}>
          <button className="opcion" type="button" aria-current={t.id === actual ? "true" : undefined} onClick={() => alElegir(t.id)}>
            <span className="opcion-numero">{t.numero ?? ""}</span>
            <span className="opcion-nombre">{nombreEnLinea(t.nombre)}</span>
            <span className="opcion-area">{t.area}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PasosDeGuia({ guia, alElegir }: { guia: Guia; alElegir(id: number): void }) {
  return (
    <ol className="pasos">
      {guia.pasos.map((p, i) => (
        <li key={i} className="paso">
          <h3>{p.titulo}</h3>
          {p.nota ? <p>{p.nota}</p> : null}
          {p.tramites.length ? <Opciones lista={p.tramites} alElegir={alElegir} /> : null}
        </li>
      ))}
    </ol>
  );
}

export function Atajos({ frases, alDecir }: { frases: string[]; alDecir(frase: string): void }) {
  if (!frases.length) return null;
  return <div className="atajos">{frases.map((f) => <button key={f} className="atajo" type="button" onClick={() => alDecir(f)}>{f}</button>)}</div>;
}

// ------------------------------------------------------------------ turno de atención y aviso de emergencia
/** Una respuesta del asistente en la mesa de atención (ventanilla). */

export interface Turno { clave: number; pregunta: string; respuesta: Respuesta | null; error: string }
export function AvisoDeEmergencia({ aviso }: { aviso: Respuesta["aviso"] }) {
  return aviso ? <div className="aviso-emergencia" role="alert"><p className="aviso-titulo">{aviso.titulo}</p><p>{aviso.texto}</p></div> : null;
}

interface Propiedades { turno: Turno; actual: number | null; alElegir(id: number, consulta: number | null): void; alAbrirGuia(id: number): void; alDecir(frase: string): void }

export function TurnoDeAtencion({ turno, actual, alElegir, alAbrirGuia, alDecir }: Propiedades) {
  const r = turno.respuesta;
  if (!r) return <article className="turno">{turno.pregunta ? <p className="turno-pregunta">{turno.pregunta}</p> : null}<p>{turno.error}</p></article>;
  const elegir = (id: number) => alElegir(id, null);
  return (
    <article className="turno">
      {turno.pregunta ? <p className="turno-pregunta">{turno.pregunta}</p> : null}
      <AvisoDeEmergencia aviso={r.aviso} />
      {r.texto ? <p>{r.texto}</p> : null}
      {r.tipo === "tramite" && r.tramite ? (
        <>
          {r.aspectos.map((a) => <div key={a.titulo} className="dato"><h4>{a.titulo}</h4><div className="texto-rico"><TextoRico texto={a.texto} /></div></div>)}
          <Opciones lista={[r.tramite]} actual={actual} alElegir={elegir} />
          {r.relacionados.length ? <><p className="titulo-menor">También puede ser</p><Opciones lista={r.relacionados} alElegir={elegir} /></> : null}
        </>
      ) : r.tipo === "guia" && r.guia ? (
        <>
          <button className="opcion opcion-guia" type="button" onClick={() => alAbrirGuia(r.guia!.id)}>
            <span className="opcion-numero">Guía</span><span className="opcion-nombre">{r.guia.titulo}</span><span className="opcion-area">{r.guia.pasos.length} pasos, en el panel de la derecha</span>
          </button>
          {r.opciones.length ? <><p className="titulo-menor">Trámites que coinciden con lo que escribiste</p><Opciones lista={r.opciones} alElegir={elegir} /></> : null}
        </>
      ) : r.tipo === "area" && r.area ? (
        <>
          <p className="titulo-menor">Domicilio, horario y trámites en el panel de la derecha.</p>
          {r.relacionados.length ? <><p className="titulo-menor">Trámites con ese nombre en otras áreas</p><Opciones lista={r.relacionados} alElegir={elegir} /></> : null}
        </>
      ) : r.opciones.length ? (
        <>
          {r.tipo === "orientacion" ? <p className="titulo-menor">Trámites municipales parecidos</p> : null}
          <Opciones lista={r.opciones} actual={actual} alElegir={elegir} />
        </>
      ) : null}
      {r.tipo === "mensaje" ? null : <Atajos frases={r.sugerencias} alDecir={alDecir} />}
    </article>
  );
}

// ------------------------------------------------------------------ código QR
/** Código QR dibujado como SVG (sin imágenes externas). */

type Generador = typeof import("qrcode-generator");
let generador: Generador | null = null;

/** La librería del QR se descarga la primera vez que se necesita (propuesta 15). */
export function QR({ texto, lado = 120 }: { texto: string; lado?: number }) {
  const [listo, setListo] = useState(Boolean(generador));
  useEffect(() => {
    if (generador) return;
    void import("qrcode-generator").then((m) => { generador = ((m as unknown as { default?: Generador }).default ?? m) as Generador; setListo(true); });
  }, []);
  if (!texto) return null;
  if (!listo || !generador) return <svg className="qr qr-cargando" viewBox="0 0 10 10" width={lado} height={lado} aria-hidden="true"><rect width="10" height="10" fill="#fff" /></svg>;
  const qrcode = generador;
  try {
    const qr = qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    const n = qr.getModuleCount();
    let trazo = "";
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) trazo += `M${c} ${f}h1v1h-1z`;
    return (
      <svg className="qr" xmlns="http://www.w3.org/2000/svg" viewBox={`-2 -2 ${n + 4} ${n + 4}`} width={lado} height={lado} role="img" aria-label="Código QR">
        <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" /><path d={trazo} fill="#000" />
      </svg>
    );
  } catch { return null; }
}
