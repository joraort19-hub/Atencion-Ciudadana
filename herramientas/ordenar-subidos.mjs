// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
//
// Acomoda los archivos que se subieron a GitHub con otro nombre, para que la publicación use siempre los
// nombres de siempre:
//   · catalogo/  → el Excel subido más recientemente, se llame como se llame («catalogo (1).xlsx»,
//                  «Catalogo de Tramites….xlsx»), pasa a ser catalogo/catalogo.xlsx.
//   · contenido/ → «textos (1).json», «acceso(2).json»… vuelven a «textos.json», «acceso.json».
// Pasa sobre todo cuando el panel se usa sin llave: el equipo que descarga un archivo que ya tenía le
// agrega « (1)» al nombre, y así se sube a GitHub.
//
// Uso: node herramientas/ordenar-subidos.mjs [--commit]
//   --commit  deja el acomodo como un commit local (GitHub Actions lo sube solo si la publicación sale bien).
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
/** Fecha (segundos) del último commit que tocó el archivo; 0 si aún no está en el historial. */
const fecha = (ruta) => { try { return Number(git("log", "-1", "--format=%ct", "--", ruta)) || 0; } catch { return 0; } };
const acomodos = [];

/** Entre el archivo de siempre y sus variantes, se queda el más reciente con el nombre de siempre. */
function acomodar(carpeta, destino, variantes) {
  if (!variantes.length) return;
  const todos = [...variantes, ...(existsSync(join(carpeta, destino)) ? [destino] : [])];
  // El más reciente gana; si empatan (llegaron en el mismo commit), gana la variante: es lo recién subido.
  todos.sort((a, b) => fecha(join(carpeta, b)) - fecha(join(carpeta, a)) || Number(a === destino) - Number(b === destino));
  const ganador = todos[0];
  for (const n of todos.slice(1)) {
    try { git("rm", "-q", "-f", "--", join(carpeta, n)); } catch { rmSync(join(carpeta, n), { force: true }); }
    if (n !== destino) acomodos.push(`${carpeta}/${n}: se quitó (había uno más reciente)`);
  }
  if (ganador !== destino) {
    try { git("mv", "--", join(carpeta, ganador), join(carpeta, destino)); } catch { renameSync(join(carpeta, ganador), join(carpeta, destino)); }
    acomodos.push(`${carpeta}/${ganador} → ${carpeta}/${destino}`);
  }
}

const lista = (carpeta) => (existsSync(carpeta) ? readdirSync(carpeta) : []);

// Catálogo: cualquier .xlsx distinto de catalogo.xlsx (menos los temporales de Excel «~$…»).
acomodar("catalogo", "catalogo.xlsx", lista("catalogo").filter((n) => /\.xlsx$/i.test(n) && n !== "catalogo.xlsx" && !n.startsWith("~$")));

// Contenido: «nombre (1).json» o «nombre(1).json» → «nombre.json».
const grupos = new Map();
for (const n of lista("contenido")) {
  const m = /^(.+?) ?\(\d+\)(\.json)$/i.exec(n);
  if (m) grupos.set(m[1] + m[2].toLowerCase(), [...(grupos.get(m[1] + m[2].toLowerCase()) ?? []), n]);
}
for (const [destino, variantes] of grupos) acomodar("contenido", destino, variantes);

if (!acomodos.length) {
  console.log("Archivos subidos: todos con su nombre de siempre.");
  process.exit(0);
}
console.log("Archivos subidos con otro nombre, acomodados:");
for (const a of acomodos) console.log("  " + a);

if (process.argv.includes("--commit")) {
  try { git("config", "user.name"); } catch { git("config", "user.name", "github-actions[bot]"); }
  try { git("config", "user.email"); } catch { git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"); }
  git("commit", "-q", "-m", "Ordena los archivos subidos con otro nombre", "-m", acomodos.join("\n"));
  console.log("Quedó como un commit local: se sube a GitHub si la publicación sale bien.");
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "acomodo=1\n");
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, ["## Archivos acomodados", "", "Se subieron con otro nombre y se usaron con el de siempre:", "", ...acomodos.map((a) => "- " + a), ""].join("\n") + "\n");
}
