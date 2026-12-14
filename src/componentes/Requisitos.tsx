// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * La lista de requisitos de un trámite: cada uno con su pictograma (un dibujo y su palabra, para quien
 * lee con dificultad), los que son otro trámite del catálogo con su enlace y, en las listas largas, dos
 * grupos: «Lo que lleva siempre» y «Solo si es su caso». Las casillas (ventanilla y pre-chequeo)
 * conservan la misma posición de siempre.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PICTOGRAMAS, enlacesDe, estructuraDe, pictogramasDe, soloSiEsSuCaso } from "../../motor/requisitos.js";
import type { Tramite } from "../modelos/tipos";
import { motor } from "../servicios/motor";
import { nombreAmable } from "../servicios/trato";
import { costoBreve } from "../utiles/formato";
import { TextoRico, type Glosador } from "../utiles/texto";
import { Icono } from "./Iconos";
import { Dialogo } from "./Piezas";

/**
 * El guion de lectura en el orden en que la lista se ve: cuando los requisitos van en dos grupos, primero
 * «lo que lleva siempre» y después «solo si es su caso» (cada requisito conserva su número).
 */
export function ordenarGuion<S extends { clave: string; decir?: string; texto: string }>(segmentos: S[], tramite: Tramite): S[] {
  const caso = soloSiEsSuCaso(tramite) as Set<number>;
  if (!caso.size) return segmentos;
  const posicion = (s: S) => (s.clave.startsWith("req-") && /^\d+$/.test(s.clave.slice(4)) ? Number(s.clave.slice(4)) : -1);
  const primero = segmentos.findIndex((s) => posicion(s) >= 0);
  if (primero < 0) return segmentos;
  const requisitos = segmentos.filter((s) => posicion(s) >= 0);
  const ultimo = segmentos.lastIndexOf(requisitos[requisitos.length - 1]!);
  const aparte = requisitos.filter((s) => caso.has(posicion(s)));
  if (!aparte.length || aparte.length === requisitos.length) return segmentos;
  const grupo = (clave: string, decir: string) => ({ clave, decir, texto: "" }) as S;
  return [
    ...segmentos.slice(0, primero),
    grupo("req-grupo-siempre", "Lo que lleva siempre."), ...requisitos.filter((s) => !caso.has(posicion(s))),
    grupo("req-grupo-caso", "Solo si es su caso."), ...aparte,
    ...segmentos.slice(ultimo + 1),
  ];
}

type Trazo = string | (string | number)[];
const DIBUJOS = PICTOGRAMAS as Record<string, { rotulo: string; trazos: Trazo[] }>;

/** Dibujo de línea de un tipo de requisito (identificación, pago, acta…). */
export function Pictograma({ tipo, tam = 30 }: { tipo: string; tam?: number }) {
  const dibujo = DIBUJOS[tipo] ?? DIBUJOS.documento!;
  return (
    <svg className="picto" viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {dibujo.trazos.map((t, i) => (typeof t === "string" ? <path key={i} d={t} /> : <circle key={i} cx={Number(t[1])} cy={Number(t[2])} r={Number(t[3])} />))}
    </svg>
  );
}
export const rotuloDePictograma = (tipo: string): string => (DIBUJOS[tipo] ?? DIBUJOS.documento!).rotulo;

interface Casillas { marcados: Set<number>; alternar(posicion: number): void }
interface Propiedades {
  tramite: Tramite;
  casillas?: Casillas;
  glosar?: Glosador;
  /** Abrir la ficha completa de otro trámite (cuando un requisito es otro trámite del catálogo). */
  alAbrirTramite?(tramite: Tramite): void;
}
type Renglon = { clase: string; linea: string; posicion?: number };
interface Fila { posicion: number; linea: string; hijos: string[] }

