# Marcas: versiones de Ozone PDF para cada organización

Cada carpeta de `marcas/` es una marca: el nombre, el logo y los colores con los que se compila la app.
La versión pública usa `marcas/ozone`. Para la versión de un organismo no se toca el código: se crea
una carpeta nueva y se compila con ella.

## Crear la marca de un organismo

1. Copiá `marcas/ozone` con un nombre corto, sin espacios: por ejemplo `marcas/valle-claro`.
2. Reemplazá `logo.png` por el logo del organismo: cuadrado, PNG con fondo transparente, de 96×96 o más.
3. Editá `marca.json`:

```json
{
  "nombre": "Ozone PDF",
  "subtitulo": "Municipalidad de Valle Claro",
  "colores": {
    "principal": "#1F7A4D",
    "hover": "#145A37",
    "claro": "#E3F2EA",
    "claroOscuro": "#12331F"
  },
  "apoyo": false
}
```

| Campo | Qué es |
| --- | --- |
| `nombre` | El nombre grande de arriba a la izquierda y el título de la ventana. |
| `subtitulo` | La línea de abajo del nombre (por ejemplo, el organismo). `null` muestra "Pache.Labs". |
| `colores.principal` | Botones, íconos, selección y avisos. |
| `colores.hover` | El botón principal al pasar el mouse: un tono más oscuro del principal. |
| `colores.claro` | Fondos suaves del color principal en el tema claro: un tono muy claro. |
| `colores.claroOscuro` | Lo mismo en el tema oscuro: un tono muy oscuro. |
| `apoyo` | `true` muestra las invitaciones al cafecito de Pache Labs; en organismos, `false`. |

Si falta un campo o un color está mal escrito (tiene que ser `#RRGGBB`), se usa el de Ozone PDF.
Elegí colores con buen contraste con el blanco: el texto de los botones es blanco.

## Compilar con esa marca

En Windows (cmd):

```
set OZONE_MARCA=valle-claro
npm run tauri build
```

En PowerShell: `$env:OZONE_MARCA="valle-claro"; npm run tauri build`. Sin la variable, se compila con `ozone`.
Para probarla antes: `set OZONE_MARCA=valle-claro` y después `npm run dev`.

## Lo que todavía se cambia aparte

- El ícono del programa (el del escritorio, la barra de tareas y el instalador) se genera con
  `npx tauri icon ruta/al/icono-1024.png` antes de compilar.
- El nombre del instalador y de la carpeta de instalación salen de `productName` en `src-tauri/tauri.conf.json`.

Estas marcas son la base del sistema de perfiles por área: el perfil va a poder cambiar estos mismos
valores sin volver a compilar.
