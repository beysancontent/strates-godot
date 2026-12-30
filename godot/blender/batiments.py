"""batiments.py — Tous les bâtiments du jeu, à la même emprise au sol que ceux du jeu en ligne. Une fonction par type ; `n` est le niveau, `actif` dit que l'on y travaille."""
import math

from base import *

TUILE, TUILE2, ARDOISE, CHAUX = 0xB5533A, 0x9C4430, 0x5F7486, 0xE6DAC2
TERRE_SOL, SOL2, POUTRE, FEU = 0x7A5C40, 0x8E6E4C, 0x553923, 0xFFA040
M = {}


def modele(*noms, **o):
    def f(fn):
        for i, nom in enumerate(noms):
            M[nom] = (fn, i + 1, o)
        return fn
    return f


def sol(p, rx, rz, c=TERRE_SOL, h=0.018, n=18, irr=.12):
    """Une aire de terre battue, aux bords irréguliers."""
    r = [1 + (p.h.random() - .5) * irr for _ in range(n)]
    haut = [p.sommet((math.cos(2 * math.pi * k / n) * rx * r[k], h, -math.sin(2 * math.pi * k / n) * rz * r[k])) for k in range(n)]
    bas = [p.sommet((math.cos(2 * math.pi * k / n) * rx * r[k] * 1.1, -.03, -math.sin(2 * math.pi * k / n) * rz * r[k] * 1.1)) for k in range(n)]
    c0 = p.sommet((0, h + .006, 0))
    uv = lambda i: (p.s[i].x * 1.6, p.s[i].z * 1.6)
    for k in range(n):
        q = (k + 1) % n
        p.face([haut[k], haut[q], c0], [uv(haut[k]), uv(haut[q]), uv(c0)], c, TERRE)
        p.face([bas[k], bas[q], haut[q], haut[k]], [uv(bas[k]), uv(bas[q]), uv(haut[q]), uv(haut[k])], c, TERRE)


def sol_carre(p, x, z, c=TERRE_SOL, h=.02, n=10):
    """Un carré de terre labourée, qui descend doucement dans le pré."""
    bord = [(-1 + 2 * k / n, -1) for k in range(n)] + [(1, -1 + 2 * k / n) for k in range(n)] + [(1 - 2 * k / n, 1) for k in range(n)] + [(-1, 1 - 2 * k / n) for k in range(n)]
    haut = [p.sommet((u * x + (p.h.random() - .5) * .04, h, w * z + (p.h.random() - .5) * .04)) for u, w in bord]
    bas = [p.sommet((u * x * 1.07, -.05, w * z * 1.07)) for u, w in bord]
    m = p.sommet((0, h + .005, 0))
    uv = lambda i: (p.s[i].x * 1.6, p.s[i].z * 1.6)
    for k in range(len(bord)):
        q = (k + 1) % len(bord)
        p.face([haut[q], haut[k], m], [uv(haut[q]), uv(haut[k]), uv(m)], c, TERRE)
        p.face([bas[q], bas[k], haut[k], haut[q]], [uv(bas[q]), uv(bas[k]), uv(haut[k]), uv(haut[q])], c, TERRE)


def soubassement(p, x, z, h, c=GRIS, t=.075):
    """Un muret de pierres autour d'un rectangle."""
    p.boite((x * 2 - t, h * .9, z * 2 - t), (0, h * .45, 0), GRIS2, PIERRE, nuance=0)
    for axe, a, b in ((0, x, z), (2, z, x)):
        for s in (-1, 1):
            q = -a
            while q < a - .02:
                l = min(t * (1.1 + p.h.random() * .9), a - q + .02)
                pos = (q + l / 2, h * .52, s * b) if axe == 0 else (s * b, h * .52, q + l / 2)
                p.pierre(pos, (l * .62, h * .66, t * .62) if axe == 0 else (t * .62, h * .66, l * .62), [GRIS, GRIS2, 0x9C948A][p.h.randrange(3)], 0)
                q += l


def planches(p, a, l, h, n, c=CLAIR, ep=.018, rot=(0, 0, 0), trou=0.0):
    """Un panneau de planches verticales : base au point `a`, largeur l selon x, hauteur h."""
    with p.place(a, rot):
        w = l / n
        for k in range(n):
            if p.h.random() < trou:
                continue
            d = p.h.random() * .012
            p.boite((w * .94, h - d, ep), ((k + .5) * w - l / 2, (h - d) / 2, p.h.random() * .005), c, BOIS, nuance=.22)


def porte(p, pos, rot=0.0, l=.17, h=.34, c=SOMBRE, cadre=BRUN):
    with p.place(pos, (0, rot, 0)):
        p.boite((l, h, .012), (0, h / 2, 0), 0x241912, UNI, nuance=0)
        planches(p, (0, 0, .012), l * .92, h * .96, 3, c, .014)
        for s in (-1, 1):
            p.boite((.03, h + .03, .045), (s * (l / 2 + .008), h / 2 + .01, .008), cadre, BOIS, b=.006)
        p.boite((l + .085, .035, .05), (0, h + .02, .01), cadre, BOIS, b=.007)
        p.boule((l * .3, h * .5, .028), .011, 0xC2A05A, UNI, 0, 0)


def fenetre(p, pos, rot=0.0, l=.10, h=.11, volets=True, c=BRUN, lumiere=True):
    with p.place(pos, (0, rot, 0)):
        p.boite((l, h, .01), (0, 0, 0), 0xE8B45C if lumiere else 0x2A2A2E, LUEUR if lumiere else UNI, nuance=0)
        p.boite((.010, h, .018), (0, 0, .003), c, BOIS)
        p.boite((l, .010, .018), (0, 0, .003), c, BOIS)
        for s in (-1, 1):
            p.boite((l + .03, .018, .03), (0, s * (h / 2 + .006), .004), c, BOIS)
            p.boite((.018, h + .02, .03), (s * (l / 2 + .006), 0, .004), c, BOIS)
            if volets:
                p.boite((l * .52, h * .98, .012), (s * (l * .82), 0, .012), 0x6B7F6A, BOIS, rot=(0, -s * .22, 0))


def fumee(p, x, y, z, h=.2, r=.055):
    """Une cheminée de pierre."""
    p.boite((r * 2, h, r * 2), (x, y + h / 2, z), GRIS, PIERRE, b=.01)
    p.boite((r * 2.5, .03, r * 2.5), (x, y + h, z), GRIS2, PIERRE, b=.007)
    p.boite((r * 1.2, .012, r * 1.2), (x, y + h + .016, z), 0x1E1815, UNI)


def bouclier(p, pos, rot, r=.075, c=TRIBU):
    with p.place(pos, rot):
        p.tour([(r, 0), (r * 1.02, .008), (r * .92, .015), (r * .3, .022), (r * .26, .034), (0, .038)], c, CUIR, 12, couleurs=[SOMBRE, SOMBRE, c, 0xC2A05A, 0xC2A05A])


def massif(p, pos, t=.1, n=3):
    for _ in range(n):
        a = p.h.random() * 6.28
        p.boule((pos[0] + math.cos(a) * t * .7, pos[1] + t * .45, pos[2] + math.sin(a) * t * .7), (t * .7, t * .6, t * .7), 0x5E8A3C, FEUILLE, 1, .15)


# ── Logis ──
@modele('hutte', 'hutte2')
def hutte(p, n, actif):
    r, h = .40, .31
    p.tour([(r * 1.05, 0), (r * 1.02, .05), (r, .06), (r * .99, h)], TORCHIS, TERRE, 20, .015)
    for k in range(20):  # clayonnage et poteaux
        a = 2 * math.pi * (k + .5) / 20
        if abs(((a + math.pi) % (2 * math.pi)) - math.pi) > .3:
            p.rondin((math.cos(a) * r * 1.03, 0, -math.sin(a) * r * 1.03), (math.cos(a) * r * 1.01, h + .02, -math.sin(a) * r * 1.01), .015, SOMBRE, n=5)
    for y in (.11, .22):
        p.tube([(math.cos(a) * r * 1.03, y, -math.sin(a) * r * 1.03) for a in [.32 + k * (2 * math.pi - .64) / 22 for k in range(23)]], .010, BRUN, OSIER, 4)
    for k in range(16):
        a = 2 * math.pi * k / 16
        p.pierre((math.cos(a) * r * 1.12, .015, -math.sin(a) * r * 1.12), .05 + .02 * p.h.random(), GRIS2, 0)
    porte(p, (r + .005, 0, 0), math.pi / 2, .19, .30)
    p.toile((r + .06, .05, .09), (r + .055, .05, -.085), (r + .045, .31, -.08), (r + .045, .31, .08), OCRE, CUIR, .015, 4) if n == 1 else None
    if n == 1:
        p.chaume(r * 1.12, .27, .80, 5, 15)
        p.tube([(0, .74, 0), (0, .80, 0), (0, .84, 0)], [.06, .045, .055], PAILLE2, CHAUME, 8, PAILLE)
        p.corde((-.055, .785, 0), (.055, .785, 0), .008, 0)
    else:
        p.chaume(r * 1.18, .27, .62, 4, 16)
        p.tour([(.24, .54), (.235, .70)], TORCHIS, TERRE, 14)
        for k in range(10):
            a = 2 * math.pi * k / 10
            p.rondin((math.cos(a) * .24, .56, -math.sin(a) * .24), (math.cos(a) * .238, .72, -math.sin(a) * .238), .011, SOMBRE, n=5)
        p.chaume(.30, .67, 1.08, 4, 13)
        p.tube([(0, 1.02, 0), (0, 1.08, 0), (0, 1.14, 0)], [.05, .035, .045], PAILLE2, CHAUME, 8, PAILLE)
        for s in (-1, 1):  # auvent
            p.rondin((r + .13, 0, s * .15), (r + .13, .33, s * .15), .016, BRUN)
        p.toile((r + .17, .30, .20), (r + .17, .30, -.20), (r - .02, .40, -.17), (r - .02, .40, .17), OCRE, CUIR, .02, 4, frange=.03)
        p.crane((r + .03, .46, 0), .06, math.pi / 2)
    p.pot((.30, 0, .42), .05, .11)
    p.panier((.17, 0, .49), .05, .06)
    p.tas((-.12, 0, -.50 if n == 2 else -.47), 6, .26, .025)


