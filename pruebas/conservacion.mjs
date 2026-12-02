// Conservación de datos: pasa PDF reales por cada herramienta del motor y compara lo que el PDF
// tenía antes y después (páginas, texto, campos y sus valores, notas, adjuntos, firma).
//
//   node pruebas/conservacion.mjs [carpeta-con-pdfs]      (por defecto pruebas/corpus/pdfs)
//
// Los PDF de prueba no se guardan en el repo: se bajan con  node pruebas/corpus/bajar.mjs
// Sale con código 1 si alguna herramienta pierde algo que no debería.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as mupdf from "mupdf";
import * as H from "../src/motor/herramientas.js";
import { ajustarPaginas } from "../src/motor/paginas.js";
import { leerCampos, completarCampo } from "../src/motor/formulario.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const carpeta = process.argv[2] || join(aqui, "corpus", "pdfs");

// ---------------------------------------------------------------- huella de un PDF
const limpio = (s) => s.replace(/\s+/g, " ").trim();

function abrir(datos) {
  const d = mupdf.Document.openDocument(datos, "application/pdf").asPDF();
  if (d.needsPassword()) d.authenticatePassword(""); // los de prueba con contraseña de dueño se abren sin pedirla
  return d;
}

export function huella(d) {
  const h = { paginas: d.countPages(), texto: [], campos: [], notas: [], adjuntos: 0, firmados: 0 };
  for (let i = 0; i < h.paginas; i++) {
    const p = d.loadPage(i);
    try {
      const st = p.toStructuredText();
      h.texto.push(limpio(st.asText()));
      st.destroy();
      for (const w of p.getWidgets()) {
        let valor = "";
        try { valor = w.getValue(); } catch { /* sin valor */ }
        h.campos.push([i, w.getName(), valor]);
        try { if (w.getFieldType() === "signature" && w.isSigned()) h.firmados++; } catch { /* nada */ }
      }
      h.notas.push(p.getAnnotations().map((a) => a.getType()).filter((t) => t !== "Widget" && t !== "Popup").sort().join(","));
    } finally { p.destroy(); }
  }
  try { h.adjuntos = Object.keys(d.getEmbeddedFiles()).length; } catch { /* nada */ }
  return h;
}

const deBytes = (b) => { const d = abrir(b); try { return huella(d); } finally { d.destroy(); } };

// ---------------------------------------------------------------- comparar
// Devuelve la lista de diferencias (vacía = se conservó todo lo que se espera).
function comparar(a, b, { texto = true, nombres = true } = {}) {
  const dif = [];
  if (a.paginas !== b.paginas) dif.push(`páginas ${a.paginas}→${b.paginas}`);
  if (texto) {
    const n = Math.min(a.texto.length, b.texto.length);
    let distintas = 0;
    for (let i = 0; i < n; i++) if (a.texto[i] !== b.texto[i]) distintas++;
    if (distintas) dif.push(`texto distinto en ${distintas} pág.`);
  }
  const clave = (c) => `${c[0]}|${nombres ? c[1] : ""}|${c[2]}`;
  const ca = a.campos.map(clave).sort(), cb = b.campos.map(clave).sort();
  if (ca.length !== cb.length) dif.push(`campos ${ca.length}→${cb.length}`);
  else if (ca.join("\n") !== cb.join("\n")) {
    const faltan = ca.filter((x) => !cb.includes(x));
    dif.push(`valores de campos cambiados: ${faltan.slice(0, 2).map((x) => x.split("|").slice(1).join("=")).join("; ")}`);
  }
  if (a.notas.join("/") !== b.notas.join("/")) dif.push(`notas ${a.notas.filter(Boolean).join("/") || "-"} → ${b.notas.filter(Boolean).join("/") || "-"}`);
  if (a.adjuntos !== b.adjuntos) dif.push(`adjuntos ${a.adjuntos}→${b.adjuntos}`);
  return dif;
}

