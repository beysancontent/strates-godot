"""gens.py — Les gens de la tribu : un seul squelette, une tenue par métier, et leurs gestes. Tout est en mètres ; Godot les met à l'échelle."""
import math

from base import *

PEAU, PEAU2, CHEVEUX, ROUX, BLANCS = 0xC98F66, 0xB87C54, 0x3B261A, 0x7A4424, 0xD8D2C6
PANTALON, BOTTES, FOUR = 0x6E5138, 0x54392A, 0x8F7050

OS = {  # nom : (parent, base, bout)
    'racine': (None, (0, 0.80, 0), (0, 0.92, 0)),
    'torse': ('racine', (0, 0.92, 0), (0, 1.24, 0)),
    'tete': ('torse', (0, 1.26, 0.0), (0, 1.62, 0)),
    'bras_d': ('torse', (-0.19, 1.19, 0), (-0.255, 0.95, 0)), 'avant_d': ('bras_d', (-0.255, 0.95, 0), (-0.285, 0.70, 0.02)),
    'bras_g': ('torse', (0.19, 1.19, 0), (0.255, 0.95, 0)), 'avant_g': ('bras_g', (0.255, 0.95, 0), (0.285, 0.70, 0.02)),
    'cuisse_d': ('racine', (-0.095, 0.80, 0), (-0.105, 0.43, 0.01)), 'jambe_d': ('cuisse_d', (-0.105, 0.43, 0.01), (-0.105, 0.05, 0)),
    'cuisse_g': ('racine', (0.095, 0.80, 0), (0.105, 0.43, 0.01)), 'jambe_g': ('cuisse_g', (0.105, 0.43, 0.01), (0.105, 0.05, 0)),
}


def grille(p, rayon, hauts, angles, garder, c, m, os, n=16, e=3.0):
    """Une coque : `rayon(a, y)` → (r, décalage en z). `garder(a, y)` : quelles faces existent. a = 0 devant."""
    p.os = os
    g = []
    a0, a1 = angles
    for y in hauts:
        g.append([])
        for k in range(n + 1):
            a = a0 + (a1 - a0) * k / n
            rx, rz, dz = rayon(a, y)
            g[-1].append(p.sommet((math.sin(a) * rx, y, math.cos(a) * rz + dz)))
    for j in range(len(hauts) - 1):
        for k in range(n):
            a, y = a0 + (a1 - a0) * (k + 0.5) / n, (hauts[j] + hauts[j + 1]) / 2
            if garder(a, y):
                p.face([g[j][k], g[j][k + 1], g[j + 1][k + 1], g[j + 1][k]], [(k / n * e, hauts[j] * e), ((k + 1) / n * e, hauts[j] * e), ((k + 1) / n * e, hauts[j + 1] * e), (k / n * e, hauts[j + 1] * e)], c, m, 0.08)
    p.os = None


TETE = [(1.262, .052, .055, .005), (1.285, .085, .085, .022), (1.325, .122, .128, .022), (1.375, .142, .148, .012), (1.44, .152, .158, .004), (1.505, .148, .155, 0), (1.56, .122, .13, -.004), (1.60, .075, .082, -.006), (1.617, .012, .012, -.006)]


def tete_a(y, plus=0.0):
    for (y0, *a), (y1, *b) in zip(TETE, TETE[1:]):
        if y <= y1:
            t = max(0, min(1, (y - y0) / (y1 - y0)))
            rx, rz, dz = (q + (r - q) * t for q, r in zip(a, b))
            return rx + plus, rz + plus, dz
    return TETE[-1][1] + plus, TETE[-1][2] + plus, TETE[-1][3]


