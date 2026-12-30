"""betes.py — Les bêtes : un squelette à quatre pattes, huit corps, et leurs pas."""
import math

from base import *
from gens import monter

OS = {
    'racine': (None, (0, .60, 0), (0, .60, .1)),
    'avant': ('racine', (0, .62, .05), (0, .62, .35)),
    'cou': ('avant', (0, .68, .34), (0, .80, .52)),
    'tete': ('cou', (0, .80, .52), (0, .78, .80)),
    'queue': ('racine', (0, .66, -.42), (0, .52, -.72)),
}
for s, k in ((-1, 'd'), (1, 'g')):
    OS[f'epaule_{k}'] = ('avant', (s * .12, .56, .30), (s * .12, .30, .30))
    OS[f'main_{k}'] = (f'epaule_{k}', (s * .12, .30, .30), (s * .12, .03, .32))
    OS[f'hanche_{k}'] = ('racine', (s * .12, .56, -.32), (s * .12, .30, -.36))
    OS[f'pied_{k}'] = (f'hanche_{k}', (s * .12, .30, -.36), (s * .12, .03, -.32))


def quadrupede(graine, c, ventre=None, haut=None, corps=(.17, .20), avant=1.12, taille=.80, patte=.045, tete=(.105, .10, .13), museau=(.055, .05, .16), oreilles='pointues', queue='touffue', mat=FOURRURE, criniere=None, cornes=None, sabots=False, taches=False, bosse=0.0, laine=False):
    p = Piece(graine)
    haut = haut or c
    ventre = ventre or c
    rx, ry = corps
    Y = .60
    sections = [(-.50, .30, .04), (-.44, .80, .02), (-.30, 1.0, .0), (-.10, taille + .04, .01), (.10, taille + .12, .0), (.28, avant, bosse), (.42, .92 * avant, bosse * .8), (.50, .50, .04)]
    n = 12
    an = []
    for z, k, dy in sections:
        w = max(0, min(1, (z + .12) / .24))
        p.os = {'racine': 1 - w, 'avant': w}
        an.append([p.sommet((math.sin(2 * math.pi * i / n) * rx * k, Y + dy + math.cos(2 * math.pi * i / n) * ry * k, z)) for i in range(n)])
    for a, b, (z0, *_), (z1, *_) in zip(an, an[1:], sections, sections[1:]):
        for i in range(n):
            q = (i + 1) % n
            h = math.cos(2 * math.pi * (i + .5) / n)
            t = haut if h > .55 else ventre if h < -.5 else c
            if taches and h > -.3 and noise.noise(Vector((i * 1.9, z0 * 9, graine))) > .08:
                t = 0x3A2A1C
            p.face([a[q], a[i], b[i], b[q]], [((i + 1) * .35, z0 * 3), (i * .35, z0 * 3), (i * .35, z1 * 3), ((i + 1) * .35, z1 * 3)], t, mat, .10)
    p.os = {'racine': 1}
    p.boule((0, Y + .03, -.45), (rx * .72, ry * .74, .11), haut if not taches else c, mat, 1, .05)
    if laine:
        for k in range(26):
            u, a = -.44 + .9 * p.h.random(), p.h.random() * 6.28
            p.os = {'racine': 1} if u < 0 else {'avant': 1}
            p.boule((math.sin(a) * rx * .92, Y + math.cos(a) * ry * .92, u), .10, c, FOURRURE, 1, .2)
    # Pattes
    for s, k in ((-1, 'd'), (1, 'g')):
        for os1, os2, z, zg in ((f'epaule_{k}', f'main_{k}', .30, .30), (f'hanche_{k}', f'pied_{k}', -.32, -.38)):
            r = 'avant' if z > 0 else 'racine'
            gros = 1.9 if z < 0 else 1.7
            p.tube([(s * .10, .64, z), (s * .125, .52, z), (s * .125, .34, zg), (s * .12, .20, zg + .02), (s * .12, .06, z + .01)], [(patte * gros * 1.25, patte * gros * .9), (patte * gros * 1.1, patte * gros * .8), (patte * 1.15, patte), (patte * .85, patte * .8), (patte * .9, patte * .85)], c, mat, 7,
                   os=[{r: .6, os1: .4}, {os1: 1}, {os1: .5, os2: .5}, {os2: 1}, {os2: 1}])
            p.os = {os2: 1}
            p.boule((s * .12, .035, z + .035), (patte * 1.05, .035, patte * 1.5), 0x2A211C if sabots else ventre, UNI if sabots else mat, 1, .03)
            p.os = None
    # Cou et tête
    p.tube([(0, .64, .36), (0, .72, .44), (0, .80, .54)], [(ry * .80, rx * .74), (tete[1] * 1.35, tete[0] * 1.2), (tete[1] * .95, tete[0] * .9)], c, mat, 10, os=[{'avant': .8, 'cou': .2}, {'cou': 1}, {'cou': .4, 'tete': .6}])
    p.os = {'tete': 1}
    p.boule((0, .82, .60), tete, c, mat, 2, .02)
    mx, my, mz = museau
    p.tube([(0, .80, .64), (0, .79, .70 + mz * .4), (0, .785, .70 + mz)], [(my * 1.25, mx * 1.3), (my, mx), (my * .72, mx * .72)], ventre if not sabots else c, mat, 8, ventre)
    p.boule((0, .80 + my * .25, .70 + mz), (mx * .42, my * .32, .018), 0x1C1512, UNI, 1, 0)
    for s in (-1, 1):
        p.boule((s * tete[0] * .66, .86, .60 + tete[2] * .72), .016, 0x15100D if not criniere else 0x3A2410, UNI, 1, 0)
        if oreilles == 'pointues':
            p.tube([(s * .065, .88, .57), (s * .085, .97, .555), (s * .09, 1.02, .55)], [(.018, .036), (.014, .026), .002], haut, mat, 5)
        elif oreilles == 'rondes':
            p.boule((s * tete[0] * .82, .82 + tete[1] * .88, .56), (.035, .038, .016), haut, mat, 1, 0)
        else:
            p.boule((s * tete[0] * 1.15, .84, .56), (.055, .02, .028), haut, mat, 1, 0)
        if cornes == 'vache':
            p.tube([(s * .06, .90, .57), (s * .16, .94, .57), (s * .20, 1.03, .60)], [.022, .017, .003], 0xE6DCC2, UNI, 6)
        elif cornes == 'chevre':
            p.tube([(s * .04, .90, .58), (s * .06, 1.02, .52), (s * .10, 1.06, .42)], [.022, .016, .003], 0x8A7A60, UNI, 6)
    if criniere:
        for k in range(22):
            a = 2 * math.pi * k / 11
            r = .15 if k < 11 else .21
            p.os = {'tete': .6, 'cou': .4} if k < 11 else {'cou': 1}
            p.boule((math.sin(a) * r, .80 + math.cos(a) * r, .52 - (.0 if k < 11 else .11)), (.075, .075, .085), criniere, FOURRURE, 1, .2, nuance=.2)
    p.os = None
    # Queue
    Q = {'queue': 1}
    if queue == 'touffue':
        p.tube([(0, .68, -.46), (0, .62, -.60), (0, .50, -.74), (0, .38, -.82)], [.035, .062, .058, .006], haut, mat, 7, os=[{'racine': 1}, Q, Q, Q])
    elif queue == 'pinceau':
        p.tube([(0, .70, -.48), (0, .56, -.60), (0, .36, -.64)], [.022, .015, .012], c, mat, 6, os=[{'racine': 1}, Q, Q])
        p.os = Q
        p.boule((0, .30, -.64), (.032, .065, .032), criniere or 0x3A2A20, FOURRURE, 1, .1)
    elif queue == 'longue':
        p.tube([(0, .68, -.48), (0, .56, -.64), (0, .44, -.80), (0, .46, -.98), (0, .52, -1.08)], [.032, .028, .026, .026, .012], c, mat, 7, os=[{'racine': 1}, Q, Q, Q, Q])
    else:
        p.os = Q
        p.boule((0, .68, -.50), (.035, .06, .045), haut, mat, 1, .1)
    p.os = None
    return p


