# Contrato del motor PDF

El motor (`motor.worker.ts`) corre en un Web Worker con MuPDF (WebAssembly). La pantalla nunca
lo llama directo: pasa por `motor.ts`, que manda mensajes y espera la respuesta. Todo es local;
el motor no hace ninguna conexión de red.

```
pantalla ──> motor.ts (Motor.pedir) ──postMessage──> motor.worker.ts (ops[op](args))
         <── Promise con el resultado <──postMessage──
```

## Mensajes

| Dirección | Forma | Cuándo |
| --- | --- | --- |
| pantalla → motor | `{ id, op, args }` | una operación; `id` es correlativo |
| motor → pantalla | `{ id, ok: true, r }` | terminó bien; `r` es lo que devolvió la op |
| motor → pantalla | `{ id, ok: false, error }` | la op tiró un error (`error` es el mensaje) |
| motor → pantalla | `{ listo: true }` | una vez, cuando MuPDF terminó de cargar |
| motor → pantalla | `{ avance: { i, n } }` | avance de una op larga (como mucho 4 por segundo) |

Si una op devuelve un objeto con `__transferir: ArrayBuffer[]`, esos buffers se **transfieren**
(no se copian) y la clave se quita antes de mandar. Lo mismo al revés: `abrir` transfiere el
`ArrayBuffer` del archivo, que queda vacío del lado de la pantalla.

## Tipos: una sola fuente de verdad

`ops` está declarado con `satisfies Record<string, (a: any) => unknown>` y se exporta
`type Ops = typeof ops`. `Motor.pedir<K>` toma el nombre, los datos (`Parameters<Ops[K]>[0]`) y
devuelve `Promise<ReturnType<Ops[K]>>` (sin `__transferir`). Cada método público de `motor.ts`
declara además su tipo de retorno, así que **si cambia lo que devuelve una op, TypeScript avisa
en `motor.ts`** (`npx tsc --noEmit`). Para agregar una op:

1. Escribirla en `ops` con sus argumentos tipados en un solo objeto.
2. Agregar el método en `Motor` con el tipo de retorno explícito.
3. Si es larga, llamar a `avisarAvance(i, n)` dentro del bucle.
4. Si recorre páginas o imágenes, liberar cada objeto de MuPDF (ver Memoria).

## Errores

Los errores esperables salen como código en el mensaje; la pantalla los traduce.

| Código | Significa |
| --- | --- |
| `NO_DOC` | no hay PDF abierto |
| `NO_PDF` | el archivo no es un PDF válido |
| `NO_ANOT` | la anotación pedida ya no existe |
| `RANGO` | el rango de páginas escrito no es válido (`1-3, 7`) |
| `TODAS` | se pidió borrar todas las páginas |
| `CON_CLAVE` | la op no se puede hacer sobre un PDF con contraseña |
| `CLAVE_COMA` | la contraseña tiene un carácter que no se admite |
| `SIN_COPIA` | no hay copia para deshacer |
| `NO_CAMPO` | el campo de formulario pedido no existe (o no es de ese tipo) |
| `SOLO_LECTURA` | el campo es de solo lectura |
| `MEMORIA` | (lo pone `motor.ts`) MuPDF se quedó sin memoria |
| `MOTOR` | (lo pone `motor.ts`) el Worker se cayó |

`MEMORIA` y `MOTOR` son fatales: `motor.ts` rechaza todo lo pendiente, descarta el Worker,
arranca uno nuevo y llama a los avisos de `alReiniciarse`. El PDF abierto se pierde; la pantalla
reabre la última versión guardada. La expresión `FATAL` de `motor.ts` decide qué mensajes de
WebAssembly cuentan como falta de memoria.

## Memoria

MuPDF tiene un techo fijo de **2 GB**. Adentro tienen que entrar a la vez el PDF abierto, lo que
se dibuja y el archivo que se arma al guardar. Para que un expediente de cientos de MB no lo
rompa:

- **Liberar todo en los bucles.** `Page`, `Pixmap`, `Image`, `Buffer`, `StructuredText` y los
  `Document` temporales se cierran con `.destroy()`, en un `try/finally` si hay algo que puede
  fallar en el medio. Un objeto olvidado por página multiplica el consumo por cientos.
- **No serializar de más.** `aBytes(doc)` arma el PDF entero en memoria; se usa solo para guardar.
  Para medir se usa `tamanoDoc`, que se actualiza al abrir y al guardar.
- **Deshacer con tope.** `instantanea()` copia el PDF serializado para poder deshacer. Desde
  `PDF_SIN_DESHACER` (80 MB; 24 en celular) no copia y devuelve `false`; la pantalla avisa una vez
  que esos cambios no se pueden deshacer. Las copias juntas no pasan de `TOPE_DESHACER`.
