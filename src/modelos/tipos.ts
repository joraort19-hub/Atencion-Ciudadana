// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Formas de los datos que entrega la API. */
export type Perfil = "ventanilla" | "area" | "editor" | "publicador" | "administrador";

export interface Salud {
  version: string; institucion: string; dependencia: string; tramites: number;
  costos: { uma: string; ejercicio: string; nota: string; vencido: boolean };
  guias: { id: number; titulo: string; pasos: number }[];
  whatsapp: { numero: string; visible: string; enlace: string } | null;
  prechequeo: boolean;
}
export interface Opcion { id: number; numero: number | null; nombre: string; area: string }
export interface TramiteEnLista extends Opcion { secretaria: string }
export interface Tramite extends Opcion {
  area_id: number | null; secretaria: string; informacion: string; requisitos: string; costo: string; tiempo_respuesta: string; vigencia: string; documento_generado: string;
  presencial: string; digital: string; inspeccion: string; autoridad_responsable: string; prevencion: string; domicilio: string; horario: string;
  telefono: string; correo: string; mapa: string; enlace: string; formato: string; fundamento_tramite: string; fundamento_requisitos: string;
  nombre_ciudadano: string; facil_descripcion: string; facil_requisitos: string; revisado_en: string;
  /** Columnas opcionales del catálogo (un catálogo anterior no las trae). */
  formato_vigente?: string; formato_ejemplo?: string; requisitos_enlazados?: string; requisitos_caso?: string; pictogramas?: string;
  /** Cinco letras que cambian cuando cambia lo importante de la ficha (van en el QR de los impresos). */
  huella?: string;
}
/** Un trámite que ya no se publica y, si lo hay, el número del que lo reemplaza. */
export interface Baja { numero: number; nombre: string; sustituto: number | null; motivo: string }
export interface Guia { id: number; titulo: string; descripcion: string; pasos: { titulo: string; nota: string; tramites: Opcion[] }[] }
export interface Respuesta {
  tipo: string; texto: string; aviso: { titulo: string; texto: string } | null; guia: Guia | null; tramite: Tramite | null; opciones: Opcion[];
  relacionados: Opcion[]; sugerencias: string[]; consulta_id: number | null; contexto_tramite_id: number | null;
  aspectos: { titulo: string; texto: string }[]; area: AreaRespuesta | null;
  /** Lo que el asistente entendió cuando corrigió una falta de ortografía («hacta» → «acta»). */
  corregido?: string;
  /** Búsqueda muy amplia («permiso»): frases para afinarla, cuántos trámites abarca y la palabra que se buscó. */
  afinar?: string[]; total_parecidos?: number; palabra?: string;
  /** Datos que se preguntaron («¿cuánto cuesta…?») y quedan por contestar cuando la persona elija el trámite. */
  pendientes?: string[];
}
export interface AreaRespuesta {
  nombre: string; secretaria: string; tramites: Opcion[];
  areas: { id: number; area: string; total: number; domicilio: string; horario: string; telefono: string; correo: string; mapa: string }[];
}

export interface UsuarioSesion { id: number; usuario: string; nombre: string; modulo: string; perfil: Perfil; area: { id: number; nombre: string; siglas: string } | null; con_factor: boolean }
export interface EstadoSesion { usuario: UsuarioSesion | null; debe_cambiar: boolean; debe_factor: boolean; administracion_aqui: boolean; direccion?: string }

export type Lado = "ventanilla" | "admin";
export interface MensajeChat {
  id: number; fecha: string; autor: Lado; texto: string; busqueda: string; autor_nombre: string;
  solicitud: unknown; tramite: { id: number; numero: number | null; nombre: string } | null;
  adjunto: { tipo: "ficha"; numero: number | null; nombre: string; trae: number; total: number; faltan: string[] } | null;
}
export interface SolicitudEstado { nombre: string; vence_en: string; atendida_en: string; vencida: boolean; a_tiempo: boolean }
export interface ResumenConversacion {
  id: number; tipo: "admin" | "area" | "directo"; folio: string; titulo: string; detalle: string; lado: Lado; en_linea: boolean | null; sin_leer: number;
  area: { id: number; nombre: string; siglas: string } | null; tramite: { id: number; numero: number | null; nombre: string } | null;
  ultimo: { id: number; texto: string; autor: Lado; fecha: string; con_ficha: boolean } | null; actualizada_en: string;
  caso: { id: number; folio: string; areas: { conversacion_id: number; folio: string; nombre: string; siglas: string; principal: boolean; contestada: boolean }[] } | null;
  solicitud: SolicitudEstado | null; oculta?: boolean;
}
export interface Hilo { id: number; borrada?: boolean; lado: Lado; mensajes: MensajeChat[]; visto_hasta: number; resumen: ResumenConversacion }
export interface Circular { id: number; titulo: string; texto: string; autor: string; creada_en: string }
export interface EstadoChat {
  yo: { nombre: string; modulo: string; perfil: Perfil; area: { id: number; nombre: string; siglas: string } | null };
  conversaciones: ResumenConversacion[]; sin_leer: number; hilo: Hilo | null; administrador: { en_linea: boolean };
  circulares: Circular[]; puede_circular: boolean; total_conversaciones: number; ocultas: number; hoy: string;
}
export interface Directorio {
  areas: { id: number; nombre: string; secretaria: string; siglas: string; en_linea: number }[];
  personas: { id: string; nombre: string; modulo: string; area: string; en_linea: boolean }[];
}
export interface TipoSolicitud { tipo: string; nombre: string; plazo_min: number; campos: { clave: string; rotulo: string; obligatorio: boolean; max: number }[] }
/** Lo que la ventanilla tiene en pantalla, para adjuntarlo a un mensaje del chat. */
export interface ContextoVentanilla { tramite: Tramite | null; busqueda: string; requisitos: { texto: string; trae: boolean }[] }

// Versión de la página (la pone Vite al compilar, desde package.json).
declare global {
  const __VERSION__: string;
}
