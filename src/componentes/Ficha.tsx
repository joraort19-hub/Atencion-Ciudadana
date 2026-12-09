// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Ficha completa de un trámite, con la misma estructura y clases que la versión anterior. */
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Salud, Tramite } from "../modelos/tipos";
import { TextoRico, enlaceSeguro, fechaLarga, modalidad, partirNombre, requisitosNumerados } from "../utiles/texto";
import { textoDeFicha } from "../servicios/trato";
import { useGlosador } from "./Glosario";
import { BotonEscuchar } from "./Piezas";

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null | undefined }) {
  const limpio = String(valor ?? "").trim();
  return limpio ? <div><dt>{etiqueta}</dt><dd>{limpio}</dd></div> : null;
}
function Seccion({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return <section className="ficha-seccion"><h2>{titulo}{nota ? <small>{nota}</small> : null}</h2><div className="ficha-contenido">{children}</div></section>;
}
function Enlace({ url, texto, clase }: { url: string; texto: string; clase?: string }) {
  const seguro = enlaceSeguro(url);
  return seguro ? <a className={clase} href={seguro} target="_blank" rel="noopener noreferrer">{texto}</a> : null;
}

interface Propiedades {
  tramite: Tramite;
  salud: Salud | null;
  /** En la vista ciudadana manda el nombre con que la gente pide el trámite, y no hay casillas ni botones de ventanilla. */
  ciudadano?: boolean;
  marcados?: Set<number>;
  alMarcar?(posicion: number): void;
  acciones?: ReactNode;
  /** Botón pequeño junto al título (en ventanilla, la estrella de favoritos). */
  marca?: ReactNode;
}

export function Ficha({ tramite: t, salud, ciudadano, marcados, alMarcar, acciones, marca }: Propiedades) {
  const glosar = useGlosador();
  const oficial = partirNombre(t.nombre);
  const comoLoPiden = String(t.nombre_ciudadano ?? "").trim();
  const nombre = ciudadano && comoLoPiden ? { titulo: comoLoPiden, modalidades: oficial.modalidades } : oficial;
  const inspeccion = t.inspeccion === "Sí" ? "Sí" + (t.autoridad_responsable ? ", a cargo de " + t.autoridad_responsable : "") : t.inspeccion === "No" ? "No" : "";
  const claseTitulo = nombre.titulo.length > 70 ? "titulo-largo" : nombre.titulo.length > 32 ? "titulo-medio" : undefined;

  // Lo que más se pregunta va a la vista, en grande, cuando el dato es breve.
  const breves = ([["Tiempo de respuesta", t.tiempo_respuesta], ["Vigencia", t.vigencia], ["Modalidad", modalidad(t)]] as [string, string][])
    .filter(([, v]) => v && v.trim() && v.trim().length <= 26 && !v.trim().includes("\n"));
  const enResumen = breves.length >= 2 ? breves.map(([e]) => e) : [];
  const restante = (etiqueta: string, valor: string) => (enResumen.includes(etiqueta) ? null : <Dato etiqueta={etiqueta} valor={valor} />);

  const casillas = marcados && alMarcar ? { marcados, alternar: alMarcar } : undefined;
  const total = requisitosNumerados(t.requisitos).length;
  const facilQue = String(t.facil_descripcion ?? "").trim();
  const facilRequisitos = String(t.facil_requisitos ?? "").trim();
  const costos = salud?.costos;
  const conNotaDeCosto = costos?.nota && /\$|UMA/.test(t.costo ?? "");
  const fundamentoIgual = t.fundamento_tramite && t.fundamento_tramite === t.fundamento_requisitos;
  const hoy = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const enLinea = <Enlace url={t.enlace} texto="Hacer el trámite en línea" clase="boton boton-claro" />;
  const formato = <Enlace url={t.formato} texto="Descargar formato" clase="boton boton-claro" />;

  return (
    <article className="ficha" data-id={t.id}>
      <div className="ficha-cabecera">
        {t.numero != null ? <div className="ficha-placa"><span>Trámite</span><strong>{t.numero}</strong></div> : null}
        <div className="ficha-titulo">
          <h1 className={claseTitulo}>{nombre.titulo}</h1>
          {nombre.modalidades.length ? <ul className="ficha-modalidades">{nombre.modalidades.map((m) => <li key={m}>{m}</li>)}</ul> : null}
          {comoLoPiden ? <p className="ficha-otro-nombre">{ciudadano ? "Nombre oficial: " + oficial.titulo : "La gente lo pide como: " + comoLoPiden}</p> : null}
          <p className="ficha-area"><strong>{t.area}</strong>{t.secretaria && t.secretaria !== t.area ? <span>{t.secretaria}</span> : null}</p>
          <div className="ficha-escuchar"><BotonEscuchar texto={() => textoDeFicha(t, nombre.titulo)} etiqueta="Escuchar el trámite" /></div>
        </div>
        {marca ? <div className="ficha-marca">{marca}</div> : null}
      </div>
      {enResumen.length ? <dl className="ficha-resumen">{breves.map(([e, v]) => <Dato key={e} etiqueta={e} valor={v} />)}</dl> : null}
      {acciones || enlaceSeguro(t.enlace) || enlaceSeguro(t.formato) ? <div className="ficha-acciones">{acciones}{enLinea}{formato}</div> : null}

      {t.informacion || facilQue ? (
        <Seccion titulo="Qué es">
          {facilQue ? <div className="texto-rico parte-facil"><TextoRico texto={facilQue} glosar={glosar} /></div> : null}
          <div className={"texto-rico" + (facilQue ? " parte-oficial" : "")}><TextoRico texto={t.informacion} glosar={glosar} /></div>
        </Seccion>
      ) : null}
      <Seccion titulo="Requisitos" nota={casillas && total ? <span>{marcados!.size ? `Trae ${marcados!.size} de ${total}` : "Marca lo que la persona ya trae"}</span> : undefined}>
        {facilRequisitos ? <div className="texto-rico parte-facil en-sencillo"><p className="subtitulo">En palabras sencillas</p><TextoRico texto={facilRequisitos} glosar={glosar} /></div> : null}
        <div className="texto-rico"><TextoRico texto={t.requisitos} casillas={casillas} glosar={glosar} /></div>
      </Seccion>
      <Seccion titulo="Costo">
        <div className="texto-rico"><TextoRico texto={t.costo} glosar={glosar} /></div>
        {conNotaDeCosto ? <p className={"nota-costo" + (costos!.vencido ? " vencido" : "")}>{costos!.nota}</p> : null}
      </Seccion>
      {restante("Tiempo de respuesta", t.tiempo_respuesta) || restante("Vigencia", t.vigencia) || t.documento_generado || restante("Modalidad", modalidad(t)) || inspeccion || t.prevencion ? (
        <Seccion titulo="Datos del trámite">
          <dl className="datos-clave">
            {restante("Tiempo de respuesta", t.tiempo_respuesta)}
            {restante("Vigencia", t.vigencia)}
            <Dato etiqueta="Documento que se entrega" valor={t.documento_generado} />
            {restante("Modalidad", modalidad(t))}
            <Dato etiqueta="Inspección o verificación" valor={inspeccion} />
            <Dato etiqueta="Prevención de documentación" valor={t.prevencion} />
          </dl>
        </Seccion>
      ) : null}
      <Seccion titulo="Dónde se hace">
        <dl className="datos-clave">
          <Dato etiqueta="Área" valor={t.area} />
          <Dato etiqueta="Domicilio" valor={t.domicilio} />
          <Dato etiqueta="Horario" valor={t.horario} />
          <Dato etiqueta="Teléfono" valor={t.telefono} />
          {t.correo ? <div><dt>Correo</dt><dd><a href={"mailto:" + t.correo}>{t.correo}</a></dd></div> : null}
        </dl>
        {enlaceSeguro(t.mapa) ? <p className="ver-mapa"><Enlace url={t.mapa} texto="Ver la ubicación en el mapa" /></p> : null}
      </Seccion>
      {t.fundamento_tramite || t.fundamento_requisitos ? (
        <Seccion titulo="Fundamento jurídico">
          <details>
            <summary>Ver leyes y artículos</summary>
            <div className="texto-rico">
              {fundamentoIgual ? <TextoRico texto={t.fundamento_tramite} /> : (
                <>
                  {t.fundamento_tramite ? <><p className="subtitulo">Del trámite</p><TextoRico texto={t.fundamento_tramite} /></> : null}
                  {t.fundamento_requisitos ? <><p className="subtitulo">De los requisitos</p><TextoRico texto={t.fundamento_requisitos} /></> : null}
                </>
              )}
            </div>
          </details>
        </Seccion>
      ) : null}
      <p className="ficha-pie">
        Catálogo de Trámites y Servicios. {salud?.institucion ?? ""}. Consultado el {hoy}.
        {t.revisado_en ? ` Ficha revisada el ${fechaLarga(t.revisado_en)}.` : ""} Confirme costos y requisitos en el área responsable.
      </p>
    </article>
  );
}

// ------------------------------------------------------------------ media hoja «lo que le falta»
/** Hoja para imprimir: se pone fuera de la aplicación, se abre el cuadro de impresión y se retira al terminar. */

export function Hoja({ clase, children, alTerminar }: { clase?: string; children: ReactNode; alTerminar(): void }) {
  useEffect(() => {
    document.documentElement.classList.add("con-hoja");
    let retirada = false;
    const retirar = () => { if (!retirada) { retirada = true; alTerminar(); } };
    window.addEventListener("afterprint", retirar);
    // Se espera a que el navegador pinte la hoja y cargue las fuentes antes de abrir el cuadro de impresión.
    const espera = setTimeout(() => { void document.fonts?.ready.then(() => window.print()); }, 80);
    // Por si el navegador no avisa al cerrar el cuadro: se retira en cuanto se vuelve a usar la página.
    const respaldo = setTimeout(() => {
      document.addEventListener("pointerdown", retirar, { once: true });
      document.addEventListener("keydown", retirar, { once: true });
    }, 1500);
    return () => {
      clearTimeout(espera); clearTimeout(respaldo);
      window.removeEventListener("afterprint", retirar);
      document.removeEventListener("pointerdown", retirar);
      document.removeEventListener("keydown", retirar);
      document.documentElement.classList.remove("con-hoja");
    };
  }, [alTerminar]);
  return createPortal(<div id="hoja" className={"hoja " + (clase ?? "")}>{children}</div>, document.body);
}
