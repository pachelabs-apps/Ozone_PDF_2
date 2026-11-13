import { copiarPaginas } from "./copiar.js";
import { lineasDePagina, buscarTablas, llenarTablas } from "./tablas.js";

// Herramientas de Ozone PDF que trabajan sobre el documento abierto.
// Todo ocurre en el equipo con MuPDF; nada sale a la red.

// ---------- utilidades ----------
function caja(obj, clave) {
  const v = obj.getInheritable(clave);
  if (!v || !v.isArray() || v.length < 4) return null;
  const n = [0, 1, 2, 3].map((i) => v.get(i).asNumber());
  return [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
}

function rotacion(obj) {
  const r = obj.getInheritable("Rotate");
  return (((r && r.isNumber() ? r.asNumber() : 0) % 360) + 360) % 360;
}

// Asegura que la página tenga su propio diccionario de recursos (no heredado) y lo devuelve.
function recursosPropios(doc, obj) {
  let res = obj.get("Resources");
  if (!res || res.isNull()) {
    const heredado = obj.getInheritable("Resources");
    res = doc.newDictionary();
    if (heredado && !heredado.isNull()) heredado.forEach((v, k) => res.put(k, v));
    obj.put("Resources", res);
  }
  return res.resolve();
}

function subDict(doc, res, clave) {
  let d = res.get(clave);
  if (!d || d.isNull()) {
    d = doc.newDictionary();
    res.put(clave, d);
  }
  return d.resolve();
}

// Agrega dibujo encima del contenido de la página sin alterar lo que ya había.
function dibujarEncima(doc, obj, operaciones) {
  const antes = doc.addStream("q\n", {});
  const despues = doc.addStream("Q\n" + operaciones + "\n", {});
  const c = obj.get("Contents");
  const arr = doc.newArray();
  arr.push(antes);
  if (c && !c.isNull()) {
    const r = c.resolve();
    if (r.isArray()) for (let i = 0; i < r.length; i++) arr.push(r.get(i));
    else arr.push(c);
  }
  arr.push(despues);
  obj.put("Contents", arr);
}

// Pasa un punto de la página tal como se ve (origen abajo a la izquierda) a coordenadas PDF,
// teniendo en cuenta la rotación de la página. Devuelve también la matriz para escribir derecho.
function geometria(obj) {
  const mb = caja(obj, "CropBox") || caja(obj, "MediaBox") || [0, 0, 595, 842];
  const [x0, y0, x1, y1] = mb;
  const r = rotacion(obj);
  const w = x1 - x0, h = y1 - y0;
  const ancho = r % 180 ? h : w, alto = r % 180 ? w : h;
  // matriz que va de "como se ve" a coordenadas PDF
  let m;
  if (r === 90) m = [0, 1, -1, 0, x1, y0];
  else if (r === 180) m = [-1, 0, 0, -1, x1, y1];
  else if (r === 270) m = [0, -1, 1, 0, x0, y1];
  else m = [1, 0, 0, 1, x0, y0];
  return { ancho, alto, m };
}

function num(v) {
  return Math.abs(v) < 1e-6 ? "0" : (+v.toFixed(4)).toString();
}

function latin1(texto) {
  let s = "";
  for (const ch of texto) {
    const c = ch.codePointAt(0);
    const v = c < 256 ? ch : "?";
    s += v === "(" || v === ")" || v === "\\" ? "\\" + v : v;
  }
  return s;
}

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

// "1-3, 5, 8-" → [0,1,2,4,7,...]
export function leerRangos(texto, total) {
  const out = [];
  for (const parte of String(texto).split(/[,;]+/)) {
    const p = parte.trim();
    if (!p) continue;
    const m = p.match(/^(\d*)\s*[-–]\s*(\d*)$/);
    if (m) {
      const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : total;
      if (a < 1 || a > total || b < a || (m[2] && b > total)) return null; // páginas que no existen: se avisa
      for (let k = a; k <= b; k++) out.push(k - 1);
    } else if (/^\d+$/.test(p)) {
      const k = +p;
      if (k < 1 || k > total) return null;
      out.push(k - 1);
    } else return null;
  }
  return out;
}

// un PDF nuevo con esas páginas, con sus anotaciones y campos (ver copiar.js)
export function documentoCon(mupdf, doc, indices) {
  const nuevo = new mupdf.PDFDocument();
  copiarPaginas(mupdf, nuevo, doc, indices);
  return nuevo;
}

// con clave: la copia sale protegida con la misma contraseña que el original
export function aBytes(d, clave) {
  let opciones = "garbage=compact,compress=yes";
  if (clave && !clave.includes(",")) opciones += `,encrypt=aes-256,user-password=${clave},owner-password=${clave}`;
  const b = d.saveToBuffer(opciones);
  const u = b.asUint8Array().slice();
  b.destroy();
  return u;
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

// ---------- comprimir ----------
const NIVELES = {
  liviana: { max: 2000, q: 82 },
  equilibrada: { max: 1500, q: 72 },
  maxima: { max: 1000, q: 58 },
};

function imagenesDe(res, vistas, lista) {
  if (!res || res.isNull()) return;
  const x = res.resolve().get("XObject");
  if (!x || x.isNull()) return;
  x.resolve().forEach((v) => {
    if (!v.isIndirect()) return;
    const n = v.asIndirect();
    if (vistas.has(n)) return;
    vistas.add(n);
    const o = v.resolve();
    const sub = o.get("Subtype");
    if (sub.isName() && sub.asName() === "Image") lista.push(v);
    else if (sub.isName() && sub.asName() === "Form") imagenesDe(o.get("Resources"), vistas, lista);
  });
}

export function comprimir(mupdf, doc, nivel, avance) {
  const cfg = NIVELES[nivel] || NIVELES.equilibrada;
  const vistas = new Set(), lista = [];
  for (let i = 0; i < doc.countPages(); i++) imagenesDe(doc.findPage(i).getInheritable("Resources"), vistas, lista);
  let achicadas = 0;
  // Cada imagen se procesa y se libera enseguida: en un expediente de cientos de hojas escaneadas,
  // guardar las imágenes descomprimidas (más de 10 MB cada una) agotaría la memoria del motor.
  for (const [i, ref] of lista.entries()) {
    avance?.(i + 1, lista.length);
    const liberar = [];
    try {
      const o = ref.resolve();
      if (o.get("ImageMask").isBoolean() && o.get("ImageMask").asBoolean()) continue;
      const w = o.get("Width").asNumber(), h = o.get("Height").asNumber();
      if (w * h < 160 * 160) continue;
      const filtro = o.get("Filter");
      const esJpeg = filtro.isName() && filtro.asName() === "DCTDecode";
      const crudo = ref.readRawStream();
      const largoAntes = crudo.getLength();
      crudo.destroy();
      const k = Math.min(1, cfg.max / Math.max(w, h));
      if (esJpeg && k === 1 && nivel !== "maxima") continue;
      const img = doc.loadImage(ref);
      liberar.push(img);
      let pix = img.toPixmap();
      liberar.push(pix);
      const cs = pix.getColorSpace();
      const gris = cs && cs.isGray();
      if (pix.getAlpha() || !cs || !(cs.isRGB() || cs.isGray())) {
        pix = pix.convertToColorSpace(gris ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB, false);
        liberar.push(pix);
      }
      let nw = w, nh = h;
      if (k < 1) {
        nw = Math.max(1, Math.round(w * k)); nh = Math.max(1, Math.round(h * k));
        pix = pix.warp([[0, 0], [w, 0], [w, h], [0, h]], nw, nh);
        liberar.push(pix);
      }
      const jpeg = pix.asJPEG(cfg.q);
      if (jpeg.length >= largoAntes * 0.95) continue;
      ref.writeRawStream(jpeg);
      o.put("Filter", doc.newName("DCTDecode"));
      o.put("Width", nw);
      o.put("Height", nh);
      o.put("BitsPerComponent", 8);
      o.put("ColorSpace", doc.newName(gris ? "DeviceGray" : "DeviceRGB"));
      o.delete("DecodeParms");
      o.delete("Decode");
      achicadas++;
    } catch { /* imagen que no se pudo recomprimir: queda como estaba */ }
    finally {
      for (const x of liberar) { try { x.destroy(); } catch { /* ya liberada */ } }
    }
  }
  return { imagenes: lista.length, achicadas };
}

// ---------- marca de agua (imagen PNG con transparencia, ya rotada) ----------
export function marcaDeAgua(mupdf, doc, png, escala) {
  const img = new mupdf.Image(png);
  const iw = img.getWidth(), ih = img.getHeight();
  const ref = doc.addImage(img);
  for (let i = 0; i < doc.countPages(); i++) {
    const obj = doc.findPage(i);
    const { ancho, alto, m } = geometria(obj);
    const res = recursosPropios(doc, obj);
    subDict(doc, res, "XObject").put("OzMarca", ref);
    const w = ancho * escala, h = (w * ih) / iw;
    const ajuste = h > alto * escala ? (alto * escala) / h : 1;
    const ww = w * ajuste, hh = h * ajuste;
    const x = (ancho - ww) / 2, y = (alto - hh) / 2;
    dibujarEncima(doc, obj, `q ${m.map(num).join(" ")} cm ${num(ww)} 0 0 ${num(hh)} ${num(x)} ${num(y)} cm /OzMarca Do Q`);
  }
}

// ---------- numerar páginas ----------
export function numerar(mupdf, doc, { posicion, formato, tam, desde }) {
  const fuente = new mupdf.Font("Helvetica");
  const fref = doc.addSimpleFont(fuente, "Latin");
  const total = doc.countPages();
  const margen = 28;
  for (let i = 0; i < total; i++) {
    const obj = doc.findPage(i);
    const { ancho, alto, m } = geometria(obj);
    const n = i + (desde || 1);
    const texto = formato === "de" ? `${n} / ${total + (desde || 1) - 1}` : String(n);
    let w = 0;
    for (const ch of texto) w += fuente.advanceGlyph(fuente.encodeCharacter(ch)) * tam;
    let x = (ancho - w) / 2, y = margen - tam * 0.2;
    if (posicion === "abajo-derecha") x = ancho - margen - w;
    if (posicion === "arriba-derecha") { x = ancho - margen - w; y = alto - margen; }
    if (posicion === "arriba-centro") y = alto - margen;
    const res = recursosPropios(doc, obj);
    subDict(doc, res, "Font").put("OzNum", fref);
    dibujarEncima(doc, obj, `q ${m.map(num).join(" ")} cm BT /OzNum ${num(tam)} Tf 0.25 0.26 0.29 rg ${num(x)} ${num(y)} Td (${latin1(texto)}) Tj ET Q`);
  }
}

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

// ---------- exportar ----------
export function aImagen(mupdf, doc, i, dpi, formato) {
  const k = dpi / 72;
  const pag = doc.loadPage(i);
  const pix = pag.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceRGB, false, true);
  try { return (formato === "png" ? pix.asPNG() : pix.asJPEG(88)).slice(); }
  finally { pix.destroy(); pag.destroy(); }
}

export function aTexto(doc) {
  const partes = [];
  for (let i = 0; i < doc.countPages(); i++) {
    const pg = doc.loadPage(i);
    const st = pg.toStructuredText("preserve-whitespace");
    partes.push(st.asText().trimEnd());
    st.destroy();
    pg.destroy();
  }
  return partes;
}

// ---------- OCR: hacer buscable un PDF escaneado ----------
// Dibuja una página como imagen para leerla. Si la página ya tiene texto, se avisa para no duplicarlo.
export function paginaParaOcr(mupdf, doc, i, dpi) {
  const pag = doc.loadPage(i);
  const st = pag.toStructuredText();
  const conTexto = st.asText().replace(/\s+/g, "").length > 15;
  st.destroy();
  const b = pag.getBounds();
  let k = dpi / 72;
  const lado = Math.max(b[2] - b[0], b[3] - b[1]) * k;
  if (lado > 4500) k *= 4500 / lado; // páginas enormes: se limita para no quedarse sin memoria
  const pix = pag.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceRGB, false, true);
  const png = pix.asPNG().slice();
  pix.destroy();
  return { png, conTexto, dpi: k * 72 };
}

