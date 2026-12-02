// Comandos del buscador (Ctrl+K): herramientas del editor, herramientas rápidas y acciones generales.
// Recibe las acciones de App en "c", así la lista se puede leer y cambiar sin tocar la pantalla.
import { Accessibility, FileText, FolderOpen, House, Moon, RefreshCw, Save, Sun, SunMoon, Undo2 } from "lucide-react";
import { T } from "../i18n";
import type { Comando } from "../componentes/Paleta";
import { LISTA, type IdHerramienta } from "../componentes/Herramientas";
import type { Herramienta } from "../componentes/Pagina";
import type { Tema } from "../accesibilidad";
import { HERRAMIENTAS } from "./editor";
import { cantidadEnRegistro, textoDelRegistro, registrar } from "../registro";
import { guardarArchivo } from "../archivos";

export type Contexto = {
  hayDocumento: boolean;
  puedeDeshacer: boolean;
  herramienta: (h: Herramienta) => void;
  rapida: (id: IdHerramienta) => void;
  ajustar: () => void;
  panel: (id: IdHerramienta) => void;
  abrir: () => void;
  tema: (t: Tema) => void;
  actualizar: () => void;
  cerrar: () => void;
  guardar: () => void;
  deshacer: () => void;
  accesibilidad: () => void;
};

// palabras para encontrar cada herramienta aunque se busque con otro nombre
const SINONIMOS: Record<string, string> = {
  firma: "firmar rubricar sign", resaltar: "marcar destacar", subrayar: "linea", tachar: "rayar", texto: "escribir agregar",
  recuadro: "cuadro rectangulo", dibujar: "lapiz mano alzada flecha circulo", censurar: "tapar ocultar dni cbu privado",
  seleccionar: "mover cursor", unir: "juntar combinar merge", dividir: "separar cortar partir split", extraer: "sacar copiar",
  comprimir: "achicar reducir peso liviano whatsapp mail", clave: "proteger contrasena candado seguridad password",
  marca: "sello borrador confidencial", numerar: "numero paginar", ajustar: "a4 tamano margenes carta",
  imagenes: "jpg png foto", limpiar: "privacidad metadatos autor", escanear: "camara foto escaner",
};


export function armarComandos(c: Contexto): Comando[] {
  const lista: Comando[] = [];
  if (c.hayDocumento) for (const h of HERRAMIENTAS)
    lista.push({ id: "h-" + h.id, titulo: T(h.nombre), desc: T(h.ayuda), icono: h.icono, palabras: SINONIMOS[h.id], accion: () => c.herramienta(h.id) });
  for (const h of LISTA)
    lista.push({ id: "t-" + h.id, titulo: T(h.nombre), desc: T(h.desc), icono: h.icono, palabras: `${SINONIMOS[h.id] || ""} ${h.palabras || ""}`, deshabilitado: !c.hayDocumento && h.grupo === "editar",
      accion: () => (h.grupo === "rapida" ? c.rapida(h.id) : h.id === "ajustar" ? c.ajustar() : c.panel(h.id)) });
  lista.push(
    { id: "abrir", titulo: T("Abrir"), icono: FolderOpen, palabras: "pdf archivo", accion: c.abrir },
    { id: "tema-claro", titulo: T("Tema claro"), icono: Sun, palabras: "modo blanco dia luz apariencia", accion: () => c.tema("claro") },
    { id: "tema-oscuro", titulo: T("Tema oscuro"), icono: Moon, palabras: "modo negro noche dark apariencia", accion: () => c.tema("oscuro") },
    { id: "tema-auto", titulo: T("Tema automático"), desc: T("Igual que el sistema"), icono: SunMoon, palabras: "modo sistema apariencia", accion: () => c.tema("auto") },
    { id: "actualizar", titulo: T("Buscar actualizaciones"), desc: `Ozone PDF ${__VERSION__}`, icono: RefreshCw, palabras: "version nueva actualizar update", accion: c.actualizar },
    { id: "cerrar", titulo: T("Cerrar PDF"), desc: T("Volver al inicio"), icono: House, palabras: "salir menu inicio volver atras", deshabilitado: !c.hayDocumento, accion: c.cerrar },
    { id: "guardar", titulo: T("Guardar"), icono: Save, palabras: "descargar exportar", deshabilitado: !c.hayDocumento, accion: c.guardar },
    { id: "deshacer", titulo: T("Deshacer"), icono: Undo2, palabras: "volver atras", deshabilitado: !c.puedeDeshacer, accion: c.deshacer },
    { id: "registro", titulo: T("Exportar registro de errores"), desc: T("Para mandárselo a soporte ({n} anotados)", { n: cantidadEnRegistro() }), icono: FileText, palabras: "error errores soporte log problema reporte", accion: () => { guardarArchivo(new TextEncoder().encode(textoDelRegistro()), `Ozone PDF - registro ${new Date().toISOString().slice(0, 10)}.txt`).catch((e) => registrar("registro", e)); } },
    { id: "a11y", titulo: T("Accesibilidad"), icono: Accessibility, palabras: "letra grande contraste voz movimiento", accion: c.accesibilidad },
  );
  return lista;
}
