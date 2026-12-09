/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * Panel de administración. Solo aparece tras la seña oculta (cinco toques en la casa de la cima de la
 * quebrada) y se entra con usuario y contraseña, desde la misma página publicada en GitHub Pages. No hay servidor: el panel guarda los cambios directamente en el repositorio de
 * GitHub (con un token que viaja cifrado) y GitHub vuelve a publicar la página sola en 1 o 2 minutos.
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
import type { Campo, Revision, Tabla } from "./excel";
import "./panel.css";

const RUTA_EXCEL = "catalogo/catalogo.xlsx";
const RUTA_ACCESO = "contenido/acceso.json";
const INACTIVIDAD = 30 * 60 * 1000;
const enJSON = (valor: unknown) => new TextEncoder().encode(JSON.stringify(valor, null, 2) + "\n");
const fechaLarga = (iso: string) => {
  try { return new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); } catch { return iso; }
};
const descargar = (bytes: Uint8Array, nombre: string) => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};
const mensajeDe = (falla: unknown) => (falla instanceof Error ? falla.message : "Ocurrió un error inesperado.");
const cargarExcel = () => import("./excel");

interface Sesion { gh: GitHub; token: string; rama: string; enlace: string; usuario: string; acceso: Acceso }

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

/** Sigue la publicación de un cambio hasta que GitHub termina (o se detiene y dice dónde). */
function Seguimiento({ gh, commit, alTerminar }: { gh: GitHub; commit: string; alTerminar(): void }) {
  const [ejecucion, setEjecucion] = useState<Ejecucion | null>(null);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [espera, setEspera] = useState(0);
  useEffect(() => {
    let vivo = true;
    let vueltas = 0;
    const revisarAhora = async () => {
      vueltas += 1;
      try {
        const lista = await gh.ejecuciones(8);
        const e = lista.find((x) => x.commit === commit) ?? null;
        if (!vivo) return;
        setEjecucion(e);
        if (e?.estado === "completed" && e.resultado !== "success") setPasos(await gh.pasos(e.id));
        if (e?.estado === "completed") return;
      } catch { /* se vuelve a intentar */ }
      if (vivo && vueltas < 120) setTimeout(() => { setEspera((n) => n + 1); void revisarAhora(); }, 6000);
    };
    void revisarAhora();
    return () => { vivo = false; };
  }, [gh, commit]);
  const fallo = pasos.find((p) => p.resultado === "failure");
  const estado = !ejecucion ? (espera > 15 ? "sin-flujo" : "esperando") : ejecucion.estado !== "completed" ? (ejecucion.estado === "queued" ? "fila" : "trabajando") : ejecucion.resultado === "success" ? "listo" : "fallo";
  const textos: Record<string, ReactNode> = {
    esperando: "Guardado en GitHub. Esperando a que empiece la publicación…",
    "sin-flujo": <>Guardado en GitHub, pero la publicación no ha empezado. Revise que en <em>Settings → Pages</em> esté elegido «GitHub Actions» y que las acciones estén permitidas.</>,
    fila: "En fila para publicarse…",
    trabajando: "Revisando el catálogo y compilando la página… (1 a 2 minutos)",
    listo: "¡Publicado! La página ya tiene los cambios (si no los ve, recárguela en un minuto).",
    fallo: <>La publicación se detuvo{fallo ? <> en el paso «{fallo.nombre}»</> : null}. Nada cambió en la página publicada.</>,
  };
  return (
    <div className={"adm-seguimiento adm-seg-" + estado} role="status" aria-live="polite">
      <span className="adm-seg-icono" aria-hidden="true">{estado === "listo" ? "✓" : estado === "fallo" || estado === "sin-flujo" ? "!" : <i className="adm-girando" />}</span>
      <p>{textos[estado]}</p>
      {ejecucion ? <a href={ejecucion.enlace} target="_blank" rel="noopener noreferrer">Ver en GitHub</a> : null}
      {estado === "listo" || estado === "fallo" || estado === "sin-flujo" ? <button type="button" className="enlace-boton" onClick={alTerminar}>Cerrar</button> : null}
    </div>
  );
}

