// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Chat interno del personal: avisos generales, un canal por área y mensajes directos, con archivos
 * (PDF, Word, Excel), fichas de trámite y formatos de solicitud. Solo entra quien tiene cuenta aprobada
 * por el administrador. Los datos viven en el servicio configurado en config.ts, no en esta página.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Icono } from "../componentes/Iconos";
import { Encabezado, type EnlaceMenu } from "../componentes/Marco";
import { Dialogo } from "../componentes/Piezas";
import type { Opcion, Tramite } from "../modelos/tipos";
import { motor } from "../servicios/motor";
import { useDatos } from "../servicios/datos";
import { enlaceDeFormato, enlaceDeTramite } from "../utiles/formato";
import { HOJAS, useHojas } from "../utiles/texto";
import { PESO_MAXIMO, TIPOS } from "./config";
import { SONIDOS, elegirSonido, permisoDelEquipo, puedeSonar, sonar, sonidoElegido, type Sonido } from "./sonidos";
import { apagarAvisos, atenderAvisos, avisosEncendidos, encenderAvisos, revisarAvisos, salirDelChat, useAvisos } from "./avisos";
import { limpiarCodigo, resolver, type RetoResuelto } from "./robot";
import { admin, chat, cuentas, enClaro, type Area, type Conversacion, type Mensaje, type Perfil, type Session } from "./servicio";
import "./chat.css";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
const dia = (iso: string) => {
  const d = new Date(iso), hoy = new Date(), ayer = new Date(Date.now() - 86400000);
  if (d.toDateString() === hoy.toDateString()) return "Hoy";
  if (d.toDateString() === ayer.toDateString()) return "Ayer";
  return d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}) });
};
const cuando = (iso: string | null) => !iso ? "" : new Date(iso).toDateString() === new Date().toDateString() ? hora(iso) : new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
const peso = (b: number) => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1024 / 1024).toFixed(1) + " MB";
const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Encender o apagar las notificaciones de este dispositivo. */
function useInterruptor() {
  const estado = useAvisos();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const cambiar = async () => {
    setOcupado(true); setError("");
    try { await (estado === "encendido" ? apagarAvisos() : encenderAvisos()); } catch (x) { setError(enClaro(x)); }
    setOcupado(false);
  };
  return { estado, ocupado, error, cambiar };
}
const AYUDA_AVISOS = {
  viendo: "Comprobando este dispositivo…",
  sin: "Este navegador no tiene notificaciones. Use Chrome, Edge, Firefox o Safari actualizados.",
  instalar: "En iPhone y iPad: toque Compartir, «Agregar a inicio», abra la página desde ese icono y actívelas ahí.",
  bloqueado: "Están bloqueadas para esta página. Permítalas en los ajustes del navegador (el candado junto a la dirección) y recargue.",
  apagado: "Llegarán a la bandeja de este equipo, aunque la página esté cerrada: mensajes directos, avisos generales, el canal General y el de su área.",
  encendido: "Activadas. Llegan a la bandeja: mensajes directos, avisos generales, el canal General y el de su área.",
} as const;

function NotificacionesDelDispositivo() {
  const { estado, ocupado, error, cambiar } = useInterruptor();
  return (
    <div className="chat-avisos">
      <button type="button" role="switch" aria-checked={estado === "encendido"} disabled={ocupado || (estado !== "apagado" && estado !== "encendido")} onClick={() => void cambiar()}>
        <strong>Notificaciones del dispositivo</strong><span className="chat-palanca" aria-hidden="true" />
      </button>
      <small role="status">{error || (ocupado ? "Un momento…" : AYUDA_AVISOS[estado])}</small>
    </div>
  );
}

/** La invitación en la lista, mientras este dispositivo no las tenga activas. */
function InvitarAvisos() {
  const { estado, ocupado, error, cambiar } = useInterruptor();
  const [visto, setVisto] = useState(() => { try { return localStorage.getItem("ac-chat-avisos-visto") === "si"; } catch { return false; } });
  if (visto || (estado !== "apagado" && estado !== "instalar")) return null;
  return (
    <section className="chat-invitar" aria-label="Notificaciones del dispositivo">
      <strong>Reciba los mensajes en este dispositivo</strong>
      <small role="status">{error || AYUDA_AVISOS[estado]}</small>
      <div>
        {estado === "apagado" ? <button type="button" className="boton" disabled={ocupado} onClick={() => void cambiar()}>{ocupado ? "Un momento…" : "Activar notificaciones"}</button> : null}
        <button type="button" className="chat-enlace" onClick={() => { setVisto(true); try { localStorage.setItem("ac-chat-avisos-visto", "si"); } catch { /* sin almacén */ } }}>Ahora no</button>
      </div>
    </section>
  );
}

/** El botón de la barra para elegir el sonido de alerta. En el chat ocupa el lugar de la lectura en voz alta. */
function SonidoDeAlerta({ conCuenta }: { conCuenta: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState<Sonido>(sonidoElegido);
  const [nota, setNota] = useState("");
  const elegir = async (clave: Sonido) => {
    setNota("");
    if (clave === "equipo") {
      const permiso = await permisoDelEquipo();
      if (permiso === "no") { setNota("Este equipo tiene bloqueados los avisos de esta página. Actívelos en los ajustes del navegador (el candado junto a la dirección) y vuelva a elegirlo."); return; }
      if (permiso === "sin") { setNota("Este navegador no deja usar el sonido del equipo. En iPhone y iPad, primero agregue la página a la pantalla de inicio y ábrala desde ahí."); return; }
    }
    setElegido(clave); elegirSonido(clave); sonar(clave);
  };
  const caja = useRef<HTMLDivElement>(null); const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: Event) => { if (!(e.target instanceof Node && caja.current?.contains(e.target))) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setAbierto(false); boton.current?.focus(); } };
    document.addEventListener("pointerdown", fuera); document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);
  return (
    <div className="selector-tema selector-sonido" ref={caja}>
      <button type="button" ref={boton} className="tema-boton boton-letra boton-voz-barra" aria-haspopup="dialog" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}
        aria-label="Notificaciones y sonido de alerta del chat" title="Notificaciones y sonido"><Icono nombre="campana" tam={18} /></button>
      {abierto ? (
        <div className="tema-panel chat-sonidos" role="dialog" aria-label="Notificaciones y sonido de alerta">
          {conCuenta ? <NotificacionesDelDispositivo /> : null}
          <p className="tema-panel-titulo">Sonido de alerta</p>
          <p className="chat-nota">Suena cuando llega un mensaje. Toque uno para oírlo y dejarlo elegido.</p>
          <div role="radiogroup" aria-label="Sonido de alerta">
            {SONIDOS.map(([clave, nombre, detalle]) => (
              <button key={clave} type="button" role="radio" aria-checked={elegido === clave} onClick={() => void elegir(clave)}>
                <span className="chat-sonido-punto" aria-hidden="true" /><span><strong>{nombre}</strong><small>{detalle}</small></span><Icono nombre="bocina" tam={16} />
              </button>
            ))}
          </div>
          {nota ? <p className="chat-nota chat-sonido-aviso" role="alert">{nota}</p> : null}
          <button type="button" className="tema-cerrar" onClick={() => { setAbierto(false); boton.current?.focus(); }}><Icono nombre="cerrar" tam={16} />Cerrar</button>
        </div>
      ) : null}
    </div>
  );
}

