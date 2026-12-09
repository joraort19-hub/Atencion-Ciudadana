// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Página de estado (propuesta 36): versión de la página y del catálogo, para verificar de un vistazo. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icono } from "../componentes/Iconos";
import { Encabezado, PieInstitucional } from "../componentes/Marco";
import { useDatos } from "../servicios/datos";
import { HOJAS, useHojas } from "../utiles/texto";

const fechaHora = (iso: string) => { try { return new Date(iso).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" }); } catch { return iso; } };

export function Estado() {
  const listas = useHojas(HOJAS.ciudadano, "pagina-ciudadano pagina-estado", "Estado — Atención Ciudadana");
  const { version, salud, sinConexion, listo } = useDatos();
  const [sw, setSw] = useState("revisando…");
  const [guardado, setGuardado] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) { setSw("este navegador no permite trabajar sin internet"); return; }
    navigator.serviceWorker.getRegistration().then((r) => setSw(r?.active ? "lista: la página funciona sin internet" : "se está preparando")).catch(() => setSw("no disponible"));
    navigator.storage?.estimate?.().then((e) => setGuardado(e.usage ? (e.usage / 1024 / 1024).toFixed(1) + " MB guardados en este equipo" : "")).catch(() => undefined);
  }, []);
  if (!listas) return null;
  const filas: [string, string, boolean][] = version ? [
    ["Página", "versión " + version.aplicacion + (version.aplicacion !== __VERSION__ ? ` (este equipo tiene la ${__VERSION__}; se actualiza sola)` : ""), true],
    ["Catálogo", `versión ${version.version_catalogo}, del ${fechaHora(version.fecha_catalogo)}`, true],
    ["Trámites publicados", String(version.tramites), version.tramites > 0],
    ["Frases de control", `${version.frases_control.aciertos} de ${version.frases_control.total} encuentran su trámite`, version.frases_control.aciertos >= version.frases_control.total * 0.95],
    ["Publicado", fechaHora(version.publicado), true],
    ["Montos", salud?.costos.nota || "sin dato de ejercicio fiscal", !salud?.costos.vencido],
    ["Conexión", sinConexion ? "sin internet: se usa la copia guardada" : "en línea", !sinConexion],
    ["Uso sin internet", sw + (guardado ? " · " + guardado : ""), !/no /.test(sw)],
  ] : [];
  return (
    <>
      <Encabezado sistema="Estado de la página" inicio="/" enlaces={[{ a: "/", texto: "Vista ciudadana", icono: "personas" }, { a: "/ventanilla", texto: "Ventanilla", icono: "teclado" }, { a: "/cambios", texto: "Cambios del catálogo", icono: "historial" }]} />
      <div className="franja" />
      <main className="aviso-privacidad pagina-sencilla">
        <section className="aviso-bloque">
          <h1>Estado de la página</h1>
          {!listo ? <p>Cargando…</p> : (
            <dl className="estado-lista">
              {filas.map(([e, v, bien]) => <div key={e}><dt><span className={"estado-punto" + (bien ? " bien" : " mal")} aria-hidden="true" />{e}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
          <p className="aviso-acciones"><Link className="boton" to="/cambios"><Icono nombre="historial" tam={18} />Ver los cambios del catálogo</Link>{" "}
            <button className="boton boton-claro" type="button" onClick={() => window.location.reload()}><Icono nombre="actualizar" tam={18} />Volver a cargar</button></p>
        </section>
        <PieInstitucional vista="ciudadano" />
      </main>
    </>
  );
}
