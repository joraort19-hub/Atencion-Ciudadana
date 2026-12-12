// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Lo que atiende el motor, igual si corre en el Worker o, si el navegador no permite Workers,
 * en la propia página. Descarga el catálogo, lo arma en memoria y contesta.
 */
import { crearCatalogo } from "../../motor/catalogo.js";

type Catalogo = ReturnType<typeof crearCatalogo>;
let catalogo: Catalogo | null = null;
let huella = "";

async function cargar(url: string, nuevaHuella: string): Promise<{ total: number; huella: string }> {
  if (catalogo && nuevaHuella && nuevaHuella === huella) return { total: catalogo.total, huella };
  // La versión va en la dirección: si el catálogo cambió, el navegador no usa una copia vieja.
  const r = await fetch(url + (nuevaHuella ? "?v=" + nuevaHuella : ""), { cache: "no-cache" }).catch(() => fetch(url));
  if (!r.ok) throw new Error("No se pudo descargar el catálogo (" + r.status + ").");
  const fuente = await r.json();
  catalogo = crearCatalogo(fuente);
  huella = nuevaHuella;
  return { total: catalogo.total, huella };
}

function listo(): Catalogo {
  if (!catalogo) throw new Error("El catálogo todavía se está cargando.");
  return catalogo;
}

export async function atender(metodo: string, args: unknown[]): Promise<unknown> {
  if (metodo === "cargar") return cargar(args[0] as string, args[1] as string);
  const c = listo();
  switch (metodo) {
    case "salud": return c.salud();
    case "lista": return c.lista(args[0] as never);
    case "explorar": return c.explorar(args[0] as never);
    case "tramite": return c.tramite(args[0] as number);
    case "tramitePorNumero": return c.tramitePorNumero(args[0] as number);
    case "baja": return c.baja(args[0] as number);
    case "areas": return c.areas();
    case "glosario": return c.glosario();
    case "guia": return c.guia(args[0] as number);
    case "sugerencias": return c.sugerencias(args[0] as string, args[1] as number);
    case "preguntar": {
      const [mensaje, contexto, origen] = args as [string, number | null, string];
      const r = c.preguntar(mensaje, contexto, origen) as Record<string, unknown>;
      // «¿Quiso decir…?» solo cuando no se encontró nada o no hubo certeza (propuesta 26).
      r.quiso_decir = r.tipo === "sin_resultado" || r.tipo === "opciones" ? c.quisoDecir(mensaje) : [];
      return r;
    }
    case "quisoDecir": return c.quisoDecir(args[0] as string);
    case "fichaRevisada": return c.fichaRevisada(args[0] as number, args[1] as never, args[2] as never);
    case "codigo": return c.codigo(args[0] as number, args[1] as number[]);
    case "leerCodigo": return c.leerCodigo(args[0] as string);
    default: throw new Error("El motor no conoce «" + metodo + "».");
  }
}
