#!/usr/bin/env python3
"""Tareas del lunes 28: corregir el aviso de #anuncios, avisar la correccion y
publicar el "Dato del proceso" semanal en #eventos-paes.

Cada paso se salta si ya esta hecho (busca su marca en los ultimos mensajes),
asi que se puede volver a correr sin duplicar nada.
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

API = "https://discord.com/api/v10"
UA = "DiscordBot (https://github.com/MATIVTA/QX2, 1.0)"
GUILD = "1520940076614553650"
ANUNCIOS = "1520940538055102527"
EVENTOS = "1520940540093272065"
AVISO_ID = "1586531990323073149"
LOGO = "https://raw.githubusercontent.com/MATIVTA/QX2/main/calendario/paesx_icon.png"
TOKEN = os.environ.get("DISCORD_TOKEN", "")
EMOJI = urllib.parse.quote("🔥")

PARRAFO_VIEJO = (
    "**⏳ Recordatorios automáticos de los hitos que importan** → el cierre del Simulador Asistente "
    "el 29 de diciembre, y el 4 de enero la publicación de puntajes junto con la apertura de "
    "postulaciones. Un aviso el día antes y otro el mismo día, sin que tengas que revisar nada."
)
PARRAFO_NUEVO = (
    "**⏳ Recordatorios automáticos de los hitos que importan** → el 4 de enero la publicación de "
    "puntajes (08:00) junto con la apertura de postulaciones (09:00), y el 7 de enero el cierre de "
    "las postulaciones (13:00). Un aviso el día antes y otro el mismo día, sin que tengas que "
    "revisar nada."
)

CORRECCION = (
    "📌 **Corrección de fecha**\n"
    "El calendario oficial del DEMRE ya no lista el cierre del Simulador Asistente del 29 de "
    "diciembre, así que saqué esa fecha del canal de calendario y del aviso de arriba.\n"
    "Las que quedan firmes: **4 de enero** puntajes 08:00 y apertura de postulaciones 09:00, "
    "**7 de enero** cierre de postulaciones 13:00, **18 de enero** resultados del Proceso de "
    "Selección 12:00, y matrícula del **19 al 21** y del **22 al 28** de enero.\n"
    "Fuente: <https://demre.cl/calendario/calendario-proceso-2027>"
)

DATO_TITULO = "Dato del proceso · Admisión 2027"
DATO = (
    "Quedan **7 días** para el día que define la semana: el lunes 4 de enero se publican los "
    "puntajes de la PAES Regular a las 08:00, y a las 09:00 de esa misma mañana abre la "
    "postulación. Sí, el mismo día.\n\n"
    "**Lo que viene, del calendario oficial del DEMRE**\n"
    "• **Lunes 4 de enero, 08:00** — resultados de puntajes; **09:00** — inicia la etapa de postulaciones.\n"
    "• **Jueves 7 de enero, 13:00** — cierra la postulación. Después de esa hora no se postula ni se cambian preferencias.\n"
    "• **Lunes 18 de enero, 12:00** — resultados del Proceso de Selección.\n"
    "• **Matrícula**: 19 al 21 de enero la primera etapa, 22 al 28 la segunda.\n\n"
    "**Para tener listo antes del 4**: el usuario del portal de postulación a mano (no la clave del "
    "colegio), las carreras que quieres en orden de preferencia y los datos de contacto al día. "
    "Postular toma 20 minutos si llegas con eso decidido.\n\n"
    "Fechas del calendario oficial: <https://demre.cl/calendario/calendario-proceso-2027> — y en "
    "<#1586520775794499715> se actualizan solas cada mañana."
)


def cabeceras(con_tipo=False):
    h = {"Authorization": f"Bot {TOKEN}", "User-Agent": UA}
    if con_tipo:
        h["Content-Type"] = "application/json"
    return h


def pedir(metodo, ruta, cuerpo=None):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(f"{API}{ruta}", data=datos, method=metodo,
                                 headers=cabeceras(con_tipo=datos is not None))
    try:
        with urllib.request.urlopen(req) as r:
            texto = r.read()
            return json.loads(texto) if texto else {}
    except urllib.error.HTTPError as e:
        print(f"ERROR {metodo} {ruta}: {e.code} {e.read()[:300]!r}", file=sys.stderr)
        raise


def ya_esta(canal, marca):
    for m in pedir("GET", f"/channels/{canal}/messages?limit=25"):
        texto = (m.get("content") or "") + json.dumps(m.get("embeds") or [], ensure_ascii=False)
        if marca in texto:
            return m.get("id")
    return None


def corregir_aviso():
    msg = pedir("GET", f"/channels/{ANUNCIOS}/messages/{AVISO_ID}")
    emb = (msg.get("embeds") or [None])[0]
    if not emb:
        print("el aviso no tiene embed: no se toca")
        return
    desc = emb.get("description") or ""
    if PARRAFO_NUEVO in desc:
        print("el aviso ya estaba corregido")
        return
    if PARRAFO_VIEJO not in desc:
        print("no encontre el parrafo viejo en el aviso: no lo toco", file=sys.stderr)
        return
    emb["description"] = desc.replace(PARRAFO_VIEJO, PARRAFO_NUEVO)
    pedir("PATCH", f"/channels/{ANUNCIOS}/messages/{AVISO_ID}", {"embeds": [emb]})
    print(f"aviso {AVISO_ID} corregido (sin la fecha del 29)")


def avisar_correccion():
    marca = "Corrección de fecha"
    if ya_esta(ANUNCIOS, marca):
        print("la linea de correccion ya estaba publicada")
        return
    m = pedir("POST", f"/channels/{ANUNCIOS}/messages",
              {"content": CORRECCION, "allowed_mentions": {"parse": []}})
    print(f"correccion publicada -> {m.get('id')}")


def publicar_dato():
    marca = "Quedan **7 días**"
    if ya_esta(EVENTOS, marca):
        print("el dato del proceso ya estaba publicado")
        return
    embed = {"title": DATO_TITULO, "description": DATO, "color": 0x9E3B3F,
             "thumbnail": {"url": LOGO},
             "footer": {"text": "PAES X • Tu esfuerzo de hoy es tu cupo de mañana.",
                        "icon_url": LOGO}}
    m = pedir("POST", f"/channels/{EVENTOS}/messages",
              {"embeds": [embed], "allowed_mentions": {"parse": []}})
    mid = m.get("id")
    print(f"dato del proceso publicado -> {mid}")
    print(f"enlace: https://discord.com/channels/{GUILD}/{EVENTOS}/{mid}")
    try:
        pedir("PUT", f"/channels/{EVENTOS}/messages/{mid}/reactions/{EMOJI}/@me")
        print("reaccion puesta")
    except urllib.error.HTTPError:
        print("aviso: no se pudo poner la reaccion", file=sys.stderr)


def main():
    if not TOKEN:
        print("ERROR: falta DISCORD_TOKEN", file=sys.stderr)
        sys.exit(1)
    corregir_aviso()
    avisar_correccion()
    publicar_dato()


if __name__ == "__main__":
    main()
