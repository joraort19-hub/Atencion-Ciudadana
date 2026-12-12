/**
 * CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
 *
 * Conversación del panel con GitHub: leer archivos del repositorio, guardar cambios en un solo
 * «commit», ver cómo va la publicación y lanzarla de nuevo.
 *
 * Sin llave (lo normal): el panel solo LEE, como cualquier visitante de un repositorio público
 * (GitHub permite unas 60 consultas por hora así). Para guardar, el panel entrega el archivo y el
 * administrador lo sube con su propia cuenta de GitHub. Con llave (opcional): el token del
 * administrador vive solo en la memoria de la pestaña y el panel guarda con un clic.
 */
import { aBase64, deBase64 } from "./cifrado";

const API = "https://api.github.com";
export const FLUJO = "publicar.yml";

export interface Ejecucion {
  id: number; estado: string; resultado: string | null; creada: string; actualizada: string; titulo: string; enlace: string; evento: string; commit: string;
}
export interface Cambio { sha: string; mensaje: string; autor: string; fecha: string; enlace: string }
export interface Paso { nombre: string; estado: string; resultado: string | null }

export class FallaGitHub extends Error {
  constructor(mensaje: string, readonly estado: number) { super(mensaje); }
}

function explicar(estado: number, cuerpo: { message?: string } | null, que: string, conLlave: boolean): string {
  const m = cuerpo?.message ?? "";
  if (estado === 401) return "GitHub ya no acepta el token (venció o se revocó). Entre a «Acceso» y registre uno nuevo.";
  if ((estado === 403 || estado === 429) && /rate limit/i.test(m)) return conLlave
    ? "GitHub pide esperar un momento por exceso de consultas. Intente de nuevo en unos minutos."
    : "GitHub atiende unas 60 consultas por hora sin llave y ya se usaron desde esta red. Intente de nuevo en unos minutos.";
  if (estado === 404 && !conLlave) return `GitHub no encontró ${que}. Revise que el repositorio sea el correcto y que sea público.`;
  if (estado === 403) return `El token no tiene permiso para ${que}. En GitHub, el token debe tener «Contents: Read and write» y «Actions: Read and write» para este repositorio.`;
  if (estado === 404) return `GitHub no encontró ${que}. Revise que el repositorio sea el correcto y que el token tenga acceso a él.`;
  if (estado === 409 || estado === 422) return `GitHub no aceptó el cambio (${m || "conflicto"}). Si alguien más guardó cambios al mismo tiempo, vuelva a intentarlo.`;
  if (estado >= 500) return "GitHub no está respondiendo bien en este momento. Intente de nuevo en unos minutos.";
  return m ? `GitHub respondió: ${m}` : `GitHub respondió con el código ${estado}.`;
}

export class GitHub {
  /** Sin token («») el panel trabaja sin llave: lee lo público y los cambios se suben a mano. */
  constructor(private readonly token: string, readonly repositorio: string) {}

  /** ¿Puede guardar por su cuenta? Solo con un token (opcional). */
  get conLlave(): boolean { return Boolean(this.token); }

  private async pedir<T>(ruta: string, que: string, opciones: RequestInit = {}): Promise<T> {
    let respuesta: Response;
    try {
      respuesta = await fetch(API + ruta, {
        ...opciones,
        cache: "no-store",
        headers: {
          Accept: "application/vnd.github+json",
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          "X-GitHub-Api-Version": "2022-11-28",
          ...(opciones.body ? { "Content-Type": "application/json" } : {}),
          ...(opciones.headers ?? {}),
        },
      });
    } catch {
      throw new FallaGitHub("No hay conexión con GitHub. Revise el internet de este equipo e intente de nuevo.", 0);
    }
    if (respuesta.status === 204) return undefined as T;
    const cuerpo = (await respuesta.json().catch(() => null)) as T & { message?: string };
    if (!respuesta.ok) throw new FallaGitHub(explicar(respuesta.status, cuerpo, que, this.conLlave), respuesta.status);
    return cuerpo;
  }

  private exigirLlave(que: string): void {
    if (!this.token) throw new FallaGitHub(`Sin llave, el panel no puede ${que} por su cuenta: hay que hacerlo desde GitHub.`, 0);
  }