def perso(graine=1, femme=False, enfant=False, ancien=False, barbe=False, cheveux=CHEVEUX, peau=PEAU, habit=TRIBU, robe=False, cape=None, capuche=None, casque=False, outil=None, bouclier=False, hotte=False, armure=False, peint=False):
    p = Piece(graine)
    gt = 1.28 if enfant else 1.0  # un enfant a la tête plus grosse
    T = {'tete': 1.0}

    # ── Jambes ──
    for s, k in ((-1, 'd'), (1, 'g')):
        C, J, R = f'cuisse_{k}', f'jambe_{k}', 'racine'
        p.tube([(s * .085, .84, 0), (s * .095, .74, 0), (s * .10, .58, .005), (s * .105, .46, .01), (s * .105, .40, .01), (s * .105, .30, 0)], [(.085, .085), (.092, .088), (.082, .075), (.066, .062), (.063, .06), (.062, .058)], PANTALON, CUIR, 8,
               os=[{R: .7, C: .3}, {R: .25, C: .75}, {C: 1}, {C: .7, J: .3}, {C: .3, J: .7}, {J: 1}])
        p.tube([(s * .105, .33, 0), (s * .105, .30, 0), (s * .105, .19, -.004), (s * .105, .09, 0), (s * .105, .03, .008)], [(.066, .066), (.076, .074), (.066, .062), (.056, .054), (.062, .056)], BOTTES, CUIR, 8, os=[{J: 1}] * 5)
        p.os = {J: 1}
        p.boule((s * .11, .036, .05), (.054, .038, .105), BOTTES, CUIR, 1, .04)
        p.boule((s * .105, .315, 0), (.082, .03, .08), FOUR, FOURRURE, 1, .2)
        for y in (.24, .16):
            p.tube([(s * .105 + math.cos(a) * .068, y + .02 * math.sin(a * 2), math.sin(a) * .07) for a in [i * math.pi / 4 for i in range(9)]], .007, CORDE, UNI, 4)
        p.os = None

    # ── La tunique : elle suit les cuisses en bas, le torse en haut ──
    bas = .13 if robe else .50 if femme else .56

    def suit(q):
        if q.y > 1.0:
            return {'torse': 1.0}
        if q.y > .84:
            t = (q.y - .84) / .16
            return {'torse': t, 'racine': 1 - t}
        t = min(1, (.84 - q.y) / .24) * (.55 if robe else .72)
        d = max(0, min(1, .5 - q.x / .16))
        return {'racine': 1 - t, 'cuisse_d': t * d, 'cuisse_g': t * (1 - d)}
    f = 1.12 if femme else 1.0
    ourlet = (.26 if robe else .235) * f
    anneaux = [(bas, ourlet * .86, ourlet), (bas + .035, ourlet * .84, ourlet * .98)] + ([(.4, .205, .235)] if robe else []) + [(.70, .165 * f, .195 * f), (.87, .125, .158 if not femme else .148), (.97, .132, .168), (1.09, .142 if not femme else .15, .195 if not femme else .18), (1.18, .122, .19 if not femme else .172), (1.235, .092, .125), (1.27, .062, .068)]
    p.os = suit
    teintes = habit if habit != TRIBU else TRIBU
    avant = None
    n = 14
    lignes = []
    for y, rz, rx in anneaux:
        lignes.append([p.sommet((math.sin(2 * math.pi * k / n) * rx, y + (p.h.random() * .02 if y == bas else 0), math.cos(2 * math.pi * k / n) * rz)) for k in range(n)])
    for j in range(len(lignes) - 1):
        for k in range(n):
            q = (k + 1) % n
            u0, u1, h0, h1 = k / n * 3.2, (k + 1) / n * 3.2, anneaux[j][0] * 3, anneaux[j + 1][0] * 3
            p.face([lignes[j][k], lignes[j][q], lignes[j + 1][q], lignes[j + 1][k]], [(u0, h0), (u1, h0), (u1, h1), (u0, h1)], 0xE4CFA0 if j == 0 else teintes, TISSU, .04)
    p.tube([(0, .845, 0), (0, .862, 0), (0, .895, 0), (0, .91, 0)], [(.128, .160), (.146, .178), (.146, .176), (.13, .16)], 0x4A3020, CUIR, 14)
    p.boite((.05, .05, .02), (0, .878, .147), 0xD0A95A, UNI, b=.006)
    p.boule((-.15, .80, .07), (.045, .055, .035), 0x7D5836, CUIR, 1, .05)
    p.os = {'torse': 1}
    if armure:
        p.tube([(0, .93, 0), (0, 1.0, 0), (0, 1.1, 0), (0, 1.19, 0), (0, 1.235, 0)], [(.145, .178), (.152, .188), (.162, .208), (.142, .205), (.105, .14)], 0x5B4130, CUIR, 14)
        for y in (.98, 1.05, 1.12):
            for k in range(9):
                a = (k / 8 - .5) * 2.5
                p.boule((math.sin(a) * .205, y, math.cos(a) * .16), (.013, .013, .008), 0xBFB6A2, UNI, 0, 0)
        for s in (-1, 1):
            p.boule((s * .205, 1.2, 0), (.085, .055, .085), 0x6B4C36, CUIR, 1, .06)
    # Un collet de fourrure, un collier d'os.
    if not robe:
        for k in range(11):
            a = 2 * math.pi * k / 11
            p.boule((math.sin(a) * .115, 1.228 - .02 * math.cos(a), math.cos(a) * .095), (.05, .034, .045), FOUR, FOURRURE, 1, .25, nuance=.2)
    if femme or ancien:
        for k in range(9):
            a = (k / 8 - .5) * 2.2
            p.boule((math.sin(a) * .115, 1.17 - .055 * math.cos(a), math.cos(a) * .05 + .10), .013, [0xF0E6CC, 0xC8502E, 0x3F7E8C][k % 3], UNI, 0, 0)
    p.os = None

    # ── Bras : manche de la tribu, avant-bras nu, bracelet, main ──
    for s, k in ((-1, 'd'), (1, 'g')):
        B, A = f'bras_{k}', f'avant_{k}'
        p.tube([(s * .135, 1.2, 0), (s * .185, 1.195, 0), (s * .215, 1.12, 0), (s * .238, 1.03, 0), (s * .25, .975, 0)], [(.05, .05), (.068, .068), (.064, .062), (.060, .058), (.066, .064)], teintes, TISSU, 8, os=[{'torse': 1}, {'torse': .5, B: .5}, {B: 1}, {B: 1}, {B: .8, A: .2}])
        p.tube([(s * .24, 1.02, 0), (s * .253, .96, 0), (s * .262, .90, .005), (s * .276, .80, .012), (s * .284, .725, .018)], [.046, .046, .047, .04, .034], peau, UNI, 7, os=[{B: 1}, {B: .55, A: .45}, {A: 1}, {A: 1}, {A: 1}])
        p.os = {A: 1}
        p.tube([(s * .277, .79, .012), (s * .281, .755, .014)], [.046, .042], 0x6A4830, CUIR, 7)
        p.boule((s * .288, .675, .022), (.036, .052, .044), peau, UNI, 1, .03)
        p.boule((s * .272, .685, .058), (.015, .028, .016), peau, UNI, 0, 0)
        p.os = None

    # ── La tête ──
    with p.place((0, 1.26 * (1 - gt), 0), t=gt):
        p.tube([(0, 1.215, -.008), (0, 1.29, .004)], [.055, .052], peau, UNI, 8, os=[{'torse': .5, 'tete': .5}, T])
        p.tube([(0, y, dz) for y, _, _, dz in TETE], [(rz, rx) for _, rx, rz, _ in TETE], peau, UNI, 14, nuance=.02, os=[T] * len(TETE))
        p.os = T
        p.tube([(0, 1.455, .150), (0, 1.415, .176), (0, 1.392, .160)], [(.010, .014), (.021, .023), (.012, .02)], peau, UNI, 6, peau)
        for s in (-1, 1):
            p.boule((s * .152, 1.425, -.005), (.018, .036, .026), peau, UNI, 1, 0)
            p.boule((s * .056, 1.447, .1445), (.0215, .026, .012), 0xF6EFE2, UNI, 1, 0, nuance=0)
            p.boule((s * .054, 1.446, .1525), (.0135, .0185, .0085), 0x2B1B14, UNI, 1, 0, nuance=0)
            p.boite((.052, .013, .014), (s * .057, 1.487 if femme else 1.482, .150), BLANCS if ancien else cheveux, UNI, rot=(0, s * .3, s * (-.12 if femme else .1)))
            if peint:
                for d in (0, .022):
                    p.boite((.05, .009, .006), (s * .085, 1.40 - d, .131), 0xB4362A, UNI, rot=(0, s * .62, 0))
        p.boite((.044, .010, .008), (0, 1.352, .149), 0x8A4636, UNI)
        poil = BLANCS if ancien else cheveux

        def cache_front(a, y):  # la chevelure s'ouvre sur le visage
            devant = abs(((a + math.pi) % (2 * math.pi)) - math.pi)
            return y > 1.525 - .02 * math.cos(a * 5) or devant > (1.05 if y > 1.42 else 1.55)
        if not capuche:
            hauts = [1.30, 1.335, 1.38, 1.43, 1.48, 1.53, 1.575, 1.612, 1.632]
            grille(p, lambda a, y: tuple(q + b for q, b in zip(tete_a(min(y - .012, 1.612), .018 + .008 * math.sin(a * 7 + y * 20)), (0, 0, -.004))), hauts, (0, 2 * math.pi), cache_front, poil, FOURRURE, T, 18, 4)
        p.os = T
        if femme and not capuche:
            for s in (-1, 1):
                pts = [(s * .135, 1.38, .02), (s * .15, 1.30, .05), (s * .145, 1.21, .085), (s * .135, 1.12, .10), (s * .13, 1.05, .10)]
                p.tube(pts, [.034, .038, .034, .028, .018], poil, FOURRURE, 7)
                p.tube([(s * .133, 1.09, .10), (s * .132, 1.07, .10)], .029, TRIBU, TISSU, 6)
            p.tube([(math.sin(a) * .172, 1.515 + .006 * math.cos(a), math.cos(a) * .178 - .002) for a in [k * math.pi / 8 for k in range(17)]], .011, TRIBU, TISSU, 5)
        elif not enfant and not capuche and not casque:
            p.boule((0, 1.56, -.155), (.05, .055, .05), poil, FOURRURE, 1, .15)  # le chignon
            p.tube([(math.sin(a) * .172, 1.508, math.cos(a) * .178 - .002) for a in [k * math.pi / 8 for k in range(17)]], .010, 0x5A3A26, CUIR, 5)
        if enfant:
            for k in range(5):
                a = k * 1.25
                p.tube([(math.sin(a) * .04, 1.6, math.cos(a) * .04 - .02), (math.sin(a) * .08, 1.655, math.cos(a) * .07 - .03)], [.03, .004], poil, FOURRURE, 5)
        if barbe or ancien:
            L = .17 if ancien else .06

            def menton(a, y):
                rx, rz, dz = tete_a(max(y, 1.30), .02)
                k = max(0, 1.30 - y) / L
                return rx * (1 - .55 * k), rz * (1 - .2 * k), dz + .012 + .03 * k
            grille(p, menton, [1.30 - L, 1.30 - L * .5, 1.30, 1.335, 1.375, 1.41], (-1.5, 1.5), lambda a, y: y < 1.375 and (y < 1.336 or abs(a) > .3) or abs(a) > 1.0, poil, FOURRURE, T, 12, 4)
            p.os = T
            for s in (-1, 1):
                p.tube([(0, 1.378, .165), (s * .035, 1.372, .160), (s * .07, 1.352, .140)], [.013, .014, .004], poil, FOURRURE, 5)
        if capuche:
            def ouvert(a, y):
                d = abs(((a + math.pi) % (2 * math.pi)) - math.pi)
                return y > 1.535 or d > .85
            grille(p, lambda a, y: tuple(q + b for q, b in zip(tete_a(min(max(y - .02, 1.33), 1.612), .035 + (.02 if y < 1.33 else 0)), (0, 0, -.008))), [1.22, 1.28, 1.33, 1.39, 1.45, 1.51, 1.56, 1.61, 1.645], (0, 2 * math.pi), ouvert, capuche, FOURRURE, T, 18, 4)
            p.os = T
            for s in (-1, 1):
                p.tube([(s * .08, 1.60, .0), (s * .10, 1.675, -.01), (s * .105, 1.70, -.01)], [(.02, .042), (.014, .026), .004], capuche, FOURRURE, 6)
        if casque:
            p.tube([(0, 1.49, 0), (0, 1.53, 0), (0, 1.60, 0), (0, 1.645, 0), (0, 1.66, 0)], [(.178, .172), (.172, .166), (.125, .12), (.06, .06), .01], 0x6B4C36, CUIR, 12)
            p.tube([(math.sin(a) * .176, 1.50, math.cos(a) * .182) for a in [k * math.pi / 8 for k in range(17)]], .017, 0xC2A05A, UNI, 5)
            p.boule((0, 1.68, 0), (.035, .05, .035), TRIBU, FOURRURE, 1, .15)
            for k in range(9):
                a = 2 * math.pi * k / 9
                p.boule((math.sin(a) * .176, 1.485, math.cos(a) * .182), (.035, .026, .035), FOUR, FOURRURE, 1, .2)
    p.os = None

    if cape:
        def ray(a, y):
            k = (1.24 - y) / .74
            return .135 + .10 * min(1, k * 2.2) + .05 * k + .012 * math.sin(a * 6), .115 + .07 * k + .012 * math.sin(a * 6), -.012 - .03 * k
        grille(p, ray, [.50, .60, .72, .86, 1.0, 1.1, 1.18, 1.235], (1.05, 2 * math.pi - 1.05), lambda a, y: True, cape, FOURRURE, lambda q: {'torse': 1} if q.y > .95 else {'torse': .5 + .5 * max(0, (q.y - .6) / .35), 'racine': .5 - .5 * max(0, (q.y - .6) / .35)}, 14, 4)
    if hotte:
        p.os = {'torse': 1}
        with p.place((0, .87, -.24)):
            p.panier((0, 0, 0), .125, .30, 0xC23B2C)
        for s in (-1, 1):
            p.tube([(s * .08, 1.12, -.15), (s * .11, 1.24, -.03), (s * .12, 1.16, .13), (s * .13, 1.0, .10), (s * .10, .92, -.13)], .013, 0x5A3A26, CUIR, 5)
        p.os = None
    if bouclier:
        p.os = {'avant_g': 1}
        with p.place((.335, .83, .02), (0, 0, -math.pi / 2)):
            p.tour([(0, .045), (.05, .04), (.06, .025), (.20, .012), (.215, 0), (.2, -.015), (0, -.012)], TRIBU, CUIR, 14, couleurs=[0xC2A05A, 0xC2A05A, TRIBU, 0x4A3020, 0x4A3020, SOMBRE])
            for k in range(4):
                a = k * math.pi / 2 + .4
                p.boite((.13, .006, .02), (math.cos(a) * .12, .022, math.sin(a) * .12), 0xE9DDBE, UNI, rot=(0, -a, 0))
        p.os = None

    # ── L'outil, dans la main droite : couché vers l'avant quand le bras pend, debout quand l'avant-bras se lève. ──
    p.os = {'avant_d': 1}
    x, y, z = -.288, .675, .03
    if outil == 'lance':
        p.rondin((x, y, z - .62), (x, y, z + .88), .013, 0x8A6238, BOIS, 6)
        p.tube([(x, y, z + .84), (x, y, z + .92), (x, y, z + 1.06)], [(.012, .016), (.012, .042), .002], 0xA7B0B2, PIERRE, 6)
        p.tube([(x, y, z + .79), (x, y, z + .86)], .021, CORDE, UNI, 6)
        for k in range(3):
            p.boite((.006, .10, .03), (x + (k - 1) * .02, y - .06, z + .78), [TRIBU, 0xEDE3CC, TRIBU][k], TISSU, rot=(.2 * (k - 1), 0, 0))
    elif outil in ('hache', 'pic'):
        p.rondin((x, y, z - .16), (x, y + .01, z + .46), .017, 0x8A6238, BOIS, 6)
        if outil == 'hache':
            p.tube([(x, y + .07, z + .40), (x, y - .02, z + .40), (x, y - .10, z + .405), (x, y - .135, z + .41)], [(.03, .022), (.045, .026), (.075, .014), (.085, .002)], 0x9AA3A6, PIERRE, 8, 0x9AA3A6, haut=(0, 0, 1))
        else:
            p.tube([(x, y + .19, z + .36), (x, y + .08, z + .42), (x, y, z + .435), (x, y - .10, z + .41), (x, y - .20, z + .34)], [.004, .02, .028, .02, .004], 0xD8CCAE, UNI, 6)
        p.tube([(x, y, z + .36), (x, y, z + .45)], .026, CORDE, UNI, 6)
    elif outil == 'canne':
        p.tube([(x, y, z - .15), (x, y - .01, z + .5), (x, y - .07, z + 1.15), (x, y - .17, z + 1.62)], [.015, .013, .009, .004], 0xB98A4E, BOIS, 6)
        # Le fil pend droit quand l'avant-bras est levé de 72 degrés : on le couche d'autant ici.
        a = math.radians(72)
        d = Vector((0, -math.cos(a), -math.sin(a)))
        b = Vector((x, y - .17, z + 1.62))
        p.tube([b, b + d * 1.55], .0035, 0xF2EEE2, UNI, 3)
        p.boule(b + d * 1.55, .03, 0xD0442C, UNI, 1, 0)
    elif outil == 'baton':
        p.tube([(x, y, z - .66), (x + .01, y, z), (x - .01, y + .01, z + .6), (x, y, z + .74)], [.014, .017, .017, .024], 0x7A5735, BOIS, 6)
        p.boule((x, y, z + .76), .036, 0x3F7E8C, PIERRE, 1, .1)
    elif outil == 'torche':
        p.rondin((x, y, z - .1), (x, y, z + .42), .018, 0x6B4A2E, BOIS, 6)
        p.boule((x, y, z + .47), (.05, .05, .08), BRAISE, LUEUR, 1, .2)
    elif outil == 'massue':
        p.tube([(x, y, z - .12), (x, y, z + .2), (x, y, z + .42), (x, y, z + .5)], [.016, .02, .05, .03], 0x5D4229, BOIS, 7, SOMBRE)
        for k in range(6):
            a = k * 1.05
            p.tube([(x + math.cos(a) * .04, y + math.sin(a) * .04, z + .40), (x + math.cos(a) * .085, y + math.sin(a) * .085, z + .41)], [.011, .001], BLANC, UNI, 4)
    p.os = None
    return p


