# Manual de Atención Ciudadana · versión light

Todo se hace desde el navegador, en github.com y en la propia página. No hace falta instalar nada ni saber programar.

**Contenido:** 1. Ponerla en línea · 2. Configurar el panel de administración · 3. Usar el panel · 4. Actualizar sin el panel · 5. Qué se revisa antes de publicar · 6. Volver a una versión anterior · 7. Uso diario · 8. Si algo sale mal · 9. Seguridad y privacidad

---

## 1. Ponerla en línea (una sola vez)

**1.1 Crear el repositorio.** En github.com, botón **New**. Nombre: por ejemplo `atencion-ciudadana`. Elija **Public** y pulse **Create repository**.

**1.2 Encender GitHub Pages.** En el repositorio: **Settings › Pages › Build and deployment › Source:** elija **GitHub Actions**. No hace falta elegir ninguna plantilla de las que GitHub sugiere: la página ya trae la suya.

**1.3 Subir los archivos.** En la pestaña **Code**, pulse **Add file › Upload files** (en un repositorio vacío, el enlace se llama *uploading an existing file*). Abra en su computadora la carpeta descomprimida, seleccione **todo su contenido** y arrástrelo a la página de GitHub. Son menos de 100 archivos, así que entran en una sola subida. Escriba un mensaje como «Primera versión» y pulse **Commit changes**.

> **Revise que se haya subido la carpeta `.github`**, que contiene la publicación automática. En Windows se ve como cualquier otra carpeta. En una Mac está oculta: en el Finder pulse **Cmd + Mayús + .** (punto) para verla antes de seleccionar todo.

**1.4 Esperar.** Pestaña **Actions**: la ejecución «Publicar la página» tarda dos o tres minutos. Cuando termina en verde, ábrala: el resumen muestra las direcciones.

| Para | Dirección |
|---|---|
| La ciudadanía (y el QR de las fichas) | `https://su-usuario.github.io/atencion-ciudadana/` |
| El personal de ventanilla | `https://su-usuario.github.io/atencion-ciudadana/#/ventanilla` |
| Un quiosco de pie | `https://su-usuario.github.io/atencion-ciudadana/#/?quiosco=1` |

---

## 2. Configurar el panel de administración (una sola vez)

El panel de administración no tiene un enlace a la vista: se abre por el **acceso reservado** que se le indicó al administrador, y pide **usuario y contraseña**. Si alguien escribe la dirección del panel a mano, la página lo regresa al inicio.

El panel guarda los cambios directamente en su repositorio de GitHub. Para eso necesita un **token**: un permiso que usted crea en GitHub y que solo sirve para este repositorio. El panel lo guarda **cifrado** con su usuario y contraseña; sin ellos no sirve de nada.

**2.1 Crear el token.** La primera vez que entre con su usuario y contraseña, el panel muestra «Conecte el panel con su repositorio» con el enlace directo. En GitHub:

1. **Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token.**
2. Nombre: «Panel Atención Ciudadana». Vencimiento: un año (anote la fecha).
3. **Repository access › Only select repositories** y marque solo este repositorio.
4. **Permissions › Repository permissions:** **Contents: Read and write** y **Actions: Read and write**.
5. **Generate token**, cópielo y péguelo en el panel (el nombre del repositorio ya viene escrito). Puede anotar cuándo vence el token: el panel le avisará tres semanas antes. Pulse **Guardar y entrar**.

**2.2 Desde cualquier equipo.** El token queda guardado cifrado en el repositorio: en adelante, en cualquier equipo basta con el acceso reservado y su usuario y contraseña. Tras cinco intentos fallidos, el panel hace esperar antes de dejar intentar de nuevo, y la sesión se cierra sola después de 30 minutos sin uso. Al pulsar **Salir**, el panel vuelve a quedar oculto.

**2.3 Cambiar la contraseña.** En **Acceso**: la contraseña actual y la nueva (al menos 12 caracteres, con letras y números, sin contener el usuario).

---

## 3. Usar el panel

| Sección | Qué hace |
|---|---|
| **Resumen** | Trámites publicados, fecha del catálogo, precisión del asistente y cómo terminó la última publicación. **Publicar de nuevo** relanza la publicación sin cambiar nada. |
| **Catálogo (Excel)** | **Descargar el Excel actual** para trabajarlo en su computadora y **Subir un Excel nuevo**. Antes de guardarlo, el panel lo revisa con las mismas reglas que la publicación y le muestra los errores con su hoja y renglón. |
| **Trámites** y **Áreas** | Buscar un registro, corregir sus campos y guardar. El cambio se aplica al Excel del repositorio. |
| **Textos y datos** | Nombre y saludos del asistente, lo más consultado, WhatsApp y demás datos generales. |
| **Historial** | Cada cambio del catálogo y de los textos, con quién y cuándo. **Descargar** trae esa versión; **Restaurar** la vuelve a publicar. |
| **Acceso** | Cambiar la contraseña, registrar un token nuevo cuando venza y cerrar la sesión. |

