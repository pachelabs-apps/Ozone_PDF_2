// Marca de la app: nombre, logo y colores. Sale de la carpeta marcas/<nombre> que se elige al
// compilar (variable OZONE_MARCA, por defecto "ozone"; ver marcas/LEEME.md). Así, la versión de
// un organismo cambia su nombre, logo y colores sin tocar el código.
import datos from "@marca/marca.json";
import logo from "@marca/logo.png";

// Imagen de la mascota propia del organismo, si la carpeta de la marca la trae (mascota.png, .svg, .webp o .gif).
const imagenesMascota = import.meta.glob("@marca/mascota.{png,svg,webp,gif}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const imagenMascota: string | null = Object.values(imagenesMascota)[0] ?? null;
// Versión blanca del logo (logo-blanco.svg/png/webp), para la presentación y la barra oscura de arriba.
const logosBlancos = import.meta.glob("@marca/logo-blanco.{svg,png,webp}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const logoBlanco: string | null = Object.values(logosBlancos)[0] ?? null;

// Quién da los tips: Labcin, una imagen (el logo o la mascota del organismo) o nadie.
export type Asistente = { tipo: "labcin" } | { tipo: "imagen"; imagen: string; nombre: string | null };

export type Marca = {
  nombre: string;            // lo que se ve arriba a la izquierda, en grande
  subtitulo: string | null;  // la línea de abajo (null = "Pache.Labs")
  sigla: string | null;      // sigla del organismo (SRT): en la presentación gira y se convierte en el logo
  logo: string;
  logoClaro: string;         // el logo para fondos oscuros (logo-blanco.*; si no está, el logo normal)
  colores: {
    principal: string;       // botones, selección, avisos
    hover: string;           // botón principal al pasar el mouse
    claro: string;           // fondos suaves del color principal (tema claro)
    claroOscuro: string;     // fondos suaves del color principal (tema oscuro)
    presentacion: string;    // fondo de la pantalla de presentación al abrir
  };
  apoyo: boolean;            // mostrar las invitaciones a apoyar a Pache Labs (cafecito)
  asistente: Asistente | null; // quién da los tips (marca.json "mascota": true, false, "logo" o { "nombre": "…" })
};

// Versión de un organismo: cuando hay subtítulo (el nombre del organismo), la presentación y el
// inicio muestran su logo y su nombre, y Pache Labs queda como firma chica.
export const esOrganismo = (m: Marca) => !!m.subtitulo;

const POR_DEFECTO: Omit<Marca, "logo" | "logoClaro" | "asistente"> = {
  nombre: "Ozone PDF",
  subtitulo: null,
  sigla: null,
  colores: { principal: "#D3261D", hover: "#8A120C", claro: "#FDE9E7", claroOscuro: "#3A1512", presentacion: "#0E0F12" },
  apoyo: true,
};

const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

// Se completa lo que falte con los valores de Ozone PDF y se descartan colores mal escritos,
// así un marca.json incompleto o con un error nunca deja la app sin colores.
type Datos = Partial<Omit<Marca, "asistente">> & { colores?: Partial<Marca["colores"]>; mascota?: unknown };

// "mascota" en marca.json: true = Labcin · false = sin asistente · "logo" = el logo del organismo da los tips ·
// { "nombre": "Tito" } = mascota propia (imagen mascota.png en la carpeta de la marca; si no está, el logo).
function asistenteDe(m: unknown): Asistente | null {
  if (m === undefined || m === true) return { tipo: "labcin" };
  if (m === "logo") return { tipo: "imagen", imagen: logo, nombre: null };
  if (m && typeof m === "object") {
    const n = (m as { nombre?: unknown }).nombre;
    return { tipo: "imagen", imagen: imagenMascota ?? logo, nombre: typeof n === "string" && n.trim() ? n.trim().slice(0, 30) : null };
  }
  return null;
}

function completar(d: Datos): Marca {
  const c = { ...POR_DEFECTO.colores };
  for (const k of Object.keys(c) as (keyof Marca["colores"])[]) {
    const v = d.colores?.[k];
    if (typeof v === "string" && hex.test(v)) c[k] = v;
  }
  return {
    nombre: typeof d.nombre === "string" && d.nombre.trim() ? d.nombre.trim() : POR_DEFECTO.nombre,
    subtitulo: typeof d.subtitulo === "string" && d.subtitulo.trim() ? d.subtitulo.trim() : null,
    sigla: typeof d.sigla === "string" && d.sigla.trim() ? d.sigla.trim().slice(0, 6) : null,
    logo,
    logoClaro: logoBlanco ?? logo,
    colores: c,
    apoyo: typeof d.apoyo === "boolean" ? d.apoyo : POR_DEFECTO.apoyo,
    asistente: asistenteDe(d.mascota),
  };
}

export const marca: Marca = completar(datos as Datos);

function aRgb(h: string) {
  let x = h.slice(1);
  if (x.length === 3) x = x.split("").map((c) => c + c).join("");
  const n = parseInt(x, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

// Pasa los colores a las variables de CSS (estilos.css las usa en toda la app), el título de la
// ventana y el color de la barra del sistema en el celular.
export function aplicarMarca(m: Marca = marca) {
  const r = document.documentElement.style;
  r.setProperty("--marca", m.colores.principal);
  r.setProperty("--marca-rgb", aRgb(m.colores.principal));
  r.setProperty("--marca-hover", m.colores.hover);
  r.setProperty("--marca-claro", m.colores.claro);
  r.setProperty("--marca-claro-oscuro", m.colores.claroOscuro);
  r.setProperty("--marca-presentacion", m.colores.presentacion);
  document.title = m.nombre;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", m.colores.principal);
}
