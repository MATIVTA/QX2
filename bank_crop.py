#!/usr/bin/env python3
"""Recorta la imagen de una pregunta del banco en tiempo de publicacion.
Uso: python3 bank_crop.py '<row_json>' <salida.png>
row_json: una fila de bank_queue.csv en JSON (doc_url, rects="[[p,top,bottom],...]").
Descarga el PDF fuente, renderiza los tramos indicados y los apila en un PNG.
No guarda el PDF ni el PNG fuera del archivo de salida.
"""
import sys, json, os, tempfile, urllib.request
import fitz  # PyMuPDF
from PIL import Image

ZOOM = 2.4
LEFT, RIGHT = 15, 40
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'}

def download(url, dest):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r, open(dest, 'wb') as f:
        f.write(r.read())

def main():
    row = json.loads(sys.argv[1])
    out_path = sys.argv[2]
    rects = json.loads(row['rects'])
    with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp:
        pdf_path = tmp.name
    try:
        download(row['doc_url'], pdf_path)
        if os.path.getsize(pdf_path) < 10000:
            raise RuntimeError('descarga demasiado pequena (posible bloqueo)')
        doc = fitz.open(pdf_path)
        imgs = []
        for p, top, bottom in rects:
            page = doc[int(p)]
            clip = fitz.Rect(LEFT, float(top), page.rect.width - RIGHT, float(bottom))
            pix = page.get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM), clip=clip)
            imgs.append(Image.frombytes('RGB', (pix.width, pix.height), pix.samples))
        W = max(i.width for i in imgs)
        H = sum(i.height for i in imgs)
        out = Image.new('RGB', (W, H), 'white')
        y = 0
        for i in imgs:
            out.paste(i, (0, y)); y += i.height
        out.save(out_path, optimize=True)
        print(f'OK {out_path} {W}x{H}')
    finally:
        try: os.unlink(pdf_path)
        except OSError: pass

if __name__ == '__main__':
    main()
