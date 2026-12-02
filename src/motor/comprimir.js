// Comprimir: recomprime las fotos grandes del PDF, una por vez (para no agotar la memoria).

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
