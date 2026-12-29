#!/usr/bin/env python3
"""Écrit public/themes.css et public/themes.js, et vérifie que chaque thème reste lisible (contraste AA)."""
import colorsys, json, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'))
# clé, nom, teinte, saturation, cadre, cadre survolé, action, texte sur action
T = [
 ('majorelle', 'Majorelle', 238, 1, '#2B2FC2', '#3F43DB', '#FFD43B', '#17184F'),
 ('lagune', 'Lagune', 190, 1, '#0B5566', '#126D82', '#FF9A6E', '#0A2A33'),
 ('palmeraie', 'Palmeraie', 152, .9, '#14603F', '#1C7A51', '#FBC0D3', '#0C3322'),
 ('atlantique', 'Atlantique', 214, 1, '#0F4C97', '#1961B8', '#86E6D3', '#0A2A4D'),
 ('corail', 'Corail', 8, 1, '#C73A26', '#AD2E1C', '#FFE3A3', '#4A120A'),
 ('grenade', 'Grenade', 345, 1, '#8C1238', '#A81D49', '#FFB9A3', '#3F0618'),
 ('cerisier', 'Cerisier', 334, 1, '#B82A64', '#A02055', '#FFE08A', '#4A0E28'),
 ('orchidee', 'Orchidée', 291, .9, '#76298A', '#8D3AA2', '#FFC6E4', '#341040'),
 ('aubergine', 'Aubergine', 312, .9, '#43133B', '#5B2151', '#FFB21A', '#43133B'),
 ('sahara', 'Sahara', 22, .9, '#8A3F12', '#A34E1B', '#74DCCD', '#2F1605'),
 ('cafe', 'Café', 26, .7, '#4B2E20', '#62402F', '#F2C48D', '#2D190F'),
 ('encre', 'Encre', 222, .3, '#22262F', '#363C49', '#A8C5FF', '#12172B'),
 ('minuit', 'Minuit', 252, .5, '#000000', '#1D1A2B', '#B3A6FF', '#120B33'),
]
def hx(h, s, l): return '#%02X%02X%02X' % tuple(round(v * 255) for v in colorsys.hls_to_rgb(h % 360 / 360, l / 100, min(1, s / 100)))
def lum(c):
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]; v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]; return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
def cr(a, b): a, b = sorted((lum(a), lum(b)), reverse=True); return (a + .05) / (b + .05)
# Surfaces presque neutres, à peine teintées ; la couleur du thème ne sert qu'aux actions, aux liens et à vos bulles.
def light(h, k): return dict(bg='#FFFFFF', side=hx(h, 14 * k, 97), chat=hx(h, 16 * k, 95.5), ink=hx(h, 14 * k, 10), mut=hx(h, 6 * k, 38), line=hx(h, 12 * k, 90.5), soft=hx(h, 14 * k, 95), mine=hx(h, 62 * k, 90.5), other='#FFFFFF', red='#C4183C', acc=None, meta=hx(h, 20 * k, 34), track='#00000024')
def dark(h, k): return dict(bg=hx(h, 7 * k, 12.5), side=hx(h, 7 * k, 9.5), chat=hx(h, 7 * k, 8.5), ink='#F1F2F4', mut=hx(h, 5 * k, 67), line=hx(h, 7 * k, 19), soft=hx(h, 7 * k, 18.5), mine=hx(h, 38 * k, 25.5), other=hx(h, 7 * k, 18), red='#FF8296', acc=hx(h, 85 * k, 79), meta=hx(h, 26 * k, 83), track='#FFFFFF38')
# Bouton principal en mode sombre : la teinte la plus claire où le texte blanc reste lisible.
def button(h, k): return next(c for c in (hx(h, 62 * k, l / 2) for l in range(130, 40, -1)) if cr('#FFFFFF', c) >= 4.6)
css, bad = ['/* Écrit par tools/themes.py : ne pas modifier à la main. */'], []
for key, name, h, k, au, au2, act, on in T:
    L, D = light(h, k), dark(h, k); L['acc'] = au
    cool = 140 < h < 200; L['seen'], D['seen'] = ('#1D4ED8', '#9CC2FF') if cool else ('#067A38', '#4ADE80') # coches d'un message lu
    L['act'], D['act'] = au, button(h, k); L['tint'], D['tint'] = hx(h, 70 * k, 95.5), hx(h, 30 * k, 23)
    L['fil'], D['fil'] = '.07', '.07' # force du filigrane
    if key == 'minuit': D.update(bg='#000000', side='#000000', chat='#000000', soft='#17171B', other='#17171B', line='#26262C', act='#6D5BD0'); L = dict(D)
    for mode, v in (('clair', L), ('sombre', D)):
        for a, b, m in (('ink', 'bg', 7), ('ink', 'chat', 7), ('ink', 'soft', 7), ('ink', 'mine', 7), ('ink', 'other', 7), ('mut', 'bg', 4.5), ('mut', 'soft', 4.5), ('mut', 'chat', 4.5), ('red', 'bg', 4.5), ('red', 'other', 4.5), ('acc', 'mine', 3), ('seen', 'mine', 3), ('meta', 'mine', 4.5), ('acc', 'bg', 4.5), ('acc', 'tint', 4.5), ('mut', 'side', 4.5), ('meta', 'mine', 4.5)):
            if cr(v[a], v[b]) < m: bad.append(f'{name} {mode} : {a} sur {b} = {cr(v[a], v[b]):.2f}')
    for a, b, m in (('#FFFFFF', au, 4.5), ('#FFFFFF', au2, 4.5)):
        if cr(a, b) < m: bad.append(f'{name} : {a} sur {b} = {cr(a, b):.2f}')
    vars_ = lambda v: ';'.join(f'--{n}:{c}' for n, c in v.items())
    sel = ':root,' if key == 'majorelle' else ''
    css.append(f"{sel}:root[data-theme={key}]{{color-scheme:{'dark' if key == 'minuit' else 'light'};--au:{au};--au2:{au2};--on:#FFFFFF;{vars_(L)}}}")
    css.append(f"{':root[data-mode=dark],' if sel else ''}:root[data-theme={key}][data-mode=dark]{{color-scheme:dark;{vars_(D)}}}")
