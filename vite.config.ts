import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

// la versión de la app sale de package.json (la usa "Buscar actualizaciones")
const version = pkg.version;

// en el celular (tauri android/ios dev) la app se carga por la red de tu casa: Tauri avisa la IP en TAURI_DEV_HOST
// (se declara acá para no sumar los tipos de Node solo por esta línea)
declare const process: { env: Record<string, string | undefined> };
const host = process.env.TAURI_DEV_HOST;

// marca de la versión (nombre, logo y colores), ver marcas/LEEME.md:
// - OZONE_MARCA=<nombre>: carpeta marcas/<nombre> de este repo (por defecto "ozone").
// - OZONE_MARCA_DIR=<ruta>: una carpeta de marca fuera del repo (las de clientes, que no se publican).
const nombreMarca = (process.env.OZONE_MARCA || "ozone").replace(/[^a-z0-9_-]/gi, "");
const carpetaMarca = (process.env.OZONE_MARCA_DIR || "").replace(/\\/g, "/").replace(/\/+$/, "") || `/marcas/${nombreMarca}`;

// MuPDF trae su motor en WebAssembly; se excluye del pre-empaquetado para que Vite lo copie tal cual.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@marca": carpetaMarca } },
  define: { __VERSION__: JSON.stringify(version) },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
    // con una marca fuera del repo, el modo desarrollo tiene que poder leer esa carpeta
    fs: process.env.OZONE_MARCA_DIR ? { allow: [".", carpetaMarca] } : undefined,
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  optimizeDeps: { exclude: ["mupdf"] },
  worker: { format: "es" },
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 1500 },
});
