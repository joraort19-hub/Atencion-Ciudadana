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

## 2. Entrar al panel de administración (sin llave)

El panel de administración no tiene un enlace a la vista: se abre por el **acceso reservado** que se le indicó al administrador, y pide solo **usuario y contraseña**. No hace falta ninguna llave (token) de GitHub. Si alguien escribe la dirección del panel a mano, la página lo regresa al inicio.

**2.1 Cómo se guardan los cambios.** La página no tiene servidor, así que el panel no escribe en GitHub por su cuenta: prepara el archivo y usted lo sube con su propia cuenta de GitHub. Al guardar aparece el recuadro **«Listo para publicar: falta subirlo a GitHub»** con tres pasos:

1. **Descargue** el archivo (por ejemplo `catalogo.xlsx` o `textos.json`).
2. **Abrir GitHub en «carpeta»** abre GitHub justo en la carpeta correcta (con la sesión de su cuenta).
3. **Arrastre** el archivo a esa página (o use *choose your files*) y presione el botón verde **Commit changes**.

Después pulse **Ya lo subí**: el panel le avisa cuando la página quedó publicada (uno o dos minutos). Si hace varios cambios antes de subirlos, el recuadro los junta. Si su equipo le cambió el nombre al descargar (por ejemplo `catalogo (1).xlsx`), súbalo así: la publicación lo acomoda con el nombre de siempre. **Descartar** quita los cambios que todavía no subió.

**2.2 Primera vez o contraseña olvidada.** Si no existe el acceso, el panel muestra «Configurar el panel de administración»: elija usuario y contraseña (al menos 12 caracteres, con letras y números, sin contener el usuario) y suba el archivo `acceso.json` que le entrega, en la carpeta `contenido`. Tras cinco intentos fallidos, el panel hace esperar antes de dejar intentar de nuevo. Al pulsar **Salir**, el panel vuelve a quedar oculto; si hay cambios sin subir, primero lo avisa.

**2.3 Cambiar la contraseña.** En **Acceso**: la contraseña actual y la nueva. El panel le entrega el `acceso.json` nuevo; la contraseña nueva vale en cuanto lo suba.

**2.4 Guardar con un clic (opcional).** Si prefiere no descargar ni subir archivos, en **Acceso › Guardar con un clic** puede registrar una llave (token) de GitHub: *Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token*, solo para este repositorio, con **Contents: Read and write** y **Actions: Read and write**. La llave se guarda cifrada con su contraseña; úsela solo con una contraseña larga (16 caracteres o más). Desde ahí mismo se renueva o se quita. Si la llave vence, el panel sigue funcionando sin llave.

---

## 3. Usar el panel

| Sección | Qué hace |
|---|---|
| **Resumen** | Trámites publicados, fecha del catálogo, precisión del asistente y cómo terminó la última publicación. **Publicar de nuevo** abre GitHub para relanzar la publicación sin cambiar nada (ahí pulse **Run workflow**). |
| **Catálogo (Excel)** | **Descargar el Excel actual** para trabajarlo en su computadora y **Subir un Excel nuevo**. Antes de guardarlo, el panel lo revisa con las mismas reglas que la publicación y le muestra los errores con su hoja y renglón. |
| **Trámites** y **Áreas** | Buscar un registro, corregir sus campos y guardar. El cambio se aplica al Excel, que el panel le entrega para subirlo. |
| **Textos y datos** | Nombre y saludos del asistente, lo más consultado, WhatsApp y demás datos generales. |
| **Historial** | Cada cambio del catálogo y de los textos, con quién y cuándo. **Descargar** trae esa versión; **Restaurar** la prepara para volver a publicarla. |
| **Acceso** | Cambiar la contraseña, cerrar la sesión y, si quiere, registrar la llave opcional para guardar con un clic. |

Cuando sube el archivo y pulsa **Ya lo subí**, aparece el seguimiento de la publicación: **Publicando › ¡Publicado!** En uno o dos minutos la página ya tiene los cambios. Los equipos que la tengan abierta se actualizan solos y avisan «Se actualizó el catálogo de trámites»; si cambió la página misma, se actualizan solos al cambiar de pantalla o al dejar la pestaña.

