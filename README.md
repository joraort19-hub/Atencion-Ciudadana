# Atención Ciudadana · versión light

Página de orientación sobre los **trámites y servicios del H. Ayuntamiento de Acapulco de Juárez**. Un asistente con el escudo del Ayuntamiento atiende a la ciudadanía con un trato amable: la persona escribe con sus palabras lo que necesita y recibe los requisitos, el costo, el horario y a dónde acudir.

Es una **página fija**: no necesita servidor ni base de datos. Se publica gratis en **GitHub Pages**, el catálogo vive en **un archivo de Excel** de este repositorio y se administra desde la propia página con **usuario y contraseña**.

![Vista ciudadana](docs/imagenes/01-vista-ciudadana.jpg)

## Qué trae

| Pantalla | Dirección | Para quién |
|---|---|---|
| Vista ciudadana | `…/#/` | La ciudadanía. Conversación con el asistente, fichas, pre-chequeo de requisitos, QR para llevarse la ficha y modo quiosco para pantallas de pie. |
| Ventanilla | `…/#/ventanilla` | El personal. Buscador, ficha completa, requisitos marcables, media hoja «lo que le falta», PDF, QR, favoritos, historial del día y atajos de teclado. |
| Administración | Acceso reservado | Solo el administrador, con usuario y contraseña: sube o corrige el catálogo, cambia textos y datos, ve el historial y restaura versiones. |
| Cambios del catálogo | `…/#/cambios` | Qué trámites se agregaron, cambiaron o quitaron en cada actualización. |
| Estado · Privacidad | `…/#/estado` · `…/#/privacidad` | Versión publicada y lo poco que la página guarda en el equipo. |

- **Todo se contesta dentro del equipo de quien la usa**: lo que se escribe no viaja a ningún servidor. Después de la primera visita funciona **sin internet**.
- **El asistente** es el de la versión 2.1 (contesta igual en 4,529 preguntas de prueba) con conocimiento ampliado: 107 sinónimos, 19 orientaciones y 250 frases de control; acierta al primer intento en el 99.3 % de 146 preguntas reales.
- **Seis apariencias** con la paleta del manual de identidad (guinda, guinda oscuro, dorado y beige) y la letra **Avenir**: Claro, Atardecer, Cristal, Noche, Gala y Alto contraste, más Automático (claro de día, atardecer al caer el sol y noche después).
- **Funciona en** PC (Chrome, Edge, Firefox, Safari), Android y **iPhone y iPad con iOS 15 o posterior**.
- **Se instala como aplicación** desde la propia página: el botón **Instalar la aplicación** de la portada (o *Más › Instalar en este equipo*) la instala con un toque en Chrome, Edge y Android, y en iPhone y iPad muestra los pasos de *Compartir › Agregar a inicio*. Instalada, abre a pantalla completa con el escudo como icono y funciona sin internet.
- **Inclusiva:** cada ficha y cada respuesta se pueden **escuchar en voz alta** con las voces en español del propio equipo, y la página funciona con los lectores de pantalla (VoiceOver, TalkBack, Narrador, NVDA). La ficha se **descarga en PDF** o se **imprime** desde cualquier equipo; el PDF trae un código para volver a escucharla.

![Los seis temas](docs/imagenes/02-temas.jpg)

## Ponerla en línea (una sola vez, unos 10 minutos)

1. **Cree el repositorio.** En github.com: **New** › nombre (por ejemplo `atencion-ciudadana`) › **Public** › **Create repository**.
2. **Encienda GitHub Pages.** En el repositorio: **Settings › Pages › Build and deployment › Source: GitHub Actions**.
3. **Suba los archivos.** Pestaña **Code › Add file › Upload files**. Arrastre **todo el contenido** de esta carpeta, incluida la carpeta `.github` (son menos de 100 archivos: entran en una sola subida) y pulse **Commit changes**.
4. **Espere dos o tres minutos.** En la pestaña **Actions**, «Publicar la página» termina en verde y su resumen muestra las direcciones, por ejemplo `https://su-usuario.github.io/atencion-ciudadana/`.

Después entre a la administración por el acceso reservado, con su usuario y contraseña: la primera vez, el panel le pide conectar el repositorio con un token de GitHub (se guarda cifrado). El **[manual](docs/manual.md)** explica cada paso con detalle.

> Si en el paso 4 la ejecución termina en rojo con el aviso «Falta encender GitHub Pages», haga el paso 2 y pulse **Re-run all jobs**. Con una cuenta gratuita, GitHub Pages solo publica repositorios **públicos**.

## Cómo se actualiza

| Quiero… | Desde el panel de administración | Sin el panel |
|---|---|---|
| Subir un catálogo nuevo | **Catálogo (Excel) › Subir un Excel nuevo** (se revisa antes de guardarse) | Subir `catalogo/catalogo.xlsx` con el mismo nombre |
| Corregir un trámite o un área | **Trámites** o **Áreas** | Editar el Excel y subirlo |
| Cambiar saludos, lo más consultado, WhatsApp | **Textos y datos** | Editar `contenido/*.json` con el lápiz de GitHub |
| Volver a una versión anterior | **Historial › Restaurar** | **Actions › Restaurar una versión del catálogo** |

Cada cambio se publica solo en uno o dos minutos. Antes de publicar, GitHub **revisa el Excel** (y si hay un error dice la hoja y el renglón), **repite 250 preguntas de prueba** y **mide el peso de la página**; si algo está mal, se detiene y **la página anterior sigue en línea**.

![Ventanilla y celular](docs/imagenes/03-ventanilla-y-celular.jpg)

## Para quien programa

```bash
npm ci
npm run dev        # prepara los datos y abre la página en http://localhost:5173
npm run pruebas    # asistente idéntico a la 2.1, catálogo vigente y rapidez
npm run compilar   # revisa el Excel, compila en dist/ y arma el service worker
```

| Carpeta | Qué hay |
|---|---|
| `catalogo/` | El Excel del catálogo (la «base de datos»). |
| `contenido/` | Textos, lo más consultado, configuración, aviso de privacidad y el acceso cifrado del panel. |
| `motor/` | El asistente, el buscador y la ficha en PDF de la versión 2.1, más el catálogo en memoria. |
| `src/` | Las pantallas (React 19 + TypeScript); el asistente corre en un Web Worker y el panel de administración se descarga solo cuando se abre. |
| `herramientas/` | Lectura y revisión del Excel, registro de cambios, service worker y presupuesto de peso. |
| `pruebas/` | Pruebas automáticas y las respuestas de referencia de la versión 2.1. |
| `.github/workflows/` | Publicación automática y vuelta atrás. |

Basado en Atención Ciudadana 2.1. Autoría: ver `AUTORIA.txt`.
