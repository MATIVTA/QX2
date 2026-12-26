"""Motor de tarjetas de PAES X.

Copiado tal cual de tablero_img.py del repo PAES-X (función tarjeta_v4), para
que el calendario del DEMRE se vea idéntico al tablero de ensayos. Requiere
Pillow (pip install pillow). Solo dibuja texto, sin emojis.
"""
import io
import os

from PIL import Image, ImageDraw, ImageFont

W = 1000
MARGEN = 28
CARD_H = 206
GAP = 18
HEADER_H = 110
POR_PAGINA = 6

FONT_DIRS = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/liberation",
             "/usr/share/fonts/dejavu", "/Library/Fonts", "C:/Windows/Fonts"]


def fuente(bold, size):
    nombres = (["DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf", "arialbd.ttf"] if bold
               else ["DejaVuSans.ttf", "LiberationSans-Regular.ttf", "arial.ttf"])
    for d in FONT_DIRS:
        for n in nombres:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


FONDO = (32, 34, 37)
COLORES = {  # estado -> (relleno, relleno oscuro para franja inferior)
    "proximo": ((39, 137, 84), (30, 105, 66)),
    "pronto": ((214, 124, 30), (168, 96, 22)),
    "hoy": ((212, 170, 20), (165, 132, 14)),
    "pasado": ((84, 90, 99), (64, 69, 76)),
    "porconfirmar": ((86, 98, 190), (66, 76, 150)),
}
BLANCO = (255, 255, 255)
SUAVE = (232, 238, 235)


def recortar(draw, texto, fnt, ancho):
    if draw.textlength(texto, font=fnt) <= ancho:
        return texto
    while texto and draw.textlength(texto + "…", font=fnt) > ancho:
        texto = texto[:-1]
    return texto.rstrip() + "…"


def tarjeta(draw, y, c):
    """c: dict titulo, organiza, fecha, hora, modalidad, costo, estado, clave"""
    fill, dark = COLORES[c["clave"]]
    x0, x1 = MARGEN, W - MARGEN
    draw.rounded_rectangle([x0, y, x1, y + CARD_H], radius=22, fill=fill)
    # franja inferior mas oscura con fuente y estado
    draw.rounded_rectangle([x0, y + CARD_H - 42, x1, y + CARD_H], radius=22, fill=dark)
    draw.rectangle([x0, y + CARD_H - 42, x1, y + CARD_H - 28], fill=dark)
    izq = x0 + 26
    col_der = x0 + 610
    f_t, f_n, f_s, f_b = fuente(True, 31), fuente(False, 24), fuente(False, 21), fuente(True, 22)
    ancho_t = x1 - izq - 190
    for tam in (31, 28, 25, 22):
        f_t = fuente(True, tam)
        if draw.textlength(c["titulo"], font=f_t) <= ancho_t:
            break
    draw.text((izq, y + 16), recortar(draw, c["titulo"], f_t, ancho_t), font=f_t, fill=BLANCO)
    draw.text((izq, y + 62), recortar(draw, c["organiza"], f_n, col_der - izq - 20), font=f_n, fill=SUAVE)
    draw.text((izq, y + 98), "Fecha: " + c["fecha"], font=f_n, fill=BLANCO)
    # columna derecha
    draw.text((col_der, y + 62), "Modalidad: " + c["modalidad"], font=f_n, fill=BLANCO)
    draw.text((col_der, y + 98), "Hora: " + c["hora"], font=f_n, fill=BLANCO)
    draw.text((col_der, y + 134), "Costo: " + (c.get("costo") or "Por confirmar"), font=f_n, fill=BLANCO)
    # estado (pill arriba a la derecha)
    est = c["estado"]
    tw = draw.textlength(est, font=f_b)
    px1 = x1 - 22
    px0 = px1 - tw - 36
    draw.rounded_rectangle([px0, y + 16, px1, y + 54], radius=19, fill=(255, 255, 255))
    draw.text((px0 + 18, y + 22), est, font=f_b, fill=dark)
    draw.text((izq, y + CARD_H - 33), c["pie"], font=f_s, fill=SUAVE)


# ---- v4: tarjeta individual (layout del boceto del usuario) ----
CW, CH = 920, 258


def envolver(d, texto, fnt, ancho, max_lin=2):
    pal, lins, act = texto.split(), [], ""
    for p in pal:
        t = (act + " " + p).strip()
        if d.textlength(t, font=fnt) <= ancho:
            act = t
        else:
            lins.append(act); act = p
    lins.append(act)
    if len(lins) > max_lin:
        lins = lins[:max_lin]; lins[-1] = recortar(d, lins[-1] + " ...", fnt, ancho)
    return lins


def tarjeta_v4(c):
    """PNG RGBA de una tarjeta: titulo grande arriba, los detalles completos
    (sin recortar) y abajo la hora y el organizador. Nada se trunca: si un
    texto no entra, se baja el cuerpo o se reparte en mas lineas, y el alto de
    la tarjeta se ajusta al contenido."""
    fill, dark = COLORES[c["clave"]]

    # medidas primero, para saber cuanto mide la tarjeta
    medidor = ImageDraw.Draw(Image.new("RGBA", (CW, 10)))

    est = c["fecha_corta"] + " · " + (c["estado"].lower() if c["clave"] != "pasado" else "rendido")
    f_b = fuente(True, 20)
    tw = medidor.textlength(est, font=f_b)
    while tw + 60 > CW - 120 and f_b.size > 13:
        f_b = fuente(True, f_b.size - 1)
        tw = medidor.textlength(est, font=f_b)
    px1 = CW - 22
    px0 = px1 - tw - 30

    ancho_titulo = px0 - 30 - 18
    f_t, lins = fuente(True, 32), [c["titulo"]]
    for tam in (32, 29, 26, 23):
        f_t = fuente(True, tam)
        lins = envolver(medidor, c["titulo"], f_t, ancho_titulo, 2)
        if not any(l.endswith("...") for l in lins):
            break

    f_d = fuente(False, 23)
    det = (c.get("lugar") or "").strip()
    dl = envolver(medidor, det, f_d, CW - 60, 3) if det else []

    alto = 14 + len(lins) * (f_t.size + 6) + (8 + len(dl) * 28 if dl else 0) + 18 + 46
    alto = max(alto, 190)

    img = Image.new("RGBA", (CW, alto), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, CW - 1, alto - 1], radius=24, fill=fill, outline=dark, width=4)

    d.rounded_rectangle([px0, 18, px1, 54], radius=18, fill=(255, 255, 255))
    d.text((px0 + 15, 24), est, font=f_b, fill=dark)

    y = 14
    for l in lins:
        d.text((30, y), l, font=f_t, fill=BLANCO)
        y += f_t.size + 6

    yd = y + 6
    for l in dl:
        d.text((30, yd), l, font=f_d, fill=SUAVE)
        yd += 28

    mid = 560
    d.rounded_rectangle([mid, alto - 50, mid + 4, alto - 14], radius=2, fill=BLANCO)
    d.text((30, alto - 44), c["hora"], font=fuente(True, 24), fill=BLANCO)
    d.text((mid + 28, alto - 48), "Organiza", font=fuente(False, 18), fill=SUAVE)
    d.text((mid + 28, alto - 28), c["organiza"], font=fuente(True, 22), fill=BLANCO)

    b = io.BytesIO()
    img.save(b, "PNG", optimize=True)
    return b.getvalue()
