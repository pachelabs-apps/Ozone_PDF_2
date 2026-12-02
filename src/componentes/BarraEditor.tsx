// Barra de herramientas del editor (con un PDF abierto): herramientas, menú Páginas, tamaño y
// color del texto, firma, borrar, deshacer y zoom. Solo muestra; las acciones las hace App.
import { ArrowDownUp, ChevronDown, Files, ListOrdered, MoveHorizontal, RotateCw, Scaling, Stamp, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { T } from "../i18n";
import Carril from "./Carril";
import type { Herramienta } from "./Pagina";
import type { Anotacion } from "../motor/motor";
import type { Firma } from "./FirmaModal";
import type { IdHerramienta } from "./Herramientas";
import { COLORES, CON_COLOR, HERRAMIENTAS } from "../app/editor";

type Color = (typeof COLORES)[number];

type Props = {
  herramienta: Herramienta;
  color: Color;
  tamTexto: number;
  textoSel: Anotacion | null;   // texto ya puesto y elegido: tamaño y color se le cambian a él
  firma: Firma | null;
  haySeleccion: boolean;
  puedeDeshacer: boolean;
  zoom: number;
  menuPaginas: boolean;
  alMenuPaginas: (abierto: boolean | ((v: boolean) => boolean)) => void;
  alHerramienta: (h: Herramienta) => void;
  alPanel: (id: IdHerramienta) => void; // herramienta del menú Páginas (App revisa si el PDF lo permite)
  alAjustar: () => void;
  alTamTexto: (n: number) => void;
  alColor: (c: Color) => void;
  alEstiloTexto: (c: { tam?: number; color?: number[] }) => void;
  alCambiarFirma: () => void;
  alBorrar: () => void;
  alDeshacer: () => void;
  alZoom: (f: (z: number) => number) => void;
  alAncho: () => void;
};

const mismoColor = (a?: number[], b?: number[]) => !!a && !!b && a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) < 0.03);