TENUES = {
    'chasseur': dict(graine=1, barbe=True, outil='lance', cape=0x6D5138),
    'cueilleuse': dict(graine=2, femme=True, cheveux=0x5A3520, hotte=True),
    'pecheur': dict(graine=3, outil='canne', cheveux=ROUX, peau=PEAU2),
    'bucheron': dict(graine=4, barbe=True, outil='hache', cheveux=ROUX),
    'carrier': dict(graine=5, outil='pic', peau=PEAU2),
    'garde': dict(graine=6, outil='lance', bouclier=True, armure=True, casque=True, barbe=True),
    'homme': dict(graine=7, barbe=True, cheveux=0x4A3324),
    'femme': dict(graine=8, femme=True, cheveux=CHEVEUX, peau=PEAU2),
    'enfant': dict(graine=9, enfant=True, cheveux=ROUX),
    'ancien': dict(graine=10, ancien=True, robe=True, outil='baton', cape=0xA8977C),
    'eclaireur': dict(graine=11, outil='lance', capuche=0x7E6A52, cape=0x7E6A52),
    'brigand': dict(graine=12, barbe=True, outil='massue', habit=0x4A3F3A, capuche=0x3A302C, cape=0x3A302C, peint=True),
}

# ── Les gestes : des angles en degrés (x, y, z) pour chaque os, à des moments de 0 à 1 ──
PRET = dict(bras_d=(-12, 0, -4), avant_d=(-82, 0, 0))  # l'outil debout