**¿Olvidó la contraseña?** No se puede recuperar. En GitHub, abra `contenido/acceso.json`, bórrelo (*… › Delete file › Commit changes*) y, al abrir el panel por el acceso reservado, aparecerá «Configurar el panel de administración» para elegir usuario y contraseña nuevos (paso 2.2).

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

**Ciudadanía.** Escribe con sus palabras («se me venció la licencia», «no pasa la basura») o elige algo de «Lo más consultado». El asistente contesta con la ficha del trámite; con **Requisitos** puede marcar lo que ya tiene y obtener un **código de pre-chequeo**. **Llevármelo en el celular** muestra un QR con la ficha. La conversación se conserva mientras la pestaña siga abierta, y en la portada aparecen los últimos trámites consultados en ese equipo para retomarlos (se borran con un toque). En celulares y tabletas la conversación usa toda la pantalla: el cuadro para escribir queda abajo, en una sola cápsula con el micrófono y el botón de enviar, sin el aviso inferior ni el pie con el escudo; el **Aviso de privacidad**, los **Cambios del catálogo** y la versión (**Estado de la página**) siguen en **Más**. En computadora se ven como siempre.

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
| Subí el archivo y la página no cambió | Revise en **Actions** que la publicación haya terminado en verde. Si terminó en rojo, el resumen dice qué corregir. Asegúrese de haberlo subido en la carpeta que indicó el panel. |
| El panel dice que GitHub atiende 60 consultas por hora | Sin llave, GitHub limita las consultas desde una misma red (se renuevan cada hora). Mientras tanto el panel sigue funcionando: lee el Excel de la copia pública de GitHub, entrega los archivos para subir y, después de «Ya lo subí», vigila la página publicada y avisa «¡Publicado!» en cuanto cambia. Solo deja de mostrar la lista de publicaciones; puede verla en GitHub (pestaña *Actions*). |
| La llave opcional dejó de servir | Venció o se revocó: el panel sigue sin llave; puede registrar otra en **Acceso** (paso 2.4). |
| No se oye la lectura en voz | Suba el volumen y quite el modo silencio. Si el equipo no tiene voces en español, instálelas (Windows: *Configuración › Hora e idioma › Voz*; Android: *Configuración › Salida de texto a voz*; iPhone: *Ajustes › Accesibilidad › Contenido leído › Voces*). |
| Un equipo sigue mostrando lo anterior | Recargue la página o pulse **Actualizar** en el aviso de versión nueva; desde esta versión, los cambios de la página se aplican solos al cambiar de pantalla. |

---

## 9. Seguridad y privacidad

- **Sin llave no hay nada que robar.** El panel solo lee el repositorio público; publicar siempre pasa por su cuenta de GitHub, que es quien decide quién puede subir archivos.
- **La contraseña no queda a la vista.** De su usuario y contraseña se deriva una clave (PBKDF2-SHA256, un millón de vueltas) que solo sirve para comprobarlos y, si usa la llave opcional, para cifrarla con AES-GCM de 256 bits.
- **Use una contraseña difícil de adivinar.** El acceso cifrado está en el repositorio, a la vista; una contraseña larga y poco común (por ejemplo, tres o cuatro palabras sin relación con su trabajo, más números) es la mejor protección. Se cambia en **Acceso**.
- **Si usa la llave opcional,** que sea solo para este repositorio; si sospecha de ella, quítela en **Acceso** y revóquela en GitHub.
- **La ciudadanía no deja datos en ningún servidor.** Lo que escribe se contesta en su propio equipo; la página solo recuerda en ese equipo el tamaño de letra, el tema, la conversación de la pestaña abierta y los últimos trámites consultados, y todo se puede borrar.
- **Repositorio público o privado.** Con una cuenta gratuita, GitHub Pages solo publica repositorios públicos: el código y el Excel quedan a la vista (el catálogo ya es información pública). Para un repositorio privado hace falta GitHub Pro, Team o Enterprise.
