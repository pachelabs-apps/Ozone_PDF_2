// Ayudas para las pruebas: arman PDFs de prueba con MuPDF, sin archivos guardados en el repo.
import * as mupdf from "mupdf";

export { mupdf };

// Un PDF con `n` páginas que dicen "Pagina 1", "Pagina 2"… Con `imagen`, cada página lleva además
// una foto de lado×lado píxeles con ruido (no se comprime sola, como una placa escaneada).
export function pdfDePrueba(n, { imagen = 0, clave } = {}) {
  const d = new mupdf.PDFDocument();
  const fuente = d.addSimpleFont(new mupdf.Font("Helvetica"));
  for (let i = 0; i < n; i++) {
    const recursos = { Font: { F1: fuente } };
    let contenido = `BT /F1 24 Tf 72 760 Td (Pagina ${i + 1}) Tj ET\nBT /F1 12 Tf 72 730 Td (DNI 30123456 secreto) Tj ET\n`;
    if (imagen) {
      const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, imagen, imagen], false);
      const px = pix.getPixels();
      let s = (0x9e3779b9 ^ (i + 1)) >>> 0; // xorshift32: ruido que no se repite
      for (let k = 0; k < px.length; k++) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; px[k] = s & 255; }
      const img = new mupdf.Image(pix);
      recursos.XObject = { Im0: d.addImage(img) };
      img.destroy();
      pix.destroy();
      contenido += "q 450 0 0 450 72 150 cm /Im0 Do Q\n";
    }
    const pagina = d.addPage([0, 0, 595, 842], 0, d.addObject(recursos), contenido);
    d.insertPage(-1, pagina);
  }
  const opciones = clave ? `encrypt=aes-256,user-password=${clave},owner-password=${clave}` : "";
  const buf = d.saveToBuffer(opciones);
  const datos = buf.asUint8Array().slice();
  buf.destroy();
  d.destroy();
  return datos;
}

export function abrir(datos, clave) {
  const d = mupdf.Document.openDocument(datos, "application/pdf").asPDF();
  if (clave && d.needsPassword()) d.authenticatePassword(clave);
  return d;
}

// El texto de cada página.
export function textos(datos, clave) {
  const d = abrir(datos, clave);
  const r = [];
  for (let i = 0; i < d.countPages(); i++) {
    const p = d.loadPage(i);
    const st = p.toStructuredText();
    r.push(st.asText().trim());
    st.destroy();
    p.destroy();
  }
  d.destroy();
  return r;
}

// Un PDF de `n` páginas con un campo de texto completado en cada una ("dni1", "dni2"…), una
// nota en la primera y un link interno en la segunda (para ver que no viaje).
export function pdfConFormulario(n = 2) {
  const d = abrir(pdfDePrueba(n));
  const campos = d.newArray();
  for (let i = 0; i < n; i++) {
    const pag = d.findPage(i);
    const w = d.addObject({ Type: d.newName("Annot"), Subtype: d.newName("Widget"), FT: d.newName("Tx"),
      T: d.newString(`dni${i + 1}`), V: d.newString(`3012345${i}`), Rect: [150, 600, 350, 620], DA: d.newString("/Helv 12 Tf 0 g"), P: pag });
    const anots = d.newArray();
    anots.push(w);
    pag.put("Annots", anots);
    campos.push(w);
  }
  const af = d.addObject({ Fields: campos, NeedAppearances: true });
  d.getTrailer().get("Root").put("AcroForm", af);
  const p0 = d.loadPage(0);
  const nota = p0.createAnnotation("Text");
  nota.setRect([300, 300, 320, 320]);
  nota.setContents("nota de prueba");
  nota.update();
  p0.destroy();
  if (n > 1) {
    const p1 = d.findPage(1);
    const link = d.addObject({ Type: d.newName("Annot"), Subtype: d.newName("Link"), Rect: [72, 80, 200, 100], Dest: [d.findPage(0), d.newName("Fit")], P: p1 });
    p1.get("Annots").push(link);
  }
  const buf = d.saveToBuffer("");
  const datos = buf.asUint8Array().slice();
  buf.destroy();
  d.destroy();
  return datos;
}

// Los campos de un PDF: [página, nombre, valor].
export function campos(datos) {
  const d = abrir(datos);
  const r = [];
  for (let i = 0; i < d.countPages(); i++) {
    const p = d.loadPage(i);
    for (const w of p.getWidgets()) r.push([i, w.getName(), w.getValue()]);
    p.destroy();
  }
  d.destroy();
  return r;
}

// Los tipos de anotación de cada página (sin los campos).
export function anotaciones(datos) {
  const d = abrir(datos);
  const r = [];
  for (let i = 0; i < d.countPages(); i++) {
    const p = d.loadPage(i);
    r.push(p.getAnnotations().map((a) => a.getType()).filter((t) => t !== "Widget"));
    p.destroy();
  }
  d.destroy();
  return r;
}

// Un PDF con una tabla de 3 filas × 3 columnas con bordes (encabezado con fondo) y un párrafo arriba.
export function pdfConTabla() {
  const d = new mupdf.PDFDocument();
  const f = d.addSimpleFont(new mupdf.Font("Helvetica"));
  const xs = [72, 200, 330, 460], ys = [700, 678, 656, 634]; // de arriba hacia abajo (coordenadas PDF)
  const celdas = [["Fecha", "Concepto", "Monto"], ["01/03/2026", "ILT", "1.500,00"], ["02/03/2026", "Kinesiologia", "800,50"]];
  let c = "BT /F1 12 Tf 72 740 Td (Resumen de prestaciones) Tj ET\n";
  c += `0.85 0.9 0.95 rg ${xs[0]} ${ys[1]} ${xs[3] - xs[0]} ${ys[0] - ys[1]} re f 0 g\n`;
  c += "0.7 w\n" + ys.map((y) => `${xs[0]} ${y} m ${xs[3]} ${y} l S`).join("\n") + "\n" + xs.map((x) => `${x} ${ys[0]} m ${x} ${ys[3]} l S`).join("\n") + "\n";
  celdas.forEach((fila, r) => fila.forEach((t, k) => { c += `BT /F1 10 Tf ${xs[k] + 4} ${ys[r] - 15} Td (${t}) Tj ET\n`; }));
  const pagina = d.addPage([0, 0, 595, 842], 0, d.addObject({ Font: { F1: f } }), c);
  d.insertPage(-1, pagina);
  const buf = d.saveToBuffer("");
  const datos = buf.asUint8Array().slice();
  buf.destroy();
  d.destroy();
  return datos;
}