def marche(outil=False):
    k = []
    for t, s in ((0, 1), (.25, 0), (.5, -1), (.75, 0), (1, 1)):
        q = dict(cuisse_d=(-30 * s, 0, 0), cuisse_g=(30 * s, 0, 0), torse=(5, 7 * s, 0), tete=(-3, -6 * s, 0), bras_d=(26 * s, 0, -5), bras_g=(-26 * s, 0, 5), avant_d=(-22, 0, 0), avant_g=(-22, 0, 0))
        if s == 0:
            haut = 'g' if t == .25 else 'd'
            q['cuisse_' + haut] = (-14, 0, 0)
            q['jambe_' + haut] = (52, 0, 0)
            q['jambe_' + ('d' if haut == 'g' else 'g')] = (4, 0, 0)
            q['y'] = .02
        else:
            q['jambe_d'], q['jambe_g'] = ((4, 0, 0), (24, 0, 0)) if s > 0 else ((24, 0, 0), (4, 0, 0))
            q['y'] = -.035
        if outil:
            q['bras_d'], q['avant_d'] = (-14 + 5 * s, 0, -4), (-78, 0, 0)
        k.append((t, q))
    return k


def course():
    k = []
    for t, s in ((0, 1), (.25, 0), (.5, -1), (.75, 0), (1, 1)):
        q = dict(torse=(17, 10 * s, 0), tete=(-12, -9 * s, 0), cuisse_d=(-52 * s + 4, 0, 0), cuisse_g=(52 * s + 4, 0, 0), bras_d=(40 * s - 6, 0, -8), bras_g=(-46 * s - 6, 0, 8), avant_d=(-74, 0, 0), avant_g=(-82, 0, 0))
        if s == 0:
            haut, bas = ('g', 'd') if t == .25 else ('d', 'g')
            q['cuisse_' + haut], q['jambe_' + haut], q['cuisse_' + bas], q['jambe_' + bas] = (-30, 0, 0), (92, 0, 0), (-6, 0, 0), (14, 0, 0)
            q['y'] = -.03
        else:
            q['jambe_d'], q['jambe_g'] = ((22, 0, 0), (54, 0, 0)) if s > 0 else ((54, 0, 0), (22, 0, 0))
            q['y'] = .045
        k.append((t, q))
    return k