// Pega encima de la página i el texto invisible que armó el OCR (un PDF de una página con solo texto).
// La página se ve igual; el texto queda debajo de la imagen para buscar (Ctrl+F), seleccionar y copiar.
export function agregarCapaTexto(mupdf, doc, i, bytes) {
  const fuente = mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
  try {
    const sobj = fuente.findPage(0);
    const mb = sobj.getInheritable("MediaBox");
    const wt = mb.get(2).asNumber() - mb.get(0).asNumber(), ht = mb.get(3).asNumber() - mb.get(1).asNumber();
    const c = sobj.get("Contents"); // ojo: un stream se lee desde la referencia, no desde el objeto resuelto
    const trozos = [];
    const lista = c.resolve();
    if (lista.isArray()) for (let k = 0; k < lista.length; k++) trozos.push(lista.get(k).readStream().asUint8Array().slice());
    else trozos.push(c.readStream().asUint8Array().slice());
    const total = trozos.reduce((s, t) => s + t.length + 1, 0);
    const contenido = new Uint8Array(total);
    let o = 0;
    for (const t of trozos) { contenido.set(t, o); o += t.length; contenido[o++] = 10; }
    const injerto = doc.newGraftMap();
    const recursos = injerto.graftObject(sobj.getInheritable("Resources"));
    const caja = doc.newArray();
    [0, 0, wt, ht].forEach((v) => caja.push(v));
    const forma = doc.addStream(contenido, { Type: doc.newName("XObject"), Subtype: doc.newName("Form"), BBox: caja, Resources: recursos });
    const obj = doc.findPage(i);
    const { ancho, alto, m } = geometria(obj);
    const nombre = `OzOcr${i}`;
    subDict(doc, recursosPropios(doc, obj), "XObject").put(nombre, forma);
    dibujarEncima(doc, obj, `q ${m.map(num).join(" ")} cm ${num(ancho / wt)} 0 0 ${num(alto / ht)} 0 0 cm /${nombre} Do Q`);
  } finally {
    fuente.destroy();
  }
}

