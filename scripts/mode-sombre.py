#!/usr/bin/env python3
"""
Mode sombre automatique pour les couleurs écrites en dur.

Chaque couleur claire de fond (ou foncée de texte) trouvée dans les styles est
remplacée par  var(--fx-…, <couleur d'origine>) :
  - en mode clair, la variable n'existe pas → la couleur d'origine s'affiche,
    à l'identique (aucun changement visible) ;
  - en mode sombre, src/styles/sombre-auto.css (généré ici) donne la version
    sombre de chaque couleur.

Relançable sans risque : une couleur déjà dans var(...) n'est pas retouchée.
Usage : python3 scripts/mode-sombre.py   (depuis le dossier du projet)
"""
import colorsys
import os
import re
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIERS = ['src/modules', 'src/shared', 'src/styles/utils.css']
# L'Agenda et « À faire » gèrent déjà le mode sombre avec leurs propres variables.
EXCLUS = ['src/modules/agenda/', 'src/modules/a-faire/']
SORTIE = 'src/styles/sombre-auto.css'

NOMMEES = {'white': (255, 255, 255, 1.0)}
COULEUR = re.compile(
    r'(?<![\w-])(#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b'
    r'|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)'
    r'|hsla?\(\s*[\d.]+(?:deg)?\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(?:,\s*[\d.]+%?\s*)?\)|\bwhite\b)'
)