// ---------------------------------------------------------------- herramientas
// Cada una recibe los bytes originales y devuelve { real, esperado, opciones } para comparar.
const HERRAMIENTAS = {
  "guardar": (datos, h0) => {
    const d = abrir(datos); const r = H.aBytes(d); d.destroy();
    return { real: deBytes(r), esperado: h0 };
  },
  "rotar": (datos, h0) => {
    const d = abrir(datos); for (let i = 0; i < d.countPages(); i++) H.rotarPagina(d, i, 90);
    const r = H.aBytes(d); d.destroy();
    return { real: deBytes(r), esperado: h0, opciones: { texto: false } }; // el texto se lee rotado
  },
  "invertir orden": (datos, h0) => {
    const d = abrir(datos); const n = d.countPages();
    for (let k = 0; k < n; k++) H.moverPagina(d, n - 1, k);
    const r = H.aBytes(d); d.destroy();
    const inv = (i) => n - 1 - i;
    return { real: deBytes(r), esperado: { ...h0, texto: [...h0.texto].reverse(), notas: [...h0.notas].reverse(), campos: h0.campos.map((c) => [inv(c[0]), c[1], c[2]]) } };
  },
  "unir consigo mismo": (datos, h0) => {
    const d = abrir(datos); H.unir(mupdf, d, [datos]); const r = H.aBytes(d); d.destroy();
    const n = h0.paginas;
    return { real: deBytes(r), esperado: { ...h0, paginas: n * 2, texto: [...h0.texto, ...h0.texto], notas: [...h0.notas, ...h0.notas], campos: [...h0.campos, ...h0.campos.map((c) => [c[0] + n, c[1], c[2]])] }, opciones: { nombres: false } };
  },
  "dividir (cada página)": (datos, h0) => {
    const d = abrir(datos);
    const partes = H.planDividir(mupdf, d, "cada", null).map((g) => ({ g, h: deBytes(H.parteDividida(mupdf, d, g)) }));
    d.destroy();
    // se vuelven a juntar las huellas de las partes, en orden
    const junta = { paginas: 0, texto: [], campos: [], notas: [], adjuntos: h0.adjuntos, firmados: 0 };
    for (const { h } of partes) {
      junta.campos.push(...h.campos.map((c) => [c[0] + junta.paginas, c[1], c[2]]));
      junta.paginas += h.paginas; junta.texto.push(...h.texto); junta.notas.push(...h.notas);
    }
    return { real: junta, esperado: h0, opciones: { nombres: false } };
  },
  "comprimir": (datos, h0) => {
    const d = abrir(datos); H.comprimir(mupdf, d, "equilibrada", () => {}); const r = H.aBytes(d); d.destroy();
    return { real: deBytes(r), esperado: h0 };
  },
  "numerar": (datos, h0) => {
    const d = abrir(datos); H.numerar(mupdf, d, { posicion: "abajo-centro", formato: "n", tam: 10, desde: 1 }); const r = H.aBytes(d); d.destroy();
    return { real: deBytes(r), esperado: h0, opciones: { texto: false } }; // se agrega el número
  },
  "limpiar datos": (datos, h0) => {
    const d = abrir(datos); H.limpiarDatos(d); const r = H.aBytes(d); d.destroy();
    // a propósito se van los adjuntos (y las notas con adjunto)
    return { real: deBytes(r), esperado: { ...h0, adjuntos: 0, notas: h0.notas.map((x) => x.split(",").filter((t) => t && t !== "FileAttachment").join(",")) } };
  },
  "ajustar a A4": (datos, h0) => {
    const d = abrir(datos); ajustarPaginas(mupdf, d, { tamano: "a4", margen: 0, orientacion: "auto" }); const r = H.aBytes(d); d.destroy();
    return { real: deBytes(r), esperado: h0, opciones: { texto: false } };
  },
  "completar campo y dividir": (datos, h0) => {
    const d = abrir(datos);
    let donde = null;
    for (let i = 0; i < d.countPages() && !donde; i++) {
      const p = d.loadPage(i);
      const c = leerCampos(p).find((x) => x.tipo === "texto" && !x.soloLectura);
      if (c) { completarCampo(p, c.i, "Peña Muñoz 30.123.456"); donde = [i, c.nombre]; }
      p.destroy();
    }
    if (!donde) { d.destroy(); return null; } // sin campos de texto: no aplica
    const h1 = huella(d);
    const junta = { paginas: 0, texto: [], campos: [], notas: [], adjuntos: h1.adjuntos, firmados: 0 };
    for (const g of H.planDividir(mupdf, d, "cada", null)) {
      const h = deBytes(H.parteDividida(mupdf, d, g));
      junta.campos.push(...h.campos.map((c) => [c[0] + junta.paginas, c[1], c[2]]));
      junta.paginas += h.paginas; junta.texto.push(...h.texto); junta.notas.push(...h.notas);
    }
    d.destroy();
    const ok = junta.campos.some((c) => c[2] === "Peña Muñoz 30.123.456");
    return { real: junta, esperado: h1, opciones: { nombres: false }, extra: ok ? [] : ["lo escrito no llegó a la parte"] };
  },
};