# En garde : jambes fléchies, un pied devant, l'arme prête et le bras gauche devant soi.
GARDE = dict(torse=(12, -20, 0), tete=(-6, 18, 0), bras_d=(-16, 0, -12), avant_d=(-72, 0, 0), bras_g=(-52, 0, -6), avant_g=(-68, 0, 0), cuisse_g=(-38, 0, 4), jambe_g=(46, 0, 0), cuisse_d=(16, 0, -6), jambe_d=(30, 0, 0), y=-.075)
MONTE = dict(torse=(-12, -30, 0), tete=(6, 24, 0), bras_d=(-158, 0, -8), avant_d=(-62, 0, 0), bras_g=(-60, 0, 0), avant_g=(-50, 0, 0), cuisse_g=(-30, 0, 4), jambe_g=(30, 0, 0), cuisse_d=(18, 0, -6), jambe_d=(26, 0, 0), y=-.04)
ABAT = dict(torse=(36, 26, 0), tete=(-20, -18, 0), bras_d=(-52, 0, 14), avant_d=(-8, 0, 0), bras_g=(14, 0, 14), avant_g=(-50, 0, 0), cuisse_g=(-58, 0, 4), jambe_g=(58, 0, 0), cuisse_d=(32, 0, -6), jambe_d=(18, 0, 0), y=-.13)
ARME = dict(torse=(6, -38, 0), tete=(0, 34, 0), bras_d=(48, 0, -10), avant_d=(-62, 0, 0), bras_g=(-62, 0, -4), avant_g=(-46, 0, 0), cuisse_g=(-26, 0, 4), jambe_g=(30, 0, 0), cuisse_d=(18, 0, -6), jambe_d=(34, 0, 0), y=-.06)
PIQUE = dict(torse=(24, 34, 0), tete=(-14, -26, 0), bras_d=(-46, 0, 8), avant_d=(-4, 0, 0), bras_g=(10, 0, 12), avant_g=(-58, 0, 0), cuisse_g=(-60, 0, 4), jambe_g=(58, 0, 0), cuisse_d=(36, 0, -6), jambe_d=(12, 0, 0), y=-.13)

