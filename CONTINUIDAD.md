# Continuidad de PAES X (QX2)

## Estado real: qué es estable y qué es prototipo

**Estable (jobs programados cortos, uso normal del repo):**
- Desafío diario, reveal y ranking diario (quiz_v2.yml, disparado por cron-job.org + modo `auto`).
- Anuncios en #anuncios (anunciar.yml, corre al subir `anuncios/*.json`).
- Avisos de fechas en #eventos-paes (repo PAES-X, scrapers + bot.py).

**Prototipo, con riesgo de términos:**
- `vivo.yml` mantiene un bot de Discord (slash commands /duelo, /ensayo, /herramientas, /estudio) con jobs de ~345 min encadenados y cron horario. Es un servicio continuo sobre runners de GitHub Actions. Los términos de GitHub restringen cargas desproporcionadas o fuera de producción/testing/deploy del repo, así que puede haber restricción de la cuenta. No es infraestructura permanente. No se debe extender ni copiar este bucle.
- Mientras se decide el reemplazo, sigue funcionando tal cual. Si GitHub lo limita, solo se caen los slash commands; el desafío, reveal, ranking y avisos no dependen de él.

## Alternativa por demanda sin costo (por evaluar)
Los slash commands pueden responder vía "Interactions Endpoint URL" (HTTP) en vez de gateway permanente. Se ejecuta solo cuando alguien usa un comando. Opciones en planes gratis: Cloudflare Workers, Vercel o Deno Deploy. Requisitos que debe crear Matías (cuentas, sin gastar):
1. Cuenta gratis en Cloudflare (o Vercel/Deno).
2. Copiar la "Public Key" de la app en el Discord Developer Portal y pegarla como secret del Worker (nunca en chat ni repo).
3. Pegar la URL del Worker en "Interactions Endpoint URL" de la app.
Limitaciones: respuesta en 3 s (usar respuesta diferida), sin estado en memoria (/duelo y /estudio necesitarían almacenamiento KV y mensajes programados; /ensayo y /herramientas son triviales).

## Herramientas web: ya viven en tu GitHub (independientes de Instinct)
Se sirven con GitHub Pages desde este repo (rama main, raíz), gratis y con tu cuenta:
- Simulador de ensayos: https://mativta.github.io/QX2/herramientas/sim.html
- Arcade: https://mativta.github.io/QX2/herramientas/arcade.html
- Repaso espaciado: https://mativta.github.io/QX2/herramientas/repaso.html
- Calculadora de puntaje (77 carreras, oferta DEMRE Admisión 2027): https://mativta.github.io/QX2/herramientas/puntaje.html

Cada una es un solo archivo HTML en `herramientas/`, sin llamadas a servicios externos, salvo un contador de visitas sin cookies (GoatCounter, cuenta paesx-arcade) que solo se agrega al Arcade. El progreso de cada persona se guarda en su propio navegador (localStorage). Para cambiar algo: edita el archivo en GitHub (lápiz) y haz commit; en 1 a 2 minutos queda publicado. Si algún día Pages falla, el mismo HTML se puede abrir desde el computador (doble clic) o subir a Cloudflare Pages o Netlify (gratis).
Los enlaces antiguos de Instinct siguen funcionando mientras Instinct exista, pero ya no hacen falta. Los anuncios #anuncios publicados antes (simulador y calculadora) conservan el enlace antiguo; los nuevos usan Pages.

## Qué sigue dependiendo de Instinct
- Los agentes que generan y revisan contenido nuevo (bancos, anuncios programados, Notion). Lo ya publicado y el bot no los necesitan para funcionar.
- El Notion y los Files privados de venta están en tu cuenta de Notion o en Instinct. Exporta el Notion con "Exportar" si quieres respaldo propio.

## Migración opcional del bot a Cloudflare Workers
1. Crea cuenta gratis en Cloudflare.
2. En el Developer Portal de Discord copia la Public Key de la app.
3. Crea un Worker, pega la Public Key como secret `DISCORD_PUBLIC_KEY` y el token como secret `DISCORD_TOKEN` (nunca en chat ni repo).
4. Pega la URL del Worker en "Interactions Endpoint URL".
5. Los comandos sin estado (/ensayo, /herramientas, /puntaje) se portan directo; /ensayo-rapido, /duelo y /estudio necesitan KV. Mientras no se haga, vivo.yml sigue como prototipo.

