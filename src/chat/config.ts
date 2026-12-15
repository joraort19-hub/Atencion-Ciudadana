// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/**
 * Dónde vive el chat interno: el servicio (Supabase) que guarda las cuentas, los mensajes y los archivos.
 * Estos dos datos son públicos por diseño (van en cualquier página que use el servicio): no abren nada por sí
 * solos. Lo que protege el chat son las reglas del servicio: sin cuenta aprobada no se lee ni se escribe nada.
 */
export const SERVICIO = "https://vggkrdvyakxxkdvmqoif.supabase.co";
export const LLAVE_PUBLICA = "sb_publishable_TuMItb_u3EpdwTHjSvk2Yw_oRozwr4Q";
/** Donde el navegador guarda la sesión del chat (la usa también el aviso de mensajes nuevos de la ventanilla). */
export const LLAVE_SESION = "ac-chat-sesion";
/** Archivos que se pueden adjuntar y su tamaño máximo (lo mismo exige el servicio). */
export const TIPOS: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const PESO_MAXIMO = 10 * 1024 * 1024;
