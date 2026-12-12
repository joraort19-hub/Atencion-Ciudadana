// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Ficha completa de un trámite, con la misma estructura y clases que la versión anterior.
 *
 * En la vista ciudadana, en celular y tableta, la ficha tiene dos niveles: primero lo esencial (qué es,
 * cuánto cuesta, dónde y qué llevar) y, con «Ver todo», el resto en secciones que se pueden plegar.
 * La ventanilla siempre ve la ficha completa. Cada parte lleva su marca para resaltarla al leer en voz alta.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Salud, Tramite } from "../modelos/tipos";
import { costoBreve, enlaceDeFormato } from "../utiles/formato";
import { TextoRico, breve, enlaceSeguro, fechaLarga, modalidad, partirNombre, requisitosNumerados } from "../utiles/texto";
import { guionDeFicha } from "../servicios/trato";
import { useGlosador } from "./Glosario";
import { Icono } from "./Iconos";
import { BotonEscuchar } from "./Piezas";
import { ListaDeRequisitos, ordenarGuion } from "./Requisitos";

export { ListaDeRequisitos, Pictograma, ordenarGuion, rotuloDePictograma } from "./Requisitos";

function Dato({ etiqueta, valor, leer }: { etiqueta: string; valor: string | null | undefined; leer?: string }) {
  const limpio = String(valor ?? "").trim();
  return limpio ? <div data-leer={leer}><dt>{etiqueta}</dt><dd>{limpio}</dd></div> : null;
}
function Enlace({ url, texto, clase }: { url: string; texto: string; clase?: string }) {
  const seguro = enlaceSeguro(url);
  return seguro ? <a className={clase} href={seguro} target="_blank" rel="noopener noreferrer">{texto}</a> : null;
}

// ------------------------------------------------------------------ niveles de la ficha en celular y tableta
/** Celulares y tabletas en cualquier orientación (pantalla táctil hasta 1366 px) y ventanas angostas. */
export const CONSULTA_MOVIL = "(max-width: 900px), (pointer: coarse) and (max-width: 1366px)";
export function useMovil(): boolean {
  const [movil, setMovil] = useState(() => typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_MOVIL).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(CONSULTA_MOVIL);
    const alCambiar = () => setMovil(consulta.matches);
    consulta.addEventListener?.("change", alCambiar);
    return () => consulta.removeEventListener?.("change", alCambiar);
  }, []);
  return movil;
}
const CLAVE_NIVEL = "ac-ficha-nivel";
const CLAVE_PLEGADAS = "ac-ficha-plegadas";
const SECCIONES = ["que", "costo", "donde", "requisitos", "datos", "fundamento"];
const enQuiosco = () => document.body.classList.contains("modo-quiosco");
function leerNivel(): "esencial" | "todo" {
  try { return !enQuiosco() && localStorage.getItem(CLAVE_NIVEL) === "todo" ? "todo" : "esencial"; } catch { return "esencial"; }
}
function leerPlegadas(): string[] {
  try {
    const v: unknown = JSON.parse((enQuiosco() ? null : localStorage.getItem(CLAVE_PLEGADAS)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && SECCIONES.includes(x)) : [];
  } catch { return []; }
}
const guardar = (clave: string, valor: string) => { if (!enQuiosco()) { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } } };

interface PropsSeccion {
  clave: string; titulo: string; nota?: ReactNode; contador?: number; children: ReactNode;
  /** Solo en el nivel «Ver todo». */
  extra?: boolean;
  plegable?: boolean; plegada?: boolean; alPlegar?(clave: string): void;
}
function Seccion({ clave, titulo, nota, contador, children, extra, plegable, plegada, alPlegar }: PropsSeccion) {
  const rotulo = <>{titulo}{contador ? <span className="ficha-contador"> ({contador})</span> : null}</>;
  return (
    <section className={"ficha-seccion" + (extra ? " ficha-extra" : "") + (plegable ? " plegable" : "") + (plegable && plegada ? " plegada" : "")} data-seccion={clave}>
      <h2 data-leer={clave === "requisitos" ? "requisitos" : undefined}>
        {plegable ? (
          <button type="button" className="ficha-plegar" aria-expanded={!plegada} onClick={() => alPlegar?.(clave)}>
            <span>{rotulo}</span><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 9.5l6 6 6-6" /></svg>
          </button>
        ) : rotulo}
        {nota ? <small>{nota}</small> : null}
      </h2>
      <div className="ficha-contenido">{children}</div>
    </section>
  );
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
  /** Abrir la ficha de otro trámite (un requisito que es otro trámite del catálogo). */
  alAbrirTramite?(tramite: Tramite): void;
  /** Si se llegó aquí desde otro trámite: cómo regresar a él. */
  volver?: { nombre: string; accion(): void };
}