def crocodile():
    p = Piece(9)
    c, d = 0x5D6B3C, 0x46522E
    pts = [(-1.15, .02, .05), (-.85, .06, .07), (-.55, .11, .10), (-.30, .17, .13), (0, .20, .14), (.25, .17, .13), (.42, .12, .11), (.55, .12, .10), (.80, .075, .06), (1.0, .055, .04), (1.05, .02, .02)]
    p.tube([(0, .13 + ry * .4, z) for z, _, ry in pts], [(ry, rx) for _, rx, ry in pts], c, CUIR, 10, os=[{'queue': 1}, {'queue': 1}, {'queue': .5, 'racine': .5}, {'racine': 1}, {'racine': .5, 'avant': .5}, {'avant': 1}, {'cou': 1}, {'tete': 1}, {'tete': 1}, {'tete': 1}, {'tete': 1}])
    for k in range(15):
        z = -1.0 + k * .10
        p.os = {'queue': 1} if z < -.5 else {'racine': 1} if z < 0 else {'avant': 1}
        for s in (-1, 1):
            p.tube([(s * .05, .20 + .06 * (1 - abs(z) * .8), z), (s * .05, .29 + .05 * (1 - abs(z)), z - .02)], [(.035, .02), .002], d, CUIR, 4)
    p.os = {'tete': 1}
    for s in (-1, 1):
        p.boule((s * .06, .27, .56), .035, d, CUIR, 1, 0), p.boule((s * .075, .28, .58), .016, 0xE0C040, UNI, 1, 0)
        for k in range(6):
            p.tube([(s * (.075 - .005 * k), .14, .70 + k * .055), (s * (.08 - .005 * k), .105, .70 + k * .055)], [.010, .001], 0xF0EAD8, UNI, 4)
    for s, k in ((-1, 'd'), (1, 'g')):
        for os, z in ((f'epaule_{k}', .28), (f'hanche_{k}', -.30)):
            p.os = {os: 1}
            p.tube([(s * .14, .16, z), (s * .26, .13, z), (s * .29, .02, z + .05)], [.055, .045, .035], c, CUIR, 6)
            p.boule((s * .30, .02, z + .08), (.05, .02, .07), d, CUIR, 1, .05)
    p.os = None
    return p


