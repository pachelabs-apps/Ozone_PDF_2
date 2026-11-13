# Marcas: versiones de Ozone PDF para cada organización

Cada carpeta de `marcas/` es una marca: el nombre, el logo y los colores con los que se compila la app.
La versión pública usa `marcas/ozone`. Para la versión de un organismo no se toca el código: se crea
una carpeta nueva y se compila con ella.

## Crear la marca de un organismo

1. Copiá `marcas/ozone` con un nombre corto, sin espacios: por ejemplo `marcas/valle-claro`.
2. Reemplazá `logo.png` por el logo del organismo: cuadrado, PNG de 512×512. Si el logo está pensado para fondo blanco, dejale un fondo blanco (círculo o cuadrado redondeado): la presentación y la barra de arriba son oscuras.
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
  "apoyo": false,
  "mascota": true
}
```

| Campo | Qué es |
| --- | --- |
| `nombre` | El nombre grande de arriba a la izquierda y el título de la ventana. |
| `subtitulo` | El nombre del organismo. `null` muestra "Pache.Labs". Si tiene un organismo, la app pasa a **modo organismo** (ver abajo). |
| `colores.principal` | Botones, íconos, selección y avisos. |
| `colores.hover` | El botón principal al pasar el mouse: un tono más oscuro del principal. |
| `colores.claro` | Fondos suaves del color principal en el tema claro: un tono muy claro. |
| `colores.claroOscuro` | Lo mismo en el tema oscuro: un tono muy oscuro. |
| `colores.presentacion` | Opcional: el fondo de la pantalla de presentación al abrir (por defecto, casi negro). |
| `apoyo` | `true` muestra las invitaciones al cafecito de Pache Labs; en organismos, `false`. |
| `mascota` | Quién da los tips (ver abajo). |
| `sigla` | Opcional, en modo organismo (por ejemplo `"SRT"`). Al abrir, la sigla aparece, gira y se convierte en el logo, y después sube el nombre del organismo. |

### Mascota: quién da los tips

| Valor | Qué pasa |
| --- | --- |
| `true` | Labcin, el asistente de Ozone PDF (la versión pública). |
| `"logo"` | El logo del organismo da los tips: "¡Hola, soy el asistente de Ozone PDF SRT!" (con la `sigla`). Los botones dicen "Ocultar ayudas". |
| `{ "nombre": "Tito" }` | La mascota del organismo: poné su imagen como `mascota.png` (o .svg, .webp, .gif) en la carpeta de la marca. Dice "¡Hola, soy Tito!". Si no hay imagen, usa el logo. |
| `false` | Sin asistente ni tips. |

Con una imagen (logo o mascota propia), los tips son los mismos de Labcin pero sin chistes, y el del cafecito
no aparece si `apoyo` es `false`.

### Modo organismo

Con `subtitulo` puesto, la presentación al abrir muestra el logo y el nombre del organismo en
grande, y abajo, chico, "Ozone PDF · Desarrollado por Pache Labs". El inicio muestra el logo del
organismo en lugar del de Labcin, y el pie dice "Ozone PDF · <organismo> · Desarrollado por
Nicolás Pacheco · Pache.Labs".

Si falta un campo o un color está mal escrito (tiene que ser `#RRGGBB`), se usa el de Ozone PDF.
Elegí colores con buen contraste con el blanco: el texto de los botones es blanco.

### Logo en blanco

Si el logo del organismo tiene una versión para fondos oscuros, ponela como `logo-blanco.svg` (o .png)
en la carpeta de la marca: se usa en la presentación y en la barra oscura de arriba. Si no está, se usa `logo.png`.

## Marcas de clientes: fuera de este repo

Este repo es público: las marcas de clientes reales (su logo, su nombre) **no se guardan acá**.
Van en una carpeta aparte o en un repo privado, por ejemplo `repo PacheLabs/marcas-clientes/srt`,
y se compila apuntando a esa carpeta con la ruta completa:

```
set OZONE_MARCA_DIR=C:\Users\vos\OneDrive\Escritorio\repo PacheLabs\marcas-clientes\srt
npm run tauri build
```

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
