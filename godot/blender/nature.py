"""nature.py — Les plantes et les pierres. Le feuillage (matière FEUILLE ou HERBE) est blanc : le jeu y met la couleur de la saison. Chaque plante a une forme de près et une forme de loin (« nom~ »)."""
import math

from base import *

TRONC, TRONC2, FEUILLU_C = 0x6A4B32, 0x7A5A3C, 0xFFFFFF


def gris(k):
    n = max(0, min(255, int(255 * k)))
    return n << 16 | n << 8 | n


RAMEAU, BRANCHE, PALME, BROUSSE = range(4)


def houppe(p, centre, t, n, taille, tuile, clair=(.62, 1.0), aplati=0.0, bas=-.35):
    """Des rameaux tout autour d'une masse de feuillage, éclairés comme une boule."""
    c, t = v3(centre), v3(t if isinstance(t, (list, tuple)) else (t, t, t))
    for k in range(n):
        y = 1 - (k + .5) / n * (1 - bas)
        a = k * 2.39996 + p.h.random() * .7
        r = math.sqrt(max(0, 1 - y * y))
        d = Vector((math.cos(a) * r, y, math.sin(a) * r))
        f = .72 + .30 * p.h.random()
        q = c + Vector((d.x * t.x, d.y * t.y, d.z * t.z)) * f
        face = (d + Vector((p.h.random() - .5, p.h.random() * .6, p.h.random() - .5)) * 1.1 + Vector((0, aplati, 0))).normalized()
        u = face.orthogonal().normalized()
        u = Matrix.Rotation(p.h.random() * 6.28, 3, face) @ u
        w = face.cross(u)
        s = taille * (.8 + .45 * p.h.random())
        o = clair[0] + (clair[1] - clair[0]) * max(0, min(1, .5 + .5 * d.y)) * (.80 + .2 * f)
        p.carte(q - w * s, u * s, w * s * 2, tuile, gris(.68 + .32 * p.h.random()), d * .8 + Vector((0, .45, 0)), o)


def coeur(p, centre, t, c=.30, n=1):
    """Le dedans du feuillage, plein et sombre : on ne voit pas au travers de l'arbre."""
    p.boule(centre, t, gris(c), FEUILLE, n, .16, 2.0)


def conifere(p, loin):
    p.tube([(0, -.05, 0), (0, .35, 0)] if loin else [(0, -.05, 0), (.01, .35, 0), (0, .9, 0)], [.040, .028] if loin else [.042, .030, .008], TRONC, ECORCE, 3 if loin else 6)
    # Le dedans : un cône sombre.
    n = 5 if loin else 7
    pied, pointe = [p.sommet((math.cos(2 * math.pi * k / n) * (.21 if loin else .16), .15, math.sin(2 * math.pi * k / n) * (.21 if loin else .16))) for k in range(n)], p.sommet((0, .98, 0))
    for k in range(n):
        p.face([pied[(k + 1) % n], pied[k], pointe], [(k * .3 + .3, 0), (k * .3, 0), (k * .3 + .15, 1)], gris(.55), HERBE)
    etages, branches = (4, 4) if loin else (8, 6)
    for i in range(etages):
        f = i / (etages - 1)
        L = (.36 * (1 - f) ** .8 + .06) * (1.15 if loin else 1)
        for k in range(max(4, branches - int(f * 3))):
            a = i * 1.1 + 2 * math.pi * k / max(4, branches - int(f * 3)) + (p.h.random() - .5) * .35
            d, w = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
            l = L * (.82 + .32 * p.h.random())
            larg = l * (.62 if loin else .46) + .02
            tord = (p.h.random() - .5) * .5
            y = .15 + .76 * f + (p.h.random() - .5) * .03
            p.carte(d * .012 + Vector((0, y, 0)), (w + Vector((0, tord, 0))).normalized() * larg, d * l + Vector((0, -.05 + .16 * f, 0)), BRANCHE, gris(.80 + .2 * p.h.random()), d * .75 + Vector((0, .75, 0)), .70 + .30 * f, 1, .0)
    for k in range(2):
        a = k * 1.57
        p.carte((0, .84, 0), (math.cos(a) * .07, 0, math.sin(a) * .07), (0, .26, 0), BRANCHE, gris(1), (0, 1, 0), 1.0)


