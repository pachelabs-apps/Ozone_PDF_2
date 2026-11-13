// Puente entre la pantalla y el motor PDF (que corre en un Worker local).
export type Rect = [number, number, number, number];
export type Punto = [number, number];
export type InfoPagina = { w: number; h: number; x0: number; y0: number };
export type Seguridad = {
  firma: null | "valida" | "alterada";
  cifrado: boolean;
  restringido: boolean; // el autor no permite modificarlo
  permisos: { editar: boolean; anotar: boolean; copiar: boolean; imprimir: boolean };
  adjuntos: number;
};
export type InfoDoc = { paginas: InfoPagina[]; titulo: string; seguridad?: Seguridad };
export type { CampoForm } from "./formulario.js";
import type { CampoForm } from "./formulario.js";
export type Anotacion = { id: number; tipo: string; r: Rect; movible?: boolean; redimensionable?: boolean; contenido?: string; tam?: number; color?: number[] };

type Pendiente = { ok: (v: any) => void; mal: (e: Error) => void };
type Ops = import("./motor.worker").Ops;
// lo que devuelve cada operación (sin la lista interna de buffers que se transfieren)
type SinTransferir<T> = T extends { __transferir: unknown } ? Omit<T, "__transferir"> : T;
type Resultado<K extends keyof Ops> = SinTransferir<ReturnType<Ops[K]>>;

// Errores de WebAssembly que dejan al motor en un estado del que no se puede confiar: se lo reinicia.
const FATAL = /out of memory|memory access out of bounds|unreachable|Aborted|alloc(ation)? failed|(re|m|c)alloc \(\d+ bytes\) failed|RangeError|RuntimeError/i;

class Motor {
  private w!: Worker;
  private n = 0;
  private pendientes = new Map<number, Pendiente>();
  private avisos: ((motivo: string) => void)[] = [];
  private avance: ((a: { i: number; n: number }) => void) | null = null;
  // Para mostrar el avance de las operaciones largas (por ahora, comprimir). null deja de avisar.
  alAvanzar(f: ((a: { i: number; n: number }) => void) | null) { this.avance = f; }
  listo!: Promise<void>;

  constructor() { this.iniciar(); }

  private iniciar() {
    this.w = new Worker(new URL("./motor.worker.ts", import.meta.url), { type: "module" });
    let avisar!: () => void;
    this.listo = new Promise((r) => (avisar = r));
    this.w.onmessage = (e) => {
      const m = e.data;
      if (m.listo) return avisar();
      if (m.avance) return this.avance?.(m.avance);
      const p = this.pendientes.get(m.id);
      if (!p) return;
      this.pendientes.delete(m.id);
      if (m.ok) return p.ok(m.r);
      if (FATAL.test(m.error)) {
        // sin memoria (por ejemplo, un expediente enorme): el motor se reinicia limpio
        p.mal(new Error("MEMORIA"));
        this.caer("MEMORIA");
      } else p.mal(new Error(m.error));
    };
    // si el Worker se cae, no dejar operaciones esperando para siempre: se reinicia y se avisa
    this.w.onerror = (e) => { e.preventDefault?.(); this.caer("MOTOR"); };
    this.w.onmessageerror = () => this.caer("MOTOR");
  }

  // Descarta el Worker roto, arranca uno nuevo (vacío) y avisa a la pantalla para que vuelva a abrir el PDF.
  private caer(motivo: string) {
    for (const p of this.pendientes.values()) p.mal(new Error(motivo));
    this.pendientes.clear();
    try { this.w.terminate(); } catch { /* ya estaba cerrado */ }
    this.iniciar();
    for (const f of this.avisos) { try { f(motivo); } catch { /* nada */ } }
  }

  // Para enterarse si el motor se reinició (el PDF que tenía abierto se perdió).
  alReiniciarse(f: (motivo: string) => void) {
    this.avisos.push(f);
    return () => { this.avisos = this.avisos.filter((x) => x !== f); };
  }