function Aviso({ texto, bien }: { texto: string; bien?: boolean }) {
  return texto ? <p className={"chat-aviso" + (bien ? " bien" : "")} role={bien ? "status" : "alert"}>{texto}</p> : null;
}

// ------------------------------------------------------------------------------------------ entrada
/**
 * La casilla «No soy un robot»: pide un reto al servidor y lo resuelve en este equipo. El servidor
 * vuelve a comprobarlo al crear la cuenta, así que saltarse la casilla no sirve de nada.
 */
function NoSoyRobot({ vuelta, alCambiar }: { vuelta: number; alCambiar(r: RetoResuelto | null): void }) {
  const [estado, setEstado] = useState<"libre" | "comprobando" | "listo" | "falla">("libre");
  const turno = useRef(0);
  const avisar = useRef(alCambiar); avisar.current = alCambiar;
  // Cada intento de registro gasta la comprobación: la casilla vuelve a quedar libre.
  useEffect(() => { turno.current++; setEstado("libre"); avisar.current(null); return () => { turno.current++; }; }, [vuelta]);
  const marcar = async () => {
    if (estado === "comprobando") return;
    const mio = ++turno.current;
    if (estado === "listo") { setEstado("libre"); avisar.current(null); return; }
    setEstado("comprobando");
    try {
      const resuelto = await resolver(await cuentas.reto(), () => turno.current === mio);
      if (turno.current !== mio) return;
      if (!resuelto) throw new Error("sin resolver");
      setEstado("listo"); avisar.current(resuelto);
      // El reto vence a los diez minutos: medio minuto antes, la casilla se desmarca sola.
      window.setTimeout(() => { if (turno.current === mio) { setEstado("libre"); avisar.current(null); } }, Math.max(5000, resuelto.v * 1000 - Date.now() - 30000));
    } catch { if (turno.current === mio) { setEstado("falla"); avisar.current(null); } }
  };
  return (
    <div className="chat-robot" data-estado={estado}>
      <button type="button" role="checkbox" aria-checked={estado === "listo"} aria-busy={estado === "comprobando"} onClick={() => void marcar()}>
        <span className="chat-robot-caja" aria-hidden="true">{estado === "listo" ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : null}</span>
        <span>No soy un robot</span>
      </button>
      <small role="status">{estado === "comprobando" ? "Comprobando…" : estado === "listo" ? "Comprobado" : estado === "falla" ? "No se pudo comprobar. Revise su internet y toque otra vez." : "Toque la casilla"}</small>
    </div>
  );
}

function Entrada({ areas }: { areas: Area[] }) {
  const [modo, setModo] = useState<"entrar" | "crear">("entrar");
  const [reto, setReto] = useState<RetoResuelto | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");
  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? "");
    setError(""); setHecho(""); setOcupado(true);
    try {
      if (modo === "entrar") await cuentas.entrar(v("correo"), v("clave"));
      else {
        if (v("nombre").trim().length < 6 || !/\s/.test(v("nombre").trim())) throw new Error("__Escriba su nombre completo, con apellidos.");
        if (v("clave").length < 10) throw new Error("__La contraseña debe tener al menos 10 letras o números.");
        if (v("clave") !== v("clave2")) throw new Error("__Las dos contraseñas no son iguales.");
        if (limpiarCodigo(v("codigo")).length < 6) throw new Error("__Escriba el código de invitación que le dio el administrador.");
        if (!reto) throw new Error("__Marque la casilla «No soy un robot».");
        setVuelta((n) => n + 1);
        const r = await cuentas.registrar({ correo: v("correo"), clave: v("clave"), nombre: v("nombre"), area_id: Number(v("area")) || null, puesto: v("puesto"), reto, codigo: v("codigo") });
        if (r === "confirmar") { setHecho("Su solicitud quedó registrada. Podrá entrar cuando el administrador la apruebe."); setModo("entrar"); }
      }
    } catch (x) { const m = String((x as Error).message ?? ""); setError(m.startsWith("__") ? m.slice(2) : enClaro(x)); }
    setOcupado(false);
  };
  return (
    <main className="chat-entrada">
      <section className="chat-tarjeta">
        <h1>Chat interno</h1>
        <p className="chat-nota">Para el personal del H. Ayuntamiento. Cada cuenta la aprueba el administrador antes de poder leer o escribir.</p>
        <div className="chat-pestanas" role="tablist">
          <button type="button" role="tab" aria-selected={modo === "entrar"} onClick={() => { setModo("entrar"); setError(""); }}>Entrar</button>
          <button type="button" role="tab" aria-selected={modo === "crear"} onClick={() => { setModo("crear"); setError(""); setHecho(""); }}>Pedir una cuenta</button>
        </div>
        <form onSubmit={enviar} className="chat-forma">
          {modo === "crear" ? <>
            <label>Nombre completo<input className="campo" name="nombre" required maxLength={80} autoComplete="name" /></label>
            <label>Área donde trabaja
              <select className="campo" name="area" defaultValue=""><option value="">No aparece en la lista</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
            <label>Puesto o módulo<input className="campo" name="puesto" maxLength={80} placeholder="Por ejemplo: Ventanilla 3" /></label>
          </> : null}
          <label>Correo<input className="campo" name="correo" type="email" required maxLength={120} autoComplete="username" /></label>
          <label>Contraseña<input className="campo" name="clave" type="password" required minLength={modo === "crear" ? 10 : 1} maxLength={72} autoComplete={modo === "crear" ? "new-password" : "current-password"} /></label>
          {modo === "crear" ? <>
            <label>Repita la contraseña<input className="campo" name="clave2" type="password" required maxLength={72} autoComplete="new-password" /></label>
            <label>Código de invitación<input className="campo chat-codigo" name="codigo" required maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Se lo da el administrador" /></label>
            <NoSoyRobot vuelta={vuelta} alCambiar={setReto} />
          </> : null}
          <Aviso texto={error} /><Aviso texto={hecho} bien />
          <button className="boton" type="submit" disabled={ocupado}>{ocupado ? "Un momento…" : modo === "entrar" ? "Entrar" : "Enviar solicitud"}</button>
          {modo === "entrar" ? <p className="chat-nota">¿Olvidó su contraseña? Pida al administrador una contraseña temporal.</p> : null}
        </form>
      </section>
    </main>
  );
}

