// Lo que se dibuja encima de cada página: marca de agua y números de página.
import { dibujarEncima, geometria, latin1, num, recursosPropios, subDict } from "./utilidades.js";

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
