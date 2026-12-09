// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Registro de cambios del catálogo (propuesta 35): qué trámites se agregaron, cambiaron o quitaron en cada actualización. */
import { useEffect, useState } from "react";
import { Encabezado, PieInstitucional } from "../componentes/Marco";
import { Vacio } from "../componentes/Piezas";
import { HOJAS, useHojas } from "../utiles/texto";

interface Corto { id: number; numero: number | null; nombre: string }
interface Version {
  version: string; fecha: string; asunto: string; tramites: number; inicial?: boolean;
  agregados?: Corto[]; quitados?: Corto[]; cambiados?: (Corto & { campos: string[] })[]; otros?: string[];
}
const fecha = (iso: string) => { try { return new Date(iso).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" }); } catch { return iso; } };

export function Cambios() {
  const listas = useHojas(HOJAS.ciudadano, "pagina-ciudadano pagina-cambios", "Cambios del catálogo — Atención Ciudadana");
  const [lista, setLista] = useState<Version[] | null>(null);
  useEffect(() => {
    fetch(new URL("datos/cambios.json", document.baseURI).href, { cache: "no-cache" }).then((r) => r.json() as Promise<Version[]>).then(setLista).catch(() => setLista([]));
  }, []);
  if (!listas) return null;
  return (
    <>
      <Encabezado sistema="Cambios del catálogo" inicio="/" enlaces={[{ a: "/", texto: "Vista ciudadana", icono: "personas" }, { a: "/ventanilla", texto: "Ventanilla", icono: "teclado" }, { a: "/estado", texto: "Estado de la página", icono: "aviso" }]} />
      <div className="franja" />
      <main className="aviso-privacidad pagina-sencilla">
        <section className="aviso-bloque">
          <h1>Cambios del catálogo</h1>
          <p>Cada vez que se sube un Excel nuevo queda aquí lo que cambió. Para volver a una versión anterior, en GitHub use «Restaurar una versión del catálogo» con el código de la versión.</p>
          {!lista ? <p>Cargando…</p> : !lista.length ? <Vacio icono="historial" titulo="Todavía no hay cambios registrados" texto="Aparecerán en cuanto se publique la primera actualización del Excel." /> : (
            <ol className="cambios">
              {lista.map((v) => (
                <li key={v.version} className="cambio">
                  <header><strong>{fecha(v.fecha)}</strong><code title="Código de la versión">{v.version}</code><span>{v.tramites} trámites</span></header>
                  {v.asunto ? <p className="cambio-asunto">{v.asunto}</p> : null}
                  {v.inicial ? <p>Primera versión registrada del catálogo.</p> : (
                    <>
                      {v.agregados?.length ? <><h3>Se agregaron {v.agregados.length}</h3><ul>{v.agregados.map((t) => <li key={t.id}><b>{t.numero ?? ""}</b> {t.nombre}</li>)}</ul></> : null}
                      {v.cambiados?.length ? <><h3>Cambiaron {v.cambiados.length}</h3><ul>{v.cambiados.map((t) => <li key={t.id}><b>{t.numero ?? ""}</b> {t.nombre} <small>({t.campos.join(", ")})</small></li>)}</ul></> : null}
                      {v.quitados?.length ? <><h3>Se quitaron {v.quitados.length}</h3><ul>{v.quitados.map((t) => <li key={t.id}><b>{t.numero ?? ""}</b> {t.nombre}</li>)}</ul></> : null}
                      {v.otros?.length ? <p className="cambio-otros">También cambió: {v.otros.join(", ")}.</p> : null}
                      {!v.agregados?.length && !v.cambiados?.length && !v.quitados?.length && !v.otros?.length ? <p>Sin cambios en los trámites (solo formato del archivo).</p> : null}
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
        <PieInstitucional vista="ciudadano" />
      </main>
    </>
  );
}
