#!/usr/bin/env python3
"""Añade al diccionario inglés (js/lang_en.js) las entradas de tools/i18n/*.json.

Formato de cada .json:
  {"dict":  {"texto en español": "English text", ...},
   "rules": [["regex en español", "English $1"], ...]}
- Las cifras de las claves van como # (igual que en lang_en.js): "Derrotado # veces".
- Las reglas se comparan con el texto entero (^…$) y las nuevas van al principio, antes que las genéricas.
- Se puede ejecutar las veces que haga falta: solo cambia lo que sea distinto.
Uso: python3 tools/i18n_add.py
"""
import glob
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'js', 'lang_en.js')
A, B = 'window.I18N_EN = ', ';\nwindow.I18N_RULES_EN = '

s = open(P, encoding='utf-8').read()
i, j = s.index(A), s.index(B)
head, d = s[:i], json.loads(s[i + len(A):j])
r = json.loads(s[j + len(B):].rstrip().rstrip(';'))

nd = nr = 0
for f in sorted(glob.glob(os.path.join(ROOT, 'tools', 'i18n', '*.json'))):
    x = json.load(open(f, encoding='utf-8'))
    for k, v in x.get('dict', {}).items():
        if d.get(k) != v:
            d[k] = v
            nd += 1
    for rule in reversed(x.get('rules', [])):
        if rule in r:
            continue
        r = [q for q in r if q[0] != rule[0]]          # la misma regex con otra traducción se sustituye
        r.insert(0, rule)
        nr += 1

open(P, 'w', encoding='utf-8').write(head + A + json.dumps(d, ensure_ascii=False, indent=0) + B + json.dumps(r, ensure_ascii=False, indent=0) + ';\n')
print(f'{nd} entradas y {nr} reglas nuevas o cambiadas · {len(d)} entradas y {len(r)} reglas en total')
