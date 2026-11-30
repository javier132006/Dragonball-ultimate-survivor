"""Goku Ultra Ego (pack de Andrés Gamen) -> luchador de Z Legends 3 para el Versus y forma de Goku en el 3D.

  python3 tools/make_gokuue.py "CARPETA CON LOS PNG" [--preview DIR]

El pack son 229 PNG sueltos (se nombran 0-228 por su orden al ordenar los archivos), cada uno ampliado a un tamaño distinto
(cada píxel original es un bloque de 3 a 20 px) y recortado por separado. Aquí:
  1. se devuelve cada fotograma a su tamaño de píxel original (como tools/make_broly3.py),
  2. se agrupan en las animaciones con nombre que usa Z Legends 3 (ANIMS, elegidas a ojo: el pack no trae nombres),
  3. se calcula el punto de apoyo (los pies) de cada fotograma y el punto de disparo de las técnicas,
  4. se montan los rayos (el pack trae el rayo y la pose por separado: van juntos en el mismo fotograma, como en el original).

Salida (mismo formato que tools/make_zl3_moves.py y tools/make_zl3_3d.py):
  assets/gokuue.js                hoja 'z_gokuue' (3D y Versus) con su tabla de animación
  assets/zl3/m/gokuue.js          tabla de animaciones del luchador · gokuue_<n>.webp: páginas del atlas
  assets/zl3/m/c_gokuue.webp      paneles de cinemática (entrada y Ultimate)
  assets/zl3/m/gokuue_t.js        sus técnicas (ZMOVE_T), su transformación en el 3D (ZMOVE_X) y su entrada en ZMOVE_LIST
Va en archivos propios para que no se pierda si se vuelven a generar los de Z Legends 3.
"""
import base64, glob, io, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
SRC = sys.argv[1]; PREV = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
FILES = sorted(glob.glob(os.path.join(SRC, '*.png')))
OUTM = os.path.join(ROOT, 'assets', 'zl3', 'm')
CID = 'gokuue'
PXH = 52.3                                                   # alto de casilla -> escala (hs), como el resto de hojas
PAGE = 2048


# ---------------------------------------------------------------------------------------------------------------
# 1. Fotogramas a su tamaño original
def block(a):
    """Tamaño del bloque (px de pantalla por píxel original) y su desfase: el mayor b en el que los cambios de color caen en una rejilla"""
    c = a.astype(np.int32); c[c[..., 3] < 20] = 0
    px = np.where(np.abs(np.diff(c, axis=1)).sum(axis=2) > 40)[1] + 1; py = np.where(np.abs(np.diff(c, axis=0)).sum(axis=2) > 40)[0] + 1
    best = []
    for b in range(2, 22):
        hx = np.bincount(px % b, minlength=b); hy = np.bincount(py % b, minlength=b)
        best.append(((hx.max() / max(1, hx.sum()) + hy.max() / max(1, hy.sum())) / 2, b, int(hx.argmax()), int(hy.argmax())))
    top = max(s for s, *_ in best)
    return max((b, ox, oy) for s, b, ox, oy in best if s > top - 0.03)


