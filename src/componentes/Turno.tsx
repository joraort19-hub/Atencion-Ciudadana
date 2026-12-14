// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Una respuesta del asistente en la mesa de atención. Solo la usa la ventanilla: por eso va aparte y no pesa en el arranque. */
import type { Respuesta } from "../modelos/tipos";
import { TextoRico } from "../utiles/texto";
import { Atajos, AvisoDeEmergencia, Opciones } from "./Piezas";

export interface Turno { clave: number; pregunta: string; respuesta: Respuesta | null; error: string }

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
          {r.afinar?.length ? <><Atajos frases={r.afinar} alDecir={alDecir} /><p className="titulo-menor">O elige de esta lista:</p></> : null}
          <Opciones lista={r.opciones} actual={actual} alElegir={elegir} />
        </>
      ) : null}
      {r.tipo === "mensaje" ? null : <Atajos frases={r.sugerencias} alDecir={alDecir} />}
    </article>
  );
}