def colombage(p, x, z, y0, y1, c=CHAUX, etapes=3):
    """Quatre murs à pans de bois."""
    h = y1 - y0
    p.boite((x * 2, h, z * 2), (0, y0 + h / 2, 0), c, TERRE, nuance=0, e=2)
    e = .034
    for axe, a, b in ((0, x, z), (2, z, x)):
        for s in (-1, 1):
            q = lambda u, y, d=.004: (u, y, s * (b + d)) if axe == 0 else (s * (b + d), y, u)
            dim = lambda l, hh: (l, hh, .02) if axe == 0 else (.02, hh, l)
            for y in (y0 + e / 2, y1 - e / 2):
                p.boite(dim(a * 2 + .02, e), q(0, y), POUTRE, BOIS, nuance=.1)
            nb = max(2, round(a * 2 / .24))
            for k in range(nb + 1):
                p.boite(dim(e, h), q(-a + 2 * a * k / nb, y0 + h / 2), POUTRE, BOIS, nuance=.1)
            for k in (0, nb - 1):  # les écharpes
                u0, u1 = -a + 2 * a * k / nb, -a + 2 * a * (k + 1) / nb
                L, an = math.hypot(u1 - u0, h), math.atan2(h, u1 - u0)
                t = an if k == 0 else -an
                p.boite(dim(L * .9, .026), q((u0 + u1) / 2, y0 + h / 2, .002), POUTRE, BOIS, rot=(0, 0, t) if axe == 0 else (-t, 0, 0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.boite((e * 1.3, h, e * 1.3), (sx * x, y0 + h / 2, sz * z), POUTRE, BOIS, b=.006)


def toiture(p, l, z, y0, y1, genre, debord=.07):
    """Un toit de tuiles ou d'ardoises : des rangs qui se recouvrent."""
    if genre == 'chaume':
        p.toit(l, z, y0, y1, 5, PAILLE, CHAUME, debord)
        p.tube([(-l / 2 - debord, y1 + .02, 0), (0, y1 + .028, 0), (l / 2 + debord, y1 + .02, 0)], [(.03, .05)] * 3, PAILLE2, CHAUME, 8, PAILLE2)
        for k in range(6):
            x = (k / 5 - .5) * (l + .02)
            for s in (-1, 1):
                p.rondin((x + .02 * s, y1 - .06, s * .085), (x - .02 * s, y1 + .07, -s * .02), .008, BRUN, n=4)
        return
    c1, c2 = (TUILE, TUILE2) if genre == 'tuiles' else (ARDOISE, 0x51657A)
    rangs, cols = 6, max(5, round((l + debord * 2) / .085))
    Z = z + debord
    pente = math.atan2(y1 - y0, Z)
    L = math.hypot(y1 - y0, Z)
    for s in (-1, 1):
        for i in range(rangs):
            f = (i + .5) / rangs
            for k in range(cols):
                w = (l + debord * 2) / cols
                x = (k + .5 + (.5 if i % 2 else 0)) * w - l / 2 - debord
                if x > l / 2 + debord:
                    continue
                p.boite((w * .95, .016, L / rangs * 1.18), (x, y0 + (y1 - y0) * f + .014, s * Z * (1 - f)), c1 if p.h.random() < .6 else c2, TERRE if genre == 'tuiles' else PIERRE, rot=(s * (pente + .05), 0, 0), nuance=.22)
        p.boite((l + debord * 1.6, .014, L * .98), (0, (y0 + y1) / 2 - .006, s * Z / 2), POUTRE, BOIS, rot=(s * pente, 0, 0))
    p.tube([(-l / 2 - debord, y1 + .02, 0), (l / 2 + debord, y1 + .02, 0)], .026, c2, UNI, 7, c2)


@modele('logis1', 'logis2', 'logis3')
def logis(p, n, actif):
    if n == 1:
        x, z = .47, .36
        soubassement(p, x + .02, z + .02, .08)
        colombage(p, x, z, .07, .47, 0xDCC49A)
        for s in (-1, 1):
            p.pignon(s * x, z, .47, .84, 0xDCC49A)
        toiture(p, x * 2, z, .43, .87, 'chaume', .06)
        fumee(p, -.24, .60, -.13, .36)
        porte(p, (.08, .05, z + .018), 0, .16, .32)
        fenetre(p, (-.22, .29, z + .018)), fenetre(p, (.33, .29, z + .018)), fenetre(p, (x + .018, .30, .0), math.pi / 2)
        p.tas((x + .1, 0, -.2), 6, .26, .026, math.pi / 2)
        p.panier((.26, 0, z + .08), .045, .06, 0xD9A93A)
        massif(p, (-.35, 0, z + .07), .055)
    elif n == 2:
        x, z = .50, .40
        soubassement(p, x, z, .09)
        p.boite((x * 2 - .02, .40, z * 2 - .02), (0, .28, 0), 0xB9AE9E, PIERRE, nuance=0, e=2.2)
        for sx in (-1, 1):
            for sz in (-1, 1):
                for k in range(4):
                    p.boite((.09 if k % 2 else .06, .085, .06 if k % 2 else .09), (sx * (x - .03), .13 + k * .095, sz * (z - .03)), 0xCFC4B2, PIERRE, b=.007)
        with p.place((0, .48, 0)):
            colombage(p, x + .05, z + .05, 0, .38)
            for k in range(7):
                for s in (-1, 1):
                    p.boite((.035, .04, .10), (-x + k * x / 3, -.01, s * (z + .02)), POUTRE, BOIS)
        for s in (-1, 1):
            p.pignon(s * (x + .05), z + .05, .86, 1.24, CHAUX)
        toiture(p, x * 2 + .1, z + .05, .82, 1.28, 'ardoise', .06)
        fumee(p, -.28, 1.04, .16, .38)
        porte(p, (.0, .05, z), 0, .18, .34)
        p.boite((.26, .05, .12), (0, .025, z + .07), GRIS, PIERRE, b=.01)
        for u in (-.3, .3):
            fenetre(p, (u, .30, z + .002)), fenetre(p, (u, .69, z + .068))
        fenetre(p, (0, .69, z + .068)), fenetre(p, (x + .068, .69, .15), math.pi / 2), fenetre(p, (x + .068, .69, -.15), math.pi / 2), fenetre(p, (x + .068, 1.0, 0), math.pi / 2, .09, .1, False)
        for u in (-.3, .3):
            p.boite((.16, .035, .05), (u, .61, z + .10), BRUN, BOIS)
            for k in range(5):
                p.boule((u - .06 + k * .03, .645, z + .10), .02, [0xC8403A, 0xE8B83A, 0x5E8A3C][k % 3], UNI, 0, 0)
    else:
        with p.place((-.1, 0, -.12)):
            x, z = .40, .36
            soubassement(p, x + .02, z + .02, .08)
            p.boite((x * 2, .86, z * 2), (0, .49, 0), CHAUX, TERRE, nuance=0, e=2)
            p.boite((x * 2 + .03, .035, z * 2 + .03), (0, .50, 0), 0xC9B28C, PIERRE, b=.006)
            for s in (-1, 1):
                p.pignon(s * x, z, .92, 1.2, CHAUX)
            toiture(p, x * 2, z, .88, 1.24, 'tuiles')
            for u in (-.22, .05):
                fenetre(p, (u, .70, z + .006)), fenetre(p, (u, .30, z + .006))
            fenetre(p, (x + .006, .70, .0), math.pi / 2)
        with p.place((.42, 0, -.28)):  # la tour
            p.boite((.38, 1.18, .38), (0, .59, 0), 0xDCCBAA, TERRE, nuance=0, e=2)
            for y in (.5, .9):
                p.boite((.41, .03, .41), (0, y, 0), 0xC9B28C, PIERRE, b=.006)
            for k in range(4):
                a = k * math.pi / 2
                fenetre(p, (math.sin(a) * .194, 1.04, math.cos(a) * .194), a, .10, .13, False)
            p.tour([(.32, 1.15), (.30, 1.19), (.16, 1.36), (0, 1.56)], TUILE, TERRE, 4, couleurs=[TUILE2, TUILE, TUILE])
            p.fanion((0, 1.52, 0), .24, .13, .08)
        with p.place((.18, 0, .30)):  # l'aile basse
            p.boite((.62, .40, .40), (0, .22, 0), CHAUX, TERRE, nuance=0, e=2)
            for s in (-1, 1):
                p.pignon(s * .31, .20, .42, .60, CHAUX)
            toiture(p, .62, .20, .39, .63, 'tuiles', .05)
            porte(p, (0, .02, .206), 0, .16, .30)
            for s in (-1, 1):
                fenetre(p, (s * .2, .26, .206), 0, .08, .1)
        sol(p, .74, .66, 0xA89878)
        massif(p, (-.48, 0, .36), .08), massif(p, (-.30, 0, .46), .06)
        p.pot((-.12, 0, .52), .05, .1)


@modele('maison')
def maison(p, n, actif):
    """La grande maison : une longue halle, ses poteaux sculptés, son toit qui descend bas."""
    x, z = 1.05, .52
    soubassement(p, x + .03, z + .03, .12, t=.10)
    p.boite((x * 2, .5, z * 2), (0, .34, 0), 0x8A6238, BOIS, nuance=0)
    for s in (-1, 1):
        planches(p, (0, .1, s * z), x * 2, .50, 26, BRUN, .03)
        planches(p, (s * x, .1, 0), z * 2, .50, 13, BRUN, .03, (0, math.pi / 2, 0))
        for k in range(8):
            p.rondin((-x + k * x * 2 / 7, 0, s * (z + .035)), (-x + k * x * 2 / 7, .62, s * (z + .035)), .035, SOMBRE)
            if k in (1, 3, 4, 6) and s > 0:
                bouclier(p, (-x + (k + .0) * x * 2 / 7 + (.15 if k < 4 else -.15), .40, z + .06), (math.pi / 2, 0, 0), .085, TRIBU if k % 2 else 0xD8B25A)
        p.pignon(s * x, z, .58, 1.42, 0x9A7044, BOIS)
        for k in range(7):  # planches du pignon
            u = (k - 3) * .14
            p.boite((.02, .80 * (1 - abs(u) / .56), .13), (s * (x + .016), .58 + .40 * (1 - abs(u) / .56), u), BRUN, BOIS, nuance=.22)
    p.toit(x * 2, z, .50, 1.48, 7, PAILLE, CHAUME, .14, n=14)
    p.tube([(-x - .15, 1.50, 0), (-.5, 1.535, 0), (.5, 1.535, 0), (x + .15, 1.50, 0)], [(.05, .07)] * 4, PAILLE2, CHAUME, 8, PAILLE2)
    for s in (-1, 1):  # les rives croisées, sculptées en têtes de bête
        for c in (-1, 1):
            p.tube([(s * (x + .15), .38, c * (z + .19)), (s * (x + .16), 1.05, c * .235), (s * (x + .16), 1.55, -c * .08), (s * (x + .17), 1.72, -c * .16), (s * (x + .17), 1.80, -c * .27), (s * (x + .17), 1.76, -c * .34)], [.032, .034, .034, .036, .032, .010], TUILE2, BOIS, 6)
        p.crane((s * (x + .19), 1.24, 0), .13, s * math.pi / 2)
    for k in range(5):  # perches qui tiennent le chaume
        for s in (-1, 1):
            u = -x + .2 + k * (x * 2 - .4) / 4
            p.rondin((u, 1.50, s * .06), (u, .72, s * (z + .14) * .78 + s * .035), .012, BRUN, n=5)
    p.boite((.30, .10, .20), (0, 1.53, 0), 0x2A211C, UNI)
    p.toit(.36, .16, 1.55, 1.70, 2, PAILLE2, CHAUME, .03, n=4)
    porte(p, (x + .035, .06, 0), math.pi / 2, .30, .50, 0x6B3A26)
    for s in (-1, 1):
        p.boite((.07, .70, .07), (x + .10, .35, s * .24), TUILE2, BOIS, b=.012)
        for k in range(3):
            p.boite((.082, .035, .082), (x + .10, .15 + k * .2, s * .24), 0xD8B25A, BOIS, b=.006)
        p.tube([(x + .16, .70, s * .30), (x + .16, .80, s * .30)], [.03, .045], 0x3A2A20, UNI, 7), p.boule((x + .16, .82, s * .30), (.035, .06, .035), FEU, LUEUR, 1, .15)
        p.rondin((x + .16, 0, s * .30), (x + .16, .72, s * .30), .018, SOMBRE)
    for k in range(3):
        p.boite((.12, .04 * (3 - k), .50 - k * .05), (x + .12 + k * .09, .02 * (3 - k), 0), GRIS, PIERRE, b=.01)
    p.tas((-.45, 0, -z - .13), 10, .5, .035)
    p.pot((x + .1, 0, .46), .07, .16), p.panier((x - .1, 0, z + .13), .07, .09)


# ── Vivres ──
@modele('sechoir')
def sechoir(p, n, actif):
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.rondin((sx * .40, 0, sz * .21), (sx * .39, .52, sz * .14), .018)
        p.rondin((sx * .40, .50, -.2), (sx * .40, .50, .2), .015)
        p.chevilles([(sx * .4, .50, s * .145) for s in (-1, 1)], .022)
    for y, z in ((.44, .10), (.44, -.10), (.30, 0)):
        p.rondin((-.45, y, z), (.45, y + .01, z), .012, CLAIR, BOIS, 5)
    for k in range(11):
        u = -.36 + k * .072
        p.poisson((u, .43, .10), .15, [0x9AA7AD, 0xB08A78, 0x8A979D][k % 3])
        if k % 2 == 0:
            p.toile((u - .03, .27, -.10), (u + .03, .27, -.10), (u + .028, .43, -.10), (u - .028, .43, -.10), 0xA5483A, CUIR, .01, 2)
        if k % 3 == 1:
            p.poisson((u, .29, 0), .13, 0xA9886F)
    p.toit(.86, .20, .49, .66, 3, PAILLE, CHAUME, .04, n=8)
    p.tube([(-.47, .67, 0), (.47, .67, 0)], .022, SOMBRE, BOIS, 6, CLAIR)
    p.feu((0, 0, 0), .085, True)
    p.panier((-.30, 0, .02), .06, .07, 0x9AA7AD)


def pilotis(p, x, z, h, r=.028):
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.rondin((sx * x, 0, sz * z), (sx * x, h, sz * z), r, SOMBRE)
            p.tour([(r * 2.4, h - .035), (r * 2.4, h - .015), (r, h)], GRIS, PIERRE, 9) if False else None
            with p.place((sx * x, h - .04, sz * z)):
                p.tour([(r * 1.2, .0), (r * 2.3, .008), (r * 2.3, .024), (r * 1.2, .032)], GRIS, PIERRE, 9)


def echelle(p, a, b, l=.10, n=5):
    a, b = v3(a), v3(b)
    d = Vector((0, 0, l / 2)) if abs((b - a).x) > .02 else Vector((l / 2, 0, 0))
    for s in (-1, 1):
        p.rondin(a + d * s, b + d * s, .011, BRUN, BOIS, 5)
    for k in range(n):
        q = a.lerp(b, (k + .6) / n)
        p.rondin(q - d * 1.15, q + d * 1.15, .009, CLAIR, BOIS, 5)


@modele('reserve')
def reserve(p, n, actif):
    pilotis(p, .20, .20, .24)
    p.boite((.54, .035, .54), (0, .25, 0), BRUN, BOIS, b=.006)
    p.tour([(.225, .26), (.25, .36), (.245, .50)], 0xB98A4E, OSIER, 16, e=4)
    for k in range(10):
        a = 2 * math.pi * k / 10 + .3
        p.rondin((math.cos(a) * .24, .26, -math.sin(a) * .24), (math.cos(a) * .25, .52, -math.sin(a) * .25), .012, SOMBRE, n=5)
    p.chaume(.32, .46, .84, 4, 13)
    p.boite((.02, .13, .12), (.247, .37, 0), SOMBRE, BOIS, b=.005)
    echelle(p, (.42, 0, 0), (.27, .27, 0), .10, 4)
    p.pot((-.28, 0, .26), .05, .1), p.pot((.05, .265, .24), .035, .07)
    p.panier((-.19, 0, .33), .05, .06, 0xD9A93A)


@modele('grenier')
def grenier(p, n, actif):
    pilotis(p, .42, .28, .28, .032)
    p.boite((1.12, .04, .78), (0, .29, 0), BRUN, BOIS, b=.008)
    p.boite((.90, .36, .60), (0, .48, 0), CLAIR, BOIS, nuance=0)
    for s in (-1, 1):
        planches(p, (0, .31, s * .30), .92, .36, 12, CLAIR, .022)
        planches(p, (s * .455, .31, 0), .62, .36, 8, CLAIR, .022, (0, math.pi / 2, 0))
        p.pignon(s * .45, .32, .66, .98, CLAIR, BOIS)
        for sx in (-1, 0, 1):
            p.boite((.04, .38, .035), (sx * .45, .49, s * .32), SOMBRE, BOIS, b=.006)
        p.boite((.94, .035, .035), (0, .50, s * .32), SOMBRE, BOIS)
    p.toit(.98, .38, .62, 1.06, 5, PAILLE, CHAUME, .10, n=10)
    p.tube([(-.60, 1.08, 0), (.60, 1.08, 0)], [(.03, .05)] * 2, PAILLE2, CHAUME, 8, PAILLE2)
    porte(p, (.0, .31, .325), 0, .15, .26)
    echelle(p, (0, 0, .58), (0, .31, .40), .11, 5)
    for u, c in ((-.40, 0xD9B45A), (-.28, 0xC9A04A), (.36, 0xD9B45A)):  # les sacs
        with p.place((u, .31 if u > 0 else 0, .36 if u > 0 else .46)):
            p.tour([(.05, 0), (.07, .04), (.062, .10), (.025, .13), (.04, .15)], c, TISSU, 9)
    p.panier((.55, 0, .30), .06, .07, 0xE0B84A)


@modele('champ')
def champ(p, n, actif):
    sol_carre(p, .86, .86, 0x6B4B32, .02)
    for r in range(8):
        z = -.70 + r * .20
        # Un rang : la terre, puis la masse verte et dorée des tiges, que l'on voit de loin.
        p.tube([(-.78, .018, z), (0, .03, z + .01), (.78, .018, z)], [(.02, .055)] * 3, 0x7A5638, TERRE, 6)
        rang(p, z, .062, [0x8C8F42, 0x9A9548][r % 2])
        for k in range(13):
            u = -.74 + k * .123 + (p.h.random() - .5) * .03
            ble(p, u, z + (p.h.random() - .5) * .04)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.rondin((sx * .85, 0, sz * .85), (sx * .85, .26, sz * .85), .022, BRUN)
    epouvantail(p, (.32, 0, .27))


def rang(p, z, r, c):
    """La masse des tiges d'un rang ; assez de points pour que la pente du sol la plie."""
    p.tube([(-.77 + .154 * k, .085, z + (p.h.random() - .5) * .02) for k in range(11)], [(.095 * (.85 + .3 * p.h.random()), r) for _ in range(11)], c, HERBE, 5, nuance=.25, irr=.3)


def ble(p, x, z, h=.27, c=0xD9B24A):
    """Une touffe d'épis : trois lames et trois épis."""
    for k in range(2):
        a = p.h.random() * 6.28
        dx, dz = math.cos(a), math.sin(a)
        hh = h * (.8 + p.h.random() * .35)
        b = Vector((x + dx * .015, 0, z + dz * .015))
        t = Vector((x + dx * .055, hh, z + dz * .055))
        d = Vector((-dz, 0, dx)) * .011
        for s in (1, -1):
            i = [p.sommet(b - d), p.sommet(b + d), p.sommet(t)]
            p.face(i if s > 0 else i[::-1], [(0, 0), (.1, 0), (.05, 1)], 0x9CA03E, HERBE, .3)
        p.tube([t - Vector((0, .01, 0)), t + Vector((dx * .02, .085, dz * .02))], [.021, .003], c, CHAUME, 3, nuance=.25)


def epouvantail(p, pos):
    with p.place(pos):
        p.rondin((0, 0, 0), (0, .46, 0), .014, BRUN)
        p.rondin((-.15, .34, 0), (.15, .34, 0), .012, BRUN)
        p.tube([(0, .17, 0), (0, .30, 0), (0, .37, 0)], [(.075, .10), (.05, .075), (.04, .07)], TRIBU, TISSU, 8)
        p.boule((0, .44, 0), .045, PAILLE, CHAUME, 1, .1)
        p.tube([(0, .46, 0), (0, .475, 0), (0, .54, 0)], [.085, .05, .005], PAILLE2, OSIER, 9)


@modele('champ2')
def champ2(p, n, actif):
    """Le grand champ arrosé : des planches de culture entre des rigoles."""
    sol_carre(p, .86, .86, 0x6B4B32, .03)
    for s in (-1, 1):
        p.boite((1.7, .05, .05), (0, .03, s * .84), CLAIR, BOIS, b=.008), p.boite((.05, .05, 1.7), (s * .84, .03, 0), CLAIR, BOIS, b=.008)
    for r in range(5):
        z = -.68 + r * .34
        p.tube([(-.80, .025, z), (0, .04, z), (.80, .025, z)], [(.028, .10)] * 3, 0x7A5638, TERRE, 8)
        if r % 2 == 0:
            rang(p, z, .092, 0x969244)
        if r < 4:
            p.boite((1.62, .006, .10), (0, .042, z + .17), 0x35707A, UNI, nuance=0)
        for k in range(12):
            u = -.74 + k * .134
            if r % 2 == 0:
                for d in (-.045, .045):
                    ble(p, u, z + d, .28)
            else:
                chou(p, (u + .02, .045, z), .045, [0x6FA04A, 0x5C8F4E, 0x8DB05A][k % 3])
    epouvantail(p, (.38, 0, .0))


def chou(p, pos, r, c):
    with p.place(pos):
        for k in range(5):
            a = k * 1.257 + p.h.random() * .3
            p.toile((math.cos(a - .5) * r * .4, .0, math.sin(a - .5) * r * .4), (math.cos(a + .5) * r * .4, .0, math.sin(a + .5) * r * .4), (math.cos(a + .4) * r * 1.2, r * .9, math.sin(a + .4) * r * 1.2), (math.cos(a - .4) * r * 1.2, r * .9, math.sin(a - .4) * r * 1.2), c, UNI, 0, 1, .001)
        p.boule((0, r * .5, 0), r * .55, c, UNI, 0, 0)


def cloture(p, x, z, h=.36, pas=.25, ouverture=.32):
    """Une clôture de perches ; l'entrée est du côté +x."""
    for axe in (0, 1):
        for s in (-1, 1):
            a, b = (x, z) if axe == 0 else (z, x)
            nb = round(2 * a / pas)
            pts = [(-a + 2 * a * k / nb) for k in range(nb + 1)]
            q = lambda u, y: (u, y, s * b) if axe == 0 else (s * b, y, u)
            entree = axe == 1 and s == 1
            for u in pts:
                if not (entree and abs(u) < ouverture / 2 - .02):
                    p.rondin(q(u, 0), q(u + (p.h.random() - .5) * .02, h * (.95 + p.h.random() * .15)), .021, BRUN)
            for y in (.30, .60, .88):
                for u0, u1 in zip(pts, pts[1:]):
                    if entree and (abs(u0) < ouverture / 2 + .01 and abs(u1) < ouverture / 2 + .01):
                        continue
                    e = .025 * (1 if y != .6 else -1)
                    p.rondin(tuple(v + (e if i == (2 if axe == 0 else 0) else 0) for i, v in enumerate(q(u0 - .02, h * y))), tuple(v + (e if i == (2 if axe == 0 else 0) else 0) for i, v in enumerate(q(u1 + .02, h * y + (p.h.random() - .5) * .02))), .013, CLAIR, BOIS, 5)


@modele('enclos', 'enclos2')
def enclos(p, n, actif):
    sol_carre(p, .78, .78, 0x8C7A4C, .015)
    cloture(p, .72, .72)
    # Une auge, du foin.
    p.boite((.34, .07, .12), (-.35, .075, -.45), BRUN, BOIS, b=.01), p.boite((.30, .02, .085), (-.35, .108, -.45), 0x4F9BC0, UNI)
    for k in range(5):
        p.boule((-.5 + p.h.random() * .16, .05, .42 + p.h.random() * .14), (.10, .08, .10), 0xD2B25A, CHAUME, 1, .3)
    if n == 2:
        with p.place((-.35, 0, -.30)):
            for sx in (-1, 1):
                for sz in (-1, 1):
                    p.rondin((sx * .30, 0, sz * .26), (sx * .30, .55, sz * .26), .026, SOMBRE)
            planches(p, (0, 0, -.27), .62, .48, 9, BRUN)
            planches(p, (-.31, 0, 0), .54, .48, 8, BRUN, rot=(0, math.pi / 2, 0))
            p.toit(.66, .30, .50, .82, 4, PAILLE, CHAUME, .08, n=8)
            p.tube([(-.42, .84, 0), (.42, .84, 0)], .028, PAILLE2, CHAUME, 7, PAILLE2)


def bete(p, pos, rot=0.0, genre='mouton', t=1.0):
    """Une bête d'élevage, debout."""
    c, k, m = {'mouton': (0xE8E0D0, 0x3A2E28, FOURRURE), 'chevre': (0x9A7452, 0x5A4030, FOURRURE), 'vache': (0x7A4A30, 0x4A2E20, FOURRURE)}[genre]
    with p.place(pos, (0, rot, 0), t):
        for sx in (-1, 1):
            for sz in (-1, 1):
                p.tube([(sx * .055, 0, sz * .028), (sx * .055, .09, sz * .028)], [.009, .014], k, UNI, 5)
        p.boule((0, .125, 0), (.105, .062, .058), c, m, 2, .12 if genre == 'mouton' else .05, 3)
        p.boule((.115, .17, 0), (.042, .03, .026), k if genre == 'mouton' else c, m, 1, .05)
        p.tube([(.07, .14, 0), (.105, .165, 0)], [.036, .026], c, m, 6)
        for s in (-1, 1):
            p.boule((.095, .185, s * .03), (.008, .009, .02), k, UNI, 0, 0)
            if genre != 'mouton':
                p.tube([(.10, .19, s * .014), (.085, .235, s * .022)], [.007, .001], 0xD8CCAE, UNI, 4)


# ── Eau ──
def coque(p, l=.55, larg=.20, h=.17, c=BRUN, bord=None, etrave=.0, bas=-.08, n=12, couture=True):
    """Une coque bordée à clins, la proue vers +x."""
    sections = []
    for i in range(n + 1):
        t = i / n * 2 - 1
        k = max(.02, (1 - abs(t) ** 2.4)) ** .62
        releve = etrave * abs(t) ** 4 + .035 * t * t
        sections.append([(t * l * (1 - .10 * (1 - q)), bas + h * (q ** 1.0) + releve * (.35 + .65 * q), k * larg * math.sin(min(1, .14 + q * 1.0) * math.pi / 2)) for q in (0, .22, .45, .7, 1)])
    for s in (-1, 1):
        for i in range(n):
            for j in range(4):
                a, b = sections[i], sections[i + 1]
                clin = .007 if couture else 0
                q = [(a[j][0], a[j][1], s * (a[j][2] + clin)), (b[j][0], b[j][1], s * (b[j][2] + clin)), (b[j + 1][0], b[j + 1][1] + .004, s * b[j + 1][2]), (a[j + 1][0], a[j + 1][1] + .004, s * a[j + 1][2])]
                ids = [p.sommet(v) for v in q]
                uv = [(j * .3, v[0] * 3) for v in q]
                uv = [(j * .35 + (0 if m < 2 else .3), v[0] * 3) for m, v in enumerate(q)]
                teinte = bord if (bord is not None and j == 3) else c
                p.face(ids if s > 0 else ids[::-1], uv if s > 0 else uv[::-1], teinte, BOIS, .10)
                q2 = [(x, y, z * .9) for x, y, z in q]
                ids = [p.sommet(v) for v in q2]
                p.face(ids[::-1] if s > 0 else ids, uv[::-1] if s > 0 else uv, 0x5E4229, BOIS, .10)
        p.tube([(sec[4][0], sec[4][1] + .006, s * sec[4][2]) for sec in sections], .013, CLAIR, BOIS, 5)
    fond = [(sec[1][0], sec[1][1] + .02, sec[1][2] * .9) for sec in sections]
    for i in range(1, n - 1):
        a, b = fond[i], fond[i + 1]
        ids = [p.sommet(v) for v in ((a[0], a[1], a[2]), (b[0], b[1], b[2]), (b[0], b[1], -b[2]), (a[0], a[1], -a[2]))]
        p.face(ids, [(0, a[0] * 3), (0, b[0] * 3), (.5, b[0] * 3), (.5, a[0] * 3)], CLAIR, BOIS, .2)
    p.tube([(sections[0][4][0], sections[0][4][1] + .03, 0), (sections[0][0][0], bas, 0), (0, bas - .012, 0), (sections[-1][0][0], bas, 0), (sections[-1][4][0], sections[-1][4][1] + .03, 0)], .014, SOMBRE, BOIS, 6, CLAIR)
    return sections


def voile(p, pied, h, l, c=TRIBU, carree=False, rayures=None):
    x, y, z = pied
    p.rondin((x, y, z), (x, y + h, z), .017, BRUN, BOIS, 7, .010)
    if not carree:
        for s in (1, -1):  # une voile triangulaire, gonflée
            g = []
            N = 6
            for i in range(N + 1):
                f = i / N
                g.append([p.sommet((x - .02 - l * (1 - f) * k / 4, y + .10 + (h - .14) * f + .03 * (k / 4) * (1 - f), z + .10 * math.sin(math.pi * min(1, k / 4 * .8 + .1)) * (1 - f) + s * .003)) for k in range(5)])
            for i in range(N):
                for k in range(4):
                    ids = [g[i][k], g[i + 1][k], g[i + 1][k + 1], g[i][k + 1]]
                    uv = [(k * .4, i * .4), (k * .4, i * .4 + .4), (k * .4 + .4, i * .4 + .4), (k * .4 + .4, i * .4)]
                    p.face(ids if s > 0 else ids[::-1], uv if s > 0 else uv[::-1], c if not rayures or i % 2 else rayures, TISSU, .03)
        p.rondin((x, y + .10, z), (x - l, y + .13, z + .05), .010, CLAIR, BOIS, 5)
    else:
        for s in (1, -1):
            g = [[p.sommet((x + .02 + .13 * math.sin(math.pi * (.15 + .8 * i / 6)) + s * .003, y + h * (.22 + .66 * i / 6), z + (k / 8 - .5) * l * (1 - .12 * (1 - i / 6)))) for k in range(9)] for i in range(7)]
            for i in range(6):
                for k in range(8):
                    ids = [g[i][k], g[i][k + 1], g[i + 1][k + 1], g[i + 1][k]]
                    uv = [(k * .3, i * .3), (k * .3 + .3, i * .3), (k * .3 + .3, i * .3 + .3), (k * .3, i * .3 + .3)]
                    p.face(ids[::-1] if s > 0 else ids, uv[::-1] if s > 0 else uv, c if not rayures or (k // 1) % 2 else rayures, TISSU, .03)
        p.rondin((x, y + h * .88, z - l * .54), (x, y + h * .88, z + l * .54), .013, BRUN, BOIS, 6)
        for s in (-1, 1):
            p.corde((x + .02, y + h * .24, z + s * l * .44), (x - .32, y + .06, z + s * .10), .004, .0, 2)
    p.corde((x, y + h * .97, z), (x + .42, y + .05, z), .004, 0, 2)
    p.corde((x, y + h * .97, z), (x - .44, y + .05, z), .004, 0, 2)
    with p.place((x, y + h - .015, z), (0, .5, 0)):
        p.toile((0, 0, 0), (-.10, .015, .02), (-.10, .035, .02), (0, .05, 0), 0xD8472C, TISSU, .01, 2, .002)


@modele('bateau', 'bateau2', 'bateau3')
def bateau(p, n, actif):
    coque(p, .55, .20, .17, bord=None if n == 1 else TRIBU, etrave=.02 if n < 3 else .06)
    for u in (-.24, .12):
        p.boite((.07, .016, .34), (u, .06, 0), CLAIR, BOIS, b=.004)
    voile(p, (.04, -.03, 0), .90 if n < 3 else 1.08, .42 if n < 3 else .50, TRIBU, rayures=0xEFE6D2 if n == 3 else None)
    p.rondin((-.50, .13, .10), (-.62, -.10, .13), .011, CLAIR, BOIS, 5), p.boite((.014, .12, .05), (-.63, -.12, .132), CLAIR, BOIS)
    for s in (-1, 1):
        p.rondin((-.30, .10, s * .11), (.28, .085, s * .10), .009, CLAIR, BOIS, 5)
    if n == 1:
        p.panier((-.36, -.0, 0), .05, .06, 0x9AA7AD)
    if n >= 2:
        for u in (-.36, -.12, .30):
            p.panier((u, .02, .0 if u != -.12 else .06), .052, .07, 0xA9B6BC)
        filet(p, (-.36, .09, .205), (.30, .09, .21), .16)


def filet(p, a, b, h, n=9):
    """Un filet pendu, avec ses flotteurs."""
    a, b = v3(a), v3(b)
    m = 4
    g = [[a.lerp(b, i / n) - Vector((0, h * j / m + .03 * math.sin(math.pi * i / n), 0)) for i in range(n + 1)] for j in range(m + 1)]
    for j in range(m):
        for i in range(n):
            for q, r in ((g[j][i], g[j + 1][i + 1]), (g[j][i + 1], g[j + 1][i])):
                p.tube([q, r], .0032, 0xE4DAC0, UNI, 3)
    p.tube(g[0], .006, CORDE, UNI, 4)
    for i in range(0, n + 1, 2):
        p.boule(g[m][i], .014, 0xC8653A, UNI, 0, 0)


@modele('barque')
def barque(p, n, actif):
    bateau(p, 1, actif)
    filet(p, (-.36, .09, .205), (.30, .09, .21), .16)


@modele('navire')
def navire(p, n, actif):
    s = coque(p, .98, .36, .30, 0x6B4428, TRIBU, .30, -.13, 16)
    for sx in (-1, 1):  # proue et poupe relevées, en col de bête
        p.tube([(sx * .90, .18, 0), (sx * 1.01, .38, 0), (sx * 1.03, .58, 0), (sx * .98, .70, 0), (sx * (1.10 if sx > 0 else .90), .73, 0), (sx * (1.18 if sx > 0 else .86), .69, 0)], [.045, .042, .036, .036, .036, .010], 0x5A3823, BOIS, 7)
    for k in (-1, 1):
        p.boule((1.03, .735, k * .025), .010, 0xFFD070, UNI, 0, 0)
        p.tube([(.97, .74, k * .02), (.93, .82, k * .035)], [.012, .001], 0xD8CCAE, UNI, 4)
    for i in range(7):
        for q in (-1, 1):
            u = -.54 + i * .18
            k = max(.02, (1 - abs(u / .98) ** 2.4)) ** .62
            bouclier(p, (u, .175 + .035 * (u / .98) ** 2, q * (k * .36 + .012)), (q * math.pi / 2, 0, 0), .075, TRIBU if i % 2 else 0xD8B25A)
            if i % 2 == 0:
                p.rondin((u, .19, q * k * .34), (u - .20, -.14, q * (k * .36 + .42)), .010, CLAIR, BOIS, 5)
                p.boite((.03, .012, .15), (u - .225, -.165, q * (k * .36 + .50)), CLAIR, BOIS, rot=(q * .75, 0, 0))
    for u in (-.55, -.28, .30, .55):
        p.boite((.07, .018, .56 if abs(u) < .4 else .42), (u, .07, 0), CLAIR, BOIS, b=.004)
    voile(p, (.02, -.05, 0), 1.60, .98, TRIBU, True, 0xF0E7D4)
    for u, c in ((-.42, 0xD9A93A), (.44, 0xB23A2E)):
        p.panier((u, .0, .10), .07, .10, c)
    p.boite((.16, .12, .14), (-.40, .06, -.12), BRUN, BOIS, b=.01), p.pot((.40, .0, -.12), .06, .13)


def quai(p, x0, x1, z, larg, h=.10, fond=-.42, garde=False):
    """Un tablier de planches sur pieux, le long de x."""
    nb = max(2, round((x1 - x0) / .36))
    for k in range(nb + 1):
        u = x0 + .04 + (x1 - x0 - .08) * k / nb
        for s in (-1, 1):
            p.rondin((u, fond, z + s * (larg / 2 - .02)), (u + .01, h + (.14 if garde or k in (0, nb) else .03), z + s * (larg / 2 - .02)), .030, SOMBRE)
        p.rondin((u, h - .05, z - larg / 2 - .02), (u, h - .05, z + larg / 2 + .02), .022, BRUN)
    for s in (-1, 1):
        p.rondin((x0, h - .025, z + s * larg * .32), (x1, h - .025, z + s * larg * .32), .020, BRUN)
    m = round((x1 - x0) / .085)
    for k in range(m):
        p.boite((.078, .022, larg + (p.h.random() - .5) * .04), (x0 + (k + .5) * (x1 - x0) / m, h + p.h.random() * .006, z), CLAIR, BOIS, rot=(0, (p.h.random() - .5) * .04, 0), nuance=.28)


@modele('ponton', 'ponton2')
def ponton(p, n, actif):
    if n == 1:
        quai(p, -.80, .80, 0, .44, .11)
        p.panier((-.55, .12, .10), .06, .07, 0xA9B6BC)
        for k in range(3):
            p.tube([(.62 + math.cos(a) * .055, .13 + k * .014, -.08 + math.sin(a) * .055) for a in [i * math.pi / 5 for i in range(11)]], .008, CORDE, UNI, 4)
        p.rondin((.72, .11, .17), (.72, .30, .17), .022, BRUN)
        return
    # Le port : un quai de pierre, un entrepôt, deux pontons.
    p.boite((1.02, .44, 1.70), (-.50, -.17, 0), 0x958E84, PIERRE, nuance=0, e=2)
    for s in (-1, 1):
        for k in range(6):
            p.boite((.16, .10, .10), (-.92 + k * .165, .03, s * .83), [GRIS, 0x9C948A][k % 2], PIERRE, b=.012)
    for k in range(11):
        p.boite((.10, .10, .145), (.0, .03, -.75 + k * .15), [GRIS, 0xA39B90][k % 2], PIERRE, b=.012)
    quai(p, .03, 1.12, .52, .36, .07, -.45, True), quai(p, .03, .95, -.50, .36, .07, -.45, True)
    with p.place((-.55, .05, -.28)):
        p.boite((.72, .46, .74), (0, .24, 0), CHAUX, TERRE, nuance=0, e=2)
        for sx in (-1, 1):
            for sz in (-1, 1):
                p.boite((.05, .48, .05), (sx * .35, .24, sz * .36), POUTRE, BOIS, b=.007)
        for s in (-1, 1):
            p.boite((.74, .04, .03), (0, .46, s * .37), POUTRE, BOIS), p.pignon(s * .36, .37, .46, .80, CHAUX)
        toiture(p, .72, .37, .43, .84, 'tuiles', .07)
        porte(p, (.365, .0, .0), math.pi / 2, .24, .34), fenetre(p, (0, .27, .374)), fenetre(p, (.365, .60, 0), math.pi / 2, .09, .10, False)
    p.rondin((-.15, .05, .42), (-.15, .95, .42), .035, SOMBRE), p.rondin((-.24, .86, .42), (.50, 1.02, .42), .024, BRUN), p.rondin((-.15, .55, .42), (.22, .93, .42), .016, BRUN)
    p.corde((.46, 1.0, .42), (.46, .42, .42), .006, 0, 2), p.boite((.17, .15, .17), (.46, .35, .42), CLAIR, BOIS, b=.012)
    for q, c in (((-.80, .05, .55), 0xD9A93A), ((-.66, .05, .68), 0xA9B6BC), ((-.45, .05, .62), 0xB23A2E)):
        p.panier(q, .075, .10, c)
    p.pot((-.86, .05, .36), .06, .14), p.pot((-.74, .05, .34), .05, .11)
    p.boite((.18, .14, .16), (-.30, .12, .70), BRUN, BOIS, b=.01), p.boite((.15, .12, .14), (-.32, .25, .70), CLAIR, BOIS, b=.01, rot=(0, .3, 0))
    p.fanion((1.08, .1, .36), .85, .26, .15)
    filet(p, (.10, .24, .34), (.80, .24, .34), .16)


@modele('pont')
def pont(p, n, actif):
    N = 16
    y = lambda t: .16 * (1 - t * t)
    for k in range(N):
        t = (k + .5) / N * 2 - 1
        a = math.atan2(-.32 * t, 1.1)
        p.boite((.128, .026, .52), (t * 1.08, y(t), 0), CLAIR, BOIS, rot=(0, 0, a), nuance=.26)
    for s in (-1, 1):
        p.tube([(t * 1.1, y(t) - .04, s * .20) for t in [i / 6 - 1 for i in range(13)]], .032, BRUN, ECORCE, 6, CLAIR)
        p.tube([(t * 1.08, y(t) + .22, s * .265) for t in [i / 5 - 1 for i in range(11)]], .017, CLAIR, BOIS, 6, CLAIR)
        p.tube([(t * 1.08, y(t) + .12, s * .265) for t in [i / 5 - 1 for i in range(11)]], .011, CLAIR, BOIS, 5)
        for k in range(7):
            t = k / 3 - 1
            p.rondin((t * 1.05, -.50 if abs(t) < .9 else -.12, s * .265), (t * 1.05, y(t) + .25, s * .265), .027, SOMBRE)
    for k in range(1, 6):
        t = k / 3 - 1
        p.rondin((t * 1.05, -.10, -.30), (t * 1.05, -.10, .30), .022, BRUN)
        p.rondin((t * 1.05, -.40, -.25), (t * 1.05, -.08, .25), .014, BRUN, n=5)
    for sx in (-1, 1):
        for k in range(4):
            p.pierre((sx * 1.10, -.08, -.27 + k * .18), .10, GRIS, 0)


@modele('phare')
def phare(p, n, actif):
    with p.place():
        p.tour([(.38, 0), (.37, .10), (.33, .26), (.31, .27)], GRIS, PIERRE, 14, .05, e=2.4)
        p.tour([(.27, .26), (.215, 1.06)], 0xCFC5B4, PIERRE, 14, .02, e=2.2)
        for k in range(12):
            a = 2 * math.pi * k / 12
            p.pierre((math.cos(a) * .36, .05, -math.sin(a) * .36), .10, [GRIS, GRIS2][k % 2], 0)
        p.tour([(.228, .62), (.232, .63), (.232, .70), (.226, .71)], TRIBU, TISSU, 14)
        p.tour([(.21, 1.04), (.31, 1.12), (.32, 1.15), (0, 1.155)], GRIS2, PIERRE, 14)
        for k in range(9):
            a = 2 * math.pi * k / 9
            p.rondin((math.cos(a) * .29, 1.14, -math.sin(a) * .29), (math.cos(a) * .29, 1.27, -math.sin(a) * .29), .011, BRUN, n=5)
        p.tube([(math.cos(a) * .29, 1.26, -math.sin(a) * .29) for a in [2 * math.pi * k / 18 for k in range(19)]], .011, CLAIR, BOIS, 5)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            p.rondin((math.cos(a) * .17, 1.14, -math.sin(a) * .17), (math.cos(a) * .16, 1.48, -math.sin(a) * .16), .017, SOMBRE)
        p.tour([(.05, 1.15), (.06, 1.24), (.13, 1.31), (.12, 1.32), (0, 1.30)], 0x4A3A30, UNI, 10)
        for k in range(6):
            a = k * 1.05
            p.boule((math.cos(a) * .05, 1.34 + p.h.random() * .04, math.sin(a) * .05), (.04, .055, .04), [0xFFB030, 0xFF7A22][k % 2], LUEUR, 1, .2)
        p.chaume(.24, 1.45, 1.74, 3, 11)
        porte(p, (.0, .0, .355), 0, .17, .30), fenetre(p, (0, .50, .245), 0, .07, .1, False), fenetre(p, (0, .86, .232), 0, .07, .1, False)


@modele('trou')
def trou(p, n, actif):
    """Le trou de pêche dans la glace."""
    p.tour([(.44, -.02), (.40, .03), (.31, .05), (.26, .02), (.25, -.02)], 0xDDEBF2, UNI, 18, .10)
    p.tour([(.26, .0), (0, .001)], 0x1F4A63, UNI, 18)
    for k in range(11):
        a = 2 * math.pi * k / 11 + p.h.random() * .3
        p.pierre((math.cos(a) * .38, .03, math.sin(a) * .38), (.08, .05, .07), 0xCFE4EE, 0, UNI)
    with p.place((.02, 0, -.16)):  # un trépied et sa ligne
        for k in range(3):
            a = k * 2.094 + .5
            p.rondin((math.cos(a) * .22, 0, math.sin(a) * .22 + .16), (0, .42, .16), .012, BRUN, n=5)
        p.corde((0, .40, .16), (0, .0, .16), .004, 0, 2)
    for s in (-1, 1):  # le pare-vent de peaux
        p.rondin((-.55, 0, s * .28), (-.52, .40, s * .28), .017, BRUN)
    p.toile((-.55, .04, .30), (-.55, .04, -.30), (-.52, .38, -.28), (-.52, .38, .28), OCRE, CUIR, .03, 5)
    p.panier((.52, 0, .16), .07, .08, 0xA9B6BC)
    for k in range(3):
        with p.place((.50 + k * .05, .02, -.12 - k * .06), (0, .4 * k, math.pi / 2)):
            p.poisson((0, 0, 0), .15)
    p.boite((.17, .10, .12), (-.32, .05, .36), BRUN, BOIS, b=.01)


# ── Métiers ──
def appentis(p, x, z, h0, h1, genre='chaume', c=None):
    """Quatre poteaux et un toit d'une seule pente, haut du côté +z."""
    for sx in (-1, 1):
        for sz, h in ((-1, h0), (1, h1)):
            p.rondin((sx * x, 0, sz * z), (sx * x, h, sz * z), .026, SOMBRE)
        p.rondin((sx * x, h0 - .02, -z - .05), (sx * x, h1 - .02, z + .05), .018, BRUN)
    a = math.atan2(h1 - h0, 2 * z)
    L = math.hypot(2 * z, h1 - h0) + .16
    if genre == 'planches':
        nb = round((2 * x + .16) / .095)
        for k in range(nb):
            p.boite(((2 * x + .14) / nb, .022, L), ((k + .5) / nb * (2 * x + .16) - x - .08, (h0 + h1) / 2 + .02 + (k % 2) * .012, 0), c or 0x9A5A3A, BOIS, rot=(-a, 0, 0), nuance=.25)
    else:
        for i in range(4):
            f = (i + .5) / 4 - .5
            N = 9
            for k in range(N):
                p.boite(((2 * x + .16) / N * 1.03, .035, L / 4 * 1.3), ((k + .5) / N * (2 * x + .16) - x - .08, (h0 + h1) / 2 + .03 + math.sin(a) * L * f, math.cos(a) * L * f), PAILLE if i % 2 else PAILLE2, CHAUME, rot=(-a - .05, 0, 0), nuance=.2)


@modele('atelier', 'atelierActif')
def atelier(p, n, actif):
    sol(p, .66, .56)
    with p.place((-.14, 0, -.08)):
        appentis(p, .42, .32, .52, .72, 'planches')
        planches(p, (0, 0, -.33), .84, .46, 11, BRUN)
        p.boite((.50, .035, .20), (.04, .25, .02), CLAIR, BOIS, b=.006)
        for sx in (-1, 1):
            p.boite((.04, .24, .16), (.04 + sx * .20, .12, .02), BRUN, BOIS, b=.006)
        for k in range(3):  # des outils au mur
            with p.place((-.22 + k * .2, .33, -.305), (0, 0, .5 * (k - 1))):
                p.boite((.014, .17, .014), (0, 0, 0), CLAIR, BOIS), p.boite((.075, .04, .018), (.012, .08, .004), 0x98A0A3, PIERRE, b=.004)
        p.pierre((-.08, .29, .02), (.05, .03, .04), GRIS2, 0), p.boite((.12, .012, .012), (.13, .275, .04), CLAIR, BOIS, rot=(0, .5, 0))
    p.tas((.46, 0, -.16), 10, .42, .042, math.pi / 2)
    for q, t in (((.22, .06, .30), .10), ((.38, .05, .36), .085), ((.30, .15, .33), .07)):
        p.boite((t * 1.5, t * 1.05, t * 1.15), q, 0xA8A196, PIERRE, b=.012, rot=(0, p.h.random(), 0))
    if n == 2:
        with p.place((-.36, 0, .34)):  # la pierre qu'on taille
            p.boite((.16, .06, .16), (0, .03, 0), BRUN, BOIS), p.pierre((0, .15, 0), (.085, .13, .085), 0xBDB5A8, 1)
            for _ in range(8):
                p.pierre(((p.h.random() - .5) * .4, .015, (p.h.random() - .5) * .3), .022, 0xBDB5A8, 0)
        with p.place((-.02, .02, .42), (0, .4, 0)):
            p.boite((.34, .03, .06), (0, .12, 0), CLAIR, BOIS, b=.005)
            for s in (-1, 1):
                p.rondin((s * .12, 0, -.05), (s * .12, .11, 0), .010, BRUN, n=5), p.rondin((s * .12, 0, .05), (s * .12, .11, 0), .010, BRUN, n=5)


def auvent(p, pos, x=.24, z=.17, h=.62):
    with p.place(pos):
        for sx in (-1, 1):
            for sz in (-1, 1):
                p.rondin((sx * x, 0, sz * z), (sx * x, h, sz * z), .020, SOMBRE)
        p.toit(2 * x, z, h - .02, h + .17, 3, PAILLE, CHAUME, .07, n=7)
        p.tube([(-x - .08, h + .185, 0), (x + .08, h + .185, 0)], .022, PAILLE2, CHAUME, 7, PAILLE2)


@modele('poterie', 'poterieActif')
def poterie(p, n, actif):
    sol(p, .68, .60)
    with p.place((-.26, 0, -.04)):
        p.tour([(.30, 0), (.30, .07), (.27, .08), (.285, .16), (.25, .30), (.17, .42), (.09, .48), (.085, .60), (.10, .62), (.07, .62), (.05, .5)], 0xB06A44, TERRE, 16, .03, couleurs=[GRIS, GRIS2, 0xB06A44, 0xB87048, 0xA96440, 0x9A5A3A, 0x7A4830, 0x5E3828, 0x3A241A, 0x1E1512])
        for k in range(11):
            a = 2 * math.pi * k / 11 + .3
            p.pierre((math.cos(a) * .30, .04, -math.sin(a) * .30), .075, GRIS, 0)
        with p.place((0, 0, .27)):
            p.boite((.20, .17, .05), (0, .10, .0), 0x8A4E34, TERRE, b=.012), p.boite((.125, .115, .02), (0, .085, .022), 0xFF8A2A if n == 2 else 0x20140F, LUEUR if n == 2 else UNI, nuance=0)
            for k in range(4):
                p.rondin((-.05 + k * .03, .035, -.0), (-.06 + k * .04, .03, .13), .011, 0x3A271C, n=5, bouts=BRAISE)
    auvent(p, (.36, 0, -.16))
    p.boite((.44, .025, .16), (.36, .26, -.22), CLAIR, BOIS, b=.005), p.boite((.44, .025, .16), (.36, .10, -.22), CLAIR, BOIS, b=.005)
    for k in range(5):
        p.pot((.20 + k * .08, .275, -.22), .033, .08 + .02 * (k % 2), [0xA8623A, 0xC4794A, 0x8E4C30][k % 3])
        p.pot((.21 + k * .08, .115, -.22), .034, .08, [0xC4794A, 0x8E4C30, 0xA8623A][k % 3])
    p.tas((-.56, 0, -.36), 6, .24, .025, .3)
    if n == 2:
        with p.place((.22, 0, .30)):  # le tour et son pot
            p.tour([(.10, 0), (.10, .03), (.03, .035), (.03, .14), (.09, .145), (.09, .165), (0, .166)], BRUN, BOIS, 12)
            p.pot((0, .165, 0), .055, .12, 0x9A7258)
        for k in range(4):
            p.pot((.42 + .10 * (k % 2), 0, .22 + .11 * (k // 2)), .046, .11, [0xC4794A, 0xA8623A][k % 2])
        p.boule((.0, .05, .40), (.09, .06, .08), 0x9A7258, TERRE, 1, .15)


def metier(p, pos, l=.42, h=.52, motif=(0xC8402E, 0xEFE6D2, 0x2F5F96), fini=1.0):
    """Un métier à tisser vertical, son ouvrage et ses poids."""
    with p.place(pos):
        for s in (-1, 1):
            p.rondin((s * l / 2, 0, .05), (s * l / 2, h, -.03), .016, BRUN)
        p.rondin((-l / 2 - .05, h - .02, -.028), (l / 2 + .05, h - .02, -.028), .018, CLAIR, BOIS)
        nb = 7
        z = lambda y: .05 - .08 * y / h
        for k in range(nb):
            y1 = h - .04 - k * (h * .60 * fini) / nb
            y0 = y1 - h * .60 * fini / nb
            p.boite((l * .84, y1 - y0, .012), (0, (y0 + y1) / 2, z((y0 + y1) / 2) + .004), motif[k % len(motif)], TISSU, rot=(-.15, 0, 0), nuance=.05, e=4)
        for k in range(9):
            u = -l * .40 + k * l * .10
            p.tube([(u, .10, z(.1)), (u, h - .05, z(h - .05))], .003, 0xE8DEC6, UNI, 3)
            p.boule((u, .09, z(.09)), (.014, .02, .014), 0xB0694A, UNI, 0, 0)


@modele('tissage', 'tissageActif')
def tissage(p, n, actif):
    sol(p, .68, .60)
    auvent(p, (-.10, 0, -.10), .32, .20, .66)
    metier(p, (-.10, .02, -.08), .46, .56, (TRIBU, 0xEFE6D2, 0x2F5F96, 0xEFE6D2))
    with p.place((.46, 0, .02), (0, -.5, 0)):
        for s in (-1, 1):
            p.rondin((s * .15, 0, 0), (s * .15, .44, 0), .014, BRUN)
        p.rondin((-.18, .42, 0), (.18, .42, 0), .012, CLAIR, BOIS)
        p.toile((-.13, .12, .0), (.13, .12, .0), (.13, .42, 0), (-.13, .42, 0), 0xD8B25A, TISSU, .02, 4, .004, 4, .02)
    p.panier((.14, 0, .32), .075, .08, 0xEFE6D2)
    for k, c in enumerate((0xC8402E, 0x2F5F96, 0xD8A83A)):
        p.boule((.30 + .06 * k, .03, .36 + .03 * (k % 2)), .032, c, UNI, 1, 0)
    if n == 2:
        for k, c in enumerate((TRIBU, 0xEFE6D2, 0x2F5F96, 0xD8A83A)):
            p.boite((.20, .035, .13), (-.38, .03 + .035 * k, .34), c, TISSU, b=.008, rot=(0, .12 * (k % 2), 0), e=4)
        p.boite((.24, .02, .24), (-.05, .10, .30), BRUN, BOIS, b=.004), p.rondin((-.05, 0, .30), (-.05, .1, .30), .03, BRUN)


def peau(p, pos, rot=0.0, c=OCRE, l=.34, h=.44):
    """Une peau tendue dans un cadre."""
    with p.place(pos, (0, rot, 0)):
        for s in (-1, 1):
            p.rondin((s * l * .62, 0, .03), (s * l * .60, h + .08, -.03), .015, BRUN)
            p.rondin((-l * .7, h / 2 + s * h * .46 + .04, 0), (l * .7, h / 2 + s * h * .46 + .04, 0), .012, CLAIR, BOIS, 5)
        for s in (1, -1):
            n = 14
            pts = [(math.cos(2 * math.pi * k / n) * l * .44 * (1 + .22 * abs(math.sin(4 * math.pi * k / n))), h * .54 + math.sin(2 * math.pi * k / n) * h * .36 * (1 + .12 * abs(math.sin(4 * math.pi * k / n)))) for k in range(n)]
            i = [p.sommet((x, y, s * .005)) for x, y in pts]
            m = p.sommet((0, h * .54, s * .012))
            for k in range(n):
                t = [i[k], i[(k + 1) % n], m]
                uv = [(pts[k][0] * 3, pts[k][1] * 3), (pts[(k + 1) % n][0] * 3, pts[(k + 1) % n][1] * 3), (0, h * 1.6)]
                p.face(t if s > 0 else t[::-1], uv if s > 0 else uv[::-1], c, CUIR if s > 0 else FOURRURE, .05)
        for k in range(8):
            a = math.pi * (k + .5) / 4
            q = (math.cos(a) * l * .50, h * .54 + math.sin(a) * h * .40, 0)
            p.tube([q, (max(-l * .6, min(l * .6, math.cos(a) * l * .75)), max(.04 + h * .06, min(h * .98, h * .54 + math.sin(a) * h * .62)), 0)], .003, CORDE, UNI, 3)


@modele('pelleterie', 'pelleterieActif')
def pelleterie(p, n, actif):
    sol(p, .68, .60)
    auvent(p, (-.14, 0, -.20), .34, .18, .64)
    peau(p, (-.32, .0, -.12), .1, OCRE), peau(p, (.10, .0, -.14), -.15, 0xB98A62)
    peau(p, (.46, .0, .08), -.9, 0xE2D3B4, .28, .38)
    with p.place((-.42, 0, .30)):
        p.tour([(.10, 0), (.12, .10), (.115, .105), (.10, .08), (0, .08)], BRUN, BOIS, 11, couleurs=[BRUN, SOMBRE, BRUN, 0x6B4A3A])
    p.panier((.26, 0, .38), .07, .08, 0xEDE6D6)
    if n == 2:
        for k, c in enumerate((0x8A5E3C, 0xD8CDB8, 0x5E4632)):
            p.boule((-.10 + .02 * k, .03 + .045 * k, .34), (.16, .035, .11), c, FOURRURE, 1, .15)
        with p.place((.10, 0, .14), (0, .3, 0)):
            p.rondin((-.16, .13, 0), (.16, .16, 0), .045, CLAIR, BOIS)
            for s in (-1, 1):
                p.rondin((s * .11, 0, -.06), (s * .11, .13, 0), .011, BRUN, n=5), p.rondin((s * .11, 0, .06), (s * .11, .13, 0), .011, BRUN, n=5)
            p.boule((0, .17, 0), (.10, .03, .07), 0xB98A62, FOURRURE, 1, .1)


@modele('scierie')
def scierie(p, n, actif):
    sol(p, .92, .92, 0x84654A, .02, 22)
    with p.place((0, 0, -.25)):
        for sx in (-1, 0, 1):
            for sz in (-1, 1):
                p.rondin((sx * .62, 0, sz * .34), (sx * .62, .62, sz * .34), .036, SOMBRE)
        for s in (-1, 1):
            p.rondin((-.72, .62, s * .34), (.72, .62, s * .34), .030, BRUN)
        planches(p, (0, 0, -.37), 1.24, .52, 14, BRUN, trou=.05)
        p.toit(1.34, .38, .60, .98, 5, PAILLE, CHAUME, .10, n=12)
        p.tube([(-.80, 1.0, 0), (.80, 1.0, 0)], .032, PAILLE2, CHAUME, 7, PAILLE2)
        for sx in (-1, 1):  # le banc de sciage
            p.boite((.05, .24, .26), (sx * .34, .12, .05), BRUN, BOIS, b=.008)
        p.rondin((-.52, .30, .05), (.52, .30, .05), .062, BRUN, n=9)
        p.boite((.55, .006, .085), (.10, .385, .05), 0xAEB6B8, PIERRE, rot=(math.pi / 2, 0, 0))
        for s in (-1, 1):
            p.boite((.02, .16, .02), (.10 + s * .28, .40, .05), CLAIR, BOIS, b=.004)
    p.tas((.40, 0, .50), 12, .62, .055)
    with p.place((-.46, 0, .48), (0, .1, 0)):
        for k in range(4):
            for j in range(4):
                p.boite((.62, .028, .095), (0, .03 + k * .05, -.17 + j * .115), 0xD6AE72, BOIS, nuance=.2)
            if k < 3:
                for s in (-1, 1):
                    p.boite((.03, .022, .44), (s * .22, .055 + k * .05, 0), CLAIR, BOIS)
    with p.place((.76, 0, .06)):
        p.rondin((0, 0, 0), (0, .16, 0), .09, BRUN, n=10)
        with p.place((0, .16, 0), (0, .5, .55)):
            p.boite((.018, .30, .018), (0, .13, 0), CLAIR, BOIS, b=.004), p.boite((.09, .06, .02), (.02, .015, 0), 0x98A0A3, PIERRE, b=.004)
    for _ in range(14):
        p.boite((.03, .006, .014), ((p.h.random() - .5) * .9, .028, .1 + p.h.random() * .2), 0xD6AE72, BOIS, rot=(0, p.h.random() * 3, 0))


@modele('puits')
def puits(p, n, actif):
    for y in range(4):
        for k in range(12):
            a = 2 * math.pi * (k + .5 * (y % 2)) / 12
            p.boite((.13, .072, .075), (math.cos(a) * .235, .04 + y * .075, -math.sin(a) * .235), [GRIS, GRIS2, 0xA39B90][p.h.randrange(3)], PIERRE, b=.012, rot=(0, a + math.pi / 2, 0))
    p.tour([(.22, .22), (0, .221)], 0x2F7AA0, UNI, 14)
    for s in (-1, 1):
        p.boite((.045, .70, .045), (0, .36, s * .27), SOMBRE, BOIS, b=.007)
    p.rondin((0, .54, -.33), (0, .54, .33), .024, BRUN), p.tube([(0, .54, -.07), (0, .54, .07)], .036, CORDE, UNI, 8)
    p.corde((.035, .54, 0), (.035, .36, 0), .006, 0, 2)
    with p.place((.035, .27, 0)):
        p.tour([(.035, 0), (.045, .08), (.038, .08), (.03, .02)], BRUN, BOIS, 9)
    with p.place((0, 0, 0), (0, math.pi / 2, 0)):
        toiture(p, .60, .21, .68, .88, 'tuiles', .04)
    p.pot((.28, 0, .22), .045, .1)


@modele('abri')
def abri(p, n, actif):
    """L'abri à bois."""
    for sx in (-1, 0, 1):
        for sz, h in ((-1, .56), (1, .74)):
            p.rondin((sx * .44, 0, sz * .30), (sx * .44, h, sz * .30), .026, SOMBRE)
    planches(p, (0, 0, -.32), .92, .50, 12, BRUN)
    a = math.atan2(.18, .60)
    for i in range(4):
        f = (i + .5) / 4 - .5
        for k in range(9):
            p.boite((.122, .04, .27), ((k + .5) / 9 * 1.08 - .54, .69 + math.sin(a) * .84 * f, .84 * f), PAILLE if i % 2 else PAILLE2, CHAUME, rot=(-a - .06, 0, 0), nuance=.2)
    for r in range(5):
        for k in range(9):
            q = (-.40 + k * .10 + (.05 if r % 2 else 0), .055 + r * .088)
            if q[0] < .43:
                p.rondin((q[0], q[1], -.25), (q[0] + .01, q[1], .24 + p.h.random() * .04), .046 + p.h.random() * .006, [BRUN, SOMBRE, 0x6B4A2E][p.h.randrange(3)], n=7)
    p.rondin((.62, 0, .22), (.62, .15, .22), .075, BRUN, n=10)
    with p.place((.62, .15, .22), (0, .6, .5)):
        p.boite((.016, .28, .016), (0, .12, 0), CLAIR, BOIS), p.boite((.085, .055, .018), (.02, .012, 0), 0x98A0A3, PIERRE, b=.004)


@modele('marche')
def marche(p, n, actif):
    sol(p, .82, .74, 0x94775A, .016, 22)

    def etal(pos, rot, c, c2):
        with p.place(pos, (0, rot, 0)):
            for sx in (-1, 1):
                for sz, h in ((-1, .50), (1, .64)):
                    p.rondin((sx * .29, 0, sz * .22), (sx * .29, h, sz * .22), .017, BRUN)
            nb = 6
            for k in range(nb):
                u0, u1 = -.35 + k * .70 / nb, -.35 + (k + 1) * .70 / nb
                p.toile((u0, .60, .32), (u1, .60, .32), (u1, .50, -.27), (u0, .50, -.27), c if k % 2 else c2, TISSU, .0, 2, .005)
                p.toile((u0, .53, .335), (u1, .53, .335), (u1, .605, .32), (u0, .605, .32), c if k % 2 else c2, TISSU, .0, 1, .004)
            p.boite((.60, .03, .26), (0, .27, .06), CLAIR, BOIS, b=.006), planches(p, (0, .02, .18), .58, .24, 8, BRUN, .014)
    etal((-.36, 0, -.22), .15, TRIBU, 0xF0E7D4)
    etal((.40, 0, -.12), -.2, 0x3F7E8C, 0xF0E7D4)
    for k, c in enumerate((0xC8402E, 0xE0A83A, 0x7FA84A)):
        p.panier((-.54 + k * .16, .285, -.17), .06, .05, c)
    for k in range(4):
        p.pot((.24 + k * .10, .285, -.04 - .02 * k), .036, .09, [0xA8623A, 0xC4794A][k % 2])
    for q, c in (((-.10, 0, .42), 0xE0A83A), ((.10, 0, .50), 0xC8402E), ((-.28, 0, .52), 0x9A5FA0)):
        p.panier(q, .075, .08, c)
    p.boite((.17, .13, .14), (.52, .065, .42), BRUN, BOIS, b=.01), p.boite((.30, .02, .20), (.30, .02, .38), 0x2F5F96, TISSU, rot=(0, .3, 0))
    p.rondin((.0, 0, -.55), (.0, .72, -.55), .017, BRUN), p.corde((0, .70, -.55), (-.62, .52, -.42), .004, .05), p.corde((0, .70, -.55), (.66, .52, -.30), .004, .05)
    for k in range(5):
        for s, e in ((-1, (-.62, .52, -.42)), (1, (.66, .52, -.30))):
            f = (k + .7) / 5.5
            q = Vector((0, .70, -.55)).lerp(Vector(e), f) - Vector((0, .05 * math.sin(math.pi * f) + .045, 0))
            p.boite((.05, .07, .004), q, [0xC8402E, 0xE0A83A, TRIBU][k % 3], TISSU, rot=(0, .2, 0))


# ── Croyances et œuvres ──
def dressee(p, a, r, h, l=.10, c=0x9C968C, rot=None):
    """Une pierre levée."""
    x, z = math.cos(a) * r, -math.sin(a) * r
    with p.place((x, 0, z), (0, a + math.pi / 2 if rot is None else rot, (p.h.random() - .5) * .06)):
        p.boite((l * 1.5, h, l), (0, h / 2, 0), c, PIERRE, b=l * .22, nuance=.14, e=2.2)
        p.boite((l * 1.25, h * .12, l * .8), (0, h * 1.01, 0), c, PIERRE, b=l * .2, nuance=.05)


@modele('cercle', 'cercle2', 'cercle3')
def cercle(p, n, actif):
    sol(p, .76, .76, 0x84804C, .02, 24, .05)
    nb = 7 if n == 1 else 8 if n == 2 else 9
    H = [.48, .58, .62][n - 1]
    for k in range(nb):
        a = 2 * math.pi * k / nb
        dressee(p, a, .60, H * (.78 + .3 * p.h.random() if n == 1 else 1), .10 + .01 * n)
    if n >= 2:
        for k in range(nb if n == 3 else nb // 2):
            a = 2 * math.pi * (k + .5 if n == 3 else 2 * k + .5) / nb
            p.boite((2 * .60 * math.sin(math.pi / nb) + (.10 if n == 2 else .0), .085, .12), (math.cos(a) * .60 * math.cos(math.pi / nb), H + .07, -math.sin(a) * .60 * math.cos(math.pi / nb)), 0x9C968C, PIERRE, b=.02, rot=(0, a + math.pi / 2, 0))
    if n == 3:
        for s in (-1, 1):
            p.boite((.13, .90, .13), (-.12, .45, s * .17), 0xA8A298, PIERRE, b=.025)
        p.boite((.17, .12, .56), (-.12, .96, 0), 0xA8A298, PIERRE, b=.025)
        p.tour([(.05, .30), (.055, .31), (.055, .36), (0, .361)], TRIBU, UNI, 10) if False else None
    p.boite((.26, .10, .18), (.02 if n < 3 else .16, .07, 0), GRIS2, PIERRE, b=.025)
    with p.place((.02 if n < 3 else .16, .12, 0)):
        for k in range(5):
            p.boule((math.cos(k * 1.26) * .035, .02, math.sin(k * 1.26) * .035), .028, [0xFF8A2A, 0xFF6A1E, 0xFFB040][k % 3], LUEUR, 1, .2)
    for k in range(6):
        a = k * 1.05 + .5
        p.pierre((math.cos(a) * .33, .02, math.sin(a) * .33), .035, 0xB8B0A2, 0)
    p.pot((-.26, .02, .18), .035, .07), p.panier((.24, .02, .25), .04, .05, 0xD9A93A)


@modele('sanctuaire')
def sanctuaire(p, n, actif):
    for k, (r, h) in enumerate(((1.02, .10), (.90, .20), (.80, .28))):
        p.tour([(r, h - .10), (r, h - .012), (r - .012, h), (0, h + .001)], [0xB6AE9F, 0xC6BEAE, 0xD6CEBE][k], PIERRE, 28, e=1.6)
    for k in range(8):
        a = 2 * math.pi * (k + .5) / 8
        with p.place((math.cos(a) * .64, .28, -math.sin(a) * .64)):
            p.tour([(.085, 0), (.085, .03), (.062, .05), (.066, .30), (.056, .62), (.08, .65), (.09, .69), (0, .70)], 0xEFE8D8, PIERRE, 12, e=1.6)
    p.tour([(.76, .97), (.78, .98), (.78, 1.07), (.80, 1.08), (.80, 1.11), (.50, 1.12)], 0xE4DCC8, PIERRE, 28, e=1.6)
    for k in range(24):
        a = 2 * math.pi * k / 24
        p.boite((.05, .045, .02), (math.cos(a) * .785, 1.025, -math.sin(a) * .785), TRIBU, UNI, rot=(0, a + math.pi / 2, 0))
    p.tour([(.82, 1.11), (.80, 1.15), (.60, 1.33), (.34, 1.47), (.10, 1.53)], 0xD9A83C, UNI, 28, couleurs=[0xB8862C, 0xE0B045, 0xD9A83C, 0xE0B045])
    for k in range(14):
        a = 2 * math.pi * k / 14
        p.tube([(math.cos(a) * r, y + .012, -math.sin(a) * r) for r, y in ((.80, 1.15), (.60, 1.33), (.34, 1.47), (.10, 1.53))], .014, 0xF0C868, UNI, 5)
    p.tour([(.10, 1.52), (.05, 1.56), (.07, 1.61), (.055, 1.66), (.012, 1.70), (0, 1.76)], 0xF0C868, UNI, 12)
    p.tour([(.10, .28), (.12, .30), (.05, .34), (.05, .46), (.15, .53), (.14, .54), (0, .52)], 0xC6BEAE, PIERRE, 14)
    for k in range(5):
        p.boule((math.cos(k * 1.26) * .05, .56 + .03 * (k % 2), math.sin(k * 1.26) * .05), (.045, .065, .045), [0xFFB030, 0xFF7A22][k % 2], LUEUR, 1, .2)
    for k in range(4):
        p.boite((.12, .07 * (4 - k), .46), (.96 + k * .10, .035 * (4 - k), 0), 0xC6BEAE, PIERRE, b=.012)
    for s in (-1, 1):
        massif(p, (.86, .1, s * .44), .09)


@modele('colosse')
def colosse(p, n, actif):
    p.tour([(.84, -.35), (.80, .02), (.70, .10), (.66, .12)], GRIS2, PIERRE, 10, .06), p.tour([(.62, .10), (.58, .34), (.62, .36), (.62, .44), (0, .45)], GRIS, PIERRE, 8, .02)
    for k in range(9):
        a = 2 * math.pi * k / 9
        p.pierre((math.cos(a) * .74, .02, math.sin(a) * .74), .16, GRIS, 1)
    S = 0xB2AA9C
    with p.place((0, .44, 0)):
        for s in (-1, 1):
            p.tube([(0, 0, s * .15), (.0, .14, s * .15), (0, .5, s * .14), (0, .92, s * .13)], [.12, .10, .115, .14], S, PIERRE, 9)
            p.boule((.07, .05, s * .15), (.17, .07, .10), S, PIERRE, 1, .05)
        p.tube([(0, .62, 0), (0, .80, 0), (0, 1.02, 0), (0, 1.32, 0), (0, 1.58, 0), (0, 1.72, 0)], [(.27, .33), (.23, .29), (.18, .24), (.22, .32), (.19, .35), (.11, .13)], S, PIERRE, 14)
        p.tube([(0, .98, 0), (0, 1.06, 0)], [(.22, .27), (.21, .27)], 0xD9A83C, UNI, 14)
        p.boite((.03, .46, .20), (.235, .76, 0), TRIBU, TISSU, rot=(0, 0, .1))
        for s, pts in ((-1, [(0, 1.60, -.34), (.02, 1.28, -.44), (.20, 1.10, -.40)]), (1, [(0, 1.60, .34), (.02, 1.32, .47), (.10, 1.10, .56)])):
            p.boule((0, 1.60, s * .34), .13, S, PIERRE, 1, .05), p.tube(pts, [.10, .085, .07], S, PIERRE, 8), p.boule(pts[-1], .085, S, PIERRE, 1, .05)
        p.tube([(0, 1.66, 0), (0, 1.80, 0)], .10, S, PIERRE, 9)
        p.tube([(.01, 1.76, 0), (.02, 1.84, 0), (.01, 1.98, 0), (0, 2.10, 0), (0, 2.18, 0)], [(.10, .09), (.155, .135), (.165, .15), (.14, .13), (.03, .03)], S, PIERRE, 12)
        p.boite((.06, .10, .045), (.175, 1.94, 0), S, PIERRE, b=.012), p.boite((.03, .03, .20), (.16, 2.01, 0), S, PIERRE, b=.008)
        p.tube([(.10, 1.86, 0), (.14, 1.74, 0), (.12, 1.62, 0)], [(.07, .10), (.06, .08), (.02, .03)], S, PIERRE, 8)
        p.tour([(.17, 2.07), (.19, 2.08), (.185, 2.15), (.16, 2.14)], 0xD9A83C, UNI, 12)
        for k in range(8):
            a = 2 * math.pi * k / 8
            p.tube([(math.cos(a) * .18, 2.13, math.sin(a) * .18), (math.cos(a) * .21, 2.26, math.sin(a) * .21)], [.028, .002], 0xF0C868, UNI, 4)
        p.rondin((.10, .0, .60), (.10, 2.25, .57), .032, SOMBRE, BOIS), p.tube([(.10, 2.20, .57), (.10, 2.34, .57), (.10, 2.62, .57)], [(.03, .03), (.03, .10), .003], 0xD9A83C, UNI, 6)


@modele('arbre')
def arbre(p, n, actif):
    """L'arbre des ancêtres : un tronc noueux, des branches, des rubans."""
    sol(p, .95, .95, 0x6F8A42, .03, 20, .1)
    p.tube([(0, -.05, 0), (.02, .22, 0), (-.03, .62, .02), (.02, 1.05, 0), (.0, 1.40, 0)], [.34, .23, .19, .18, .13], 0x6A4C34, ECORCE, 12, irr=.12, e=2)
    for k in range(8):
        a = 2 * math.pi * k / 8 + .2
        p.tube([(math.cos(a) * .12, .28, math.sin(a) * .12), (math.cos(a) * .30, .09, math.sin(a) * .30), (math.cos(a + .2) * .60, .02, math.sin(a + .2) * .60), (math.cos(a + .3) * .78, -.03, math.sin(a + .3) * .78)], [.09, .07, .04, .01], 0x6A4C34, ECORCE, 6)
    for k in range(9):
        a = 2 * math.pi * k / 9
        h, r = 1.75 + .28 * math.sin(k * 2.1), .72 + .14 * math.cos(k * 1.7)
        b = (math.cos(a) * r, h, math.sin(a) * r)
        p.tube([(0, 1.0 + .05 * (k % 3), 0), (math.cos(a) * r * .5, 1.36, math.sin(a) * r * .5), b], [.095, .065, .035], 0x6A4C34, ECORCE, 6)
        p.boule((b[0], b[1] + .10, b[2]), (.46, .34, .46), [0x4F8A38, 0x5F9A40, 0x437A33][k % 3], FEUILLE, 2, .16, 2.2)
        q = Vector((math.cos(a) * r * .75, 1.52, math.sin(a) * r * .75))
        p.boite((.028, .34, .004), q - Vector((0, .20, 0)), [TRIBU, 0xEFE6D2, 0xE0A83A][k % 3], TISSU, rot=(0, a, .08))
    p.boule((0, 2.25, 0), (.72, .46, .72), 0x68A446, FEUILLE, 2, .16, 2.2)
    for k in range(9):
        a = 2 * math.pi * (k + .5) / 9
        p.pierre((math.cos(a) * .90, .04, math.sin(a) * .90), .12, GRIS, 0)
    p.boite((.30, .10, .18), (.55, .08, .0), GRIS2, PIERRE, b=.02), p.pot((.55, .13, 0), .04, .09), p.panier((.52, .03, .26), .06, .07, 0xD9A93A)


@modele('geant')
def geant(p, n, actif):
    sol(p, 1.34, 1.34, 0x84804C, .03, 30, .04)
    for k in range(12):
        a = 2 * math.pi * k / 12
        dressee(p, a, 1.10, 1.0, .17)
        b = 2 * math.pi * (k + .5) / 12
        p.boite((2 * 1.10 * math.sin(math.pi / 12) - .03, .14, .20), (math.cos(b) * 1.063, 1.12, -math.sin(b) * 1.063), 0x9C968C, PIERRE, b=.03, rot=(0, b + math.pi / 2, 0))
    for k in range(3):
        a = 2 * math.pi * k / 3 + .5
        with p.place((math.cos(a) * .50, 0, -math.sin(a) * .50), (0, a + math.pi / 2, 0)):
            for s in (-1, 1):
                p.boite((.18, 1.40, .16), (s * .19, .70, 0), 0xA8A298, PIERRE, b=.035, e=1.8)
            p.boite((.68, .20, .22), (0, 1.50, 0), 0xA8A298, PIERRE, b=.035, e=1.8)
    p.boite((.44, .16, .28), (0, .10, 0), GRIS2, PIERRE, b=.03)
    for k in range(6):
        p.boule((math.cos(k * 1.05) * .06, .22 + .03 * (k % 2), math.sin(k * 1.05) * .06), (.05, .07, .05), [0xFFB030, 0xFF7A22][k % 2], LUEUR, 1, .2)


@modele('cairn')
def cairn(p, n, actif):
    H, y, k = 2.3, 0, 0
    while y < H:
        r = .72 * (1 - y / H) ** .85 + .05
        nb = max(3, round(r * 15))
        t = .13 * (1 - .35 * y / H)
        for i in range(nb):
            a = 2 * math.pi * (i + .5 * (k % 2)) / nb
            p.pierre((math.cos(a) * r, y + t * .5, math.sin(a) * r), (min(.17, r * 3.6 / nb), t * .75, .13), [GRIS, GRIS2, 0xA39B90, 0xB2AA9C][p.h.randrange(4)], 0)
        y += t
        k += 1
    p.tour([(.66, 0), (.02, 2.25)], 0x4A4642, PIERRE, 10)
    p.fanion((0, 2.2, 0), .52, .28, .17)
    for _ in range(9):
        a = p.h.random() * 6.28
        p.pierre((math.cos(a) * .92, .0, math.sin(a) * .92), .12, GRIS2, 0)


@modele('porte')
def porte_(p, n, actif):
    """La porte des ancêtres : elle barre le passage le long de z."""
    p.boite((1.05, .30, 2.65), (0, -.12, 0), 0x84766A, PIERRE, nuance=0, e=1.6, b=.03)
    for s in (-1, 1):
        p.tube([(0, 0, s * .78), (0, .9, s * .77), (0, 1.86, s * .76)], [.17, .145, .135], 0x5C3E28, ECORCE, 11, CLAIR, irr=.08)
        for y in (.35, 1.05, 1.55):
            p.tube([(0, y, s * .775), (0, y + .10, s * .775)], [.172, .165], TRIBU if y != 1.05 else 0xD9A83C, UNI, 11)
        with p.place((.12, 0, s * 1.12)):  # les gardiens
            p.tour([(.23, 0), (.22, .16), (.0, .17)], GRIS2, PIERRE, 9), p.tube([(0, .15, 0), (0, .55, 0), (0, .88, 0), (0, 1.02, 0)], [(.15, .18), (.13, .16), (.12, .19), (.07, .08)], 0xA8A093, PIERRE, 10)
            p.tube([(.01, 1.0, 0), (.02, 1.10, 0), (.01, 1.24, 0), (0, 1.34, 0)], [.08, .115, .115, .03], 0xA8A093, PIERRE, 10)
            p.boite((.05, .07, .03), (.12, 1.16, 0), 0xA8A093, PIERRE, b=.008)
            bouclier(p, (.17, .62, -.02), (0, 0, -math.pi / 2), .15)
            p.rondin((.10, .1, s * .22), (.10, 1.62, s * .22), .02, BRUN), p.tube([(.10, 1.60, s * .22), (.10, 1.66, s * .22), (.10, 1.82, s * .22)], [.018, (.012, .045), .002], 0xA7B0B2, PIERRE, 6)
    p.tube([(0, 1.86, -1.16), (0, 1.97, -.5), (0, 1.97, .5), (0, 1.86, 1.16)], [.10, .12, .12, .10], 0x5C3E28, ECORCE, 9, CLAIR)
    p.tube([(0, 2.10, -1.28), (0, 2.18, -.6), (0, 2.18, .6), (0, 2.10, 1.28)], [(.16, .05)] * 4, 0x9A4A32, BOIS, 8, CLAIR)
    p.crane((.14, 2.0, 0), .20, math.pi / 2)
    for s in (-1, 1):
        for k in range(3):
            p.toile((.13, 1.42 - .08 * k, s * (.18 + .15 * k) - .05), (.13, 1.42 - .08 * k, s * (.18 + .15 * k) + .05), (.13, 1.86, s * (.18 + .15 * k) + .05), (.13, 1.86, s * (.18 + .15 * k) - .05), [TRIBU, 0xEFE6D2, TRIBU][k], TISSU, .02, 3, .004)


@modele('mat')
def mat(p, n, actif):
    p.tour([(.72, -.3), (.68, .06), (.60, .12), (0, .13)], GRIS, PIERRE, 12, .06)
    for k in range(12):
        a = 2 * math.pi * k / 12
        p.pierre((math.cos(a) * .64, .06, math.sin(a) * .64), .14, [GRIS, GRIS2][k % 2], 0)
    C = [0x7A4E30, 0xB5402E, 0xE4D9BE, 0x33506E, 0x7A4E30, 0xB5402E, TRIBU]
    for k in range(7):  # sept visages empilés
        y, r = .12 + k * .31, .21 - k * .008
        p.tube([(0, y, 0), (0, y + .03, 0), (0, y + .15, 0), (0, y + .28, 0), (0, y + .31, 0)], [r * .92, r, r * 1.03, r, r * .92], C[k], BOIS, 12, CLAIR)
        for s in (-1, 1):
            p.boule((r * .93, y + .20, s * .075), (.03, .045, .045), 0xF2EAD8, UNI, 1, 0), p.boule((r * 1.05, y + .20, s * .072), .020, 0x20140F, UNI, 0, 0)
            p.boite((.04, .022, .10), (r * .96, y + .265, s * .08), 0x20140F, UNI, rot=(s * .25, 0, 0))
        p.tube([(r * .9, y + .20, 0), (r * 1.35, y + .13, 0), (r * .95, y + .11, 0)], [.02, .035, .02], 0xE0A83A if k % 2 else C[k - 1], BOIS, 6)
        p.boite((.03, .035, .15), (r * .97, y + .055, 0), 0x7E2A22 if C[k] != 0xB5402E else 0xF2EAD8, UNI, b=.008)
    for s in (-1, 1):  # les ailes
        for k in range(5):
            p.boite((.03, .11, .56 - k * .06), (-.02, 1.92 + k * .075, s * (.40 - k * .01)), [0xB5402E, 0xE4D9BE, 0x33506E, 0xE0A83A, TRIBU][k], BOIS, b=.008, rot=(-s * .22, 0, 0))
    p.tube([(0, 2.28, 0), (.02, 2.45, 0), (.0, 2.62, 0), (0, 2.72, 0)], [.13, .15, .13, .02], 0x7A4E30, BOIS, 10)
    p.tube([(.12, 2.52, 0), (.28, 2.48, 0), (.34, 2.40, 0)], [.06, .04, .005], 0xE0A83A, UNI, 7)
    for s in (-1, 1):
        p.boule((.12, 2.56, s * .07), .028, 0xF2EAD8, UNI, 1, 0), p.boule((.142, 2.56, s * .073), .014, 0x20140F, UNI, 0, 0)
    for k in range(5):
        a = 2 * math.pi * k / 5
        p.rondin((math.cos(a) * .52, .1, math.sin(a) * .52), (math.cos(a) * .52, .62, math.sin(a) * .52), .016, BRUN), p.boule((math.cos(a) * .52, .67, math.sin(a) * .52), (.03, .05, .03), FEU, LUEUR, 1, .1)


# ── Défense ──
def pieu(p, x, z, h, r=.034, bas=-.10):
    d = (p.h.random() - .5) * .02
    p.tube([(x, bas, z), (x + d, h - .09, z), (x + d, h, z)], [r, r * .95, .004], [BRUN, 0x8A6238, 0x6B4A2E][p.h.randrange(3)], ECORCE, 7, irr=.08)
    p.tube([(x + d, h - .085, z), (x + d, h + .002, z)], [r * .93, .004], CLAIR, BOIS, 7)


@modele('palissade')
def palissade(p, n, actif):
    for k in range(19):
        pieu(p, 0, -.60 + k * .0667, .50 + .06 * p.h.random())
    for y in (.16, .36):
        p.rondin((.045, y, -.63), (.045, y, .63), .020, BRUN), p.rondin((-.045, y, -.63), (-.045, y, .63), .016, BRUN)
        for k in range(6):
            p.chevilles([(.045, y, -.5 + k * .2)], .028)
    for s in (-1, 0, 1):
        p.rondin((-.22, -.05, s * .42), (-.03, .36, s * .42), .020, SOMBRE)
        with p.place((.10, 0, s * .40 + .1)):
            p.rondin((.0, -.02, 0), (.20, .22, .03), .013, CLAIR, BOIS, 5, .002)
    for k in range(6):
        p.pierre((.07, .0, -.5 + k * .2), .05, GRIS2, 0)


@modele('tour')
def tour_(p, n, actif):
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.rondin((sx * .27, -.05, sz * .27), (sx * .19, 1.24, sz * .19), .030, SOMBRE)
    for y0, y1, a, b in ((.10, .48, .255, .235), (.50, .88, .235, .21)):
        for s in (-1, 1):
            p.rondin((-a, y0, s * a), (b, y1, s * b), .013, BRUN, n=5), p.rondin((a, y0, s * a), (-b, y1, s * b), .013, BRUN, n=5)
            p.rondin((s * a, y0, -a), (s * b, y1, b), .013, BRUN, n=5), p.rondin((s * a, y0, a), (s * b, y1, -b), .013, BRUN, n=5)
    planches(p, (0, .90, -.27), .56, .54, 7, CLAIR, .024, (math.pi / 2, 0, 0))
    for s in (-1, 1):
        planches(p, (0, .90, s * .27), .56, .17, 7, BRUN, .018), planches(p, (-.27 if s < 0 else .27, .90, 0), .54, .17, 7 if s < 0 else 3, BRUN, .018, (0, math.pi / 2, 0), .0 if s < 0 else .3)
        p.rondin((-.29, 1.08, s * .27), (.29, 1.08, s * .27), .014, CLAIR, BOIS, 5)
    p.chaume(.36, 1.18, 1.52, 3, 12, pointe=.0)
    echelle(p, (.42, -.05, 0), (.25, .92, 0), .13, 9)
    p.tube([(.22, 1.12, .24), (.30, 1.17, .30), (.35, 1.22, .33)], [.012, .020, .032], 0xD8CCAE, UNI, 7)
    bouclier(p, (0, .985, .29), (math.pi / 2, 0, 0), .07)


@modele('repere')
def repere(p, n, actif):
    for k in range(9):
        a = 2 * math.pi * k / 9
        p.pierre((math.cos(a) * .13, .02, math.sin(a) * .13), .085, [GRIS, 0xB2AA9C][k % 2], 0)
    p.rondin((0, -.1, 0), (0, 1.42, 0), .034, SOMBRE, r2=.024)
    p.toile((.02, .92, 0), (.66, 1.02, .10), (.62, 1.26, .08), (.02, 1.36, 0), TRIBU, TISSU, .05, 6, .004, 3, .03)
    for y in (.40, .48):
        p.tube([(0, y, 0), (0, y + .05, 0)], .042, [TRIBU, 0xE4D9BE][int(y > .44)], UNI, 8)
    p.crane((.04, .72, 0), .07, math.pi / 2)


def assises(p, x, z, y0, y1, h=.115, l=.21, c=(0xA8A196, 0x9A9388, 0xB4ACA0), saillie=.0):
    """Un mur appareillé : un noyau et des blocs en relief, pas partout."""
    p.boite((x * 2, y1 - y0, z * 2), (0, (y0 + y1) / 2, 0), 0x9E978C, PIERRE, nuance=0, e=1.8)
    y, r = y0, 0
    while y < y1 - .03:
        hh = min(h, y1 - y)
        for axe, a, b in ((0, x, z), (2, z, x)):
            for s in (-1, 1):
                u = -a - (l / 2 if r % 2 else 0)
                while u < a - .02:
                    u0, u1 = max(u, -a), min(u + l, a)
                    if p.h.random() < .62 and u1 - u0 > .03:
                        dim = (u1 - u0 - .012, hh - .012, .025)
                        q = ((u0 + u1) / 2, y + hh / 2, s * (b + .004))
                        p.boite(dim if axe == 0 else (.025, dim[1], dim[0]), q if axe == 0 else (q[2], q[1], q[0]), c[p.h.randrange(3)], PIERRE, e=1.8)
                    u += l
        y += hh
        r += 1


def creneaux(p, x, z, y, n, t=.11, autour=True):
    for k in range(n):
        u = -z + (k + .5) * 2 * z / n
        for s in (-1, 1):
            p.boite((.075, t * 1.3, 2 * z / n * .56), (s * (x - .03), y + t * .65, u), 0xACA498, PIERRE, b=.010)


@modele('mur')
def mur(p, n, actif):
    assises(p, .18, .65, -.30, .70)
    p.boite((.42, .05, 1.30), (0, .72, 0), 0xB4ACA0, PIERRE, b=.010)
    creneaux(p, .21, .65, .74, 5)


@modele('tourelle')
def tourelle(p, n, actif):
    N = 14
    p.tour([(.50, -.40), (.46, -.05), (.42, .10), (.405, .90), (.47, .98), (.48, 1.05), (0, 1.06)], 0xA39C91, PIERRE, N, e=1.8)
    for r in range(8):
        for k in range(N):
            if p.h.random() < .5:
                a = 2 * math.pi * (k + .5 * (r % 2)) / N
                p.boite((.165, .10, .03), (math.cos(a) * .408, .14 + r * .105, -math.sin(a) * .408), [0xA8A196, 0x9A9388, 0xB4ACA0][p.h.randrange(3)], PIERRE, rot=(0, a + math.pi / 2, 0))
    for k in range(9):
        a = 2 * math.pi * k / 9
        p.boite((.17, .17, .075), (math.cos(a) * .445, 1.12, -math.sin(a) * .445), 0xACA498, PIERRE, b=.010, rot=(0, a + math.pi / 2, 0))
    for k in range(4):
        a = k * math.pi / 2
        p.boite((.03, .17, .014), (math.sin(a) * .414, .60, math.cos(a) * .414), 0x1E1815, UNI, rot=(0, a, 0))
    p.fanion((0, 1.05, 0), .62, .24, .14)


@modele('rempart')
def rempart(p, n, actif):
    """La porte de l'enceinte : deux tours carrées, un passage le long de x."""
    for s in (-1, 1):
        with p.place((0, 0, s * .46)):
            assises(p, .25, .19, -.10, 1.02)
            p.boite((.58, .05, .44), (0, 1.03, 0), 0xB4ACA0, PIERRE, b=.010)
            for sx in (-1, 0, 1):
                for sz in (-1, 1):
                    p.boite((.12, .13, .08), (sx * .22, 1.11, sz * .17), 0xACA498, PIERRE, b=.010)
            for sx in (-1, 1):
                p.boite((.012, .16, .035), (sx * .262, .66, 0), 0x1E1815, UNI)
                p.toile((sx * .28, .22, -.07), (sx * .28, .22, .07), (sx * .28, .50, .07), (sx * .28, .50, -.07), TRIBU, TISSU, .01, 2, .003, frange=.03)
    p.boite((.36, .26, .56), (0, .80, 0), 0x9E978C, PIERRE, nuance=0, e=1.8), p.boite((.40, .04, .56), (0, .945, 0), 0xB4ACA0, PIERRE, b=.01)
    creneaux(p, .20, .26, .96, 2)
    for k in range(7):
        a = math.pi * (k + .5) / 7
        for sx in (-1, 1):
            p.boite((.05, .12, .10), (sx * .185, .50 + math.sin(a) * .20, math.cos(a) * .255), 0xB4ACA0, PIERRE, b=.008, rot=(math.pi / 2 - a, 0, 0))
    p.boite((.05, .68, .52), (.0, .30, 0), 0x6B4428, BOIS, nuance=0)
    for sx in (-1, 1):
        planches(p, (sx * .03, -.04, 0), .52, .68, 6, BRUN, .02, (0, math.pi / 2, 0))
        for y in (.14, .46):
            p.boite((.014, .035, .50), (sx * .05, y, 0), 0x3A3532, UNI)


@modele('digue')
def digue(p, n, actif):
    """Une levée de terre et de pierres, le long de z ; l'eau est du côté +x."""
    for s in range(9):
        z0, z1 = -.92 + s * .207, -.92 + (s + 1) * .207
        a, b = [p.sommet(v) for v in ((-.36, 0, z0), (-.12, .34, z0), (.12, .34, z0), (.30, 0, z0))], [p.sommet(v) for v in ((-.36, 0, z1), (-.12, .34, z1), (.12, .34, z1), (.30, 0, z1))]
        for k, c in ((0, 0x52602F), (1, 0x5C6A35), (2, 0x7A6248)):
            p.face([a[k], b[k], b[k + 1], a[k + 1]], [(z0 * 3, k), (z1 * 3, k), (z1 * 3, k + 1), (z0 * 3, k + 1)], c, HERBE if k < 2 else TERRE, .06)
        for _ in range(3):
            f = p.h.random()
            p.pierre((.14 + .18 * f, .32 * (1 - f), z0 + p.h.random() * .2), .085, [GRIS, GRIS2, 0xA39B90][p.h.randrange(3)], 0)
    for z, sens in ((-.92, 1), (.943, -1)):
        i = [p.sommet(v) for v in ((-.36, 0, z), (-.12, .34, z), (.12, .34, z), (.30, 0, z))]
        p.face(i if sens > 0 else i[::-1], [(0, 0), (.6, .8), (1.2, .8), (1.8, 0)], 0x7A6248, TERRE)
    for k in range(10):
        z = -.88 + k * .196
        p.rondin((.40, -.05, z), (.38, .46 + .05 * p.h.random(), z), .030, SOMBRE)
        if k < 9:
            for y in (.14, .26):
                p.tube([(.40, y, z), (.385 + .04 * (1 if k % 2 else -1), y + .01, z + .1), (.40, y, z + .196)], .018, BRUN, OSIER, 5)


@modele('canal')
def canal(p, n, actif):
    p.boite((.98, .10, .98), (0, .02, 0), 0x7A6248, TERRE, nuance=0, e=2)
    for s in (-1, 1):
        for k in range(6):
            p.boite((.165, .16, .14), (-.425 + k * .17, .08, s * .44), [GRIS, 0xA39B90, 0xB4ACA0][k % 3], PIERRE, b=.014)
            if s < 0:
                p.boite((.14, .16, .165), (-.44, .08, -.36 + k * .145), [GRIS, 0xA39B90, 0xB4ACA0][k % 3], PIERRE, b=.014)
    p.boite((.88, .012, .76), (.06, .105, 0), 0x35707A, UNI, nuance=0)
    for s in (-1, 1):
        p.boite((.07, .60, .07), (.38, .34, s * .27), SOMBRE, BOIS, b=.010)
    p.boite((.09, .07, .70), (.38, .64, 0), BRUN, BOIS, b=.010)
    with p.place((.38, .20, 0), (0, math.pi / 2, 0)):
        planches(p, (0, 0, 0), .46, .30, 5, CLAIR, .03)
    p.rondin((.38, .45, 0), (.38, .82, 0), .018, BRUN, BOIS), p.rondin((.38, .74, -.10), (.38, .74, .10), .012, CLAIR, BOIS, 5)


@modele('jauge')
def jauge(p, n, actif):
    for u, h in ((-.24, .80), (.02, 1.10), (.26, .70)):
        p.rondin((u, -.3, .1), (u, h, .1), .035, SOMBRE)
        for k in range(5):
            p.tube([(u, -.05 + k * .17, .1), (u, .02 + k * .17, .1)], .040, [0xC8402E, 0xEFE6D2][k % 2], UNI, 8)
    p.toile((.05, .86, .1), (.34, .90, .16), (.33, 1.03, .15), (.05, 1.08, .1), 0xC8402E, TISSU, .03, 4, .003)


# ── Chantier, camp, repaires ──
@modele('chantier')
def chantier(p, n, actif):
    sol(p, .52, .52, 0x8E6E4C, .012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.rondin((sx * .40, 0, sz * .40), (sx * .40, .56 if sz < 0 else .42, sz * .40), .022, BRUN)
    for q, r in (((-.44, .40, -.40), (.44, .40, -.40)), ((-.40, .26, -.44), (-.40, .26, .44)), ((.40, .10, -.40), (.40, .50, .10))):
        p.rondin(q, r, .016, CLAIR, BOIS, 5)
    for k in range(4):
        p.boite((.72, .02, .10), (.0, .42 + .003 * k, -.37 + k * .105), CLAIR, BOIS, nuance=.25) if k < 2 else None
    p.tas((-.05, 0, .16), 6, .44, .035, .2)
    for q in ((.24, .045, -.12), (.32, .045, .0), (.27, .125, -.06)):
        p.boite((.13, .085, .10), q, GRIS, PIERRE, b=.012, rot=(0, p.h.random(), 0))
    echelle(p, (-.18, 0, -.18), (-.14, .46, -.34), .10, 5)
    p.corde((-.40, .42, .40), (.40, .42, .40), .005, .06)


@modele('tente')
def tente(p, n, actif):
    """Un tipi : les perches, les peaux cousues, l'entrée ouverte vers +x, une bande aux couleurs de la tribu."""
    N, r, h = 14, .27, .56
    ouv = 2
    lig = 5

    def pt(k, j):
        a = 2 * math.pi * (k - .5) / N
        f = j / lig
        creux = .010 * (k % 2) * (1 - f)
        rr = r * (1 - f) + .030 * f - creux + .006 * math.sin(j * 2.2)
        return Vector((math.cos(a) * rr, h * f + .004, -math.sin(a) * rr))
    for s in (1, -1):
        for k in range(N):
            for j in range(lig):
                if k in (0,) and j < 3:
                    continue
                a = [pt(k, j), pt(k + 1, j), pt(k + 1, j + 1), pt(k, j + 1)]
                if s < 0:
                    a = [v * .97 for v in a][::-1]
                c = TRIBU if j == 1 else [PEAU_TENTE, 0xCF8840, 0xDFA05A][(k // 2) % 3]
                uv = [(k * .4, j * .35), (k * .4 + .4, j * .35), (k * .4 + .4, j * .35 + .35), (k * .4, j * .35 + .35)]
                p.face([p.sommet(v) for v in a], uv if s > 0 else uv[::-1], c if s > 0 else 0x5E3E26, CUIR, .06)
    for k in range(7):
        a = 2 * math.pi * (k + .25) / 7
        p.tube([(math.cos(a) * .285, 0, math.sin(a) * .285), (0, h + .03, 0), (-math.cos(a) * .055, h + .13 + .03 * (k % 3), -math.sin(a) * .055)], [.010, .009, .005], SOMBRE, BOIS, 5)
    p.tube([(0, h - .02, 0), (0, h + .02, 0)], .036, CORDE, UNI, 8)
    for s in (-1, 1):  # les pans relevés de l'entrée
        p.toile((.262, .005, s * .05), (.300, .005, s * .135), (.165, .30, s * .085), (.128, .33, s * .02), 0xE8B878, CUIR, .0, 3, .004)
    for k in range(10):
        a = 2 * math.pi * (k + .8) / 10
        if math.cos(a) < .9:
            p.pierre((math.cos(a) * .29, .008, math.sin(a) * .29), .025, GRIS, 0)
    p.boite((.13, .008, .12), (.13, .008, 0), 0x8A5E3C, FOURRURE)


@modele('feu')
def feu(p, n, actif):
    p.feu((0, 0, 0), .16)
    for k in range(3):
        a = k * 2.094 + .4
        p.rondin((math.cos(a) * .20, 0, math.sin(a) * .20), (0, .33, 0), .010, BRUN, n=5)
    p.corde((0, .32, 0), (0, .22, 0), .004, 0, 2)
    with p.place((0, .15, 0)):
        p.tour([(.02, 0), (.055, .025), (.06, .055), (.045, .08), (.05, .085), (.035, .08)], 0x3A322E, UNI, 10)
    for a, l in ((.9, .26), (3.0, .28), (5.0, .24)):  # des rondins pour s'asseoir
        c, s = math.cos(a), math.sin(a)
        p.rondin((c * .36 - s * l / 2, .035, s * .36 + c * l / 2), (c * .36 + s * l / 2, .035, s * .36 - c * l / 2), .038, BRUN)


def tente_sombre(p, pos, rot, t=1.0):
    with p.place(pos, (0, rot, 0), t):
        for s in (-1, 1):
            p.rondin((-.24, 0, s * .19), (-.24, .38, 0), .013, SOMBRE), p.rondin((.24, 0, s * .19), (.24, .38, 0), .013, SOMBRE)
            p.toile((-.27 * s, .01, s * .21), (.27 * s, .01, s * .21), (.25 * s, .36, 0), (-.25 * s, .36, 0), [0x5B4A3C, 0x6B5644][s > 0], CUIR, .03, 4, frange=.02)
        p.rondin((-.28, .37, 0), (.28, .37, 0), .012, SOMBRE)


def rang_de_pieux(p, r, n, h, ouv=.35, pierre=False):
    for k in range(n):
        a = 2 * math.pi * k / n
        if abs(((a + math.pi) % (2 * math.pi)) - math.pi) < ouv:
            continue
        pieu(p, math.cos(a) * r, -math.sin(a) * r, h * (.9 + .2 * p.h.random()), .05, -.2)
        if pierre:
            p.pierre((math.cos(a) * r * 1.03, .02, -math.sin(a) * r * 1.03), (.14, .16, .12), [GRIS, GRIS2][k % 2], 0)


@modele('repaire', 'repaire2', 'repaire3')
def repaire(p, n, actif):
    sol(p, .80 + .22 * n, .80 + .22 * n, 0x6E5540, .015, 24)
    p.feu((0, .01, 0), .14)
    tente_sombre(p, (-.50, .01, -.38), .6, 1.15), tente_sombre(p, (-.35, .01, .60), -.5, 1.0)
    if n > 1:
        tente_sombre(p, (.35, .01, -.75), 1.9, 1.05)
    rang_de_pieux(p, 1.22, 40, .62, pierre=n == 3) if n > 1 else None
    if n == 1:
        for k in range(7):
            a = 2.0 + k * .32
            p.rondin((math.cos(a) * .85, 0, math.sin(a) * .85), (math.cos(a) * 1.02, .30, math.sin(a) * 1.02), .018, CLAIR, BOIS, 5, .003)
    if n == 3:
        with p.place((-.72, 0, .10), t=1.05):
            tour_(p, 1, False)
            p.rondin((0, 1.45, 0), (0, 1.85, 0), .014, SOMBRE), p.toile((.01, 1.62, 0), (.30, 1.64, .05), (.28, 1.82, .04), (.01, 1.83, 0), 0x1E1A1A, TISSU, .03, 4, .003, 3, .03)
    p.rondin((.62, 0, .52), (.62, .62, .52), .020, SOMBRE), p.crane((.63, .60, .52), .10, math.pi / 2)
    p.boite((.18, .12, .13), (.30, .07, .46), BRUN, BOIS, b=.01), p.boite((.14, .11, .12), (.46, .07, .36), 0x6B4A2E, BOIS, b=.01), p.panier((.18, .01, .60), .06, .08, 0xD9A93A)


@modele('poste')
def poste(p, n, actif):
    sol(p, .95, .95, 0x8E6E4C, .015, 24)
    rang_de_pieux(p, 1.0, 34, .46, 1.0)
    with p.place((-.38, 0, -.30), t=1.05):
        tour_(p, 1, False)
        p.fanion((0, 1.42, 0), .45, .26, .16)
    with p.place((.30, .0, -.45), (0, -1.2, 0), 1.25):
        tente(p, 1, False)
    p.feu((.25, .01, .28), .12), p.tas((-.35, 0, .55), 6, .36, .03, .4)


@modele('hameau')
def hameau(p, n, actif):
    sol(p, .98, .98, 0x8E6E4C, .02, 26)
    for q, r, t in (((-.42, 0, -.36), 2.4, .86), ((.45, 0, -.34), -2.2, .80), ((-.02, 0, .46), -1.2, .92)):
        with p.place(q, (0, r, 0), t):
            p.tour([(.38, 0), (.36, .28)], TORCHIS, TERRE, 16, .015), porte(p, (.375, 0, 0), math.pi / 2, .17, .27)
            for k in range(12):
                a = 2 * math.pi * (k + .5) / 12
                p.rondin((math.cos(a) * .375, 0, -math.sin(a) * .375), (math.cos(a) * .365, .30, -math.sin(a) * .365), .014, SOMBRE, n=5)
            p.chaume(.44, .25, .78, 4, 13), p.tube([(0, .72, 0), (0, .82, 0)], [.05, .045], PAILLE2, CHAUME, 7, PAILLE)
    p.fanion((.10, 0, -.08), 1.15, .24, .15), p.feu((.18, .02, .04), .10)
    for k in range(9):
        a = 2.75 + k * .09
        pieu(p, math.cos(a) * .92, math.sin(a) * .92, .26, .022, -.02)
    p.panier((.52, .02, .34), .06, .07), p.pot((.62, .02, .24), .05, .11), p.tas((.60, 0, .54), 6, .28, .026, .8)


@modele('braises')
def braises(p, n, actif):
    sol(p, .68, .68, 0x2A2420, .015, 18, .2)
    for a, b in (((-.5, .05, -.2), (.42, .34, .1)), ((-.2, .03, .45), (.25, .42, -.3)), ((.5, .04, .35), (-.3, .22, -.42)), ((-.45, .04, .3), (.1, .1, .35))):
        p.rondin(a, b, .038, 0x241C18, bouts=0x15100D)
    for _ in range(9):
        a, r = p.h.random() * 6.28, p.h.random() * .42
        p.boule((math.cos(a) * r, .035, math.sin(a) * r), .04, [0xFF7A22, 0xFFB040, 0xC8401E][p.h.randrange(3)], LUEUR, 1, .2)


@modele('volcan')
def volcan(p, n, actif):
    prof = [(2.62, -.25), (2.30, .12), (1.85, .55), (1.40, 1.10), (1.00, 1.75), (.72, 2.35), (.62, 2.66), (.50, 2.60), (.42, 2.38)]
    N = 26
    an = []
    for r, y in prof:
        an.append([])
        for k in range(N):
            a = 2 * math.pi * k / N
            g = 1 + .10 * math.sin(a * 5 + y) + .05 * math.sin(a * 11 + y * 3) + (p.h.random() - .5) * .05
            an[-1].append(p.sommet((math.cos(a) * r * g, y + (p.h.random() - .5) * .08, -math.sin(a) * r * g)))
    C = [0x6E6A50, 0x6B5E50, 0x5E5048, 0x524640, 0x463C38, 0x3E3432, 0x3A2E2C, 0x5A2A1C]
    for i in range(len(prof) - 1):
        for k in range(N):
            q = (k + 1) % N
            ids = [an[i][k], an[i][q], an[i + 1][q], an[i + 1][k]]
            p.face(ids, [(p.s[j].x * 1.2 + p.s[j].z * .8, p.s[j].y * 1.2) for j in ids], C[i], PIERRE, .12)
    for a0 in (.5, 2.6, 4.6):
        p.tube([(math.cos(a0 + .12 * math.sin(j)) * (r + .02), y + .03, -math.sin(a0 + .12 * math.sin(j)) * (r + .02)) for j, (r, y) in enumerate(prof[6:1:-1])], [.05, .07, .09, .08, .04], 0xFF6A1E, LUEUR, 6)
    for _ in range(16):
        a, r = p.h.random() * 6.28, 2.0 + p.h.random() * .6
        p.pierre((math.cos(a) * r, .15, math.sin(a) * r), .16, 0x4A403C, 0)


@modele('cratere')
def cratere(p, n, actif):
    p.tour([(.56, 2.44), (0, 2.445)], 0xFF6A1E, LUEUR, 14)
    for k in range(7):
        a = k * .9
        p.boule((math.cos(a) * .3, 2.45, math.sin(a) * .3), (.10, .05, .10), 0xFFB040, LUEUR, 1, .2)


@modele('buisson_guet')
def buisson_guet(p, n, actif):
    for q, t in (((.16, .10, .05), .17), ((.20, .09, -.16), .15), ((.10, .08, .24), .13)):
        p.boule(q, (t, t * .85, t), 0x4F7A38, FEUILLE, 2, .18)


@modele('traineau')
def traineau(p, n, actif):
    """Le travois de la caravane."""
    for s in (-1, 1):
        p.rondin((-.52, .02, s * .20), (.36, .34, s * .06), .014, BRUN)
    for u in (-.30, -.14):
        p.rondin((u, .10 + (u + .30) * .36, -.18), (u, .10 + (u + .30) * .36, .18), .012, CLAIR, BOIS, 5)
    for q, t, c in (((-.26, .20, .0), (.17, .085, .14), 0xE8DDC4), ((-.12, .27, .02), (.11, .07, .11), TRIBU), ((-.34, .27, -.03), (.09, .06, .09), 0xB98A4E)):
        p.boule(q, t, c, TISSU, 1, .08)
    p.corde((-.40, .20, .16), (-.02, .30, -.10), .007, -.06), p.pot((-.40, .16, .10), .04, .09)


@modele('mouton', 'chevre', 'vache')
def bete_(p, n, actif):
    bete(p, (0, 0, 0), 0, ['mouton', 'chevre', 'vache'][n - 1], 1.0 if n < 3 else 1.45)


@modele('decombres')
def decombres(p, n, actif):
    """Posés autour d'un bâtiment pillé ou brûlé ; la suie et les trous du toit viennent du nuanceur."""
    for k in range(6):
        a = 2 * math.pi * k / 6 + p.h.random() * .6
        q = Vector((math.cos(a) * .52, .03, math.sin(a) * .52))
        p.rondin(q, (q.x * .4 + (p.h.random() - .5) * .3, .08 + p.h.random() * .34, q.z * .4), .026, 0x241C18, bouts=0x15100D)
    for _ in range(12):
        a, r = p.h.random() * 6.28, .45 + p.h.random() * .2
        p.pierre((math.cos(a) * r, .015, math.sin(a) * r), .045, 0x4A4440, 0)


def construire(nom):
    fn, n, o = M[nom]
    p = Piece(sum(ord(c) * (i + 3) for i, c in enumerate(nom)) % 9973)
    fn(p, n, nom.endswith('Actif'))
    return p


def produire(chemin, seulement=None):
    vider()
    total = {}
    for nom in seulement or M:
        p = construire(nom)
        objet(nom, p, portee=.5)
        total[nom] = triangles(p)
    exporter(chemin)
    return total


if __name__ == '__main__':
    import sys
    t = produire(sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else None)
    print(t, sum(t.values()))