// ================================================================================================ acceso
function Configurar({ repoInicial, alListo }: { repoInicial: string; alListo(s: Sesion): void }) {
  const [repo, setRepo] = useState(repoInicial);
  const [token, setToken] = useState("");
  const [comprobado, setComprobado] = useState<{ gh: GitHub; rama: string; enlace: string } | null>(null);
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [otra, setOtra] = useState("");
  const [vence, setVence] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const f = fuerza(clave, usuario);
  const comprobar = async (e: FormEvent) => {
    e.preventDefault();
    setFalla(""); setOcupado("Comprobando con GitHub…");
    try {
      const gh = new GitHub(token.trim(), repo.trim());
      const r = await gh.repo();
      setComprobado({ gh, rama: r.rama, enlace: r.enlace });
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!comprobado) return;
    if (usuario.trim().length < 4) { setFalla("El usuario debe tener al menos 4 letras."); return; }
    if (f.falta.length) { setFalla("A la contraseña le falta: " + f.falta.join(", ") + "."); return; }
    if (clave !== otra) { setFalla("Las dos contraseñas no coinciden."); return; }
    setFalla(""); setOcupado("Cifrando y guardando el acceso…");
    try {
      const acceso = await crearAcceso(usuario, clave, repo.trim(), token.trim(), vence || undefined);
      await comprobado.gh.guardar([{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], "Panel: configura el acceso de administración", comprobado.rama);
      const sesion = { gh: comprobado.gh, token: token.trim(), rama: comprobado.rama, enlace: comprobado.enlace, usuario: usuario.trim(), acceso };
      setToken(""); setClave(""); setOtra("");
      alListo(sesion);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <div className="adm-tarjeta adm-entrada">
      <h1>Configurar el panel de administración</h1>
      <p className="adm-explica">Se hace una sola vez. Al terminar, solo podrá entrar quien sepa el usuario y la contraseña que elija aquí.</p>
      <ol className="adm-pasos">
        <li className={comprobado ? "hecho" : "actual"}>
          <h3>1. Conecte el panel con su repositorio</h3>
          {comprobado ? <p className="adm-ok">✓ Conectado con <a href={comprobado.enlace} target="_blank" rel="noopener noreferrer">{repo}</a> (rama «{comprobado.rama}»).</p> : (
            <form onSubmit={comprobar} className="adm-forma">
              <p>Cree un <strong>token de acceso</strong> en GitHub: es el permiso para que el panel guarde cambios en <em>este</em> repositorio y en ningún otro.</p>
              <ol className="adm-instrucciones">
                <li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub → Fine-grained tokens → Generate new token</a>.</li>
                <li>Nombre: «Panel Atención Ciudadana». Vencimiento: 1 año (anote la fecha).</li>
                <li>En <em>Repository access</em> elija <em>Only select repositories</em> y marque solo este repositorio.</li>
                <li>En <em>Permissions → Repository permissions</em>: <strong>Contents: Read and write</strong> y <strong>Actions: Read and write</strong>.</li>
                <li>Pulse <em>Generate token</em>, cópielo y péguelo aquí abajo.</li>
              </ol>
              <label>Repositorio (usuario/nombre)<input className="campo" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="usuario/atencion-ciudadana" required pattern="[\w.\-]+/[\w.\-]+" /></label>
              <label>Token de GitHub<input className="campo" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" required /></label>
              <button className="boton" type="submit" disabled={Boolean(ocupado)}>Comprobar conexión</button>
            </form>
          )}
        </li>
        <li className={comprobado ? "actual" : ""}>
          <h3>2. Elija su usuario y contraseña</h3>
          {comprobado ? (
            <form onSubmit={guardar} className="adm-forma">
              <label>Usuario<input className="campo" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" required minLength={4} /></label>
              <label>Contraseña<input className="campo" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" required minLength={12} /></label>
              <div className={"adm-fuerza nivel-" + f.nivel} aria-hidden="true"><i /><i /><i /><i /></div>
              <p className="adm-nota">{f.falta.length ? "Le falta: " + f.falta.join(", ") + "." : "Contraseña adecuada. Guárdela en un lugar seguro: si la olvida, habrá que configurar el panel de nuevo."}</p>
              <label>Repita la contraseña<input className="campo" type="password" value={otra} onChange={(e) => setOtra(e.target.value)} autoComplete="new-password" required /></label>
              <label>¿Cuándo vence el token? (opcional, para recordárselo)<input className="campo" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
              <button className="boton" type="submit" disabled={Boolean(ocupado)}>Guardar y entrar</button>
            </form>
          ) : <p className="adm-nota">Primero conecte el repositorio.</p>}
        </li>
      </ol>
      {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
    </div>
  );
}

function Entrar({ acceso, repoPagina, alEntrar, alReconfigurar }: { acceso: Acceso; repoPagina: string; alEntrar(s: Sesion): void; alReconfigurar(): void }) {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState("");
  const [fallos, setFallos] = useState(0);
  const [bloqueo, setBloqueo] = useState(0);
  // Conectar con GitHub: la primera vez (el acceso aún no trae token) o cuando el token venció.
  const [conectar, setConectar] = useState<{ usuario: string; clave: string; motivo: "primera" | "vencido" } | null>(null);
  const [nuevoToken, setNuevoToken] = useState("");
  const [repoNuevo, setRepoNuevo] = useState(repoPagina || acceso.repositorio);
  const [venceNuevo, setVenceNuevo] = useState(acceso.vence ?? "");
  useEffect(() => {
    if (bloqueo <= 0) return;
    const t = setTimeout(() => setBloqueo((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [bloqueo]);
  const abrir = async (token: string, u: string) => {
    const gh = new GitHub(token, acceso.repositorio || repoPagina);
    const r = await gh.repo();
    alEntrar({ gh, token, rama: r.rama, enlace: r.enlace, usuario: u.trim(), acceso });
  };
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
      if (!token) { setConectar({ usuario, clave, motivo: "primera" }); return; }
      try { await abrir(token, usuario); } catch (x) {
        if (x instanceof FallaGitHub && x.estado === 401) { setConectar({ usuario, clave, motivo: "vencido" }); return; }
        throw x;
      }
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(false); }
  };
  const renovar = async (e: FormEvent) => {
    e.preventDefault();
    if (!conectar) return;
    const repoFinal = repoNuevo.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repoFinal)) { setFalla("Escriba el repositorio como usuario/nombre."); return; }
    setOcupado(true); setFalla("");
    try {
      const token = nuevoToken.trim();
      const gh = new GitHub(token, repoFinal);
      const r = await gh.repo();
      const nuevo = await crearAcceso(conectar.usuario, conectar.clave, repoFinal, token, venceNuevo || undefined);
      await gh.guardar([{ ruta: RUTA_ACCESO, bytes: enJSON(nuevo) }],
        conectar.motivo === "primera" ? "Panel: conecta el panel con el repositorio" : "Panel: renueva el token de acceso", r.rama);
      setNuevoToken("");
      alEntrar({ gh, token, rama: r.rama, enlace: r.enlace, usuario: conectar.usuario.trim(), acceso: nuevo });
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(false); }
  };
  if (conectar) {
    const primera = conectar.motivo === "primera";
    return (
      <div className="adm-tarjeta adm-entrada">
        <h1>{primera ? "Conecte el panel con su repositorio" : "El token de GitHub venció"}</h1>
        <p className="adm-explica">{primera
          ? "Su usuario y contraseña son correctos. Falta un paso, solo esta vez: el permiso de GitHub para que el panel guarde los cambios en su repositorio. Se guardará cifrado con su contraseña y servirá desde cualquier equipo."
          : "Su usuario y contraseña son correctos, pero GitHub ya no acepta el token guardado (venció o se revocó). Cree uno nuevo con los mismos permisos y péguelo aquí: se cifrará con la misma contraseña."}</p>
        <ol className="adm-instrucciones">
          <li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub → Fine-grained tokens → Generate new token</a> (con la cuenta dueña del repositorio).</li>
          <li>Nombre: «Panel Atención Ciudadana». Vencimiento: 1 año (anote la fecha).</li>
          <li><em>Repository access</em> → <em>Only select repositories</em> → solo este repositorio.</li>
          <li><em>Repository permissions</em>: <strong>Contents: Read and write</strong> y <strong>Actions: Read and write</strong>.</li>
          <li><em>Generate token</em>, cópielo y péguelo aquí abajo.</li>
        </ol>
        <form onSubmit={renovar} className="adm-forma">
          <label>Repositorio (usuario/nombre)<input className="campo" value={repoNuevo} onChange={(e) => setRepoNuevo(e.target.value)} required /></label>
          <label>Token de GitHub<input className="campo" type="password" autoComplete="off" value={nuevoToken} onChange={(e) => setNuevoToken(e.target.value)} required placeholder="github_pat_…" /></label>
          <label>¿Cuándo vence el token? (opcional, para recordárselo)<input className="campo" type="date" value={venceNuevo} onChange={(e) => setVenceNuevo(e.target.value)} /></label>
          <button className="boton" type="submit" disabled={ocupado}>{ocupado ? "Comprobando…" : "Guardar y entrar"}</button>
        </form>
        {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> Comprobando con GitHub y guardando el acceso…</Aviso> : null}
        {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      </div>
    );
  }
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
      {acceso.vence && new Date(acceso.vence).getTime() - Date.now() < 21 * 86400000 ? <p className="adm-nota">El token de GitHub vence el {new Date(acceso.vence + "T12:00").toLocaleDateString("es-MX")}. Al entrar podrá renovarlo en «Acceso».</p> : null}
      <details className="adm-detalles adm-olvido">
        <summary>¿Olvidó la contraseña?</summary>
        <p>Por seguridad no se puede recuperar. Quien administra el repositorio en GitHub puede borrar el archivo <code>{RUTA_ACCESO}</code> y volver a configurar el panel con un token nuevo.</p>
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
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    try { setLista(await sesion.gh.ejecuciones(6)); setFalla(""); } catch (x) { setFalla(mensajeDe(x)); }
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
        <div><span>Última publicación</span><strong className={ultima ? "adm-estado-" + (ultima.estado !== "completed" ? "curso" : ultima.resultado === "success" ? "bien" : "mal") : ""}>{ultima ? etiqueta(ultima) : "—"}</strong></div>
      </div>
      <div className="adm-acciones">
        <a className="boton" href={new URL("./", document.baseURI).href} target="_blank" rel="noopener noreferrer"><Icono nombre="pantalla" tam={18} />Abrir la página</a>
        <a className="boton boton-claro" href={sesion.enlace} target="_blank" rel="noopener noreferrer">Ver el repositorio</a>
        <button className="boton boton-claro" type="button" onClick={() => void publicar()} disabled={ocupado}><Icono nombre="actualizar" tam={18} />Publicar de nuevo</button>
      </div>
      {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
      <h3>Publicaciones recientes</h3>
      {!lista ? <p className="adm-nota"><i className="adm-girando" /> Consultando GitHub…</p> : !lista.length ? <p className="adm-nota">Todavía no hay publicaciones.</p> : (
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

function Catalogo({ sesion, libro, alRecargar, alGuardado }: { sesion: Sesion; libro: LibroCargado | null; alRecargar(): Promise<void>; alGuardado(commit: string): void }) {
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
      setNuevo({ bytes, nombre: f.name, revision: await revisarExcel(bytes) });
    } catch (x) { setFalla("No pude leer ese archivo como Excel: " + mensajeDe(x)); } finally { setOcupado(""); if (archivo.current) archivo.current.value = ""; }
  };
  const publicar = async () => {
    if (!nuevo || nuevo.revision.errores.length) return;
    setOcupado("Guardando en GitHub…"); setFalla("");
    try {
      const r = await sesion.gh.guardar([{ ruta: RUTA_EXCEL, bytes: nuevo.bytes }], mensaje.trim() || `Panel: catálogo nuevo (${nuevo.revision.publicados} trámites)`, sesion.rama);
      setNuevo(null); setMensaje("");
      alGuardado(r.sha);
      void alRecargar();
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
                <button className="boton" type="button" onClick={() => void publicar()} disabled={Boolean(ocupado)}>Publicar este catálogo</button>
                <button className="boton boton-claro" type="button" onClick={() => setNuevo(null)}>Cancelar</button>
              </div>
            </div>
          ) : <p className="adm-nota">Corrija los errores en el Excel y vuelva a subirlo. La página publicada no cambia.</p>}
        </div>
      ) : null}
    </Seccion>
  );
}

function Editor({ sesion, libro, tabla, alRecargar, alGuardado }: { sesion: Sesion; libro: LibroCargado | null; tabla: Tabla; alRecargar(): Promise<void>; alGuardado(commit: string): void }) {
  const [buscar, setBuscar] = useState("");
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
    setId(nuevoId); setFalla(""); setErrores(null);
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
      const { editarRenglon, revisarExcel } = await cargarExcel();
      const bytes = await editarRenglon(libro.bytes, tabla, id, cambios);
      const revision = await revisarExcel(bytes);
      if (revision.errores.length) { setErrores(revision); return; }
      setOcupado("Guardando en GitHub…");
      const nombre = String(fila?.nombre_ciudadano || fila?.nombre || "");
      const que = tabla === "tramites" ? `el trámite ${fila?.numero ?? id}` : `el área ${id}`;
      const corto = nombre.length > 60 ? nombre.slice(0, 58).replace(/\s+\S*$/, "") + "…" : nombre;
      const r = await sesion.gh.guardar([{ ruta: RUTA_EXCEL, bytes }], `Panel: corrige ${que} (${corto})`, sesion.rama);
      alGuardado(r.sha);
      await alRecargar();
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  const esTramite = tabla === "tramites";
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
                    ) : <input className="campo" value={valores[c.campo] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [c.campo]: e.target.value }))} />}
                  {c.ayuda ? <small>{c.ayuda}</small> : null}
                </label>
              ))}
              <div className="adm-acciones adm-fijas">
                <button className="boton" type="submit" disabled={Boolean(ocupado) || !Object.keys(cambios).length}>{Object.keys(cambios).length ? `Guardar ${Object.keys(cambios).length === 1 ? "1 cambio" : Object.keys(cambios).length + " cambios"}` : "Sin cambios"}</button>
                <button className="boton boton-claro" type="button" onClick={() => abrir(id!)} disabled={!Object.keys(cambios).length}>Deshacer</button>
              </div>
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