def feuillu(p, loin):
    p.tube([(0, -.05, 0), (0, .55, 0)] if loin else [(0, -.05, 0), (.012, .20, 0), (-.01, .42, .01), (0, .62, 0)], [.050, .022] if loin else [.055, .036, .028, .010], TRONC, ECORCE, 3 if loin else 7)
    if loin:
        coeur(p, (0, .60, 0), (.22, .19, .22), .34, 0)
        houppe(p, (0, .60, 0), (.24, .22, .24), 10, .17, RAMEAU, (.5, 1.0))
        return
    N = 5
    for k in range(N):
        a = 2 * math.pi * k / N + .3 + p.h.random() * .5
        r, y = .17 + .05 * p.h.random(), .47 + .15 * p.h.random()
        q = Vector((math.cos(a) * r, y, math.sin(a) * r))
        if k % 2 == 0:
            p.tube([(0, .27 + .03 * (k % 3), 0), q], [.018, .006], TRONC, ECORCE, 3)
        coeur(p, q, (.10, .085, .10), .30, 0)
        houppe(p, q, (.14, .12, .14), 8, .102, RAMEAU, (.42 + .3 * (y - .47) / .15, .92))
    coeur(p, (0, .60, 0), (.17, .16, .17), 0.28, 0)
    houppe(p, (.01, .70, .0), (.17, .14, .17), 11, .104, RAMEAU, (.72, 1.0))


def buisson(p, loin):
    if loin:
        coeur(p, (0, .07, 0), (.10, .07, .10), .4, 0)
        houppe(p, (0, .08, 0), (.12, .09, .12), 6, .10, BROUSSE, (.6, 1.0), 0, .05)
        return
    for q, r in (((0, .08, 0), .11), ((.10, .05, .05), .08), ((-.07, .055, -.05), .09)):
        coeur(p, q, (r * .7, r * .6, r * .7), .32, 0)
        houppe(p, q, (r, r * .85, r), 9, .062, BROUSSE, (.55, 1.0), 0, .0)


def lames(p, n, h, r, larg, c0=.75, penche=.35):
    for k in range(n):
        a = p.h.random() * 6.28
        q = p.h.random() * r
        b = Vector((math.cos(a) * q, -.02, math.sin(a) * q))
        d = Vector((math.cos(a + .5), 0, math.sin(a + .5)))
        w = Vector((-d.z, 0, d.x)) * larg
        hh = h * (.65 + .5 * p.h.random())
        m = b + Vector((0, hh * .55, 0)) + d * hh * penche * .3
        t = b + Vector((0, hh, 0)) + d * hh * penche
        i = [p.sommet(b - w), p.sommet(b + w), p.sommet(m + w * .7), p.sommet(m - w * .7), p.sommet(t)]
        c = gris(c0 + .25 * p.h.random())
        p.face([i[0], i[1], i[2], i[3]], [(0, 0), (.1, 0), (.1, .5), (0, .5)], c, HERBE)
        p.face([i[3], i[2], i[4]], [(0, .5), (.1, .5), (.05, 1)], c, HERBE)


def roseaux(p, loin):
    lames(p, 5 if loin else 13, .42, .09, .012, penche=.18)
    if not loin:
        for k in range(4):
            a = k * 1.6
            x, z = math.cos(a) * .05, math.sin(a) * .05
            p.tube([(x, 0, z), (x * 1.3, .40, z * 1.3)], .004, 0x9A9A56, UNI, 3), p.tube([(x * 1.3, .37, z * 1.3), (x * 1.35, .46, z * 1.35)], .013, 0x6B4428, UNI, 5, 0x6B4428)


