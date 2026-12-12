/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * Panel de administración. Solo aparece tras la seña oculta (cinco toques en la casa de la cima de la
 * quebrada) y se entra con usuario y contraseña, desde la misma página publicada en GitHub Pages.
 *
 * No hay servidor, así que no se pide ninguna llave: el panel lee el repositorio público y, al guardar,
 * entrega el archivo listo y abre GitHub en la carpeta correcta; el administrador lo sube con su cuenta
 * y GitHub vuelve a publicar la página sola en 1 o 2 minutos. Si algún día se registra una llave de
 * GitHub en «Acceso» (opcional), el panel guarda con un clic.
 *
 * Qué se puede hacer: ver cómo va la página, subir o descargar el Excel del catálogo (revisado con
 * las mismas reglas que la publicación), corregir un trámite o un área, cambiar los textos de la
 * asistente y los datos generales, ver el historial y restaurar una versión anterior del catálogo.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icono } from "../componentes/Iconos";
import { SelectorDeTema } from "../componentes/Tema";
import { useDatos } from "../servicios/datos";
import { HOJAS, useHojas } from "../utiles/texto";
import { cerrarAdmin } from "../servicios/local";
import { abrirAcceso, crearAcceso, esAcceso, fuerza, type Acceso } from "./cifrado";
import { FallaGitHub, GitHub, repositorioProbable, type Cambio, type Ejecucion, type Paso } from "./github";
import type { Calidad, Campo, Examen, Hallazgo, Revision, Tabla } from "./excel";
import "./panel.css";

const RUTA_EXCEL = "catalogo/catalogo.xlsx";
const CARPETA_FORMATOS = "formatos";
/** Archivos de la carpeta «formatos» (nombre → bytes). null = no se pudo consultar: no se revisa que existan. */
type Formatos = Map<string, number> | null;
const RUTA_ACCESO = "contenido/acceso.json";
const INACTIVIDAD = 30 * 60 * 1000;
const enJSON = (valor: unknown) => new TextEncoder().encode(JSON.stringify(valor, null, 2) + "\n");
const fechaLarga = (iso: string) => {
  try { return new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); } catch { return iso; }
};
const descargar = (bytes: Uint8Array, nombre: string) => {
  const tipo = nombre.endsWith(".json") ? "application/json" : nombre.endsWith(".pdf") ? "application/pdf"
    : nombre.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream";
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};
const mensajeDe = (falla: unknown) => (falla instanceof Error ? falla.message : "Ocurrió un error inesperado.");
const cargarExcel = () => import("./excel");
const nombreDe = (ruta: string) => ruta.split("/").pop() ?? ruta;
const carpetaDe = (ruta: string) => ruta.split("/").slice(0, -1).join("/");

/** token «» = sin llave: el panel lee lo público y los cambios se suben a mano con la cuenta de GitHub. */
interface Sesion { gh: GitHub; token: string; rama: string; enlace: string; usuario: string; acceso: Acceso }
interface Archivo { ruta: string; bytes: Uint8Array }
/**
 * Cambios listos que falta subir a GitHub (sin llave). «antes»: la versión que estaba publicada cuando
 * se preparó el cambio (sin averiguar todavía: undefined; no se pudo leer: null).
 */
interface Pendiente { archivos: Archivo[]; mensajes: string[]; desde: number; antes?: string | null }

/**
 * Cuándo se compiló la versión que está publicada ahora mismo. Se lee de la página (datos/version.json),
 * no de la API de GitHub, así que no gasta las consultas que GitHub permite sin llave.
 */
async function publicadoAhora(): Promise<string | null> {
  try {
    const r = await fetch(new URL(`datos/version.json?v=${Date.now()}`, document.baseURI).href, { cache: "no-store" });
    if (!r.ok) return null;
    const v = (await r.json()) as { publicado?: unknown };
    return typeof v.publicado === "string" ? v.publicado : null;
  } catch { return null; }
}
/** «guardado»: quedó en GitHub (con llave). «a-mano»: se entregó para subirlo (sin llave). */
type Resultado = "guardado" | "a-mano";
type Publicar = (archivos: Archivo[], mensaje: string) => Promise<Resultado>;

/** Datos del repositorio sin llave; si GitHub no contesta, se usa la rama principal y la dirección de siempre. */
async function sesionSinLlave(repo: string, usuario: string, acceso: Acceso): Promise<Sesion> {
  const gh = new GitHub("", repo);
  let rama = "main";
  let enlace = `https://github.com/${repo}`;
  try { const r = await gh.repo(); rama = r.rama; enlace = r.enlace; } catch { /* sin red o sin consultas: se sigue igual */ }
  return { gh, token: "", rama, enlace, usuario: usuario.trim(), acceso };
}

/**
 * Lee el acceso cifrado de la página publicada y del repositorio a la vez, y se queda con el más
 * reciente: así, si se acaba de guardar desde otro equipo y la publicación aún no termina, no se
 * pide conectar de nuevo.
 */
async function leerAcceso(repo: string): Promise<Acceso | null> {
  const fuentes = [new URL("datos/acceso.json", document.baseURI).href];
  if (repo) fuentes.push(`https://raw.githubusercontent.com/${repo}/HEAD/${RUTA_ACCESO}`);
  const leidos = await Promise.all(fuentes.map(async (url) => {
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) return null;
      const a: unknown = await r.json();
      return esAcceso(a) ? a : null;
    } catch { return null; }
  }));
  const validos = leidos.filter((a): a is Acceso => a !== null);
  validos.sort((a, b) => Date.parse(b.creado || "") - Date.parse(a.creado || ""));
  return validos[0] ?? null;
}

// ================================================================================================ piezas
function Seccion({ titulo, texto, children }: { titulo: string; texto?: ReactNode; children: ReactNode }) {
  return (
    <section className="adm-seccion">
      <h2>{titulo}</h2>
      {texto ? <p className="adm-explica">{texto}</p> : null}
      {children}
    </section>
  );
}

function Aviso({ tipo, children }: { tipo: "bien" | "mal" | "info"; children: ReactNode }) {
  return <div className={"adm-aviso adm-" + tipo} role={tipo === "mal" ? "alert" : "status"}>{children}</div>;
}