  private get r() { return `/repos/${this.repositorio}`; }

  /** Página de GitHub para subir archivos a una carpeta (con la cuenta del administrador). */
  enlaceSubir(carpeta: string, rama: string): string {
    return `https://github.com/${this.repositorio}/upload/${encodeURIComponent(rama)}/${carpeta.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** Página del flujo «Publicar la página» (ahí está el botón «Run workflow»). */
  enlaceFlujo(): string { return `https://github.com/${this.repositorio}/actions/workflows/${FLUJO}`; }

  /** Datos del repositorio: rama principal y dirección. Sirve también para comprobar el token. */
  async repo(): Promise<{ rama: string; enlace: string; privado: boolean; nombre: string }> {
    const d = await this.pedir<{ default_branch: string; html_url: string; private: boolean; full_name: string }>(this.r, "el repositorio");
    return { rama: d.default_branch, enlace: d.html_url, privado: d.private, nombre: d.full_name };
  }

  /** Un archivo del repositorio (en la rama principal o en un commit anterior). */
  async leer(ruta: string, ref?: string): Promise<{ bytes: Uint8Array; sha: string }> {
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : "";
    try {
      const d = await this.pedir<{ sha: string; content?: string; encoding?: string }>(`${this.r}/contents/${ruta.split("/").map(encodeURIComponent).join("/")}${q}`, `el archivo «${ruta}»`);
      if (d.encoding === "base64" && d.content) return { bytes: deBase64(d.content.replace(/\s/g, "")), sha: d.sha };
      // Archivos de más de 1 MB: se piden por su huella.
      const b = await this.pedir<{ content: string }>(`${this.r}/git/blobs/${d.sha}`, `el archivo «${ruta}»`);
      return { bytes: deBase64(b.content.replace(/\s/g, "")), sha: d.sha };
    } catch (falla) {
      // Sin llave y con las consultas del momento agotadas, el archivo se toma de la copia pública de GitHub
      // (puede tardar unos minutos en reflejar el último cambio).
      if (this.token || !(falla instanceof FallaGitHub) || (falla.estado !== 403 && falla.estado !== 429)) throw falla;
      const r = await fetch(`https://raw.githubusercontent.com/${this.repositorio}/${encodeURIComponent(ref || "HEAD")}/${ruta.split("/").map(encodeURIComponent).join("/")}`, { cache: "no-store" }).catch(() => null);
      if (!r?.ok) throw falla;
      return { bytes: new Uint8Array(await r.arrayBuffer()), sha: "" };
    }
  }

  /** Los archivos de una carpeta (nombre y peso). Si la carpeta no existe, lista vacía. */
  async carpeta(ruta: string): Promise<{ nombre: string; bytes: number }[]> {
    try {
      const d = await this.pedir<{ name: string; size: number; type: string }[]>(`${this.r}/contents/${ruta.split("/").map(encodeURIComponent).join("/")}`, `la carpeta «${ruta}»`);
      return Array.isArray(d) ? d.filter((x) => x.type === "file").map((x) => ({ nombre: x.name, bytes: x.size })) : [];
    } catch (falla) {
      if (falla instanceof FallaGitHub && falla.estado === 404) return [];
      throw falla;
    }
  }

  async leerTexto(ruta: string, ref?: string): Promise<string> {
    return new TextDecoder().decode((await this.leer(ruta, ref)).bytes);
  }

  /**
   * Guarda uno o varios archivos en un solo cambio («commit») sobre la rama principal. Si alguien
   * guardó algo mientras tanto, lo intenta una vez más sobre lo más reciente (no se pierde nada).
   */
  async guardar(archivos: { ruta: string; bytes: Uint8Array }[], mensaje: string, rama: string): Promise<{ sha: string; enlace: string }> {
    this.exigirLlave("guardar cambios");
    const blobs = await Promise.all(archivos.map(async (a) => {
      const b = await this.pedir<{ sha: string }>(`${this.r}/git/blobs`, "guardar archivos", { method: "POST", body: JSON.stringify({ content: aBase64(a.bytes), encoding: "base64" }) });
      return { path: a.ruta, mode: "100644", type: "blob", sha: b.sha };
    }));
    for (let intento = 0; ; intento++) {
      const ref = await this.pedir<{ object: { sha: string } }>(`${this.r}/git/ref/heads/${encodeURIComponent(rama)}`, `la rama «${rama}»`);
      const padre = await this.pedir<{ tree: { sha: string } }>(`${this.r}/git/commits/${ref.object.sha}`, "el último cambio");
      const arbol = await this.pedir<{ sha: string }>(`${this.r}/git/trees`, "guardar archivos", { method: "POST", body: JSON.stringify({ base_tree: padre.tree.sha, tree: blobs }) });
      const nuevo = await this.pedir<{ sha: string; html_url: string }>(`${this.r}/git/commits`, "guardar el cambio", {
        method: "POST", body: JSON.stringify({ message: mensaje, tree: arbol.sha, parents: [ref.object.sha] }),
      });
      try {
        await this.pedir(`${this.r}/git/refs/heads/${encodeURIComponent(rama)}`, "actualizar la rama", { method: "PATCH", body: JSON.stringify({ sha: nuevo.sha, force: false }) });
        return { sha: nuevo.sha, enlace: nuevo.html_url };
      } catch (falla) {
        if (intento === 0 && falla instanceof FallaGitHub && falla.estado === 422) continue;
        throw falla;
      }
    }
  }

  /** Las publicaciones más recientes (ejecuciones del flujo «Publicar la página»). */
  async ejecuciones(cuantas = 6): Promise<Ejecucion[]> {
    const d = await this.pedir<{ workflow_runs: { id: number; status: string; conclusion: string | null; created_at: string; updated_at: string; display_title?: string; html_url: string; event: string; head_sha: string }[] }>(
      `${this.r}/actions/workflows/${FLUJO}/runs?per_page=${cuantas}`, "las publicaciones");
    return d.workflow_runs.map((x) => ({ id: x.id, estado: x.status, resultado: x.conclusion, creada: x.created_at, actualizada: x.updated_at, titulo: x.display_title ?? "", enlace: x.html_url, evento: x.event, commit: x.head_sha }));
  }

  /** Los pasos de una publicación, para decir en cuál se detuvo. */
  async pasos(ejecucion: number): Promise<Paso[]> {
    const d = await this.pedir<{ jobs: { steps?: { name: string; status: string; conclusion: string | null }[] }[] }>(`${this.r}/actions/runs/${ejecucion}/jobs`, "los pasos de la publicación");
    return d.jobs.flatMap((j) => (j.steps ?? []).map((s) => ({ nombre: s.name, estado: s.status, resultado: s.conclusion })));
  }

  /** Vuelve a publicar la página sin cambiar nada (por ejemplo, después de un error pasajero). */
  async publicarAhora(rama: string): Promise<void> {
    this.exigirLlave("volver a publicar");
    await this.pedir(`${this.r}/actions/workflows/${FLUJO}/dispatches`, "lanzar la publicación", { method: "POST", body: JSON.stringify({ ref: rama }) });
  }

  /** Los cambios más recientes de un archivo o carpeta. */
  async historial(ruta: string, cuantos = 15): Promise<Cambio[]> {
    const d = await this.pedir<{ sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } } }[]>(
      `${this.r}/commits?path=${encodeURIComponent(ruta)}&per_page=${cuantos}`, "el historial");
    return d.map((c) => ({ sha: c.sha, mensaje: c.commit.message.split("\n")[0]!, autor: c.commit.author.name, fecha: c.commit.author.date, enlace: c.html_url }));
  }
}

/** El repositorio de esta página: el que anotó la publicación o el que se deduce de la dirección. */
export function repositorioProbable(anotado?: string | null): string {
  if (anotado && /^[\w.-]+\/[\w.-]+$/.test(anotado)) return anotado;
  const { hostname, pathname } = window.location;
  const m = hostname.match(/^([\w-]+)\.github\.io$/i);
  if (!m) return "";
  const carpeta = pathname.split("/").filter(Boolean)[0];
  return carpeta ? `${m[1]}/${carpeta}` : `${m[1]}/${m[1]}.github.io`;
}
