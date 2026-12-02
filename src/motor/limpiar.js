// Limpiar datos ocultos: metadatos, adjuntos y autores de las notas.

// ---------- limpiar datos ocultos ----------
export function limpiarDatos(doc) {
  for (const k of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"]) {
    try { doc.setMetaData("info:" + k, ""); } catch { /* nada */ }
  }
  const tr = doc.getTrailer();
  tr.delete("Info");
  const raiz = tr.get("Root").resolve();
  raiz.delete("Metadata");
  raiz.delete("PieceInfo");
  const nombres = raiz.get("Names");
  if (nombres && !nombres.isNull()) {
    nombres.resolve().delete("EmbeddedFiles");
    nombres.resolve().delete("JavaScript");
  }
  raiz.delete("OpenAction");
  let notas = 0;
  for (let i = 0; i < doc.countPages(); i++) {
    const p = doc.loadPage(i);
    try {
      for (const a of p.getAnnotations()) {
        // las notas con un archivo adjunto (clip) también son adjuntos ocultos: se borran
        if (a.getType() === "FileAttachment") { p.deleteAnnotation(a); notas++; continue; }
        try { if (a.hasAuthor() && a.getAuthor()) { a.setAuthor(""); notas++; } } catch { /* nada */ }
      }
    } finally { p.destroy(); }
    doc.findPage(i).delete("PieceInfo");
  }
  return { notas };
}