function Problemas({ revision }: { revision: Revision }) {
  if (!revision.errores.length && !revision.avisos.length) return <Aviso tipo="bien">El Excel pasó la revisión sin errores ni avisos.</Aviso>;
  return (
    <div className="adm-problemas">
      {revision.errores.length ? (
        <Aviso tipo="mal">
          <strong>{revision.errores.length === 1 ? "Hay 1 error" : `Hay ${revision.errores.length} errores`} que impiden publicar:</strong>
          <ul>{revision.errores.slice(0, 40).map((p, i) => <li key={i}>{p.texto}</li>)}</ul>
          {revision.errores.length > 40 ? <p>…y {revision.errores.length - 40} más.</p> : null}
        </Aviso>
      ) : null}
      {revision.avisos.length ? (
        <details className="adm-detalles">
          <summary>{revision.avisos.length === 1 ? "1 aviso" : `${revision.avisos.length} avisos`} (no impiden publicar)</summary>
          <ul>{revision.avisos.slice(0, 60).map((p, i) => <li key={i}>{p.texto}</li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}

/**
 * Sigue la publicación de un cambio hasta que GitHub termina (o se detiene y dice dónde). Con llave se
 * busca por el «commit» guardado; sin llave, por la hora: la primera publicación que empieza después
 * de que el panel entregó el archivo. Sin llave se pregunta con calma (GitHub da 60 consultas por hora).
 */
/**
 * Cómo va una publicación. Se sabe por dos lados: lo que dice GitHub de sus publicaciones (avance y,
 * si falla, en qué paso) y la página publicada, que cambia de versión al terminar. Sin llave, GitHub
 * atiende unas 60 consultas por hora desde cada red: se le pregunta cada 30 segundos y, si ya no
 * contesta, basta con vigilar la página (eso no gasta consultas).
 */
function Seguimiento({ gh, commit, desde, antes, alTerminar }: { gh: GitHub; commit?: string; desde?: number; antes?: string | null; alTerminar(): void }) {
  const [ejecucion, setEjecucion] = useState<Ejecucion | null>(null);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [espera, setEspera] = useState(0);
  const [limitado, setLimitado] = useState(false);
  const [enLaPagina, setEnLaPagina] = useState(false);
  const [terminado, setTerminado] = useState(false);
  const pausa = gh.conLlave ? 6000 : 15000;
  const maximo = gh.conLlave ? 120 : 60;
  useEffect(() => {
    let vivo = true;
    let vueltas = 0;
    let sinConsultas = false;
    let hallada = false;
    let base = antes ?? null;
    const seguir = () => {
      if (!vivo) return;
      if (vueltas < maximo) setTimeout(() => { setEspera((n) => n + 1); void revisarAhora(); }, pausa);
      else setTerminado(true);
    };
    const revisarAhora = async () => {
      vueltas += 1;
      // 1) La página publicada: si ya cambió de versión, la publicación terminó bien.
      if (vueltas === 1 && base === null) base = await publicadoAhora();
      else if (base !== null) {
        const ahora = await publicadoAhora();
        if (!vivo) return;
        if (ahora && ahora !== base) { setEnLaPagina(true); return; }
      }
      // 2) GitHub: avance de la publicación y, si se detuvo, en qué paso. Sin llave se pregunta cada
      //    30 s; cada minuto si GitHub ya no contesta o si a los 3 minutos aún no aparece la publicación.
      const toca = gh.conLlave || vueltas % (sinConsultas || (!hallada && vueltas > 12) ? 4 : 2) === 1;
      if (toca) {
        try {
          const lista = await gh.ejecuciones(8);
          sinConsultas = false;
          const e = (commit ? lista.find((x) => x.commit === commit)
            : lista.filter((x) => Date.parse(x.creada) >= (desde ?? 0) - 120_000).sort((a, b) => Date.parse(a.creada) - Date.parse(b.creada))[0]) ?? null;
          if (!vivo) return;
          if (e) hallada = true;
          setLimitado(false);
          setEjecucion(e);
          if (e?.estado === "completed") {
            if (e.resultado !== "success") {
              const p = await gh.pasos(e.id).catch(() => [] as Paso[]);
              if (vivo) setPasos(p);
            }
            return;
          }
        } catch (falla) {
          if (falla instanceof FallaGitHub && (falla.estado === 403 || falla.estado === 429)) {
            sinConsultas = true;
            if (vivo) setLimitado(true);
          }
        }
      }
      seguir();
    };
    void revisarAhora();
    return () => { vivo = false; };
  }, [gh, commit, desde, antes, pausa, maximo]);
  const fallo = pasos.find((p) => p.resultado === "failure");
  const tarde = espera > (gh.conLlave ? 15 : 12);
  const listo = enLaPagina || (ejecucion?.estado === "completed" && ejecucion.resultado === "success");
  const estado = listo ? "listo"
    : ejecucion?.estado === "completed" ? "fallo"
    : terminado ? (ejecucion || limitado ? "sin-confirmar" : "sin-flujo")
    : ejecucion ? (ejecucion.estado === "queued" ? "fila" : "trabajando")
    : limitado ? "vigilando"
    : tarde ? "sin-flujo" : "esperando";
  const publicaciones = <a href={gh.enlaceFlujo()} target="_blank" rel="noopener noreferrer">las publicaciones de GitHub</a>;
  const textos: Record<string, ReactNode> = {
    esperando: commit ? "Guardado en GitHub. Esperando a que empiece la publicación…" : "Esperando a que GitHub reciba el archivo y empiece la publicación…",
    "sin-flujo": commit
      ? <>Guardado en GitHub, pero la publicación no ha empezado. Revise que en <em>Settings → Pages</em> esté elegido «GitHub Actions» y que las acciones estén permitidas.</>
      : <>Todavía no veo la publicación. ¿Ya presionó <strong>Commit changes</strong> en GitHub? Puede revisarla en {publicaciones}.</>,
    vigilando: "GitHub ya no da más consultas sin llave desde esta red por ahora (unas 60 por hora), así que no veo el avance. Sigo vigilando la página publicada: le aviso en cuanto tenga los cambios.",
    fila: "En fila para publicarse…",
    trabajando: "Revisando el catálogo y compilando la página… (1 a 2 minutos)",
    listo: "¡Publicado! La página ya tiene los cambios (si no los ve, recárguela en un minuto).",
    fallo: <>La publicación se detuvo{fallo ? <> en el paso «{fallo.nombre}»</> : null}. Nada cambió en la página publicada.</>,
    "sin-confirmar": <>No pude confirmar desde aquí que la publicación terminara. Revísela en {publicaciones} o abra la página en unos minutos.</>,
  };
  const alerta = estado === "fallo" || estado === "sin-flujo" || estado === "sin-confirmar";
  return (
    <div className={"adm-seguimiento adm-seg-" + estado} role="status" aria-live="polite">
      <span className="adm-seg-icono" aria-hidden="true">{estado === "listo" ? "✓" : alerta ? "!" : <i className="adm-girando" />}</span>
      <p>
        {textos[estado]}
        {limitado && (estado === "fila" || estado === "trabajando") ? <small className="adm-seg-nota">GitHub ya no da más consultas sin llave por ahora; sigo vigilando la página publicada.</small> : null}
      </p>
      {ejecucion ? <a href={ejecucion.enlace} target="_blank" rel="noopener noreferrer">Ver en GitHub</a> : null}
      {estado === "listo" || alerta || estado === "vigilando" ? <button type="button" className="enlace-boton" onClick={alTerminar}>Cerrar</button> : null}
    </div>
  );
}

/**
 * Sin llave: el cambio ya está listo y aquí se entrega para subirlo con la cuenta de GitHub. Por cada
 * carpeta, los archivos para descargar y el botón que abre GitHub en esa carpeta. Si el equipo cambia el
 * nombre al descargar (por ejemplo «catalogo (1).xlsx»), la publicación lo acomoda sola.
 */
function SubirAGitHub({ gh, rama, pendiente, alSubido, alDescartar }: { gh: GitHub; rama: string; pendiente: Pendiente; alSubido(): void; alDescartar(): void }) {
  const [confirmar, setConfirmar] = useState(false);
  const carpetas = useMemo(() => {
    const m = new Map<string, Archivo[]>();
    for (const a of pendiente.archivos) m.set(carpetaDe(a.ruta), [...(m.get(carpetaDe(a.ruta)) ?? []), a]);
    // Los formatos van primero: así, cuando llegue el Excel que los nombra, el archivo ya está en su carpeta.
    return [...m.entries()].sort((a, b) => Number(b[0] === CARPETA_FORMATOS) - Number(a[0] === CARPETA_FORMATOS));
  }, [pendiente]);
  const uno = pendiente.archivos.length === 1;
  return (
    <section className="adm-subir" aria-labelledby="adm-subir-titulo">
      <h3 id="adm-subir-titulo"><Icono nombre="nuevo" tam={20} />Listo para publicar: falta subirlo a GitHub</h3>
      <p className="adm-explica">{pendiente.mensajes.length === 1 ? pendiente.mensajes[0] : `${pendiente.mensajes.length} cambios: ${pendiente.mensajes.join(" · ")}`}</p>
      <ol className="adm-subir-pasos">
        {carpetas.map(([carpeta, archivos], i) => (
          <li key={carpeta}>
            <strong>{carpetas.length > 1 ? `Carpeta «${carpeta}» (${i + 1} de ${carpetas.length})` : `Carpeta «${carpeta}»`}</strong>
            <span>1. Descargue {archivos.length === 1 ? "el archivo" : "los archivos"}:</span>
            <span className="adm-acciones">{archivos.map((a) => (
              <button key={a.ruta} type="button" className="boton boton-claro" onClick={() => descargar(a.bytes, nombreDe(a.ruta))}><Icono nombre="documento" tam={18} />{nombreDe(a.ruta)}</button>
            ))}</span>
            <span>2. Abra GitHub en esa carpeta (con su cuenta):</span>
            <span className="adm-acciones"><a className="boton" href={gh.enlaceSubir(carpeta, rama)} target="_blank" rel="noopener noreferrer"><Icono nombre="pantalla" tam={18} />Abrir GitHub en «{carpeta}»</a></span>
            <span>3. Arrastre {archivos.length === 1 ? "el archivo" : "los archivos"} a esa página (o use <em>choose your files</em>) y presione el botón verde <strong>Commit changes</strong>.</span>
          </li>
        ))}
      </ol>
      <p className="adm-nota">GitHub revisa {uno ? "el archivo" : "los archivos"} y publica la página sola en 1 o 2 minutos. Si su equipo le cambió el nombre al descargar (por ejemplo «catalogo (1).xlsx»), súbalo así: la publicación lo acomoda.</p>
      {confirmar ? (
        <Aviso tipo="info">
          <p>¿Descartar {uno ? "este cambio" : "estos cambios"}? Si todavía no {uno ? "lo subió" : "los subió"} a GitHub, la página publicada se queda como está.</p>
          <div className="adm-acciones"><button className="boton" type="button" onClick={alDescartar}>Sí, descartar</button><button className="boton boton-claro" type="button" onClick={() => setConfirmar(false)}>No</button></div>
        </Aviso>
      ) : (
        <div className="adm-acciones">
          <button className="boton" type="button" onClick={alSubido}>Ya lo subí: avisarme cuando se publique</button>
          <button className="boton boton-claro" type="button" onClick={() => setConfirmar(true)}>Descartar</button>
        </div>
      )}
    </section>
  );
}

// ================================================================================================ acceso
/** Primera vez (o tras borrar el acceso): solo usuario y contraseña. El acceso cifrado se sube a GitHub como cualquier cambio. */
function Configurar({ repoInicial, alListo }: { repoInicial: string; alListo(s: Sesion, inicial: Pendiente): void }) {
  const [repo, setRepo] = useState(repoInicial);
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [otra, setOtra] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const f = fuerza(clave, usuario);
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const repoFinal = repo.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repoFinal)) { setFalla("Escriba el repositorio como usuario/nombre."); return; }
    if (usuario.trim().length < 4) { setFalla("El usuario debe tener al menos 4 letras."); return; }
    if (f.falta.length) { setFalla("A la contraseña le falta: " + f.falta.join(", ") + "."); return; }
    if (clave !== otra) { setFalla("Las dos contraseñas no coinciden."); return; }
    setFalla(""); setOcupado("Cifrando el acceso…");
    try {
      const acceso = await crearAcceso(usuario, clave, repoFinal);
      const sesion = await sesionSinLlave(repoFinal, usuario, acceso);
      setClave(""); setOtra("");
      alListo(sesion, { archivos: [{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], mensajes: ["Acceso de administración nuevo (súbalo para que valga desde cualquier equipo)"], desde: Date.now() });
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <div className="adm-tarjeta adm-entrada">
      <h1>Configurar el panel de administración</h1>
      <p className="adm-explica">Se hace una sola vez. Elija el usuario y la contraseña de administración: no hace falta ninguna llave de GitHub.</p>
      <form onSubmit={guardar} className="adm-forma">
        <label>Repositorio (usuario/nombre)<input className="campo" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="usuario/atencion-ciudadana" required /></label>
        <label>Usuario<input className="campo" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" required minLength={4} /></label>
        <label>Contraseña<input className="campo" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" required minLength={12} /></label>
        <div className={"adm-fuerza nivel-" + f.nivel} aria-hidden="true"><i /><i /><i /><i /></div>
        <p className="adm-nota">{f.falta.length ? "Le falta: " + f.falta.join(", ") + "." : "Contraseña adecuada. Guárdela en un lugar seguro: si la olvida, habrá que configurar el panel de nuevo."}</p>
        <label>Repita la contraseña<input className="campo" type="password" value={otra} onChange={(e) => setOtra(e.target.value)} autoComplete="new-password" required /></label>
        <button className="boton" type="submit" disabled={Boolean(ocupado)}>Crear el acceso y entrar</button>
      </form>
      <p className="adm-nota">Después, el panel le dará el archivo del acceso para subirlo a GitHub; desde ese momento vale en cualquier equipo.</p>
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
    </div>
  );
}

/** Entrar: solo usuario y contraseña. Si el acceso trae una llave de GitHub (opcional), se usa; si no, se trabaja sin llave. */
function Entrar({ acceso, repoPagina, alEntrar, alReconfigurar }: { acceso: Acceso; repoPagina: string; alEntrar(s: Sesion, aviso?: string): void; alReconfigurar(): void }) {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [fallos, setFallos] = useState(0);
  const [bloqueo, setBloqueo] = useState(0);
  const repo = acceso.repositorio || repoPagina;
  useEffect(() => {
    if (bloqueo <= 0) return;
    const t = setTimeout(() => setBloqueo((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [bloqueo]);
  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    if (bloqueo > 0 || ocupado) return;
    setOcupado(true); setFalla("");
    try {
      const { valido, token } = await abrirAcceso(usuario, clave, acceso);
      if (!valido) {
        const n = fallos + 1;
        setFallos(n);
        if (n % 5 === 0) setBloqueo(30);
        setFalla("Usuario o contraseña incorrectos.");
        return;
      }
      if (!repo) { setFalla("No sé cuál es el repositorio de esta página. Abra el panel desde la dirección publicada en GitHub Pages."); return; }
      if (token) {
        try {
          const gh = new GitHub(token, repo);
          const r = await gh.repo();
          alEntrar({ gh, token, rama: r.rama, enlace: r.enlace, usuario: usuario.trim(), acceso });
          return;
        } catch (x) {
          if (!(x instanceof FallaGitHub) || x.estado !== 401) throw x;
          alEntrar(await sesionSinLlave(repo, usuario, acceso), "La llave de GitHub guardada ya no sirve (venció o se revocó). Puede seguir trabajando sin llave o registrar una nueva en «Acceso».");
          return;
        }
      }
      alEntrar(await sesionSinLlave(repo, usuario, acceso));
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(false); }
  };
  return (
    <div className="adm-tarjeta adm-entrada adm-login">
      <span className="adm-candado" aria-hidden="true"><Icono nombre="seguridad" tam={34} /></span>
      <h1>Administración</h1>
      <p className="adm-explica">Acceso exclusivo para el administrador de la página.</p>
      <form onSubmit={entrar} className="adm-forma">
        <label>Usuario<input className="campo" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" required autoFocus /></label>
        <label>Contraseña
          <span className="adm-clave">
            <input className="campo" type={ver ? "text" : "password"} value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required />
            <button type="button" className="enlace-boton" onClick={() => setVer((v) => !v)} aria-pressed={ver}>{ver ? "Ocultar" : "Ver"}</button>
          </span>
        </label>
        <button className="boton" type="submit" disabled={ocupado || bloqueo > 0}>{ocupado ? "Comprobando…" : bloqueo > 0 ? `Espere ${bloqueo} s` : "Entrar"}</button>
      </form>
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      {acceso.token && acceso.vence && new Date(acceso.vence).getTime() - Date.now() < 21 * 86400000 ? <p className="adm-nota">La llave opcional de GitHub vence el {new Date(acceso.vence + "T12:00").toLocaleDateString("es-MX")}. Al entrar podrá renovarla en «Acceso».</p> : null}
      <details className="adm-detalles adm-olvido">
        <summary>¿Olvidó la contraseña?</summary>
        <p>Por seguridad no se puede recuperar. En GitHub, abra el archivo <code>{RUTA_ACCESO}</code>, bórrelo (<em>…</em> › <em>Delete file</em> › <em>Commit changes</em>) y vuelva a configurar el panel: solo pide un usuario y una contraseña nuevos.</p>
        <button type="button" className="enlace-boton" onClick={alReconfigurar}>Ya lo borré: configurar de nuevo</button>
      </details>
    </div>
  );
}

// ================================================================================================ secciones
function Resumen({ sesion, alSeguir }: { sesion: Sesion; alSeguir(commit: string): void }) {
  const { version, salud } = useDatos();
  const [lista, setLista] = useState<Ejecucion[] | null>(null);
  const [falla, setFalla] = useState("");
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    setCargando(true);
    try { setLista(await sesion.gh.ejecuciones(6)); setFalla(""); } catch (x) { setFalla(mensajeDe(x)); } finally { setCargando(false); }
  }, [sesion]);
  useEffect(() => { void cargar(); }, [cargar]);
  const publicar = async () => {
    setOcupado(true);
    try {
      await sesion.gh.publicarAhora(sesion.rama);
      setTimeout(() => void cargar(), 3000);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(false); }
  };
  const ultima = lista?.[0];
  const etiqueta = (e: Ejecucion) => e.estado !== "completed" ? "En curso" : e.resultado === "success" ? "Publicada" : e.resultado === "cancelled" ? "Cancelada" : "Se detuvo";
  return (
    <Seccion titulo="Resumen" texto="Cómo está la página ahora mismo.">
      <div className="adm-cifras">
        <div><span>Trámites publicados</span><strong>{version?.tramites ?? salud?.tramites ?? "—"}</strong></div>
        <div><span>Catálogo del</span><strong>{version ? new Date(version.fecha_catalogo).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "—"}</strong></div>
        <div><span>Precisión del asistente</span><strong>{version?.frases_control ? Math.round((100 * version.frases_control.aciertos) / Math.max(1, version.frases_control.total)) + " %" : "—"}</strong></div>
        <div><span>Última publicación</span>{ultima
          ? <strong className={"adm-estado-" + (ultima.estado !== "completed" ? "curso" : ultima.resultado === "success" ? "bien" : "mal")}>{etiqueta(ultima)}</strong>
          : <strong className={version?.publicado ? "adm-cifra-fecha" : ""}>{version?.publicado ? fechaLarga(version.publicado) : "—"}</strong>}</div>
      </div>
      <div className="adm-acciones">
        <a className="boton" href={new URL("./", document.baseURI).href} target="_blank" rel="noopener noreferrer"><Icono nombre="pantalla" tam={18} />Abrir la página</a>
        <a className="boton boton-claro" href={sesion.enlace} target="_blank" rel="noopener noreferrer">Ver el repositorio</a>
        {sesion.gh.conLlave
          ? <button className="boton boton-claro" type="button" onClick={() => void publicar()} disabled={ocupado}><Icono nombre="actualizar" tam={18} />Publicar de nuevo</button>
          : <a className="boton boton-claro" href={sesion.gh.enlaceFlujo()} target="_blank" rel="noopener noreferrer" title="En GitHub presione «Run workflow»"><Icono nombre="actualizar" tam={18} />Publicar de nuevo (en GitHub)</a>}
      </div>
      {!sesion.gh.conLlave ? <p className="adm-nota">Sin llave, «Publicar de nuevo» abre GitHub: ahí presione <strong>Run workflow</strong> y luego el botón verde <strong>Run workflow</strong>.</p> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      <h3>Publicaciones recientes</h3>
      {!lista ? (cargando
        ? <p className="adm-nota"><i className="adm-girando" /> Consultando GitHub…</p>
        : <p className="adm-nota">No se pudieron consultar en este momento. <button type="button" className="enlace-boton" onClick={() => void cargar()}>Reintentar</button></p>)
        : !lista.length ? <p className="adm-nota">Todavía no hay publicaciones.</p> : (
        <ul className="adm-lista">
          {lista.map((e) => (
            <li key={e.id}>
              <span className={"adm-punto adm-estado-" + (e.estado !== "completed" ? "curso" : e.resultado === "success" ? "bien" : "mal")} aria-hidden="true" />
              <div><strong>{e.titulo || "Publicación"}</strong><small>{fechaLarga(e.creada)} · {etiqueta(e)}</small></div>
              {e.estado !== "completed" ? <button type="button" className="enlace-boton" onClick={() => alSeguir(e.commit)}>Seguir</button> : null}
              <a href={e.enlace} target="_blank" rel="noopener noreferrer">Detalles</a>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

interface LibroCargado { bytes: Uint8Array; sha: string; revision: Revision }

function Catalogo({ sesion, libro, formatos, publicar, alCambiarLibro }: { sesion: Sesion; libro: LibroCargado | null; formatos: Formatos; publicar: Publicar; alCambiarLibro(bytes: Uint8Array): Promise<void> }) {
  const [nuevo, setNuevo] = useState<{ bytes: Uint8Array; nombre: string; revision: Revision } | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  const elegir = async (lista: FileList | null) => {
    const f = lista?.[0];
    if (!f) return;
    setFalla(""); setNuevo(null);
    if (!/\.xlsx$/i.test(f.name)) { setFalla("El archivo debe ser un Excel .xlsx (no .xls ni .csv)."); return; }
    if (f.size > 15 * 1024 * 1024) { setFalla("El archivo pesa más de 15 MB; revise que sea el catálogo correcto."); return; }
    setOcupado("Revisando el Excel con las mismas reglas de la publicación…");
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { revisarExcel } = await cargarExcel();
      setNuevo({ bytes, nombre: f.name, revision: await revisarExcel(bytes, formatos) });
    } catch (x) { setFalla("No pude leer ese archivo como Excel: " + mensajeDe(x)); } finally { setOcupado(""); if (archivo.current) archivo.current.value = ""; }
  };
  const publicarNuevo = async () => {
    if (!nuevo || nuevo.revision.errores.length) return;
    setOcupado(sesion.gh.conLlave ? "Guardando en GitHub…" : "Preparando el archivo para subirlo…"); setFalla("");
    try {
      await publicar([{ ruta: RUTA_EXCEL, bytes: nuevo.bytes }], mensaje.trim() || `Panel: catálogo nuevo (${nuevo.revision.publicados} trámites)`);
      setNuevo(null); setMensaje("");
      await alCambiarLibro(nuevo.bytes);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const antes = libro?.revision;
  const diferencia = useMemo(() => {
    if (!nuevo || !antes) return null;
    const ids = (r: Revision) => new Set(r.tramites.filter((t) => t.activo === 1).map((t) => Number(t.id)));
    const a = ids(antes); const b = ids(nuevo.revision);
    return { nuevos: [...b].filter((x) => !a.has(x)).length, quitados: [...a].filter((x) => !b.has(x)).length };
  }, [nuevo, antes]);
  return (
    <Seccion titulo="Catálogo (Excel)" texto="El catálogo vive en un archivo de Excel dentro del repositorio. Puede descargarlo, corregirlo en su computadora y subirlo aquí: el panel lo revisa antes de publicarlo.">
      <div className="adm-acciones">
        <button className="boton boton-claro" type="button" disabled={!libro} onClick={() => libro && descargar(libro.bytes, "catalogo.xlsx")}><Icono nombre="pdf" tam={18} />Descargar el Excel actual</button>
        <label className="boton">
          <Icono nombre="nuevo" tam={18} />Subir un Excel nuevo
          <input ref={archivo} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void elegir(e.target.files)} hidden />
        </label>
      </div>
      {libro ? <p className="adm-nota">En el repositorio: {libro.revision.publicados} trámites publicados y {libro.revision.areas.length} áreas.</p> : <p className="adm-nota"><i className="adm-girando" /> Leyendo el Excel del repositorio…</p>}
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      {nuevo ? (
        <div className="adm-tarjeta">
          <h3>{nuevo.nombre}</h3>
          <p>{nuevo.revision.publicados} trámites publicados{diferencia ? ` (${diferencia.nuevos} nuevos, ${diferencia.quitados} que dejan de publicarse)` : ""} · {nuevo.revision.areas.length} áreas.</p>
          <Problemas revision={nuevo.revision} />
          {!nuevo.revision.errores.length ? (
            <div className="adm-forma">
              <label>¿Qué cambió? (se anota en el historial)<input className="campo" value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Ejemplo: costos 2027 de Tránsito" maxLength={120} /></label>
              <div className="adm-acciones">
                <button className="boton" type="button" onClick={() => void publicarNuevo()} disabled={Boolean(ocupado)}>Publicar este catálogo</button>
                <button className="boton boton-claro" type="button" onClick={() => setNuevo(null)}>Cancelar</button>
              </div>
            </div>
          ) : <p className="adm-nota">Corrija los errores en el Excel y vuelva a subirlo. La página publicada no cambia.</p>}
        </div>
      ) : null}
      {libro && !nuevo ? <Pulir sesion={sesion} libro={libro} formatos={formatos} publicar={publicar} alCambiarLibro={alCambiarLibro} /> : null}
    </Seccion>
  );
}

/**
 * Lo que el catálogo puede pulir sin que nada esté mal: requisitos que parecen ser otro trámite (se
 * enlazan con un clic), requisitos que salen con el dibujo genérico y cuántos trámites ya tienen
 * palabras sencillas y formato.
 */
function Pulir({ sesion, libro, formatos, publicar, alCambiarLibro }: { sesion: Sesion; libro: LibroCargado; formatos: Formatos; publicar: Publicar; alCambiarLibro(bytes: Uint8Array): Promise<void> }) {
  const sugerencias = libro.revision.sugerencias;
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [calidad, setCalidad] = useState<Calidad | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  useEffect(() => { let vivo = true; void cargarExcel().then((m) => { if (vivo) setCalidad(m.calidadDe(libro.revision)); }); return () => { vivo = false; }; }, [libro]);
  useEffect(() => { setElegidas(new Set()); }, [libro]);
  const clave = (s: { numero: number; posicion: number }) => `${s.numero}:${s.posicion}`;
  const alternar = (k: string) => setElegidas((antes) => { const n = new Set(antes); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const enlazar = async () => {
    const lista = sugerencias.filter((s) => elegidas.has(clave(s)) && s.id != null);
    if (!lista.length) return;
    setOcupado("Anotando los enlaces en el Excel y revisándolo…"); setFalla("");
    try {
      const { editarRenglones, revisarExcel, conPar } = await cargarExcel();
      const porTramite = new Map<number, string>();
      for (const s of lista) {
        const fila = libro.revision.tramites.find((t) => Number(t.id) === s.id);
        porTramite.set(s.id!, conPar(porTramite.get(s.id!) ?? fila?.requisitos_enlazados ?? "", s.posicion, s.destino));
      }
      const bytes = await editarRenglones(libro.bytes, [...porTramite.entries()].map(([id, valor]) => ({ tabla: "tramites" as const, id, cambios: { requisitos_enlazados: valor } })));
      const revision = await revisarExcel(bytes, formatos);
      if (revision.errores.length) { setFalla("El Excel no pasó la revisión después de anotar los enlaces: " + revision.errores[0]!.texto); return; }
      setOcupado(sesion.gh.conLlave ? "Guardando en GitHub…" : "Preparando el archivo para subirlo…");
      await publicar([{ ruta: RUTA_EXCEL, bytes }], `Panel: enlaza ${lista.length === 1 ? "1 requisito" : lista.length + " requisitos"} con su trámite`);
      await alCambiarLibro(bytes);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <div className="adm-pulir">
      <h3>Para pulir el catálogo</h3>
      {calidad ? (
        <div className="adm-cifras">
          <div><span>Con palabras sencillas</span><strong>{calidad.publicados - calidad.sinPalabrasSencillas} de {calidad.publicados}</strong></div>
          <div><span>Con formato oficial</span><strong>{calidad.conFormato} de {calidad.publicados}</strong></div>
          <div><span>Requisitos con dibujo propio</span><strong>{calidad.requisitos - calidad.genericos.length} de {calidad.requisitos}</strong></div>
        </div>
      ) : null}
      {sugerencias.length ? (
        <div className="adm-tarjeta adm-sugerencias">
          <h4>Requisitos que parecen ser otro trámite ({sugerencias.length})</h4>
          <p className="adm-nota">Si lo confirma, en la ficha ese requisito lleva un enlace: la persona abre el otro trámite con un toque y regresa con otro. Marque solo los que sí sean ese trámite.</p>
          <ul className="adm-opciones">
            {sugerencias.map((s) => (
              <li key={clave(s)}><label>
                <input type="checkbox" checked={elegidas.has(clave(s))} onChange={() => alternar(clave(s))} />
                <span><strong>Trámite {s.numero}, requisito {s.posicion}:</strong> «{s.requisito.length > 150 ? s.requisito.slice(0, 148) + "…" : s.requisito}»<small>Parece ser el trámite {s.destino}: {s.nombre}</small></span>
              </label></li>
            ))}
          </ul>
          <div className="adm-acciones">
            <button className="boton" type="button" disabled={!elegidas.size || Boolean(ocupado)} onClick={() => void enlazar()}>{elegidas.size ? `Enlazar ${elegidas.size === 1 ? "el elegido" : "los " + elegidas.size + " elegidos"}` : "Elija cuáles enlazar"}</button>
          </div>
        </div>
      ) : null}
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      {calidad?.genericos.length ? (
        <details className="adm-detalles">
          <summary>{calidad.genericos.length} requisitos salen con el dibujo genérico («Requisito»)</summary>
          <p className="adm-nota">No es un error: llevan el dibujo de una hoja. Para darles uno propio, abra el trámite en «Trámites» y use «Pictogramas de los requisitos» (por ejemplo 2=pago). Tipos: {calidad.tipos.filter((x) => x.clave !== "documento").map((x) => x.clave).join(", ")}.</p>
          <ul>{calidad.genericos.slice(0, 80).map((g) => <li key={g.id + ":" + g.posicion}><strong>Trámite {g.numero}, requisito {g.posicion}:</strong> {g.texto.length > 120 ? g.texto.slice(0, 118) + "…" : g.texto}</li>)}</ul>
          {calidad.genericos.length > 80 ? <p className="adm-nota">…y {calidad.genericos.length - 80} más.</p> : null}
        </details>
      ) : null}
    </div>
  );
}

function Editor({ sesion, libro, tabla, formatos, alSubirFormato, publicar, alCambiarLibro }: {
  sesion: Sesion; libro: LibroCargado | null; tabla: Tabla; formatos: Formatos; alSubirFormato(nombre: string, bytes: number): void; publicar: Publicar; alCambiarLibro(bytes: Uint8Array): Promise<void>;
}) {
  const [buscar, setBuscar] = useState("");
  // Archivos de formato elegidos en esta corrección: se publican junto con el Excel.
  const [adjuntos, setAdjuntos] = useState<Record<string, Archivo>>({});
  const [avisoFormato, setAvisoFormato] = useState("");
  const [id, setId] = useState<number | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [campos, setCampos] = useState<Campo[]>([]);
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const [errores, setErrores] = useState<Revision | null>(null);
  useEffect(() => { void cargarExcel().then((m) => setCampos(m.EDITABLES[tabla])); }, [tabla]);
  const filas = useMemo(() => (tabla === "tramites" ? libro?.revision.tramites : libro?.revision.areas) ?? [], [libro, tabla]);
  const plano = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const encontrados = useMemo(() => {
    const q = plano(buscar).trim();
    const lista = filas.map((f) => ({ id: Number(f.id), numero: f.numero == null ? null : Number(f.numero), titulo: String(f.nombre_ciudadano || f.nombre || ""), oficial: String(f.nombre ?? ""), extra: String(tabla === "areas" ? f.secretaria ?? "" : f.activo === 1 ? "" : "No publicado") }));
    if (!q) return lista.slice(0, 40);
    return lista.filter((x) => String(x.numero ?? "") === q || String(x.id) === q || plano(x.titulo + " " + x.oficial).includes(q)).slice(0, 40);
  }, [filas, buscar, tabla]);
  const fila = filas.find((f) => Number(f.id) === id);
  const abrir = (nuevoId: number) => {
    const f = filas.find((x) => Number(x.id) === nuevoId);
    if (!f) return;
    setId(nuevoId); setFalla(""); setErrores(null); setAdjuntos({}); setAvisoFormato("");
    setValores(Object.fromEntries(campos.map((c) => [c.campo, c.forma === "publicado" ? String(f[c.campo] === 1 ? 1 : 0) : String(f[c.campo] ?? "")])));
  };
  const cambios = useMemo(() => {
    if (!fila) return {};
    const c: Record<string, string | number> = {};
    for (const k of campos) {
      const antes = k.forma === "publicado" ? String(fila[k.campo] === 1 ? 1 : 0) : String(fila[k.campo] ?? "");
      if ((valores[k.campo] ?? "") !== antes) c[k.campo] = k.forma === "publicado" ? Number(valores[k.campo]) : valores[k.campo] ?? "";
    }
    return c;
  }, [fila, valores, campos]);
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!libro || id == null || !Object.keys(cambios).length) return;
    setOcupado("Aplicando el cambio al Excel y revisándolo…"); setFalla(""); setErrores(null);
    try {
      const { editarRenglon, revisarExcel, esArchivoDeFormato } = await cargarExcel();
      const bytes = await editarRenglon(libro.bytes, tabla, id, cambios);
      // Solo se suben los archivos que el trámite sigue nombrando (si se cambió de idea, el archivo no viaja).
      const nombrados = new Set(["formato", "formato_ejemplo"].map((c) => esArchivoDeFormato(valores[c])).filter(Boolean));
      const porSubir = Object.values(adjuntos).filter((a) => nombrados.has(nombreDe(a.ruta)));
      const conocidos: Formatos = formatos ? new Map([...formatos, ...porSubir.map((a) => [nombreDe(a.ruta), a.bytes.length] as [string, number])]) : null;
      const revision = await revisarExcel(bytes, conocidos);
      if (revision.errores.length) { setErrores(revision); return; }
      setOcupado(sesion.gh.conLlave ? "Guardando en GitHub…" : "Preparando el archivo para subirlo…");
      const nombre = String(fila?.nombre_ciudadano || fila?.nombre || "");
      const que = tabla === "tramites" ? `el trámite ${fila?.numero ?? id}` : `el área ${id}`;
      const corto = nombre.length > 60 ? nombre.slice(0, 58).replace(/\s+\S*$/, "") + "…" : nombre;
      await publicar([...porSubir, { ruta: RUTA_EXCEL, bytes }], `Panel: corrige ${que} (${corto})`);
      for (const a of porSubir) alSubirFormato(nombreDe(a.ruta), a.bytes.length);
      setAdjuntos({});
      await alCambiarLibro(bytes);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const esTramite = tabla === "tramites";
  /** Un archivo de formato elegido en el equipo: se revisa, se le da un nombre limpio y se anota en el campo. */
  const adjuntar = async (campo: string, lista: FileList | null) => {
    const f = lista?.[0];
    if (!f) return;
    setAvisoFormato(""); setFalla("");
    const { nombreDeFormato, EXTENSIONES_DE_FORMATO, PESO_MAXIMO_DE_FORMATO } = await cargarExcel();
    const nombre = nombreDeFormato(f.name);
    const extension = nombre.split(".").pop() ?? "";
    if (!EXTENSIONES_DE_FORMATO.includes(extension)) { setFalla(`«${f.name}» no es un tipo de archivo aceptado. Use PDF (recomendado) o Word, Excel u ODT.`); return; }
    if (f.size > PESO_MAXIMO_DE_FORMATO) { setFalla(`«${f.name}» pesa ${(f.size / 1048576).toFixed(1)} MB; el máximo es 3 MB para que abra rápido en un celular. Guárdelo como PDF «tamaño mínimo».`); return; }
    if (!f.size) { setFalla(`«${f.name}» está vacío.`); return; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (extension === "pdf" && new TextDecoder("latin1").decode(bytes.slice(0, 5)) !== "%PDF-") { setFalla(`«${f.name}» tiene terminación .pdf pero no es un PDF de verdad. Ábralo y guárdelo de nuevo como PDF.`); return; }
    setAdjuntos((antes) => ({ ...antes, [campo]: { ruta: `${CARPETA_FORMATOS}/${nombre}`, bytes } }));
    setValores((v) => ({ ...v, [campo]: nombre }));
    const yaEsta = formatos?.has(nombre);
    setAvisoFormato(`«${nombre}» (${Math.max(1, Math.round(f.size / 1024))} KB) se publicará junto con este cambio${yaEsta ? " y reemplaza al archivo del mismo nombre que ya estaba" : ""}.${extension !== "pdf" ? " No es PDF: en un celular puede no abrirse; conviene PDF." : ""}`);
  };
  return (
    <Seccion titulo={esTramite ? "Corregir un trámite" : "Corregir un área"} texto={esTramite ? "Busque el trámite, corrija lo necesario y guarde. El cambio se aplica al Excel del repositorio y se publica solo." : "Domicilio, horario, teléfono y correo de cada dependencia. Lo que cambie aquí se ve en todos sus trámites."}>
      {!libro ? <p className="adm-nota"><i className="adm-girando" /> Leyendo el Excel del repositorio…</p> : (
        <div className="adm-editor">
          <div className="adm-buscador">
            <label className="solo-lectores" htmlFor={"adm-buscar-" + tabla}>Buscar</label>
            <input id={"adm-buscar-" + tabla} className="campo" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={esTramite ? "Nombre o número del trámite" : "Nombre del área"} />
            <ul className="adm-resultados">
              {encontrados.map((x) => (
                <li key={x.id}><button type="button" className={x.id === id ? "activo" : ""} onClick={() => abrir(x.id)}>
                  {esTramite ? <span className="adm-num">{x.numero ?? "—"}</span> : null}
                  <span><strong>{x.titulo}</strong>{x.extra ? <small>{x.extra}</small> : null}</span>
                </button></li>
              ))}
              {!encontrados.length ? <li className="adm-nota">Sin resultados.</li> : null}
            </ul>
          </div>
          {fila ? (
            <form className="adm-forma adm-ficha" onSubmit={guardar}>
              <h3>{esTramite ? `Trámite ${fila.numero ?? ""}` : "Área"} · {String(fila.nombre ?? "")}</h3>
              {campos.map((c) => (
                <label key={c.campo}>{c.rotulo}
                  {c.forma === "parrafo" ? <textarea className="campo" rows={Math.min(12, Math.max(3, (valores[c.campo] ?? "").split("\n").length + 1))} value={valores[c.campo] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [c.campo]: e.target.value }))} />
                    : c.forma === "publicado" ? (
                      <select className="campo" value={valores[c.campo] ?? "1"} onChange={(e) => setValores((v) => ({ ...v, [c.campo]: e.target.value }))}>
                        <option value="1">Sí, se muestra en la página</option><option value="0">No (se oculta sin borrarlo)</option>
                      </select>
                    ) : c.forma === "entero" ? <input className="campo" inputMode="numeric" pattern="[0-9]*" maxLength={4} value={valores[c.campo] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [c.campo]: e.target.value.replace(/\D/g, "") }))} />
                    : <input className="campo" value={valores[c.campo] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [c.campo]: e.target.value }))} />}
                  {c.forma === "formato" ? (
                    <span className="adm-adjuntar">
                      <span className="boton boton-claro boton-chico" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (e.currentTarget.nextElementSibling as HTMLInputElement | null)?.click(); } }}
                        onClick={(e) => { e.preventDefault(); (e.currentTarget.nextElementSibling as HTMLInputElement | null)?.click(); }}><Icono nombre="nuevo" tam={16} />Subir un archivo</span>
                      <input type="file" hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.odt,application/pdf" onChange={(e) => { void adjuntar(c.campo, e.target.files); e.target.value = ""; }} />
                      {adjuntos[c.campo] && nombreDe(adjuntos[c.campo]!.ruta) === (valores[c.campo] ?? "").trim() ? <em>Archivo listo: {nombreDe(adjuntos[c.campo]!.ruta)}</em> : null}
                    </span>
                  ) : null}
                  {c.ayuda ? <small>{c.ayuda}</small> : null}
                </label>
              ))}
              <div className="adm-acciones adm-fijas">
                <button className="boton" type="submit" disabled={Boolean(ocupado) || !Object.keys(cambios).length}>{Object.keys(cambios).length ? `Guardar ${Object.keys(cambios).length === 1 ? "1 cambio" : Object.keys(cambios).length + " cambios"}` : "Sin cambios"}</button>
                <button className="boton boton-claro" type="button" onClick={() => abrir(id!)} disabled={!Object.keys(cambios).length}>Deshacer</button>
              </div>
              {avisoFormato ? <Aviso tipo="info">{avisoFormato}</Aviso> : null}
              {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
              {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
              {errores ? <Problemas revision={errores} /> : null}
            </form>
          ) : <div className="adm-vacio"><Icono nombre={esTramite ? "documento" : "lugar"} tam={40} /><p>Elija {esTramite ? "un trámite" : "un área"} de la lista.</p></div>}
        </div>
      )}
    </Seccion>
  );
}

// ================================================================================================ buscar y reemplazar
/** Un tramo de la celda alrededor de cada coincidencia: lo que se quita tachado y lo que se pone resaltado. */
function AntesYDespues({ h, nuevo }: { h: Hallazgo; nuevo: string }) {
  const MARGEN = 48;
  const vistos = h.tramos.slice(0, 3);
  return (
    <span className="adm-cambio">
      {vistos.map(([a, b], i) => {
        const desde = Math.max(0, a - MARGEN);
        const hasta = Math.min(h.antes.length, b + MARGEN);
        const previo = h.antes.slice(desde, a).replace(/\s+/g, " ");
        const resto = h.antes.slice(b, hasta).replace(/\s+/g, " ");
        return (
          <span key={i} className="adm-cambio-tramo">
            {desde > 0 ? "…" : ""}{previo}<del>{h.antes.slice(a, b)}</del><ins>{nuevo || "∅"}</ins>{resto}{hasta < h.antes.length ? "…" : ""}
          </span>
        );
      })}
      {h.veces > vistos.length ? <small>…y {h.veces - vistos.length} más en esta misma celda.</small> : null}
    </span>
  );
}

/**
 * Buscar y reemplazar en todo el catálogo. Nada cambia hasta ver la vista previa: cada celda muestra su
 * «antes → después» y se puede excluir. Antes de publicar se revisa el Excel y se repiten las frases de
 * control; el reemplazo queda en el historial y se deshace con un botón.
 */
function Reemplazar({ sesion, libro, formatos, publicar, alCambiarLibro }: { sesion: Sesion; libro: LibroCargado | null; formatos: Formatos; publicar: Publicar; alCambiarLibro(bytes: Uint8Array): Promise<void> }) {
  const [buscar, setBuscar] = useState("");
  const [nuevo, setNuevo] = useState("");
  const [columna, setColumna] = useState("");
  const [palabra, setPalabra] = useState(false);
  const [acentos, setAcentos] = useState(false);
  const [mayusculas, setMayusculas] = useState(false);
  const [columnas, setColumnas] = useState<Record<"areas" | "tramites", [string, string][]> | null>(null);
  const [hallazgos, setHallazgos] = useState<Hallazgo[] | null>(null);
  const [fuera, setFuera] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const [errores, setErrores] = useState<Revision | null>(null);
  const [examen, setExamen] = useState<{ antes: Examen; despues: Examen; bytes: Uint8Array; celdas: number } | null>(null);
  const [hecho, setHecho] = useState<{ anterior: Uint8Array; resultado: Uint8Array; buscar: string; nuevo: string; celdas: number } | null>(null);
  useEffect(() => { void cargarExcel().then((m) => setColumnas(m.COLUMNAS_DE_BUSQUEDA)); }, []);
  // La vista previa siempre corresponde a lo que está escrito: si algo cambia, se vuelve a buscar.
  useEffect(() => { setHallazgos(null); setFuera(new Set()); setErrores(null); setExamen(null); setFalla(""); }, [buscar, nuevo, columna, palabra, acentos, mayusculas, libro]);
  const corto = (x: string) => (x.length > 40 ? x.slice(0, 38) + "…" : x);
  const listo = buscar.trim().length >= 2 && buscar !== nuevo;
  const previsualizar = async (e: FormEvent) => {
    e.preventDefault();
    if (!libro || !listo) return;
    setOcupado("Buscando en todo el catálogo…"); setFalla(""); setHecho(null);
    try {
      const { buscarEnExcel } = await cargarExcel();
      setHallazgos(await buscarEnExcel(libro.bytes, buscar, nuevo, { columnas: columna ? [columna] : [], palabraCompleta: palabra, acentos, mayusculas }));
      setFuera(new Set());
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const elegidos = useMemo(() => (hallazgos ?? []).filter((h) => !fuera.has(h.clave)), [hallazgos, fuera]);
  const alternar = (k: string) => setFuera((antes) => { const n = new Set(antes); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const guardar = async (bytes: Uint8Array, celdas: number) => {
    if (!libro) return;
    setOcupado(sesion.gh.conLlave ? "Guardando en GitHub…" : "Preparando el archivo para subirlo…");
    const anterior = libro.bytes;
    await publicar([{ ruta: RUTA_EXCEL, bytes }], `Panel: reemplaza «${corto(buscar)}» por «${corto(nuevo)}» en ${celdas === 1 ? "1 celda" : celdas + " celdas"}`);
    setHecho({ anterior, resultado: bytes, buscar, nuevo, celdas });
    await alCambiarLibro(bytes);
  };
  const aplicar = async () => {
    if (!libro || !elegidos.length) return;
    setOcupado("Aplicando los cambios al Excel y revisándolo…"); setFalla(""); setErrores(null); setExamen(null);
    try {
      const { editarRenglones, revisarExcel, agruparCambios, examinar } = await cargarExcel();
      const bytes = await editarRenglones(libro.bytes, agruparCambios(elegidos));
      const revision = await revisarExcel(bytes, formatos);
      if (revision.errores.length) { setErrores(revision); return; }
      setOcupado("Repitiendo las frases de control del asistente…");
      const [antes, despues] = [await examinar(libro.bytes), await examinar(bytes)];
      // Si el asistente encuentra menos trámites que antes, no se publica sin que usted lo vea.
      if (despues.aciertos < antes.aciertos || despues.porcentaje < 95) { setExamen({ antes, despues, bytes, celdas: elegidos.length }); return; }
      await guardar(bytes, elegidos.length);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const publicarDeTodosModos = async () => {
    if (!examen || examen.despues.porcentaje < 95) return;
    try { await guardar(examen.bytes, examen.celdas); setExamen(null); } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const deshacer = async () => {
    if (!hecho || !libro) return;
    setOcupado("Regresando el catálogo a como estaba…"); setFalla("");
    try {
      await publicar([{ ruta: RUTA_EXCEL, bytes: hecho.anterior }], `Panel: deshace el reemplazo de «${corto(hecho.buscar)}» por «${corto(hecho.nuevo)}»`);
      await alCambiarLibro(hecho.anterior);
      setHecho(null);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const deAreas = (hallazgos ?? []).filter((h) => h.tabla === "areas");
  const deTramites = (hallazgos ?? []).filter((h) => h.tabla === "tramites");
  const propios = deTramites.filter((h) => h.campo === "domicilio_propio" || h.campo === "horario_propio").length;
  const veces = elegidos.reduce((s, h) => s + h.veces, 0);
  const sePuedeDeshacer = hecho && libro && libro.bytes === hecho.resultado;
  const grupo = (titulo: string, nota: ReactNode, lista: Hallazgo[]) => (!lista.length ? null : (
    <div className="adm-grupo-cambios">
      <h4>{titulo} <small>{lista.length === 1 ? "1 celda" : lista.length + " celdas"}</small></h4>
      {nota}
      <ul className="adm-opciones adm-cambios">
        {lista.slice(0, 400).map((h) => (
          <li key={h.clave}><label>
            <input type="checkbox" checked={!fuera.has(h.clave)} onChange={() => alternar(h.clave)} aria-label={`Cambiar ${h.rotulo} de ${h.titulo}`} />
            <span>
              <strong>{h.tabla === "tramites" ? `Trámite ${h.numero ?? "—"} · ` : ""}{h.titulo}</strong>
              <small>{h.rotulo}{h.enArea && h.afecta ? ` · se ve en ${h.afecta === 1 ? "1 trámite" : h.afecta + " trámites"}` : ""}</small>
              <AntesYDespues h={h} nuevo={nuevo} />
            </span>
          </label></li>
        ))}
      </ul>
      {lista.length > 400 ? <p className="adm-nota">Se muestran las primeras 400 celdas; las demás ({lista.length - 400}) también se cambian. Para verlas, acote la búsqueda a una columna.</p> : null}
    </div>
  ));
  return (
    <Seccion titulo="Buscar y reemplazar" texto="Cambia un texto en todo el catálogo de una vez: un teléfono, el nombre de una calle, una palabra mal escrita. Primero ve la lista de lo que cambiaría; nada se publica hasta que usted lo aprueba.">
      {!libro ? <p className="adm-nota"><i className="adm-girando" /> Leyendo el Excel del repositorio…</p> : (
        <>
          <form className="adm-forma adm-reemplazo" onSubmit={previsualizar}>
            <div className="adm-dos">
              <label>Buscar<input className="campo" value={buscar} onChange={(e) => setBuscar(e.target.value)} maxLength={200} placeholder="Texto que está hoy en el catálogo" /></label>
              <label>Reemplazar por<input className="campo" value={nuevo} onChange={(e) => setNuevo(e.target.value)} maxLength={300} placeholder="Texto nuevo (vacío = borrar ese texto)" /></label>
            </div>
            <label>Dónde buscar
              <select className="campo" value={columna} onChange={(e) => setColumna(e.target.value)}>
                <option value="">En todas las columnas de texto (Áreas y Trámites)</option>
                {columnas ? <optgroup label="Hoja «Áreas»">{columnas.areas.map(([c, r]) => <option key={c} value={"areas." + c}>{r}</option>)}</optgroup> : null}
                {columnas ? <optgroup label="Hoja «Trámites»">{columnas.tramites.map(([c, r]) => <option key={c} value={"tramites." + c}>{r}</option>)}</optgroup> : null}
              </select>
            </label>
            <div className="adm-casillas">
              <label><input type="checkbox" checked={palabra} onChange={(e) => setPalabra(e.target.checked)} /> Solo la palabra completa <small>(«Av» no cambia «Avenida»)</small></label>
              <label><input type="checkbox" checked={acentos} onChange={(e) => setAcentos(e.target.checked)} /> Distinguir acentos <small>(«tramite» no encuentra «trámite»)</small></label>
              <label><input type="checkbox" checked={mayusculas} onChange={(e) => setMayusculas(e.target.checked)} /> Distinguir mayúsculas</label>
            </div>
            <div className="adm-acciones">
              <button className="boton" type="submit" disabled={!listo || Boolean(ocupado)}><Icono nombre="buscar" tam={18} />Ver qué cambiaría</button>
            </div>
            {buscar.trim().length === 1 ? <p className="adm-nota">Escriba al menos dos letras para buscar.</p> : null}
            {buscar && buscar === nuevo ? <p className="adm-nota">El texto nuevo es igual al buscado: no hay nada que cambiar.</p> : null}
          </form>
          {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
          {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
          {hecho ? (
            <Aviso tipo="bien">
              <p>Se reemplazó «{corto(hecho.buscar)}» por «{corto(hecho.nuevo)}» en {hecho.celdas === 1 ? "1 celda" : hecho.celdas + " celdas"}. {sesion.gh.conLlave ? "Ya se está publicando." : "Falta subir el archivo a GitHub (arriba están los pasos)."}</p>
              {sePuedeDeshacer
                ? <div className="adm-acciones"><button className="boton boton-claro" type="button" disabled={Boolean(ocupado)} onClick={() => void deshacer()}><Icono nombre="actualizar" tam={18} />Deshacer este reemplazo</button></div>
                : <p className="adm-nota">Después hubo otros cambios: para regresar, use «Historial» y restaure la versión anterior.</p>}
            </Aviso>
          ) : null}
          {hallazgos && !hallazgos.length ? <Aviso tipo="info">No encontré «{corto(buscar)}» en {columna ? "esa columna" : "el catálogo"}{nuevo && nuevo.toLowerCase().includes(buscar.toLowerCase()) ? " (o ya dice el texto nuevo en todos lados)" : ""}. Revise cómo está escrito, o quite «Solo la palabra completa» y «Distinguir acentos».</Aviso> : null}
          {hallazgos?.length ? (
            <div className="adm-vista-previa" aria-live="polite">
              <h3>Vista previa: {hallazgos.length === 1 ? "1 celda" : hallazgos.length + " celdas"} con «{corto(buscar)}»</h3>
              {!nuevo ? <Aviso tipo="info">«Reemplazar por» está vacío: el texto encontrado <strong>se borra</strong>.</Aviso> : null}
              {grupo("En la hoja «Áreas»", <p className="adm-nota adm-fuente"><Icono nombre="aviso" tam={16} />Este dato vive en la hoja «Áreas»: al cambiarlo aquí una sola vez se corrige en todos los trámites de esa área.{propios ? ` Además hay ${propios === 1 ? "1 trámite" : propios + " trámites"} con domicilio u horario propio (abajo).` : ""}</p>, deAreas)}
              {grupo("En la hoja «Trámites»", null, deTramites)}
              {errores ? <Problemas revision={errores} /> : null}
              {examen ? (
                <Aviso tipo={examen.despues.porcentaje < 95 ? "mal" : "info"}>
                  <p><strong>El asistente encontraría menos trámites con este cambio:</strong> las frases de control pasan de {examen.antes.aciertos} a {examen.despues.aciertos} de {examen.despues.total} ({examen.despues.porcentaje} %).</p>
                  <ul>{examen.despues.fallas.filter((f) => !examen.antes.fallas.some((g) => g.frase === f.frase)).slice(0, 8).map((f) => <li key={f.frase}>«{f.frase}» ya no llevaría al trámite {f.numero ?? ""} ({f.nombre}).</li>)}</ul>
                  {examen.despues.porcentaje < 95
                    ? <p>Con menos de 95 % la publicación se detendría sola. Excluya de la lista los nombres o palabras clave que cambian y vuelva a intentar.</p>
                    : <div className="adm-acciones"><button className="boton boton-claro" type="button" disabled={Boolean(ocupado)} onClick={() => void publicarDeTodosModos()}>Publicar de todos modos</button><button className="boton" type="button" onClick={() => setExamen(null)}>Mejor reviso la lista</button></div>}
                </Aviso>
              ) : null}
              <div className="adm-acciones adm-fijas">
                <button className="boton" type="button" disabled={!elegidos.length || Boolean(ocupado)} onClick={() => void aplicar()}>
                  {elegidos.length ? `Reemplazar en ${elegidos.length === 1 ? "1 celda" : elegidos.length + " celdas"}${veces > elegidos.length ? ` (${veces} veces)` : ""}` : "Nada elegido"}
                </button>
                <button className="boton boton-claro" type="button" onClick={() => setFuera(elegidos.length ? new Set(hallazgos.map((h) => h.clave)) : new Set())}>{elegidos.length ? "Quitar todas las marcas" : "Marcar todas"}</button>
              </div>
              <p className="adm-nota">Antes de publicar se revisa el Excel completo y se repiten las frases de control del asistente. El cambio queda en «Historial».</p>
            </div>
          ) : null}
        </>
      )}
    </Seccion>
  );
}

interface Editables { configuracion: Record<string, unknown>; textos: Record<string, unknown>; frecuentes: Record<string, unknown> }
const CAMPOS_TEXTOS: { archivo: keyof Editables; ruta: string[]; rotulo: string; forma: "linea" | "parrafo" | "lista" | "numero"; ayuda?: string }[] = [
  { archivo: "textos", ruta: ["asistente"], rotulo: "Nombre del asistente", forma: "linea", ayuda: "Se presenta siempre como asistente virtual del Ayuntamiento." },
  { archivo: "textos", ruta: ["ciudadano", "portada_titulo"], rotulo: "Saludo de la portada", forma: "linea", ayuda: "{momento} se cambia por buenos días, buenas tardes o buenas noches." },
  { archivo: "textos", ruta: ["ciudadano", "portada_texto"], rotulo: "Texto de la portada", forma: "parrafo" },
  { archivo: "textos", ruta: ["ciudadano", "bienvenida"], rotulo: "Bienvenida", forma: "parrafo" },
  { archivo: "textos", ruta: ["ciudadano", "sin_resultado"], rotulo: "Cuando no encuentra el trámite", forma: "parrafo", ayuda: "{mensaje} es lo que escribió la persona." },
  { archivo: "textos", ruta: ["ciudadano", "pie_tramite"], rotulo: "Nota al pie de cada trámite", forma: "parrafo" },
  { archivo: "frecuentes", ruta: ["ciudadano"], rotulo: "Lo más consultado (una frase por renglón)", forma: "lista" },
  { archivo: "configuracion", ruta: ["whatsapp"], rotulo: "WhatsApp de atención", forma: "linea", ayuda: "Con lada, por ejemplo +52 744 123 4567. Vacío = no se muestra." },
  { archivo: "configuracion", ruta: ["correo_reportes"], rotulo: "Correo para reportes de datos incorrectos", forma: "linea", ayuda: "Vacío = no aparece el botón «Reportar un dato incorrecto»." },
  { archivo: "configuracion", ruta: ["institucion"], rotulo: "Institución", forma: "linea" },
  { archivo: "configuracion", ruta: ["dependencia"], rotulo: "Dependencia responsable", forma: "linea" },
  { archivo: "configuracion", ruta: ["quiosco_espera_segundos"], rotulo: "Quiosco: segundos sin uso para volver al inicio", forma: "numero" },
];
const tomar = (o: unknown, ruta: string[]): unknown => ruta.reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);
const poner = (o: Record<string, unknown>, ruta: string[], valor: unknown): Record<string, unknown> => {
  const copia: Record<string, unknown> = { ...o };
  if (ruta.length === 1) { copia[ruta[0]!] = valor; return copia; }
  copia[ruta[0]!] = poner((o[ruta[0]!] as Record<string, unknown>) ?? {}, ruta.slice(1), valor);
  return copia;
};
const aTexto = (v: unknown, forma: string) => (Array.isArray(v) ? (forma === "lista" ? v.join("\n") : String(v[0] ?? "")) : v == null ? "" : String(v));

function Textos({ sesion, publicar }: { sesion: Sesion; publicar: Publicar }) {
  const [base, setBase] = useState<Editables | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const clave = (c: (typeof CAMPOS_TEXTOS)[number]) => c.archivo + ":" + c.ruta.join(".");
  const cargar = useCallback(async () => {
    try {
      const [configuracion, textos, frecuentes] = await Promise.all(["configuracion", "textos", "frecuentes"].map(async (n) => JSON.parse(await sesion.gh.leerTexto(`contenido/${n}.json`)) as Record<string, unknown>));
      const b = { configuracion: configuracion!, textos: textos!, frecuentes: frecuentes! };
      setBase(b);
      setValores(Object.fromEntries(CAMPOS_TEXTOS.map((c) => [clave(c), aTexto(tomar(b[c.archivo], c.ruta), c.forma)])));
    } catch (x) { setFalla(mensajeDe(x)); }
  }, [sesion]);
  useEffect(() => { void cargar(); }, [cargar]);
  const cambiados = base ? CAMPOS_TEXTOS.filter((c) => (valores[clave(c)] ?? "") !== aTexto(tomar(base[c.archivo], c.ruta), c.forma)) : [];
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!base || !cambiados.length) return;
    let nuevo: Editables = { ...base };
    for (const c of cambiados) {
      const texto = (valores[clave(c)] ?? "").trim();
      const anterior = tomar(base[c.archivo], c.ruta);
      let valor: unknown = texto;
      if (c.forma === "lista") valor = texto.split("\n").map((l) => l.trim()).filter(Boolean);
      else if (c.forma === "numero") { valor = Number(texto); if (!Number.isFinite(valor as number) || (valor as number) < 30) { setFalla(`«${c.rotulo}» debe ser un número de 30 o más.`); return; } }
      else if (Array.isArray(anterior)) valor = [texto, ...anterior.slice(1)]; // frases alternas: se cambia la primera
      nuevo = { ...nuevo, [c.archivo]: poner(nuevo[c.archivo], c.ruta, valor) };
    }
    const archivos = (Object.keys(nuevo) as (keyof Editables)[]).filter((k) => nuevo[k] !== base[k]).map((k) => ({ ruta: `contenido/${k}.json`, bytes: enJSON(nuevo[k]) }));
    setOcupado(sesion.gh.conLlave ? "Guardando en GitHub…" : "Preparando el archivo para subirlo…"); setFalla("");
    try {
      await publicar(archivos, `Panel: cambia ${cambiados.map((c) => c.rotulo.toLowerCase()).slice(0, 3).join(", ")}${cambiados.length > 3 ? "…" : ""}`);
      setBase(nuevo);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <Seccion titulo="Textos y datos generales" texto="Cómo saluda el asistente, lo más consultado y los datos de contacto. Los demás textos se editan en la carpeta «contenido» del repositorio.">
      {!base ? (falla ? <Aviso tipo="mal">{falla}</Aviso> : <p className="adm-nota"><i className="adm-girando" /> Leyendo del repositorio…</p>) : (
        <form className="adm-forma adm-ficha" onSubmit={guardar}>
          {CAMPOS_TEXTOS.map((c) => (
            <label key={clave(c)}>{c.rotulo}
              {c.forma === "parrafo" || c.forma === "lista" ? <textarea className="campo" rows={c.forma === "lista" ? 7 : 3} value={valores[clave(c)] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [clave(c)]: e.target.value }))} />
                : <input className="campo" type={c.forma === "numero" ? "number" : "text"} min={c.forma === "numero" ? 30 : undefined} value={valores[clave(c)] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [clave(c)]: e.target.value }))} />}
              {c.ayuda ? <small>{c.ayuda}</small> : null}
            </label>
          ))}
          <div className="adm-acciones adm-fijas">
            <button className="boton" type="submit" disabled={Boolean(ocupado) || !cambiados.length}>{cambiados.length ? `Guardar ${cambiados.length === 1 ? "1 cambio" : cambiados.length + " cambios"}` : "Sin cambios"}</button>
            <button className="boton boton-claro" type="button" disabled={!cambiados.length} onClick={() => void cargar()}>Deshacer</button>
          </div>
          {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
          {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
        </form>
      )}
    </Seccion>
  );
}

function Historial({ sesion, publicar, alCambiarLibro }: { sesion: Sesion; publicar: Publicar; alCambiarLibro(bytes: Uint8Array): Promise<void> }) {
  const [catalogo, setCatalogo] = useState<Cambio[] | null>(null);
  const [contenido, setContenido] = useState<Cambio[] | null>(null);
  const [falla, setFalla] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [confirmar, setConfirmar] = useState<Cambio | null>(null);
  useEffect(() => {
    void (async () => {
      try {
        const [a, b] = await Promise.all([sesion.gh.historial(RUTA_EXCEL, 15), sesion.gh.historial("contenido", 10)]);
        setCatalogo(a); setContenido(b);
      } catch (x) { setFalla(mensajeDe(x)); }
    })();
  }, [sesion]);
  const bajar = async (c: Cambio) => {
    setOcupado("Descargando esa versión…");
    try { descargar((await sesion.gh.leer(RUTA_EXCEL, c.sha)).bytes, `catalogo-${c.fecha.slice(0, 10)}-${c.sha.slice(0, 7)}.xlsx`); } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const restaurar = async (c: Cambio) => {
    setConfirmar(null); setOcupado("Restaurando esa versión del catálogo…"); setFalla("");
    try {
      const { bytes } = await sesion.gh.leer(RUTA_EXCEL, c.sha);
      const { revisarExcel } = await cargarExcel();
      const revision = await revisarExcel(bytes, null);
      if (revision.errores.length) { setFalla("Esa versión tiene errores con las reglas actuales; descárguela, corríjala y súbala desde «Catálogo»."); return; }
      await publicar([{ ruta: RUTA_EXCEL, bytes }], `Panel: restaura el catálogo del ${c.fecha.slice(0, 10)} (${c.sha.slice(0, 7)})`);
      await alCambiarLibro(bytes);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const fila = (c: Cambio, i: number, conAcciones: boolean) => (
    <li key={c.sha}>
      <span className="adm-punto" aria-hidden="true" />
      <div><strong>{c.mensaje}</strong><small>{fechaLarga(c.fecha)} · {c.autor} · <a href={c.enlace} target="_blank" rel="noopener noreferrer">{c.sha.slice(0, 7)}</a>{i === 0 ? " · vigente" : ""}</small></div>
      {conAcciones ? <span className="adm-mini-acciones">
        <button type="button" className="enlace-boton" onClick={() => void bajar(c)}>Descargar</button>
        {i > 0 ? <button type="button" className="enlace-boton" onClick={() => setConfirmar(c)}>Restaurar</button> : null}
      </span> : null}
    </li>
  );
  return (
    <Seccion titulo="Historial" texto="Cada cambio queda guardado. Si algo salió mal, puede regresar el catálogo a una versión anterior.">
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {confirmar ? (
        <Aviso tipo="info">
          <p>¿Regresar el catálogo a la versión del <strong>{fechaLarga(confirmar.fecha)}</strong> («{confirmar.mensaje}»)? Se guarda como un cambio nuevo: la versión actual no se pierde.</p>
          <div className="adm-acciones"><button className="boton" type="button" onClick={() => void restaurar(confirmar)}>Sí, restaurar</button><button className="boton boton-claro" type="button" onClick={() => setConfirmar(null)}>Cancelar</button></div>
        </Aviso>
      ) : null}
      <h3>Catálogo</h3>
      {!catalogo ? <p className="adm-nota"><i className="adm-girando" /> Consultando…</p> : <ul className="adm-lista">{catalogo.map((c, i) => fila(c, i, true))}</ul>}
      <h3>Textos y configuración</h3>
      {!contenido ? <p className="adm-nota"><i className="adm-girando" /> Consultando…</p> : <ul className="adm-lista">{contenido.map((c, i) => fila(c, i, false))}</ul>}
    </Seccion>
  );
}

function AccesoSeccion({ sesion, publicar, alCambiar, alSalir }: { sesion: Sesion; publicar: Publicar; alCambiar(s: Sesion): void; alSalir(): void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [otra, setOtra] = useState("");
  const [llaveActual, setLlaveActual] = useState("");
  const [token, setToken] = useState("");
  const [vence, setVence] = useState(sesion.acceso.vence ?? "");
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const [hecho, setHecho] = useState("");
  const f = fuerza(nueva, sesion.usuario);
  const conLlave = sesion.gh.conLlave;
  const repo = sesion.acceso.repositorio || sesion.gh.repositorio;
  const comprobar = async (clave: string) => (await abrirAcceso(sesion.usuario, clave, sesion.acceso)).valido;
  const cambiarClave = async (e: FormEvent) => {
    e.preventDefault();
    setFalla(""); setHecho("");
    if (f.falta.length) { setFalla("A la contraseña nueva le falta: " + f.falta.join(", ") + "."); return; }
    if (nueva !== otra) { setFalla("Las dos contraseñas nuevas no coinciden."); return; }
    setOcupado("Comprobando…");
    try {
      if (!(await comprobar(actual))) { setFalla("La contraseña actual no es correcta."); return; }
      setOcupado("Cifrando…");
      const acceso = await crearAcceso(sesion.usuario, nueva, repo, conLlave ? sesion.token : undefined, conLlave ? vence || undefined : undefined);
      const r = await publicar([{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], "Panel: cambia la contraseña de administración");
      alCambiar({ ...sesion, acceso });
      setActual(""); setNueva(""); setOtra("");
      setHecho(r === "guardado" ? "Listo: la contraseña nueva vale desde ahora." : "La contraseña nueva valdrá en cuanto suba el archivo «acceso.json» a GitHub (recuadro de arriba). Mientras tanto sigue valiendo la anterior.");
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const conectar = async (e: FormEvent) => {
    e.preventDefault();
    setFalla(""); setHecho("");
    if (!token.trim()) { setFalla("Pegue la llave (token) de GitHub."); return; }
    setOcupado("Comprobando…");
    try {
      if (!(await comprobar(llaveActual))) { setFalla("La contraseña actual no es correcta."); return; }
      const gh = new GitHub(token.trim(), repo);
      const r = await gh.repo();
      setOcupado("Cifrando y guardando…");
      const acceso = await crearAcceso(sesion.usuario, llaveActual, repo, token.trim(), vence || undefined);
      await gh.guardar([{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], conLlave ? "Panel: renueva la llave de GitHub" : "Panel: registra la llave opcional de GitHub", r.rama);
      alCambiar({ ...sesion, gh, token: token.trim(), rama: r.rama, enlace: r.enlace, acceso });
      setLlaveActual(""); setToken("");
      setHecho("Listo: desde ahora el panel guarda con un clic.");
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const quitar = async () => {
    setFalla(""); setHecho("");
    if (!llaveActual) { setFalla("Escriba su contraseña actual para quitar la llave."); return; }
    setOcupado("Comprobando…");
    try {
      if (!(await comprobar(llaveActual))) { setFalla("La contraseña actual no es correcta."); return; }
      const acceso = await crearAcceso(sesion.usuario, llaveActual, repo);
      await sesion.gh.guardar([{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], "Panel: quita la llave de GitHub", sesion.rama);
      alCambiar(await sesionSinLlave(repo, sesion.usuario, acceso));
      setLlaveActual("");
      setHecho("Listo: se quitó la llave. El panel sigue funcionando sin llave; conviene también borrarla en GitHub (Settings › Developer settings › Fine-grained tokens).");
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <Seccion titulo="Acceso" texto={<>Sesión de <strong>{sesion.usuario}</strong> en {repo}. {conLlave
      ? "Con llave: el panel guarda con un clic. La sesión se cierra sola tras 30 minutos sin uso o al cerrar la pestaña."
      : "Sin llave: los cambios se suben a GitHub con su propia cuenta. La sesión se cierra al cerrar la pestaña."}</>}>
      <form className="adm-forma adm-ficha" onSubmit={cambiarClave}>
        <h3>Cambiar la contraseña</h3>
        <label>Contraseña actual<input className="campo" type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" required /></label>
        <label>Contraseña nueva<input className="campo" type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" required minLength={12} /></label>
        {nueva ? <><div className={"adm-fuerza nivel-" + f.nivel} aria-hidden="true"><i /><i /><i /><i /></div><p className="adm-nota">{f.falta.length ? "Le falta: " + f.falta.join(", ") + "." : "Contraseña adecuada."}</p></> : null}
        <label>Repita la contraseña nueva<input className="campo" type="password" value={otra} onChange={(e) => setOtra(e.target.value)} autoComplete="new-password" required /></label>
        <div className="adm-acciones">
          <button className="boton" type="submit" disabled={Boolean(ocupado)}>Cambiar la contraseña</button>
          <button className="boton boton-claro" type="button" onClick={alSalir}>Cerrar sesión</button>
        </div>
      </form>
      <details className="adm-detalles adm-llave" open={conLlave}>
        <summary>Guardar con un clic: llave de GitHub (opcional)</summary>
        <p className="adm-nota">No hace falta para usar el panel. Con una llave (token) de GitHub, el panel guarda y publica sin descargar ni subir archivos. La llave se guarda cifrada con su contraseña dentro de la página, así que solo conviene con una contraseña larga (16 caracteres o más).</p>
        <form className="adm-forma" onSubmit={conectar}>
          {!conLlave ? (
            <ol className="adm-instrucciones">
              <li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub → Fine-grained tokens → Generate new token</a> (con la cuenta dueña del repositorio).</li>
              <li><em>Repository access</em> → <em>Only select repositories</em> → solo este repositorio.</li>
              <li><em>Repository permissions</em>: <strong>Contents: Read and write</strong> y <strong>Actions: Read and write</strong>.</li>
              <li><em>Generate token</em>, cópielo y péguelo aquí abajo.</li>
            </ol>
          ) : null}
          <label>Contraseña actual<input className="campo" type="password" value={llaveActual} onChange={(e) => setLlaveActual(e.target.value)} autoComplete="current-password" /></label>
          <label>{conLlave ? "Llave nueva (solo para renovarla)" : "Llave de GitHub"}<input className="campo" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" /></label>
          <label>¿Cuándo vence la llave? (opcional, para recordárselo)<input className="campo" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
          <div className="adm-acciones">
            <button className="boton" type="submit" disabled={Boolean(ocupado)}>{conLlave ? "Renovar la llave" : "Registrar la llave"}</button>
            {conLlave ? <button className="boton boton-claro" type="button" disabled={Boolean(ocupado)} onClick={() => void quitar()}>Quitar la llave</button> : null}
          </div>
        </form>
      </details>
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      {hecho ? <Aviso tipo="bien">{hecho}</Aviso> : null}
    </Seccion>
  );
}

// ================================================================================================ panel
type Pestana = "resumen" | "catalogo" | "tramites" | "areas" | "reemplazar" | "textos" | "historial" | "acceso";
const PESTANAS: [Pestana, string, string][] = [
  ["resumen", "Resumen", "pantalla"], ["catalogo", "Catálogo (Excel)", "documento"], ["tramites", "Trámites", "lista"],
  ["areas", "Áreas", "lugar"], ["reemplazar", "Buscar y reemplazar", "buscar"], ["textos", "Textos y datos", "letra"], ["historial", "Historial", "historial"], ["acceso", "Acceso", "seguridad"],
];

function Tablero({ sesion, aviso, inicial, alPendiente, alCambiarSesion, alSalir }: {
  sesion: Sesion; aviso: string; inicial: Pendiente | null; alPendiente(hay: boolean): void; alCambiarSesion(s: Sesion): void; alSalir(): void;
}) {
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [libro, setLibro] = useState<LibroCargado | null>(null);
  const [fallaLibro, setFallaLibro] = useState("");
  const [siguiendo, setSiguiendo] = useState<{ commit?: string; desde?: number; antes?: string | null; clave: number } | null>(null);
  const [pendiente, setPendiente] = useState<Pendiente | null>(inicial);
  const [avisoVisible, setAvisoVisible] = useState(aviso);
  const [vuelta, setVuelta] = useState(0);
  // Archivos de la carpeta «formatos» del repositorio. undefined = todavía no se consulta; null = no se pudo.
  const [formatos, setFormatos] = useState<Formatos | undefined>(undefined);
  useEffect(() => { alPendiente(Boolean(pendiente)); }, [pendiente, alPendiente]);
  // Se anota qué versión estaba publicada al preparar el cambio: cuando la página cambie de versión, ya salió.
  useEffect(() => {
    if (!pendiente || pendiente.antes !== undefined) return;
    let vivo = true;
    void publicadoAhora().then((v) => { if (vivo) setPendiente((p) => (p && p.antes === undefined ? { ...p, antes: v } : p)); });
    return () => { vivo = false; };
  }, [pendiente]);
  const recargar = useCallback(async () => {
    try {
      setFallaLibro("");
      const [{ bytes, sha }, lista] = await Promise.all([
        sesion.gh.leer(RUTA_EXCEL),
        sesion.gh.carpeta(CARPETA_FORMATOS).then((l) => new Map(l.filter((x) => !/^leeme|^readme|^\./i.test(x.nombre)).map((x) => [x.nombre, x.bytes] as [string, number]))).catch(() => null),
      ]);
      // Lo que está pendiente de subir también cuenta como presente.
      const conPendientes: Formatos = lista ? new Map([...lista, ...porSubir.current]) : null;
      setFormatos(conPendientes);
      const { revisarExcel } = await cargarExcel();
      setLibro({ bytes, sha, revision: await revisarExcel(bytes, conPendientes) });
    } catch (x) { setFallaLibro(mensajeDe(x)); }
  }, [sesion]);
  const porSubir = useRef(new Map<string, number>());
  const formatosAlDia = useRef<Formatos>(null);
  formatosAlDia.current = formatos ?? null;
  const anotarFormato = useCallback((nombre: string, bytes: number) => {
    porSubir.current.set(nombre, bytes);
    setFormatos((antes) => (antes ? new Map([...antes, [nombre, bytes]]) : antes));
  }, []);
  // Lo que se acaba de guardar (o preparar para subir) se queda como base de los siguientes cambios.
  const cambiarLibro = useCallback(async (bytes: Uint8Array) => {
    const { revisarExcel } = await cargarExcel();
    const conocidos = formatosAlDia.current ? new Map([...formatosAlDia.current, ...porSubir.current]) : null;
    setLibro({ bytes, sha: "", revision: await revisarExcel(bytes, conocidos) });
  }, []);
  const necesitaLibro = pestana === "catalogo" || pestana === "tramites" || pestana === "areas" || pestana === "reemplazar";
  useEffect(() => { if (necesitaLibro && !libro) void recargar(); }, [necesitaLibro, libro, recargar]);
  const publicar = useCallback<Publicar>(async (archivos, mensaje) => {
    if (sesion.gh.conLlave) {
      const r = await sesion.gh.guardar(archivos, mensaje, sesion.rama);
      setSiguiendo({ commit: r.sha, clave: Date.now() });
      return "guardado";
    }
    // Sin llave: se juntan los cambios (el archivo más reciente de cada ruta) hasta que se suban.
    setPendiente((p) => ({
      archivos: [...(p?.archivos ?? []).filter((a) => !archivos.some((b) => b.ruta === a.ruta)), ...archivos],
      mensajes: [...(p?.mensajes ?? []), mensaje.replace(/^Panel: /, "").replace(/^./, (l) => l.toUpperCase())],
      desde: Date.now(),
      antes: p?.antes,
    }));
    setSiguiendo(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
    return "a-mano";
  }, [sesion]);
  const subido = () => { if (!pendiente) return; setSiguiendo({ desde: pendiente.desde, antes: pendiente.antes, clave: Date.now() }); setPendiente(null); };
  const descartar = () => {
    porSubir.current.clear();
    setPendiente(null);
    setLibro(null); // vuelve a leer el Excel tal como está en GitHub
    setVuelta((n) => n + 1);
  };
  return (
    <div className="adm-tablero">
      <nav className="adm-menu" aria-label="Secciones del panel">
        {PESTANAS.map(([p, texto, icono]) => (
          <button key={p} type="button" className={p === pestana ? "activo" : ""} aria-current={p === pestana ? "page" : undefined} onClick={() => setPestana(p)}><Icono nombre={icono} tam={18} />{texto}</button>
        ))}
      </nav>
      <div className="adm-contenido">
        {avisoVisible ? <Aviso tipo="info">{avisoVisible} <button type="button" className="enlace-boton" onClick={() => setAvisoVisible("")}>Entendido</button></Aviso> : null}
        {pendiente ? <SubirAGitHub gh={sesion.gh} rama={sesion.rama} pendiente={pendiente} alSubido={subido} alDescartar={descartar} /> : null}
        {siguiendo ? <Seguimiento key={siguiendo.clave} gh={sesion.gh} commit={siguiendo.commit} desde={siguiendo.desde} antes={siguiendo.antes} alTerminar={() => setSiguiendo(null)} /> : null}
        {fallaLibro && necesitaLibro ? <Aviso tipo="mal">{fallaLibro} <button type="button" className="enlace-boton" onClick={() => void recargar()}>Reintentar</button></Aviso> : null}
        <div key={vuelta}>
          {pestana === "resumen" ? <Resumen sesion={sesion} alSeguir={(commit) => setSiguiendo({ commit, clave: Date.now() })} /> : null}
          {pestana === "catalogo" ? <Catalogo sesion={sesion} libro={libro} formatos={formatos ?? null} publicar={publicar} alCambiarLibro={cambiarLibro} /> : null}
          {pestana === "tramites" ? <Editor sesion={sesion} libro={libro} tabla="tramites" formatos={formatos ?? null} alSubirFormato={anotarFormato} publicar={publicar} alCambiarLibro={cambiarLibro} /> : null}
          {pestana === "areas" ? <Editor sesion={sesion} libro={libro} tabla="areas" formatos={formatos ?? null} alSubirFormato={anotarFormato} publicar={publicar} alCambiarLibro={cambiarLibro} /> : null}
          {pestana === "reemplazar" ? <Reemplazar sesion={sesion} libro={libro} formatos={formatos ?? null} publicar={publicar} alCambiarLibro={cambiarLibro} /> : null}
          {pestana === "textos" ? <Textos sesion={sesion} publicar={publicar} /> : null}
          {pestana === "historial" ? <Historial sesion={sesion} publicar={publicar} alCambiarLibro={cambiarLibro} /> : null}
          {pestana === "acceso" ? <AccesoSeccion sesion={sesion} publicar={publicar} alCambiar={alCambiarSesion} alSalir={alSalir} /> : null}
        </div>
      </div>
    </div>
  );
}

export default function Panel() {
  useHojas(HOJAS.ciudadano, "pagina-admin", "Administración — Atención Ciudadana");
  const { version } = useDatos();
  const repo = repositorioProbable(version?.repositorio);
  const [fase, setFase] = useState<"cargando" | "configurar" | "entrar" | "panel">("cargando");
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [aviso, setAviso] = useState("");
  const [inicial, setInicial] = useState<Pendiente | null>(null);
  const [hayPendiente, setHayPendiente] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const ultimoUso = useRef(Date.now());
  useEffect(() => {
    let vivo = true;
    void leerAcceso(repo).then((a) => { if (!vivo) return; setAcceso(a); setFase(a ? "entrar" : "configurar"); });
    return () => { vivo = false; };
  }, [repo]);
  const navegar = useNavigate();
  // Al salir, el acceso vuelve a quedar oculto: para entrar otra vez hay que repetir la seña de la casa.
  const salir = useCallback(() => { setSesion(null); setConfirmarSalida(false); cerrarAdmin(); navegar("/", { replace: true }); }, [navegar]);
  const pedirSalida = () => { if (hayPendiente && !confirmarSalida) setConfirmarSalida(true); else salir(); };
  // Con llave, la sesión se cierra sola tras 30 minutos sin uso (la llave solo vive en la memoria de esta pestaña).
  // Sin llave no hay nada delicado en memoria: se cierra al cerrar la pestaña.
  useEffect(() => {
    if (!sesion?.token) return;
    const tocar = () => { ultimoUso.current = Date.now(); };
    const eventos = ["pointerdown", "keydown", "wheel"] as const;
    eventos.forEach((e) => document.addEventListener(e, tocar, { passive: true }));
    const reloj = setInterval(() => { if (Date.now() - ultimoUso.current > INACTIVIDAD) salir(); }, 30_000);
    return () => { clearInterval(reloj); eventos.forEach((e) => document.removeEventListener(e, tocar)); };
  }, [sesion, salir]);
  const entrar = (s: Sesion, av = "", ini: Pendiente | null = null) => {
    ultimoUso.current = Date.now(); setAcceso(s.acceso); setSesion(s); setAviso(av); setInicial(ini); setFase("panel");
  };
  return (
    <>
      <header className="barra adm-barra">
        <Link className="barra-marca" to="/">
          <span className="barra-sistema">Administración</span>
          <span className="barra-institucion">Atención Ciudadana · Trámites y servicios</span>
        </Link>
        <div className="barra-ajustes">
          {sesion ? <button type="button" className="adm-salir" onClick={pedirSalida}><Icono nombre="cerrar" tam={16} />Salir</button> : null}
          <SelectorDeTema />
        </div>
      </header>
      <div className="franja" />
      <main className="adm-principal">
        {confirmarSalida ? (
          <Aviso tipo="info">
            <p>Hay cambios listos que todavía no se suben a GitHub. Si sale ahora, se pierden.</p>
            <div className="adm-acciones"><button className="boton" type="button" onClick={salir}>Salir de todos modos</button><button className="boton boton-claro" type="button" onClick={() => setConfirmarSalida(false)}>Quedarme</button></div>
          </Aviso>
        ) : null}
        {fase === "cargando" ? <p className="adm-nota adm-centro"><i className="adm-girando" /> Preparando el panel…</p> : null}
        {fase === "configurar" ? <Configurar repoInicial={repo} alListo={(s, ini) => entrar(s, "", ini)} /> : null}
        {fase === "entrar" && acceso ? <Entrar acceso={acceso} repoPagina={repo} alEntrar={(s, av) => entrar(s, av)} alReconfigurar={() => setFase("configurar")} /> : null}
        {fase === "panel" && sesion ? <Tablero sesion={sesion} aviso={aviso} inicial={inicial} alPendiente={setHayPendiente} alCambiarSesion={setSesion} alSalir={pedirSalida} /> : null}
      </main>
    </>
  );
}