CORPS = {
    'loup': lambda: quadrupede(1, 0x7E8088, 0xC2BEB4, 0x55575E),
    'ours': lambda: quadrupede(2, 0x6A4A34, 0x5A3E2C, 0x5E4230, corps=(.25, .27), avant=1.10, taille=.98, patte=.075, tete=(.15, .135, .15), museau=(.07, .06, .13), oreilles='rondes', queue='courte', bosse=.05),
    'lion': lambda: quadrupede(3, 0xC79A55, 0xDDC08A, 0xBC8E4A, corps=(.17, .20), patte=.055, tete=(.12, .12, .13), museau=(.065, .06, .11), oreilles='rondes', queue='pinceau', criniere=0x7A4A24),
    'jaguar': lambda: quadrupede(4, 0xC98B3A, 0xE8D6B0, 0xC08234, corps=(.16, .18), patte=.055, tete=(.12, .11, .12), museau=(.06, .055, .10), oreilles='rondes', queue='longue', taches=True),
    'crocodile': crocodile,
    'mouton': lambda: quadrupede(5, 0xEAE2D2, 0xDCD2C0, corps=(.19, .20), taille=1.0, avant=1.0, patte=.034, tete=(.085, .09, .11), museau=(.05, .05, .10), oreilles='tombantes', queue='courte', sabots=True, laine=True),
    'chevre': lambda: quadrupede(6, 0x9A7452, 0xD9CBB0, 0x6E5038, corps=(.15, .18), taille=.95, avant=1.0, patte=.032, tete=(.08, .085, .11), museau=(.045, .045, .11), oreilles='tombantes', queue='courte', sabots=True, cornes='chevre'),
    'vache': lambda: quadrupede(7, 0x8A5232, 0xE6DAC4, 0x74432A, corps=(.24, .27), taille=1.05, avant=1.02, patte=.05, tete=(.105, .11, .14), museau=(.07, .06, .13), oreilles='tombantes', queue='pinceau', sabots=True, cornes='vache'),
}


