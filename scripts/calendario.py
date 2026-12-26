#!/usr/bin/env python3
"""Calendario oficial del DEMRE en #calendario-demre, con las tarjetas del tablero.

Lee calendario/demre.json, arma una tarjeta por hito con el mismo motor de
imagen del tablero de ensayos (tarjetas.py, copiado de tablero_img.py de
PAES-X) y mantiene UN mensaje en el canal: si ya existe lo edita, si no lo
publica. Publica el bot de QX2, con el apodo del servidor puesto en PAES X.
"""

import base64
import datetime as dt
import io
import json
import os
import sys
import urllib.error
import urllib.request
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tarjetas  # noqa: E402

API = "https://discord.com/api/v10"
GUILD = "1520940076614553650"
TOKEN = os.environ.get("DISCORD_TOKEN", "")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = os.path.join(RAIZ, "calendario", "demre.json")
ICONO = os.path.join(RAIZ, "calendario", "paesx_icon.png")
MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]
DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]
NICK = "PAES X"
ACCENT = 0x5865F2
FOOT = "-# PAES X • Tu esfuerzo de hoy es tu cupo de mañana."


UA = "DiscordBot (https://github.com/MATIVTA/QX2, 1.0)"


def cabeceras():
    # Discord responde 403 a peticiones con el User-Agent por defecto de urllib.
    return {"Authorization": f"Bot {TOKEN}", "User-Agent": UA}


def hoy_chile():
    return dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)


