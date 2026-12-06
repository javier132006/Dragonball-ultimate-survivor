#!/usr/bin/env python3
"""Añade al diccionario inglés (js/lang_en.js) las entradas de tools/i18n/*.json.

Formato de cada .json:
  {"dict":  {"texto en español": "English text", ...},
   "rules": [["regex en español", "English $1"], ...],
   "keep":  true}     ← opcional: solo añade las claves que aún no estén (no toca las traducciones que ya hay)
- Las cifras de las claves van como # (igual que en lang_en.js): "Derrotado # veces".
- Las reglas se comparan con el texto entero (^…$) y las nuevas van al principio, antes que las genéricas.
  Con un tercer elemento "loose" (["regex", "English $1", "loose"]) van al final, justo antes de la genérica «A · B».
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
    keep = x.get('keep')                                 # "keep": true → solo añade lo que falte (no cambia traducciones que ya hay)
    for k, v in x.get('dict', {}).items():
        if keep and k in d:
            continue
        if d.get(k) != v:
            d[k] = v
            nd += 1
    for rule in reversed(x.get('rules', [])):
        loose, rule = len(rule) > 2 and rule[2] == 'loose', rule[:2]
        if rule in r:
            continue
        r = [q for q in r if q[0] != rule[0]]          # la misma regex con otra traducción se sustituye
        gen = [q[0] for q in r].index('(.+?) · (.+)') if loose and any(q[0] == '(.+?) · (.+)' for q in r) else 0
        r.insert(gen, rule)                             # las específicas van primero; las «loose», justo antes de la genérica «A · B»
        nr += 1

open(P, 'w', encoding='utf-8').write(head + A + json.dumps(d, ensure_ascii=False, indent=0) + B + json.dumps(r, ensure_ascii=False, indent=0) + ';\n')
print(f'{nd} entradas y {nr} reglas nuevas o cambiadas · {len(d)} entradas y {len(r)} reglas en total')
