#!/usr/bin/env python3
"""Aviso de novedades del servidor en #anuncios: canal nuevo de calendario,
recordatorios automaticos y invitacion permanente.

Publica el bot de QX2 (apodo y avatar PAES X), con ping al rol Miembro, embed
con el logo y la reaccion de siempre. Deja el id del mensaje en el log.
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
CANAL_ANUNCIOS = "1520940538055102527"
CANAL_CALENDARIO = "1586520775794499715"
LOGO = "https://raw.githubusercontent.com/MATIVTA/QX2/main/calendario/paesx_icon.png"
TOKEN = os.environ.get("DISCORD_TOKEN", "")
EMOJI = "🔥"
EMOJI_URL = urllib.parse.quote(EMOJI)

TEXTO = (
    "El proceso de Admisión 2027 ya tiene su casa en el servidor.\n\n"
    f"**📅・calendario-demre** → canal nuevo, con las tarjetas del calendario oficial del DEMRE "
    "(<#" + CANAL_CALENDARIO + ">). Se actualizan solas cada mañana y cada tarjeta trae la cuenta "
    "regresiva: verde si falta harto, naranja si es esta semana, dorado el día mismo. "
    "Nada de andar buscando la fecha en cinco lados.\n\n"
    "**⏳ Recordatorios automáticos de los hitos que importan** → el cierre del Simulador Asistente "
    "el 29 de diciembre, y el 4 de enero la publicación de puntajes junto con la apertura de "
    "postulaciones. Un aviso el día antes y otro el mismo día, sin que tengas que revisar nada.\n\n"
    "**🤝 Invitación permanente activa** → si tienes un compañero que va a postular este año, "
    "compártele el servidor y entra directo. Mientras más gente, mejores desafíos y más preguntas "
    "resueltas.\n\n"
    "Cualquier duda del proceso, pregúntala acá. Para eso está el servidor."
)


def cabeceras():
    return {"Authorization": f"Bot {TOKEN}", "User-Agent": UA, "Content-Type": "application/json"}


def pedir(metodo, ruta, cuerpo=None):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(f"{API}{ruta}", data=datos, method=metodo, headers=cabeceras())
    try:
        with urllib.request.urlopen(req) as r:
            texto = r.read()
            return json.loads(texto) if texto else {}
    except urllib.error.HTTPError as e:
        print(f"ERROR {metodo} {ruta}: {e.code} {e.read()[:300]!r}", file=sys.stderr)
        raise


def rol_miembro():
    roles = pedir("GET", f"/guilds/{GUILD}/roles")
    print("roles del servidor: " + ", ".join(f"{r['name']}={r['id']}" for r in roles))
    for r in roles:
        if r["name"].strip().lower() in ("miembro", "miembros"):
            return r
    return None


def main():
    if not TOKEN:
        print("ERROR: falta DISCORD_TOKEN", file=sys.stderr)
        sys.exit(1)

    rol = rol_miembro()
    if rol:
        print(f"ping a: {rol['name']} ({rol['id']})")
        contenido = f"<@&{rol['id']}>"
        menciones = {"parse": [], "roles": [rol["id"]]}
    else:
        print("aviso: no hay rol Miembro; se publica sin ping", file=sys.stderr)
        contenido = ""
        menciones = {"parse": []}

    embed = {
        "title": "📅 Nuevo canal: calendario DEMRE",
        "description": contenido,
        "color": 0x9E3B3F,
        "thumbnail": {"url": LOGO},
        "footer": {"text": "PAES X • Tu esfuerzo de hoy es tu cupo de mañana.",
                   "icon_url": LOGO},
    }
    payload = {"content": contenido, "embeds": [embed], "allowed_mentions": menciones}
    ya = os.environ.get("MENSAJE_ID", "").strip()
    if ya:
        try:
            pedir("DELETE", f"/channels/{CANAL_ANUNCIOS}/messages/{ya}")
            print(f"mensaje anterior borrado: {ya}")
        except urllib.error.HTTPError as e:
            print(f"aviso: no se pudo borrar {ya} ({e.code})", file=sys.stderr)
    if True:
        msg = pedir("POST", f"/channels/{CANAL_ANUNCIOS}/messages", payload)
        mid = msg.get("id")
        print(f"aviso publicado -> {mid}")
    print(f"enlace: https://discord.com/channels/{GUILD}/{CANAL_ANUNCIOS}/{mid}")

    try:
        pedir("PUT", f"/channels/{CANAL_ANUNCIOS}/messages/{mid}/reactions/{EMOJI_URL}/@me")
        print(f"reaccion {EMOJI} puesta")
    except urllib.error.HTTPError:
        print(f"aviso: no se pudo poner la reaccion {EMOJI}", file=sys.stderr)

    vuelta = pedir("GET", f"/channels/{CANAL_ANUNCIOS}/messages/{mid}")
    print("verificacion: content = " + repr((vuelta.get("content") or "")[:60]))
    print("roles mencionados: " + json.dumps(vuelta.get("mention_roles") or []))
    print("descripcion del embed: " + str(len(((vuelta.get("embeds") or [{}])[0].get("description") or ""))) + " caracteres")
    print("embeds: " + str(len(vuelta.get("embeds") or [])) + " | titulo: " +
          ((vuelta.get("embeds") or [{}])[0].get("title") or ""))
    print("reacciones: " + json.dumps([(r["emoji"].get("name"), r["count"])
                                        for r in (vuelta.get("reactions") or [])]))


if __name__ == "__main__":
    main()