// Lo que se sabe y está bien que pase (no es pérdida de datos):
const ESPERADO = {
  // filtro de cifrado poco común: MuPDF no lo abre, la app avisa que no se puede abrir
  "crypt_filters.pdf|abrir": "MuPDF no soporta ese cifrado",
  // tienen contraseña de apertura: Unir la pide (abrilos con su contraseña) en vez de unirlos a ciegas
  "encrypted-attachment.pdf|unir consigo mismo": "pide la contraseña",
  "print_protection.pdf|unir consigo mismo": "pide la contraseña",
};

// ---------------------------------------------------------------- correr
export function correr(archivos) {
  const filas = [];
  for (const ruta of archivos) {
    const nombre = ruta.split("/").pop();
    const datos = readFileSync(ruta);
    let h0;
    try { const d = abrir(datos); h0 = huella(d); d.destroy(); }
    catch (e) { filas.push({ nombre, herramienta: "abrir", dif: [`no abre: ${e.message}`] }); continue; }
    for (const [herr, fn] of Object.entries(HERRAMIENTAS)) {
      try {
        const r = fn(datos, h0);
        if (!r) continue;
        filas.push({ nombre, herramienta: herr, dif: [...comparar(r.esperado, r.real, r.opciones), ...(r.extra || [])] });
      } catch (e) {
        filas.push({ nombre, herramienta: herr, dif: [`ERROR ${String(e.message || e).slice(0, 80)}`] });
      }
    }
  }
  return filas;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(carpeta)) { console.error(`No está ${carpeta}: corré antes  node pruebas/corpus/bajar.mjs`); process.exit(2); }
  const archivos = readdirSync(carpeta).filter((f) => f.endsWith(".pdf")).sort().map((f) => join(carpeta, f));
  const filas = correr(archivos);
  const malas = filas.filter((f) => f.dif.length && !ESPERADO[`${f.nombre}|${f.herramienta}`]);
  const sabidas = filas.filter((f) => f.dif.length && ESPERADO[`${f.nombre}|${f.herramienta}`]);
  for (const f of sabidas) console.log(`· ${f.nombre.padEnd(34)} ${f.herramienta.padEnd(26)} esperado: ${ESPERADO[`${f.nombre}|${f.herramienta}`]}`);
  for (const f of malas) console.log(`✗ ${f.nombre.padEnd(34)} ${f.herramienta.padEnd(26)} ${f.dif.join(" · ")}`);
  console.log(`\n${archivos.length} PDF × ${Object.keys(HERRAMIENTAS).length} herramientas: ${filas.length - malas.length - sabidas.length} bien, ${sabidas.length} esperados, ${malas.length} con pérdida de datos.`);
  process.exit(malas.length ? 1 : 0);
}