function Textos({ sesion, alGuardado }: { sesion: Sesion; alGuardado(commit: string): void }) {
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
    setOcupado("Guardando en GitHub…"); setFalla("");
    try {
      const r = await sesion.gh.guardar(archivos, `Panel: cambia ${cambiados.map((c) => c.rotulo.toLowerCase()).slice(0, 3).join(", ")}${cambiados.length > 3 ? "…" : ""}`, sesion.rama);
      setBase(nuevo);
      alGuardado(r.sha);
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

function Historial({ sesion, alGuardado, alRecargar }: { sesion: Sesion; alGuardado(commit: string): void; alRecargar(): Promise<void> }) {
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
      const revision = await revisarExcel(bytes);
      if (revision.errores.length) { setFalla("Esa versión tiene errores con las reglas actuales; descárguela, corríjala y súbala desde «Catálogo»."); return; }
      const r = await sesion.gh.guardar([{ ruta: RUTA_EXCEL, bytes }], `Panel: restaura el catálogo del ${c.fecha.slice(0, 10)} (${c.sha.slice(0, 7)})`, sesion.rama);
      alGuardado(r.sha);
      await alRecargar();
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

function AccesoSeccion({ sesion, alCambiar, alSalir }: { sesion: Sesion; alCambiar(s: Sesion): void; alSalir(): void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [otra, setOtra] = useState("");
  const [token, setToken] = useState("");
  const [vence, setVence] = useState(sesion.acceso.vence ?? "");
  const [ocupado, setOcupado] = useState("");
  const [falla, setFalla] = useState("");
  const [hecho, setHecho] = useState("");
  const f = fuerza(nueva, sesion.usuario);
  const cambiar = async (e: FormEvent) => {
    e.preventDefault();
    setFalla(""); setHecho("");
    const quiereClave = Boolean(nueva);
    if (quiereClave && f.falta.length) { setFalla("A la contraseña nueva le falta: " + f.falta.join(", ") + "."); return; }
    if (quiereClave && nueva !== otra) { setFalla("Las dos contraseñas nuevas no coinciden."); return; }
    setOcupado("Comprobando…");
    try {
      const { valido } = await abrirAcceso(sesion.usuario, actual, sesion.acceso);
      if (!valido) { setFalla("La contraseña actual no es correcta."); return; }
      const tokenFinal = token.trim() || sesion.token;
      const gh = new GitHub(tokenFinal, sesion.acceso.repositorio);
      if (token.trim()) await gh.repo();
      setOcupado("Cifrando y guardando…");
      const acceso = await crearAcceso(sesion.usuario, quiereClave ? nueva : actual, sesion.acceso.repositorio, tokenFinal, vence || undefined);
      const r = await gh.guardar([{ ruta: RUTA_ACCESO, bytes: enJSON(acceso) }], "Panel: actualiza el acceso de administración", sesion.rama);
      alCambiar({ ...sesion, gh, token: tokenFinal, acceso });
      setActual(""); setNueva(""); setOtra(""); setToken("");
      setHecho(`Listo. ${quiereClave ? "La contraseña nueva" : "El cambio"} vale desde ahora (commit ${r.sha.slice(0, 7)}).`);
    } catch (x) { setFalla(mensajeDe(x)); } finally { setOcupado(""); }
  };
  return (
    <Seccion titulo="Acceso" texto={<>Sesión de <strong>{sesion.usuario}</strong> en {sesion.acceso.repositorio}. La sesión se cierra sola tras 30 minutos sin uso o al cerrar la pestaña.</>}>
      <form className="adm-forma adm-ficha" onSubmit={cambiar}>
        <label>Contraseña actual (obligatoria para cualquier cambio)<input className="campo" type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" required /></label>
        <label>Contraseña nueva (deje vacío para no cambiarla)<input className="campo" type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" minLength={12} /></label>
        {nueva ? <><div className={"adm-fuerza nivel-" + f.nivel} aria-hidden="true"><i /><i /><i /><i /></div><p className="adm-nota">{f.falta.length ? "Le falta: " + f.falta.join(", ") + "." : "Contraseña adecuada."}</p>
          <label>Repita la contraseña nueva<input className="campo" type="password" value={otra} onChange={(e) => setOtra(e.target.value)} autoComplete="new-password" /></label></> : null}
        <label>Token nuevo de GitHub (solo si va a reemplazarlo)<input className="campo" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" /></label>
        <label>Vencimiento del token<input className="campo" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
        <div className="adm-acciones">
          <button className="boton" type="submit" disabled={Boolean(ocupado)}>Guardar el acceso</button>
          <button className="boton boton-claro" type="button" onClick={alSalir}>Cerrar sesión</button>
        </div>
        {ocupado ? <Aviso tipo="info"><i className="adm-girando" /> {ocupado}</Aviso> : null}
        {falla ? <Aviso tipo="mal">{falla}</Aviso> : null}
        {hecho ? <Aviso tipo="bien">{hecho}</Aviso> : null}
      </form>
    </Seccion>
  );
}

// ================================================================================================ panel
type Pestana = "resumen" | "catalogo" | "tramites" | "areas" | "textos" | "historial" | "acceso";
const PESTANAS: [Pestana, string, string][] = [
  ["resumen", "Resumen", "pantalla"], ["catalogo", "Catálogo (Excel)", "documento"], ["tramites", "Trámites", "lista"],
  ["areas", "Áreas", "lugar"], ["textos", "Textos y datos", "letra"], ["historial", "Historial", "historial"], ["acceso", "Acceso", "seguridad"],
];

function Tablero({ sesion, alCambiarSesion, alSalir }: { sesion: Sesion; alCambiarSesion(s: Sesion): void; alSalir(): void }) {
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [libro, setLibro] = useState<LibroCargado | null>(null);
  const [fallaLibro, setFallaLibro] = useState("");
  const [siguiendo, setSiguiendo] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    try {
      setFallaLibro("");
      const { bytes, sha } = await sesion.gh.leer(RUTA_EXCEL);
      const { revisarExcel } = await cargarExcel();
      setLibro({ bytes, sha, revision: await revisarExcel(bytes) });
    } catch (x) { setFallaLibro(mensajeDe(x)); }
  }, [sesion]);
  const necesitaLibro = pestana === "catalogo" || pestana === "tramites" || pestana === "areas";
  useEffect(() => { if (necesitaLibro && !libro) void recargar(); }, [necesitaLibro, libro, recargar]);
  const guardado = (commit: string) => setSiguiendo(commit);
  return (
    <div className="adm-tablero">
      <nav className="adm-menu" aria-label="Secciones del panel">
        {PESTANAS.map(([p, texto, icono]) => (
          <button key={p} type="button" className={p === pestana ? "activo" : ""} aria-current={p === pestana ? "page" : undefined} onClick={() => setPestana(p)}><Icono nombre={icono} tam={18} />{texto}</button>
        ))}
      </nav>
      <div className="adm-contenido">
        {siguiendo ? <Seguimiento key={siguiendo} gh={sesion.gh} commit={siguiendo} alTerminar={() => setSiguiendo(null)} /> : null}
        {fallaLibro && necesitaLibro ? <Aviso tipo="mal">{fallaLibro} <button type="button" className="enlace-boton" onClick={() => void recargar()}>Reintentar</button></Aviso> : null}
        {pestana === "resumen" ? <Resumen sesion={sesion} alSeguir={guardado} /> : null}
        {pestana === "catalogo" ? <Catalogo sesion={sesion} libro={libro} alRecargar={recargar} alGuardado={guardado} /> : null}
        {pestana === "tramites" ? <Editor sesion={sesion} libro={libro} tabla="tramites" alRecargar={recargar} alGuardado={guardado} /> : null}
        {pestana === "areas" ? <Editor sesion={sesion} libro={libro} tabla="areas" alRecargar={recargar} alGuardado={guardado} /> : null}
        {pestana === "textos" ? <Textos sesion={sesion} alGuardado={guardado} /> : null}
        {pestana === "historial" ? <Historial sesion={sesion} alGuardado={guardado} alRecargar={recargar} /> : null}
        {pestana === "acceso" ? <AccesoSeccion sesion={sesion} alCambiar={alCambiarSesion} alSalir={alSalir} /> : null}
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
  const ultimoUso = useRef(Date.now());
  useEffect(() => {
    let vivo = true;
    void leerAcceso(repo).then((a) => { if (!vivo) return; setAcceso(a); setFase(a ? "entrar" : "configurar"); });
    return () => { vivo = false; };
  }, [repo]);
  const navegar = useNavigate();
  // Al salir, el acceso vuelve a quedar oculto: para entrar otra vez hay que repetir la seña de la casa.
  const salir = useCallback(() => { setSesion(null); cerrarAdmin(); navegar("/", { replace: true }); }, [navegar]);
  // La sesión se cierra sola tras 30 minutos sin uso (el token solo vivía en la memoria de esta pestaña).
  useEffect(() => {
    if (!sesion) return;
    const tocar = () => { ultimoUso.current = Date.now(); };
    const eventos = ["pointerdown", "keydown", "wheel"] as const;
    eventos.forEach((e) => document.addEventListener(e, tocar, { passive: true }));
    const reloj = setInterval(() => { if (Date.now() - ultimoUso.current > INACTIVIDAD) salir(); }, 30_000);
    return () => { clearInterval(reloj); eventos.forEach((e) => document.removeEventListener(e, tocar)); };
  }, [sesion, salir]);
  const entrar = (s: Sesion) => { ultimoUso.current = Date.now(); setAcceso(s.acceso); setSesion(s); setFase("panel"); };
  return (
    <>
      <header className="barra adm-barra">
        <Link className="barra-marca" to="/">
          <span className="barra-sistema">Administración</span>
          <span className="barra-institucion">Atención Ciudadana · Trámites y servicios</span>
        </Link>
        <div className="barra-ajustes">
          {sesion ? <button type="button" className="adm-salir" onClick={salir}><Icono nombre="cerrar" tam={16} />Salir</button> : null}
          <SelectorDeTema />
        </div>
      </header>
      <div className="franja" />
      <main className="adm-principal">
        {fase === "cargando" ? <p className="adm-nota adm-centro"><i className="adm-girando" /> Preparando el panel…</p> : null}
        {fase === "configurar" ? <Configurar repoInicial={repo} alListo={entrar} /> : null}
        {fase === "entrar" && acceso ? <Entrar acceso={acceso} repoPagina={repo} alEntrar={entrar} alReconfigurar={() => setFase("configurar")} /> : null}
        {fase === "panel" && sesion ? <Tablero sesion={sesion} alCambiarSesion={setSesion} alSalir={salir} /> : null}
      </main>
    </>
  );
}