def pas(a=26, duree=.9):
    k = []
    for t in (0, .25, .5, .75, 1):
        f = math.cos(2 * math.pi * t)
        g = math.sin(2 * math.pi * t)
        leve = lambda x: 40 * max(0, x)
        k.append((t, dict(epaule_d=(a * f, 0, 0), main_d=(-leve(g), 0, 0), epaule_g=(-a * f, 0, 0), main_g=(-leve(-g), 0, 0), hanche_g=(a * f, 0, 0), pied_g=(leve(g) * .8, 0, 0), hanche_d=(-a * f, 0, 0), pied_d=(leve(-g) * .8, 0, 0), cou=(4 * f, 0, 0), avant=(0, 3 * f, 0), queue=(0, 10 * f, 0), y=.012 * abs(g))))
    return duree, k


def galop():
    return .52, [(0, dict(avant=(-7, 0, 0), cou=(10, 0, 0), epaule_d=(-46, 0, 0), epaule_g=(-34, 0, 0), main_d=(-6, 0, 0), main_g=(-10, 0, 0), hanche_d=(44, 0, 0), hanche_g=(34, 0, 0), pied_d=(8, 0, 0), pied_g=(12, 0, 0), queue=(-26, 0, 0), y=.05)),
                 (.28, dict(avant=(4, 0, 0), cou=(2, 0, 0), epaule_d=(-6, 0, 0), epaule_g=(4, 0, 0), hanche_d=(10, 0, 0), hanche_g=(0, 0, 0), pied_d=(46, 0, 0), pied_g=(50, 0, 0), queue=(-14, 0, 0), y=-.03)),
                 (.55, dict(avant=(16, 0, 0), cou=(-14, 0, 0), epaule_d=(40, 0, 0), epaule_g=(30, 0, 0), main_d=(-54, 0, 0), main_g=(-46, 0, 0), hanche_d=(-46, 0, 0), hanche_g=(-36, 0, 0), pied_d=(16, 0, 0), pied_g=(14, 0, 0), queue=(-20, 0, 0), y=.02)),
                 (.8, dict(avant=(0, 0, 0), cou=(4, 0, 0), epaule_d=(-20, 0, 0), epaule_g=(-6, 0, 0), main_d=(-40, 0, 0), main_g=(-46, 0, 0), hanche_d=(-4, 0, 0), hanche_g=(-14, 0, 0), queue=(-24, 0, 0), y=.03)), (1, 0)]


TAPIE = dict(avant=(10, 0, 0), cou=(16, 0, 0), tete=(-24, 0, 0), epaule_d=(-18, 0, 0), main_d=(-14, 0, 0), epaule_g=(6, 0, 0), main_g=(-20, 0, 0), hanche_d=(-14, 0, 0), pied_d=(24, 0, 0), hanche_g=(-22, 0, 0), pied_g=(30, 0, 0), queue=(-20, 0, 0), y=-.05)
SAUTE = dict(racine=(-22, 0, 0), avant=(-12, 0, 0), cou=(4, 0, 0), tete=(16, 0, 0), epaule_d=(-66, 0, 0), main_d=(-20, 0, 0), epaule_g=(-54, 0, 0), main_g=(-30, 0, 0), hanche_d=(46, 0, 0), hanche_g=(38, 0, 0), pied_d=(6, 0, 0), pied_g=(10, 0, 0), queue=(-34, 0, 0), y=.10)