## Reglas
- Claves solo verificadas o publicadas, con fuente.
- Sin datos de miembros en archivos públicos ni logs; viven en #ranking-datos.
- Secrets nunca en chat ni repo. /canjear (canjear.js) está desactivado hasta que existan PREMIUM_WEBHOOK_URL, PAYHIP_PRODUCT_SECRET y PRO_ROLE_ID.
- No borrar canales ni nada de #pruebas.

## Actualizaciones del 7 dic
- Arcade v2 (231 desafíos, con óptica: espejos y lentes) ya reemplazó a `herramientas/arcade.html` en la misma URL.
- `/puntaje` permite elegir entre los 2.174 programas-sede de las 47 universidades con los datos de `carreras2027.json`, extraídos de la Oferta Definitiva de Carreras, Vacantes y Ponderaciones, Admisión 2027 (DEMRE y Mineduc), cada fila con su página impresa. La calculadora web (`herramientas/puntaje.html`) carga ese mismo JSON con fetch (más `herramientas/carreras2027.json` y `herramientas/carreras2027.js`, que son el mismo contenido para que funcione con doble clic). Para Admisión 2028: bajar el PDF nuevo de acceso.mineduc.cl, correr `python3 extraer_oferta.py oferta-2028.pdf carreras2027.json` (el script lee el PDF, imprime el informe de validación y reescribe el JSON) y copiar el resultado a `carreras2027.json`, `herramientas/carreras2027.json` y `herramientas/carreras2027.js` (este último con `window.CARRERAS2027 = ` delante).

## Actualizaciones del 7 dic (tarde)

- Arcade v3 en herramientas/arcade.html: 231 desafíos, 14 modos y 3 modos especiales (Contrarreloj, Supervivencia, Racha súbita). Se corrigió el texto de la pregunta de óptica con el objeto en el foco del espejo cóncavo ("La imagen se forma en el infinito"). El anuncio 005 menciona los 3 modos.
- Migración de progreso: el progreso de las herramientas vive en el localStorage del navegador y es por origen. Lo que se guardó en los links viejos (files.instinct.com) no aparece en mativta.github.io. Los links viejos siguen activos y no se retiran. Qué se reinicia al pasar a Pages: marcas del Arcade y perfil de Puntaje (puntajes y meta). Repaso espaciado se puede migrar: en la URL vieja usa "Copiar mi progreso" y en la de Pages pega el texto y usa "Cargar progreso" (conserva fechas, intervalos y racha; probado con exportar, borrar e importar en Pages). Nota: las páginas viejas corren en un iframe aislado que puede no guardar datos entre sesiones, así que puede que no haya nada que migrar.
- Pasada funcional en Pages (7 dic): calculadora (ingresar puntajes y ver ranking de 77 carreras), simulador (mini ensayo de 10 preguntas hasta resultados y diagnóstico por eje) y repaso (sesión de tarjetas, calificar, exportar e importar) funcionan.

## Actualizaciones del 7 dic (noche)

- Rediseño arcade de las 4 herramientas (simulador, calculadora, repaso, Arcade v4 con 13 laboratorios) subido a herramientas/ en las mismas URLs de Pages. Verificado en vivo.
- #paginas-de-practica: el embed original lo hizo Matías con Discohook (publicado por la app PAES X), no se puede editar desde nuestro bot. Se auditaron sus 12 links el 7 dic (todos vivos). Se agregó un segundo embed de nuestro bot con 3 páginas oficiales o gratuitas: DEMRE (pruebas oficiales), Mineduc (material de preparación) y ensayos UOH. Revisar estos links cada cierto tiempo (cada 1 o 2 meses y antes de cada admisión).
- anunciar.js ahora acepta el campo `canal` (id de canal) en el JSON de anuncios/ para publicar en otro canal distinto de #anuncios. Sin ese campo publica en #anuncios. Es idempotente por título dentro de cada canal.
- Arcade v4.1 (7 dic noche): corrige la tabla periódica y la tolerancia de las respuestas de funciones, y mejora circuitos, espejos y caída libre tras revisión por pares. Mismo archivo herramientas/arcade.html.

## Arcade v5 (7 dic, noche)