Cada vez que guarda, aparece el seguimiento de la publicación: **Guardado en GitHub › Publicando › ¡Publicado!** En uno o dos minutos la página ya tiene los cambios. Los equipos que la tengan abierta se actualizan solos y avisan «Se actualizó el catálogo de trámites».

**¿Olvidó la contraseña?** No se puede recuperar. En GitHub, borre el archivo `contenido/acceso.json`; al abrir el panel por el acceso reservado aparecerá «Configurar el panel de administración» para elegir usuario y contraseña nuevos con un token nuevo.

---

## 4. Actualizar sin el panel

**El catálogo.** Descargue `catalogo/catalogo.xlsx`, edítelo en Excel y súbalo a la carpeta `catalogo` con el mismo nombre (**Add file › Upload files**). En el mensaje escriba qué cambió («Nuevos costos del Registro Civil»): aparece en la página «Cambios del catálogo». Reglas que importan:

- No cambie el nombre de las hojas ni de los encabezados (el renglón guinda). La hoja «Instrucciones» explica cada una.
- El **ID** de un trámite, de un área o de una guía no se cambia nunca. Para un trámite nuevo use el siguiente ID libre.
- Para dejar de publicar un trámite sin borrarlo, ponga **0** en «Publicado».
- Los requisitos van numerados (1. 2. 3.), uno por renglón dentro de la celda (**Alt + Enter**): así la ventanilla puede marcarlos.

**Textos y datos.** En la carpeta `contenido`, abra el archivo, pulse el **lápiz** y al terminar **Commit changes**. Cuide las comillas y las comas: si el archivo queda mal escrito, la publicación se detiene y lo dice.

| Archivo | Qué cambia |
|---|---|
| `textos.json` | Las frases del asistente. Cuando hay varias entre corchetes, el asistente las alterna. `{momento}` se vuelve «Buenos días», «Buenas tardes» o «Buenas noches». |
| `frecuentes.json` | «Lo más consultado» de la vista ciudadana y los frecuentes de la ventanilla. |
| `configuracion.json` | Institución, WhatsApp, correo para «Reportar un dato incorrecto» (vacío = sin botón) y segundos del quiosco. |
| `privacidad.json` | El aviso de privacidad. |
| `acceso.json` | El acceso cifrado del panel. No se edita a mano. |

---

## 5. Qué se revisa antes de publicar

| Revisión | Si falla |
|---|---|
| Que estén todas las hojas y encabezados, que los ID no se repitan y que cada trámite tenga nombre y un área que exista | Se detiene y dice la hoja y el renglón. |
| Las 250 frases de la hoja «Frases de control» (por ejemplo «se me venció la licencia») deben llevar a su trámite | Si menos del 95 % acierta, se detiene: algún cambio confundió al asistente. |
| Que el asistente siga contestando igual que la versión 2.1 | Se detiene (solo cambia si alguien modifica el programa). |
| Que la página no pese de más | Se detiene. |

En todos los casos **la página anterior sigue en línea**, sin cambios. Además de errores, el resumen puede traer avisos (por ejemplo, un trámite sin requisitos numerados); los avisos no detienen la publicación.

---

## 6. Volver a una versión anterior

- **Con el panel:** **Historial › Restaurar** en la versión que quiere recuperar.
- **Sin el panel:** pestaña **Actions › Restaurar una versión del catálogo › Run workflow**, escriba el código de la versión (lo muestra la página «Cambios del catálogo», por ejemplo `4a56ab1`) y pulse **Run workflow**.

No se borra nada: la versión equivocada queda en el historial por si hace falta.

---

## 7. Uso diario

**Ciudadanía.** Escribe con sus palabras («se me venció la licencia», «no pasa la basura») o elige algo de «Lo más consultado». El asistente contesta con la ficha del trámite; con **Requisitos** puede marcar lo que ya tiene y obtener un **código de pre-chequeo**. **Llevármelo en el celular** muestra un QR con la ficha. La conversación se conserva mientras la pestaña siga abierta, y en la portada aparecen los últimos trámites consultados en ese equipo para retomarlos (se borran con un toque).

**Ventanilla.** Escriba lo que pide la persona, el número del trámite o su código de pre-chequeo (como `158-AC-7T`): la ficha se abre con las casillas que la persona ya marcó. Entregue **Lo que le falta** (media hoja) o el **PDF**; **QR para la persona** le permite llevarse la ficha. La estrella junto al título guarda favoritos en ese equipo; «Consultados hoy» se borra solo cada día. En **Más › Datos de este módulo** se anota el nombre y el módulo que se imprimen en el PDF. Con la tecla **?** aparecen los atajos de teclado.