# Couleurs de bulles au choix : chacune apporte ses propres teintes de texte, donc reste lisible avec tous les thèmes.
B = [('bleu', 'Bleu', 212, 1), ('turquoise', 'Turquoise', 180, .8), ('vert', 'Vert', 138, .8), ('jaune', 'Jaune', 47, 1), ('orange', 'Orange', 25, 1), ('rouge', 'Rouge', 4, 1), ('rose', 'Rose', 332, 1), ('violet', 'Violet', 266, 1), ('blanc', 'Blanc', 230, 0)]
for key, name, h, k in B:
    for mode, sel in (('clair', ''), ('sombre', ':root[data-mode=dark] ')):
        d = mode == 'sombre'; bg = (hx(h, 58 * k, 21 if 40 < h < 200 else 25) if key != 'blanc' else '#3A3B45') if d else (hx(h, 92 * k, 86) if key != 'blanc' else '#FFFFFF')
        v = dict(ink='#F6F6FA', mut=hx(h, 30 * k, 83), acc=hx(h, 90 * k, 82), red='#FFB0BC', seen='#9CC2FF' if 130 < h < 200 else '#4ADE80') if d else dict(ink=hx(h, 50 * k, 12), mut=hx(h, 30 * k, 29), acc=hx(h, 75 * k, 28), red='#9C0F2A', seen='#1D4ED8' if 130 < h < 200 else '#067A38')
        for a, m in (('ink', 7), ('mut', 4.5), ('acc', 4.5), ('red', 4.5), ('seen', 3)):
            if cr(v[a], bg) < m: bad.append(f'bulle {name} {mode} : {a} = {cr(v[a], bg):.2f}')
        inner = ';'.join(f'--{n}:{c}' for n, c in v.items()) + f";--meta:{v['mut']};color:{v['ink']}"
        css.append(f'{sel}[data-bme={key}]{{--mine:{bg}}}{sel}[data-bot={key}]{{--other:{bg}}}{sel}[data-bme={key}] .m.me,{sel}[data-bot={key}] .m:not(.me){{{inner}}}')
assert not bad, '\n'.join(bad)
open('themes.css', 'w', newline='\n').write('\n'.join(css) + '\n')
open('themes.js', 'w', newline='\n').write('// Écrit par tools/themes.py\nconst THEMES = ' + json.dumps([[t[0], t[1], t[4] if t[0] != 'minuit' else '#6D5BD0', '#FFFFFF'] for t in T], ensure_ascii=False) + ';\nconst BULLES = ' + json.dumps([[b[0], b[1]] for b in B], ensure_ascii=False) + ';\n')
print(len(T), 'thèmes lisibles en clair et en sombre')
