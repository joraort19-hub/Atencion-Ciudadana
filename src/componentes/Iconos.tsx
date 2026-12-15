// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Iconos de línea, dibujados aquí (sin imágenes externas). Un icono por categoría de trámite
 * (propuesta 4) y los de la interfaz. Toman el color del texto, así que siguen a los tres temas.
 */
import type { ReactNode } from "react";

const TRAZOS: Record<string, ReactNode> = {
  // ---- categorías
  registro: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><circle cx="12.5" cy="11.5" r="2" /><path d="M9.5 17.5c.6-1.7 1.7-2.6 3-2.6s2.4.9 3 2.6" /></>,
  catastro: <><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" /><path d="M9 4v13.5M15 6.5V20" /><circle cx="12" cy="11" r="1.6" /></>,
  finanzas: <><circle cx="12" cy="12" r="8.5" /><path d="M14.8 9.2c-.5-1-1.6-1.6-2.8-1.6-1.6 0-2.8.9-2.8 2.1 0 2.9 5.6 1.5 5.6 4.4 0 1.2-1.2 2.1-2.8 2.1-1.3 0-2.4-.6-2.9-1.7M12 6v1.6M12 16.4V18" /></>,
  proteccion: <><path d="M4 15a8 8 0 0 1 16 0" /><path d="M2.5 15h19v2.5h-19z" /><path d="M12 7v3M9 8l1 2.5M15 8l-1 2.5" /></>,
  permisos: <><path d="M6 3h12v18H6z" /><path d="M9 7.5h6M9 10.5h6M9 13.5h3" /><circle cx="15" cy="17" r="2" /><path d="M14 18.8 13.5 21M16 18.8l.5 2.2" /></>,
  ambiente: <><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z" /><path d="M5 19c3-4 6-7 10-9" /></>,
  alumbrado: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1v.5h5V16c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></>,
  mantenimiento: <><path d="M10 3h4l3.5 15h-11z" /><path d="M8.3 10h7.4M7.4 14h9.2" /><path d="M4 21h16" /></>,
  mercado: <><path d="M3 9.5 5 4h14l2 5.5" /><path d="M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5c0 1.4 1.1 2.5 2.5 2.5S13 10.9 13 9.5c0 1.4 1.1 2.5 2.5 2.5S18 10.9 18 9.5c0 1.4 1.1 2.5 2.5 2.5" /><path d="M5 12v8h14v-8M10 20v-5h4v5" /></>,
  limpieza: <><path d="M5 7h14M10 7V4.5h4V7" /><path d="M6.5 7l1 13.5h9l1-13.5" /><path d="M10 10.5v6.5M14 10.5v6.5" /></>,
  turismo: <><circle cx="12" cy="9" r="3.5" /><path d="M12 2.5v1.5M5.5 9H4M20 9h-1.5M7.4 4.4l1 1M16.6 4.4l-1 1" /><path d="M2.5 16c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 3-1.5M2.5 20c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 3-1.5" /></>,
  panteon: <><path d="M12 21v-8" /><path d="M12 13c0-2.5 1.5-4.5 4-5-.3 2.6-1.8 4.6-4 5zM12 13c0-2.5-1.5-4.5-4-5 .3 2.6 1.8 4.6 4 5z" /><circle cx="12" cy="6" r="2.5" /><path d="M7 21h10" /></>,
  transito: <><path d="M5 16.5V12l1.8-4.5h10.4L19 12v4.5" /><path d="M3.5 12.5h17v4h-17z" /><circle cx="7.5" cy="18.5" r="1.5" /><circle cx="16.5" cy="18.5" r="1.5" /><path d="M7.5 14.5h1M15.5 14.5h1" /></>,
  seguridad: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z" /><path d="m8.8 12 2.2 2.2 4.4-4.4" /></>,
  personas: <><circle cx="8.5" cy="8" r="3" /><circle cx="16.5" cy="9" r="2.5" /><path d="M3 19c.5-3.3 2.7-5.2 5.5-5.2S13.5 15.7 14 19M14.5 14.1c.6-.3 1.3-.5 2-.5 2.3 0 4 1.6 4.5 4.4" /></>,
  agua: <><path d="M12 3.5S6 10 6 14a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z" /><path d="M9.2 14.5a2.9 2.9 0 0 0 2.6 2.8" /></>,
  familia: <><path d="M12 20s-7.5-4.4-7.5-9.6A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7.5 2.4C19.5 15.6 12 20 12 20z" /><path d="M9.5 12.5h5M12 10v5" /></>,
  bienestar: <><path d="M3 14.5 7 11l3.5 2 2-1.5" /><path d="M21 14.5 17 11l-4.5 3.2c-.7.5-.5 1.5.3 1.7l1.2.3 2.5 2.8" /><path d="M7 11l-3.5 7M3 14.5l4.5 5h4l1.5-1.5" /><path d="M12 7.5s-2.3-1.7-2.3-3.2a1.4 1.4 0 0 1 2.3-1 1.4 1.4 0 0 1 2.3 1c0 1.5-2.3 3.2-2.3 3.2z" /></>,
  deporte: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5 15.5 10l-1.3 4h-4.4L8.5 10z" /><path d="M12 3.5v4M20.2 9.4 15.5 10M17.3 19 14.2 14M6.7 19l3.1-5M3.8 9.4 8.5 10" /></>,
  salud: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></>,
  negocio: <><path d="M4 9h16l-1-4.5H5z" /><path d="M5 9v11h14V9" /><path d="M9.5 20v-5.5h5V20" /><path d="M4 9a2.7 2.7 0 0 0 5.3.4A2.7 2.7 0 0 0 12 11a2.7 2.7 0 0 0 2.7-1.6A2.7 2.7 0 0 0 20 9" /></>,
  campo: <><path d="M12 21V10" /><path d="M12 10c0-3 2-5.5 5-6 0 3-2 5.5-5 6zM12 13.5c0-3-2-5.5-5-6 0 3 2 5.5 5 6zM12 17c0-2.5 1.7-4.5 4.3-5-.1 2.6-1.8 4.6-4.3 5z" /><path d="M5 21h14" /></>,
  construccion: <><path d="M3 21h18" /><path d="M5 21V11l7-5.5 7 5.5v10" /><path d="M10 21v-6h4v6" /><path d="M12 5.5V3M16 6.5V4h3v4.8" /></>,
  presidencia: <><path d="M3 9.5 12 4l9 5.5" /><path d="M4.5 9.5h15M5 20.5h14M3.5 21h17" /><path d="M6.5 10v9M10 10v9M14 10v9M17.5 10v9" /></>,
  documento: <><path d="M6 3h8.5L19 7.5V21H6z" /><path d="M14 3v5h5" /><path d="M9 12h7M9 15.5h7M9 19h4" /></>,
  // ---- interfaz
  costo: <><path d="M20.5 13.5 13.5 20.5a1.8 1.8 0 0 1-2.6 0L3.5 13V3.5H13l7.5 7.4a1.8 1.8 0 0 1 0 2.6z" /><circle cx="8" cy="8" r="1.6" /></>,
  reloj: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  lugar: <><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></>,
  estrella: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  compartir: <><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" /></>,
  microfono: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></>,
  imprimir: <><path d="M7 8V3.5h10V8" /><rect x="3.5" y="8" width="17" height="8.5" rx="1.5" /><path d="M7 14h10v6.5H7z" /></>,
  pdf: <><path d="M6 3h8.5L19 7.5V21H6z" /><path d="M14 3v5h5" /><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5" /></>,
  lista: <><path d="M9 6.5h11M9 12h11M9 17.5h11" /><path d="m3.5 6.5 1.2 1.2 2-2.4M3.5 12l1.2 1.2 2-2.4M3.5 17.5l1.2 1.2 2-2.4" /></>,
  teclado: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6 9.5h1M9 9.5h1M12 9.5h1M15 9.5h1M18 9.5h0M6 12.5h1M9 12.5h1M12 12.5h1M15 12.5h3M8 15.5h8" /></>,
  letra: <><path d="M3.5 18 8 6l4.5 12M5 14h6" /><path d="M14 18l3-8 3 8M15 15.5h4" /></>,
  aviso: <><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5M12 17v.5" /></>,
  buscar: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  cerrar: <path d="M6 6l12 12M18 6 6 18" />,
  enviar: <path d="M4 12 20 4l-4.5 16-3.5-6.5zM12 13.5 20 4" />,
  historial: <><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5" /><path d="M3.5 4v4.5H8M12 7.5V12l3 2" /></>,
  filtro: <path d="M3.5 5h17l-6.5 7.5V19l-4 2v-8.5z" />,
  pantalla: <><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></>,
  correo: <><rect x="3" y="5.5" width="18" height="13" rx="1.5" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></>,
  nuevo: <><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M8 12h8" /></>,
  flecha: <path d="M5 12h13M13 6l6 6-6 6" />,
  atras: <path d="M19 12H6M11 6l-6 6 6 6" />,
  descargar: <><path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 15.5v3A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-3" /></>,
  campana: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  bocina: <><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" /><path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8" /></>,
  pausa: <><path d="M9 6.5v11M15 6.5v11" /></>,
  reproducir: <path d="M8.5 5.8v12.4l9.8-6.2z" />,
  carpeta: <path d="M3.5 7.6a2 2 0 0 1 2-2h4l2 2.3h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  detener: <rect x="6.8" y="6.8" width="10.4" height="10.4" rx="1.6" />,
  sinred: <><path d="M2.5 8.5a14 14 0 0 1 19 0M5.5 12a9.5 9.5 0 0 1 13 0M8.5 15.5a5 5 0 0 1 7 0" /><circle cx="12" cy="19" r="1" /><path d="M3 3l18 18" /></>,
  actualizar: <><path d="M20 11.5A8 8 0 0 0 5.5 7M4 12.5A8 8 0 0 0 18.5 17" /><path d="M5 3v4.5h4.5M19 21v-4.5h-4.5" /></>,
};

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ nombre, tam = 20, clase, titulo }: { nombre: string; tam?: number; clase?: string; titulo?: string }) {
  const trazo = TRAZOS[nombre] ?? TRAZOS.documento;
  return (
    <svg className={"icono" + (clase ? " " + clase : "")} viewBox="0 0 24 24" width={tam} height={tam} aria-hidden={titulo ? undefined : true} role={titulo ? "img" : undefined}
      aria-label={titulo} focusable="false" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{trazo}</svg>
  );
}

