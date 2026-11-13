// Constantes del editor: colores, herramientas de la barra y los tips de Labcin.
import { MousePointer2, Highlighter, Underline, Strikethrough, Type, Square, PenLine, Signature, EyeOff } from "lucide-react";
import type { Herramienta } from "../componentes/Pagina";

export const COLORES: { id: string; css: string; rgb: number[] }[] = [
  { id: "rojo", css: "#D3261D", rgb: [0.83, 0.15, 0.11] },
  { id: "azul", css: "#1F5FD1", rgb: [0.12, 0.37, 0.82] },
  { id: "negro", css: "#1B1C20", rgb: [0.1, 0.1, 0.12] },
  { id: "verde", css: "#1E8A4C", rgb: [0.12, 0.54, 0.3] },
  { id: "amarillo", css: "#F2C200", rgb: [1, 0.82, 0] },
];
export const COLOR_RESALTE = [1, 0.85, 0.1];

export const HERRAMIENTAS: { id: Herramienta; icono: typeof Type; nombre: string; ayuda: string }[] = [
  { id: "seleccionar", icono: MousePointer2, nombre: "Seleccionar", ayuda: "Tocá una anotación para moverla o borrarla." },
  { id: "resaltar", icono: Highlighter, nombre: "Resaltar", ayuda: "Arrastrá sobre el texto para resaltarlo." },
  { id: "subrayar", icono: Underline, nombre: "Subrayar", ayuda: "Arrastrá sobre el texto para subrayarlo." },
  { id: "tachar", icono: Strikethrough, nombre: "Tachar", ayuda: "Arrastrá sobre el texto para tacharlo." },
  { id: "texto", icono: Type, nombre: "Texto", ayuda: "Tocá donde querés escribir. Para cambiar un texto, tocalo; para moverlo, arrastralo." },
  { id: "recuadro", icono: Square, nombre: "Recuadro", ayuda: "Arrastrá para dibujar un recuadro." },
  { id: "dibujar", icono: PenLine, nombre: "Dibujar", ayuda: "Dibujá a mano alzada sobre la página." },
  { id: "firma", icono: Signature, nombre: "Firmar", ayuda: "Tocá donde va la firma." },
  { id: "censurar", icono: EyeOff, nombre: "Censurar", ayuda: "Marcá lo que querés ocultar. Se borra de verdad al guardar." },
];

// Tip que da Labcin la primera vez que se elige cada herramienta.
export const TIP_HERRAMIENTA: Partial<Record<Herramienta, string>> = {
  seleccionar: "Tocá una anotación para moverla. Con Supr la borrás.",
  resaltar: "Arrastrá sobre el texto como si lo seleccionaras. Si no marca nada, puede ser un PDF escaneado.",
  subrayar: "Arrastrá sobre el texto como si lo seleccionaras. Si no marca nada, puede ser un PDF escaneado.",
  tachar: "Arrastrá sobre el texto como si lo seleccionaras. Si no marca nada, puede ser un PDF escaneado.",
  texto: "Escribí y tocá afuera para terminar. Ctrl+Enter también sirve.",
  recuadro: "Ideal para destacar una zona. El color lo elegís en la barra.",
  dibujar: "Perfecto para un círculo o una flecha rápida.",
  firma: "Tu firma queda guardada solo en este equipo. Después de ponerla, la agrandás desde la esquina.",
  censurar: "Ojo: la censura borra de verdad lo que está debajo al guardar. Ideal para DNI, CBU o direcciones.",
};

export const CON_COLOR = new Set<Herramienta>(["subrayar", "tachar", "texto", "recuadro", "dibujar"]);

// Desde este tamaño, el PDF abierto no se copia en memoria (se relee del disco cuando hace falta).
export const GRANDE = 64 * 1024 * 1024;