GESTES = {
    # Ceux d'un combat. Une seule fois : frapper, piquer, parer, touche, tomber (voir UNE_FOIS dans outils/ranger.gd).
    'courir': (.62, course()),
    'en_garde': (1.1, [(0, GARDE), (.5, dict(GARDE, torse=(15, -16, 0), bras_d=(-24, 0, -12), y=-.105, cuisse_g=(-44, 0, 4), jambe_g=(56, 0, 0), jambe_d=(38, 0, 0))), (1, 0)]),
    'frapper': (.8, [(0, GARDE), (.34, MONTE), (.44, MONTE), (.56, ABAT), (.72, ABAT), (1, GARDE)]),
    'piquer': (.75, [(0, GARDE), (.32, ARME), (.42, ARME), (.54, PIQUE), (.70, PIQUE), (1, GARDE)]),
    'parer': (.6, [(0, GARDE), (.3, dict(GARDE, torse=(-10, 24, 0), tete=(10, -14, 0), bras_g=(-112, 0, -34), avant_g=(-74, 0, 0), bras_d=(10, 0, -16), cuisse_d=(28, 0, -6), y=-.12)), (.55, dict(GARDE, torse=(-13, 22, 0), tete=(12, -14, 0), bras_g=(-106, 0, -34), avant_g=(-80, 0, 0), bras_d=(12, 0, -16), cuisse_d=(30, 0, -6), y=-.13)), (1, GARDE)]),
    'touche': (.6, [(0, GARDE), (.22, dict(torse=(-28, 26, 8), tete=(-22, 10, 0), bras_d=(26, 0, -44), avant_d=(-30, 0, 0), bras_g=(20, 0, 48), avant_g=(-26, 0, 0), cuisse_g=(-34, 0, 4), jambe_g=(18, 0, 0), cuisse_d=(24, 0, -6), jambe_d=(40, 0, 0), y=-.06)), (.5, dict(torse=(26, 10, 0), tete=(14, 0, 0), bras_d=(-20, 0, -14), avant_d=(-50, 0, 0), bras_g=(-40, 0, -10), avant_g=(-96, 0, 0), cuisse_g=(-40, 0, 4), jambe_g=(56, 0, 0), cuisse_d=(10, 0, -6), jambe_d=(44, 0, 0), y=-.11)), (1, GARDE)]),
    'tomber': (1.15, [(0, GARDE), (.16, dict(torse=(-26, 24, 6), tete=(-24, 0, 0), bras_d=(20, 0, -54), avant_d=(-24, 0, 0), bras_g=(14, 0, 56), avant_g=(-20, 0, 0), cuisse_g=(-34, 0, 0), jambe_g=(20, 0, 0), cuisse_d=(12, 0, 0), jambe_d=(44, 0, 0), y=-.06)),
                      (.42, dict(racine=(-34, 0, 6), torse=(-10, 12, 0), tete=(-8, 0, 0), bras_d=(-30, 0, -70), avant_d=(-30, 0, 0), bras_g=(-40, 0, 64), avant_g=(-30, 0, 0), cuisse_g=(-52, 0, 4), jambe_g=(74, 0, 0), cuisse_d=(-38, 0, -4), jambe_d=(78, 0, 0), y=-.36)),
                      (.64, dict(racine=(-86, 0, 8), torse=(-2, 0, 0), tete=(4, 20, 0), bras_d=(-20, 0, -74), avant_d=(-24, 0, 0), bras_g=(-16, 0, 60), avant_g=(-46, 0, 0), cuisse_g=(-28, 0, 10), jambe_g=(48, 0, 0), cuisse_d=(-4, 0, -10), jambe_d=(10, 0, 0), y=-.67)),
                      (1, dict(racine=(-88, 0, 8), torse=(0, 0, 0), tete=(2, 34, 0), bras_d=(-4, 0, -70), avant_d=(-16, 0, 0), bras_g=(-6, 0, 54), avant_g=(-40, 0, 0), cuisse_g=(-20, 0, 10), jambe_g=(38, 0, 0), cuisse_d=(-2, 0, -10), jambe_d=(6, 0, 0), y=-.68))]),
    'menacer': (1.9, [(0, dict(GARDE, bras_d=(-120, 0, -16), avant_d=(-50, 0, 0))), (.22, dict(GARDE, torse=(-6, -8, 0), tete=(-16, 6, 0), bras_d=(-164, 0, -10), avant_d=(-22, 0, 0), bras_g=(-30, 0, 40), avant_g=(-70, 0, 0), y=-.03)), (.38, dict(GARDE, torse=(6, -4, 0), bras_d=(-138, 0, -14), avant_d=(-50, 0, 0), y=-.08)), (.55, dict(GARDE, torse=(-8, -6, 0), tete=(-18, -6, 0), bras_d=(-168, 0, -10), avant_d=(-18, 0, 0), bras_g=(-34, 0, 44), avant_g=(-66, 0, 0), y=-.02)), (1, 0)]),
    'victoire': (.95, [(0, dict(bras_d=(-140, 0, -14), avant_d=(-46, 0, 0), bras_g=(-136, 0, 16), avant_g=(-52, 0, 0), cuisse_d=(-20, 0, -4), jambe_d=(36, 0, 0), cuisse_g=(-20, 0, 4), jambe_g=(36, 0, 0), torse=(4, 0, 0), y=-.06)), (.42, dict(bras_d=(-172, 0, -10), avant_d=(-10, 0, 0), bras_g=(-168, 0, 16), avant_g=(-12, 0, 0), cuisse_d=(-4, 0, -6), jambe_d=(10, 0, 0), cuisse_g=(-4, 0, 6), jambe_g=(10, 0, 0), torse=(-9, 6, 0), tete=(-16, 0, 0), y=.10)), (1, 0)]),
    'repos': (3.2, [(0, dict(bras_d=(2, 0, -3), bras_g=(2, 0, 3), avant_d=(-14, 0, 0), avant_g=(-14, 0, 0))), (.5, dict(torse=(-2, 3, 0), tete=(2, 9, 0), bras_d=(4, 0, -6), bras_g=(4, 0, 6), avant_d=(-18, 0, 0), avant_g=(-18, 0, 0), y=-.006)), (1, 0)]),
    'marche': (.95, marche()),
    'marche_outil': (.95, marche(True)),
    'garde': (5.0, [(0, dict(PRET, bras_g=(-8, 0, 6), avant_g=(-55, 0, 0))), (.25, dict(PRET, torse=(0, 8, 0), tete=(0, 34, 0), bras_g=(-10, 0, 7), avant_g=(-58, 0, 0))), (.45, dict(PRET, torse=(-1, 6, 0), tete=(3, 30, 0), bras_g=(-8, 0, 6), avant_g=(-55, 0, 0), y=-.006)), (.7, dict(PRET, torse=(0, -8, 0), tete=(0, -34, 0), bras_g=(-10, 0, 7), avant_g=(-58, 0, 0))), (1, 0)]),
    'couper': (1.25, [(0, dict(torse=(-8, -14, 0), tete=(4, 10, 0), bras_d=(-150, 0, 12), avant_d=(-38, 0, 0), bras_g=(-146, 0, -26), avant_g=(-46, 0, 0), cuisse_d=(8, 0, 0), cuisse_g=(-16, 0, 0), jambe_g=(12, 0, 0))),
                      (.42, dict(torse=(-10, -16, 0), tete=(6, 12, 0), bras_d=(-162, 0, 12), avant_d=(-46, 0, 0), bras_g=(-156, 0, -26), avant_g=(-54, 0, 0), cuisse_d=(8, 0, 0), cuisse_g=(-16, 0, 0), jambe_g=(12, 0, 0))),
                      (.6, dict(torse=(34, 10, 0), tete=(-14, -6, 0), bras_d=(-62, 0, 14), avant_d=(-14, 0, 0), bras_g=(-60, 0, -30), avant_g=(-22, 0, 0), cuisse_d=(12, 0, 0), jambe_d=(14, 0, 0), cuisse_g=(-30, 0, 0), jambe_g=(30, 0, 0), y=-.05)),
                      (.72, dict(torse=(32, 9, 0), tete=(-14, -6, 0), bras_d=(-60, 0, 14), avant_d=(-16, 0, 0), bras_g=(-58, 0, -30), avant_g=(-24, 0, 0), cuisse_d=(12, 0, 0), jambe_d=(14, 0, 0), cuisse_g=(-30, 0, 0), jambe_g=(30, 0, 0), y=-.05)), (1, 0)]),
    'cueillir': (2.6, [(0, dict(torse=(46, 10, 0), tete=(-18, 0, 0), bras_d=(-70, 0, 0), avant_d=(-20, 0, 0), bras_g=(-40, 0, 0), avant_g=(-60, 0, 0), cuisse_d=(-42, 0, 0), jambe_d=(62, 0, 0), cuisse_g=(-30, 0, 0), jambe_g=(56, 0, 0), y=-.13)),
                       (.3, dict(torse=(52, -10, 0), tete=(-16, 0, 0), bras_d=(-38, 0, 0), avant_d=(-66, 0, 0), bras_g=(-82, 0, 0), avant_g=(-12, 0, 0), cuisse_d=(-44, 0, 0), jambe_d=(66, 0, 0), cuisse_g=(-32, 0, 0), jambe_g=(60, 0, 0), y=-.15)),
                       (.62, dict(torse=(18, 22, 0), tete=(-4, 20, 0), bras_d=(-60, 0, 10), avant_d=(-110, 0, 0), bras_g=(-30, 0, 0), avant_g=(-70, 0, 0), cuisse_d=(-26, 0, 0), jambe_d=(40, 0, 0), cuisse_g=(-20, 0, 0), jambe_g=(38, 0, 0), y=-.07)), (1, 0)]),
    'pecher': (4.5, [(0, dict(torse=(4, 0, 0), tete=(10, 0, 0), bras_d=(-26, 0, 4), avant_d=(-46, 0, 0), bras_g=(-34, 0, -26), avant_g=(-62, 0, 0))), (.55, dict(torse=(6, 2, 0), tete=(13, 3, 0), bras_d=(-24, 0, 4), avant_d=(-44, 0, 0), bras_g=(-32, 0, -26), avant_g=(-60, 0, 0))),
                     (.68, dict(torse=(-8, -4, 0), tete=(6, 0, 0), bras_d=(-44, 0, 4), avant_d=(-62, 0, 0), bras_g=(-50, 0, -26), avant_g=(-74, 0, 0), y=-.02)), (.8, dict(torse=(4, 0, 0), tete=(10, 0, 0), bras_d=(-26, 0, 4), avant_d=(-46, 0, 0), bras_g=(-34, 0, -26), avant_g=(-62, 0, 0))), (1, 0)]),
    'attaquer': (.9, [(0, dict(PRET, torse=(6, -24, 0), bras_d=(20, 0, -6), avant_d=(-60, 0, 0), bras_g=(-50, 0, 0), avant_g=(-60, 0, 0), cuisse_g=(-24, 0, 0), jambe_g=(26, 0, 0), cuisse_d=(16, 0, 0), y=-.04)), (.45, dict(torse=(16, 22, 0), bras_d=(-78, 0, 4), avant_d=(-6, 0, 0), bras_g=(-30, 0, 0), avant_g=(-70, 0, 0), cuisse_g=(-40, 0, 0), jambe_g=(40, 0, 0), cuisse_d=(28, 0, 0), y=-.08)), (1, 0)]),
    'assis': (4.0, [(0, dict(torse=(10, 0, 0), tete=(2, 0, 0), bras_d=(-46, 0, 8), avant_d=(-34, 0, 0), bras_g=(-46, 0, -8), avant_g=(-34, 0, 0), cuisse_d=(-98, 0, -8), jambe_d=(112, 0, 0), cuisse_g=(-98, 0, 8), jambe_g=(112, 0, 0), y=-.60)),
                    (.5, dict(torse=(14, 4, 0), tete=(0, 16, 0), bras_d=(-54, 0, 6), avant_d=(-22, 0, 0), bras_g=(-52, 0, -6), avant_g=(-26, 0, 0), cuisse_d=(-98, 0, -8), jambe_d=(112, 0, 0), cuisse_g=(-98, 0, 8), jambe_g=(112, 0, 0), y=-.60)), (1, 0)]),
    'jouer': (.9, [(0, dict(bras_d=(-30, 0, -30), bras_g=(-30, 0, 30), avant_d=(-40, 0, 0), avant_g=(-40, 0, 0), cuisse_d=(-32, 0, 0), jambe_d=(56, 0, 0), cuisse_g=(-32, 0, 0), jambe_g=(56, 0, 0), torse=(16, 0, 0), y=-.12)), (.45, dict(bras_d=(-165, 0, -18), bras_g=(-165, 0, 18), avant_d=(-10, 0, 0), avant_g=(-10, 0, 0), cuisse_d=(-14, 0, 0), jambe_d=(20, 0, 0), cuisse_g=(8, 0, 0), jambe_g=(26, 0, 0), torse=(-6, 10, 0), y=.22)), (1, 0)]),
    'parler': (3.4, [(0, dict(bras_d=(-20, 0, -6), avant_d=(-70, 0, 0), bras_g=(-4, 0, 4), avant_g=(-20, 0, 0), tete=(0, 6, 0))), (.2, dict(torse=(2, 6, 0), bras_d=(-46, 0, -14), avant_d=(-62, 0, 0), bras_g=(-20, 0, 8), avant_g=(-60, 0, 0), tete=(-6, -8, 0))), (.45, dict(torse=(0, -4, 0), bras_d=(-24, 0, -4), avant_d=(-84, 0, 0), bras_g=(-40, 0, 16), avant_g=(-56, 0, 0), tete=(6, 4, 0))), (.75, dict(torse=(3, 4, 0), bras_d=(-10, 0, -6), avant_d=(-40, 0, 0), bras_g=(-8, 0, 5), avant_g=(-30, 0, 0), tete=(0, 10, 0))), (1, 0)]),
}

