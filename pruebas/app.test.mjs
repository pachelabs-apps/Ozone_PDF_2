// Pruebas de la app de punta a punta, en un Chromium sin ventana, contra la versión compilada
// (npm run build). Revisan también que la app no intente conectarse a nada fuera del equipo.
//   npm run build && npm run probar:app
// Hace falta Playwright: npm i --no-save playwright && npx playwright install chromium
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfDePrueba, textos, pdfConFormulario, campos } from "./ayuda.mjs";

const pw = await import(process.env.PLAYWRIGHT || "playwright");
const chromium = pw.chromium ?? pw.default.chromium;
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUERTO = 4799;
const URL_APP = `http://localhost:${PUERTO}/`;
const tmp = mkdtempSync(join(tmpdir(), "ozone-pruebas-"));
const archivo = (nombre, datos) => { const r = join(tmp, nombre); writeFileSync(r, datos); return r; };

const TRES = archivo("tres.pdf", pdfDePrueba(3));
const CINCO = archivo("cinco.pdf", pdfDePrueba(5));
const CON_CLAVE = archivo("clave.pdf", pdfDePrueba(2, { clave: "usuario1" }));
const FORMULARIO = archivo("formulario.pdf", pdfConFormulario(2));

let servidor, navegador;

before(async () => {
  servidor = spawn(process.execPath, [join(raiz, "node_modules/vite/bin/vite.js"), "preview", "--port", String(PUERTO), "--strictPort"], { cwd: raiz, stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(URL_APP)).ok) break; } catch { /* todavía no levantó */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  navegador = await chromium.launch();
});

after(async () => {
  await navegador?.close();
  servidor?.kill();
});

// Una pestaña nueva con la app, que anota los errores y cualquier pedido fuera de localhost.
async function pestana(viewport = { width: 1366, height: 768 }) {
  const ctx = await navegador.newContext({ acceptDownloads: true, viewport });
  const page = await ctx.newPage();
  const errores = [], afuera = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errores.push(m.text()); });
  page.on("request", (r) => { const u = new URL(r.url()); if (!["localhost", "127.0.0.1"].includes(u.hostname) && !["data:", "blob:"].includes(u.protocol)) afuera.push(r.url()); });
  await page.addInitScript(() => { localStorage.setItem("ozone.idioma", "es"); localStorage.setItem("ozone.labcin", "oculto"); });
  await page.goto(URL_APP);
  await page.locator(".inicio h1").waitFor();
  return { ctx, page, errores, afuera };
}

async function elegir(page, accion, rutas) {
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), accion()]);
  await fc.setFiles(rutas);
}

// Junta las descargas que dispara `accion` hasta que lleguen `n` (o se cumpla el tiempo).
async function descargas(page, accion, n = 1, tiempo = 30000) {
  const lista = [];
  const h = (d) => lista.push(d);
  page.on("download", h);
  await accion();
  const t0 = Date.now();
  while (lista.length < n && Date.now() - t0 < tiempo) await page.waitForTimeout(100);
  await page.waitForTimeout(700); // por si llega alguna de más
  page.off("download", h);
  const datos = [];
  for (const d of lista) { const r = join(tmp, `${Date.now()}-${d.suggestedFilename()}`); await d.saveAs(r); datos.push({ nombre: d.suggestedFilename(), datos: readFileSync(r) }); }
  return datos;
}

async function herramientaRapida(page, nombre) {
  await page.getByRole("button", { name: "Herramientas", exact: true }).first().click();
  await page.locator(".tarjeta", { hasText: nombre }).first().click();
  await page.locator(".rapida__zona").waitFor();
}

test("la pantalla de inicio carga sin errores y sin conexiones de red", async () => {
  const { ctx, page, errores, afuera } = await pestana();
  assert.equal(await page.locator(".tarea").count(), 12);
  await page.waitForTimeout(1500);
  assert.deepEqual(errores, []);
  assert.deepEqual(afuera, [], "la app nunca tiene que conectarse a internet");
  await ctx.close();
});

