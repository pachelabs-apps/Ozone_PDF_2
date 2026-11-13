// Historial para deshacer (Ctrl+Z). Cada paso guarda lo justo para revertir un cambio.
// No depende de React ni del motor real: recibe el motor como parámetro, así se puede probar solo.
import type { InfoDoc, Rect } from "../motor/motor";

export type Paso =
  | { tipo: "crear"; pagina: number; id: number }
  | { tipo: "mover"; pagina: number; id: number; dx: number; dy: number }
  | { tipo: "ajustar"; pagina: number; id: number; r: Rect }
  | { tipo: "texto"; pagina: number; id: number; previo: string }
  | { tipo: "estiloTexto"; pagina: number; id: number; tam: number; color: number[] }
  | { tipo: "textoBorrado"; pagina: number; r: Rect; texto: string; tam: number; color: number[] }
  | { tipo: "campo"; pagina: number; i: number; previo: string } // lo escrito en un campo de formulario
  | { tipo: "alternar"; pagina: number; i: number } // casilla o radio: se vuelve a tocar ese botón
  | { tipo: "estructura" }; // cambio de páginas: se vuelve a la copia completa anterior

// Lo que hace falta del motor para deshacer.
export interface MotorDeshacer {
  restaurar(): Promise<InfoDoc>;
  borrar(pagina: number, id: number): Promise<unknown>;
  mover(pagina: number, id: number, dx: number, dy: number): Promise<unknown>;
  ajustar(pagina: number, id: number, r: Rect): Promise<unknown>;
  editarTexto(pagina: number, id: number, texto: string): Promise<unknown>;
  estiloTexto(pagina: number, id: number, tam?: number, color?: number[]): Promise<unknown>;
  texto(pagina: number, x: number, y: number, texto: string, tam: number, color: number[]): Promise<unknown>;
  completarCampo(pagina: number, i: number, valor: string): Promise<unknown>;
  alternarCampo(pagina: number, i: number): Promise<unknown>;
}

// Qué tiene que refrescar la pantalla después de deshacer.
export type Deshecho = { tipo: "documento"; info: InfoDoc } | { tipo: "pagina"; pagina: number } | null;

export async function deshacerPaso(paso: Paso, m: MotorDeshacer): Promise<Deshecho> {
  if (paso.tipo === "estructura") {
    try { return { tipo: "documento", info: await m.restaurar() }; } catch { return null; } // no había copia
  }
  try {
    switch (paso.tipo) {
      case "crear": await m.borrar(paso.pagina, paso.id); break;
      case "mover": await m.mover(paso.pagina, paso.id, -paso.dx, -paso.dy); break;
      case "ajustar": await m.ajustar(paso.pagina, paso.id, paso.r); break;
      case "texto": await m.editarTexto(paso.pagina, paso.id, paso.previo); break;
      case "estiloTexto": await m.estiloTexto(paso.pagina, paso.id, paso.tam, paso.color); break;
      case "textoBorrado": await m.texto(paso.pagina, paso.r[0], paso.r[1], paso.texto, paso.tam, paso.color); break;
      case "campo": await m.completarCampo(paso.pagina, paso.i, paso.previo); break;
      case "alternar": await m.alternarCampo(paso.pagina, paso.i); break;
    }
  } catch { /* la anotación ya no existe: igual se refresca la página */ }
  return { tipo: "pagina", pagina: paso.pagina };
}

// Al borrar una anotación, los pasos que la tocaban ya no se pueden deshacer.
export function sinAnotacion(h: Paso[], pagina: number, id: number): Paso[] {
  return h.filter((p) => p.tipo === "estructura" || p.tipo === "textoBorrado" || p.tipo === "campo" || p.tipo === "alternar" || !(p.pagina === pagina && p.id === id));
}