_N = {}
def native(i):
    """Fotograma i a su tamaño original (un píxel por bloque), recortado al contenido"""
    if i in _N: return _N[i]
    a = np.array(Image.open(FILES[i]).convert('RGBA')); al = a[..., 3] > 20
    ys, xs = np.where(al); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    b, ox, oy = BLOCK.get(i) or block(a)
    X = np.arange(ox % b - b + b // 2, a.shape[1], b); X = X[X >= 0]; Y = np.arange(oy % b - b + b // 2, a.shape[0], b); Y = Y[Y >= 0]
    s = a[np.ix_(Y, X)].copy(); s[s[..., 3] < 128] = 0; s[s[..., 3] >= 128, 3] = 255
    al = s[..., 3] > 0; ys, xs = np.where(al)
    _N[i] = Image.fromarray(s[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return _N[i]


BLOCK = {}                                                   # (bloque, desfase x, desfase y) a mano, si la detección falla


# ---------------------------------------------------------------------------------------------------------------
# 2. Punto de apoyo: x = centro del pantalón naranja (la cadera), y = lo más bajo del cuerpo debajo de él
def is_pants(a):
    r, g, b, al = (a[..., k].astype(int) for k in range(4))
    return (al > 0) & (r > 170) & (g > 70) & (g < 175) & (b < 95) & (r - g > 60)


def anchor(i):
    if i in ANC: return ANC[i]
    im = native(i); a = np.array(im); al = a[..., 3] > 0; H, W = al.shape
    p = is_pants(a)
    if i in DUO:                                             # con Goku Ultra Instinto al lado: solo cuenta el de la izquierda (Ultra Ego)
        p[:, int(W * 0.55):] = False
        if p.sum() < 12: p = al & (a[..., 0] > 190) & (a[..., 2] > 170); p[:, int(W * 0.5):] = False   # destello: su silueta rosa
    ys, xs = np.where(p)
    if len(xs) < 12: return (W / 2, H)                        # sin cuerpo (efecto): centro abajo
    cx = float(np.median(xs))
    lo, hi = int(max(0, cx - 11)), int(min(W, cx + 12))      # los pies: lo más bajo cerca de la cadera (las estelas quedan fuera)
    cols = np.where(al[:, lo:hi].any(axis=0))[0]
    bottom = max(np.where(al[:, lo + c])[0].max() for c in cols) + 1 if len(cols) else H
    return (round(cx, 1), int(bottom))


DUO = set(range(184, 192))                                  # fotogramas con los dos Gokus (Doble Kamehameha)
ANC = {}                                                     # anclas a mano (x, y) en px del fotograma nativo
LIFT = {}                                                    # px que se levanta del suelo un fotograma en el aire (solo la hoja del 3D)


# ---------------------------------------------------------------------------------------------------------------
# 3. Fotogramas montados (pose + rayo): ('pose', i, 'fx', j, dx, dy) con el rayo pegado a la mano
def hand(i):
    """Punta de la mano que dispara: el píxel opaco más a la derecha entre el 25 % y el 60 % de la altura"""
    a = np.array(native(i))[..., 3] > 0; H = a.shape[0]
    band = a[int(H * 0.25):int(H * 0.6)]; xs = np.where(band.any(axis=0))[0]
    x = int(xs.max()); ys = np.where(band[:, x])[0]
    return x, int(H * 0.25 + ys.mean())


def beam_at(fr, y_frac=0.5):
    """Altura del eje de un rayo (fila con más píxeles opacos en su mitad izquierda)"""
    a = np.array(native(fr))[..., 3] > 0; h, w = a.shape
    return int(np.argmax(a[:, :max(4, w // 3)].sum(axis=1)))


def compose(pose, fx, over=0, dy=0):
    """La pose con el efecto a su derecha, empezando en la mano (over: px que se mete el efecto sobre la mano)"""
    P = native(pose); E = native(fx); hx, hy = hand(pose); ey = beam_at(fx) + dy
    x0 = hx - over; y0 = hy - ey
    L = min(0, x0); T = min(0, y0); R = max(P.width, x0 + E.width); B = max(P.height, y0 + E.height)
    C = Image.new('RGBA', (R - L, B - T), (0, 0, 0, 0))
    C.alpha_composite(E, (x0 - L, y0 - T)); C.alpha_composite(P, (-L, -T))
    ax, ay = anchor(pose)
    return C, (ax - L, ay - T), (hx - L, hy - T)


# ---------------------------------------------------------------------------------------------------------------
# 4. Animaciones (nombres de Z Legends 3). Cada una: (fps, bucle, [fotogramas]); un fotograma: número del pack,
#    (número, duración en ticks) o ('c', pose, efecto, solape, dy) para los montados
A_ = {}
def anim(name, fps, loop, frames, rep=1):
    A_[name] = (fps, loop, frames, rep)


IDLE = list(range(24, 29))                                   # (20-23 es otra postura: no encaja en el bucle)
anim('Parado', 8, 1, IDLE)
anim('MovimentoParaFrente', 10, 1, [55, 198, 56, 198])
anim('MovimentoParaTras', 8, 1, [53, 57])
anim('Pulando', 10, 0, [40, 41, (38, 2), 39])
anim('Agachado', 6, 1, [42, 43])
anim('Dash_Start', 14, 0, [35])
anim('Dash', 10, 1, [77, 78])
# golpes: ligero 1-3, medio, fuerte (en el suelo) y en el aire
anim('Attack_Light_1', 16, 0, [44, 45, 46, 47])
anim('Attack_Light_2', 16, 0, [172, 173, (174, 2)])
anim('Attack_Light_3', 16, 0, [51, 50, 52])
anim('Attack_Medium', 16, 0, [65, 67, 68, 64])
anim('Attack_Heavy', 14, 0, [61, 62, 63, (72, 2)])
anim('Attack_Light_Aereo', 16, 0, [83, 84, 85])
anim('Attack_Medium_Aereo', 16, 0, [86, 87, 88, 89])
anim('Attack_Medium_Aereo_Frente', 16, 0, [86, 87, 88, 89])
anim('Attack_Heavy_Aereo', 14, 0, [72, 73, (73, 2)])
anim('Attack_Heavy_Aereo_Baixo', 14, 0, [69, 70, 71])
anim('Attack_Light_Agachado', 16, 0, [42, 69, 43])
anim('Attack_Medium_Agachado', 16, 0, [42, 70, 71])
anim('Attack_Heavy_Agachado', 14, 0, [42, 54, 43])
# defensa y golpes recibidos
anim('Defesa_Chao', 12, 0, [90])
anim('Defesa_Ar', 12, 0, [91])
anim('Dano_Chao1', 12, 0, [92, 92, 90])
anim('Dano_Chao2', 12, 0, [93, 93, 90])
anim('Dano_Aereo1', 12, 0, [92])
anim('Dano_Aereo2', 12, 0, [93])
anim('Dano_Aereo3', 12, 0, [94])
anim('Dano_Aereo4', 12, 0, [97])
anim('SendoLancado_LADO', 10, 1, [94])
anim('SendoLancado_CIMA', 10, 1, [97])
anim('SendoLancado_BATENDO_NA_PAREDE', 12, 0, [93])
anim('Caido', 6, 0, [95, (95, 6), 96])
# ki, Sparking, teletransporte y relevo
anim('CarregandoKi_Stage1', 12, 0, [120, 121, 122])
anim('CarregandoKi_Stage2', 12, 1, [123, 124, 125, 126])
anim('CarregandoKi_Stage3', 12, 1, list(range(128, 136)))
anim('Sparking', 12, 0, [120, 121, 122, 123, 124, 125, 126, (127, 3)])
anim('Teletransporte_Chao', 16, 0, [58, 59, 60])
anim('Troca_De_Personagem', 16, 0, [200, 201, 202])
anim('Change_Pt1', 16, 0, [201, 202])
anim('Change_Pt2', 16, 0, [203])
anim('Change_Pt3', 10, 0, [15, 16])
# entrada (Goku base se transforma), victoria y transformación del 3D (desde la forma de antes)
anim('Intro_Pt1', 6, 0, [0, 1, 2, 1])
anim('Intro_Pt2', 10, 0, [3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 13, 14, (15, 3)])
anim('Vitoria', 6, 0, [19, 18, 17, 15])
anim('Vitoria_Final', 8, 0, [13, 14, 13, 14])
anim('Pose_De_Vitoria', 6, 1, [13, 14])
anim('Transformation_Pt1', 12, 0, [4, 5, 6])
anim('Transformation_Pt2', 12, 0, [7, 8, 9, 10, 11, 12])
anim('Transformation_Final', 8, 0, [13, 14, 15])
# Vuelta a la forma base (3D): tranquila al pulsar H, agotado cuando se queda sin ki
anim('Revert', 8, 0, [(208, 3), 209, 210, 211, (212, 2), (213, 5)])
anim('Revert_Cansado', 7, 0, [(214, 3), 215, 216, (217, 2), (218, 5)])
# Especial 1 · HAKAI: apunta con el dedo y lanza la esfera de destrucción (objeto aparte: viaja hasta el rival)
anim('Special_Hakai_Pt1', 12, 0, [103, 104, 105, 104, 105])
anim('Special_Hakai_Final', 12, 0, [106, (107, 6)])
anim('Hakai_Orb', 14, 1, list(range(108, 115)))
# Especial 2 · RÁFAGA DEL EGO: se lanza volando y encadena patadas
anim('Special_EgoRush_Pt1', 14, 0, [35, 36])
anim('Special_EgoRush_Pt2', 12, 1, [82])
anim('Special_EgoRush_Acertou', 16, 0, [83, 84, 85, 86, 87, 88, 89, 73, (74, 2)])
anim('Special_EgoRush_Errou', 10, 0, [74, 74])
# Especial 5 (en el aire) · KAMEHAMEHA MORADO: concentra la energía en las manos y lanza un rayo morado
anim('Special_PurpleKamehameha_Pt1', 10, 0, [158, 159, 160, 161, 160, 161])
anim('Special_PurpleKamehameha_Final', 12, 0, [('c', 164, 162, 6, 0), ('c', 164, 163, 6, 0)] * 6 + [(164, 2)])
# Especial 6 (en el aire, moviéndote) · ESFERA ESPIRAL: lanza una esfera de energía en espiral que estalla en un anillo
anim('Special_SpiralSphere_Pt1', 12, 0, [199, (199, 2)])
anim('Special_SpiralSphere_Final', 12, 0, [(204, 6)])
anim('Spiral_Orb', 14, 1, [205, 206])
anim('Spiral_Boom', 12, 0, [206, 207, (207, 2)])
# Especial 7 (en el aire, arriba) · KAMEHAMEHA AZUL: aura azul, destello y rayo azul
anim('Special_BlueKamehameha_Pt1', 12, 0, [165, 166, 165, 166, 167])
anim('Special_BlueKamehameha_Final', 12, 0, [168] + [('c', 169, 170, 6, 0), ('c', 169, 171, 6, 0)] * 6 + [(168, 2)])
# Especial 8 (en el aire, abajo) · ESFERA GIGANTE: crea una esfera oscura, la lanza y se vuelve gigante; implosiona al tocar
anim('Special_GiantSphere_Pt1', 10, 0, [136, 137, 138, 137, 138])
anim('Special_GiantSphere_Final', 12, 0, [139, (140, 6)])
anim('Giant_Orb', 12, 1, [141, 142, 143])
anim('Giant_Boom', 12, 0, [154, 155, 156, 157, (157, 2)])
# Contraataque · PUÑO DEL EGO: espera el golpe, carga el puño y sale disparado
anim('Special_EgoFist_Pt1', 14, 0, [193, 194, 195])
anim('Special_EgoFist_Final', 14, 0, [196, 197, 196, (197, 2)])
# Disparos de ki normales: desde el suelo con el dedo, en el aire lanzando la esfera; el proyectil, la esfera amarilla
anim('Ki_Blast', 18, 0, [115, 116, (117, 2)])
anim('Ki_Blast_Aereo', 16, 0, [98, 99, (100, 2)])
anim('Ki_Ball', 12, 1, [101, 102])
# Especial 3 · DOBLE KAMEHAMEHA: aparece Goku Ultra Instinto y disparan juntos
anim('Special_DoubleKamehameha_Pt1', 10, 0, [183, 184, 185, 186])
anim('Special_DoubleKamehameha_Pt2', 12, 0, [187, 188, 187, 188, 189])
anim('Special_DoubleKamehameha_Pt3', 10, 0, [190, 191])
anim('Special_DoubleKamehameha_Final', 12, 0, [('c', 191, 192, 14, 0)] * 10 + [190])
# Especial 4 · EGO DESTRUCTOR: concentra su energía y se potencia
anim('Special_EgoDestroyer', 12, 0, list(range(144, 154)))
# Ultimate · KAMEHAMEHA DEL EGO: carga la esfera en la mano y lanza un rayo gigante (con los paneles de la mano)
anim('Ultimate_EgoKamehameha_Pt1', 10, 0, [173, 174, (175, 2), (176, 4)])
anim('Ultimate_EgoKamehameha_Pt2', 10, 0, [(176, 2)])
anim('Ultimate_EgoKamehameha_Final', 12, 0, [('c', 176, 181, 10, 0), ('c', 176, 182, 10, 0)] * 8 + [(176, 3)])

# Paneles de cinemática (160x90 en el original; aquí 129x90): entrada (I) y Ultimate (U), con su duración en ms
PANELS = {'I': [(29, 160), (30, 160), (31, 120), (32, 120), (33, 400)], 'U': [(178, 300), (179, 220), (180, 500)]}

# Hoja del 3D (z_gokuue): papel -> fotogramas (como tools/make_zl3_3d.py)
ROLES = [('idle', IDLE), ('walk', [55, 198, 56, 198]), ('atk', [45, 174, 67]), ('crit', [63]), ('beam', [107]), ('hurt', [92]),
         ('death', [92, 94, 95]), ('dash', [78]), ('chgIn', [120]), ('chg', list(range(128, 136)))]
CENTER3D = {94, 95, 78}                                      # en el aire o tumbado: se centran por su caja
LIFT.update({94: 8, 78: 5})


FXC = set(range(108, 115)) | {101, 102, 141, 142, 143, 154, 155, 156, 157, 205, 206, 207}                                  # efectos sueltos (la esfera Hakai): ancla en su centro


def frame_img(fr):
    """(imagen, ancla, punto de disparo o None) de un fotograma de ANIMS"""
    if isinstance(fr, tuple) and fr[0] == 'c':
        C, anc, hp = compose(fr[1], fr[2], fr[3], fr[4]); return C, anc, hp
    im = native(fr)
    if fr in FXC: return im, (im.width / 2, im.height / 2), None
    return im, anchor(fr), None


# ---------------------------------------------------------------------------------------------------------------
# 5. Atlas y tablas
def pages_of(frames):
    """Las imágenes (sin repetir) en páginas de PAGE x PAGE por estantes. Devuelve ([páginas], [(página, x, y)] por imagen)"""
    import hashlib
    uniq, ref, seen = [], [], {}
    for im in frames:
        h = hashlib.md5(im.tobytes() + bytes(str(im.size), 'ascii')).hexdigest()
        if h not in seen: seen[h] = len(uniq); uniq.append(im)
        ref.append(seen[h])
    order = sorted(range(len(uniq)), key=lambda k: (-uniq[k].height, -uniq[k].width))
    pages, pos = [], [None] * len(uniq)
    for k in order:
        w, h = uniq[k].size; placed = False
        for pi, pg in enumerate(pages):
            x, y, row = pg['x'], pg['y'], pg['row']
            if x + w + 1 > PAGE: x, y, row = 0, y + row + 1, 0
            if y + h <= PAGE:
                pos[k] = (pi, x, y); pg['items'].append(k); pg['x'], pg['y'], pg['row'] = x + w + 1, y, max(row, h); pg['W'] = max(pg['W'], x + w); placed = True; break
        if not placed:
            pages.append({'x': w + 1, 'y': 0, 'row': h, 'items': [k], 'W': w}); pos[k] = (len(pages) - 1, 0, 0)
    ims = []
    for pg in pages:
        H = max(pos[k][2] + uniq[k].height for k in pg['items'])
        A = Image.new('RGBA', (pg['W'], H), (0, 0, 0, 0))
        for k in pg['items']: A.paste(uniq[k], pos[k][1:])
        ims.append(A)
    return ims, [pos[r] for r in ref]


def ticks(fr):
    return fr[1] if isinstance(fr, tuple) and fr[0] != 'c' else 1


def base_of(fr):
    return fr[0] if isinstance(fr, tuple) and fr[0] != 'c' else fr


def adur(name):
    fps, loop, frames, rep = A_[name]
    return round(sum(ticks(f) for f in frames) * rep / fps, 3)


def groups(names):
    import re
    G = {}
    for n in names:
        if re.search(r'Errou', n): continue
        b = re.sub(r'(_Pt\d+.*|_Final.*|_Acertou.*|_Start)$', '', n)
        G.setdefault(b, []).append(n)
    return G


def build_package():
    crops, rows = [], []
    for name, (fps, loop, frames, rep) in A_.items():
        for fr in frames:
            im, anc, hp = frame_img(base_of(fr)); crops.append(im); rows.append((name, fr, im, anc, hp))
    pages, pos = pages_of(crops)
    table = {}
    for (name, fr, im, anc, hp), (pg, x, y) in zip(rows, pos):
        fps, loop, frames, rep = A_[name]
        t = table.setdefault(name, {'fps': fps, 'l': loop, 'f': []})
        if rep > 1: t['r'] = rep
        e = [pg, x, y, im.width, im.height, round(anc[0], 1), round(anc[1], 1), ticks(fr)]
        if hp: e += [round(hp[0], 1), round(hp[1], 1)]
        t['f'].append(e)
    iw, ih = native(IDLE[0]).size
    for i, im in enumerate(pages): im.save(os.path.join(OUTM, '%s_%d.webp' % (CID, i)), 'WEBP', lossless=True, quality=100, method=6, exact=True)
    js = 'ZMoves.add(%s, %s);\n' % (json.dumps(CID), json.dumps({'p': len(pages), 'a': table, 'g': groups(list(table)), 'iw': iw, 'ih': ih}, separators=(',', ':')))
    open(os.path.join(OUTM, CID + '.js'), 'w').write('// Generado por tools/make_gokuue.py (Goku Ultra Ego: sprites de Andrés Gamen) — no editar a mano\n' + js)
    return pages, table


def build_panels():
    ims, rows = [], {}
    for k, L in PANELS.items():
        rows[k] = []
        for i, ms in L: rows[k].append([len(ims), ms]); ims.append(native(i))
    pages, pos = pages_of(ims)
    assert len(pages) == 1
    pages[0].save(os.path.join(OUTM, 'c_%s.webp' % CID), 'WEBP', lossless=True, quality=100, method=6, exact=True)
    return {k: [[pos[i][1], pos[i][2], ims[i].width, ims[i].height, ms] for i, ms in v] for k, v in rows.items()}


def reach(names, start=0):
    """Lo que llega el golpe hacia delante (px desde el ancla) en las partes `names` (desde la parte `start`)"""
    R = 0
    for n in names[start:]:
        for fr in A_[n][2]:
            im, anc, hp = frame_img(base_of(fr)); R = max(R, im.width - anc[0])
    return round(R)


def part(n, loop=None):
    return [n, adur(n), A_[n][1] if loop is None else loop]


def build_table(C):
    T = {}
    U = ['Ultimate_EgoKamehameha_Pt1', 'Ultimate_EgoKamehameha_Pt2', 'Ultimate_EgoKamehameha_Final']
    T['U'] = {'n': 'KAMEHAMEHA DEL EGO', 'P': [part(n) for n in U], 'H': [], 'E': [], 'k': 'beam', 'rel': [2, 0.03], 'lp': -1, 'R': reach(U, 2), 'fx': None}
    hak = ['Special_Hakai_Pt1', 'Special_Hakai_Final']
    rush = ['Special_EgoRush_Pt1', 'Special_EgoRush_Pt2']
    dk = ['Special_DoubleKamehameha_Pt1', 'Special_DoubleKamehameha_Pt2', 'Special_DoubleKamehameha_Pt3', 'Special_DoubleKamehameha_Final']
    S = [
        {'P': [part(n) for n in hak], 'H': [], 'E': [], 'k': 'shot', 'rel': [1, 0.05], 'R': reach(hak), 'n': 'HAKAI', 'fxp': 'Hakai_Orb'},
        {'P': [part(n) for n in rush], 'H': [part('Special_EgoRush_Acertou')], 'E': [part('Special_EgoRush_Errou')], 'k': 'rush', 'rel': [0, 0.1], 'R': reach(rush), 'n': 'RÁFAGA DEL EGO'},
        {'P': [part(n) for n in dk], 'H': [], 'E': [], 'k': 'beam', 'rel': [3, 0.03], 'R': reach(dk, 3), 'n': 'DOBLE KAMEHAMEHA'},
        {'P': [part('Special_EgoDestroyer')], 'H': [], 'E': [], 'k': 'buff', 'rel': [0, 0.25], 'R': reach(['Special_EgoDestroyer']), 'n': 'EGO DESTRUCTOR'},
    ]
    # En el aire (versus/sim.js startSpec: con más de cuatro, las cuatro siguientes son las del aire, por el mismo orden)
    pk = ['Special_PurpleKamehameha_Pt1', 'Special_PurpleKamehameha_Final']
    sp = ['Special_SpiralSphere_Pt1', 'Special_SpiralSphere_Final']
    bk = ['Special_BlueKamehameha_Pt1', 'Special_BlueKamehameha_Final']
    gs = ['Special_GiantSphere_Pt1', 'Special_GiantSphere_Final']
    S += [
        {'P': [part(n) for n in pk], 'H': [], 'E': [], 'k': 'beam', 'rel': [1, 0.03], 'R': reach(pk, 1), 'n': 'KAMEHAMEHA MORADO'},
        {'P': [part(n) for n in sp], 'H': [], 'E': [], 'k': 'shot', 'rel': [1, 0.05], 'R': reach(sp), 'n': 'ESFERA ESPIRAL', 'fxp': 'Spiral_Orb', 'fxb': 'Spiral_Boom', 'fxs': 0.7, 'fxr': 2.6},
        {'P': [part(n) for n in bk], 'H': [], 'E': [], 'k': 'beam', 'rel': [1, 0.1], 'R': reach(bk, 1), 'n': 'KAMEHAMEHA AZUL'},
        {'P': [part(n) for n in gs], 'H': [], 'E': [], 'k': 'shot', 'rel': [1, 0.08], 'R': reach(gs), 'n': 'ESFERA GIGANTE', 'fxp': 'Giant_Orb', 'fxb': 'Giant_Boom', 'fxs': 0.6, 'fxr': 4.2},
    ]
    for s in S: s['d'] = round(sum(p[1] for p in s['P']), 2)
    T['S'] = S
    ef = ['Special_EgoFist_Pt1', 'Special_EgoFist_Final']
    T['K'] = {'P': [part(n) for n in ef], 'H': [], 'E': [], 'k': 'rush', 'rel': [1, 0], 'R': reach(ef), 'n': 'PUÑO DEL EGO'}
    T['kb'] = ['Ki_Ball', 0.4]
    T['R'] = [part('Revert')]; T['Rc'] = [part('Revert_Cansado')]   # vuelta a la forma base en el 3D (js/game.js revertForm)                                      # proyectil de sus disparos de ki normales
    T['I'] = [part('Intro_Pt1'), part('Intro_Pt2')]
    T['V'] = [part('Vitoria'), part('Vitoria_Final'), ['Pose_De_Vitoria', adur('Pose_De_Vitoria'), 1]]
    T['C'] = C
    X = {'goku/ULTRA EGO': [CID, [part('Transformation_Pt1'), part('Transformation_Pt2'), part('Transformation_Final')]]}
    js = ('// Generado por tools/make_gokuue.py (Goku Ultra Ego: sprites de Andrés Gamen) — no editar a mano\n'
          '// Sus técnicas (mismo formato que assets/zl3/m/list.js) y su transformación en el 3D\n'
          'if (window.ZMOVE_LIST && !ZMOVE_LIST.includes(%s)) ZMOVE_LIST.push(%s);\n'
          'window.ZMOVE_T = window.ZMOVE_T || {}; ZMOVE_T[%s] = %s;\n'
          'window.ZMOVE_X = window.ZMOVE_X || {}; Object.assign(ZMOVE_X, %s);\n') % (
        json.dumps(CID), json.dumps(CID), json.dumps(CID), json.dumps(T, separators=(',', ':'), ensure_ascii=False), json.dumps(X, separators=(',', ':'), ensure_ascii=False))
    open(os.path.join(OUTM, CID + '_t.js'), 'w', encoding='utf-8').write(js)
    return T


def build_sheet():
    uniq, idx, seq = [], {}, {}
    for r, L in ROLES:
        seq[r] = []
        for i in L:
            if i not in idx: idx[i] = len(uniq); uniq.append(i)
            seq[r].append(idx[i])
    ims = [native(i) for i in uniq]
    ax = [im.width / 2 if i in CENTER3D else anchor(i)[0] for i, im in zip(uniq, ims)]
    ay = [im.height if i in CENTER3D else anchor(i)[1] for i, im in zip(uniq, ims)]
    ax = [int(round(a)) for a in ax]
    half = max(max(ax), max(im.width - a for im, a in zip(ims, ax))); half += half % 2
    U = max(a + LIFT.get(i, 0) for i, a in zip(uniq, ay)); D = max(max(im.height - a for im, a in zip(ims, ay)), 0)
    pad = 2; cw = half * 2; ch = U + D + pad + 1; ch += ch % 2
    n = len(uniq); cols = min(n, 6); rows = (n + cols - 1) // cols
    sheet = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
    for k, (i, im) in enumerate(zip(uniq, ims)):
        sheet.paste(im, ((k % cols) * cw + half - ax[k], (k // cols) * ch + ch - pad - D - LIFT.get(i, 0) - ay[k]))
    anim = dict(idle=seq['idle'][0], idleSeq=seq['idle'], walk=seq['walk'], atk=seq['atk'][0], atkSeq=seq['atk'], atk2=seq['beam'][0], crit=seq['crit'][0],
                hurt=seq['hurt'][0], dash=seq['dash'][0], death=seq['death'], chgIn=seq['chgIn'], chgSeq=seq['chg'])
    meta = dict(cols=cols, rows=rows, w=cw, h=ch, hs=round(ch / PXH, 4), anc=round((pad + D) / ch, 4), px=1)
    buf = io.BytesIO(); sheet.save(buf, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    meta['src'] = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(); meta['anim'] = anim
    with open(os.path.join(ROOT, 'assets', 'gokuue.js'), 'w') as f:
        f.write('/* Generado por tools/make_gokuue.py. Goku Ultra Ego: sprites de Andrés Gamen. */\n'
                'window.SPRITE_DATA = window.SPRITE_DATA || {};\nwindow.SPRITE_DATA["z_%s"] = %s;\n' % (CID, json.dumps(meta, separators=(',', ':'))))
    return sheet, meta, uniq


# ---------------------------------------------------------------------------------------------------------------
# Vistas previas: cada animación en tira (con su ancla en rojo) y la hoja del 3D
def previews(table, pages, sheet, meta, uniq):
    from PIL import ImageDraw
    os.makedirs(PREV, exist_ok=True)
    k = 3
    for name, t in table.items():
        F = t['f']; wmax = max(f[3] for f in F); L = max(f[5] for f in F); R = max(f[3] - f[5] for f in F); Up = max(f[6] for f in F); Dn = max(f[4] - f[6] for f in F)
        cw, ch = int(L + R) + 4, int(Up + Dn) + 4
        S = Image.new('RGBA', (cw * len(F) * k, ch * k + 14), (70, 100, 70, 255)); d = ImageDraw.Draw(S)
        for j, f in enumerate(F):
            im = pages[f[0]].crop((f[1], f[2], f[1] + f[3], f[2] + f[4]))
            ox = int(L - f[5]) + 2; oy = int(Up - f[6]) + 2
            C = Image.new('RGBA', (cw, ch), (0, 0, 0, 0)); C.paste(im, (ox, oy))
            S.alpha_composite(C.resize((cw * k, ch * k), Image.NEAREST), (j * cw * k, 14))
            gx = int(L + 2) * k + j * cw * k; gy = int(Up + 2) * k + 14
            d.line((j * cw * k, gy, (j + 1) * cw * k - 1, gy), fill=(40, 60, 40, 255)); d.line((gx, gy - 8, gx, gy + 3), fill=(255, 40, 40, 255))
            if len(f) > 8: d.ellipse((j * cw * k + (ox + f[8]) * k - 3, 14 + (oy + f[9]) * k - 3, j * cw * k + (ox + f[8]) * k + 3, 14 + (oy + f[9]) * k + 3), outline=(255, 255, 0, 255))
        d.text((2, 1), name, fill=(255, 255, 0, 255))
        S.convert('RGB').save(os.path.join(PREV, 'a_' + name + '.png'))
    P = Image.new('RGBA', (sheet.width * 3, sheet.height * 3), (40, 44, 70, 255)); P.alpha_composite(sheet.resize(P.size, Image.NEAREST)); d = ImageDraw.Draw(P)
    for n, i in enumerate(uniq):
        x = (n % meta['cols']) * meta['w'] * 3; y = (n // meta['cols']) * meta['h'] * 3
        d.rectangle((x, y, x + meta['w'] * 3 - 1, y + meta['h'] * 3 - 1), outline=(90, 96, 130, 255))
        gy = y + int(meta['h'] * (1 - meta['anc'])) * 3
        d.line((x + meta['w'] * 3 // 2, gy - 10, x + meta['w'] * 3 // 2, gy), fill=(255, 60, 60, 255)); d.text((x + 3, y + 2), '%d (%d)' % (n, i), fill=(255, 255, 0, 255))
    P.convert('RGB').save(os.path.join(PREV, 'z_gokuue.png'))


if __name__ == '__main__':
    os.makedirs(OUTM, exist_ok=True)
    pages, table = build_package()
    C = build_panels()
    T = build_table(C)
    sheet, meta, uniq = build_sheet()
    tot = sum(os.path.getsize(os.path.join(OUTM, f)) for f in os.listdir(OUTM) if f.startswith(CID) or f == 'c_' + CID + '.webp')
    print('paquete:', len(table), 'animaciones,', len(pages), 'página(s)', [p.size for p in pages], '| hoja 3D', sheet.size, 'casilla', meta['w'], 'x', meta['h'], '|', tot // 1024, 'KB')
    print('U', T['U']['n'], 'R', T['U']['R'], '| S', [(s['n'], s['k'], s['R'], s['d']) for s in T['S']])
    if PREV: previews(table, pages, sheet, meta, uniq)