const REGLAS: [RegExp, string][] = [
  [/registro civil/i, "registro"], [/catastro|predial/i, "catastro"], [/ingresos|fiscaliza|recursos|finanzas/i, "finanzas"],
  [/protecci[oó]n civil|bomberos/i, "proteccion"], [/reglamentos|espect[aá]culos|gobernaci[oó]n|v[ií]a p[uú]blica/i, "permisos"],
  [/[aá]reas verdes|ecolog[ií]a|ambient/i, "ambiente"], [/alumbrado/i, "alumbrado"], [/conservaci[oó]n y mantenimiento/i, "mantenimiento"],
  [/mercados|rastro/i, "mercado"], [/saneamiento/i, "limpieza"], [/turis/i, "turismo"], [/panteones|velatorios/i, "panteon"],
  [/vial|movilidad|transporte/i, "transito"], [/polic[ií]a|c-4|seguridad|violencia|prevenci[oó]n social/i, "seguridad"],
  [/mujer|juventud/i, "personas"], [/capama|agua/i, "agua"], [/\bdif\b/i, "familia"], [/vulnerables|migrantes|bienestar/i, "bienestar"],
  [/deport/i, "deporte"], [/salud|sanitari|m[eé]dic/i, "salud"], [/desarrollo econ[oó]mico/i, "negocio"], [/rural/i, "campo"],
  [/desarrollo urbano|obras/i, "construccion"], [/presidencia/i, "presidencia"],
];

/** Icono de la categoría de un trámite, según su área (y, si no basta, su secretaría). */
export function categoriaDe(area: string, secretaria = ""): string {
  for (const [patron, nombre] of REGLAS) if (patron.test(area)) return nombre;
  for (const [patron, nombre] of REGLAS) if (patron.test(secretaria)) return nombre;
  return "documento";
}
