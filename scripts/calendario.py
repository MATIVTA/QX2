#!/usr/bin/env python3
"""Calendario oficial del DEMRE en #calendario-demre, con las tarjetas del tablero.

Lee calendario/demre.json, arma una tarjeta por hito con el mismo motor de
imagen del tablero de ensayos (tarjetas.py, copiado de tablero_img.py de
PAES-X) y mantiene el calendario del año en uno o más mensajes: los que ya
existen se editan y solo se publican los que faltan. Cada mensaje lleva hasta
MAX_TARJETAS tarjetas (el límite de imágenes de Discord); si el año tiene más
hitos, sigue en otro mensaje, con su encabezado de continuación.

El estado (año y lista de ids) vive en calendario/estado.json. Publica el bot
de QX2, con el apodo del servidor puesto en PAES X.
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
ESTADO = os.path.join(RAIZ, "calendario", "estado.json")
MAX_TARJETAS = 10  # límite de imágenes por mensaje de Discord
ALERTAS_CANAL = os.environ.get("ALERTAS_CANAL_ID", "1521013457766322297").strip()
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


def cargar_estado():
    try:
        return json.load(open(ESTADO, encoding="utf-8"))
    except Exception:
        return {}


def guardar_estado(datos):
    with open(ESTADO, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)
        f.write("\n")


def avisar(texto):
    """Avisa en el canal privado del staff que el calendario no se pudo actualizar."""
    print(f"AVISO: {texto}", file=sys.stderr)
    if not TOKEN or not ALERTAS_CANAL:
        print("AVISO: sin token o sin canal de alertas; queda solo en el log.", file=sys.stderr)
        return
    try:
        peticion_json("POST", f"/channels/{ALERTAS_CANAL}/messages",
                      {"content": texto[:1900], "allowed_mentions": {"parse": []}})
        print("Aviso enviado al canal del staff.")
    except Exception as e:
        print(f"AVISO: no se pudo mandar el aviso al staff: {e}", file=sys.stderr)


def borrar(canal, mensaje_id):
    """Borra un mensaje del bot. True si quedó borrado (o ya no existía)."""
    req = urllib.request.Request(f"{API}/channels/{canal}/messages/{mensaje_id}", method="DELETE",
                                 headers=cabeceras())
    try:
        with urllib.request.urlopen(req) as r:
            r.read()
        return True
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return True
        print(f"ERROR al borrar {mensaje_id}: {e.code} {e.read()[:200]!r}", file=sys.stderr)
        return False
    except Exception as e:
        print(f"ERROR al borrar {mensaje_id}: {e}", file=sys.stderr)
        return False


def adoptar(canal, yo_id):
    """Primera corrida con estado: toma los mensajes del calendario que ya están en el canal.

    Se reconoce por el encabezado ("Calendario DEMRE") y no por las tarjetas: así también
    se adopta un mensaje viejo publicado sin imágenes, en vez de duplicarlo.
    """
    previos = peticion_json("GET", f"/channels/{canal}/messages?limit=50")
    mios = []
    for m in previos:
        if m.get("author", {}).get("id") != yo_id or not ((m.get("flags") or 0) & 32768):
            continue
        texto = json.dumps(m.get("components") or [], ensure_ascii=False)
        if "Calendario DEMRE" in texto:
            mios.append(m)
    return [m["id"] for m in sorted(mios, key=lambda m: int(m["id"]))]


def bloques(hitos, tam=MAX_TARJETAS):
    return [hitos[i:i + tam] for i in range(0, len(hitos), tam)]


def payload_de(bloque, hoy, anio, parte, total):
    archivos, inner = [], []
    for i, hito in enumerate(bloque, 1):
        clave, datos = tarjeta_de(hito, hoy)
        nombre = f"hito_{i}.png"
        archivos.append((nombre, tarjetas.tarjeta_v4(datos)))
        inner.append({"type": 12, "items": [{"media": {"url": "attachment://" + nombre}}]})
    leyenda = (f"-# verde: más adelante · naranja: esta semana · dorado: hoy · gris: rendido"
               f" · revisado {hoy.day} {MESES[hoy.month - 1]}")
    if total == 1:
        cab = (f"# 📅 Calendario DEMRE\n"
               f"Fechas oficiales del proceso de Admisión {anio}. Este mensaje se actualiza solo; "
               f"no se publica uno nuevo.\n{leyenda}")
    elif parte == 1:
        cab = (f"# 📅 Calendario DEMRE\n"
               f"Fechas oficiales del proceso de Admisión {anio}. El calendario sigue en el mensaje siguiente.\n{leyenda}")
    else:
        cab = (f"# 📅 Calendario DEMRE · parte {parte} de {total}\n"
               f"Continúa el calendario del proceso de Admisión {anio}.\n{leyenda}")
    comps = [{"type": 17, "accent_color": ACCENT,
              "components": [{"type": 10, "content": cab}, {"type": 14, "divider": True, "spacing": 1}]
              + inner + [{"type": 10, "content": FOOT}]}]
    payload = {"flags": 32768, "components": comps, "allowed_mentions": {"parse": []},
               "attachments": [{"id": i, "filename": n} for i, (n, _) in enumerate(archivos)]}
    return payload, archivos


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


def recordatorios(canal, hitos, hoy, yo_id, anio):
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
                 f"-# Cuenta regresiva del calendario DEMRE · Admisión {anio}").strip()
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
    anio = cfg.get("anio") or (dt.date.fromisoformat(cfg["hitos"][0]["fecha"]).year if cfg.get("hitos") else None)
    if not anio:
        print("falta el año en calendario/demre.json", file=sys.stderr)
        sys.exit(1)

    hoy = hoy_chile().date()
    # El tablero muestra TODO el año: los que vienen y los que ya pasaron (marcados
    # como rendidos). Asi no desaparecen fechas y no se congela tras el ultimo hito.
    hitos = sorted(cfg.get("hitos", []), key=lambda h: (h["fecha"], h.get("hora") or ""))
    if not hitos:
        print("no hay hitos en calendario/demre.json: no se publica nada")
        return
    partes = bloques(hitos)

    poner_apodo()
    poner_avatar()
    yo = peticion_json("GET", "/users/@me")

    estado = cargar_estado()
    ids = [str(x) for x in (estado.get("mensajes") or []) if x]

    if estado.get("anio") and estado.get("anio") != anio:
        # Año nuevo: se borran TODOS los mensajes del año anterior.
        if ids:
            fallidos = [m for m in ids if not borrar(canal, m)]
            if fallidos:
                avisar(f"⚠️ Calendario DEMRE: no pude borrar {len(fallidos)} mensaje(s) del año "
                       f"{estado.get('anio')} ({', '.join(fallidos)}). Publiqué el año {anio} igual; "
                       "esos mensajes viejos hay que borrarlos a mano.")
        ids = []
    elif not ids:
        # Primera corrida con estado (o estado perdido): se adoptan los mensajes del canal.
        adoptados = adoptar(canal, yo.get("id"))
        if adoptados:
            print(f"se adoptan {len(adoptados)} mensaje(s) del calendario que ya estaban en el canal")
            if len(adoptados) > len(partes):
                # Hay mas mensajes del calendario que bloques: se editan los mas nuevos y los
                # viejos no se tocan (borrarlos es decision de una persona, no del script).
                sobran = adoptados[:len(adoptados) - len(partes)]
                ids = adoptados[len(adoptados) - len(partes):]
                avisar(f"⚠️ Calendario DEMRE: hay {len(adoptados)} mensajes del calendario en el canal "
                       f"y el año necesita {len(partes)}. Edité los {len(partes)} más nuevos y no toqué "
                       f"estos: {', '.join(sobran)}. Si sobran, hay que borrarlos a mano.")
            else:
                ids = adoptados

    nuevos = []
    for k, bloque in enumerate(partes, 1):
        payload, archivos = payload_de(bloque, hoy, anio, k, len(partes))
        if k <= len(ids):
            mid = ids[k - 1]
            try:
                codigo, _ = peticion_multipart("PATCH", f"/channels/{canal}/messages/{mid}", payload, archivos)
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    avisar(f"⚠️ Calendario DEMRE: el mensaje guardado ({mid}) ya no existe, así que hoy "
                           "no se actualizó nada. No publiqué uno nuevo para no duplicar el calendario. "
                           "Si hay que republicarlo: borrar ese id en calendario/estado.json y correr el "
                           "workflow a mano.")
                    return 1
                raise
            print(f"calendario editado ({mid}) -> {codigo}")
            nuevos.append(mid)
        else:
            codigo, datos = peticion_multipart("POST", f"/channels/{canal}/messages", payload, archivos)
            print(f"calendario publicado -> {codigo} {datos.get('id', '')}")
            nuevos.append(datos.get("id"))

    # Si el año necesita menos mensajes que antes, los que sobran se borran solos.
    for mid in ids[len(partes):]:
        if borrar(canal, mid):
            print(f"mensaje sobrante borrado ({mid})")
        else:
            avisar(f"⚠️ Calendario DEMRE: no pude borrar el mensaje sobrante ({mid}); quedó colgando abajo.")

    guardar_estado({"anio": anio, "mensajes": [x for x in nuevos if x]})
    print(f"estado guardado: año {anio}, {len(partes)} mensaje(s)")

    recordatorios(canal, hitos, hoy, yo.get("id"), anio)


if __name__ == "__main__":
    main()
