// Pruebas de la lógica de la pantalla que no depende de React: atajos de teclado y deshacer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { atajo } from "../src/app/atajos.ts";
import { deshacerPaso, sinAnotacion } from "../src/app/historial.ts";

const nada = { hayDocumento: true, enRapida: false, rapidaOcupada: false, haySeleccion: false, ajustes: false, menuPaginas: false, panel: false, panelA11y: false, ajustando: false, confirmandoCensura: false };
const tecla = (key, o = {}) => ({ key, ctrl: false, alt: false, escribiendo: false, ...o });
const accion = (t, e = {}) => atajo(t, { ...nada, ...e })?.accion ?? null;

test("Ctrl+S, Ctrl+O y Ctrl+K funcionan aunque se esté escribiendo", () => {
  assert.equal(accion(tecla("s", { ctrl: true, escribiendo: true })), "guardar");
  assert.equal(accion(tecla("O", { ctrl: true })), "abrir");
  assert.equal(accion(tecla("k", { ctrl: true, escribiendo: true })), "paleta");
  assert.equal(atajo(tecla("s", { ctrl: true }), nada).prevenir, true);
});

test("Ctrl+W solo cierra si hay un documento", () => {
  assert.equal(accion(tecla("w", { ctrl: true })), "cerrar");
  assert.equal(accion(tecla("w", { ctrl: true }), { hayDocumento: false }), null);
});

test("deshacer y borrar no actúan escribiendo ni con una herramienta rápida abierta", () => {
  assert.equal(accion(tecla("z", { ctrl: true })), "deshacer");
  assert.equal(accion(tecla("z", { ctrl: true, escribiendo: true })), null);
  assert.equal(accion(tecla("z", { ctrl: true }), { enRapida: true }), null);
  assert.equal(accion(tecla("Delete"), { haySeleccion: true }), "borrarSeleccion");
  assert.equal(accion(tecla("Delete")), null);
  assert.equal(accion(tecla("Backspace", { escribiendo: true }), { haySeleccion: true }), null);
});

test("Escape cierra lo de más arriba primero", () => {
  assert.equal(accion(tecla("Escape"), { ajustes: true, panel: true }), "cerrarAjustes");
  assert.equal(accion(tecla("Escape"), { menuPaginas: true, panel: true }), "cerrarMenuPaginas");
  assert.equal(accion(tecla("Escape"), { enRapida: true }), "salirRapida");
  assert.equal(accion(tecla("Escape"), { enRapida: true, rapidaOcupada: true }), null, "mientras trabaja no se sale");
  assert.equal(accion(tecla("Escape"), { enRapida: true, panel: true }), "cerrarPaneles");
  assert.equal(accion(tecla("Escape"), { confirmandoCensura: true }), "cerrarPaneles");
  assert.equal(accion(tecla("Escape")), "soltar");
  assert.equal(atajo(tecla("Escape"), nada).prevenir, false);
});

test("zoom y accesibilidad", () => {
  assert.equal(accion(tecla("+", { ctrl: true })), "acercar");
  assert.equal(accion(tecla("=", { ctrl: true })), "acercar");
  assert.equal(accion(tecla("-", { ctrl: true })), "alejar");
  assert.equal(accion(tecla("a", { alt: true })), "accesibilidad");
  assert.equal(accion(tecla("a", { alt: true, ctrl: true })), null);
});

// Un motor de mentira que anota lo que le piden.
function motorFalso({ fallar = false } = {}) {
  const pedidos = [];
  const anotar = (op) => async (...a) => { pedidos.push([op, ...a]); if (fallar) throw new Error("NO_ANOT"); return true; };
  return {
    pedidos,
    restaurar: async () => { if (fallar) throw new Error("SIN_COPIA"); return { paginas: [], titulo: "" }; },
    borrar: anotar("borrar"), mover: anotar("mover"), ajustar: anotar("ajustar"),
    editarTexto: anotar("editarTexto"), estiloTexto: anotar("estiloTexto"), texto: anotar("texto"),
  };
}

test("deshacer revierte cada tipo de paso", async () => {
  const m = motorFalso();
  assert.deepEqual(await deshacerPaso({ tipo: "crear", pagina: 2, id: 9 }, m), { tipo: "pagina", pagina: 2 });
  await deshacerPaso({ tipo: "mover", pagina: 0, id: 1, dx: 5, dy: -3 }, m);
  await deshacerPaso({ tipo: "texto", pagina: 0, id: 1, previo: "hola" }, m);
  await deshacerPaso({ tipo: "textoBorrado", pagina: 1, r: [10, 20, 30, 40], texto: "x", tam: 12, color: [0, 0, 0] }, m);
  assert.deepEqual(m.pedidos, [
    ["borrar", 2, 9],
    ["mover", 0, 1, -5, 3],
    ["editarTexto", 0, 1, "hola"],
    ["texto", 1, 10, 20, "x", 12, [0, 0, 0]],
  ]);
  assert.equal((await deshacerPaso({ tipo: "estructura" }, m)).tipo, "documento");
});

test("deshacer no se rompe si la anotación ya no existe o no hay copia", async () => {
  const m = motorFalso({ fallar: true });
  assert.deepEqual(await deshacerPaso({ tipo: "crear", pagina: 3, id: 1 }, m), { tipo: "pagina", pagina: 3 });
  assert.equal(await deshacerPaso({ tipo: "estructura" }, m), null);
});

test("al borrar una anotación se olvidan sus pasos, no los demás", () => {
  const h = [
    { tipo: "crear", pagina: 0, id: 1 },
    { tipo: "mover", pagina: 0, id: 1, dx: 1, dy: 1 },
    { tipo: "crear", pagina: 0, id: 2 },
    { tipo: "estructura" },
    { tipo: "textoBorrado", pagina: 0, r: [0, 0, 1, 1], texto: "a", tam: 1, color: [0, 0, 0] },
  ];
  assert.deepEqual(sinAnotacion(h, 0, 1).map((p) => p.tipo), ["crear", "estructura", "textoBorrado"]);
});

// En Windows, Vite deja sin procesar import.meta.glob con el alias @marca y la app no abre (pasó en 2.1.13).
test("el código no usa import.meta.glob (en Windows la app no abriría)", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const malos = [];
  const recorrer = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const r = join(d, e.name);
      if (e.isDirectory()) recorrer(r);
      else if (/\.(tsx?|jsx?)$/.test(e.name) && /import\.meta\.glob\s*\(/.test(readFileSync(r, "utf8"))) malos.push(r);
    }
  };
  recorrer(fileURLToPath(new URL("../src", import.meta.url)));
  assert.deepEqual(malos, []);
});