def lire(c):
    c = c.strip()
    if c.lower() in NOMMEES:
        return NOMMEES[c.lower()]
    if c.startswith('#'):
        h = c[1:]
        if len(h) in (3, 4):
            h = ''.join(x * 2 for x in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return r, g, b, a
    n = [float(x) for x in re.findall(r'[\d.]+', c)]
    if c.lower().startswith('hsl'):
        a = n[3] if len(n) > 3 else 1.0
        if '%' in c.split(',')[-1] and len(n) > 3:
            a /= 100
        r, g, b = colorsys.hls_to_rgb((n[0] % 360) / 360, n[2] / 100, n[1] / 100)
        return round(r * 255), round(g * 255), round(b * 255), a
    return int(n[0]), int(n[1]), int(n[2]), (n[3] if len(n) > 3 else 1.0)


def hsl(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    return h * 360, s * 100, l * 100


def css(h, s, l, a):
    if a >= 0.999:
        return f'hsl({h:.0f}, {s:.0f}%, {l:.0f}%)'
    return f'hsla({h:.0f}, {s:.0f}%, {l:.0f}%, {a:.2f})'


def cle(c):
    r, g, b, a = lire(c)
    k = f'{r:02x}{g:02x}{b:02x}'
    if a < 0.999:
        k += f'-{round(a * 100):02d}'
    return k


def sombre_fond(c):
    """Fond clair → surface sombre de la même teinte (None si on n'y touche pas)."""
    r, g, b, a = lire(c)
    h, s, l = hsl(r, g, b)
    if l < 85 or a < 0.35:
        return None
    neutre = (s < 25 and l > 90) or (s < 50 and l > 95)         # blancs cassés, gris très clairs
    h2 = 240 if neutre or s <= 3 else h
    s2 = 10 if neutre or s <= 3 else min(s, 28)
    l2 = 15 + (100 - l) * 0.3          # blanc → 15 % (comme les cartes), pastel 90 % → 18 %
    return css(h2, s2, l2, a)


def sombre_bordure(c):
    r, g, b, a = lire(c)
    h, s, l = hsl(r, g, b)
    if l < 80 or a < 0.2:
        return None
    return css(h if s > 3 else 240, min(s, 25) if s > 3 else 10, 26, a)


def clair_texte(c):
    """Texte foncé → texte clair de la même teinte (None si on n'y touche pas)."""
    r, g, b, a = lire(c)
    h, s, l = hsl(r, g, b)
    if l >= 45 or a < 0.3:
        return None
    return css(h, min(s, 55), 92 - l * 0.5, a)


REGLES = {'b': sombre_fond, 'l': sombre_bordure, 't': clair_texte}
definitions = {}


def remplacer_valeur(valeur, sorte):
    """Remplace les couleurs d'une valeur CSS ; ignore celles déjà dans var(...)."""
    if '--fx-' in valeur:
        return valeur
    out, i = [], 0
    for m in COULEUR.finditer(valeur):
        version = REGLES[sorte](m.group(0))
        if version is None:
            continue
        nom = f'--fx-{sorte}-{cle(m.group(0))}'
        definitions[nom] = version
        out.append(valeur[i:m.start()])
        out.append(f'var({nom}, {m.group(0)})')
        i = m.end()
    out.append(valeur[i:])
    return ''.join(out)


PROP_CSS = re.compile(
    r'(?P<prop>(?<![\w-])(?:background(?:-color|-image)?|color|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline(?:-color)?))'
    r'(?P<sep>\s*:\s*)(?P<val>[^;{}]+?)(?P<fin>\s*(?:;|\}|$))', re.M)
PROP_JSX = re.compile(
    r'(?P<prop>\b(?:background(?:Color|Image)?|color|border(?:Top|Right|Bottom|Left)?(?:Color)?|outline(?:Color)?))'
    r'(?P<sep>\s*:\s*)(?P<q>[\'"`])(?P<val>[^\'"`\n]+)(?P=q)')


def sorte_de(prop):
    p = prop.lower()
    if p.startswith('background'):
        return 'b'
    if p.startswith('border') or p.startswith('outline'):
        return 'l'
    return 't'


def traiter_css(texte):
    def f(m):
        return m.group('prop') + m.group('sep') + remplacer_valeur(m.group('val'), sorte_de(m.group('prop'))) + m.group('fin')
    return PROP_CSS.sub(f, texte)


def traiter_jsx(texte):
    def f(m):
        q = m.group('q')
        return m.group('prop') + m.group('sep') + q + remplacer_valeur(m.group('val'), sorte_de(m.group('prop'))) + q
    # Les tables de couleurs (catégories, thèmes…) sont laissées telles quelles :
    # le code les recalcule parfois (couleur + '30'), et leur fond pastel reste clair.
    config = re.compile(r"^\s*(const \w+\s*=\s*\{|['\"]?[^'\":{}]+['\"]?\s*:\s*\{)|\b(bg|label|icon|emoji)\s*:")
    texte = '\n'.join(l if config.search(l) or 'fx-garder' in l else PROP_JSX.sub(f, l) for l in texte.split('\n'))
    # CSS écrit dans des chaînes de gabarit (`...`) à l'intérieur des .tsx
    def gabarit(m):
        corps = m.group(1)
        if '{' in corps and ':' in corps and ';' in corps:
            return '`' + traiter_css(corps) + '`'
        return m.group(0)
    return re.sub(r'`([^`]*)`', gabarit, texte)


ESSAI = '--essai' in sys.argv


def parcourir(d):
    chemin = os.path.join(RACINE, d)
    if os.path.isfile(chemin):
        return [(os.path.dirname(chemin), [], [os.path.basename(chemin)])]
    return os.walk(chemin)


def main():
    modifies = 0
    for d in DOSSIERS:
        for base, _, fichiers in parcourir(d):
            rel = os.path.relpath(base, RACINE) + '/'
            if any(rel.startswith(e) for e in EXCLUS) or '__tests__' in rel:
                continue
            for nom in fichiers:
                chemin = os.path.join(base, nom)
                if nom.endswith('.css'):
                    fn = traiter_css
                elif nom.endswith('.tsx'):
                    fn = traiter_jsx
                else:
                    continue
                avant = open(chemin, encoding='utf-8').read()
                apres = fn(avant)
                if apres != avant:
                    modifies += 1
                    if ESSAI:
                        if nom.endswith('.tsx'):
                            for a, b in zip(avant.splitlines(), apres.splitlines()):
                                if a != b:
                                    print(os.path.relpath(chemin, RACINE) + ': ' + b.strip()[:150])
                        continue
                    open(chemin, 'w', encoding='utf-8').write(apres)
    # Toutes les couleurs déjà converties (passes précédentes) : on recalcule leur version sombre
    for d in DOSSIERS:
        for base, _, fichiers in parcourir(d):
            for nom in fichiers:
                if nom.endswith(('.css', '.tsx')):
                    texte = open(os.path.join(base, nom), encoding='utf-8').read()
                    for var, sorte, coul in re.findall(r'var\((--fx-([blt])-[\w-]+),\s*([^()]+(?:\([^)]*\))?)\)', texte):
                        version = REGLES[sorte](coul)
                        if version:
                            definitions[var] = version
    sortie = os.path.join(RACINE, SORTIE)
    lignes = [
        '/* GÉNÉRÉ par scripts/mode-sombre.py — ne pas modifier à la main.',
        '   Version sombre des couleurs écrites en dur dans les modules.',
        '   En mode clair ces variables n\'existent pas : la couleur d\'origine s\'affiche. */',
        ':root[data-theme="dark"] {',
    ] + [f'  {k}: {v};' for k, v in sorted(definitions.items())] + ['}', '']
    if not ESSAI:
        open(sortie, 'w', encoding='utf-8').write('\n'.join(lignes))
    print(f'{modifies} fichiers modifiés, {len(definitions)} couleurs sombres')


if __name__ == '__main__':
    sys.exit(main())
