// Guardar: las opciones con que se escribe todo PDF.

// Opciones con que se guarda todo PDF. "garbage=yes" (no "compact" ni "deduplicate"): con esas dos,
// MuPDF pierde el contenido de un objeto que el programa ya leyó por dentro (pasa al comprimir, al
// numerar o al poner marca de agua en algunos PDF reales: una figura entera desaparecía). Ver
// pruebas/conservacion.mjs. El archivo queda apenas más grande (alrededor de 1 %).
export const OPCIONES_GUARDAR = "garbage=yes,compress=yes";

// con clave: la copia sale protegida con la misma contraseña que el original
export function aBytes(d, clave) {
  let opciones = OPCIONES_GUARDAR;
  if (clave && !clave.includes(",")) opciones += `,encrypt=aes-256,user-password=${clave},owner-password=${clave}`;
  const b = d.saveToBuffer(opciones);
  const u = b.asUint8Array().slice();
  b.destroy();
  return u;
}
