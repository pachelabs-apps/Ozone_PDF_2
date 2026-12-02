// Pruebas del motor PDF (las mismas funciones que usa la app, sin pantalla ni navegador).
//   npm run probar:motor
import { test } from "node:test";
import assert from "node:assert/strict";
import * as H from "../src/motor/herramientas.js";
import { ajustarPaginas } from "../src/motor/paginas.js";
import { mupdf, pdfDePrueba, abrir, textos } from "./ayuda.mjs";

test("leerRangos: rangos válidos, abiertos y páginas que no existen", () => {
  assert.deepEqual(H.leerRangos("1-3, 5", 10), [0, 1, 2, 4]);
  assert.deepEqual(H.leerRangos("8-", 10), [7, 8, 9]);
  assert.deepEqual(H.leerRangos("-2", 10), [0, 1]);
  assert.deepEqual(H.leerRangos("", 10), []);
  assert.equal(H.leerRangos("11", 10), null);
  assert.equal(H.leerRangos("3-1", 10), null);
  assert.equal(H.leerRangos("abc", 10), null);
  assert.equal(H.leerRangos("0", 10), null);
});

test("unir: suma las páginas y rechaza PDFs con contraseña", () => {
  const d = abrir(pdfDePrueba(2));
  H.unir(mupdf, d, [pdfDePrueba(3)]);
  assert.equal(d.countPages(), 5);
  assert.throws(() => H.unir(mupdf, d, [pdfDePrueba(1, { clave: "abc" })]), /CON_CLAVE/);
  d.destroy();
});

test("dividir por rangos, cada página y por tamaño", () => {
  const datos = pdfDePrueba(6, { imagen: 300 });
  const d = abrir(datos);
  assert.deepEqual(H.planDividir(mupdf, d, "rangos", "1-2; 5"), [[0, 1], [4]]);
  assert.equal(H.planDividir(mupdf, d, "cada", null).length, 6);
  assert.throws(() => H.planDividir(mupdf, d, "rangos", "9"), /RANGO/);

  const max = 600 * 1024;
  const grupos = H.planDividir(mupdf, d, "tamano", max);
  assert.ok(grupos.length > 1, "con un máximo chico tiene que dar varias partes");
  assert.deepEqual(grupos.flat(), [0, 1, 2, 3, 4, 5], "ninguna página se pierde ni se repite");
  for (const g of grupos) {
    const parte = H.parteDividida(mupdf, d, g);
    assert.ok(parte.length <= max, `parte de ${parte.length} bytes pasa el máximo`);
    assert.deepEqual(textos(parte).map((t) => t.split("\n")[0]), g.map((i) => `Pagina ${i + 1}`));
  }
  d.destroy();
});

test("parteDividida con contraseña sale protegida", () => {
  const d = abrir(pdfDePrueba(3));
  const parte = H.parteDividida(mupdf, d, [1], "clave1");
  const p = mupdf.Document.openDocument(parte, "application/pdf");
  assert.ok(p.needsPassword());
  assert.ok(p.authenticatePassword("clave1"));
  p.destroy();
  d.destroy();
});

test("comprimir: achica las fotos, conserva el texto y avisa el avance", () => {
  const datos = pdfDePrueba(3, { imagen: 2400 });
  const d = abrir(datos);
  const avances = [];
  const r = H.comprimir(mupdf, d, "equilibrada", (i, n) => avances.push([i, n]));
  assert.equal(r.imagenes, 3);
  assert.ok(r.achicadas >= 1);
  assert.deepEqual(avances.at(-1), [3, 3]);
  const salida = H.aBytes(d);
  assert.ok(salida.length < datos.length / 2, `${salida.length} no es menos de la mitad de ${datos.length}`);
  assert.equal(textos(salida)[2].split("\n")[0], "Pagina 3");
  d.destroy();
});

test("rotar, mover y borrar páginas", () => {
  const d = abrir(pdfDePrueba(4));
  H.rotarPagina(d, 0, 90);
  assert.equal(d.findPage(0).get("Rotate").asNumber(), 90);
  H.moverPagina(d, 3, 0);
  H.borrarPaginas(d, [1]);
  const t = textos(H.aBytes(d)).map((x) => x.split("\n")[0]);
  assert.deepEqual(t, ["Pagina 4", "Pagina 2", "Pagina 3"]);
  d.destroy();
});

test("aTexto y aImagen", () => {
  const d = abrir(pdfDePrueba(2));
  assert.match(H.aTexto(d)[1], /Pagina 2/);
  const png = H.aImagen(mupdf, d, 0, 72, "png");
  assert.deepEqual([...png.slice(1, 4)], [0x50, 0x4e, 0x47]); // "PNG"
  const jpg = H.aImagen(mupdf, d, 0, 72, "jpg");
  assert.deepEqual([...jpg.slice(0, 2)], [0xff, 0xd8]);
  d.destroy();
});

test("aWord devuelve los bloques de texto de cada página", () => {
  const d = abrir(pdfDePrueba(2));
  const paginas = H.aWord(mupdf, d);
  assert.equal(paginas.length, 2);
  const texto = paginas[0].bloques.filter((b) => b.tipo === "t").flatMap((b) => b.lineas.flatMap((l) => l.corridas.map((c) => c.t))).join("");
  assert.match(texto, /Pagina 1/);
  d.destroy();
});

