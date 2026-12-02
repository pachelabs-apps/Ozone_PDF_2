// Herramientas de Ozone PDF que trabajan sobre el documento abierto.
// Todo ocurre en el equipo con MuPDF; nada sale a la red.
//
// Este archivo es el índice: cada tema está en su propio archivo y se reexporta acá, así quien
// importa "./herramientas.js" no cambia. Acá quedan las operaciones básicas de páginas.
//   guardar.js · unir-dividir.js · comprimir.js · sellos.js · limpiar.js · exportar.js
//   word-pdf.js · utilidades.js (internas) · copiar.js · tablas.js · formulario.js
import { rotacion } from "./utilidades.js";
export * from "./rangos.js";
export * from "./guardar.js";
export * from "./unir-dividir.js";
export * from "./comprimir.js";
export * from "./sellos.js";
export * from "./limpiar.js";
export * from "./exportar.js";
export * from "./word-pdf.js";

// ---------- páginas ----------
export function rotarPagina(doc, i, grados) {
  const obj = doc.findPage(i);
  obj.put("Rotate", (((rotacion(obj) + grados) % 360) + 360) % 360);
}

export function moverPagina(doc, de, a) {
  if (de === a) return;
  const obj = doc.findPage(de);
  doc.deletePage(de);
  doc.insertPage(a, obj);
}

export function borrarPaginas(doc, indices) {
  [...new Set(indices)].sort((x, y) => y - x).forEach((i) => doc.deletePage(i));
}