  // Pide una operación al motor: el nombre, los datos y lo que devuelve salen del tipo Ops del worker.
  private async pedir<K extends keyof Ops>(op: K, args?: Parameters<Ops[K]>[0], transferir: Transferable[] = []): Promise<Resultado<K>> {
    await this.listo;
    const id = ++this.n;
    return new Promise<Resultado<K>>((ok, mal) => {
      this.pendientes.set(id, { ok, mal });
      this.w.postMessage({ id, op, args }, transferir);
    });
  }

  abrir(datos: ArrayBuffer): Promise<InfoDoc | { necesitaClave: true }> {
    return this.pedir("abrir", { datos }, [datos]);
  }
  clave(clave: string): Promise<InfoDoc | { incorrecta: true }> {
    return this.pedir("clave", { clave });
  }
  render(pagina: number, escala: number): Promise<{ w: number; h: number; pixeles: Uint8ClampedArray }> {
    return this.pedir("render", { pagina, escala });
  }
  anotaciones(pagina: number): Promise<Anotacion[]> {
    return this.pedir("anotaciones", { pagina });
  }
  resaltar(pagina: number, a: Punto, b: Punto, color: number[], tipo = "Highlight"): Promise<Anotacion | null> {
    return this.pedir("resaltar", { pagina, a, b, color, tipo });
  }
  texto(pagina: number, x: number, y: number, texto: string, tam: number, color: number[]): Promise<Anotacion> {
    return this.pedir("texto", { pagina, x, y, texto, tam, color });
  }
  rectangulo(pagina: number, r: Rect, color: number[]): Promise<Anotacion> {
    return this.pedir("rectangulo", { pagina, r, color });
  }
  tinta(pagina: number, trazos: Punto[][], color: number[], ancho: number): Promise<Anotacion> {
    return this.pedir("tinta", { pagina, trazos, color, ancho });
  }
  firma(pagina: number, r: Rect, png: Uint8Array): Promise<Anotacion> {
    return this.pedir("firma", { pagina, r, png });
  }
  censurar(pagina: number, r: Rect): Promise<Anotacion> {
    return this.pedir("censurar", { pagina, r });
  }
  aplicarCensura(): Promise<number[]> {
    return this.pedir("aplicarCensura");
  }
  campos(pagina: number): Promise<CampoForm[]> {
    return this.pedir("campos", { pagina });
  }
  completarCampo(pagina: number, i: number, valor: string): Promise<{ previo: string; campos: CampoForm[] }> {
    return this.pedir("completarCampo", { pagina, i, valor });
  }
  alternarCampo(pagina: number, i: number): Promise<{ deshacer: number; campos: CampoForm[] }> {
    return this.pedir("alternarCampo", { pagina, i });
  }
  censurasPendientes(): Promise<number> {
    return this.pedir("censurasPendientes");
  }
  estiloTexto(pagina: number, id: number, tam?: number, color?: number[]): Promise<Anotacion> { return this.pedir("estiloTexto", { pagina, id, tam, color }); }
  editarTexto(pagina: number, id: number, texto: string): Promise<Anotacion> { return this.pedir("editarTexto", { pagina, id, texto }); }
  mover(pagina: number, id: number, dx: number, dy: number): Promise<Anotacion> {
    return this.pedir("mover", { pagina, id, dx, dy });
  }
  ajustar(pagina: number, id: number, r: Rect): Promise<Anotacion> {
    return this.pedir("ajustar", { pagina, id, r });
  }
  borrar(pagina: number, id: number): Promise<boolean> {
    return this.pedir("borrar", { pagina, id });
  }
  ajustarPaginas(tamano: string, margen: number, orientacion: string): Promise<InfoDoc & { cambiadas: number }> {
    return this.pedir("ajustarPaginas", { tamano, margen, orientacion });
  }
  desdeImagenes(imagenes: Uint8Array[], anexar: boolean): Promise<InfoDoc> {
    return this.pedir("desdeImagenes", { imagenes, anexar }, imagenes.map((i) => i.buffer as ArrayBuffer));
  }
  tamanosMezclados(): Promise<boolean> {
    return this.pedir("tamanosMezclados");
  }
  cerrar(): Promise<boolean> { return this.pedir("cerrar"); }
  instantanea(): Promise<boolean> { return this.pedir("instantanea"); } // false: PDF muy pesado, no se copió
  restaurar(): Promise<InfoDoc> { return this.pedir("restaurar"); }
  olvidarInstantaneas(): Promise<boolean> { return this.pedir("olvidarInstantaneas"); }
  rotarPagina(i: number, grados: number): Promise<InfoDoc> { return this.pedir("rotarPagina", { i, grados }); }
  moverPagina(de: number, a: number): Promise<InfoDoc> { return this.pedir("moverPagina", { de, a }); }
  borrarPaginas(indices: number[]): Promise<InfoDoc> { return this.pedir("borrarPaginas", { indices }); }
  rotarRangos(rangos: string, grados: number): Promise<InfoDoc & { cambiadas: number }> { return this.pedir("rotarRangos", { rangos, grados }); }
  borrarRangos(rangos: string): Promise<InfoDoc & { cambiadas: number }> { return this.pedir("borrarRangos", { rangos }); }
  reordenar(orden: string, invertir = false): Promise<InfoDoc> { return this.pedir("reordenar", { orden, invertir }); }
  unir(archivos: Uint8Array[]): Promise<InfoDoc> { return this.pedir("unir", { archivos }, archivos.map((a) => a.buffer as ArrayBuffer)); }
  planDividir(modo: string, valor: string | number | null): Promise<number[][]> {
    return this.pedir("planDividir", { modo, valor });
  }
  parteDividida(grupo: number[], clave?: string): Promise<{ datos: Uint8Array }> {
    return this.pedir("parteDividida", { grupo, clave });
  }
  extraer(rangos: string, clave?: string): Promise<{ datos: Uint8Array; paginas: number }> { return this.pedir("extraer", { rangos, clave }); }
  comprimir(nivel: string): Promise<InfoDoc & { antes: number; imagenes: number; achicadas: number }> {
    return this.pedir("comprimir", { nivel });
  }
  tamanoActual(): Promise<number> { return this.pedir("tamanoActual"); }
  marcaDeAgua(png: Uint8Array, escala: number): Promise<InfoDoc> { return this.pedir("marcaDeAgua", { png, escala }); }
  numerar(o: { posicion: string; formato: string; tam: number; desde: number }): Promise<InfoDoc> { return this.pedir("numerar", o); }
  limpiarDatos(): Promise<{ notas: number }> { return this.pedir("limpiarDatos"); }
  aImagen(i: number, dpi: number, formato: string): Promise<{ datos: Uint8Array }> { return this.pedir("aImagen", { i, dpi, formato }); }
  aTexto(): Promise<string[]> { return this.pedir("aTexto"); }
  aWord(): Promise<import("../word").PaginaWord[]> { return this.pedir("aWord"); }
  desdeHtml(partes: string[], hoja: string): Promise<InfoDoc> { return this.pedir("desdeHtml", { partes, hoja }); }
  paginaParaOcr(i: number, dpi: number): Promise<{ png: Uint8Array; conTexto: boolean; dpi: number }> { return this.pedir("paginaParaOcr", { i, dpi }); }
  agregarCapaTexto(i: number, pdf: Uint8Array): Promise<boolean> { return this.pedir("agregarCapaTexto", { i, pdf }, [pdf.buffer as ArrayBuffer]); }
  guardar(o: { clave?: string; quitarClave?: boolean } = {}): Promise<{ datos: Uint8Array }> {
    return this.pedir("guardar", o);
  }
}

export const motor = new Motor();

// Un segundo motor, aparte, para las herramientas rápidas: así nunca tocan el PDF abierto en el editor.
let aparte: Motor | null = null;
export function motorAparte() { return (aparte ??= new Motor()); }