// ---------- PDF → Word: texto con formato e imágenes de cada página ----------
// Devuelve lo que necesita armarDocx (src/word.ts): bloques de texto con líneas y corridas
// (negrita, cursiva, tamaño, color, fuente) e imágenes en PNG, con su posición en la página.
const NOMBRES_FUENTE = [
  [/helvetica|arial|nimbussans|liberationsans/i, "Arial"],
  [/times|nimbusroman|liberationserif/i, "Times New Roman"],
  [/courier|nimbusmono|liberationmono/i, "Courier New"],
];
function fuenteWord(nombre) {
  let n = String(nombre || "").replace(/^[A-Z]{6}\+/, "");
  for (const [re, w] of NOMBRES_FUENTE) if (re.test(n)) return w;
  n = n.replace(/[-,](Bold|Italic|Oblique|BoldItalic|BoldOblique|Regular|Roman|Book|Medium|Semibold|SemiBold|Light|Black|Heavy|MT|PS).*$/i, "")
       .replace(/(PSMT|MT|PS)$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return n || "Calibri";
}
const hex2 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
function colorHex(c) {
  if (!c || !c.length) return "000000";
  if (c.length === 1) return hex2(c[0]).repeat(3);
  if (c.length === 4) { const k = c[3]; return [c[0], c[1], c[2]].map((x) => hex2((1 - x) * (1 - k))).join(""); }
  return hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
}

export function aWord(mupdf, doc) {
  const paginas = [];
  for (let i = 0; i < doc.countPages(); i++) {
    const pg = doc.loadPage(i);
    const b = pg.getBounds();
    const st = pg.toStructuredText("preserve-images,preserve-whitespace");
    const bloques = [];
    let bloque = null, linea = null;
    st.walk({
      onImageBlock(bbox, _m, imagen) {
        const w = bbox[2] - bbox[0], h = bbox[3] - bbox[1];
        if (w < 4 || h < 4) return;
        try {
          let px = imagen.toPixmap();
          const cs = px.getColorSpace();
          if (cs && !cs.isRGB() && !cs.isGray()) { const r = px.convertToColorSpace(mupdf.ColorSpace.DeviceRGB); px.destroy(); px = r; }
          bloques.push({ tipo: "i", x0: bbox[0] - b[0], y0: bbox[1] - b[1], x1: bbox[2] - b[0], y1: bbox[3] - b[1], png: px.asPNG(), w: px.getWidth(), h: px.getHeight() });
          px.destroy();
        } catch { /* imagen que no se puede convertir: se saltea */ }
      },
      beginTextBlock(bbox) { bloque = { tipo: "t", x0: bbox[0] - b[0], y0: bbox[1] - b[1], x1: bbox[2] - b[0], y1: bbox[3] - b[1], lineas: [] }; },
      beginLine(bbox) { linea = { x0: bbox[0] - b[0], y0: bbox[1] - b[1], x1: bbox[2] - b[0], y1: bbox[3] - b[1], corridas: [] }; },
      onChar(c, _o, font, size, q, color) {
        if (!linea) return;
        const qx0 = Math.min(q[0], q[4]) - b[0], qx1 = Math.max(q[2], q[6]) - b[0];
        const nombre = font.getName();
        const negrita = font.isBold() || /bold|black|heavy|semibold|demi/i.test(nombre);
        const cursiva = font.isItalic() || /italic|oblique/i.test(nombre);
        const tam = Math.round(size * 2) / 2, col = colorHex(color), fuente = fuenteWord(nombre);
        const u = linea.corridas[linea.corridas.length - 1];
        // un hueco grande dentro del renglón corta la corrida: ahí suele ir texto de otro bloque
        const hueco = u && qx0 - u.x1 > size * 0.9;
        // xs: dónde empieza cada letra (para repartir el texto en las celdas de una tabla)
        if (u && !hueco && u.b === negrita && u.i === cursiva && u.tam === tam && u.color === col && u.fuente === fuente) { u.t += c; u.x1 = Math.max(u.x1, qx1); u.xs.push(qx0); }
        else linea.corridas.push({ t: c, b: negrita, i: cursiva, tam, color: col, fuente, x0: qx0, x1: qx1, xs: [qx0] });
      },
      endLine() { if (linea && bloque && linea.corridas.some((x) => x.t.trim())) bloque.lineas.push(linea); linea = null; },
      endTextBlock() { if (bloque && bloque.lineas.length) bloques.push(bloque); bloque = null; },
    });
    st.destroy();
    // tablas con bordes: se arman con las líneas que dibuja la página (ver tablas.js)
    let conTablas = bloques;
    try { conTablas = llenarTablas(bloques, buscarTablas(lineasDePagina(mupdf, pg, b[0], b[1]))); } catch { /* sin tablas */ }
    pg.destroy();
    for (const bl of conTablas) {
      const lineas = bl.tipo === "t" ? bl.lineas : bl.tipo === "tabla" ? bl.celdas.flat().flatMap((c) => c.lineas) : [];
      for (const l of lineas) for (const c of l.corridas) delete c.xs;
    }
    paginas.push({ w: b[2] - b[0], h: b[3] - b[1], bloques: conTablas });
  }
  return paginas;
}

// ---------- Word → PDF: arma las páginas a partir del HTML (una parte por cada salto de página) ----------
export function htmlAPdf(mupdf, partes, hoja) {
  const [W, Hh] = hoja === "carta" ? [612, 792] : [595.28, 841.89];
  const buf = new mupdf.Buffer();
  const w = new mupdf.DocumentWriter(buf, "pdf", "");
  let total = 0;
  for (const html of partes) {
    const d = mupdf.Document.openDocument(new TextEncoder().encode(html), "text/html");
    d.layout(W, Hh, 11);
    for (let i = 0; i < d.countPages(); i++) {
      const pg = d.loadPage(i);
      const dev = w.beginPage([0, 0, W, Hh]);
      pg.run(dev, mupdf.Matrix.identity);
      w.endPage();
      pg.destroy();
      total++;
    }
    d.destroy();
  }
  w.close();
  const datos = buf.asUint8Array().slice();
  buf.destroy();
  return { datos, paginas: total };
}
