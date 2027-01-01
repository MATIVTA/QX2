# QX2: desafío diario de PAES X

Este repositorio publica cada día un desafío en el canal #desafios del servidor de Discord PAES X y, doce horas después, revela la respuesta. El desafío, la revelación, el ranking y los anuncios los hace un bot que corre en GitHub Actions con trabajos cortos programados. No hay servidor propio. Los comandos con barra (`/duelo`, `/ensayo`, `/herramientas`, `/puntaje`, `/estudio`) son un prototipo aparte (ver `vivo.yml` abajo).

Repositorio público: aquí nunca van tokens ni datos de miembros (ids, usuarios, puntajes). Los datos del ranking viven en el canal privado #ranking-datos.

## Cómo funciona

1. El bot toma la primera pregunta de `queue.csv` (cola manual). Si está vacía, toma la siguiente del banco de preguntas DEMRE y de preuniversitarios (`bank_queue_*.csv`) en el orden que fija `banco_estado.json`: ese orden se sortea **una sola vez** y queda guardado, así que las preguntas salen al azar, cada una una sola vez y ninguna se repite hasta agotar el banco. El orden está intercalado por materia, para que no salgan dos de la misma materia seguidas. `banco_estado.json` guarda además el registro de ids ya publicados y la lista de ids descartados por ser la misma pregunta que otro: el banco trae el mismo enunciado con ids distintos (el mismo ítem aparece en el ensayo de biología, el de química y el de física de PDV, por ejemplo), así que el orden se arma con un solo id por texto idéntico. La comparación es de texto exacto —minúsculas, sin tildes, sin puntuación y con los espacios colapsados—, nunca por parecido: dos preguntas que se parecen son dos preguntas.
2. Publica la imagen de la pregunta sin alterar, con una línea de fuente (nombre, prueba, número y link) y una encuesta A/B/C/D de 12 horas. Crea un hilo de debate.
3. Guarda en `state.json` cuál es el desafío pendiente y su respuesta.
4. A las 12 horas, revela la respuesta, cita la pauta oficial y cierra la encuesta.

Reglas fijas: la respuesta solo sale de una clave publicada o verificada; siempre se acredita la fuente; el ranking es voluntario (rol Ranking) o solo agregado; no se publica una pregunta cuya respuesta o fuente no estén claras.

## Qué hace que funcione aunque algo se atrase

El workflow se llama **Quiz diario (v2)** y su modo normal es **auto**. Cada vez que corre, el modo auto revisa el estado y completa lo que falte:

- Si hay un desafío pendiente con 11,5 horas o más, **revela** la respuesta.
- Si ya pasaron las 08:07 (hora de Chile) y hoy no hay publicación del bot en #desafios, y no queda uno pendiente, **publica**.
- Si ya se publicó hoy, o aún no es la hora, no hace nada.
- Al final revisa que todos los humanos tengan el rol Miembro.

Por eso da igual que una ejecución llegue tarde o no llegue: la siguiente la completa. Se acepta un atraso de horas, pero el desafío del día sale el mismo día. El modo auto usa la hora real de Chile, así que no hay que tocar nada con el cambio de horario.

Las ejecuciones no se pisan entre sí (hay una cola: `concurrency` en el workflow).

## Qué lo dispara (dos formas independientes)

1. **GitHub cron** en `.github/workflows/quiz_v2.yml` (11:07 UTC, 23:07 UTC y cada hora al minuto 17). GitHub los retrasa o se salta algunos, por eso no se confía solo en él.
2. **cron-job.org** (servicio gratuito, sin tarjeta): cada hora al minuto 27 llama a la API de GitHub y lanza el workflow en modo auto. La cuenta está a nombre de matitruji41@gmail.com. Usa un token de GitHub llamado "QX2 disparador externo" que solo puede lanzar workflows de este repositorio (permiso Actions, lectura y escritura) y **vence el 5 de diciembre de 2027**.

### Renovar el token (antes del 5 de diciembre de 2027)

1. GitHub, Settings, Developer settings, Fine-grained tokens, crear uno nuevo: solo el repositorio QX2, permiso Actions en lectura y escritura, vencimiento a 1 año.
2. En https://console.cron-job.org entra al cronjob "QX2 quiz auto", pestaña Advanced, y cambia el valor del header Authorization por `Bearer TU_TOKEN_NUEVO`.
3. Usa "Test run" y confirma en la pestaña Actions que apareció una ejecución nueva.
4. Borra el token viejo en GitHub.

## Ejecutar algo a mano

GitHub, pestaña **Actions**, workflow **Quiz diario (v2)**, botón **Run workflow**, elige el modo:

| Modo | Para qué sirve |
| --- | --- |
| `auto` | El normal. Publica o revela lo que falte. Es seguro lanzarlo cuando quieras. |
| `publish` | Fuerza publicar el siguiente desafío ahora (aunque ya haya uno hoy). |
| `reveal` | Fuerza revelar el desafío pendiente ahora. |
| `rolecheck` | Prueba en seco del rol Miembro, no cambia nada. |
| `rolesweep` | Da el rol Miembro a quien falte. |
| `ranktest` | Prueba de lectura y escritura del almacén privado del ranking. |
| `fixlink`, `fixrank` | Correcciones puntuales de mensajes del bot. |

## Qué se edita