test("abrir un PDF con contraseña: avisa si está mal y abre si está bien", async () => {
  const { ctx, page, errores } = await pestana();
  await elegir(page, () => page.getByRole("button", { name: /Elegir PDF/ }).click(), CON_CLAVE);
  await page.locator("#titulo-clave").waitFor();
  await page.locator(".modal input").fill("mal");
  await page.locator(".modal button.boton--primario").click();
  await page.locator(".modal .error").waitFor();
  await page.locator(".modal input").fill("usuario1");
  await page.locator(".modal button.boton--primario").click();
  await page.locator(".pagina").first().waitFor();
  assert.equal(await page.locator(".pagina").count(), 2);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("guardar dos veces seguidas descarga una sola copia", async () => {
  const { ctx, page } = await pestana();
  await elegir(page, () => page.getByRole("button", { name: /Elegir PDF/ }).click(), TRES);
  await page.locator(".pagina").first().waitFor();
  const r = await descargas(page, async () => { await page.keyboard.press("Control+s"); await page.keyboard.press("Control+s"); }, 2, 5000);
  assert.equal(r.length, 1);
  assert.equal(textos(r[0].datos).length, 3);
  await ctx.close();
});

test("Unir PDF: el resultado tiene todas las páginas en orden", async () => {
  const { ctx, page, errores } = await pestana();
  await herramientaRapida(page, "Unir PDF");
  await elegir(page, () => page.locator(".rapida__zona").click(), [TRES, CINCO]);
  await page.locator(".rapida__lista li").nth(1).waitFor();
  const [r] = await descargas(page, () => page.locator(".rapida__hacer").click());
  assert.ok(r, "no se descargó nada");
  const t = textos(r.datos).map((x) => x.split("\n")[0]);
  assert.deepEqual(t, ["Pagina 1", "Pagina 2", "Pagina 3", "Pagina 1", "Pagina 2", "Pagina 3", "Pagina 4", "Pagina 5"]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Dividir por rangos: una parte por rango", async () => {
  const { ctx, page, errores } = await pestana();
  await herramientaRapida(page, "Dividir");
  await elegir(page, () => page.locator(".rapida__zona").click(), CINCO);
  await page.getByText("Por rangos").click();
  await page.locator(".rapida__opciones input.campo").fill("1-2; 4-");
  const partes = await descargas(page, () => page.locator(".rapida__hacer").click(), 2);
  assert.equal(partes.length, 2);
  const paginas = partes.map((p) => textos(p.datos).map((x) => x.split("\n")[0])).sort((a, b) => a[0].localeCompare(b[0]) || a.length - b.length);
  assert.deepEqual(paginas.flat().sort(), ["Pagina 1", "Pagina 2", "Pagina 4", "Pagina 5"]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("PDF a imágenes: una imagen por página", async () => {
  const { ctx, page, errores } = await pestana();
  await herramientaRapida(page, "PDF a imágenes");
  await elegir(page, () => page.locator(".rapida__zona").click(), TRES);
  const imgs = await descargas(page, () => page.locator(".rapida__hacer").click(), 3);
  assert.equal(imgs.length, 3);
  for (const i of imgs) assert.ok(i.datos.length > 1000);
  assert.deepEqual(errores, []);
  await ctx.close();
});

// Arrastra el mouse sobre una página, entre dos puntos en proporción de la página (0 a 1).
async function arrastrar(page, i, [x0, y0], [x1, y1]) {
  const caja = await page.locator(`[data-pagina="${i}"]`).first().boundingBox();
  const p = (x, y) => [caja.x + caja.width * x, caja.y + caja.height * y];
  const [ax, ay] = p(x0, y0), [bx, by] = p(x1, y1);
  await page.mouse.move(ax, ay); await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(ax + ((bx - ax) * k) / 8, ay + ((by - ay) * k) / 8);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

test("censurar: Ctrl+Z deshace la marca y al guardar el dato se borra de verdad", async () => {
  const { ctx, page, errores } = await pestana();
  await elegir(page, () => page.getByRole("button", { name: /Elegir PDF/ }).click(), TRES);
  await page.locator(".pagina").first().waitFor();
  await page.locator(".herramientas").getByRole("button", { name: "Censurar", exact: true }).click();
  // la línea "DNI 30123456 secreto" está a 112 puntos del borde de arriba (de 842)
  const linea = [[0.1, 0.115], [0.5, 0.147]];
  await arrastrar(page, 0, ...linea);
  assert.equal(await page.locator(".censura-pendiente").count(), 1);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".censura-pendiente").count(), 0, "Ctrl+Z tiene que sacar la marca");
  await arrastrar(page, 0, ...linea);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  const [r] = await descargas(page, () => page.getByRole("button", { name: "Censurar y guardar" }).click());
  assert.ok(r, "no se guardó");
  const t = textos(r.datos);
  assert.doesNotMatch(t[0], /30123456/, "el DNI tendría que haberse borrado");
  assert.match(t[0], /Pagina 1/);
  assert.match(t[1], /30123456/, "las otras páginas no se tocan");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("formulario: se completa escribiendo, Tab pasa al siguiente, Escape descarta y se guarda", async () => {
  const { ctx, page, errores } = await pestana();
  await elegir(page, () => page.getByRole("button", { name: /Elegir PDF/ }).click(), FORMULARIO);
  const dni1 = page.locator('.campo[aria-label="dni1"]');
  await dni1.waitFor();
  await dni1.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Peña Muñoz");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "dni2", "Tab pasa al campo siguiente");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("no va");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const [r] = await descargas(page, () => page.keyboard.press("Control+s"));
  assert.deepEqual(campos(r.datos), [[0, "dni1", "Peña Muñoz"], [1, "dni2", "30123451"]]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("en el celular, pellizcar agranda la página", async () => {
  const { ctx, page } = await pestana({ width: 412, height: 900 });
  await elegir(page, () => page.getByRole("button", { name: /Elegir PDF/ }).click(), TRES);
  const pag = page.locator(".pagina").first();
  await pag.waitFor();
  const antes = (await pag.boundingBox()).width;
  const cdp = await ctx.newCDPSession(page);
  const tocar = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await tocar("touchStart", [[180, 400], [230, 450]]);
  for (let k = 1; k <= 10; k++) { await tocar("touchMove", [[180 - k * 8, 400 - k * 8], [230 + k * 8, 450 + k * 8]]); await page.waitForTimeout(30); }
  await tocar("touchEnd", []);
  await page.waitForTimeout(600);
  assert.ok((await pag.boundingBox()).width > antes * 1.5);
  await ctx.close();
});

