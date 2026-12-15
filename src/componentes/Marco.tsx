// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Piezas comunes a todas las pantallas: barra, menú, tamaño de letra, avisos y pie institucional. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Salud } from "../modelos/tipos";
import { useDatos } from "../servicios/datos";
import { instalarAhora, useInstalacion, useLetra, type FormaDeInstalar } from "../servicios/local";
import { fechaLarga } from "../utiles/texto";
import { Icono } from "./Iconos";
import { AjustesDeVoz, Dialogo, QR } from "./Piezas";
import { SelectorDeTema } from "./Tema";

const ROTULO_LETRA = { normal: "Letra normal", grande: "Letra grande", "muy-grande": "Letra muy grande" } as const;

/** Tamaño de letra en tres pasos (propuesta 8). */
export function BotonLetra() {
  const { letra, siguiente } = useLetra();
  return (
    <button type="button" className="tema-boton boton-letra" onClick={siguiente} aria-label={`${ROTULO_LETRA[letra]}. Cambiar tamaño de letra.`} title="Cambiar el tamaño de la letra">
      <span aria-hidden="true" className={"letra-muestra letra-" + letra}>A<small>A</small></span>
    </button>
  );
}

export interface EnlaceMenu { a?: string; texto: string; icono?: string; accion?(): void; actual?: boolean }

/** Menú «Más» de la barra. Se cierra al elegir, al tocar fuera o con Esc. */
function Menu({ enlaces }: { enlaces: EnlaceMenu[] }) {
  const caja = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const cerrar = (e: Event) => { if (caja.current?.open && !(e.target instanceof Node && caja.current.contains(e.target))) caja.current.open = false; };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && caja.current?.open) { caja.current.open = false; caja.current.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", cerrar); document.removeEventListener("keydown", tecla); };
  }, []);
  const cerrar = () => { if (caja.current) caja.current.open = false; };
  return (
    <details className="barra-mas" ref={caja}>
      <summary title="Otras pantallas y opciones"><span>Más</span></summary>
      <div className="barra-mas-menu" role="menu">
        {enlaces.map((e) => e.a ? (
          <Link key={e.texto} to={e.a} role="menuitem" aria-current={e.actual ? "page" : undefined} onClick={() => { cerrar(); e.accion?.(); }}>{e.icono ? <Icono nombre={e.icono} tam={18} /> : null}{e.texto}</Link>
        ) : (
          <button key={e.texto} type="button" role="menuitem" onClick={() => { cerrar(); e.accion?.(); }}>{e.icono ? <Icono nombre={e.icono} tam={18} /> : null}{e.texto}</button>
        ))}
      </div>
    </details>
  );
}

export function Encabezado({ sistema, inicio, ventanilla, enlaces, extra, alTocarMarca, enLugarDeVoz }: {
  sistema: string; inicio: string; ventanilla?: boolean; enlaces: EnlaceMenu[]; extra?: ReactNode; alTocarMarca?: { abajo(): void; arriba(): void };
  /** Lo que ocupa el lugar del botón de lectura en voz alta (en el chat interno: el sonido de alerta). */
  enLugarDeVoz?: ReactNode;
}) {
  const { salud, sinConexion } = useDatos();
  return (
    <header className="barra">
      <Link className="barra-marca" to={inicio} onPointerDown={alTocarMarca?.abajo} onPointerUp={alTocarMarca?.arriba} onPointerLeave={alTocarMarca?.arriba}
        onContextMenu={alTocarMarca ? (e) => e.preventDefault() : undefined}>
        <span className="barra-sistema">{sistema}</span>
        <span className="barra-institucion">{salud?.institucion ?? ""}</span>
      </Link>
      {sinConexion ? <span className="barra-sinred" title="Sin internet: la página usa el catálogo guardado en este equipo"><Icono nombre="sinred" tam={18} /><span>Sin internet</span></span> : null}
      <nav className="barra-enlaces" aria-label="Opciones">
        {extra}
        <WhatsApp datos={salud?.whatsapp ?? null} ventanilla={ventanilla} />
        <Menu enlaces={enlaces} />
      </nav>
      <div className="barra-ajustes">
        <BotonLetra />
        {enLugarDeVoz ?? <AjustesDeVoz />}
        <SelectorDeTema />
      </div>
      <DialogoDeInstalacion />
    </header>
  );
}