- `queue.csv`: cola manual (imagen y letra de la respuesta). Va primero que el banco.
- `bank_queue_*.csv`: banco de preguntas. Cada fila lleva fuente, link y recortes. No cambies respuestas sin la clave oficial.
- `.github/workflows/quiz_v2.yml`: horarios y canales (`CHANNEL_ID` es #desafios, `RANKING_STORE_CHANNEL_ID` es #ranking-datos).
- `index.js`: la lógica del bot.
- El token del bot de Discord está en Settings, Secrets and variables, Actions, secreto `DISCORD_TOKEN`. Nunca lo pegues en el código.

## Si algo se detiene

1. Mira la pestaña **Actions**. ¿Hay ejecuciones recientes del workflow Quiz diario (v2)? Si no hay ninguna en más de 2 horas, revisa en cron-job.org que el cronjob esté activo y su historial sin errores (401 o 403 significa token vencido o mal puesto).
2. Si hay ejecuciones en rojo, abre la última y lee el paso "Ejecutar el bot". Causas típicas: token de Discord inválido (revisa el secreto), el bot sin permiso en el canal, o la cola sin preguntas.
3. Si hoy no salió el desafío, lanza a mano el modo `auto`. Si sigue sin salir, usa `publish`.
4. Si no salió la respuesta de ayer, lanza `reveal`.
5. Si la cola se acabó, agrega filas a `queue.csv` o revisa que quede algo en `bank_queue_*.csv`.
6. Si GitHub desactiva los workflows por inactividad del repositorio (aparece un aviso en Actions), pulsa el botón para activarlos de nuevo.

El tablero de ensayos, el scraper de DEMRE y los avisos viven en el repositorio PAES-X, con sus propios workflows.

## Qué hay en este repositorio

| Ruta | Para qué sirve |
| --- | --- |
| `index.js`, `quiz_v2.yml` | Desafío diario, revelación y ranking (modo `auto`). |
| `queue.csv`, `bank_queue_*.csv` | Cola manual y banco de preguntas con fuente y link. |
| `banco_estado.json` | Orden sorteado una sola vez del banco, registro de ids ya publicados e ids descartados por repetir el texto de otro. No se edita a mano. |
| `state.json` | Estado del desafío pendiente. No se edita a mano. |
| `challenges/` | Imágenes de desafíos ya publicados (incluye pruebas antiguas). Se pueden limpiar los duplicados. |
| `anunciar.js`, `anuncios/*.json`, `anunciar.yml` | Anuncios y embeds en Discord. Al subir un JSON a `anuncios/` el workflow lo publica una sola vez (si el JSON trae `canal`, va a ese canal, si no, a #anuncios). |
| `herramientas/` | Las 4 herramientas web (simulador, calculadora de puntaje, repaso espaciado y Arcade), servidas por GitHub Pages: https://mativta.github.io/QX2/herramientas/ |
| `carreras2027.json` | Datos de la calculadora de puntaje: 2.174 programas-sede de las 47 universidades (Oferta Definitiva Admisión 2027). Lo usan `live.js` y `herramientas/puntaje.html`. |
| `extraer_oferta.py` | Extrae ese JSON desde el PDF oficial de la Oferta Definitiva (una fila por programa-sede, con validación de que las ponderaciones suman 100%). |
| `live.js`, `vivo.yml` | Prototipo de bot con comandos con barra. Corre como servicio continuo sobre Actions, así que tiene riesgo con los términos de GitHub. No ampliar. Detalle en `CONTINUIDAD.md`. |
| `biblioteca.js`, `fixmsgs.js`, `canjear.js`, `apps-script.gs` | Utilidades manuales (embeds de biblioteca, correcciones de mensajes del bot, canje de Pro, Google Apps Script). `canjear.js` está desactivado hasta tener sus secretos. |
| `ping.yml` | Prueba de workflows, no hace nada. |
| `revisar_anuncios.yml`, `canales.yml`, `leer_mensaje.yml`, `borrar.yml`, `publicar_staff.yml` | Workflows manuales de revisión y mantenimiento. Detalle abajo. |
| `CONTINUIDAD.md` | Qué es estable, qué es prototipo, cómo seguir sin ayuda de nadie. Léelo primero. |

## Workflows de mantenimiento (manuales)

Todos se lanzan desde la pestaña Actions, botón Run workflow. Existen para poder revisar y arreglar el servidor sin una sesión de Discord abierta.

| Workflow | Para qué sirve |
| --- | --- |
| `revisar_anuncios.yml` | Lista los últimos mensajes de un canal: id, fecha, autor, embed, votos de encuesta y reacciones. El campo `canal` acepta varios ids separados por coma. No publica ni borra nada. |
| `canales.yml` | Lista todos los canales del servidor con su id, tipo y categoría. Sirve para auditar la estructura sin entrar a Discord. |
| `leer_mensaje.yml` | Lee uno o varios mensajes puntuales de un canal y muestra su texto completo, incluidos los mensajes de componentes V2 (los tableros y embeds nuevos, que no usan `content`), sus botones y su bandera. El campo `mensajes` acepta ids separados por coma. |
| `borrar.yml` | Borra un mensaje del bot por canal e id. Solo borra mensajes del bot; no toca mensajes de personas. |
| `publicar_staff.yml` | Publica en el canal privado del staff el texto guardado en el secreto `STAFF_MSG`. Se usa para rotar claves del staff: el texto no queda en el repositorio. |
| `biblioteca.yml` | Publica o actualiza los embeds de las cinco bibliotecas de materia (`biblioteca.js`). Edita el mensaje que ya existe; nunca publica uno nuevo. |

## Mapa de repositorios (cuenta MATIVTA)

- **QX2** (este): desafío diario, anuncios, herramientas web (Pages).
- **PAES-X**: avisos de fechas en #eventos-paes y tablero de ensayos.
- Otros repos (`QUIZ-X`, `ssss`, `VMATIV`) no se usan.
