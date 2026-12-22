#!/usr/bin/env python3
"""Écrit public/icons/filigrane.svg : le motif répété derrière les discussions (nos icônes et la bulle Break)."""
import json, os, random, re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'))
src = open('icons.js').read(); ICONS = json.loads(src[src.index('{'):src.rindex('}') + 1])
BULLE = '<g transform="translate(-1.6 -2.6) scale(.425)"><path d="M32 9C17.600 9 7 17 7 27.500c0 6.800 4.500 12.400 11.500 15.600.5 4.600-1.200 8.600-4.700 12 6.900-.6 12.700-3.600 16.700-9.100h1.500c14.400 0 25-8 25-18.500S46.400 9 32 9Z" stroke-width="3.800"/><path d="M26.500 21.500v12M37.500 21.500v12" stroke-width="5"/></g>'
NAMES = ['heart', 'mic', 'image', 'phone', 'smile', 'bell', 'video', 'send', 'paperclip', 'camera', 'message-circle', 'radio', 'users', 'lock', 'palette', 'play', 'at-sign']
use = [n for n in NAMES if n in ICONS]
W, H, C, R = 420, 464, 6, 8; rnd = random.Random(7); out = []; k = 0
for r in range(R):
    for c in range(C):
        x = (c + (.5 if r % 2 else 0) + .5) * W / C + rnd.uniform(-7, 7); y = (r + .5) * H / R + (13 if c % 2 else -13) + rnd.uniform(-5, 5)
        art = BULLE if (c + 2 * r) % 6 == 0 else ICONS[use[k % len(use)]]; k += art is not BULLE
        s = rnd.uniform(1.1, 1.45); a = rnd.uniform(-26, 26)
        # Un dessin qui touche un bord est répété de l'autre côté : aucun raccord visible.
        for dx in (0, W, -W):
            for dy in (0, H, -H):
                if -30 < x + dx < W + 30 and -30 < y + dy < H + 30: out.append(f'<g transform="translate({x + dx:.1f} {y + dy:.1f}) rotate({a:.0f}) scale({s:.2f}) translate(-12 -12)">{art}</g>')
        dx, dy = x + W / C / 2, y + (-13 if c % 2 else 13) + rnd.uniform(-5, 5); out.append(f'<circle cx="{dx % W:.1f}" cy="{min(max(dy, 4), H - 4):.1f}" r="1.6" fill="#000" stroke="none"/>')
open('icons/filigrane.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" stroke="#000" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round">' + ''.join(out) + '</svg>\n')
print('filigrane :', len(use), 'icônes', os.path.getsize('icons/filigrane.svg'), 'octets')
