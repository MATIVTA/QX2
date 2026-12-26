#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Extrae la Oferta Definitiva de Carreras, Vacantes y Ponderaciones (Admision 2027)
del PDF oficial a un JSON con una fila por programa-sede.

Uso:  python3 extraer_oferta.py oferta-2027.pdf carreras2027.json
Requiere pymupdf (pip install pymupdf).
"""
import pymupdf, re, json, collections, sys, unicodedata

WEIGHT_KEYS = [('(M1)', 'm1'), ('(M2)', 'm2'), ('NEM', 'nem'), ('RANKING', 'ranking'),
               ('LECTORA', 'cl'), ('HISTORIA', 'hist'), ('ESPECIAL', 'esp'),
               ('PONDERADO', 'pondMin'), ('PROMEDIO', 'promMin'), ('CIENCIAS', 'cien')]
VAC_KEYS = [('1º', 'vac'), ('2º', 'vac2'), ('MC', 'mc'), ('BEA', 'bea'), ('PACE', 'pace'), ('REGULAR', 'vac')]
NUM = re.compile(r'\d{1,4}(?:[.,]\d{1,2})?')
VAC_ORDER = ['vac', 'vac2', 'mc', 'bea', 'pace']
REQ = ['nem', 'ranking', 'cl', 'm1', 'pondMin', 'promMin', 'vac']

CORTO = {
    'PONTIFICIA UNIVERSIDAD CATÓLICA DE CHILE': 'U. Católica de Chile',
    'PONTIFICIA UNIVERSIDAD CATÓLICA DE VALPARAÍSO': 'U. Católica de Valparaíso',
    'UNIVERSIDAD ACADEMIA DE HUMANISMO CRISTIANO': 'U. Academia de Humanismo Cristiano',
    'UNIVERSIDAD ADOLFO IBÁÑEZ': 'U. Adolfo Ibáñez',
    'UNIVERSIDAD ADVENTISTA DE CHILE': 'U. Adventista de Chile',
    'UNIVERSIDAD ALBERTO HURTADO': 'U. Alberto Hurtado',
    'UNIVERSIDAD ANDRÉS BELLO': 'U. Andrés Bello',
    'UNIVERSIDAD ARTURO PRAT DE CHILE': 'U. Arturo Prat',
    'UNIVERSIDAD AUSTRAL DE CHILE': 'U. Austral de Chile',
    'UNIVERSIDAD AUTÓNOMA DE CHILE': 'U. Autónoma de Chile',
    'UNIVERSIDAD BERNARDO O’HIGGINS': 'U. Bernardo O’Higgins',
    'UNIVERSIDAD CATÓLICA DE LA SANTÍSIMA CONCEPCIÓN': 'U. Católica de la Santísima Concepción',
    'UNIVERSIDAD CATÓLICA DE TEMUCO': 'U. Católica de Temuco',
    'UNIVERSIDAD CATÓLICA DEL MAULE': 'U. Católica del Maule',
    'UNIVERSIDAD CATÓLICA DEL NORTE': 'U. Católica del Norte',
    'UNIVERSIDAD CATÓLICA SILVA HENRÍQUEZ': 'U. Católica Silva Henríquez',
    'UNIVERSIDAD CENTRAL': 'U. Central de Chile',
    'UNIVERSIDAD DE ANTOFAGASTA': 'U. de Antofagasta',
    'UNIVERSIDAD DE ATACAMA': 'U. de Atacama',
    'UNIVERSIDAD DE AYSÉN': 'U. de Aysén',
    'UNIVERSIDAD DE CHILE': 'U. de Chile',
    'UNIVERSIDAD DE CONCEPCIÓN': 'U. de Concepción',
    'UNIVERSIDAD DE LA FRONTERA': 'U. de La Frontera',
    'UNIVERSIDAD DE LA SERENA': 'U. de La Serena',
    'UNIVERSIDAD DE LAS AMÉRICAS': 'U. de Las Américas',
    'UNIVERSIDAD DE LOS ANDES': 'U. de Los Andes',
    'UNIVERSIDAD DE LOS LAGOS': 'U. de Los Lagos',
    'UNIVERSIDAD DE MAGALLANES': 'U. de Magallanes',
    'UNIVERSIDAD DE O’HIGGINS': 'U. de O’Higgins',
    'UNIVERSIDAD DE PLAYA ANCHA': 'U. de Playa Ancha',
    'UNIVERSIDAD DE SANTIAGO DE CHILE': 'U. de Santiago',
    'UNIVERSIDAD DE TALCA': 'U. de Talca',
    'UNIVERSIDAD DE TARAPACÁ': 'U. de Tarapacá',
    'UNIVERSIDAD DE VALPARAÍSO': 'U. de Valparaíso',
    'UNIVERSIDAD DEL ALBA': 'U. del Alba',
    'UNIVERSIDAD DE BÍO-BÍO': 'U. del Bío-Bío',
    'UNIVERSIDAD DEL BÍO-BÍO': 'U. del Bío-Bío',
    'UNIVERSIDAD DEL DESARROLLO': 'U. del Desarrollo',
    'UNIVERSIDAD DIEGO PORTALES': 'U. Diego Portales',
    'UNIVERSIDAD FINIS TERRAE': 'U. Finis Terrae',
    'UNIVERSIDAD GABRIELA MISTRAL': 'U. Gabriela Mistral',
    'UNIVERSIDAD MAYOR': 'U. Mayor',
    'UNIVERSIDAD METROPOLITANA DE CIENCIAS DE LA EDUCACIÓN': 'U. Metropolitana de Cs. de la Educación',
    'UNIVERSIDAD SAN SEBASTIÁN': 'U. San Sebastián',
    'UNIVERSIDAD SANTO TOMÁS': 'U. Santo Tomás',
    'UNIVERSIDAD FEDERICO SANTA MARÍA': 'U. Técnica Federico Santa María',
    'UNIVERSIDAD TÉCNICA FEDERICO SANTA MARÍA': 'U. Técnica Federico Santa María',
    'UNIVERSIDAD TECNOLÓGICA METROPOLITANA': 'U. Tecnológica Metropolitana',
    'UNIVERSIDAD VIÑA DEL MAR': 'U. Viña del Mar',
}


def is_num(t):
    return t == '---' or NUM.fullmatch(t) is not None


def val(t):
    if t == '---':
        return None
    if re.fullmatch(r'\d+', t):
        return int(t)
    return float(t.replace(',', '.'))


def rotated(w):
    x0, y0, x1, y1 = w[:4]
    return (y1 - y0) > (x1 - x0) * 1.25 and not is_num(w[4])


def cx(w):
    return (w[0] + w[2]) / 2


def cy(w):
    return (w[1] + w[3]) / 2


def cluster1d(vals, gap):
    out = []
    for v in sorted(vals):
        if out and v - out[-1][-1] <= gap:
            out[-1].append(v)
        else:
            out.append([v])
    return [sum(g) / len(g) for g in out]


def label_group(texts):
    for kw, key in WEIGHT_KEYS + VAC_KEYS:
        if kw in texts:
            return key
    return None


def section_covers(doc):
    covers = []
    for i, p in enumerate(doc):
        big = []
        for b in p.get_text('dict')['blocks']:
            if b.get('type') != 0:
                continue
            for l in b['lines']:
                for s in l['spans']:
                    x0, y0, x1, y1 = s['bbox']
                    if 15 <= s['size'] <= 40 and y0 < 80 and x0 < 100 and s['text'].strip():
                        big.append((round(y0), round(x0), s['text'].strip()))
        if big:
            big.sort()
            covers.append((i + 1, ' '.join(t for _, _, t in big)))
    return covers


def parse_page(doc, pno, diag):
    page = doc[pno - 1]
    ws = [w for w in page.get_text('words') if w[1] > 5 and w[0] < 745]
    rot = [w for w in ws if rotated(w)]
    nem = [w for w in rot if w[4] == 'NEM']
    rank = [w for w in rot if w[4] == 'RANKING']
    if not nem or not rank:
        return None
    nem_x = cx(nem[0])
    num = [w for w in ws if w[0] > nem_x - 12 and is_num(w[4])]
    codes = [w for w in ws if re.fullmatch(r'\d{5}', w[4]) and w[0] < 130 and w[0] < nem_x - 100]
    if not codes or len(num) < 20:
        return None
    rowc = cluster1d([cy(w) for w in num], 5)
    rows = [(r, min(codes, key=lambda w: abs(cy(w) - r))) for r in rowc]
    rows = [(r, c) for r, c in rows if abs(cy(c) - r) <= 6]
    if not rows:
        return None
    hy = min(r for r, _ in rows) - 10
    hall = [w for w in ws if cy(w) < hy]
    lugar = [w for w in hall if w[4] == 'LUGAR'] or [w for w in hall if w[4] == 'IMPARTE'] or [w for w in hall if w[4] == 'QUE']
    if not lugar:
        return None
    # el limite entre la columna del nombre y la de la sede es la linea vertical de la tabla
    vlines = sorted({round(it['rect'].x0, 1) for it in page.get_drawings()
                     if it['rect'].width < 1.2 and it['rect'].height > 25})
    cand = [x for x in vlines if x > 120 and x < nem_x - 20]
    name_bound = cand[0] if cand else min(w[0] for w in lugar) - 5
    cols = cluster1d([cx(w) for w in num], 9)

    def lab_at(c, window=13):
        return label_group([w[4] for w in hall if abs(cx(w) - c) <= window])

    labels = [lab_at(c) for c in cols]
    if 'promMin' in labels and 'm2' in labels and 'pondMin' in labels:
        # bloque de ponderaciones: columnas opcionales entre M2 y PONDERADO
        i2, ip = labels.index('m2'), labels.index('pondMin')
        extra = list(range(i2 + 1, ip))
        names = ['esp', 'asig'][:len(extra)]
        for i, nm in zip(extra, names):
            labels[i] = nm
        # bloque de vacantes: orden fijo tras PUNTAJE PROMEDIO
        iprom = labels.index('promMin')
        p = 0
        for i in range(iprom + 1, len(cols)):
            lab = labels[i]
            if lab in VAC_ORDER:
                p = VAC_ORDER.index(lab) + 1
            else:
                while p < len(VAC_ORDER) and VAC_ORDER[p] in labels[:i]:
                    p += 1
                if p < len(VAC_ORDER):
                    labels[i] = VAC_ORDER[p]
                    p += 1
    if None in labels or not all(k in labels for k in REQ) or len(set(labels)) != len(labels):
        diag['rejected'].append((pno, [round(c) for c in cols], labels))
        return None
    out = []
    # Cada palabra se asigna a la fila cuya linea central le queda mas cerca (empate: la
    # fila de arriba, que es donde arranca el nombre cuando ocupa tres o mas lineas).
    asign = [[] for _ in rows]
    for w in ws:
        best, bd = -1, 1e9
        for i, (r, _c) in enumerate(rows):
            d = abs(cy(w) - r)
            if d < bd - 1e-6:
                best, bd = i, d
        if best >= 0 and bd <= 22:
            asign[best].append(w)
    for i, (r, code) in enumerate(rows):
        rec = {'pagina': pno, 'codigo': code[4], 'nombre': '', 'sede': ''}
        namew, sedew = [], []
        for w in asign[i]:
            if w is code:
                continue
            if w[0] < nem_x - 12:
                (namew if cx(w) < name_bound else sedew).append(w)
                continue
            if not is_num(w[4]):
                continue
            j = min(range(len(cols)), key=lambda j: abs(cx(w) - cols[j]))
            rec[labels[j]] = val(w[4])
        rec['nombre'] = ' '.join(w[4] for w in sorted(namew, key=lambda w: (round(cy(w)), w[0])))
        rec['sede'] = ' '.join(w[4] for w in sorted(sedew, key=lambda w: (round(cy(w)), w[0])))
        out.append(rec)
    return out


def main():
    pdf = sys.argv[1] if len(sys.argv) > 1 else 'oferta-2027.pdf'
    outs = sys.argv[2:] or ['carreras2027.json']
    doc = pymupdf.open(pdf)
    covers = section_covers(doc)
    print('portada:', ' '.join(doc[0].get_text().split())[:90])
    print('paginas:', len(doc), '| secciones:', len(covers))
    diag = collections.defaultdict(list)
    recs = []
    for pno in range(covers[0][0], len(doc) + 1):
        rows = parse_page(doc, pno, diag)
        if not rows:
            continue
        largo = None
        for sp, name in covers:
            if sp <= pno:
                largo = name
        for r in rows:
            r['uniLarga'] = largo
            r['uni'] = CORTO.get(largo.upper(), largo.title())
            recs.append(r)
    print('paginas de tabla:', len({r['pagina'] for r in recs}), '| rechazadas:', len(diag['rejected']))
    for x in diag['rejected']:
        print('   rechazada', x)

    # electiva + pesos
    for r in recs:
        h, c = r.get('hist'), r.get('cien')
        if h and c:
            r['electiva'] = 'any'
        elif h:
            r['electiva'] = 'hist'
        elif c:
            r['electiva'] = 'cien'
        else:
            r['electiva'] = 'none'
        r['electivaPct'] = (h or 0) if r['electiva'] in ('any', 'hist') else (c or 0)
        r.pop('_o', None)
        for k in ('nem', 'ranking', 'cl', 'm1', 'hist', 'cien', 'm2', 'esp', 'asig',
                  'pondMin', 'promMin', 'vac', 'vac2', 'mc', 'bea', 'pace'):
            if r.get(k) is None:
                r.pop(k, None)

    def wsum(r):
        base = sum(r.get(k) or 0 for k in ('nem', 'ranking', 'cl', 'm1', 'm2', 'esp'))
        e = r['electiva']
        if e == 'any':
            base += max(r.get('hist') or 0, r.get('cien') or 0)
        elif e == 'hist':
            base += r.get('hist') or 0
        elif e == 'cien':
            base += r.get('cien') or 0
        return base

    orden = ['uni', 'nombre', 'sede', 'codigo', 'pagina', 'nem', 'ranking', 'cl', 'm1',
             'hist', 'cien', 'm2', 'esp', 'asig', 'electiva', 'electivaPct',
             'pondMin', 'promMin', 'vac', 'vac2', 'mc', 'bea', 'pace']
    recs = [{k: r[k] for k in orden if k in r} for r in recs]
    recs.sort(key=lambda r: (r['uni'], r['nombre'], r['sede'], r['codigo']))
    print('filas:', len(recs), '| codigos distintos:', len({r['codigo'] for r in recs}))
    print('suma de pesos != 100:', sum(1 for r in recs if wsum(r) != 100))
    for r in [x for x in recs if wsum(x) != 100][:10]:
        print('   ', r['pagina'], r['codigo'], wsum(r), r['nombre'][:50])
    print('electivas:', collections.Counter(r['electiva'] for r in recs))
    print('sin nombre:', sum(1 for r in recs if not r['nombre']),
          '| sin sede:', sum(1 for r in recs if not r['sede']),
          '| sin pagina:', sum(1 for r in recs if not r['pagina']))
    print('con M2:', sum(1 for r in recs if r.get('m2')), '| con especial:', sum(1 for r in recs if r.get('esp')),
          '| con ponderado minimo:', sum(1 for r in recs if r.get('pondMin')),
          '| con promedio minimo:', sum(1 for r in recs if r.get('promMin')))
    print('sin promedio minimo:', [(r['pagina'], r['codigo']) for r in recs if not r.get('promMin')][:10])
    print('universidades:', len({r['uni'] for r in recs}))
    dup = collections.Counter((r['codigo'], r['sede']) for r in recs)
    print('pares codigo+sede repetidos:', [(k, v) for k, v in dup.items() if v > 1][:5])
    for path in outs:
        json.dump(recs, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
        print('escrito', path, len(json.dumps(recs, ensure_ascii=False).encode()), 'bytes')


main()
