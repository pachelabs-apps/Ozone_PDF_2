// Zoom con dos dedos (celular o tablet): pellizcar sobre el PDF acerca o aleja, y el punto
// entre los dedos queda quieto en la pantalla.
import { useEffect, type RefObject } from "react";
import { flushSync } from "react-dom";

export function usePellizco(vista: RefObject<HTMLDivElement | null>, zoomRef: RefObject<number>, setZoom: (z: number) => void) {
  useEffect(() => {
    const v = vista.current;
    if (!v) return;
    let inicio = 0, zoomInicio = 1, ultimo = 1, cuadro = 0, px = 0, py = 0;
    const distancia = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const empezar = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !v.querySelector(".pagina")) return;
      inicio = distancia(e.touches) || 1;
      zoomInicio = ultimo = zoomRef.current;
      const r = v.getBoundingClientRect();
      px = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
      py = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
    };
    const mover = (e: TouchEvent) => {
      if (!inicio || e.touches.length !== 2) return;
      e.preventDefault();
      const z = Math.min(5, Math.max(0.2, (zoomInicio * distancia(e.touches)) / inicio));
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        const f = z / ultimo;
        if (Math.abs(f - 1) < 0.004) return;
        ultimo = z;
        const x = v.scrollLeft + px, y = v.scrollTop + py;
        flushSync(() => setZoom(z));
        v.scrollLeft = x * f - px;
        v.scrollTop = y * f - py;
      });
    };
    const terminar = (e: TouchEvent) => { if (e.touches.length < 2) inicio = 0; };
    v.addEventListener("touchstart", empezar, { passive: true });
    v.addEventListener("touchmove", mover, { passive: false });
    v.addEventListener("touchend", terminar);
    v.addEventListener("touchcancel", terminar);
    return () => {
      cancelAnimationFrame(cuadro);
      v.removeEventListener("touchstart", empezar);
      v.removeEventListener("touchmove", mover);
      v.removeEventListener("touchend", terminar);
      v.removeEventListener("touchcancel", terminar);
    };
  }, [vista, zoomRef, setZoom]);
}
