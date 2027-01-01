#!/usr/bin/env python3
"""Lee los ultimos mensajes de #anuncios y los lista en el log.

Sirve para saber que hay publicado sin depender de una sesion de Discord:
id, fecha, autor, si trae embed, titulo del embed y reacciones.
No publica ni borra nada.
"""

import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.request

API = "https://discord.com/api/v10"
UA = "DiscordBot (https://github.com/MATIVTA/QX2, 1.0)"
CANAL = (os.environ.get("CANAL_ID") or "").strip() or "1520940538055102527"
TOKEN = os.environ.get("DISCORD_TOKEN", "")
LIMITE = int(os.environ.get("LIMITE", "10"))


def pedir(metodo, ruta):
    req = urllib.request.Request(f"{API}{ruta}", method=metodo,
                                 headers={"Authorization": f"Bot {TOKEN}", "User-Agent": UA})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")


def revisar(canal):
    mensajes = pedir("GET", f"/channels/{canal}/messages?limit={LIMITE}")
    print(f"{len(mensajes)} mensajes en el canal {canal} (del mas nuevo al mas viejo)")
    # el dia se cuenta en hora de Chile, no en UTC (a las 21:00 de Chile ya es el dia siguiente en UTC)
    hoy = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date()
    de_hoy = [m for m in mensajes if (m.get("timestamp") or "")[:10] == hoy.isoformat()]
    humanos = [m for m in de_hoy if not ((m.get("author") or {}).get("bot") or m.get("webhook_id"))]
"""Lee los ultimos mensajes de #anuncios y los lista en el log.

Sirve para saber que hay publicado sin depender de una sesion de Discord:
id, fecha, autor, si trae embed, titulo del embed y reacciones.
No publica ni borra nada.
"""

import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.request

API = "https://discord.com/api/v10"
UA = "DiscordBot (https://github.com/MATIVTA/QX2, 1.0)"
CANAL = (os.environ.get("CANAL_ID") or "").strip() or "1520940538055102527"
TOKEN = os.environ.get("DISCORD_TOKEN", "")
LIMITE = int(os.environ.get("LIMITE", "10"))


def pedir(metodo, ruta):
    req = urllib.request.Request(f"{API}{ruta}", method=metodo,
                                 headers={"Authorization": f"Bot {TOKEN}", "User-Agent": UA})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read() or b"{}")


def revisar(canal):
    mensajes = pedir("GET", f"/channels/{canal}/messages?limit={LIMITE}")
    print(f"{len(mensajes)} mensajes en el canal {canal} (del mas nuevo al mas viejo)")
    # el dia se cuenta en hora de Chile, no en UTC (a las 21:00 de Chile ya es el dia siguiente en UTC)
    hoy = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date()
    de_hoy = [m for m in mensajes if (m.get("timestamp") or "")[:10] == hoy.isoformat()]
    humanos = [m for m in de_hoy if not ((m.get("author") or {}).get("bot") or m.get("webhook_id"))]
    print(f"RESUMEN {canal}: hoy {len(de_hoy)} mensajes, {len(humanos)} de humanos")
    print("INDICE (fecha | autor | que dice):")
    for m in mensajes:
        emb = m.get("embeds") or []
        que = (m.get("content") or "").replace("\n", " ")[:70]
        if not que and emb:
            que = "EMBED: " + ((emb[0].get("title") or "") + " / " + (emb[0].get("description") or "")[:60])
        poll = m.get("poll") or {}
        if poll:
            votos = sum((poll.get("results") or {}).get("counts") or [])
            que += f" [ENCUESTA votos={votos}]"
        print(f"  {(m.get('timestamp') or '')[:16]} | {(m.get('author') or {}).get('username')} | {que}")
    for m in mensajes:
        emb = m.get("embeds") or []
        titulo = (emb[0].get("title") if emb else "") or ""
        desc = (emb[0].get("description") if emb else "") or ""
        reacc = ", ".join(f"{r['emoji'].get('name')}x{r['count']}" for r in (m.get("reactions") or []))
        texto = (m.get("content") or "").replace("\n", " ")
        print("-" * 60)
        print(f"id: {m.get('id')}")
        print(f"fecha: {m.get('timestamp')}")
        au = m.get("author") or {}
        print(f"autor: {au.get('username')} ({au.get('id')}){' [bot]' if au.get('bot') else ''}")
        print(f"webhook: {bool(m.get('webhook_id'))} | tipo: {m.get('type')}")
        print(f"texto: {texto[:300]}")
        print(f"embeds: {len(emb)} | titulo: {titulo}")
        if desc:
            print(f"descripcion: {desc[:160]}")
        print(f"reacciones: {reacc or 'ninguna'}")
        poll = m.get("poll") or {}
        if poll:
            res = poll.get("results") or {}
            votos = sum(res.get("counts") or [])
            print(f"encuesta: {(poll.get('question') or {}).get('text')} | votos: {votos} | finalizada: {res.get('is_finalized')}")


def main():
    if not TOKEN:
        print("ERROR: falta DISCORD_TOKEN", file=sys.stderr)
        sys.exit(1)
    for canal in [c.strip() for c in CANAL.split(",") if c.strip()]:
        revisar(canal)
        print("=" * 60)


main()