export function Ficha({ tramite: t, salud, ciudadano, marcados, alMarcar, acciones, marca, alAbrirTramite, volver }: Propiedades) {
  const glosar = useGlosador();
  const movil = useMovil();
  const conNiveles = Boolean(ciudadano) && movil;
  const [nivel, setNivel] = useState(leerNivel);
  const [plegadas, setPlegadas] = useState(leerPlegadas);
  const esencial = conNiveles && nivel === "esencial";
  const cambiarNivel = (n: "esencial" | "todo") => { setNivel(n); guardar(CLAVE_NIVEL, n); };
  const plegar = (clave: string) => setPlegadas((antes) => {
    const s = antes.includes(clave) ? antes.filter((x) => x !== clave) : [...antes, clave];
    guardar(CLAVE_PLEGADAS, JSON.stringify(s));
    return s;
  });
  const deSeccion = (clave: string) => ({ clave, plegable: conNiveles, plegada: plegadas.includes(clave), alPlegar: plegar });

  const oficial = partirNombre(t.nombre);
  const comoLoPiden = String(t.nombre_ciudadano ?? "").trim();
  const nombre = ciudadano && comoLoPiden ? { titulo: comoLoPiden, modalidades: oficial.modalidades } : oficial;
  const inspeccion = t.inspeccion === "Sí" ? "Sí" + (t.autoridad_responsable ? ", a cargo de " + t.autoridad_responsable : "") : t.inspeccion === "No" ? "No" : "";
  const claseTitulo = nombre.titulo.length > 70 ? "titulo-largo" : nombre.titulo.length > 32 ? "titulo-medio" : undefined;

  // Lo que más se pregunta va a la vista, en grande, cuando el dato es breve (ventanilla). La ciudadanía ve
  // arriba un renglón con costo, tiempo, lugar y cuántos requisitos son.
  const breves = ciudadano ? [] : ([["Tiempo de respuesta", t.tiempo_respuesta], ["Vigencia", t.vigencia], ["Modalidad", modalidad(t)]] as [string, string][])
    .filter(([, v]) => v && v.trim() && v.trim().length <= 26 && !v.trim().includes("\n"));
  const enResumen = breves.length >= 2 ? breves.map(([e]) => e) : [];
  const claves: Record<string, string> = { "Tiempo de respuesta": "tiempo", Vigencia: "vigencia" };
  const restante = (etiqueta: string, valor: string) => (enResumen.includes(etiqueta) ? null : <Dato etiqueta={etiqueta} valor={valor} leer={claves[etiqueta]} />);

  const casillas = marcados && alMarcar ? { marcados, alternar: alMarcar } : undefined;
  const total = requisitosNumerados(t.requisitos).length;
  const facilQue = String(t.facil_descripcion ?? "").trim();
  const facilRequisitos = String(t.facil_requisitos ?? "").trim();
  const costos = salud?.costos;
  const conNotaDeCosto = costos?.nota && /\$|UMA/.test(t.costo ?? "");
  const fundamentoIgual = t.fundamento_tramite && t.fundamento_tramite === t.fundamento_requisitos;
  const hoy = new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
  const enLinea = <Enlace url={t.enlace} texto="Hacer el trámite en línea" clase="boton boton-claro" />;

  // Formato oficial: un enlace o un archivo de la carpeta «formatos», con su fecha y un ejemplo llenado.
  const urlFormato = enlaceDeFormato(t.formato);
  const urlEjemplo = enlaceDeFormato(t.formato_ejemplo);
  const vigente = String(t.formato_vigente ?? "").trim();
  const fechaFormato = /^\d{4}-\d{2}-\d{2}/.test(vigente) ? fechaLarga(vigente) : vigente;
  const formato = urlFormato ? <a className="boton boton-claro boton-formato" href={urlFormato} target="_blank" rel="noopener noreferrer"><Icono nombre="pdf" tam={18} />Descargar formato</a> : null;

  // En breve (vista ciudadana): costo, tiempo, lugar y cuántos requisitos.
  const tiempoCorto = String(t.tiempo_respuesta ?? "").trim();
  const enBreve = ciudadano ? (
    <ul className="ficha-en-breve" aria-label="En breve">
      <li><Icono nombre="costo" tam={17} /><span>{costoBreve(t)}</span></li>
      {tiempoCorto && tiempoCorto.length <= 40 ? <li><Icono nombre="reloj" tam={17} /><span>{tiempoCorto}</span></li> : null}
      {t.area ? <li><Icono nombre="lugar" tam={17} /><span>{t.area}</span></li> : null}
      {total ? <li><Icono nombre="lista" tam={17} /><span>{total === 1 ? "1 requisito" : total + " requisitos"}</span></li> : null}
    </ul>
  ) : null;

  // Qué es: en lo esencial, lo dicho en palabras sencillas o la primera idea; completo en «Ver todo».
  const queCompleto = String(t.informacion ?? "").trim();
  const queCorto = facilQue || breve(queCompleto, 230);
  const queRecortado = conNiveles && !facilQue && queCorto !== queCompleto.split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
  const costoTexto = String(t.costo ?? "").trim();
  const costoLargo = conNiveles && (costoTexto.length > 280 || costoTexto.split("\n").length > 6);

  const seccionQue = t.informacion || facilQue ? (
    <Seccion key="que" titulo="Qué es" {...deSeccion("que")}>
      {facilQue ? <div className="texto-rico parte-facil visible" data-leer="que"><TextoRico texto={facilQue} glosar={glosar} /></div> : null}
      {queRecortado ? <div className="texto-rico solo-esencial" data-leer="que"><p>{queCorto}</p></div> : null}
      {queCompleto ? <div className={"texto-rico" + (facilQue ? " parte-oficial solo-todo" : queRecortado ? " solo-todo" : "")} data-leer={facilQue ? undefined : "que"}><TextoRico texto={t.informacion} glosar={glosar} /></div> : null}
    </Seccion>
  ) : null;
  const seccionRequisitos = (
    <Seccion key="requisitos" titulo="Requisitos" contador={conNiveles ? total : undefined} {...deSeccion("requisitos")}
      nota={casillas && total ? <span>{marcados!.size ? `Trae ${marcados!.size} de ${total}` : "Marca lo que la persona ya trae"}</span> : undefined}>
      {facilRequisitos ? <div className="texto-rico parte-facil en-sencillo visible"><p className="subtitulo">En palabras sencillas</p><TextoRico texto={facilRequisitos} glosar={glosar} /></div> : null}
      <div className="texto-rico"><ListaDeRequisitos tramite={t} casillas={casillas} glosar={glosar} alAbrirTramite={alAbrirTramite} /></div>
    </Seccion>
  );
  const seccionCosto = (
    <Seccion key="costo" titulo="Costo" {...deSeccion("costo")}>
      {costoLargo ? <div className="texto-rico solo-esencial" data-leer="costo"><p><strong>{costoBreve(t)}</strong></p><p className="ficha-ver-detalle">El detalle del costo está en «Ver todo».</p></div> : null}
      <div className={"texto-rico" + (costoLargo ? " solo-todo" : "")} data-leer="costo"><TextoRico texto={t.costo} glosar={glosar} /></div>
      {conNotaDeCosto ? <p className={"nota-costo" + (costos!.vencido ? " vencido" : "")}>{costos!.nota}</p> : null}
    </Seccion>
  );
  const seccionDatos = restante("Tiempo de respuesta", t.tiempo_respuesta) || restante("Vigencia", t.vigencia) || t.documento_generado || restante("Modalidad", modalidad(t)) || inspeccion || t.prevencion ? (
    <Seccion key="datos" titulo="Datos del trámite" extra {...deSeccion("datos")}>
      <dl className="datos-clave">
        {restante("Tiempo de respuesta", t.tiempo_respuesta)}
        {restante("Vigencia", t.vigencia)}
        <Dato etiqueta="Documento que se entrega" valor={t.documento_generado} />
        {restante("Modalidad", modalidad(t))}
        <Dato etiqueta="Inspección o verificación" valor={inspeccion} />
        <Dato etiqueta="Prevención de documentación" valor={t.prevencion} />
      </dl>
    </Seccion>
  ) : null;
  const seccionDonde = (
    <Seccion key="donde" titulo="Dónde se hace" {...deSeccion("donde")}>
      <dl className="datos-clave">
        <Dato etiqueta="Área" valor={t.area} />
        <Dato etiqueta="Domicilio" valor={t.domicilio} leer="domicilio" />
        <Dato etiqueta="Horario" valor={t.horario} leer="horario" />
        {t.telefono ? <div data-leer="telefono"><dt>Teléfono</dt><dd>{ciudadano ? <a href={"tel:" + t.telefono.replace(/[^\d+]/g, "")}>{t.telefono}</a> : t.telefono}</dd></div> : null}
        {t.correo ? <div><dt>Correo</dt><dd><a href={"mailto:" + t.correo}>{t.correo}</a></dd></div> : null}
      </dl>
      {enlaceSeguro(t.mapa) ? <p className="ver-mapa"><Enlace url={t.mapa} texto="Ver la ubicación en el mapa" /></p> : null}
    </Seccion>
  );
  const seccionFundamento = t.fundamento_tramite || t.fundamento_requisitos ? (
    <Seccion key="fundamento" titulo="Fundamento jurídico" extra {...deSeccion("fundamento")}>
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
  ) : null;
  // En celular y tableta (vista ciudadana): lo corto primero y la lista de qué llevar al final de lo esencial.
  const secciones = conNiveles
    ? [seccionQue, seccionCosto, seccionDonde, seccionRequisitos, seccionDatos, seccionFundamento]
    : [seccionQue, seccionRequisitos, seccionCosto, seccionDatos, seccionDonde, seccionFundamento];
  const hayExtras = Boolean(seccionDatos || seccionFundamento || queRecortado || costoLargo);

  return (
    <article className={"ficha" + (conNiveles ? " ficha-con-niveles" : "") + (esencial ? " ficha-nivel-esencial" : "")} data-id={t.id} data-ambito-lectura="">
      {volver ? (
        <button type="button" className="ficha-regreso" onClick={volver.accion} title={"Volver a «" + volver.nombre + "»"}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M20 12H5.5M11.5 5.5 5 12l6.5 6.5" /></svg>
          <span>Volver a «{volver.nombre.length > 46 ? volver.nombre.slice(0, 44).replace(/\s+\S*$/, "") + "…" : volver.nombre}»</span>
        </button>
      ) : null}
      <div className="ficha-cabecera">
        {t.numero != null ? <div className="ficha-placa"><span>Trámite</span><strong>{t.numero}</strong></div> : null}
        <div className="ficha-titulo">
          <h1 className={claseTitulo} data-leer="titulo">{nombre.titulo}</h1>
          {nombre.modalidades.length ? <ul className="ficha-modalidades">{nombre.modalidades.map((m) => <li key={m}>{m}</li>)}</ul> : null}
          {comoLoPiden ? <p className="ficha-otro-nombre">{ciudadano ? "Nombre oficial: " + oficial.titulo : "La gente lo pide como: " + comoLoPiden}</p> : null}
          <p className="ficha-area" data-leer="area"><strong>{t.area}</strong>{t.secretaria && t.secretaria !== t.area ? <span>{t.secretaria}</span> : null}</p>
          <div className="ficha-escuchar"><BotonEscuchar guion={() => ordenarGuion(guionDeFicha(t, nombre.titulo, conNiveles), t)} etiqueta="Escuchar el trámite" /></div>
        </div>
        {marca ? <div className="ficha-marca">{marca}</div> : null}
      </div>
      {enBreve}
      {enResumen.length ? <dl className="ficha-resumen">{breves.map(([e, v]) => <Dato key={e} etiqueta={e} valor={v} leer={claves[e]} />)}</dl> : null}
      {acciones || enlaceSeguro(t.enlace) || formato ? <div className="ficha-acciones">{acciones}{enLinea}{formato}</div> : null}
      {formato && (fechaFormato || urlEjemplo) ? (
        <p className="ficha-formato-nota">
          {fechaFormato ? <span>Formato vigente desde el {fechaFormato}.</span> : null}
          {urlEjemplo ? <a href={urlEjemplo} target="_blank" rel="noopener noreferrer">Ver un ejemplo llenado</a> : null}
        </p>
      ) : null}

      {secciones}
      {conNiveles && hayExtras ? (
        <p className="ficha-niveles">
          {esencial
            ? <button type="button" className="boton ficha-ver-todo" onClick={() => cambiarNivel("todo")}><Icono nombre="lista" tam={18} />Ver todo</button>
            : <button type="button" className="boton boton-claro ficha-ver-esencial" onClick={() => cambiarNivel("esencial")}>Ver solo lo esencial</button>}
          <span>{esencial ? "Vigencia, documento que se entrega y fundamento legal." : "Se recordará en este equipo."}</span>
        </p>
      ) : null}
      <p className="ficha-pie" data-leer="pie">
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