export default function BarraEditor(p: Props) {
  const menuPaginas = p.menuPaginas, setMenuPaginas = p.alMenuPaginas;
  const textoSel = p.textoSel;
  return (
        <div className="herramientas" role="toolbar" aria-label={T("Herramientas")}>
        <Carril className="herramientas__grupo herramientas__lista">
          {HERRAMIENTAS.map((h) => {
            const I = h.icono;
            return (
              <button
                key={h.id}
                className={"herr" + (p.herramienta === h.id ? " herr--activa" : "") + (h.id === "censurar" ? " herr--censura" : "")}
                onClick={(e) => { p.alHerramienta(h.id); e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}
                aria-pressed={p.herramienta === h.id}
                title={T(h.nombre)}
              >
                <I size={19} aria-hidden />
                <span>{T(h.nombre)}</span>
              </button>
            );
          })}
          <div className="herramientas__paginas">
            <button className={"herr" + (menuPaginas ? " herr--activa" : "")} aria-haspopup="menu" aria-expanded={menuPaginas}
              onClick={() => setMenuPaginas((v) => !v)} title={T("Ajustar, numerar y marca de agua")}>
              <Files size={19} aria-hidden />
              <span>{T("Páginas")} <ChevronDown size={12} aria-hidden className="herr__flecha" /></span>
            </button>
            {menuPaginas && (
              <>
                <div className="menu-capa" onPointerDown={() => setMenuPaginas(false)} />
                <div className="menu-paginas" role="menu">
                  {/* en el celular no se ven las miniaturas: rotar, borrar y ordenar también van acá */}
                  {([
                    ["rotar", RotateCw, "Rotar páginas", "Girá todas o solo algunas."],
                    ["eliminar", Trash2, "Eliminar páginas", "Quitá las páginas que no querés."],
                    ["ordenar", ArrowDownUp, "Ordenar páginas", "Cambiá el orden o invertilo."],
                  ] as const).map(([id, I, t, d]) => (
                    <button key={id} role="menuitem" className="menu-paginas__item solo-celular" onClick={() => {
                      setMenuPaginas(false);
                      p.alPanel(id);
                    }}>
                      <span className="tarjeta__icono"><I size={18} aria-hidden /></span>
                      <span><strong>{T(t)}</strong><small>{T(d)}</small></span>
                    </button>
                  ))}
                  {([
                    ["ajustar", Scaling, "Ajustar páginas", "A4, Carta, márgenes o todas verticales"],
                    ["numerar", ListOrdered, "Numerar páginas", "Agregá el número de página."],
                    ["marca", Stamp, "Marca de agua", "Un texto de fondo en cada página."],
                  ] as const).map(([id, I, t, d]) => (
                    <button key={id} role="menuitem" className="menu-paginas__item" onClick={() => {
                      setMenuPaginas(false);
                      if (id === "ajustar") p.alAjustar(); else p.alPanel(id);
                    }}>
                      <span className="tarjeta__icono"><I size={18} aria-hidden /></span>
                      <span><strong>{T(t)}</strong><small>{T(d)}</small></span>
                    </button>
                  ))}
                  <p className="menu-paginas__pie solo-compu">{T("Para rotar, borrar u ordenar, usá las miniaturas de la izquierda.")}</p>
                </div>
              </>
            )}
          </div>
        </Carril>
        <div className="herramientas__grupo herramientas__extra">
          <div className="herramientas__opciones">
          {(p.herramienta === "texto" || textoSel) && (() => {
            const valor = textoSel ? Math.round(textoSel.tam ?? p.tamTexto) : p.tamTexto;
            const opciones = [...new Set([10, 12, 14, 18, 24, 32, valor])].sort((a, b) => a - b);
            return (
              <select className="tam" value={valor} aria-label={T("Tamaño")} title={T("Tamaño")}
                onChange={(e) => { const n = Number(e.target.value); p.alTamTexto(n); if (textoSel) p.alEstiloTexto({ tam: n }); }}>
                {opciones.map((n) => <option key={n} value={n}>{n} pt</option>)}
              </select>
            );
          })()}
          {(CON_COLOR.has(p.herramienta) || textoSel) && (
            <div className="colores" role="radiogroup" aria-label={T("Color")}>
              {COLORES.filter((c) => (p.herramienta !== "texto" && !textoSel) || c.id !== "amarillo").map((c) => {
                const activo = textoSel ? mismoColor(textoSel.color, c.rgb) : p.color.id === c.id;
                return (
                  <button
                    key={c.id}
                    role="radio"
                    aria-checked={activo}
                    aria-label={c.id}
                    className={"color" + (activo ? " color--activo" : "")}
                    style={{ background: c.css }}
                    onClick={() => { p.alColor(c); if (textoSel) p.alEstiloTexto({ color: c.rgb }); }}
                  />
                );
              })}
            </div>
          )}
          {p.herramienta === "firma" && p.firma && (
            <button className="chip-firma" onClick={p.alCambiarFirma} title={T("Cambiar firma")}>
              <img src={p.firma.url} alt={T("Tu firma")} /> <span>{T("Cambiar firma")}</span>
            </button>
          )}
          {p.haySeleccion && (
            <button className="boton boton--peligro boton--chico" onClick={p.alBorrar}>
              <Trash2 size={16} aria-hidden /> {T("Borrar")}
            </button>
          )}
          </div>
          <div className="herramientas__vista">
          {/* en el celular: el zoom es con dos dedos y "Ajustar páginas" está en el menú Páginas */}
          <button className="icono solo-compu" onClick={p.alAjustar} title={T("Ajustar páginas")} aria-label={T("Ajustar páginas")}>
            <Scaling size={18} />
          </button>
          <button className="icono" onClick={p.alDeshacer} disabled={!p.puedeDeshacer} title={T("Deshacer")} aria-label={T("Deshacer")}>
            <Undo2 size={18} />
          </button>
          <span className="separador solo-compu" />
          <button className="icono solo-compu" onClick={() => p.alZoom((z) => Math.max(z / 1.2, 0.2))} title={T("Alejar")} aria-label={T("Alejar")}><ZoomOut size={18} /></button>
          <span className="zoom solo-compu">{Math.round(p.zoom * 100)}%</span>
          <button className="icono solo-compu" onClick={() => p.alZoom((z) => Math.min(z * 1.2, 5))} title={T("Acercar")} aria-label={T("Acercar")}><ZoomIn size={18} /></button>
          <button className="icono" onClick={p.alAncho} title={T("Ajustar al ancho")} aria-label={T("Ajustar al ancho")}><MoveHorizontal size={18} /></button>
          </div>
        </div>
      </div>
  );
}