def rocher(p, loin):
    for q, t in (((0, .06, 0), (.21, .17, .18)), ((.15, .02, .10), (.10, .08, .09)), ((-.14, .02, .09), (.08, .06, .08))):
        p.pierre(q, t, 0xFFFFFF, 0 if loin else 1, FEUILLE if False else PIERRE)


def palmier(p, loin):
    pts = [(0, -.05, 0), (.03, .30, 0), (.09, .62, 0), (.15, .92, 0)]
    p.tube([pts[0], pts[3]] if loin else pts, [.044, .028] if loin else [.048, .036, .030, .028], TRONC2, ECORCE, 3 if loin else 7)
    n = 7 if loin else 13
    for k in range(n):
        a = 2 * math.pi * k / n * (1 if loin else 1.62) + .2
        d, w = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
        haut = .10 + .22 * (k % 3) / 2
        p.carte((.15, .92, 0), w * .085, d * .44 + Vector((0, haut, 0)), PALME, gris(.80 + .1 * (k % 3)), d * .5 + Vector((0, 1, 0)), .72 + .14 * (k % 3), 2 if loin else 4, .34)
    if not loin:
        for k in range(4):
            p.boule((.15 + math.cos(k * 1.57) * .035, .88, math.sin(k * 1.57) * .035), .024, 0x6A4426, UNI, 1, 0)


def acacia(p, loin):
    p.tube([(0, -.05, 0), (.02, .20, 0), (.0, .32, 0)], [.042, .030, .026], TRONC, ECORCE, 4 if loin else 6)
    n = 3 if loin else 5
    for k in range(n):
        a = 2 * math.pi * k / n
        r, y = .24, .58 + .04 * (k % 2)
        q = (math.cos(a) * r, y, math.sin(a) * r)
        p.tube([(0, .28, 0), (math.cos(a) * r * .5, .46, math.sin(a) * r * .5), q], [.022, .013, .005], TRONC, ECORCE, 3 if loin else 5)
        coeur(p, q, (.13, .025, .13), .34, 0)
        houppe(p, q, (.18, .035, .18), 6 if loin else 13, .13 if loin else .085, RAMEAU, (.55, 1.0), 1.4, -.1)
    coeur(p, (0, .66, 0), (.17, .03, .17), .34, 0)
    houppe(p, (0, .67, 0), (.20, .04, .20), 7 if loin else 14, .13 if loin else .085, RAMEAU, (.7, 1.0), 1.4, -.1)


def herbe(p, loin):
    lames(p, 7, .17, .10, .010, .70, .5)


def fleurs(p, loin):
    lames(p, 4, .13, .08, .009, .70, .45)
    for k in range(4):
        a, r = p.h.random() * 6.28, .03 + p.h.random() * .08
        x, z, y = math.cos(a) * r, math.sin(a) * r, .12 + .06 * p.h.random()
        for j in range(4):
            b = j * 1.57 + a
            i = [p.sommet((x, y, z)), p.sommet((x + math.cos(b - .5) * .022, y + .008, z + math.sin(b - .5) * .022)), p.sommet((x + math.cos(b + .5) * .022, y + .008, z + math.sin(b + .5) * .022))]
            p.face(i[::-1], [(0, 0), (.1, 0), (0, .1)], [0xF6F0E0, 0xE9C64A, 0xD98AB0, 0xF6F0E0][k], UNI)


PLANTES = dict(conifere=conifere, feuillu=feuillu, buisson=buisson, roseaux=roseaux, rocher=rocher, palmier=palmier, acacia=acacia)


def produire(chemin):
    vider()
    total = {}
    for nom, f in PLANTES.items():
        for loin in (False, True):
            p = Piece(5)
            f(p, loin)
            objet(nom + ('~' if loin else ''), p, 60, portee=.35)
            total[nom + ('~' if loin else '')] = triangles(p)
    for nom, f in (('herbe', herbe), ('fleurs', fleurs)):
        p = Piece(8)
        f(p, False)
        objet(nom, p, ao=False)
        total[nom] = triangles(p)
    exporter(chemin)
    return total


if __name__ == '__main__':
    import sys
    print(produire(sys.argv[1]))
