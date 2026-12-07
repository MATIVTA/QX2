# QX2: bot de PAES X (Discord)

Todo corre gratis en GitHub Actions. No hace falta servidor ni que nadie lo toque a diario.

## Piezas
- `index.js` + `.github/workflows/quiz_v2.yml`: desafío diario (publica, revela, ranking). Modo `auto` cada hora y por cron-job.org, se auto-repara.
- `live.js` + `.github/workflows/vivo.yml`: bot interactivo con comandos slash (`/duelo`, `/ensayo`, `/herramientas`, `/estudio`, `/canjear` si hay secrets). Corre en bloques de ~5.4 h que se encadenan solos. Respaldo: cron cada hora. Si se cae, dispara el workflow a mano (Actions > Bot interactivo > Run workflow).
- `anunciar.js` + `.github/workflows/anunciar.yml`: publica en #anuncios cada archivo `anuncios/*.json` nuevo (idempotente por título). Para anunciar algo: sube un JSON con `title`, `description` y opcional `color`.
- `bank_queue_*.csv`: banco de preguntas (DEMRE y preus, con fuente y link). Solo claves verificadas. Recorte con `bank_crop.py`.
- `canjear.js`: comando de producto de pago, apagado hasta que existan los secrets.

## Secrets (Settings > Secrets > Actions)
`DISCORD_TOKEN` (obligatorio). Opcionales para /canjear: `PAYHIP_PRODUCT_SECRET`, `PRO_ROLE_ID`.

## Reglas
- Nada de datos de miembros (ids, nombres, puntajes) en el repo ni en logs: viven en #ranking-datos (privado).
- Respuestas de preguntas activas nunca en el repo.
- /duelo solo responde en #ranking-datos y #pruebas (variable `ALLOWED_CHANNELS` en vivo.yml).
- Cambios: edita archivos y revisa Actions. El desafío diario no depende de live.js.
