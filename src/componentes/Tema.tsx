// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Temas de la pantalla. Todos usan la paleta del manual de identidad (guinda, guinda oscuro, dorado y beige):
 *   claro · atardecer (la bahía a la hora dorada) · cristal (paneles translúcidos) · noche · gala (negro guinda y oro)
 *   automático: claro de día, atardecer al caer el sol y noche después · alto contraste (accesibilidad).
 * La elección se guarda en el navegador.
 */
import { useEffect, useRef, useState } from "react";
import { Icono } from "./Iconos";

export type Modo = "auto" | "claro" | "atardecer" | "cristal" | "oscuro" | "gala";
export const TEMAS: { modo: Modo; nombre: string; nota: string }[] = [
  { modo: "auto", nombre: "Automático", nota: "Cambia con la hora del día" },
  { modo: "claro", nombre: "Claro", nota: "Textura beige del manual" },
  { modo: "atardecer", nombre: "Atardecer", nota: "La bahía a la hora dorada" },
  { modo: "cristal", nombre: "Cristal", nota: "Paneles translúcidos" },
  { modo: "oscuro", nombre: "Noche", nota: "Guinda profundo y luna" },
  { modo: "gala", nombre: "Gala", nota: "Negro guinda y oro" },
];
const MODOS = TEMAS.map((t) => t.modo);
const COLOR_BARRA: Record<string, string> = { claro: "#9f2241", atardecer: "#8d1f3a", cristal: "#9f2241", oscuro: "#3d1320", gala: "#12060b", contraste: "#4a1223" };

function leer(): { modo: Modo; contraste: boolean } {
  try {
    const m = localStorage.getItem("ac-tema") as Modo | null;
    return { modo: m && MODOS.includes(m) ? m : "auto", contraste: localStorage.getItem("ac-contraste") === "1" };
  } catch { return { modo: "auto", contraste: false }; }
}

/** Tema que se ve. Automático: claro de 6:00 a 17:30, atardecer hasta las 19:30 y noche después. */
export function efectivo(modo: Modo, contraste: boolean, fecha = new Date()): string {
  if (contraste) return "contraste";
  if (modo !== "auto") return modo;
  const h = fecha.getHours() + fecha.getMinutes() / 60;
  return h >= 6 && h < 17.5 ? "claro" : h >= 17.5 && h < 19.5 ? "atardecer" : "oscuro";
}

function aplicar(modo: Modo, contraste: boolean): void {
  const tema = efectivo(modo, contraste);
  if (document.documentElement.dataset.tema !== tema) {
    document.documentElement.dataset.tema = tema;
    document.dispatchEvent(new Event("ac:tema"));
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", COLOR_BARRA[tema] ?? "#9f2241"));
}

/** Se llama antes de pintar, para que la pantalla no parpadee. */
export function aplicarTemaGuardado(): void {
  const { modo, contraste } = leer();
  aplicar(modo, contraste);
}

export function SelectorDeTema() {
  const [estado, setEstado] = useState(leer);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    aplicar(estado.modo, estado.contraste);
    try { localStorage.setItem("ac-tema", estado.modo); localStorage.setItem("ac-contraste", estado.contraste ? "1" : "0"); } catch { /* sin almacenamiento */ }
    // Otras pestañas o pantallas abiertas cambian igual.
    window.dispatchEvent(new CustomEvent("ac:local", { detail: "ac-tema" }));
    const reloj = setInterval(() => aplicar(estado.modo, estado.contraste), 60_000); // el automático cambia solo con la hora
    return () => clearInterval(reloj);
  }, [estado]);
  useEffect(() => {
    const alCambiar = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (k === "ac-tema" || k === "ac-contraste" || k === "*") {
        const nuevo = leer();
        setEstado((antes) => (antes.modo === nuevo.modo && antes.contraste === nuevo.contraste ? antes : nuevo));
      }
    };
    window.addEventListener("storage", alCambiar);
    window.addEventListener("ac:local", alCambiar);
    return () => { window.removeEventListener("storage", alCambiar); window.removeEventListener("ac:local", alCambiar); };
  }, []);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: Event) => { if (!(e.target instanceof Node && caja.current?.contains(e.target))) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); setAbierto(false); boton.current?.focus(); } };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    caja.current?.querySelector<HTMLButtonElement>('.tema-opcion[aria-pressed="true"]')?.focus();
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);

  const visible = efectivo(estado.modo, estado.contraste);
  const rotulo = estado.contraste ? "Alto contraste" : TEMAS.find((t) => t.modo === estado.modo)!.nombre;
  return (
    <div className="selector-tema" ref={caja}>
      <button type="button" ref={boton} className="tema-boton tema-abrir" aria-haspopup="dialog" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}
        aria-label={`Tema: ${rotulo}. Cambiar tema.`} title="Cambiar el tema de la pantalla">
        <span className={"tema-punto muestra-" + visible} aria-hidden="true" />
        <span className="tema-rotulo">{rotulo}</span>
      </button>
      {abierto ? (
        <div className="tema-panel" role="dialog" aria-label="Tema de la pantalla">
          <p className="tema-panel-titulo">Tema de la pantalla</p>
          <div className="tema-opciones">
            {TEMAS.map((t) => (
              <button key={t.modo} type="button" className="tema-opcion" aria-pressed={!estado.contraste && estado.modo === t.modo}
                onClick={() => setEstado({ modo: t.modo, contraste: false })}>
                <span className={"tema-muestra muestra-" + t.modo} aria-hidden="true"><i /><b /><em /></span>
                <span className="tema-texto"><strong>{t.nombre}</strong><small>{t.nota}</small></span>
              </button>
            ))}
          </div>
          <label className="tema-contraste">
            <input type="checkbox" checked={estado.contraste} onChange={(e) => setEstado((antes) => ({ ...antes, contraste: e.target.checked }))} />
            <span><strong>Alto contraste</strong><small>Negro sobre blanco, bordes gruesos y sin fondo animado</small></span>
          </label>
          <button type="button" className="tema-cerrar" onClick={() => { setAbierto(false); boton.current?.focus(); }}><Icono nombre="cerrar" tam={16} />Cerrar</button>
        </div>
      ) : null}
    </div>
  );
}

/** Nombre anterior, por compatibilidad. */
export const BotonesDeTema = SelectorDeTema;
