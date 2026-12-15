// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const paquete = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// Página fija: todas las rutas son relativas («./»), así funciona en GitHub Pages con cualquier nombre de
// repositorio, en un dominio propio o abierta desde una carpeta del equipo.
export default defineConfig({
  base: "./",
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(paquete.version) },
  build: {
    outDir: "dist",
    sourcemap: false,
    // iPhone y iPad con iOS 15 o posterior, y navegadores de PC de 2021 en adelante.
    target: ["es2020", "safari15", "chrome90", "edge90", "firefox90"],
    chunkSizeWarningLimit: 1000,
    assetsInlineLimit: 0,
    // Lo del panel de administración lleva el prefijo «admin-»: no se guarda para trabajar sin
    // internet ni cuenta en el peso de la página pública (solo lo descarga quien entra a #/admin).
    rollupOptions: {
      output: {
        chunkFileNames: (c: { moduleIds?: string[] }) =>
          /[\\/]src[\\/]admin[\\/]|[\\/]exceljs[\\/]|[\\/]herramientas[\\/]/.test((c.moduleIds ?? []).join("|")) ? "assets/admin-[name]-[hash].js"
            : /[\\/]src[\\/]chat[\\/]Chat|[\\/]src[\\/]chat[\\/]servicio|[\\/]@supabase[\\/]/.test((c.moduleIds ?? []).join("|")) ? "assets/chat-[name]-[hash].js" : "assets/[name]-[hash].js",
        assetFileNames: (a: { names?: string[]; name?: string }) =>
          (a.names ?? [a.name ?? ""]).some((n) => /^panel\.css$/i.test(n)) ? "assets/admin-[name]-[hash][extname]"
            : (a.names ?? [a.name ?? ""]).some((n) => /^chat\.css$/i.test(n)) ? "assets/chat-[name]-[hash][extname]" : "assets/[name]-[hash][extname]",
      },
    },
  },
  worker: { format: "es" },
  server: { port: 5173 },
});