VERS_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def squelette(OS=OS):
    a = bpy.data.armatures.new('Squelette')
    o = bpy.data.objects.new('Squelette', a)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    for nom, (parent, b, h) in OS.items():
        e = a.edit_bones.new(nom)
        e.head, e.tail = VERS_BLENDER @ Vector(b), VERS_BLENDER @ Vector(h)
        if parent:
            e.parent = a.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def animer(arm, GESTES=GESTES, OS=OS):
    bpy.context.scene.render.fps = 30
    arm.animation_data_create()
    for nom, (duree, cles) in GESTES.items():
        act = bpy.data.actions.new(nom)
        arm.animation_data.action = act
        for t, pose in cles:
            if pose == 0:
                pose = cles[0][1]
            f = t * duree * 30
            for os in OS:
                pb = arm.pose.bones[os]
                pb.rotation_mode = 'QUATERNION'
                rx, ry, rz = (math.radians(q) for q in pose.get(os, (0, 0, 0)))
                m = Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(rx, 3, 'X')
                m = VERS_BLENDER @ m @ VERS_BLENDER.inverted()
                r = pb.bone.matrix_local.to_3x3()
                pb.rotation_quaternion = (r.inverted() @ m @ r).to_quaternion()
                pb.keyframe_insert('rotation_quaternion', frame=f)
                if os == 'racine':
                    pb.location = r.inverted() @ Vector((0, 0, pose.get('y', 0)))
                    pb.keyframe_insert('location', frame=f)
        piste = arm.animation_data.nla_tracks.new()
        piste.name = nom
        piste.strips.new(nom, 0, act)
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)


def monter(corps, OS, GESTES, defaut, chemin):
    """Attache chaque corps au squelette, l'anime et l'exporte."""
    vider()
    arm = squelette(OS)
    total = {}
    for nom, p in corps.items():
        ob = objet(nom, p, 50, portee=.3)
        ob.parent = arm
        for os in OS:
            ob.vertex_groups.new(name=os)
        for i in range(len(p.s)):
            for os, w in p.poids.get(i, {defaut: 1}).items():
                if w > .01:
                    ob.vertex_groups[os].add([i], w, 'REPLACE')
        ob.modifiers.new('Squelette', 'ARMATURE').object = arm
        total[nom] = triangles(p)
    animer(arm, GESTES, OS)
    exporter(chemin, export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_force_sampling=True, export_optimize_animation_size=True)
    return total


def produire(chemin):
    return monter({nom: perso(**o) for nom, o in TENUES.items()}, OS, GESTES, 'torse', chemin)


if __name__ == '__main__':
    import sys
    print(produire(sys.argv[1]))