/** Aviso discreto de catálogo nuevo o de una versión nueva de la página (propuesta 18). */
export function Novedad() {
  const { novedad, cerrarNovedad, aplicarActualizacion } = useDatos();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!novedad) { setVisible(false); return; }
    setVisible(true);
    if (novedad.tipo === "catalogo") {
      const t = setTimeout(cerrarNovedad, 7000);
      return () => clearTimeout(t);
    }
  }, [novedad, cerrarNovedad]);
  if (!novedad || !visible) return null;
  return (
    <div className="novedad" role="status">
      <Icono nombre="actualizar" tam={20} />
      <span>{novedad.texto}</span>
      {novedad.tipo === "aplicacion" ? <button type="button" className="boton boton-chico" onClick={aplicarActualizacion}>Actualizar</button> : null}
      <button type="button" className="novedad-cerrar" aria-label="Cerrar aviso" onClick={cerrarNovedad}><Icono nombre="cerrar" tam={16} /></button>
    </div>
  );
}

/** Pie institucional discreto: escudo, versión y fecha del catálogo (propuesta 10). */
export function PieInstitucional({ vista }: { vista: "ciudadano" | "ventanilla" }) {
  const { version, salud } = useDatos();
  const fecha = version?.fecha_catalogo ? fechaLarga(new Date(version.fecha_catalogo).toLocaleDateString("en-CA")) : "";
  return (
    <footer className="pie-institucional" data-autoria="JROV">
      <span className="pie-escudo" aria-hidden="true" />
      <span className="pie-texto">
        <span>{salud?.institucion ?? ""}</span>
        <span>Catálogo {fecha ? "al " + fecha : ""}{salud ? ` · ${salud.tramites} trámites` : ""}</span>
      </span>
      <span className="pie-enlaces">
        <Link to="/privacidad">Privacidad</Link>
        <Link to="/cambios">Cambios</Link>
        <Link to="/estado" title="Versión de la página y del catálogo">v{__VERSION__}</Link>
        {vista === "ciudadano" ? null : <Link to="/ciudadano">Vista ciudadana</Link>}
      </span>
    </footer>
  );
}

/** Pantalla mientras se descarga el catálogo, o si no se pudo. */
export function Cargando() {
  const { error, reintentar } = useDatos();
  if (error) {
    return (
      <main className="cargando cargando-error" role="alert">
        <Icono nombre="sinred" tam={40} />
        <h1>No se pudo abrir el catálogo</h1>
        <p>{navigator.onLine === false ? "Este equipo no tiene internet y todavía no guardó una copia del catálogo. Conéctelo una vez y la página quedará lista para funcionar sin internet." : error}</p>
        <button className="boton" type="button" onClick={reintentar}>Intentar de nuevo</button>
      </main>
    );
  }
  return (
    <main className="cargando" aria-busy="true" aria-live="polite">
      <span className="cargando-emblema" aria-hidden="true" />
      <p>Preparando el catálogo de trámites…</p>
    </main>
  );
}

// ------------------------------------------------------------------ WhatsApp
/** Botón y cuadro con el código y el número del chat de WhatsApp. El chat ocurre fuera de este sistema. */

const Globo = () => (
  <svg className="wa-globo" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
    <path d="M4 4h16v12H10l-5 4v-4H4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" />
  </svg>
);

export function WhatsApp({ datos, ventanilla }: { datos: Salud["whatsapp"]; ventanilla?: boolean }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState("");
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  if (!datos) return null;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(datos.enlace); setCopiado("Enlace copiado"); } catch { setCopiado("No se pudo copiar"); }
    setTimeout(() => setCopiado(""), 2500);
  };
  return (
    <>
      <button type="button" className="wa-abrir" aria-haspopup="dialog" aria-expanded={abierto} onClick={() => setAbierto(true)}
        title={ventanilla ? "Código y número del chat de WhatsApp, para dárselo a la persona" : undefined}><Globo /><span>WhatsApp</span></button>
      <dialog className="wa-dialogo" ref={dialogo} aria-labelledby="wa-titulo" onClose={() => setAbierto(false)}
        onClick={(e) => { if (e.target === dialogo.current) setAbierto(false); }}>
        <header className="wa-cabeza"><h2 id="wa-titulo"><Globo />WhatsApp</h2><button className="wa-cerrar" type="button" onClick={() => setAbierto(false)}>Cerrar</button></header>
        <div className="franja" />
        <div className="wa-cuerpo">
          {abierto ? <div className="wa-qr"><QR texto={datos.enlace} lado={220} /></div> : null}
          <div className="wa-texto">
            <p className="wa-guia">{ventanilla ? "Muestre este código a la persona para que lo escanee con la cámara de su celular, o díctele el número."
              : "Escanee este código con la cámara de su celular para abrir el chat de atención por WhatsApp."}</p>
            <p className="wa-numero">{datos.visible}</p>
            <div className="wa-acciones">
              <a className="boton" href={datos.enlace} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
              {ventanilla ? <button className="boton boton-claro" type="button" onClick={copiar}>{copiado || "Copiar enlace"}</button> : null}
            </div>
            <p className="wa-nota">El chat ocurre en WhatsApp, fuera de este sistema. Lo que escriba allá no se guarda aquí.</p>
          </div>
        </div>
      </dialog>
    </>
  );
}