function Espera({ perfil, alRevisar }: { perfil: Perfil | null; alRevisar(): void }) {
  const suspendida = perfil?.estado === "suspendido";
  return (
    <main className="chat-entrada">
      <section className="chat-tarjeta">
        <h1>{suspendida ? "Cuenta suspendida" : "Su cuenta espera aprobación"}</h1>
        <p>{suspendida ? "El administrador suspendió esta cuenta. Si cree que es un error, comuníquese con él."
          : `${perfil?.nombre ?? "Su solicitud"}: el administrador debe aprobarla antes de que pueda leer o escribir. No necesita hacer nada más.`}</p>
        <p className="chat-acciones">{suspendida ? null : <button className="boton" type="button" onClick={alRevisar}><Icono nombre="actualizar" tam={18} />Revisar de nuevo</button>}
          <button className="boton boton-claro" type="button" onClick={() => void salirDelChat(cuentas.salir)}>Cerrar sesión</button></p>
      </section>
    </main>
  );
}

// ------------------------------------------------------------------------------------------ piezas del hilo
const fichas = new Map<number, Promise<Tramite | null>>();
function FichaEnMensaje({ numero }: { numero: number }) {
  const { listo } = useDatos();
  const [t, setT] = useState<Tramite | null | undefined>(undefined);
  useEffect(() => {
    if (!listo) return;
    let vivo = true;
    if (!fichas.has(numero)) fichas.set(numero, motor.tramitePorNumero(numero).catch(() => null));
    void fichas.get(numero)!.then((x) => vivo && setT(x));
    return () => { vivo = false; };
  }, [numero, listo]);
  const formato = t ? enlaceDeFormato(t.formato) : "";
  return (
    <div className="chat-ficha">
      <span className="chat-ficha-numero">Trámite {numero}</span>
      <strong>{t === undefined ? "Cargando…" : t ? t.nombre : "Este trámite ya no está en el catálogo"}</strong>
      {t ? <span className="chat-ficha-area">{t.area}</span> : null}
      {t ? <span className="chat-ficha-enlaces"><a href={enlaceDeTramite(numero)} target="_blank" rel="noopener">Abrir la ficha</a>
        {formato ? <a href={formato} target="_blank" rel="noopener">Descargar el formato</a> : null}</span> : null}
    </div>
  );
}

function Adjunto({ m }: { m: Mensaje }) {
  const [error, setError] = useState("");
  // Se descarga con un enlace temporal; no se abre una ventana nueva (los navegadores las bloquean si no nacen del toque).
  const abrir = async () => {
    setError("");
    try { const a = document.createElement("a"); a.href = await chat.enlaceDeAdjunto(m); a.download = m.adj_nombre ?? ""; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }
    catch (x) { setError(enClaro(x)); }
  };
  return (
    <>
      <button type="button" className="chat-adjunto" onClick={() => void abrir()} title="Descargar">
        <Icono nombre={/\.pdf$/i.test(m.adj_nombre ?? "") ? "pdf" : "documento"} tam={22} />
        <span><b>{m.adj_nombre}</b><small>{m.adj_clase === "formato" ? "Formato de solicitud · " : ""}{peso(m.adj_tamano ?? 0)}</small></span>
        <Icono nombre="descargar" tam={18} />
      </button>
      <Aviso texto={error} />
    </>
  );
}

function ElegirTramite({ abierto, alCerrar, alElegir }: { abierto: boolean; alCerrar(): void; alElegir(numero: number): void }) {
  const [q, setQ] = useState(""); const [lista, setLista] = useState<Opcion[]>([]);
  useEffect(() => {
    if (!abierto || q.trim().length < 2) { setLista([]); return; }
    let vivo = true;
    const reloj = window.setTimeout(async () => {
      const n = Number(q.trim());
      const r = Number.isInteger(n) && n > 0 ? await motor.tramitePorNumero(n).then((t) => (t ? [t as Opcion] : [])) : (await motor.sugerencias(q, 8)).sugerencias;
      if (vivo) setLista(r.filter((o) => o.numero));
    }, 180);
    return () => { vivo = false; window.clearTimeout(reloj); };
  }, [q, abierto]);
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Enviar la ficha de un trámite" clase="chat-dialogo">
      <input className="campo" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o número del trámite" aria-label="Buscar trámite" />
      <ul className="chat-elegir">
        {lista.map((o) => <li key={o.id}><button type="button" onClick={() => { alElegir(o.numero!); setQ(""); alCerrar(); }}><b>{o.numero}</b><span>{o.nombre}<small>{o.area}</small></span></button></li>)}
        {q.trim().length >= 2 && !lista.length ? <li className="chat-nota">Sin resultados.</li> : null}
      </ul>
    </Dialogo>
  );
}