test("limpiarDatos borra los metadatos", () => {
  const d = abrir(pdfDePrueba(1));
  d.setMetaData("info:Author", "Alguien");
  H.limpiarDatos(d);
  const r = abrir(H.aBytes(d));
  assert.equal(r.getMetaData("info:Author") || "", "");
  r.destroy();
  d.destroy();
});

test("ajustarPaginas lleva todo a A4", () => {
  const d = new mupdf.PDFDocument();
  d.insertPage(-1, d.addPage([0, 0, 300, 300], 0, d.addObject({}), ""));
  ajustarPaginas(mupdf, d, { tamano: "a4", margen: 0, orientacion: "auto" });
  const p = d.loadPage(0);
  const [x0, y0, x1, y1] = p.getBounds();
  assert.deepEqual([Math.round(x1 - x0), Math.round(y1 - y0)], [595, 842]);
  p.destroy();
  d.destroy();
});

test("dividir conserva los campos completados y las notas; los links internos no viajan", async () => {
  const { pdfConFormulario, campos, anotaciones } = await import("./ayuda.mjs");
  const datos = pdfConFormulario(2);
  assert.deepEqual(campos(datos), [[0, "dni1", "30123450"], [1, "dni2", "30123451"]]);
  const d = abrir(datos);
  const p1 = H.parteDividida(mupdf, d, [0]);
  const p2 = H.parteDividida(mupdf, d, [1]);
  assert.deepEqual(campos(p1), [[0, "dni1", "30123450"]]);
  assert.deepEqual(campos(p2), [[0, "dni2", "30123451"]]);
  assert.deepEqual(anotaciones(p1), [["Text"]], "la nota viaja con su página");
  assert.deepEqual(anotaciones(p2), [[]], "el link a la página 1 no viaja: esa página no está");
  d.destroy();
});

test("unir dos veces el mismo formulario: no se pierde nada y los nombres no se pisan", async () => {
  const { pdfConFormulario, campos } = await import("./ayuda.mjs");
  const datos = pdfConFormulario(1);
  const d = abrir(datos);
  H.unir(mupdf, d, [datos]);
  assert.deepEqual(campos(H.aBytes(d)), [[0, "dni1", "30123450"], [1, "dni1_2", "30123450"]]);
  d.destroy();
});

test("PDF a Word: una tabla con bordes sale como tabla, con cada texto en su celda", async () => {
  const { pdfConTabla } = await import("./ayuda.mjs");
  const { armarDocx } = await import("../src/word.ts");
  const d = abrir(pdfConTabla());
  const [pag] = H.aWord(mupdf, d);
  d.destroy();
  const tablas = pag.bloques.filter((b) => b.tipo === "tabla");
  assert.equal(tablas.length, 1);
  const texto = (cel) => cel.lineas.map((l) => l.corridas.map((c) => c.t).join("")).join(" ").trim();
  assert.deepEqual(tablas[0].celdas.map((f) => f.map(texto)), [["Fecha", "Concepto", "Monto"], ["01/03/2026", "ILT", "1.500,00"], ["02/03/2026", "Kinesiologia", "800,50"]]);
  assert.match(tablas[0].celdas[0][0].fondo, /^D9E[56]F2$/, "el encabezado conserva su fondo celeste");
  const fuera = pag.bloques.filter((b) => b.tipo === "t").map((b) => b.lineas.map((l) => l.corridas.map((c) => c.t).join("")).join(" "));
  assert.deepEqual(fuera, ["Resumen de prestaciones"], "el párrafo de arriba no entra en la tabla");
  // en el .docx es una tabla de Word de 3 × 3
  const xml = new TextDecoder().decode(armarDocx([pag]));
  assert.equal((xml.match(/<w:tbl>/g) || []).length, 1);
  assert.equal((xml.match(/<w:tr>/g) || []).length, 3);
  assert.equal((xml.match(/<w:tc>/g) || []).length, 9);
});

test("PDF a Word: un recuadro alrededor de un texto no es una tabla", async () => {
  const { buscarTablas } = await import("../src/motor/tablas.js");
  const caja = { h: [{ y: 100, a: 50, b: 300 }, { y: 150, a: 50, b: 300 }], v: [{ x: 50, a: 100, b: 150 }, { x: 300, a: 100, b: 150 }] };
  assert.deepEqual(buscarTablas(caja), []);
});

test("PDF a Word: las fotos pasan al .docx", async () => {
  const { armarDocx } = await import("../src/word.ts");
  const d = abrir(pdfDePrueba(2, { imagen: 400 }));
  const paginas = H.aWord(mupdf, d);
  d.destroy();
  assert.deepEqual(paginas.map((p) => p.bloques.filter((b) => b.tipo === "i").length), [1, 1], "una foto por página");
  const zip = armarDocx(paginas);
  const nombres = new TextDecoder("latin1").decode(zip).match(/word\/media\/[^\x00"]+?\.(png|jpe?g)/g) || [];
  assert.ok(new Set(nombres).size >= 2, "las fotos van dentro del .docx");
});
