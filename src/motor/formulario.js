// Campos de formulario (los PDF que se completan escribiendo): leerlos y completarlos.
// Trabaja sobre una página de MuPDF ya cargada; no sabe nada de la pantalla.

const TIPOS = {
  text: "texto", checkbox: "casilla", radiobutton: "radio",
  combobox: "combo", listbox: "lista", signature: "firma", button: "boton",
};

function marcado(w) {
  // en casillas y radios, el estado de cada botón está en su /AS ("Off" = sin marcar)
  try {
    const as = w.getObject().get("AS");
    return as.isName() && as.asName() !== "Off";
  } catch {
    return false;
  }
}

/** Los campos de la página, en el orden en que MuPDF los devuelve (el índice los identifica). */
export function leerCampos(pagina) {
  return pagina.getWidgets().map((w, i) => {
    const tipo = TIPOS[w.getFieldType()] ?? "otro";
    let r;
    try { r = w.getBounds(); } catch { r = w.getRect(); }
    const c = { i, tipo, nombre: w.getName(), r, valor: w.getValue(), soloLectura: w.isReadOnly() };
    if (tipo === "texto") {
      c.multilinea = w.isMultiline();
      c.clave = w.isPassword();
      c.max = w.getMaxLen() || 0;
    }
    if (tipo === "combo" || tipo === "lista") c.opciones = w.getOptions();
    if (tipo === "casilla" || tipo === "radio") c.marcado = marcado(w);
    return c;
  });
}

function widget(pagina, i) {
  const w = pagina.getWidgets()[i];
  if (!w) throw new Error("NO_CAMPO");
  if (w.isReadOnly()) throw new Error("SOLO_LECTURA");
  return w;
}

// Muchos formularios dejan la letra en tamaño automático ("/Helv 0 Tf"). MuPDF la agranda hasta
// llenar el alto del campo, y en textos cortos la tilde de la Ñ mayúscula (o la de Á, É…) queda
// recortada arriba. En esos campos de una línea se fija un tamaño con margen, como hace Acrobat,
// y se achica si el texto no entra a lo ancho.
function tamanoConMargen(w, texto) {
  if (w.isMultiline() || w.isComb()) return;
  const o = w.getObject();
  const da = o.getInheritable("DA");
  const actual = da.isString() ? da.asString() : "";
  const m = actual.match(/(\/[^\s/]+)\s+([\d.]+)\s+Tf/);
  if (m && Number(m[2]) > 0) return; // el formulario eligió un tamaño: se respeta
  const r = w.getRect();
  const ancho = Math.abs(r[2] - r[0]) - 4, alto = Math.abs(r[3] - r[1]);
  let tam = Math.max(6, Math.min(14, (alto - 4) * 0.72));
  const largo = [...String(texto)].length;
  if (largo) tam = Math.max(6, Math.min(tam, ancho / (largo * 0.56)));
  tam = Math.round(tam * 10) / 10;
  const fuente = m ? m[1] : "/Helv";
  const nuevo = m ? actual.replace(m[0], `${fuente} ${tam} Tf`) : `${fuente} ${tam} Tf 0 g`;
  o.put("DA", w._doc.newString(nuevo)); // un texto de PDF, no un nombre
}

/** Escribe el valor de un campo de texto o elige una opción de una lista. Devuelve el valor anterior. */
export function completarCampo(pagina, i, valor) {
  const w = widget(pagina, i);
  const previo = w.getValue();
  const tipo = TIPOS[w.getFieldType()];
  if (tipo === "texto") { tamanoConMargen(w, valor); w.setTextValue(String(valor)); }
  else if (tipo === "combo" || tipo === "lista") w.setChoiceValue(String(valor));
  else throw new Error("NO_CAMPO");
  w.update();
  pagina.update();
  return previo;
}

/**
 * Marca o desmarca una casilla, o elige un botón de radio. Devuelve el índice que hay que volver
 * a tocar para deshacerlo: la misma casilla, o el radio del grupo que estaba elegido antes.
 */
export function alternarCampo(pagina, i) {
  const ws = pagina.getWidgets();
  const w = widget(pagina, i);
  const tipo = TIPOS[w.getFieldType()];
  if (tipo !== "casilla" && tipo !== "radio") throw new Error("NO_CAMPO");
  let deshacer = i;
  if (tipo === "radio") {
    const antes = ws.findIndex((x, k) => k !== i && x.getName() === w.getName() && marcado(x));
    if (antes >= 0) deshacer = antes;
  }
  w.toggle();
  w.update();
  pagina.update();
  return deshacer;
}
