// Campos de formulario sobre la página: cuadros para escribir, casillas, radios y listas.
// El PDF ya dibuja cada campo; acá se pone encima un control real (transparente hasta que se usa)
// para poder completarlo. Al terminar, el motor guarda el valor y la página se vuelve a dibujar.
import { useEffect, useRef, useState } from "react";
import { motor, type CampoForm, type InfoPagina, type Rect } from "../motor/motor";
import { registrar } from "../registro";

type Props = {
  indice: number;
  info: InfoPagina;
  zoom: number;
  version: number;
  alCompletar: (i: number, valor: string) => void;
  alAlternar: (i: number) => void;
};

export default function Campos(p: Props) {
  const [campos, setCampos] = useState<CampoForm[]>([]);

  useEffect(() => {
    let vigente = true;
    motor.campos(p.indice).then((c) => { if (vigente) setCampos(c); }).catch((e) => registrar("campos", e));
    return () => { vigente = false; };
  }, [p.indice, p.version]);

  if (!campos.length) return null;

  const css = (r: Rect) => ({
    left: (r[0] - p.info.x0) * p.zoom,
    top: (r[1] - p.info.y0) * p.zoom,
    width: (r[2] - r[0]) * p.zoom,
    height: (r[3] - r[1]) * p.zoom,
  });
  // que tocar un campo no seleccione ni arrastre nada de la página
  const quieto = (e: React.PointerEvent) => e.stopPropagation();

  // Tab en el último campo de la página: baja a la página siguiente y entra a su primer campo.
  // (Las páginas cargan sus campos recién cuando aparecen en pantalla, así un expediente de
  // cientos de páginas no se traba al abrir; por eso el campo siguiente todavía no existe.)
  function tab(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || e.shiftKey) return;
    const propios = [...e.currentTarget.querySelectorAll<HTMLElement>(".campo")];
    if (propios[propios.length - 1] !== e.target) return;
    e.preventDefault();
    (e.target as HTMLElement).blur(); // guarda lo escrito
    const siguiente = (desde: number) => document.querySelector<HTMLElement>(`.pagina[data-pagina="${desde}"]`);
    const pag = siguiente(p.indice + 1);
    if (!pag) return;
    pag.scrollIntoView({ block: "start", behavior: "smooth" });
    const t0 = Date.now();
    const buscar = () => {
      const c = pag.querySelector<HTMLElement>(".campo");
      if (c) { c.focus({ preventScroll: true }); return; }
      if (Date.now() - t0 < 1500) setTimeout(buscar, 80);
    };
    buscar();
  }

  return (
    <div className="campos" onKeyDown={tab}>
      {campos.map((c) => {
        if (c.soloLectura || c.tipo === "firma" || c.tipo === "boton" || c.tipo === "otro") return null;
        const estilo = css(c.r);
        // la clave no cambia al redibujar: así, al pasar con Tab al campo siguiente, no se pierde el foco
        const clave = c.i;
        if (c.tipo === "texto") {
          return (
            <CampoTexto key={clave} c={c} estilo={estilo} zoom={p.zoom} alPointer={quieto}
              alTerminar={(v) => { if (v !== c.valor) p.alCompletar(c.i, v); }} />
          );
        }
        if (c.tipo === "casilla" || c.tipo === "radio") {
          return (
            <button key={clave} type="button" role={c.tipo === "radio" ? "radio" : "checkbox"} aria-checked={!!c.marcado}
              aria-label={c.nombre} title={c.nombre}
              className={`campo campo--${c.tipo}`} style={estilo} onPointerDown={quieto}
              onClick={() => p.alAlternar(c.i)} />
          );
        }
        return (
          <select key={clave} className="campo campo--lista" style={{ ...estilo, fontSize: Math.max(10, Math.min(16, (c.r[3] - c.r[1]) * 0.6)) * p.zoom }}
            aria-label={c.nombre} title={c.nombre} value={c.valor} onPointerDown={quieto}
            size={c.tipo === "lista" ? Math.max(2, Math.floor((c.r[3] - c.r[1]) / 14)) : undefined}
            onChange={(e) => p.alCompletar(c.i, e.target.value)}>
            {!c.opciones?.includes(c.valor) && <option value={c.valor}>{c.valor}</option>}
            {c.opciones?.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        );
      })}
    </div>
  );
}

function CampoTexto(p: { c: CampoForm; estilo: React.CSSProperties; zoom: number; alPointer: (e: React.PointerEvent) => void; alTerminar: (v: string) => void }) {
  const [valor, setValor] = useState(p.c.valor);
  const cancelado = useRef(false);
  const escribiendo = useRef(false);
  // si el valor cambió desde afuera (deshacer), se actualiza, salvo que se esté escribiendo
  useEffect(() => { if (!escribiendo.current) setValor(p.c.valor); }, [p.c.valor]);
  const cancelar = (el: HTMLElement) => { cancelado.current = true; setValor(p.c.valor); el.blur(); };
  const alto = p.c.r[3] - p.c.r[1];
  const letra = (p.c.multilinea ? 11 : Math.max(8, Math.min(14, (alto - 4) * 0.72))) * p.zoom;
  const comun = {
    className: "campo campo--texto" + (p.c.multilinea ? " campo--multilinea" : ""),
    style: { ...p.estilo, fontSize: letra },
    value: valor,
    maxLength: p.c.max || undefined,
    "aria-label": p.c.nombre,
    title: p.c.nombre,
    spellCheck: false,
    onPointerDown: p.alPointer,
    onFocus: () => { escribiendo.current = true; },
    onBlur: () => {
      escribiendo.current = false;
      if (cancelado.current) { cancelado.current = false; return; }
      p.alTerminar(valor);
    },
  };
  if (p.c.multilinea) {
    return (
      <textarea {...comun} onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") cancelar(e.target as HTMLElement); }} />
    );
  }
  return (
    <input {...comun} type={p.c.clave ? "password" : "text"} onChange={(e) => setValor(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLElement).blur();
        if (e.key === "Escape") cancelar(e.target as HTMLElement);
      }} />
  );
}
