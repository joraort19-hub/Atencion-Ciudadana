// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/** Todo lo que el chat interno le pide al servicio: cuentas, conversaciones, mensajes y archivos. */
import { createClient, type RealtimeChannel, type Session } from "@supabase/supabase-js";
import { LLAVE_PUBLICA, LLAVE_SESION, PESO_MAXIMO, SERVICIO, TIPOS } from "./config";
import { sobreCodigo, type Reto, type RetoResuelto } from "./robot";

export const nube = createClient(SERVICIO, LLAVE_PUBLICA, { auth: { storageKey: LLAVE_SESION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

export interface Area { id: number; nombre: string }
export interface Perfil { id: string; nombre: string; correo: string; area_id: number | null; puesto: string; estado: "pendiente" | "aprobado" | "suspendido"; rol: "personal" | "admin"; creado: string }
export interface Conversacion {
  id: string; tipo: "directa" | "canal" | "avisos"; area_id: number | null; titulo: string; otro: string | null;
  ultimo_id: number | null; ultimo_texto: string | null; ultimo_autor: string | null; ultimo_creado: string | null; sin_leer: number;
}
export interface Mensaje {
  id: number; conversacion_id: string; autor: string; texto: string; tramite_id: number | null;
  adj_ruta: string | null; adj_nombre: string | null; adj_tamano: number | null; adj_clase: "documento" | "formato" | null; creado: string;
}
export type { Session };

/** Los avisos del servicio, dichos en español llano. */
export function enClaro(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  const c = String((e as { code?: string })?.code ?? "");
  if (/Invalid login credentials/i.test(m)) return "El correo o la contraseña no coinciden.";
  if (/Email not confirmed/i.test(m)) return "Su correo todavía no está confirmado. Avise al administrador.";
  if (/already registered|already been registered|user_already_exists/i.test(m + c)) return "Ese correo ya tiene cuenta. Entre con su contraseña.";
  if (/email.*invalid|invalid.*email|email_address_invalid/i.test(m + c)) return "Ese correo no parece válido. Revíselo.";
  if (/weak|at least|should be/i.test(m) && /password/i.test(m)) return "La contraseña es muy sencilla: use al menos 10 letras y números.";
  if (/rate limit|too many|429/i.test(m + c)) return "Demasiados intentos seguidos. Espere unos minutos y pruebe otra vez.";
  if (/Failed to fetch|NetworkError|network|Load failed/i.test(m)) return "No hay conexión con el chat. Revise su internet.";
  if (/persona_no_disponible/.test(m)) return "Esa persona ya no está disponible en el chat.";
  if (/debe_quedar_un_administrador/.test(m)) return "Debe quedar al menos un administrador.";
  if (/Database error saving new user|unexpected_failure/i.test(m + c)) return "No se pudo crear la cuenta. Revise el código de invitación (se lo da el administrador) y vuelva a marcar «No soy un robot».";
  const rechazo = /adjunto_(rechazado|retirado):(.*)/.exec(m);
  if (rechazo) return (rechazo[1] === "rechazado" ? "No se envió: el archivo " : "Este archivo se retiró porque ") + (rechazo[2] || "no pasó la revisión de seguridad") + "." + (rechazo[1] === "rechazado" ? " Si es un documento de confianza, guárdelo de nuevo como PDF sencillo (Imprimir › Guardar como PDF) y envíe ese." : "");
  if (/revision_no_disponible/.test(m)) return "No se pudo revisar el archivo en este momento, así que no se envió. Intente de nuevo en un minuto.";
  if (/cupo_de_archivos/.test(m)) return "No se pudo subir el archivo: llegó al límite de un día (40 archivos o 60 MB por persona) o el espacio del chat está lleno. Avise al administrador.";
  if (/tope_por_minuto/.test(m)) return "Va muy rápido: espere un minuto antes de enviar más mensajes.";
  if (/tope_por_dia/.test(m)) return "Llegó al límite de mensajes de un día. Mañana podrá seguir.";
  if (/avisos_|dispositivo_no_valido|push service|Registration failed|AbortError/i.test(m + String((e as { name?: string })?.name ?? ""))) return "No se pudieron activar las notificaciones en este dispositivo. Revise su internet y pruebe otra vez; si sigue igual, use Chrome, Edge, Firefox o Safari.";
  if (/clave_corta/.test(m)) return "La contraseña temporal debe tener entre 10 y 72 letras o números.";
  if (/mime|not allowed|invalid_mime_type/i.test(m)) return "Ese tipo de archivo no se acepta. Use PDF, Word (.docx) o Excel (.xlsx).";
  if (/size|too large|exceeded/i.test(m)) return "El archivo pesa más de 10 MB.";
  if (/row-level security|permission denied|sin_permiso|42501/i.test(m + c)) return "Su cuenta no tiene permiso para hacer eso.";
  return "No se pudo completar. Pruebe otra vez en un momento.";
}
function exigir<T>(r: { data: T; error: unknown }): NonNullable<T> { if (r.error) throw r.error; return r.data as NonNullable<T>; }

interface Revision { estado: "limpio" | "rechazado"; motivo: string | null }
/** Pide al servidor que abra y revise un adjunto. Contesta «limpio» o «rechazado» con el motivo. */
async function revisarAdjunto(ruta: string): Promise<Revision> {
  const { data, error } = await nube.functions.invoke("revisar-adjunto", { body: { ruta } });
  const d = data as Partial<Revision> | null;
  if (error || (d?.estado !== "limpio" && d?.estado !== "rechazado")) throw error ?? new Error("revision_no_disponible");
  return { estado: d.estado, motivo: d.motivo ?? null };
}

export const cuentas = {
  async sesion() { return (await nube.auth.getSession()).data.session; },
  alCambiar(f: (s: Session | null) => void) { const { data } = nube.auth.onAuthStateChange((_e, s) => f(s)); return () => data.subscription.unsubscribe(); },
  async entrar(correo: string, clave: string) { const { error } = await nube.auth.signInWithPassword({ email: correo.trim().toLowerCase(), password: clave }); if (error) throw error; },
  /** Crea la cuenta; nace «pendiente» y no entra al chat hasta que el administrador la aprueba. */
  /** Pide al servidor el reto de «No soy un robot» (vale diez minutos). */
  async reto() { return exigir(await nube.rpc("pedir_reto")) as Reto; },
  async registrar(d: { correo: string; clave: string; nombre: string; area_id: number | null; puesto: string; reto: RetoResuelto; codigo: string }): Promise<"dentro" | "confirmar"> {
    const { data: r, error } = await nube.auth.signUp({ email: d.correo.trim().toLowerCase(), password: d.clave, options: { data: { nombre: d.nombre.trim(), area_id: d.area_id, puesto: d.puesto.trim(), reto: d.reto, codigo: sobreCodigo(d.reto, d.codigo) } } });
    if (error) throw error;
    if (r.user && !r.user.identities?.length) throw new Error("user_already_exists");
    return r.session ? "dentro" : "confirmar";
  },
  async salir() { await nube.auth.signOut({ scope: "local" }); },
  async cambiarClave(clave: string) { const { error } = await nube.auth.updateUser({ password: clave }); if (error) throw error; },
  async miPerfil(id: string) { return exigir(await nube.from("perfiles").select("*").eq("id", id).maybeSingle()) as Perfil | null; },
  async areas() { return exigir(await nube.from("areas").select("id,nombre").order("nombre")) as Area[]; },
};

export const chat = {
  async personas() { return exigir(await nube.from("perfiles").select("*").order("nombre")) as Perfil[]; },
  async conversaciones() { return exigir(await nube.rpc("mis_conversaciones")) as Conversacion[]; },
  async abrirDirecta(otro: string) { return exigir(await nube.rpc("abrir_directa", { otro })) as string; },
  /** Los mensajes más recientes de una conversación (o los anteriores a «antesDe»), del más viejo al más nuevo. */
  async mensajes(conv: string, antesDe?: number, cuantos = 40) {
    let q = nube.from("mensajes").select("*").eq("conversacion_id", conv).order("id", { ascending: false }).limit(cuantos);
    if (antesDe) q = q.lt("id", antesDe);
    return (exigir(await q) as Mensaje[]).reverse();
  },
  async enviar(m: { conversacion_id: string; texto?: string; tramite_id?: number | null; archivo?: File | null; clase?: "documento" | "formato" }) {
    let adjunto: Partial<Mensaje> = {};
    if (m.archivo) {
      const ext = (m.archivo.name.split(".").pop() ?? "").toLowerCase();
      const tipo = TIPOS[ext];
      if (!tipo) throw new Error("mime not allowed");
      if (m.archivo.size > PESO_MAXIMO || m.archivo.size < 1) throw new Error("size exceeded");
      const limpio = m.archivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.() -]+/g, "_").slice(-100);
      const ruta = `${m.conversacion_id}/${crypto.randomUUID()}/${limpio}`;
      const subida = await nube.storage.from("adjuntos").upload(ruta, m.archivo, { contentType: tipo, upsert: false });
      if (subida.error) throw /row-level security|Unauthorized|403/i.test(String(subida.error.message)) ? new Error("cupo_de_archivos") : subida.error;
      // Ningún archivo llega a la conversación sin pasar la revisión del servidor; lo rechazado se borra allá.
      let visto: Revision;
      try { visto = await revisarAdjunto(ruta); } catch { void nube.storage.from("adjuntos").remove([ruta]); throw new Error("revision_no_disponible"); }
      if (visto.estado !== "limpio") throw new Error("adjunto_rechazado:" + (visto.motivo ?? ""));
      adjunto = { adj_ruta: ruta, adj_nombre: m.archivo.name.slice(-160), adj_tamano: m.archivo.size, adj_clase: m.clase ?? "documento" };
    }
    const r = await nube.from("mensajes").insert({ conversacion_id: m.conversacion_id, texto: (m.texto ?? "").trim(), tramite_id: m.tramite_id ?? null, ...adjunto }).select().single();
    if (r.error && adjunto.adj_ruta) await nube.storage.from("adjuntos").remove([adjunto.adj_ruta]);
    return exigir(r) as Mensaje;
  },
  async borrar(m: Mensaje) {
    exigir(await nube.from("mensajes").delete().eq("id", m.id).select("id"));
    if (m.adj_ruta) await nube.storage.from("adjuntos").remove([m.adj_ruta]);
  },
  /** Enlace temporal (2 minutos) para abrir un archivo adjunto. */
  async enlaceDeAdjunto(m: Mensaje) {
    const firmar = () => nube.storage.from("adjuntos").createSignedUrl(m.adj_ruta!, 120, { download: m.adj_nombre ?? true });
    let r = await firmar();
    if (r.error) { // un archivo de antes de que existiera la revisión: se revisa ahora, al primer intento de bajarlo
      let visto: Revision;
      try { visto = await revisarAdjunto(m.adj_ruta!); } catch { throw new Error("revision_no_disponible"); }
      if (visto.estado !== "limpio") throw new Error("adjunto_retirado:" + (visto.motivo ?? ""));
      r = await firmar();
    }
    return exigir(r).signedUrl;
  },
  async marcarLeido(conv: string, hasta: number) { await nube.rpc("marcar_leido", { conv, hasta }); },
  async misEnterados(ids: number[]) { return ids.length ? (exigir(await nube.from("enterados").select("mensaje_id,usuario_id").in("mensaje_id", ids)) as { mensaje_id: number; usuario_id: string }[]) : []; },
  async enterado(mensaje: number) { const r = await nube.from("enterados").insert({ mensaje_id: mensaje }); if (r.error && r.error.code !== "23505") throw r.error; },
  /** Avisa cada mensaje nuevo o borrado que esta cuenta puede ver. Devuelve cómo dejar de escuchar. */
  escuchar(alLlegar: (m: Mensaje) => void, alBorrar: (id: number) => void, alConectar: () => void): () => void {
    const canal: RealtimeChannel = nube.channel("chat-interno")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "mensajes" }, (p) => alLlegar(p.new as Mensaje))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "mensajes" }, (p) => alBorrar((p.old as { id: number }).id))
      .subscribe((estado) => { if (estado === "SUBSCRIBED") alConectar(); });
    return () => { void nube.removeChannel(canal); };
  },
};

export const admin = {
  async cambiar(id: string, cambio: Partial<Pick<Perfil, "estado" | "rol" | "area_id" | "nombre" | "puesto">>) { exigir(await nube.from("perfiles").update(cambio).eq("id", id).select("id").single()); },
  async eliminar(id: string) { exigir(await nube.rpc("admin_eliminar", { persona: id })); },
  async claveTemporal(id: string, clave: string) { exigir(await nube.rpc("admin_clave_temporal", { persona: id, clave })); },
  /** El código que debe escribir quien pide una cuenta. */
  async invitacion() { return exigir(await nube.rpc("admin_invitacion")) as string; },
  async invitacionNueva() { return exigir(await nube.rpc("admin_invitacion_nueva")) as string; },
};
