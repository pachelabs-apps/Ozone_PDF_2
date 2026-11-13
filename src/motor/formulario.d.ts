export type CampoForm = {
  i: number;
  tipo: "texto" | "casilla" | "radio" | "combo" | "lista" | "firma" | "boton" | "otro";
  nombre: string;
  r: [number, number, number, number];
  valor: string;
  soloLectura: boolean;
  multilinea?: boolean;
  clave?: boolean;
  max?: number;
  opciones?: string[];
  marcado?: boolean;
};
export function leerCampos(pagina: any): CampoForm[];
export function completarCampo(pagina: any, i: number, valor: string): string;
export function alternarCampo(pagina: any, i: number): number;