GESTES = {
    # Ceux d'une attaque. Une seule fois : mordre, touche, tomber (voir UNE_FOIS dans outils/ranger.gd).
    'courir': galop(),
    'en_garde': (1.3, [(0, TAPIE), (.5, dict(TAPIE, cou=(12, 12, 0), tete=(-20, 6, 0), queue=(-20, 14, 0), y=-.07)), (1, 0)]),
    'mordre': (.75, [(0, TAPIE), (.26, dict(TAPIE, avant=(16, 0, 0), hanche_d=(-30, 0, 0), pied_d=(48, 0, 0), hanche_g=(-34, 0, 0), pied_g=(52, 0, 0), y=-.12)), (.5, SAUTE), (.62, dict(SAUTE, tete=(34, 14, 0), racine=(-12, 0, 0), y=.05)), (1, TAPIE)]),
    'mordre_croc': (.8, [(0, dict(avant=(2, 0, 0))), (.3, dict(avant=(3, 14, 0), cou=(-6, 16, 0), queue=(0, -30, 0))), (.5, dict(avant=(-8, -12, 0), cou=(-16, -22, 0), tete=(-10, 0, 0), queue=(0, 34, 0), y=.06)), (.66, dict(avant=(0, -10, 0), cou=(4, -26, 0), queue=(0, 26, 0))), (1, 0)]),
    'tomber_croc': (.9, [(0, dict(avant=(2, 0, 0))), (.6, dict(racine=(0, 0, 160), y=-.80)), (1, dict(racine=(0, 0, 176), y=-.86))]),
    'touche': (.55, [(0, TAPIE), (.3, dict(TAPIE, racine=(-8, 0, 16), avant=(-10, 16, 0), cou=(-14, 26, 0), tete=(-10, 20, 0), y=-.04)), (1, TAPIE)]),
    'tomber': (.95, [(0, TAPIE), (.25, dict(TAPIE, racine=(-6, 0, 24), avant=(-8, 14, 0), cou=(-14, 20, 0), y=-.06)), (.6, dict(racine=(0, 0, 86), avant=(6, 0, 0), cou=(10, 0, 0), epaule_d=(-30, 0, 0), epaule_g=(-12, 0, 0), main_d=(-20, 0, 0), hanche_d=(26, 0, 0), hanche_g=(10, 0, 0), queue=(16, 0, 0), y=-.42)), (1, dict(racine=(0, 0, 90), avant=(2, 0, 0), cou=(14, 0, 0), epaule_d=(-20, 0, 0), epaule_g=(-6, 0, 0), main_d=(-14, 0, 0), hanche_d=(18, 0, 0), hanche_g=(6, 0, 0), queue=(20, 0, 0), y=-.44))]),
    'marche': pas(),
    'repos': (3.6, [(0, dict(tete=(0, 0, 0), queue=(0, 12, 0))), (.3, dict(cou=(-6, 18, 0), tete=(0, 14, 0), queue=(0, -12, 0))), (.65, dict(cou=(4, -16, 0), tete=(0, -12, 0), queue=(0, 14, 0))), (1, 0)]),
    'brouter': (4.0, [(0, dict(cou=(58, 0, 0), tete=(22, 0, 0), avant=(5, 0, 0))), (.2, dict(cou=(62, 6, 0), tete=(28, 0, 0), avant=(5, 0, 0), queue=(0, 16, 0))), (.4, dict(cou=(56, -5, 0), tete=(20, 0, 0), avant=(5, 0, 0))), (.6, dict(cou=(62, -8, 0), tete=(28, 0, 0), avant=(5, 0, 0), queue=(0, -16, 0))), (.85, dict(cou=(20, 10, 0), tete=(6, 10, 0))), (1, 0)]),
}


def produire(chemin):
    return monter({nom: f() for nom, f in CORPS.items()}, OS, GESTES, 'racine', chemin)


if __name__ == '__main__':
    import sys
    print(produire(sys.argv[1]))
