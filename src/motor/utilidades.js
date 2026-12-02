// Utilidades internas del motor: cajas y rotación de página, recursos propios de una página,
// dibujar encima del contenido, y números y textos en el formato de PDF.

export function caja(obj, clave) {
  const v = obj.getInheritable(clave);
  if (!v || !v.isArray() || v.length < 4) return null;
  const n = [0, 1, 2, 3].map((i) => v.get(i).asNumber());
  return [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
}

export function rotacion(obj) {
  const r = obj.getInheritable("Rotate");
  return (((r && r.isNumber() ? r.asNumber() : 0) % 360) + 360) % 360;
}

// Asegura que la página tenga su propio diccionario de recursos (no heredado) y lo devuelve.
export function recursosPropios(doc, obj) {
  let res = obj.get("Resources");
  if (!res || res.isNull()) {
    const heredado = obj.getInheritable("Resources");
    res = doc.newDictionary();
    if (heredado && !heredado.isNull()) heredado.forEach((v, k) => res.put(k, v));
    obj.put("Resources", res);
  }
  return res.resolve();
}

export function subDict(doc, res, clave) {
  let d = res.get(clave);
  if (!d || d.isNull()) {
    d = doc.newDictionary();
    res.put(clave, d);
  }
  return d.resolve();
}

// Agrega dibujo encima del contenido de la página sin alterar lo que ya había.
export function dibujarEncima(doc, obj, operaciones) {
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
export function geometria(obj) {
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

export function num(v) {
  return Math.abs(v) < 1e-6 ? "0" : (+v.toFixed(4)).toString();
}

export function latin1(texto) {
  let s = "";
  for (const ch of texto) {
    const c = ch.codePointAt(0);
    const v = c < 256 ? ch : "?";
    s += v === "(" || v === ")" || v === "\\" ? "\\" + v : v;
  }
  return s;
}