- **Original solo si hace falta.** La copia del archivo tal como vino sirve para revisar la firma
  digital; si no tiene firma se suelta enseguida.
- **Resultados de a uno.** Las ops que producen muchos archivos se piden por partes:
  `planDividir` devuelve los grupos de páginas y `parteDividida` arma uno por vez; `aImagen`
  devuelve una sola página. La pantalla las guarda a medida que llegan.

## Operaciones

Los índices de página empiezan en 0. Los rectángulos son `[x0, y0, x1, y1]` en puntos PDF.
`InfoDoc` es `{ paginas: { w, h, x0, y0 }[], titulo, seguridad? }`.

**Documento**

| Op | Devuelve | Notas |
| --- | --- | --- |
| `abrir({ datos })` | `InfoDoc` o `{ necesitaClave: true }` | transfiere `datos` |
| `clave({ clave })` | `InfoDoc` o `{ incorrecta: true }` | |
| `cerrar()` | `true` | suelta el documento y las copias |
| `guardar({ clave?, quitarClave? })` | `{ datos }` (el PDF) | actualiza `tamanoDoc` |
| `tamanoActual()` | tamaño en bytes | serializa el PDF entero: no usar en bucles |

**Ver y anotar** (una página por vez)

| Op | Devuelve |
| --- | --- |
| `render({ pagina, escala })` | `{ w, h, pixeles }` (RGBA) |
| `anotaciones({ pagina })` | `Anotacion[]` |
| `resaltar`, `texto`, `rectangulo`, `tinta`, `firma`, `censurar` | la `Anotacion` creada (`resaltar`: `null` si no había texto) |
| `editarTexto`, `estiloTexto`, `mover`, `ajustar` | la `Anotacion` cambiada |
| `borrar` | `true` |
| `aplicarCensura()` | índices de las páginas cambiadas |
| `censurasPendientes()` | cantidad |

**Campos de formulario** (`formulario.js`; el índice `i` es el orden de `getWidgets()` en la página)

| Op | Devuelve | Notas |
| --- | --- | --- |
| `campos({ pagina })` | `CampoForm[]` | tipo, nombre, rectángulo, valor, opciones, marcado |
| `completarCampo({ pagina, i, valor })` | `{ previo, campos }` | texto o lista; en letra automática fija un tamaño con margen (la tilde de la Ñ no se corta) |
| `alternarCampo({ pagina, i })` | `{ deshacer, campos }` | casilla o radio; `deshacer` = el índice a tocar para volver atrás |

**Copiar páginas** (`copiar.js`): dividir, extraer y unir copian también las anotaciones y los
campos con sus valores (graftPage solo copia el contenido). No viajan los Popup, las respuestas (IRT)
ni los links internos.

**Tablas** (`tablas.js`): "PDF a Word" arma tablas de Word con las tablas con bordes de la página
(líneas dibujadas → grilla → celdas combinadas → texto en cada celda). Las tablas sin bordes quedan como texto.

**Deshacer**: `instantanea()` → `boolean` (`false`: no se copió), `restaurar()` → `InfoDoc`, `olvidarInstantaneas()`.

**Páginas**: `rotarPagina`, `moverPagina`, `borrarPaginas`, `rotarRangos`, `borrarRangos`,
`reordenar`, `ajustarPaginas`, `marcaDeAgua`, `numerar`, `unir({ archivos })`,
`desdeImagenes({ imagenes, anexar, tamano? })`, `desdeHtml({ partes, hoja })` → `InfoDoc`.
`rotarRangos`, `borrarRangos` y `ajustarPaginas` agregan `cambiadas`. `tamanosMezclados()` → `boolean`.

**Exportar**

| Op | Devuelve | Notas |
| --- | --- | --- |
| `planDividir({ modo, valor })` | `number[][]` (grupos de páginas) | por rangos, cada N o por tamaño |
| `parteDividida({ grupo, clave? })` | `{ datos }` | una parte por llamada |
| `extraer({ rangos, clave? })` | `{ datos, paginas }` | |
| `aImagen({ i, dpi, formato })` | `{ datos }` (PNG o JPG) | una página por llamada |
| `aTexto()` | `string[]` (una por página) | |
| `aWord()` | `PaginaWord[]` (bloques de texto e imágenes) | el .docx se arma en la pantalla (`word.ts`) |
| `comprimir({ nivel })` | `InfoDoc & { antes, imagenes, achicadas }` | avisa avance por imagen |
| `limpiarDatos()` | `{ notas }` | metadatos, adjuntos y autores |
| `paginaParaOcr({ i, dpi })` | `{ png, conTexto, dpi }` | para hacerlo buscable |
| `agregarCapaTexto({ i, pdf })` | `true` | transfiere `pdf` |

Lo que devuelve exactamente cada una está en su firma en `motor.ts`.
