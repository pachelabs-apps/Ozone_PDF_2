// Registro local de errores. Queda guardado solo en este equipo (Ozone PDF no se conecta a nada)
// y la persona lo puede exportar como .txt para mandárselo a soporte. No guarda el contenido de
// los documentos: solo qué falló, dónde y cuándo.
type Entrada = { t: string; donde: string; error: string };

const CLAVE = "ozone.registro";
const MAX = 200;

function leer(): Entrada[] {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || "[]");
    return Array.isArray(g) ? g : [];
  } catch {
    return [];
  }
}

let entradas: Entrada[] = leer();

function describir(e: unknown): string {
  if (e instanceof Error) {
    const pila = (e.stack || "").split("\n").slice(1, 5).map((l) => l.trim()).join(" | ");
    return `${e.name}: ${e.message}${pila ? ` @ ${pila}` : ""}`;
  }
  try { return typeof e === "string" ? e : JSON.stringify(e); } catch { return String(e); }
}

// Anota un error (y lo muestra en la consola, como antes).
export function registrar(donde: string, e: unknown) {
  console.error(`[${donde}]`, e);
  entradas.push({ t: new Date().toISOString(), donde, error: describir(e).slice(0, 2000) });
  if (entradas.length > MAX) entradas = entradas.slice(-MAX);
  try { localStorage.setItem(CLAVE, JSON.stringify(entradas)); } catch { /* sin almacenamiento: queda en memoria */ }
}

export function cantidadEnRegistro() { return entradas.length; }

export function borrarRegistro() {
  entradas = [];
  try { localStorage.removeItem(CLAVE); } catch { /* nada */ }
}

// El registro como texto, con los datos del equipo que ayudan a entender el problema.
export function textoDelRegistro(): string {
  const cabeza = [
    `Ozone PDF ${__VERSION__}`,
    `Fecha: ${new Date().toISOString()}`,
    `Sistema: ${navigator.userAgent}`,
    `Memoria del equipo: ${(navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? "?"} GB · Núcleos: ${navigator.hardwareConcurrency ?? "?"}`,
    `Errores anotados: ${entradas.length}`,
    "",
  ];
  const cuerpo = entradas.length ? entradas.map((x) => `${x.t}  [${x.donde}]  ${x.error}`) : ["(sin errores)"];
  return [...cabeza, ...cuerpo, ""].join("\n");
}

// Los errores que nadie atrapó también se anotan.
export function escucharErroresGlobales() {
  window.addEventListener("error", (ev) => registrar("pantalla", ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => registrar("promesa", ev.reason));
}
