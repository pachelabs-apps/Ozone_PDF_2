import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";
// @ts-ignore: sin los tipos de Node a propósito (ver abajo)
import { existsSync } from "node:fs";
// @ts-ignore
import { fileURLToPath } from "node:url";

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

// Imágenes opcionales de la marca (mascota.* y logo-blanco.*): se buscan acá y se pasan a la app como
// el módulo "virtual:marca-extras". No se usa import.meta.glob con el alias @marca porque en Windows
// Vite lo deja sin procesar y la app no abre.
const raiz = (fileURLToPath(new URL(".", import.meta.url)) as string).replace(/\\/g, "/").replace(/\/+$/, "");
const dirMarca = process.env.OZONE_MARCA_DIR ? carpetaMarca : raiz + carpetaMarca;
const primero = (nombre: string, exts: string[]) =>
  exts.map((e) => `${dirMarca}/${nombre}.${e}`).find((f) => existsSync(f)) ?? null;
const marcaExtras = {
  name: "ozone-marca-extras",
  resolveId: (id: string) => (id === "virtual:marca-extras" ? "\0marca-extras" : null),
  load(id: string) {
    if (id !== "\0marca-extras") return null;
    const m = primero("mascota", ["png", "svg", "webp", "gif"]);
    const l = primero("logo-blanco", ["svg", "png", "webp"]);
    return [
      m ? `import mascota from ${JSON.stringify(m + "?url")};` : "const mascota = null;",
      l ? `import logoBlanco from ${JSON.stringify(l + "?url")};` : "const logoBlanco = null;",
      "export { mascota, logoBlanco };",
    ].join("\n");
  },
};

// MuPDF trae su motor en WebAssembly; se excluye del pre-empaquetado para que Vite lo copie tal cual.
export default defineConfig({
  plugins: [react(), marcaExtras],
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
