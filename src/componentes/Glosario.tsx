// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Glosario: subraya en las fichas las palabras con explicación (la primera vez que aparece cada una) y la muestra al tocarlas. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDatos } from "../servicios/datos";
import { motor } from "../servicios/motor";
import type { Glosador } from "../utiles/texto";

interface Termino { termino: string; definicion: string; formas: string[] }
interface Nota { termino: Termino; arriba: number; izquierda: number; ancho: number }
const Contexto = createContext<Glosador | undefined>(undefined);

/** Minúsculas y sin acentos, conservando el largo (cada letra sigue en su lugar). */
function plano(texto: string): string {
  let salida = "";
  for (const letra of texto) {
    const base = letra.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    salida += letra.length === 1 && base.length === 1 ? base : letra.length === 1 ? letra : "?".repeat(letra.length);
  }
  return salida;
}

export function ProveedorDeGlosario({ children }: { children: ReactNode }) {
  const [terminos, setTerminos] = useState<Termino[]>([]);
  const [nota, setNota] = useState<Nota | null>(null);
  const abierta = useRef<HTMLElement | null>(null);

  const { revision } = useDatos();
  useEffect(() => {
    if (!revision) return;
    motor.glosario().then((r) => setTerminos(r.glosario ?? [])).catch(() => undefined);
  }, [revision]);
  useEffect(() => {
    if (!nota) return;
    const cerrar = (e: Event) => { if (!(e.target instanceof Element) || !e.target.closest(".glosa, .glosa-nota")) setNota(null); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setNota(null); };
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", tecla);
    window.addEventListener("scroll", cerrar, true);
    return () => { document.removeEventListener("pointerdown", cerrar); document.removeEventListener("keydown", tecla); window.removeEventListener("scroll", cerrar, true); };
  }, [nota]);

  const indice = useMemo(() => {
    const porForma = new Map<string, number>();
    const formas: string[] = [];
    terminos.forEach((g, i) => g.formas.forEach((f) => { porForma.set(f, i); formas.push(f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); }));
    formas.sort((a, b) => b.length - a.length);
    return { porForma, patron: formas.length ? new RegExp("(^|[^a-z0-9])(" + formas.join("|") + ")(?![a-z0-9])", "g") : null };
  }, [terminos]);

  const abrir = useCallback((boton: HTMLElement, termino: Termino) => {
    if (abierta.current === boton && nota) { setNota(null); return; }
    abierta.current = boton;
    const caja = boton.getBoundingClientRect();
    const ancho = Math.min(340, window.innerWidth - 24);
    setNota({ termino, ancho, izquierda: Math.max(12, Math.min(window.innerWidth - ancho - 12, caja.left)) + window.scrollX,
      arriba: (caja.bottom + 110 < window.innerHeight ? caja.bottom + 8 : Math.max(8, caja.top - 110)) + window.scrollY });
  }, [nota]);

  const glosar = useCallback<Glosador>((linea, vistos) => {
    const { patron, porForma } = indice;
    if (!patron) return linea;
    const base = plano(linea);
    if (base.length !== linea.length) return linea;
    const trozos: ReactNode[] = [];
    let desde = 0;
    patron.lastIndex = 0;
    for (let m = patron.exec(base); m; m = patron.exec(base)) {
      const i = porForma.get(m[2]!);
      if (i === undefined || vistos.has(i)) continue;
      vistos.add(i);
      const inicio = m.index + m[1]!.length;
      const fin = inicio + m[2]!.length;
      const termino = terminos[i]!;
      trozos.push(linea.slice(desde, inicio));
      trozos.push(<button key={inicio} type="button" className="glosa" aria-expanded={nota?.termino === termino ? true : undefined}
        onClick={(e) => { e.preventDefault(); abrir(e.currentTarget, termino); }}>{linea.slice(inicio, fin)}</button>);
      desde = fin;
    }
    if (!trozos.length) return linea;
    trozos.push(linea.slice(desde));
    return trozos;
  }, [indice, terminos, abrir, nota]);

  return (
    <Contexto.Provider value={terminos.length ? glosar : undefined}>
      {children}
      {nota ? createPortal(
        <div className="glosa-nota" role="note" style={{ top: nota.arriba, left: nota.izquierda, width: nota.ancho }}>
          <strong>{nota.termino.termino}</strong><span>{nota.termino.definicion}</span>
        </div>, document.body) : null}
    </Contexto.Provider>
  );
}
export const useGlosador = (): Glosador | undefined => useContext(Contexto);