def peticion_json(metodo, ruta, cuerpo=None):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(f"{API}{ruta}", data=datos, method=metodo,
                                 headers={**cabeceras(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            texto = r.read()
            return json.loads(texto) if texto else {}
    except urllib.error.HTTPError as e:
        print(f"ERROR {metodo} {ruta}: {e.code} {e.read()[:200]!r}", file=sys.stderr)
        raise


def peticion_multipart(metodo, ruta, payload, archivos):
    borde = "----paesx" + uuid.uuid4().hex
    partes = []
    partes.append((f"--{borde}\r\nContent-Disposition: form-data; name=\"payload_json\"\r\n"
                   f"Content-Type: application/json\r\n\r\n{json.dumps(payload)}\r\n").encode())
    for i, (nombre, contenido) in enumerate(archivos):
        partes.append((f"--{borde}\r\nContent-Disposition: form-data; name=\"files[{i}]\"; "
                       f"filename=\"{nombre}\"\r\nContent-Type: image/png\r\n\r\n").encode())
        partes.append(contenido)
        partes.append(b"\r\n")
    partes.append(f"--{borde}--\r\n".encode())
    cuerpo = b"".join(partes)
    req = urllib.request.Request(f"{API}{ruta}", data=cuerpo, method=metodo,
                                 headers={**cabeceras(),
                                          "Content-Type": f"multipart/form-data; boundary={borde}"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, (json.loads(r.read() or b"{}") if metodo == "POST" else {})
    except urllib.error.HTTPError as e:
        print(f"ERROR {metodo} {ruta}: {e.code} {e.read()[:400]!r}", file=sys.stderr)
        raise


def tarjeta_de(hito, hoy):
    f = dt.date.fromisoformat(hito["fecha"])
    dias = (f - hoy).days
    if dias < 0:
        clave, estado = "pasado", "rendido"
    elif dias == 0:
        clave, estado = "hoy", "HOY"
    elif dias <= 7:
        clave, estado = "pronto", f"En {dias} día" + ("" if dias == 1 else "s")
    else:
        clave, estado = "proximo", f"En {dias} días"
    return clave, {
        "clave": clave,
        "estado": estado,
        "fecha_corta": f"{DIAS[f.weekday()]} {f.day} {MESES[f.month - 1]}",
        "titulo": hito["titulo"],
        "lugar": hito.get("detalle") or "",
        "hora": (hito.get("hora") + " hrs") if hito.get("hora") else "Todo el día",
        "organiza": "DEMRE",
    }


def poner_apodo():
    try:
        peticion_json("PATCH", f"/guilds/{GUILD}/members/@me", {"nick": NICK})
        print(f"apodo del bot en el servidor: {NICK}")
    except urllib.error.HTTPError as e:
        print(f"aviso: no se pudo poner el apodo ({e.code})", file=sys.stderr)


def poner_avatar():
    """Pone el logo de PAES X como avatar del bot (cuadrado 512x512, data URI base64)."""
    if not os.path.exists(ICONO):
        print("aviso: falta calendario/paesx_icon.png; no se cambia el avatar", file=sys.stderr)
        return
    try:
        from PIL import Image
        yo = peticion_json("GET", "/users/@me")
        antes = yo.get("avatar")
        img = Image.open(ICONO).convert("RGBA")
        lado = min(img.size)
        izq = (img.width - lado) // 2
        arr = (img.height - lado) // 2
        img = img.crop((izq, arr, izq + lado, arr + lado)).resize((512, 512), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "PNG", optimize=True)
        b64 = base64.b64encode(buf.getvalue()).decode()
        despues = peticion_json("PATCH", "/users/@me", {"avatar": f"data:image/png;base64,{b64}"}).get("avatar")
        print(f"avatar del bot: logo de PAES X 512x512 (antes {antes} -> ahora {despues})")
        print(f"avatar servido: https://cdn.discordapp.com/avatars/{yo.get('id')}/{despues}.png")
    except urllib.error.HTTPError as e:
        print(f"aviso: no se pudo cambiar el avatar ({e.code})", file=sys.stderr)


def recordatorios(canal, hitos, hoy, yo_id):
    """Cuenta regresiva en el canal nuevo: un aviso cuando falta 1 día o es hoy."""
    previos = peticion_json("GET", f"/channels/{canal}/messages?limit=50")
    ya = set()
    for m in previos:
        if m.get("author", {}).get("id") != yo_id:
            continue
        for a in (m.get("attachments") or []):
            ya.add(a.get("filename") or "")
    for hito in hitos:
        dias = (dt.date.fromisoformat(hito["fecha"]) - hoy).days
        if dias not in (0, 1):
            continue
        marca = f"recordatorio-{hito['fecha']}.png"
        if marca in ya:
            print(f"recordatorio de {hito['fecha']} ya estaba publicado")
            continue
        _, datos = tarjeta_de(hito, hoy)
        png = tarjetas.tarjeta_v4(datos)
        hora = f" a las {hito['hora']} hrs" if hito.get("hora") else ""
        cuando = "Hoy" if dias == 0 else "Mañana"
        texto = (f"## ⏳ {cuando} · {hito['titulo']}\n"
                 f"{hito.get('detalle') or ''}{hora}\n"
                 f"-# Cuenta regresiva del calendario DEMRE · Admisión 2027").strip()
        payload = {"content": texto, "allowed_mentions": {"parse": []},
                   "attachments": [{"id": 0, "filename": marca}]}
        estado, _ = peticion_multipart("POST", f"/channels/{canal}/messages", payload, [(marca, png)])
        print(f"recordatorio publicado ({cuando.lower()} {hito['fecha']}) -> {estado}")


def main():
    if not TOKEN:
        print("ERROR: falta DISCORD_TOKEN", file=sys.stderr)
        sys.exit(1)
    cfg = json.load(open(CFG, encoding="utf-8"))
    canal = str(cfg.get("canal") or "").strip()
    if not canal:
        print("falta el id del canal en calendario/demre.json", file=sys.stderr)
        sys.exit(1)

    hoy = hoy_chile().date()
    hitos = sorted((h for h in cfg.get("hitos", []) if dt.date.fromisoformat(h["fecha"]) >= hoy),
                   key=lambda h: (h["fecha"], h.get("hora") or ""))
    if not hitos:
        print("no hay hitos vigentes: no se publica nada")
        return

    archivos, inner = [], []
    for i, hito in enumerate(hitos, 1):
        clave, datos = tarjeta_de(hito, hoy)
        nombre = f"hito_{i}.png"
        archivos.append((nombre, tarjetas.tarjeta_v4(datos)))
        inner.append({"type": 12, "items": [{"media": {"url": "attachment://" + nombre}}]})

    cab = (f"# 📅 Calendario DEMRE\n"
           f"Fechas oficiales del proceso de Admisión 2027. Este mensaje se actualiza solo; "
           f"no se publica uno nuevo.\n"
           f"-# verde: más adelante · naranja: esta semana · dorado: hoy · revisado {hoy.day} {MESES[hoy.month - 1]}")
    comps = [{"type": 17, "accent_color": ACCENT,
              "components": [{"type": 10, "content": cab}, {"type": 14, "divider": True, "spacing": 1}]
              + inner + [{"type": 10, "content": FOOT}]}]
    payload = {"flags": 32768, "components": comps, "allowed_mentions": {"parse": []},
               "attachments": [{"id": i, "filename": n} for i, (n, _) in enumerate(archivos)]}

    poner_apodo()
    poner_avatar()

    yo = peticion_json("GET", "/users/@me")
    previos = peticion_json("GET", f"/channels/{canal}/messages?limit=50")
    propio = next((m for m in previos
                   if m.get("author", {}).get("id") == yo.get("id") and (m.get("flags") or 0) & 32768), None)

    if propio:
        estado, _ = peticion_multipart("PATCH", f"/channels/{canal}/messages/{propio['id']}", payload, archivos)
        print(f"calendario editado en el mismo lugar ({propio['id']}) -> {estado}")
    else:
        estado, datos = peticion_multipart("POST", f"/channels/{canal}/messages", payload, archivos)
        print(f"calendario publicado -> {estado} {datos.get('id', '')}")

    recordatorios(canal, hitos, hoy, yo.get("id"))


if __name__ == "__main__":
    main()