// ------------------------------------------------------------------ instalar como aplicación
const ICONO_COMPARTIR = (
  <svg className="icono-compartir-ios" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

function PasosDeInstalacion({ forma }: { forma: Exclude<FormaDeInstalar, "nativa" | null> }) {
  if (forma === "mac") {
    return (
      <ol className="pasos-instalar">
        <li>En la barra de menús de Safari, abra <strong>Archivo</strong>.</li>
        <li>Elija <strong>Agregar al Dock</strong> y pulse <strong>Agregar</strong>.</li>
        <li>La aplicación queda en el Dock y en Launchpad, con su propia ventana.</li>
      </ol>
    );
  }
  if (forma === "android-firefox") {
    return (
      <ol className="pasos-instalar">
        <li>Toque el menú <strong>⋮</strong> de Firefox.</li>
        <li>Elija <strong>Instalar</strong> (o <strong>Agregar a la pantalla de inicio</strong>).</li>
        <li>Confirme con <strong>Agregar</strong>.</li>
      </ol>
    );
  }
  return (
    <ol className="pasos-instalar">
      <li>Toque el botón <strong>Compartir</strong> {ICONO_COMPARTIR} {forma === "ipad" ? "arriba, junto a la dirección" : "en la barra de Safari (abajo de la pantalla)"}.</li>
      <li>Busque y toque <strong>Agregar a inicio</strong> (deslice la lista hacia arriba si no lo ve).</li>
      <li>Pulse <strong>Agregar</strong>. El escudo aparece en su pantalla de inicio y la aplicación se abre a pantalla completa, también sin internet.</li>
    </ol>
  );
}

const pedirInstalacion = (forma: FormaDeInstalar) => {
  if (forma === "nativa") void instalarAhora();
  else if (forma) window.dispatchEvent(new Event("ac:pedir-instalacion"));
};

/** Los pasos para instalar en iPhone, iPad, Mac o Firefox de Android. Va una sola vez, en la barra. */
function DialogoDeInstalacion() {
  const forma = useInstalacion();
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener("ac:pedir-instalacion", abrir);
    return () => window.removeEventListener("ac:pedir-instalacion", abrir);
  }, []);
  if (!forma || forma === "nativa") return null;
  const titulo = forma === "iphone" ? "Instalar en su iPhone" : forma === "ipad" ? "Instalar en su iPad" : forma === "mac" ? "Instalar en su Mac" : "Instalar en su teléfono";
  return (
    <Dialogo abierto={abierto} alCerrar={() => setAbierto(false)} titulo={titulo} clase="dialogo-instalar">
      <PasosDeInstalacion forma={forma} />
      <p className="nota-instalar">No ocupa casi espacio, se actualiza sola y funciona sin internet con el último catálogo guardado.</p>
    </Dialogo>
  );
}

/**
 * «Instalar la aplicación». Con Chrome, Edge o Android abre el aviso de instalación del navegador; en
 * iPhone, iPad y Mac explica los pasos. Si ya está instalada (o el navegador no instala), no aparece.
 */
export function BotonInstalar({ clase = "boton-instalar", texto = "Instalar la aplicación" }: { clase?: string; texto?: string }) {
  const forma = useInstalacion();
  if (!forma) return null;
  return (
    <button type="button" className={clase} onClick={() => pedirInstalacion(forma)} title="Tener la página como aplicación en este equipo">
      <Icono nombre="descargar" tam={18} />{texto}
    </button>
  );
}

/** Entrada «Instalar en este equipo» para el menú Más (null si no aplica). */
export function useEntradaInstalar(): EnlaceMenu | null {
  const forma = useInstalacion();
  if (!forma) return null;
  return { texto: "Instalar en este equipo", icono: "descargar", accion: () => pedirInstalacion(forma) };
}
