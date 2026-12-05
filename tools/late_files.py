"""Saca las imágenes de intros e impact frames de su .js a archivos .webp sueltos.

Antes cada hoja iba dentro de assets/intros.js o assets/impacts.js como texto base64 (4,9 MB que se descargaban
enteros aunque solo se juegue con un personaje). Ahora el .js solo lleva los datos de cada hoja y la dirección
de su imagen (assets/late/<nombre>.webp): el juego descarga solo las del personaje que se usa.

- externalize(entradas): lo usan tools/make_intros.py y tools/make_impacts.py al escribir su .js.
- python3 tools/late_files.py: convierte los .js que ya existen (una sola vez)."""
import base64, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = 'assets/late'

def externalize(data):
    """{nombre: {..., src: 'data:image/webp;base64,...'}} -> src = 'assets/late/<nombre>.webp' (escribe el archivo)"""
    os.makedirs(os.path.join(ROOT, DIR), exist_ok=True)
    for n, d in data.items():
        src = d.get('src', '')
        if not src.startswith('data:'): continue
        path = '%s/%s.webp' % (DIR, n)
        raw = base64.b64decode(src.split(',', 1)[1])
        fp = os.path.join(ROOT, path)
        if not os.path.exists(fp) or open(fp, 'rb').read() != raw: open(fp, 'wb').write(raw)
        d['src'] = path
    return data

def convert(js):
    p = os.path.join(ROOT, js); head, data, tail = [], {}, []
    for line in open(p, encoding='utf-8'):
        m = re.match(r'window\.SPRITE_DATA\[("[^"]+")\] = (.*);\s*$', line)
        if m: data[json.loads(m.group(1))] = json.loads(m.group(2))
        elif data: tail.append(line.rstrip('\n'))
        else: head.append(line.rstrip('\n'))
    externalize(data)
    lines = head + ['window.SPRITE_DATA[%s] = %s;' % (json.dumps(n), json.dumps(data[n])) for n in sorted(data)] + tail
    open(p, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(js, len(data), 'hojas ·', os.path.getsize(p) // 1024, 'KB')

if __name__ == '__main__':
    for js in ('assets/intros.js', 'assets/impacts.js'): convert(js)