**Quiosco.** **Más › Modo quiosco** (o la dirección con `?quiosco=1`): botones grandes, pantalla completa donde el equipo lo permite y regreso solo a la portada tras un rato sin uso. Para salir, mantenga presionado el título de la barra 3 segundos. En iPad, use además el **Acceso guiado** de iPadOS.

**Instalar como aplicación.** En la portada, **Instalar la aplicación** (o *Más › Instalar en este equipo*). En Chrome, Edge y Android aparece el aviso del navegador: pulse **Instalar**. En iPhone y iPad: botón **Compartir** de Safari › **Agregar a inicio** › **Agregar** (la página muestra los pasos). En una Mac con Safari: *Archivo › Agregar al Dock*. Ya instalada, se abre a pantalla completa desde el icono del escudo, respeta la muesca y la barra de estado del iPhone y funciona sin internet; el botón deja de aparecer.

**Escuchar en voz alta.** Cada ficha trae el botón **Escuchar el trámite**, y cada respuesta del asistente un botón con bocina. Se usan las voces en español que tenga el equipo (en Edge y Chrome hay voces naturales; en iPhone y iPad, Paulina o Mónica, y en *Ajustes › Accesibilidad › Contenido leído* se pueden descargar voces mejoradas). El botón de la bocina en la barra elige la voz, la velocidad y si el asistente lee solo cada respuesta. La página también funciona con los lectores de pantalla del equipo: VoiceOver (iPhone, iPad y Mac), TalkBack (Android), Narrador y NVDA (Windows).

**PDF e impresión.** En la ficha, **Descargar PDF** guarda la ficha; en celulares y tabletas abre el menú de compartir para guardarla en Archivos, mandarla por WhatsApp o imprimirla. **Imprimir** imprime solo esa ficha (o la guarda como PDF desde el cuadro de impresión). El PDF trae un código QR para volver a abrir y escuchar el trámite.

**Temas.** El botón redondo de la barra elige la apariencia: Automático, Claro, Atardecer, Cristal, Noche, Gala o Alto contraste. **Aa** cambia el tamaño de la letra.

**Sin internet.** Después de abrirla una vez con internet, la página funciona sin conexión con el último catálogo guardado. Al volver la conexión se pone al día sola. El panel de administración sí necesita internet.

---

## 8. Si algo sale mal

| Qué pasa | Qué hacer |
|---|---|
| La ejecución de **Actions** termina en rojo con «Falta encender GitHub Pages» | Haga el paso 1.2 y, en la ejecución, pulse **Re-run all jobs**. |
| La pestaña **Actions** no muestra «Publicar la página» | No se subió la carpeta `.github`. Súbala (paso 1.3). |
| La ejecución termina en rojo por el Excel | Abra la ejecución: el resumen dice la hoja, el renglón y qué corregir. |
| La dirección da «404» | La primera publicación aún no termina, o Pages no está encendido. Espere a que **Actions** termine en verde. |
| El panel dice que GitHub ya no acepta el token | Venció o se revocó. Al entrar, el panel pide uno nuevo (paso 2.1). |
| No se oye la lectura en voz | Suba el volumen y quite el modo silencio. Si el equipo no tiene voces en español, instálelas (Windows: *Configuración › Hora e idioma › Voz*; Android: *Configuración › Salida de texto a voz*; iPhone: *Ajustes › Accesibilidad › Contenido leído › Voces*). |
| Un equipo sigue mostrando lo anterior | Recargue la página; los cambios llegan solos en uno o dos minutos. |

---

## 9. Seguridad y privacidad

- **Ni la contraseña ni el token quedan a la vista.** De su usuario y contraseña se deriva una clave (PBKDF2-SHA256, un millón de vueltas) que solo sirve para comprobarlos y para cifrar el token con AES-GCM de 256 bits. El token solo vive descifrado en la memoria de la pestaña mientras la sesión está abierta.
- **Use una contraseña difícil de adivinar.** El acceso cifrado está en el repositorio, a la vista; una contraseña larga y poco común (por ejemplo, tres o cuatro palabras sin relación con su trabajo, más números) es la mejor protección. Se cambia en **Acceso**.
- **El token solo sirve para este repositorio** y solo para guardar archivos y lanzar la publicación. Si sospecha de él, revóquelo en GitHub y registre uno nuevo.
- **La ciudadanía no deja datos en ningún servidor.** Lo que escribe se contesta en su propio equipo; la página solo recuerda en ese equipo el tamaño de letra, el tema, la conversación de la pestaña abierta y los últimos trámites consultados, y todo se puede borrar.
- **Repositorio público o privado.** Con una cuenta gratuita, GitHub Pages solo publica repositorios públicos: el código y el Excel quedan a la vista (el catálogo ya es información pública). Para un repositorio privado hace falta GitHub Pro, Team o Enterprise.
