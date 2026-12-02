// Constantes que Vite reemplaza al compilar (vite.config.ts).
declare const __VERSION__: string;

// mammoth (Word → HTML) se carga recién cuando se usa "Word a PDF"
declare module "mammoth/mammoth.browser.min.js" {
  const mammoth: unknown;
  export default mammoth;
}

// Imágenes opcionales de la marca (vite.config.ts, plugin "ozone-marca-extras"): null si la carpeta no las trae.
declare module "virtual:marca-extras" {
  export const mascota: string | null;
  export const logoBlanco: string | null;
}