- `herramientas/arcade.html` ahora es la v5: óptica interactiva (lente convergente y divergente, espejo cóncavo, convexo y plano, y refracción) con modo libre y modo desafío, puntos, niveles, sonido opcional, pantalla completa y fuentes embebidas para que se vea igual en Android, iOS y PC. Son 11 laboratorios, 231 desafíos y 14 tipos de juego. El anuncio 005 dice 11 laboratorios.
- Verificado en vivo en escritorio y en ancho de 390 px. Desde v5.1 los íconos del encabezado (sonido y pantalla completa) son SVG, así que se ven igual en cualquier celular. v5.2 agrega preguntas cualitativas por zona en lentes y espejos y aclaraciones de óptica.

## #paginas-de-practica

- El mensaje original de PAES X lo armó Matías con Discohook y JSON de Gemini (lo publicó la app llamada PAES X). El segundo embed (anuncio 009) es de nuestro bot QUIZ X.
- Las universidades USS, Autónoma, UDLA y UTEM usan la plataforma de Puntaje Nacional con otro nombre (se ve en la configuración de sus páginas). UNAB y UOH no se pudieron confirmar.
- Los links de ese canal se revisan cada cierto tiempo (vivos, gratis y al día).

## Orden de repositorios (7 dic)

- Se usan solo dos: QX2 (desafío diario, anuncios, herramientas web en Pages) y PAES-X (avisos de #eventos-paes, scrapers y tablero; es público).
- `ssss` (vacío), `VMATIV` (vacío, de 2021) y `QUIZ-X` (prototipo viejo de bot de encuestas, sin datos ni workflows, nadie lo referencia) quedaron archivados el 7 dic. Matías aprobó borrarlos; el borrado necesita su confirmación en GitHub Mobile.
- Se quitó el `ping.yml` duplicado que estaba anidado en `.github/workflows/.github/workflows/`.
- `challenges/` se deja como está: contiene imágenes de pruebas de julio con varios duplicados, pero `apps-script.gs` escribe en esa carpeta y mensajes antiguos de Discord podrían usar esas URLs.
- Hay dos bots distintos en el servidor con nombre parecido: QUIZ X (nuestro, publica desafíos y anuncios) y PAES X (app de carl.gg con la que Matías hizo el embed de #paginas-de-practica).

## Actualización 7 dic 2026 (tarde)

- **Arcade v6** (`herramientas/arcade.html`): la óptica pasó a manipulación directa tipo Pocket Optics. Se arrastra con el dedo (Pointer Events, `touch-action: none`) el objeto, los focos F y la lente o el espejo; hay varios tipos de haz (principales, paralelo, fuente puntual, rayo libre) y la lectura (do, di, m, tipo de imagen) se actualiza en vivo. Verificado en la URL pública: el archivo servido es idéntico al subido y los arrastres reales cambian do y f.
- **`challenges/`**: se quitaron 26 PNG duplicados (mismo contenido, se conservó el más reciente). `apps-script.gs` sigue escribiendo ahí; los mensajes viejos de Discord ya se enviaron y no dependen de esas imágenes.
- **#paginas-de-practica**: queda un solo embed, publicado por el bot con `paginas.js` y `.github/workflows/paginas.yml`. Cada JSON nuevo en `paginas-envio/` se publica una vez en el canal indicado por su campo `canal`. Para cambiar la lista: editar el JSON del embed, subir uno nuevo y borrar a mano el mensaje anterior.
- Criterio de la lista: entran páginas gratis y de pago que valen la pena, con nota clara (Gratis, Freemium o De pago).

- **Arcade v6.1**: se suma el Lab de óptica, un sandbox horizontal con fuentes de luz, lentes, espejos y bloque de vidrio que se arrastran con el dedo. Las escenas guiadas de v6 siguen. Verificado en la URL pública (archivo idéntico al subido).

- **Arcade v6.2**: circuitos rehechos (serie, paralelo y mixto, con amperímetro y voltímetro), caída libre, MRU y MRUA con gráficos, y funciones con arrastre directo. Se suma al Lab de óptica de v6.1. Verificado en la URL pública (archivo idéntico al subido).

- **Arcade v6.3**: óptica con íconos SVG, deshacer y rehacer, objetos con imagen e información en el Lab, un solo botón de volver al menú, lecturas y sliders reordenados, cinemática arrastrable siempre con animaciones de 2,5 a 4 s, y circuitos en desafío con lecturas ocultas. Verificado en la URL pública (archivo idéntico al subido).

- **Arcade v6.4**: lab de circuitos nuevo para armar circuitos propios, arreglo de los rayos en espejos, caída libre más rápida y cursor para leer valores en los gráficos. Verificado en la URL pública (archivo idéntico al subido).
- **Arcade v7.0**: cinemática con tiro parabólico y vertical, genética con cuadros de Punnett interactivos y circuitos con pestañas Guiado y Lab libre. Verificado en la URL pública (md5 5790d5723615921b72bf39d6619efb88, idéntico al archivo subido).
- **Arcade v8.0**: laboratorio de química orgánica. Verificado en la URL pública (md5 6dd8dcd617daf74f564effced5f23d4c, idéntico al archivo subido).
- **Arcade v8.2**: labs de disoluciones (molaridad, %m/m, dilución) y de pH ácido-base (escala, [H⁺], neutralización). Ahora son 14 laboratorios. Verificado en la URL pública (md5 5d5f7cd3d22cae0ff0b1edd38651a349, idéntico al archivo subido).
- **Arcade v8.3**: suma el lab de estequiometría (reactivo limitante, producto y rendimiento) a los de v8.2. Ahora son 15 laboratorios. Verificado en la URL pública (md5 dc4a332a28a2a9baf5580c72a3235333, idéntico al archivo subido).
- **Arcade v8.5**: versión acumulativa con química completa: suma enlace químico (iónico, covalente, metálico y Lewis) y gases ideales (PV = nRT, Boyle y Charles) a disoluciones, pH y estequiometría. Alcanzó a estar en vivo y la reemplazó v8.6.
- **Arcade v8.6**: acumulativa sobre v8.5; suma nomenclatura inorgánica (óxidos, hidróxidos, ácidos y sales). Ahora son 18 laboratorios. Verificado en la URL pública (md5 d2fe1cde48f4fe96e5652dca9f85ca19, idéntico al archivo subido).
- **Arcade v8.7**: acumulativa sobre v8.6; suma el modo "Desde un borde" (lanzamiento horizontal) en el lab de Caída libre, MRU y MRUA, con 3 gráficos en vivo y desafío. Siguen siendo 18 laboratorios. Verificado en la URL pública (md5 f23220f9c906256119839892dd82e6ee, idéntico al archivo subido).
- **Arcade v8.8**: acumulativa sobre v8.7; pulido del lab libre de circuitos (cables de tramo largo que se arrastran, selección de componentes que se mantiene y arreglo del conflicto de arrastre con la herramienta activa). Verificado en la URL pública (md5 29c6686ddc617e708e94bf4c7070e9d4, idéntico al archivo subido).
- **Arcade v8.9**: acumulativa sobre v8.8; arregla las letras en Genética Punnett (las etiquetas del desafío salen de la letra del cruce). Verificado en la URL pública (md5 0088e794140a388688f6b6ad57e3b7e0, idéntico al archivo subido).
- **Arcade v8.10**: acumulativa sobre v8.9; los 5 labs antiguos (parábola, recta, plano inclinado, ósmosis y espejos) pasan al tema oscuro neón, con la física y las interacciones intactas. Verificado en la URL pública (md5 8fcee1ad315c5ebba06161549f7a129b, idéntico al archivo subido).
- **Arcade v8.11**: acumulativa sobre v8.10; correcciones de óptica (el espejo plano siempre traza rayos y los rayos que no impactan van rectos), paneles de información en vivo por laboratorio, Taller de moléculas nuevo (ahora 19 laboratorios), cinemática con g = 9,8 y uso completo del lienzo, ejes suaves en parábola y recta, y textos cortados arreglados. Verificado en la URL pública (md5 8dc79cc8e671f4baf8f9d7a2e5325c63, idéntico al archivo subido).
- **Arcade v8.12**: acumulativa sobre v8.11; ayuda de circuitos reducida a una línea, panel "Formas de la cuadrática" (canónica, general, factorizada) en el lab de funciones y en las rondas, sliders continuos en funciones, y en orgánica el panel "Una molécula, varias formas" (topológica, molecular, semidesarrollada, condensada, desarrollada, esferas y varillas) con reto de conversión. Siguen siendo 19 laboratorios. Verificado en la URL pública (md5 f912b4fb20e5b11c798b5c07029fabbf, idéntico al archivo subido).
- **Arcade v8.13**: acumulativa sobre v8.12; suma Taller de orgánica (lienzo libre, panel con todas las formas y reto), Fórmula empírica y %, Átomo y modelos, y Ondas y espectro. Ahora son 23 laboratorios. Verificado en la URL pública (md5 6fc8b651e236fa749032bd7eb4913a71, idéntico al archivo subido).
- **Arcade v8.16**: acumulativa sobre v8.13 (se saltó v8.14 y v8.15); suma unos 230 ejercicios nuevos originales con figuras propias (Biología, Matemática M1 y M2, Física y Química), parser numérico que acepta $, % y puntos o comas, y correcciones tras revisión independiente. Total: 417 desafíos y 23 laboratorios. Verificado en la URL pública (md5 4c2c56b16df9865bd262bc685bc702ad, idéntico al archivo subido).
- **Arcade v8.23**: acumulativa sobre v8.16; llega a 582 desafíos y 23 laboratorios, con todas las preguntas nuevas revisadas de forma independiente. Verificado en la URL pública (md5 c2fb54a13e985cca8f5a18a512a89b7d, idéntico al archivo subido).
- **Arcade v8.23 (aviso y contador)**: se agregó aviso © PAES X (comentario, meta y marca de agua), meta noindex y el contador de visitas sin cookies GoatCounter (https://paesx-arcade.goatcounter.com, privado). Para medir un enlace se le agrega `?ref=nombre`. Verificado en la URL pública (md5 3c4a59e04cb4060dcbb39e1ac318559a, idéntico al subido).

## Arcade
- 2026-12-08: el Arcade público se reemplazó por una página "Próximamente". La versión protegida vive fuera de GitHub.


## Estado del desafío pendiente (16 dic 2026)

- El pendiente (respuesta correcta y fuente del desafío activo) no vive en el repo: va como adjunto `pending-state.json` en el canal privado `RANKING_STORE_CHANNEL_ID`, y lo manejan `loadState()` y `saveState()` de `index.js`. El `state.json` del repo queda siempre en `{"pending": null}` a propósito, porque el repo es público. Si aparece un pendiente viejo en el repo, `loadState()` lo migra al almacén privado la primera vez.
- Por eso el paso "Guardar cambios (colas, estado, ranking, opt-ins)" del workflow dice "Sin cambios que guardar" los días de reveal. No es una falla: el estado se guardó en Discord, no en un archivo del repo.
- El modo `auto` (los tres crons y el dispatch por defecto) ya repara un cron salteado: en cada corrida revela si el pendiente tiene 11,5 h o más, publica si falta el desafío del día después de las 08:07 de Chile, y barre roles. El 15/12 el cron de las 23:07Z no se creó y el run de las 23:27Z, en auto, reveló igual.
- Lo único que el bot no cubre es que GitHub no corra nada durante horas.

## Disparador externo del bot de comandos (26 dic 2026)

`vivo.yml` ya no corre 24/7: cada bloque dura 50 min (`RUN_MINUTES=50`, techo de 60) y la puerta de la ventana solo lo levanta entre 08:00 y 24:00 de Chile. Fuera de esa ventana la corrida termina en segundos con los pasos del bot salteados.

El primer bloque del día no puede depender del cron de GitHub, que dispara 2 a 5 veces al día y a cualquier hora. Para eso está el job externo en cron-job.org "QX2 vivo (bot de comandos) cada hora": crontab `33 * * * *`, POST a https://api.github.com/repos/MATIVTA/QX2/actions/workflows/vivo.yml/dispatches con cuerpo `{"ref":"main"}` y el token fine-grained de QX2 guardado en cron-job.org. Es el mismo patrón y la misma cuenta que el job del quiz ("QX2 quiz auto", minuto 27).

Es idempotente y barato: si el dispatch llega con el bot ya arriba, GitHub deja un solo run pendiente por grupo de concurrencia y la cadena lo descarta; de noche cada dispatch arranca una corrida que sale en segundos.

Si cron-job.org se cae, se pausa el job o se cambia esa contraseña: el bot sigue andando mientras la cadena esté viva (08:00 a 24:00 de Chile), pero al día siguiente no arranca solo. Se lanza a mano en Actions, "Bot interactivo (comandos)", Run workflow, y el job se revisa en https://console.cron-job.org/jobs.

El desafío diario no depende de esto: `quiz_v2.yml` tiene su propio job externo ("QX2 quiz auto", minuto 27) y su modo `auto` que se repara solo.
