// Marca de la app: nombre, logo y colores. Sale de la carpeta marcas/<nombre> que se elige al
// compilar (variable OZONE_MARCA, por defecto "ozone"; ver marcas/LEEME.md). Así, la versión de
// un organismo cambia su nombre, logo y colores sin tocar el código.
import datos from "@marca/marca.json";
import logo from "@marca/logo.png";

export type Marca = {
  nombre: string;            // lo que se ve arriba a la izquierda, en grande
  subtitulo: string | null;  // la línea de abajo (null = "Pache.Labs")
  logo: string;
  colores: {
    principal: string;       // botones, selección, avisos
    hover: string;           // botón principal al pasar el mouse
    claro: string;           // fondos suaves del color principal (tema claro)
    claroOscuro: string;     // fondos suaves del color principal (tema oscuro)
  };
  apoyo: boolean;            // mostrar las invitaciones a apoyar a Pache Labs (cafecito)
};

const POR_DEFECTO: Omit<Marca, "logo"> = {
  nombre: "Ozone PDF",
  subtitulo: null,
  colores: { principal: "#D3261D", hover: "#8A120C", claro: "#FDE9E7", claroOscuro: "#3A1512" },
  apoyo: true,
};

const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

// Se completa lo que falte con los valores de Ozone PDF y se descartan colores mal escritos,
// así un marca.json incompleto o con un error nunca deja la app sin colores.
function completar(d: Partial<Marca> & { colores?: Partial<Marca["colores"]> }): Marca {
  const c = { ...POR_DEFECTO.colores };
  for (const k of Object.keys(c) as (keyof Marca["colores"])[]) {
    const v = d.colores?.[k];
    if (typeof v === "string" && hex.test(v)) c[k] = v;
  }
  return {
    nombre: typeof d.nombre === "string" && d.nombre.trim() ? d.nombre.trim() : POR_DEFECTO.nombre,
    subtitulo: typeof d.subtitulo === "string" && d.subtitulo.trim() ? d.subtitulo.trim() : null,
    logo,
    colores: c,
    apoyo: typeof d.apoyo === "boolean" ? d.apoyo : POR_DEFECTO.apoyo,
  };
}

export const marca: Marca = completar(datos as Partial<Marca>);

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
  document.title = m.nombre;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", m.colores.principal);
}