export function ListaDeRequisitos({ tramite: t, casillas, glosar, alAbrirTramite }: Propiedades) {
  const estructura = useMemo(() => estructuraDe(t.requisitos) as Renglon[], [t.requisitos]);
  const tipos = useMemo(() => pictogramasDe(t) as string[], [t]);
  const enlaces = useMemo(() => enlacesDe(t) as Map<number, number>, [t]);
  const caso = useMemo(() => soloSiEsSuCaso(t) as Set<number>, [t]);
  const [destinos, setDestinos] = useState<Map<number, Tramite>>(new Map());
  const [mini, setMini] = useState<Tramite | null>(null);
  // «Solo si es su caso»: abierto en la ventanilla (ahí se marca lo que trae la persona), plegado en la vista ciudadana.
  const [casoAbierto, setCasoAbierto] = useState(Boolean(casillas));

  // Los trámites que se piden como requisito: su nombre para el enlace y sus datos para la ficha breve.
  const numeros = [...new Set(enlaces.values())].sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!numeros) { setDestinos(new Map()); return; }
    let vigente = true;
    void Promise.all(numeros.split(",").map((n) => motor.tramitePorNumero(Number(n)))).then((lista) => {
      if (vigente) setDestinos(new Map(lista.filter((x): x is Tramite => Boolean(x)).map((x) => [x.numero as number, x])));
    }).catch(() => undefined);
    return () => { vigente = false; };
  }, [numeros]);

  if (!estructura.some((x) => x.clase === "requisito")) return <TextoRico texto={t.requisitos} glosar={glosar} />;

  const vistos = new Set<number>();
  const con = (linea: string): ReactNode => (glosar ? glosar(linea, vistos) : linea);

  const fila = (f: Fila): ReactNode => {
    const tipo = tipos[f.posicion] ?? "documento";
    const destino = enlaces.has(f.posicion) ? destinos.get(enlaces.get(f.posicion)!) : undefined;
    const marcado = casillas?.marcados.has(f.posicion) ?? false;
    return (
      <div key={"r" + f.posicion} className={"req" + (marcado ? " req-hecho" : "")} data-leer={"req-" + f.posicion} data-tipo={tipo}>
        <span className="req-picto" data-no-leer="" title={rotuloDePictograma(tipo)}><Pictograma tipo={tipo} /><small>{rotuloDePictograma(tipo)}</small></span>
        <div className="req-cuerpo">
          {casillas ? (
            <label className="requisito">
              <input type="checkbox" checked={marcado} onChange={() => casillas.alternar(f.posicion)} />
              <span>{con(f.linea)}</span>
            </label>
          ) : <p>{con(f.linea)}</p>}
          {f.hijos.map((h, i) => <p key={i} className="sangria">{con(h)}</p>)}
          {destino ? (
            <button type="button" className="req-enlace" data-no-leer="" onClick={() => setMini(destino)} title="Ver los datos de este trámite sin salir de aquí">
              <Icono nombre="flecha" tam={16} /><span>Es otro trámite: <strong>{nombreAmable(destino)}</strong></span>
            </button>
          ) : null}
        </div>
      </div>
    );
  };
  const suelto = (r: Renglon, i: number): ReactNode =>
    <p key={"s" + i} className={r.clase === "nota" ? "nota" : r.clase === "subtitulo" ? "subtitulo" : r.clase === "sangria" ? "sangria" : undefined}>{con(r.linea)}</p>;

  // Cada requisito con sus renglones de detalle (2.1, viñetas) pegados a él.
  const piezas: ({ fila: Fila } | { suelto: Renglon; i: number })[] = [];
  estructura.forEach((r, i) => {
    const ultima = piezas[piezas.length - 1];
    if (r.clase === "requisito") piezas.push({ fila: { posicion: r.posicion!, linea: r.linea, hijos: [] } });
    else if (r.clase === "sangria" && ultima && "fila" in ultima) ultima.fila.hijos.push(r.linea);
    else piezas.push({ suelto: r, i });
  });

  let cuerpo: ReactNode;
  if (caso.size) {
    const filas = piezas.filter((p): p is { fila: Fila } => "fila" in p).map((p) => p.fila);
    const sueltos = piezas.filter((p): p is { suelto: Renglon; i: number } => "suelto" in p);
    cuerpo = (
      <>
        <p className="req-grupo" data-leer="req-grupo-siempre"><Icono nombre="lista" tam={16} />Lo que lleva siempre</p>
        {filas.filter((f) => !caso.has(f.posicion)).map(fila)}
        {/* Lo que no lleva toda la gente va plegado en la vista ciudadana (un toque lo abre); en la ventanilla,
            abierto, porque ahí se marca lo que trae cada persona. Al leerlo en voz alta se abre solo. */}
        <details className="req-caso" open={casoAbierto} onToggle={(e) => setCasoAbierto(e.currentTarget.open)}>
          <summary className="req-grupo req-grupo-caso" data-leer="req-grupo-caso">
            <Icono nombre="aviso" tam={16} />Solo si es su caso<span className="req-caso-cuenta"> ({filas.filter((f) => caso.has(f.posicion)).length})</span>
          </summary>
          {filas.filter((f) => caso.has(f.posicion)).map(fila)}
        </details>
        {sueltos.map((p) => suelto(p.suelto, p.i))}
      </>
    );
  } else {
    cuerpo = piezas.map((p) => ("fila" in p ? fila(p.fila) : suelto(p.suelto, p.i)));
  }

  return (
    <div className={"req-lista" + (casillas ? " con-casillas" : "")}>
      {cuerpo}
      {mini ? <MiniFicha tramite={mini} alCerrar={() => setMini(null)} alAbrir={alAbrirTramite ? () => { const x = mini; setMini(null); alAbrirTramite(x); } : undefined} /> : null}
    </div>
  );
}

/** Lo indispensable de otro trámite, sin salir de la ficha en la que se está. */
function MiniFicha({ tramite: t, alCerrar, alAbrir }: { tramite: Tramite; alCerrar(): void; alAbrir?(): void }) {
  const tiempo = String(t.tiempo_respuesta ?? "").trim();
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Este requisito es otro trámite" clase="dialogo-mini">
      <div className="mini-ficha">
        <p className="mini-numero">Trámite {t.numero ?? ""}</p>
        <h3>{nombreAmable(t)}</h3>
        <dl className="datos-clave">
          <div><dt>Costo</dt><dd>{costoBreve(t)}</dd></div>
          {tiempo && tiempo.length <= 80 ? <div><dt>Tiempo de respuesta</dt><dd>{tiempo}</dd></div> : null}
          <div><dt>Dónde</dt><dd>{t.area}{t.domicilio ? <><br />{t.domicilio}</> : null}</dd></div>
          {t.horario ? <div><dt>Horario</dt><dd>{t.horario}</dd></div> : null}
        </dl>
        <p className="mini-nota">Primero haga este trámite: lo que le entreguen es lo que le piden aquí.</p>
        <p className="dialogo-acciones">
          {alAbrir ? <button className="boton" type="button" onClick={alAbrir}>Abrir su ficha completa</button> : null}
          <button className={"boton" + (alAbrir ? " boton-claro" : "")} type="button" onClick={alCerrar}>Seguir con este trámite</button>
        </p>
      </div>
    </Dialogo>
  );
}