// ------------------------------------------------------------------------------------------ personal (administrador)
function Personal({ personas, areas, yo, alCambiar }: { personas: Perfil[]; areas: Area[]; yo: Perfil; alCambiar(): void }) {
  const [ver, setVer] = useState<Perfil["estado"]>("pendiente");
  const [error, setError] = useState(""); const [hecho, setHecho] = useState("");
  const area = (id: number | null) => areas.find((a) => a.id === id)?.nombre ?? "Sin área";
  const hacer = async (f: () => Promise<void>, dicho: string) => { setError(""); setHecho(""); try { await f(); setHecho(dicho); alCambiar(); } catch (x) { setError(enClaro(x)); } };
  const clave = (p: Perfil) => {
    const c = window.prompt(`Contraseña temporal para ${p.nombre} (10 letras o números como mínimo). Désela en persona y pídale cambiarla en «Mi cuenta».`);
    if (c) void hacer(() => admin.claveTemporal(p.id, c), "Contraseña temporal puesta.");
  };
  const lista = personas.filter((p) => p.estado === ver);
  const cuenta = (e: Perfil["estado"]) => personas.filter((p) => p.estado === e).length;
  // El código de invitación: sin él nadie puede pedir una cuenta.
  const [codigo, setCodigo] = useState("");
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { let vivo = true; admin.invitacion().then((c) => { if (vivo) setCodigo(c); }).catch(() => undefined); return () => { vivo = false; }; }, []);
  const conGuion = codigo.length === 10 ? codigo.slice(0, 5) + "-" + codigo.slice(5) : codigo;
  const copiar = async () => { try { await navigator.clipboard.writeText(conGuion); setCopiado(true); window.setTimeout(() => setCopiado(false), 2500); } catch { setError("No se pudo copiar. Anótelo a mano."); } };
  const cambiarCodigo = async () => {
    if (!window.confirm("¿Cambiar el código de invitación? El anterior dejará de servir para pedir cuentas.")) return;
    setError(""); setHecho("");
    try { setCodigo(await admin.invitacionNueva()); setHecho("Código de invitación cambiado."); } catch (x) { setError(enClaro(x)); }
  };
  return (
    <section className="chat-personal">
      <h2>Personal del chat</h2>
      <div className="chat-invitacion">
        <div><strong>Código de invitación</strong><small>Quien pida una cuenta debe escribirlo. Compártalo solo con el personal; si se filtra, cámbielo.</small></div>
        <code aria-label="Código de invitación">{conGuion || "…"}</code>
        <div className="chat-acciones">
          <button className="boton boton-claro" type="button" onClick={() => void copiar()} disabled={!codigo}>{copiado ? "Copiado" : "Copiar"}</button>
          <button className="boton boton-claro" type="button" onClick={() => void cambiarCodigo()} disabled={!codigo}>Cambiar código</button>
        </div>
      </div>
      <div className="chat-pestanas" role="tablist">
        {(["pendiente", "aprobado", "suspendido"] as const).map((e) => <button key={e} type="button" role="tab" aria-selected={ver === e} onClick={() => setVer(e)}>
          {e === "pendiente" ? "Por aprobar" : e === "aprobado" ? "Aprobados" : "Suspendidos"} ({cuenta(e)})</button>)}
      </div>
      <Aviso texto={error} /><Aviso texto={hecho} bien />
      {!lista.length ? <p className="chat-nota">{ver === "pendiente" ? "No hay solicitudes por aprobar." : "Nadie en esta lista."}</p> : null}
      <ul className="chat-gente">
        {lista.map((p) => (
          <li key={p.id}>
            <div><strong>{p.nombre}</strong>{p.rol === "admin" ? <span className="chat-marca">Administrador</span> : null}
              <small>{p.correo}</small><small>{area(p.area_id)}{p.puesto ? " · " + p.puesto : ""}</small>
              <small>Solicitó el {new Date(p.creado).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}</small></div>
            <div className="chat-acciones">
              {p.estado !== "aprobado" ? <button className="boton" type="button" onClick={() => void hacer(() => admin.cambiar(p.id, { estado: "aprobado" }), p.nombre + " ya puede entrar.")}>Aprobar</button> : null}
              {p.estado === "aprobado" && p.id !== yo.id ? <button className="boton boton-claro" type="button" onClick={() => void hacer(() => admin.cambiar(p.id, { estado: "suspendido" }), "Cuenta suspendida.")}>Suspender</button> : null}
              {p.estado === "aprobado" && p.id !== yo.id ? <button className="boton boton-claro" type="button" onClick={() => { if (window.confirm(p.rol === "admin" ? `¿Quitar a ${p.nombre} como administrador?` : `¿Hacer administrador a ${p.nombre}? Podrá aprobar cuentas y publicar avisos.`)) void hacer(() => admin.cambiar(p.id, { rol: p.rol === "admin" ? "personal" : "admin" }), "Listo."); }}>{p.rol === "admin" ? "Quitar administrador" : "Hacer administrador"}</button> : null}
              {p.estado === "aprobado" ? <button className="boton boton-claro" type="button" onClick={() => clave(p)}>Contraseña temporal</button> : null}
              {p.id !== yo.id && p.estado !== "aprobado" ? <button className="boton boton-claro" type="button" onClick={() => { if (window.confirm(`¿Eliminar la cuenta de ${p.nombre}? Se borran también sus mensajes. No se puede deshacer.`)) void hacer(() => admin.eliminar(p.id), "Cuenta eliminada."); }}>Eliminar</button> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------------------------------ sala
const PERSONAL = "#personal";

function Sala({ yo, areas }: { yo: Perfil; areas: Area[] }) {
  const [parametros, setParametros] = useSearchParams();
  const [personas, setPersonas] = useState<Perfil[]>([]);
  const [convs, setConvs] = useState<Conversacion[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [hayMas, setHayMas] = useState(false);
  const [enterados, setEnterados] = useState<{ mensaje_id: number; usuario_id: string }[]>([]);
  const [filtro, setFiltro] = useState("");
  const [todas, setTodas] = useState(false);
  const [nueva, setNueva] = useState(false);
  const [elegirFicha, setElegirFicha] = useState(false);
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [esFormato, setEsFormato] = useState(false);
  const [ficha, setFicha] = useState<number | null>(() => Number(parametros.get("ficha")) || null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [conectado, setConectado] = useState(false);
  const abiertaRef = useRef<string | null>(null); abiertaRef.current = abierta;
  const convsRef = useRef<Conversacion[]>([]); convsRef.current = convs;
  const fondo = useRef<HTMLDivElement>(null);
  const campoArchivo = useRef<HTMLInputElement>(null);
  const esAdmin = yo.rol === "admin";
  const persona = useMemo(() => new Map(personas.map((p) => [p.id, p])), [personas]);
  const nombreDe = (id: string | null) => (id ? persona.get(id)?.nombre : "") || "Alguien que ya no está";
  const areaDe = (id: number | null) => areas.find((a) => a.id === id)?.nombre ?? "";

  const cargarLista = useCallback(async () => {
    try { const [c, p] = await Promise.all([chat.conversaciones(), chat.personas()]); setConvs(c); setPersonas(p); } catch { /* se reintenta sola */ }
  }, []);
  const pendiente = useRef(0);
  const cargarListaPronto = useCallback(() => { window.clearTimeout(pendiente.current); pendiente.current = window.setTimeout(() => void cargarLista(), 350); }, [cargarLista]);

  const alFondo = () => window.requestAnimationFrame(() => { const f = fondo.current; if (f) f.scrollTop = f.scrollHeight; });
  const cargarHilo = useCallback(async (id: string) => {
    try {
      const m = await chat.mensajes(id);
      if (abiertaRef.current !== id) return;
      setMensajes(m); setHayMas(m.length >= 40); alFondo();
      const e = await chat.misEnterados(m.map((x) => x.id));
      if (abiertaRef.current !== id) return;
      setEnterados(e);
      const ultimo = m[m.length - 1]; if (ultimo) { await chat.marcarLeido(id, ultimo.id); cargarListaPronto(); }
    } catch (x) { setError(enClaro(x)); }
  }, [cargarListaPronto]);

  useEffect(() => {
    void cargarLista();
    const dejar = chat.escuchar((m) => {
      if (m.conversacion_id === abiertaRef.current) {
        setMensajes((v) => (v.some((x) => x.id === m.id) ? v : [...v, m])); alFondo();
        if (document.visibilityState === "visible") void chat.marcarLeido(m.conversacion_id, m.id);
      }
      if (m.autor !== yo.id && (m.conversacion_id !== abiertaRef.current || document.visibilityState !== "visible")) {
        // Con las notificaciones encendidas, el tono del equipo ya lo pone la notificación misma.
        // Los canales de otras áreas no mandan avisos a la bandeja (la misma regla que aplica el servidor).
        const c = convsRef.current.find((x) => x.id === m.conversacion_id);
        const leToca = c?.tipo !== "canal" || c.area_id === null || c.area_id === yo.area_id;
        if (sonidoElegido() !== "equipo" || (leToca && !avisosEncendidos())) sonar();
      }
      cargarListaPronto();
    }, (id) => { setMensajes((v) => v.filter((x) => x.id !== id)); cargarListaPronto(); }, () => { setConectado(true); void cargarLista(); });
    const alVolver = () => { if (document.visibilityState === "visible") { void cargarLista(); const a = abiertaRef.current; if (a && a !== PERSONAL) void cargarHilo(a); } };
    const reloj = window.setInterval(() => void cargarLista(), 45_000);
    document.addEventListener("visibilitychange", alVolver); window.addEventListener("online", alVolver);
    return () => { dejar(); window.clearInterval(reloj); document.removeEventListener("visibilitychange", alVolver); window.removeEventListener("online", alVolver); };
  }, [cargarLista, cargarListaPronto, cargarHilo, yo.id, yo.area_id]);

  const abrir = (id: string | null) => {
    setAbierta(id); setMensajes([]); setEnterados([]); setError(""); setTexto(""); setArchivo(null); setEsFormato(false);
    abiertaRef.current = id;
    if (id && id !== PERSONAL) void cargarHilo(id);
  };
  const abrirRef = useRef(abrir); abrirRef.current = abrir;
  useEffect(() => { void revisarAvisos(); }, [yo.id]);
  useEffect(() => {
    const viendo = (c: string) => c === abiertaRef.current && document.visibilityState === "visible";
    return atenderAvisos(viendo, (c) => !viendo(c) && puedeSonar(), (c) => { if (c !== abiertaRef.current) abrirRef.current(c); });
  }, []);
  // Al tocar una notificación con la página cerrada, se llega con la conversación en la dirección.
  const pedida = parametros.get("abrir");
  useEffect(() => { if (pedida && convs.some((c) => c.id === pedida)) { abrirRef.current(pedida); setParametros({}, { replace: true }); } }, [pedida, convs, setParametros]);
  const sinLeerTotal = convs.reduce((s, c) => s + Number(c.sin_leer || 0), 0);
  useEffect(() => { document.title = (sinLeerTotal ? `(${sinLeerTotal}) ` : "") + "Chat interno — Atención Ciudadana"; }, [sinLeerTotal]);

  const conv = convs.find((c) => c.id === abierta) ?? null;
  const tituloDe = (c: Conversacion) => c.tipo === "directa" ? nombreDe(c.otro) : c.titulo;
  const puedeEscribir = conv ? conv.tipo !== "avisos" || esAdmin : false;

  const enviar = async () => {
    if (!conv || enviando || !(texto.trim() || archivo || ficha)) return;
    setEnviando(true); setError("");
    try {
      const m = await chat.enviar({ conversacion_id: conv.id, texto, tramite_id: ficha, archivo, clase: esFormato ? "formato" : "documento" });
      setMensajes((v) => (v.some((x) => x.id === m.id) ? v : [...v, m])); alFondo();
      setTexto(""); setArchivo(null); setEsFormato(false);
      if (ficha) { setFicha(null); if (parametros.has("ficha")) setParametros({}, { replace: true }); }
      cargarListaPronto();
    } catch (x) { setError(enClaro(x)); }
    setEnviando(false);
  };
  const elegirArchivo = (f: File | null) => {
    setError("");
    if (!f) { setArchivo(null); return; }
    if (!TIPOS[(f.name.split(".").pop() ?? "").toLowerCase()]) { setError("Ese tipo de archivo no se acepta. Use PDF, Word (.docx) o Excel (.xlsx)."); return; }
    if (f.size > PESO_MAXIMO) { setError("El archivo pesa más de 10 MB."); return; }
    setArchivo(f);
  };
  const anteriores = async () => {
    if (!conv || !mensajes.length) return;
    const f = fondo.current; const alto = f?.scrollHeight ?? 0;
    const m = await chat.mensajes(conv.id, mensajes[0]!.id).catch(() => []);
    setHayMas(m.length >= 40); setMensajes((v) => [...m, ...v]);
    window.requestAnimationFrame(() => { if (f) f.scrollTop = f.scrollHeight - alto; });
  };
  const borrar = async (m: Mensaje) => { if (!window.confirm("¿Borrar este mensaje para todos?")) return; try { await chat.borrar(m); setMensajes((v) => v.filter((x) => x.id !== m.id)); cargarListaPronto(); } catch (x) { setError(enClaro(x)); } };
  const marcarEnterado = async (m: Mensaje) => { try { await chat.enterado(m.id); setEnterados((v) => [...v, { mensaje_id: m.id, usuario_id: yo.id }]); } catch (x) { setError(enClaro(x)); } };
  const directaCon = async (p: Perfil) => { setNueva(false); try { const id = await chat.abrirDirecta(p.id); await cargarLista(); abrir(id); } catch (x) { setError(enClaro(x)); } };

  // ---- la lista, por secciones
  const f = sinAcentos(filtro.trim());
  const pasa = (c: Conversacion) => !f || sinAcentos(tituloDe(c)).includes(f);
  const avisos = convs.filter((c) => c.tipo === "avisos");
  const canales = convs.filter((c) => c.tipo === "canal" && pasa(c)).sort((a, b) => {
    const peso = (c: Conversacion) => (c.area_id === null ? 0 : c.area_id === yo.area_id ? 1 : 2);
    return peso(a) - peso(b) || (b.ultimo_creado ?? "").localeCompare(a.ultimo_creado ?? "") || a.titulo.localeCompare(b.titulo, "es");
  });
  const canalesVisibles = todas || f ? canales : canales.filter((c) => c.area_id === null || c.area_id === yo.area_id || c.ultimo_id || c.id === abierta);
  const directas = convs.filter((c) => c.tipo === "directa" && (c.ultimo_id || c.id === abierta) && pasa(c)).sort((a, b) => (b.ultimo_creado ?? "").localeCompare(a.ultimo_creado ?? ""));
  const porAprobar = personas.filter((p) => p.estado === "pendiente").length;
  const aprobados = personas.filter((p) => p.estado === "aprobado" && p.id !== yo.id);

  const fila = (c: Conversacion, icono: string) => (
    <li key={c.id}>
      <button type="button" className={"chat-fila" + (c.id === abierta ? " actual" : "")} onClick={() => abrir(c.id)} aria-current={c.id === abierta ? "true" : undefined}>
        {c.tipo === "directa" ? <span className="chat-inicial" aria-hidden="true">{iniciales(tituloDe(c))}</span> : <span className="chat-inicial canal" aria-hidden="true"><Icono nombre={icono} tam={18} /></span>}
        <span className="chat-fila-texto"><b>{tituloDe(c)}</b>
          <small>{c.ultimo_texto ? (c.ultimo_autor === yo.id ? "Usted: " : c.tipo !== "directa" ? nombreDe(c.ultimo_autor).split(" ")[0] + ": " : "") + c.ultimo_texto : c.tipo === "directa" ? areaDe(persona.get(c.otro ?? "")?.area_id ?? null) : "Sin mensajes todavía"}</small></span>
        <span className="chat-fila-fin"><small>{cuando(c.ultimo_creado)}</small>{Number(c.sin_leer) ? <span className="chat-cuenta" aria-label={c.sin_leer + " sin leer"}>{c.sin_leer}</span> : null}</span>
      </button>
    </li>
  );

  let diaAnterior = "";
  const cuerpo: ReactNode = abierta === PERSONAL && esAdmin
    ? <div className="chat-hilo"><header className="chat-cabeza"><button type="button" className="chat-volver" onClick={() => abrir(null)} aria-label="Volver a la lista"><Icono nombre="atras" tam={22} /></button><div><h2>Personal</h2><small>Aprobar, suspender y contraseñas temporales</small></div></header>
        <div className="chat-mensajes"><Personal personas={personas} areas={areas} yo={yo} alCambiar={() => void cargarLista()} /></div></div>
    : !conv ? <div className="chat-hilo chat-vacio"><Icono nombre="correo" tam={40} /><h2>Elija una conversación</h2><p>Los avisos, los canales de cada área y sus mensajes directos están en la lista.</p>
        {ficha ? <p className="chat-aviso bien">Trámite {ficha} listo para enviar: elija a quién.</p> : null}</div>
    : (
      <div className="chat-hilo">
        <header className="chat-cabeza">
          <button type="button" className="chat-volver" onClick={() => abrir(null)} aria-label="Volver a la lista"><Icono nombre="atras" tam={22} /></button>
          <div><h2>{tituloDe(conv)}</h2>
            <small>{conv.tipo === "avisos" ? "Solo el administrador publica aquí. Confirme con «Enterado»."
              : conv.tipo === "canal" ? "Canal abierto: lo lee todo el personal aprobado. Para datos personales de un ciudadano, use un mensaje directo."
              : [areaDe(persona.get(conv.otro ?? "")?.area_id ?? null), persona.get(conv.otro ?? "")?.puesto].filter(Boolean).join(" · ") || "Mensaje directo: solo lo leen ustedes dos."}</small></div>
        </header>
        <div className="chat-mensajes" ref={fondo} aria-live="polite">
          {hayMas ? <p className="chat-centro"><button type="button" className="boton boton-claro" onClick={() => void anteriores()}>Ver mensajes anteriores</button></p> : null}
          {!mensajes.length ? <p className="chat-centro chat-nota">Todavía no hay mensajes aquí.</p> : null}
          {mensajes.map((m) => {
            const mio = m.autor === yo.id; const d = dia(m.creado); const cambio = d !== diaAnterior; diaAnterior = d;
            const quienes = enterados.filter((e) => e.mensaje_id === m.id);
            return (
              <div key={m.id}>
                {cambio ? <p className="chat-dia"><span>{d}</span></p> : null}
                <article className={"chat-mensaje" + (mio ? " mio" : "")}>
                  {!mio && conv.tipo !== "directa" ? <span className="chat-autor">{nombreDe(m.autor)}<small>{areaDe(persona.get(m.autor)?.area_id ?? null)}</small></span> : null}
                  {m.texto ? <p>{m.texto}</p> : null}
                  {m.tramite_id ? <FichaEnMensaje numero={m.tramite_id} /> : null}
                  {m.adj_ruta ? <Adjunto m={m} /> : null}
                  <footer><time dateTime={m.creado}>{hora(m.creado)}</time>
                    {conv.tipo === "avisos" && !mio ? quienes.some((e) => e.usuario_id === yo.id) ? <span className="chat-enterado">Enterado</span>
                      : <button type="button" className="boton chat-boton-chico" onClick={() => void marcarEnterado(m)}>Enterado</button> : null}
                    {conv.tipo === "avisos" && esAdmin ? <span className="chat-enterado" title={quienes.map((e) => nombreDe(e.usuario_id)).join(", ") || "Nadie todavía"}>{quienes.length} de {aprobados.length} enterados</span> : null}
                    {mio || esAdmin ? <button type="button" className="chat-borrar" onClick={() => void borrar(m)} aria-label="Borrar mensaje" title="Borrar mensaje"><Icono nombre="cerrar" tam={14} /></button> : null}
                  </footer>
                </article>
              </div>
            );
          })}
        </div>
        {puedeEscribir ? (
          <form className="chat-redactar" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
            <Aviso texto={error} />
            {archivo || ficha ? <div className="chat-por-enviar">
              {ficha ? <span className="chat-chip"><Icono nombre="documento" tam={16} />Ficha del trámite {ficha}<button type="button" onClick={() => setFicha(null)} aria-label="Quitar la ficha"><Icono nombre="cerrar" tam={14} /></button></span> : null}
              {archivo ? <><span className="chat-chip"><Icono nombre="pdf" tam={16} />{archivo.name} · {peso(archivo.size)}<button type="button" onClick={() => setArchivo(null)} aria-label="Quitar el archivo"><Icono nombre="cerrar" tam={14} /></button></span>
                <label className="chat-casilla"><input type="checkbox" checked={esFormato} onChange={(e) => setEsFormato(e.target.checked)} />Es un formato de solicitud</label></> : null}
            </div> : null}
            <div className="chat-renglon">
              <input ref={campoArchivo} type="file" hidden accept=".pdf,.docx,.xlsx" onChange={(e) => { elegirArchivo(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              <button type="button" className="chat-herramienta" onClick={() => campoArchivo.current?.click()} title="Adjuntar PDF, Word o Excel (hasta 10 MB)" aria-label="Adjuntar archivo"><Icono nombre="carpeta" tam={20} /></button>
              <button type="button" className="chat-herramienta" onClick={() => setElegirFicha(true)} title="Enviar la ficha de un trámite" aria-label="Enviar la ficha de un trámite"><Icono nombre="lista" tam={20} /></button>
              <textarea className="campo" rows={1} value={texto} maxLength={4000} placeholder={conv.tipo === "avisos" ? "Escriba el aviso para todo el personal" : "Escriba un mensaje"} aria-label="Mensaje"
                onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(); } }} />
              <button className="boton" type="submit" disabled={enviando || !(texto.trim() || archivo || ficha)}><Icono nombre="enviar" tam={18} /><span>{enviando ? "Enviando…" : "Enviar"}</span></button>
            </div>
          </form>
        ) : <Aviso texto={error} />}
      </div>
    );

  return (
    <main className={"chat-sala" + (abierta ? " con-hilo" : "")}>
      <aside className="chat-lista" aria-label="Conversaciones">
        <div className="chat-buscar"><Icono nombre="buscar" tam={18} /><input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar área o persona" aria-label="Buscar área o persona" /></div>
        <InvitarAvisos />
        {!conectado ? <p className="chat-nota chat-conectando">Conectando…</p> : null}
        {esAdmin ? <button type="button" className={"chat-fila chat-fila-admin" + (abierta === PERSONAL ? " actual" : "")} onClick={() => abrir(PERSONAL)}>
          <span className="chat-inicial canal" aria-hidden="true"><Icono nombre="personas" tam={18} /></span><span className="chat-fila-texto"><b>Personal</b><small>{porAprobar ? `${porAprobar} por aprobar` : "Cuentas del chat"}</small></span>
          {porAprobar ? <span className="chat-fila-fin"><span className="chat-cuenta">{porAprobar}</span></span> : null}</button> : null}
        <ul>{avisos.map((c) => fila(c, "aviso"))}</ul>
        <h3>Canales por área</h3>
        <ul>{canalesVisibles.map((c) => fila(c, c.area_id === null ? "personas" : "presidencia"))}</ul>
        {!f ? <button type="button" className="chat-enlace" onClick={() => setTodas(!todas)}>{todas ? "Ver solo los míos y los activos" : `Ver las ${canales.length - 1} áreas`}</button> : null}
        <h3>Mensajes directos</h3>
        <ul>{directas.map((c) => fila(c, "personas"))}</ul>
        {!directas.length ? <p className="chat-nota">{f ? "Sin resultados." : "Todavía no tiene mensajes directos."}</p> : null}
        <button type="button" className="boton boton-claro chat-nueva" onClick={() => setNueva(true)}><Icono nombre="nuevo" tam={18} />Escribir a una persona</button>
      </aside>
      {cuerpo}
      <Dialogo abierto={nueva} alCerrar={() => setNueva(false)} titulo="Escribir a una persona" clase="chat-dialogo">
        <Directorio personas={aprobados} areaDe={areaDe} alElegir={(p) => void directaCon(p)} />
      </Dialogo>
      <ElegirTramite abierto={elegirFicha} alCerrar={() => setElegirFicha(false)} alElegir={setFicha} />
    </main>
  );
}

function Directorio({ personas, areaDe, alElegir }: { personas: Perfil[]; areaDe(id: number | null): string; alElegir(p: Perfil): void }) {
  const [q, setQ] = useState("");
  const f = sinAcentos(q.trim());
  const lista = personas.filter((p) => !f || sinAcentos(p.nombre + " " + areaDe(p.area_id) + " " + p.puesto).includes(f)).slice(0, 60);
  return (
    <>
      <input className="campo" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, área o puesto" aria-label="Buscar persona" />
      <ul className="chat-elegir">
        {lista.map((p) => <li key={p.id}><button type="button" onClick={() => alElegir(p)}><b className="chat-inicial">{iniciales(p.nombre)}</b><span>{p.nombre}<small>{[areaDe(p.area_id), p.puesto].filter(Boolean).join(" · ")}</small></span></button></li>)}
        {!lista.length ? <li className="chat-nota">{personas.length ? "Sin resultados." : "Todavía no hay más personas aprobadas."}</li> : null}
      </ul>
    </>
  );
}

function MiCuenta({ abierto, alCerrar, perfil }: { abierto: boolean; alCerrar(): void; perfil: Perfil | null }) {
  const [error, setError] = useState(""); const [hecho, setHecho] = useState("");
  const cambiar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const forma = e.currentTarget; const f = new FormData(forma); const a = String(f.get("a") ?? ""), b = String(f.get("b") ?? "");
    setError(""); setHecho("");
    if (a.length < 10) { setError("La contraseña debe tener al menos 10 letras o números."); return; }
    if (a !== b) { setError("Las dos contraseñas no son iguales."); return; }
    try { await cuentas.cambiarClave(a); setHecho("Contraseña cambiada."); forma.reset(); } catch (x) { setError(enClaro(x)); }
  };
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Mi cuenta" clase="chat-dialogo">
      {perfil ? <p><strong>{perfil.nombre}</strong><br /><small>{perfil.correo}</small></p> : null}
      <form className="chat-forma" onSubmit={(e) => void cambiar(e)}>
        <label>Contraseña nueva<input className="campo" name="a" type="password" required maxLength={72} autoComplete="new-password" /></label>
        <label>Repítala<input className="campo" name="b" type="password" required maxLength={72} autoComplete="new-password" /></label>
        <Aviso texto={error} /><Aviso texto={hecho} bien />
        <button className="boton" type="submit">Cambiar contraseña</button>
      </form>
    </Dialogo>
  );
}

// ------------------------------------------------------------------------------------------ la página
export function Chat() {
  const listas = useHojas(HOJAS.ciudadano, "pagina-ciudadano pagina-chat", "Chat interno — Atención Ciudadana");
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);
  const [perfil, setPerfil] = useState<Perfil | null | undefined>(undefined);
  const [areas, setAreas] = useState<Area[]>([]);
  const [cuenta, setCuenta] = useState(false);
  const [falla, setFalla] = useState("");
  const usuario = sesion?.user.id ?? "";

  useEffect(() => {
    void cuentas.sesion().then(setSesion).catch(() => setSesion(null));
    void cuentas.areas().then(setAreas).catch((x) => setFalla(enClaro(x)));
    return cuentas.alCambiar(setSesion);
  }, []);
  const leerPerfil = useCallback(() => { if (usuario) cuentas.miPerfil(usuario).then((p) => { setPerfil(p); setFalla(""); }).catch((x) => setFalla(enClaro(x))); }, [usuario]);
  useEffect(() => {
    if (!usuario) { setPerfil(undefined); return; }
    leerPerfil();
    const reloj = window.setInterval(leerPerfil, 60_000);
    return () => window.clearInterval(reloj);
  }, [usuario, leerPerfil]);

  if (!listas) return null;
  const enlaces: EnlaceMenu[] = [
    { a: "/ventanilla", texto: "Ventanilla", icono: "teclado" },
    { a: "/", texto: "Vista ciudadana", icono: "personas" },
    ...(sesion ? [{ texto: "Mi cuenta", icono: "documento", accion: () => setCuenta(true) }, { texto: "Cerrar sesión", icono: "cerrar", accion: () => void salirDelChat(cuentas.salir) }] : []),
  ];
  return (
    <>
      <Encabezado sistema="Chat interno" inicio="/chat" ventanilla enlaces={enlaces} enLugarDeVoz={<SonidoDeAlerta conCuenta={perfil?.estado === "aprobado"} />}
        extra={perfil?.estado === "aprobado" ? <span className="barra-sesion" title="Su cuenta del chat">{perfil.nombre}</span> : null} />
      <div className="franja" />
      {falla && !perfil ? <main className="chat-entrada"><section className="chat-tarjeta"><h1>Chat interno</h1><Aviso texto={falla} /><p className="chat-acciones"><button className="boton" type="button" onClick={() => window.location.reload()}>Volver a intentar</button></p></section></main>
        : sesion === undefined || (sesion && perfil === undefined) ? <main className="chat-entrada"><p className="chat-nota">Cargando…</p></main>
        : !sesion ? <Entrada areas={areas} />
        : perfil?.estado !== "aprobado" ? <Espera perfil={perfil ?? null} alRevisar={leerPerfil} />
        : <Sala key={perfil.id} yo={perfil} areas={areas} />}
      <MiCuenta abierto={cuenta} alCerrar={() => setCuenta(false)} perfil={perfil ?? null} />
    </>
  );
}
