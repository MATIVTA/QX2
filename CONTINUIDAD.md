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

## Reglas
- Claves solo verificadas o publicadas, con fuente.
- Sin datos de miembros en archivos públicos ni logs; viven en #ranking-datos.
- Secrets nunca en chat ni repo. /canjear (canjear.js) está desactivado hasta que existan PREMIUM_WEBHOOK_URL, PAYHIP_PRODUCT_SECRET y PRO_ROLE_ID.
- No borrar canales ni nada de #pruebas.
