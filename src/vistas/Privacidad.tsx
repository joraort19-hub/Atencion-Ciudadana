// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Aviso de privacidad. El texto sale de contenido/privacidad.json y dice lo que esta versión de verdad hace. */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Encabezado, PieInstitucional } from "../componentes/Marco";
import { useDatos } from "../servicios/datos";
import { borrarTodo } from "../servicios/local";
import { HOJAS, fechaLarga, useHojas } from "../utiles/texto";

export function Privacidad() {
  const listas = useHojas(HOJAS.ciudadano, "pagina-ciudadano pagina-privacidad", "Aviso de privacidad — Atención Ciudadana");
  const { contenido } = useDatos();
  const navegar = useNavigate();
  const [borrado, setBorrado] = useState(false);
  if (!listas) return null;
  const aviso = contenido?.privacidad;
  const c = contenido?.configuracion;
  const llenar = (t: string) => t.replace(/\{institucion\}/g, c?.institucion ?? "Ayuntamiento").replace(/\{dependencia\}/g, c?.dependencia ?? "dependencia responsable");
  return (
    <>
      <Encabezado sistema="Aviso de privacidad" inicio="/" enlaces={[{ a: "/", texto: "Vista ciudadana", icono: "personas" }, { a: "/ventanilla", texto: "Ventanilla", icono: "teclado" }]} />
      <div className="franja" />
      <main className="aviso-privacidad" aria-live="polite">
        {!aviso ? <p className="aviso-cargando">Cargando el aviso…</p> : (
          <>
            {aviso.preliminar ? <p className="aviso-preliminar" role="note">Versión preliminar, en revisión por la Unidad de Transparencia.</p> : null}
            <section className="aviso-bloque aviso-corto" aria-labelledby="titulo-corto"><h1 id="titulo-corto">En pocas palabras</h1>{aviso.simplificado.map((p, i) => <p key={i}>{llenar(p)}</p>)}</section>
            <section className="aviso-bloque" aria-labelledby="titulo-integral">
              <h1 id="titulo-integral">Aviso de privacidad integral</h1>
              {aviso.secciones.map((s) => <div key={s.titulo}><h2>{s.titulo}</h2>{s.parrafos.map((p, i) => <p key={i}>{llenar(p)}</p>)}</div>)}
              {aviso.actualizado ? <p className="aviso-pie">Fecha de actualización: {/^\d{4}-\d{2}-\d{2}$/.test(aviso.actualizado) ? fechaLarga(aviso.actualizado) : aviso.actualizado}.</p> : null}
              <p className="aviso-acciones">
                <button className="boton" type="button" onClick={() => navegar(-1)}>Volver</button>{" "}
                <button className="boton boton-claro" type="button" onClick={() => window.print()}>Imprimir</button>{" "}
                <button className="boton boton-claro" type="button" onClick={() => { borrarTodo(); setBorrado(true); }}>{borrado ? "Datos borrados de este equipo" : "Borrar datos de este equipo"}</button>
              </p>
            </section>
          </>
        )}
        <PieInstitucional vista="ciudadano" />
      </main>
    </>
  );
}
