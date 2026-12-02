// Unir varios PDF y dividir uno en partes (con sus anotaciones y campos: ver copiar.js).
import { copiarPaginas } from "./copiar.js";
import { aBytes } from "./guardar.js";
import { leerRangos } from "./rangos.js";

// un PDF nuevo con esas páginas, con sus anotaciones y campos (ver copiar.js)
export function documentoCon(mupdf, doc, indices) {
  const nuevo = new mupdf.PDFDocument();
  copiarPaginas(mupdf, nuevo, doc, indices);
  return nuevo;
}

// ---------- unir ----------
export function unir(mupdf, doc, archivos) {
  for (const datos of archivos) {
    const otro = mupdf.Document.openDocument(datos, "application/pdf");
    if (!(otro instanceof mupdf.PDFDocument)) { otro.destroy(); throw new Error("NO_PDF"); }
    if (otro.needsPassword()) { otro.destroy(); throw new Error("CON_CLAVE"); }
    copiarPaginas(mupdf, doc, otro, Array.from({ length: otro.countPages() }, (_, i) => i));
    otro.destroy();
  }
}

// ---------- dividir ----------
// Primero se decide qué páginas van en cada parte (planDividir) y después se arma cada parte por
// separado (parteDividida). Así, con un expediente de cientos de MB, en memoria hay una sola parte
// a la vez y nunca todas juntas.
export function planDividir(mupdf, doc, modo, valor, avance) {
  const total = doc.countPages();
  const grupos = [];
  if (modo === "cada") {
    for (let i = 0; i < total; i++) grupos.push([i]);
  } else if (modo === "rangos") {
    for (const parte of String(valor).split(/;+/)) { // cada archivo va separado por ";" (la coma junta páginas: "1-3, 5")
      const r = leerRangos(parte, total);
      if (r === null) throw new Error("RANGO");
      if (r.length) grupos.push(r);
    }
  } else if (modo === "tamano") {
    // se mide cada página una sola vez (como PDF de una página) y se van sumando. Lo que comparten
    // varias páginas (fuentes, logos) se cuenta de más, así que una parte nunca se pasa del máximo.
    const max = Math.max(50 * 1024, valor);
    let actual = [], suma = 0;
    for (let i = 0; i < total; i++) {
      avance?.(i + 1, total);
      const d = documentoCon(mupdf, doc, [i]);
      const tam = aBytes(d).length;
      d.destroy();
      if (actual.length && suma + tam > max) { grupos.push(actual); actual = []; suma = 0; }
      actual.push(i); suma += tam;
    }
    if (actual.length) grupos.push(actual);
  }
  return grupos;
}

export function parteDividida(mupdf, doc, grupo, clave) {
  const d = documentoCon(mupdf, doc, grupo);
  try { return aBytes(d, clave); } finally { d.destroy(); }
}
