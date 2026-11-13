// Copiar páginas de un PDF a otro sin perder lo que está encima de la página.
//
// graftPage de MuPDF copia el contenido de la página (texto, imágenes, dibujos) pero NO sus
// anotaciones (/Annots): resaltados, notas, sellos, firmas dibujadas y los campos de formulario
// con lo que ya se escribió en ellos. Además, los campos viven también en el /AcroForm del
// documento. Acá se copian las dos cosas, solo para las páginas que se llevan, así funciona igual
// con un expediente de cientos de MB (no hace falta copiar el PDF entero).
//
// Lo que no se copia, a propósito:
// - Popup (la ventanita de una nota): los visores la vuelven a crear.
// - IRT (respuesta a otra nota): apuntaría a una nota que quizás no viaja.
// - Links internos (a otra página): esa página puede no estar en el PDF nuevo. Los links a sitios web sí.

// Valores de un campo que se heredan del padre (PDF 1.7, 12.7.3.1).
const HEREDABLES = ["FT", "Ff", "V", "DV", "DA", "Q", "Opt", "MaxLen", "TU"];

function nombre(o) {
  try { return o.isName() ? o.asName() : ""; } catch { return ""; }
}

function nuevoAcroForm(destino, mapa, origen) {
  const raiz = destino.getTrailer().get("Root");
  let af = raiz.get("AcroForm");
  if (!af.isDictionary()) {
    af = destino.addObject(destino.newDictionary());
    raiz.put("AcroForm", af);
  }
  if (!af.get("Fields").isArray()) af.put("Fields", destino.newArray());
  // apariencia por defecto de los campos (letra y tamaño) y sus recursos, si el destino no tiene
  const afo = origen.getTrailer().get("Root").get("AcroForm");
  if (afo.isDictionary()) {
    for (const k of ["DA", "DR", "Q"]) {
      if (!af.get(k).isNull()) continue;
      const v = afo.get(k);
      if (!v.isNull()) af.put(k, mapa.graftObject(v));
    }
    const na = afo.get("NeedAppearances");
    if (na.isBoolean() && na.asBoolean()) af.put("NeedAppearances", true);
  }
  return af;
}

// Nombres de los campos que ya hay en el destino: al unir dos veces el mismo formulario, los del
// segundo se renombran (nombre_2) para que no queden atados y escribir en uno no cambie el otro.
function nombresUsados(af) {
  const usados = new Set();
  const campos = af.get("Fields");
  for (let i = 0; i < campos.length; i++) {
    const t = campos.get(i).get("T");
    if (t.isString()) usados.add(t.asString());
  }
  return usados;
}

function nombreLibre(usados, n) {
  if (!usados.has(n)) { usados.add(n); return n; }
  for (let k = 2; ; k++) if (!usados.has(`${n}_${k}`)) { usados.add(`${n}_${k}`); return `${n}_${k}`; }
}

// Nombre completo de un campo: los T de sus padres unidos con "_" (el punto no se puede usar en T).
function nombreCompleto(campo) {
  const partes = [];
  for (let o = campo, n = 0; o.isDictionary() && n < 32; o = o.get("Parent"), n++) {
    const t = o.get("T");
    if (t.isString()) partes.unshift(t.asString());
  }
  return partes.join("_") || "campo";
}

// Copia una anotación (sin P, Parent, Popup ni IRT, que apuntan al PDF de origen).
function copiarDiccionario(destino, mapa, a) {
  const d = destino.newDictionary();
  a.forEach((v, k) => {
    if (k === "P" || k === "Parent" || k === "Popup" || k === "IRT" || k === "Kids") return;
    d.put(k, mapa.graftObject(v));
  });
  return d;
}

/**
 * Copia las páginas `indices` de `origen` al final de `destino` (o desde `donde`), con sus
 * anotaciones y campos de formulario.
 */
export function copiarPaginas(mupdf, destino, origen, indices, donde = -1) {
  const mapa = destino.newGraftMap();
  let af = null, usados = null;
  const padres = new Map(); // campo padre del origen (por número de objeto) → padre nuevo
  indices.forEach((i, k) => {
    const pos = donde < 0 ? -1 : donde + k;
    mapa.graftPage(pos, origen, i);
    const anots = origen.findPage(i).get("Annots");
    if (!anots.isArray() || !anots.length) return;
    const pagina = destino.findPage(pos < 0 ? destino.countPages() - 1 : pos);
    const nuevas = destino.newArray();
    for (let j = 0; j < anots.length; j++) {
      const a = anots.get(j);
      if (!a.isDictionary()) continue;
      const tipo = nombre(a.get("Subtype"));
      if (tipo === "Popup") continue;
      if (tipo === "Link") {
        const acc = a.get("A");
        const externo = acc.isDictionary() && nombre(acc.get("S")) === "URI";
        if (!externo) continue;
      }
      const d = copiarDiccionario(destino, mapa, a);
      d.put("P", pagina);
      const nueva = destino.addObject(d);
      if (tipo === "Widget") {
        if (!af) { af = nuevoAcroForm(destino, mapa, origen); usados = nombresUsados(af); }
        const padre = a.get("Parent");
        if (padre.isDictionary() && a.get("T").isString()) {
          // el widget es un campo con nombre propio dentro de un grupo (persona.nombre): pasa a ser
          // un campo suelto llamado "persona_nombre", con lo que heredaba del grupo
          for (const h of HEREDABLES) {
            if (!nueva.get(h).isNull()) continue;
            const v = a.getInheritable(h);
            if (!v.isNull()) nueva.put(h, mapa.graftObject(v));
          }
          nueva.put("T", destino.newString(nombreLibre(usados, nombreCompleto(a))));
          af.get("Fields").push(nueva);
        } else if (padre.isDictionary()) {
          // varios widgets de un mismo campo (botones de radio, o un campo repetido): comparten un padre
          const clave = padre.isIndirect() ? padre.asIndirect() : -1;
          let np = clave >= 0 ? padres.get(clave) : undefined;
          if (!np) {
            const p = destino.newDictionary();
            p.put("T", destino.newString(nombreLibre(usados, nombreCompleto(padre))));
            for (const h of HEREDABLES) {
              const v = padre.getInheritable(h);
              if (!v.isNull()) p.put(h, mapa.graftObject(v));
            }
            p.put("Kids", destino.newArray());
            np = destino.addObject(p);
            af.get("Fields").push(np);
            if (clave >= 0) padres.set(clave, np);
          }
          nueva.put("Parent", np);
          np.get("Kids").push(nueva);
          // lo heredable que el widget tenía propio ya vino copiado; el nombre queda en el padre
          nueva.delete("T");
        } else {
          const t = a.get("T");
          nueva.put("T", destino.newString(nombreLibre(usados, t.isString() ? t.asString() : "campo")));
          af.get("Fields").push(nueva);
        }
      }
      nuevas.push(nueva);
    }
    if (nuevas.length) pagina.put("Annots", nuevas);
  });
}
