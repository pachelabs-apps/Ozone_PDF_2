// Ver de cerca una hoja escaneada (ya recortada y con el filtro), para revisar que se lea bien
// antes de crear el PDF. En el celular: pellizcar con dos dedos para acercar, arrastrar con un dedo
// para moverse y doble toque para acercar o volver. En la compu: rueda del mouse, + y −, y arrastrar.
import { useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import { T } from "../i18n";

const MIN = 1, MAX = 8;
type Vista = { s: number; x: number; y: number }; // escala y corrimiento (px) respecto de la hoja entera centrada

export default function VisorHoja({ url, numero, alCerrar }: { url: string; numero: number; alCerrar: () => void }) {
  const marco = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<Vista>({ s: 1, x: 0, y: 0 });
  const vRef = useRef(v);
  vRef.current = v;
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ dist: number; s: number; cx: number; cy: number; x: number; y: number } | null>(null);
  const ultimoToque = useRef(0);

  // que no se salga la hoja: con zoom 1 queda centrada; con más zoom se puede mover hasta sus bordes
  const limitar = (n: Vista): Vista => {
    const el = marco.current;
    const s = Math.min(MAX, Math.max(MIN, n.s));
    if (!el || s === 1) return { s, x: 0, y: 0 };
    const mx = (el.clientWidth * (s - 1)) / 2, my = (el.clientHeight * (s - 1)) / 2;
    return { s, x: Math.min(mx, Math.max(-mx, n.x)), y: Math.min(my, Math.max(-my, n.y)) };
  };
  // acercar manteniendo quieto el punto (px, py) de la pantalla
  const zoomEn = (factor: number, px?: number, py?: number) => {
    const el = marco.current;
    const a = vRef.current;
    const r = el?.getBoundingClientRect();
    const cx = (px ?? (r ? r.left + r.width / 2 : 0)) - (r ? r.left + r.width / 2 : 0);
    const cy = (py ?? (r ? r.top + r.height / 2 : 0)) - (r ? r.top + r.height / 2 : 0);
    const s = Math.min(MAX, Math.max(MIN, a.s * factor));
    const k = s / a.s;
    setV(limitar({ s, x: cx - (cx - a.x) * k, y: cy - (cy - a.y) * k }));
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCerrar();
      if (e.key === "+" || e.key === "=") zoomEn(1.4);
      if (e.key === "-") zoomEn(1 / 1.4);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function abajo(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ds = [...dedos.current.values()];
    if (ds.length === 2) {
      const [p, q] = ds;
      gesto.current = { dist: Math.hypot(p.x - q.x, p.y - q.y), s: v.s, cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, x: v.x, y: v.y };
    } else if (ds.length === 1) {
      gesto.current = { dist: 0, s: v.s, cx: e.clientX, cy: e.clientY, x: v.x, y: v.y };
      // doble toque: acercar donde se tocó, o volver a la hoja entera
      const ahora = Date.now();
      if (ahora - ultimoToque.current < 300) {
        if (vRef.current.s > 1.05) setV({ s: 1, x: 0, y: 0 }); else zoomEn(2.5, e.clientX, e.clientY);
        ultimoToque.current = 0;
      } else ultimoToque.current = ahora;
    }
  }
  function mueve(e: React.PointerEvent) {
    if (!dedos.current.has(e.pointerId)) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (!g) return;
    const ds = [...dedos.current.values()];
    if (ds.length >= 2 && g.dist > 0) {
      const [p, q] = ds;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      const s = Math.min(MAX, Math.max(MIN, (g.s * d) / g.dist));
      const r = marco.current!.getBoundingClientRect();
      const cx = g.cx - (r.left + r.width / 2), cy = g.cy - (r.top + r.height / 2);
      const k = s / g.s;
      const mx = (p.x + q.x) / 2 - g.cx, my = (p.y + q.y) / 2 - g.cy;
      setV(limitar({ s, x: cx - (cx - g.x) * k + mx, y: cy - (cy - g.y) * k + my }));
    } else if (ds.length === 1 && vRef.current.s > 1) {
      setV(limitar({ s: vRef.current.s, x: g.x + e.clientX - g.cx, y: g.y + e.clientY - g.cy }));
    }
  }
  function arriba(e: React.PointerEvent) {
    dedos.current.delete(e.pointerId);
    const ds = [...dedos.current.values()];
    // si queda un dedo después de pellizcar, sigue arrastrando desde donde está
    gesto.current = ds.length === 1 ? { dist: 0, s: vRef.current.s, cx: ds[0].x, cy: ds[0].y, x: vRef.current.x, y: vRef.current.y } : null;
  }

  return (
    <div className="visor-hoja" role="dialog" aria-modal="true" aria-label={T("Hoja {n} de cerca", { n: numero })}>
      <div className="visor-hoja__barra">
        <span>{T("Hoja {n}", { n: numero })} · {Math.round(v.s * 100)}%</span>
        <span className="espacio" />
        <button className="icono icono--claro" onClick={() => zoomEn(1 / 1.4)} disabled={v.s <= MIN} aria-label={T("Alejar")} title={T("Alejar")}><ZoomOut size={20} /></button>
        <button className="icono icono--claro" onClick={() => zoomEn(1.4)} disabled={v.s >= MAX} aria-label={T("Acercar")} title={T("Acercar")}><ZoomIn size={20} /></button>
        <button className="icono icono--claro" onClick={() => setV({ s: 1, x: 0, y: 0 })} disabled={v.s === 1} aria-label={T("Hoja entera")} title={T("Hoja entera")}><Maximize2 size={18} /></button>
        <button className="icono icono--claro" onClick={alCerrar} aria-label={T("Cerrar")} title={T("Cerrar")}><X size={20} /></button>
      </div>
      <div
        ref={marco}
        className="visor-hoja__marco"
        onPointerDown={abajo}
        onPointerMove={mueve}
        onPointerUp={arriba}
        onPointerCancel={arriba}
        onWheel={(e) => zoomEn(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY)}
      >
        <img src={url} alt={T("Hoja {n}", { n: numero })} draggable={false}
          style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})` }} />
      </div>
      <p className="visor-hoja__ayuda">{T("Pellizcá con dos dedos o tocá dos veces para acercar.")}</p>
    </div>
  );
}
