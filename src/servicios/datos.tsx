// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Datos de la página: catálogo (en el motor), contenido editable (textos, configuración, frecuentes,
 * privacidad) y versión publicada. Revisa cada pocos minutos si se publicó un catálogo nuevo y lo
 * cambia sin recargar (propuesta 18). También registra el service worker para funcionar sin internet.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Salud } from "../modelos/tipos";
import { motor } from "./motor";
import type { Textos } from "./trato";

export interface Configuracion { institucion: string; dependencia: string; sistema: string; whatsapp: string; correo_reportes: string; quiosco_espera_segundos: number }
export interface Frecuentes { ciudadano: string[]; ventanilla: { numero: number; rotulo: string }[] }
export interface AvisoPrivacidad { actualizado: string; preliminar: boolean; simplificado: string[]; secciones: { titulo: string; parrafos: string[] }[] }
export interface Version {
  catalogo: string; contenido: string; fecha_catalogo: string; version_catalogo: string; tramites: number;
  aplicacion: string; publicado: string; frases_control: { aciertos: number; total: number }; repositorio?: string | null;
}
interface Contenido { configuracion: Configuracion; textos: Textos; frecuentes: Frecuentes; privacidad: AvisoPrivacidad }

export interface EstadoDatos {
  listo: boolean;
  error: string;
  contenido: Contenido | null;
  version: Version | null;
  salud: Salud | null;
  /** Cambia cada vez que se carga un catálogo nuevo: las pantallas que guardan resultados los vuelven a pedir. */
  revision: number;
  sinConexion: boolean;
  /** Aviso discreto de catálogo nuevo o de versión nueva de la página. */
  novedad: { tipo: "catalogo" | "aplicacion"; texto: string } | null;
  cerrarNovedad(): void;
  aplicarActualizacion(): void;
  reintentar(): void;
}

const Contexto = createContext<EstadoDatos | null>(null);
const URL_DATOS = (archivo: string) => new URL("datos/" + archivo, document.baseURI).href;
const CADA = 5 * 60 * 1000;

async function pedirJSON<T>(archivo: string, huella = ""): Promise<T> {
  const r = await fetch(URL_DATOS(archivo) + (huella ? "?v=" + huella : ""), { cache: huella ? "default" : "no-cache" });
  if (!r.ok) throw new Error(`No se pudo descargar ${archivo} (${r.status}).`);
  return (await r.json()) as T;
}

function armarSalud(base: Awaited<ReturnType<typeof motor.salud>>, c: Configuracion): Salud {
  const numero = String(c.whatsapp ?? "").replace(/\D/g, "");
  return {
    version: "", institucion: c.institucion, dependencia: c.dependencia, tramites: base.tramites, costos: base.costos, guias: base.guias,
    whatsapp: numero ? { numero, visible: c.whatsapp, enlace: "https://wa.me/" + numero } : null, prechequeo: true,
  };
}

export function ProveedorDeDatos({ children }: { children: ReactNode }) {
  const [contenido, setContenido] = useState<Contenido | null>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [salud, setSalud] = useState<Salud | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [sinConexion, setSinConexion] = useState(typeof navigator !== "undefined" && navigator.onLine === false);
  const [novedad, setNovedad] = useState<EstadoDatos["novedad"]>(null);
  const [intento, setIntento] = useState(0);
  const actual = useRef<Version | null>(null);
  const esperando = useRef<ServiceWorker | null>(null);

  const cargarTodo = useCallback(async (v: Version, esActualizacion: boolean) => {
    const anterior = actual.current;
    const nuevoCatalogo = !anterior || anterior.catalogo !== v.catalogo;
    const nuevoContenido = !anterior || anterior.contenido !== v.contenido;
    const [c] = await Promise.all([
      nuevoContenido ? pedirJSON<Contenido>("contenido.json", v.contenido) : Promise.resolve(null),
      nuevoCatalogo ? motor.cargar(URL_DATOS("catalogo.json"), v.catalogo) : Promise.resolve(null),
    ]);
    const conf = (c ?? contenido)?.configuracion;
    if (c) setContenido(c);
    if (nuevoCatalogo || c) setSalud(armarSalud(await motor.salud(), conf!));
    actual.current = v;
    setVersion(v);
    if (nuevoCatalogo) setRevision((n) => n + 1);
    if (esActualizacion && nuevoCatalogo) setNovedad({ tipo: "catalogo", texto: "Se actualizó el catálogo de trámites." });
  }, [contenido]);

  // Arranque.
  useEffect(() => {
    let vigente = true;
    setError("");
    pedirJSON<Version>("version.json")
      .then((v) => (vigente ? cargarTodo(v, false) : undefined))
      .catch((falla: unknown) => { if (vigente) setError(falla instanceof Error ? falla.message : "No se pudo cargar el catálogo."); });
    return () => { vigente = false; };
    // Solo al abrir la página (o al reintentar).
  }, [intento]); // eslint-disable-line react-hooks/exhaustive-deps

  // Revisión periódica de catálogo nuevo: cada 5 minutos, al volver a la pestaña y al recuperar la red.
  useEffect(() => {
    const revisar = async () => {
      if (document.hidden || !actual.current) return;
      try {
        const v = await pedirJSON<Version>("version.json");
        if (v.catalogo !== actual.current.catalogo || v.contenido !== actual.current.contenido) await cargarTodo(v, true);
        setSinConexion(false);
      } catch { setSinConexion(navigator.onLine === false); }
    };
    const reloj = setInterval(revisar, CADA);
    const alVolver = () => { if (!document.hidden) void revisar(); };
    const enLinea = () => { setSinConexion(false); void revisar(); };
    const fuera = () => setSinConexion(true);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", enLinea);
    window.addEventListener("offline", fuera);
    return () => { clearInterval(reloj); document.removeEventListener("visibilitychange", alVolver); window.removeEventListener("online", enLinea); window.removeEventListener("offline", fuera); };
  }, [cargarTodo]);

  // Service worker: guarda la página y el catálogo en el equipo (propuestas 11 y 12).
  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
    const avisar = (sw: ServiceWorker) => { esperando.current = sw; setNovedad({ tipo: "aplicacion", texto: "Hay una versión nueva de la página." }); };
    navigator.serviceWorker.register(new URL("sw.js", document.baseURI).href, { scope: "./" }).then((registro) => {
      if (registro.waiting && navigator.serviceWorker.controller) avisar(registro.waiting);
      registro.addEventListener("updatefound", () => {
        const nuevo = registro.installing;
        nuevo?.addEventListener("statechange", () => { if (nuevo.state === "installed" && navigator.serviceWorker.controller) avisar(nuevo); });
      });
      setInterval(() => { void registro.update().catch(() => undefined); }, 30 * 60 * 1000);
    }).catch(() => undefined);
    let recargando = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!recargando && esperando.current) { recargando = true; window.location.reload(); } });
  }, []);

  const valor = useMemo<EstadoDatos>(() => ({
    listo: Boolean(contenido && salud), error, contenido, version, salud, revision, sinConexion, novedad,
    cerrarNovedad: () => setNovedad(null),
    aplicarActualizacion: () => {
      if (esperando.current) esperando.current.postMessage({ tipo: "activar" });
      else window.location.reload();
    },
    reintentar: () => setIntento((n) => n + 1),
  }), [contenido, error, version, salud, revision, sinConexion, novedad]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useDatos(): EstadoDatos {
  const c = useContext(Contexto);
  if (!c) throw new Error("useDatos fuera del proveedor");
  return c;
}
