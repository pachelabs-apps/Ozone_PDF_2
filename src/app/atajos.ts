// Atajos de teclado: una tabla pura que, según la tecla y lo que está abierto en pantalla, dice qué
// hacer. No toca React ni el DOM, así cada regla se puede probar sola y cambiar un atajo no
// arriesga el resto de la app.

export type Tecla = { key: string; ctrl: boolean; alt: boolean; escribiendo: boolean };

export type EstadoAtajos = {
  hayDocumento: boolean;
  enRapida: boolean;        // una herramienta rápida tapa el editor
  rapidaOcupada: boolean;   // la herramienta rápida está trabajando: no se sale con Escape
  haySeleccion: boolean;
  ajustes: boolean;         // menú del engranaje
  menuPaginas: boolean;
  panel: boolean;           // panel de herramientas
  panelA11y: boolean;
  ajustando: boolean;       // ajustar páginas
  confirmandoCensura: boolean;
};

export type Accion =
  | "accesibilidad" | "paleta" | "abrir" | "guardar" | "cerrar"
  | "deshacer" | "borrarSeleccion" | "acercar" | "alejar"
  | "cerrarAjustes" | "cerrarMenuPaginas" | "salirRapida" | "cerrarPaneles" | "soltar";

// `prevenir`: evitar lo que el navegador haría con esa tecla (por ejemplo, Ctrl+S = guardar la página).
export function atajo(t: Tecla, e: EstadoAtajos): { accion: Accion; prevenir: boolean } | null {
  const k = t.key.toLowerCase();
  const si = (accion: Accion, prevenir = true) => ({ accion, prevenir });

  // estos funcionan siempre, aunque se esté escribiendo
  if (t.alt && !t.ctrl && k === "a") return si("accesibilidad");
  if (t.ctrl && k === "k") return si("paleta");
  if (t.ctrl && k === "o") return si("abrir");
  if (t.ctrl && k === "s") return si("guardar");
  if (t.ctrl && k === "w" && e.hayDocumento) return si("cerrar");

  if (t.escribiendo) return null;
  // en una herramienta rápida el editor está oculto: deshacer o borrar ahí cambiaría el PDF sin que se vea
  if (e.enRapida && t.key !== "Escape") return null;

  if (t.ctrl && k === "z") return si("deshacer");
  if ((t.key === "Delete" || t.key === "Backspace") && e.haySeleccion) return si("borrarSeleccion");
  if (t.key === "Escape") {
    if (e.ajustes) return si("cerrarAjustes", false);
    if (e.menuPaginas) return si("cerrarMenuPaginas", false);
    if (e.enRapida && !e.panel && !e.panelA11y) return e.rapidaOcupada ? null : si("salirRapida", false);
    if (e.panel || e.panelA11y || e.ajustando || e.confirmandoCensura) return si("cerrarPaneles", false);
    return si("soltar", false);
  }
  if (t.ctrl && (t.key === "+" || t.key === "=")) return si("acercar");
  if (t.ctrl && t.key === "-") return si("alejar");
  return null;
}
