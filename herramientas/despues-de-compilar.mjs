// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
// Después de compilar: arma el service worker con la lista de archivos de esta versión (para que la página
// funcione sin internet) y revisa el «presupuesto» de tamaño (propuesta 20): si una actualización hace que la
// página pese de más, la publicación se detiene y lo dice.
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";

const raiz = join(import.meta.dirname, "..");
const dist = join(raiz, "dist");
const paquete = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));

// ------------------------------------------------------------------ barrera de contenido (CSP)
// Segunda barrera contra la inyección de código: el navegador solo ejecuta los programas de esta página
// (y el pequeño arranque de index.html, identificado por su huella) y solo deja hablar con los servidores
// de esta lista. GitHub Pages no permite cabeceras propias, por eso va como etiqueta dentro de la página.
{
  const ruta = join(dist, "index.html");
  let pagina = readFileSync(ruta, "utf8");
  if (!pagina.includes("Content-Security-Policy")) {
    const huellas = [...pagina.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'");
    const NUBE = "vggkrdvyakxxkdvmqoif.supabase.co";
    const reglas = [
      "default-src 'self'",
      "script-src 'self' " + huellas.join(" "),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' https://${NUBE} wss://${NUBE} https://api.github.com https://raw.githubusercontent.com`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "media-src 'self' data: blob:",
      "frame-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    const marca = '<meta charset="utf-8">';
    if (!pagina.includes(marca) || !huellas.length) throw new Error("No se pudo poner la barrera de contenido en index.html");
    pagina = pagina.replace(marca, marca + '\n  <meta http-equiv="Content-Security-Policy" content="' + reglas + '">');
    writeFileSync(ruta, pagina);
  }
}

function archivos(carpeta) {
  return readdirSync(carpeta).flatMap((n) => {
    const ruta = join(carpeta, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}
const todos = archivos(dist).map((r) => relative(dist, r).split(sep).join("/"));
// Lo indispensable para abrir la página sin internet. Los datos se guardan aparte (cambian más seguido).
// El panel de administración (assets/admin-*) no se guarda: sin internet no puede hablar con GitHub.
const esAdmin = (r) => r.startsWith("assets/admin-");
// El chat interno necesita internet y cuenta: no se guarda para trabajar sin conexión ni cuenta en el peso de la página.
const esChat = (r) => r.startsWith("assets/chat-");
const previos = todos.filter((r) => !r.startsWith("datos/") && !r.startsWith("formatos/") && r !== "sw.js" && !esAdmin(r) && !esChat(r) && !/\.(map|gz)$/.test(r));
const huella = createHash("sha256").update(previos.map((r) => r + ":" + statSync(join(dist, r)).size + ":" + createHash("sha1").update(readFileSync(join(dist, r))).digest("hex")).join("\n")).digest("hex").slice(0, 12);

const sw = `/* Atención Ciudadana — service worker (generado al compilar; no se edita a mano).
   Guarda la página y el catálogo en el equipo: así abre al instante y funciona sin internet. */
const VERSION = ${JSON.stringify(paquete.version + "-" + huella)};
const PAGINA = "ac-pagina-" + VERSION;
const DATOS = "ac-datos";
const PREVIOS = ${JSON.stringify(previos)};

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const pagina = await caches.open(PAGINA);
    await pagina.addAll(PREVIOS.map((r) => new Request(r, { cache: "reload" })));
    // El catálogo vigente también se guarda desde la primera visita.
    try {
      const v = await fetch("datos/version.json", { cache: "no-store" });
      const datos = await caches.open(DATOS);
      await datos.put("datos/version.json", v.clone());
      const version = await v.json();
      await datos.addAll(["datos/catalogo.json?v=" + version.catalogo, "datos/contenido.json?v=" + version.contenido]);
    } catch (e) { /* sin red: se guardará en la siguiente visita */ }
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const nombre of await caches.keys()) if (nombre.startsWith("ac-pagina-") && nombre !== PAGINA) await caches.delete(nombre);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => { if (e.data && e.data.tipo === "activar") self.skipWaiting(); });

// ---- notificaciones del chat interno (Web Push): llegan a la bandeja aunque la página esté cerrada.
// Pregunta a las ventanas abiertas por una conversación; las que no son el chat no contestan.
function preguntarAlChat(conv) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => Promise.all(ventanas.map((v) => new Promise((si) => {
    const via = new MessageChannel(); const tope = setTimeout(() => si(null), 400);
    via.port1.onmessage = (e) => { clearTimeout(tope); si({ ventana: v, viendo: e.data.viendo, suena: e.data.suena }); };
    v.postMessage({ tipo: "chat-pregunta", conv }, [via.port2]);
  })))).then((r) => r.filter(Boolean));
}
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* aviso sin datos */ }
  const conv = typeof d.e === "string" ? d.e : "";
  e.waitUntil((async () => {
    const r = conv ? await preguntarAlChat(conv) : [];
    const viendo = r.some((x) => x.viendo);
    if (viendo) {
      // Ya la está leyendo. Safari retira el permiso si un aviso no se muestra: ahí se muestra callado y se quita.
      const s = await self.registration.pushManager.getSubscription().catch(() => null);
      if (!s || !/push\\.apple\\.com/.test(s.endpoint)) return;
    }
    const callado = viendo || r.some((x) => x.suena);
    await self.registration.showNotification(String(d.t || "Chat interno"), {
      body: String(d.c || "Tiene un mensaje nuevo."), tag: "ac-chat-" + (conv || "general"), renotify: !callado, silent: callado,
      icon: "static/iconos/icono-192.png", lang: "es-MX", timestamp: Date.now(), data: { conv } });
    if (viendo) (await self.registration.getNotifications({ tag: "ac-chat-" + conv })).forEach((n) => n.close());
  })());
});
// Al tocarla: se trae al frente el chat ya abierto, en esa conversación, o se abre uno nuevo.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const conv = (e.notification.data && e.notification.data.conv) || "";
  e.waitUntil(preguntarAlChat(conv || "chat").then((r) => {
    if (!r.length) return self.clients.openWindow(self.registration.scope + "#/chat" + (conv ? "?abrir=" + encodeURIComponent(conv) : ""));
    if (conv) r[0].ventana.postMessage({ tipo: "chat-abrir", conv });
    return r[0].ventana.focus();
  }));
});

async function primeroRed(peticion, cache, clave) {
  try {
    const r = await fetch(peticion, { cache: "no-store" });
    if (r.ok) (await caches.open(cache)).put(clave || peticion, r.clone());
    return r;
  } catch (e) {
    const guardada = await caches.match(clave || peticion);
    if (guardada) return guardada;
    throw e;
  }
}

async function primeroGuardado(peticion, cache) {
  const guardada = await caches.match(peticion);
  if (guardada) return guardada;
  const r = await fetch(peticion);
  if (r.ok) {
    const c = await caches.open(cache);
    await c.put(peticion, r.clone());
    // De cada archivo de datos solo se conserva la versión más reciente.
    const ruta = new URL(peticion.url).pathname;
    for (const k of await c.keys()) if (new URL(k.url).pathname === ruta && k.url !== peticion.url) await c.delete(k);
  }
  return r;
}

self.addEventListener("fetch", (e) => {
  const p = e.request;
  if (p.method !== "GET") return;
  const url = new URL(p.url);
  if (url.origin !== self.location.origin) return;
  const ruta = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (p.mode === "navigate") { e.respondWith(primeroRed(p, PAGINA, "index.html").catch(() => caches.match("index.html"))); return; }
  if (ruta === "datos/version.json" || ruta === "datos/cambios.json") { e.respondWith(primeroRed(p, DATOS, "datos/" + ruta.split("/").pop())); return; }
  if (ruta.startsWith("datos/")) { e.respondWith(url.search ? primeroGuardado(p, DATOS) : primeroRed(p, DATOS)); return; }
  // Formatos oficiales: siempre el más reciente si hay internet; sin internet, el último que se abrió.
  if (ruta.startsWith("formatos/")) { e.respondWith(primeroRed(p, "ac-formatos")); return; }
  e.respondWith(caches.match(p, { ignoreSearch: ruta.startsWith("static/css/") }).then((g) => g || fetch(p).then((r) => {
    if (r.ok && (ruta.startsWith("assets/") || ruta.startsWith("static/"))) { const copia = r.clone(); caches.open(PAGINA).then((c) => c.put(p, copia)); }
    return r;
  })));
});
`;
writeFileSync(join(dist, "sw.js"), sw);

// ------------------------------------------------------------------ presupuesto de tamaño (propuesta 20)
const gz = (r) => gzipSync(readFileSync(join(dist, r)), { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(0) + " KB";
const js = todos.filter((r) => r.startsWith("assets/") && r.endsWith(".js") && !esAdmin(r) && !esChat(r));
const jsAdmin = todos.filter((r) => esAdmin(r) && r.endsWith(".js"));
const indice = readFileSync(join(dist, "index.html"), "utf8");
const inicial = js.filter((r) => indice.includes(r));
const PRESUPUESTO = {
  "JavaScript de arranque (comprimido)": [inicial.reduce((s, r) => s + gz(r), 0), 125 * 1024],
  "Todo el JavaScript (comprimido)": [js.reduce((s, r) => s + gz(r), 0), 200 * 1024],
  "Catálogo (comprimido)": [gz("datos/catalogo.json"), 260 * 1024],
  "Hojas de estilo (comprimidas)": [todos.filter((r) => r.endsWith(".css") && !esAdmin(r) && !esChat(r)).reduce((s, r) => s + gz(r), 0), 90 * 1024],
  "Panel de administración (solo se descarga al abrirlo)": [jsAdmin.reduce((s, r) => s + gz(r), 0), 420 * 1024],
  "Chat interno (solo se descarga al abrirlo)": [todos.filter(esChat).reduce((s, r) => s + gz(r), 0), 120 * 1024],
};
let excedido = false;
const filas = ["## Peso de la página", "", "| Parte | Peso | Límite |", "|---|---|---|"];
for (const [nombre, [peso, limite]] of Object.entries(PRESUPUESTO)) {
  const mal = peso > limite;
  excedido ||= mal;
  console.log(`${mal ? "EXCEDIDO" : "bien    "}  ${nombre}: ${kb(peso)} (límite ${kb(limite)})`);
  filas.push(`| ${mal ? "❌" : "✅"} ${nombre} | ${kb(peso)} | ${kb(limite)} |`);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, filas.join("\n") + "\n");
console.log(`Service worker listo: ${previos.length} archivos para trabajar sin internet (versión ${huella}).`);
if (excedido) {
  console.log("::error title=Peso de la página::La página creció más de lo permitido. Revise el último cambio antes de publicar.");
  process.exit(1);
}
