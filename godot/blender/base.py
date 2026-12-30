"""base.py — L'établi : des pièces simples (rondins, planches, chaume, pierres, toile…) que l'on assemble, puis que Blender finit et exporte.

Repère du jeu : x à droite, y en haut, z vers l'avant. Chaque face porte une couleur, une matière (la couche de matieres.webp) et,
si elle est « tribu », la couleur de la tribu. L'ombre des recoins (AO) est calculée ici, une fois, et rangée dans le modèle.
"""
import math
import random

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

UNI, BOIS, ECORCE, CHAUME, CUIR, TISSU, PIERRE, TERRE, OSIER, FOURRURE, FEUILLE, HERBE, LUEUR = range(13)
CARTES = 13  # à partir d'ici : les images de feuillage découpées (rameau, branche de sapin, palme, broussaille)
# LUEUR : ce qui brille tout seul (feux, fenêtres)
TRIBU = 0xFF00FF

# Les teintes, reprises des planches d'ambiance.
BRUN, SOMBRE, CLAIR, PAILLE, PAILLE2 = 0x7A5230, 0x4E3422, 0xB98A55, 0xC99F56, 0xA98042
PEAU_TENTE, OCRE, GRIS, GRIS2, SABLE = 0xD9934A, 0xC8763A, 0x8D8880, 0x6E6A66, 0xCDB283
TORCHIS, CORDE, BLANC, NOIR, BRAISE = 0xC4A274, 0xBFA06A, 0xE9E1D0, 0x2A211C, 0xFF7A22


def v3(p):
    return p if isinstance(p, Vector) else Vector(p)


def rgb(c, k=1.0):
    return tuple(min(1.0, ((c >> s) & 255) / 255 * k) for s in (16, 8, 0))


class Piece:
    """Un modèle en cours : des sommets, des faces, et pour chaque coin de face ses coordonnées de matière."""

    def __init__(self, graine=1):
        self.s, self.f, self.uv, self.col, self.mat, self.tri, self.net = [], [], [], [], [], [], []
        self.poids = {}
        self.normales = {}  # la normale et l'ombre choisies à la main, pour les cartes de feuillage
        self.h = random.Random(graine)
        self.repere = Matrix.Identity(4)
        self.os = None  # les poids des sommets que l'on pose : {os: poids} ou une fonction du point

    # ── Poser ──
    def place(self, pos=(0, 0, 0), rot=(0, 0, 0), t=1.0):
        """Un repère où poser la suite ; à utiliser avec « with »."""
        return _Repere(self, pos, rot, t)

    def sommet(self, p):
        p = self.repere @ v3(p)
        self.s.append(p)
        if self.os is not None:
            self.poids[len(self.s) - 1] = self.os(p) if callable(self.os) else self.os
        return len(self.s) - 1

    def face(self, i, uv, c, m=UNI, nuance=0.0, net=False):
        if len(set(i)) < 3:
            return
        k = 1 + (self.h.random() - 0.5) * nuance
        self.f.append(list(i))
        self.uv.append(list(uv))
        self.tri.append(c == TRIBU)
        self.col.append((k, k, k) if c == TRIBU else rgb(c, k))
        self.mat.append(m)
        self.net.append(net)

    # ── Les pièces ──
    def carte(self, p, u, v, tuile, c, normale, ombre=1.0, coupes=1, tombe=0.0):
        """Un rectangle découpé par une image de feuillage : centre du pied `p`, demi-largeur `u`, longueur `v`. `normale` : la courbure de l'arbre entier, pas celle du rectangle."""
        p, u, v, normale = v3(p), v3(u), v3(v), v3(normale).normalized()
        avant = None
        for k in range(coupes + 1):
            f = k / coupes
            q = p + v * f - Vector((0, tombe * f * f, 0))
            i = [self.sommet(q - u), self.sommet(q + u)]
            for x in i:
                self.normales[x] = (normale, ombre)
            if avant:
                a = (k - 1) / coupes
                self.face([avant[0], avant[1], i[1], i[0]], [(0, a), (1, a), (1, f), (0, f)], c, CARTES + tuile)
            avant = i

    def boite(self, t, p=(0, 0, 0), c=BRUN, m=BOIS, rot=(0, 0, 0), b=0.0, nuance=0.12, e=3.0):
        """Une boîte de taille `t`, centrée en `p`. `b` : arêtes abattues. Le fil du bois suit le plus long côté."""
        x, y, z = (q / 2 for q in t)
        long = max(range(3), key=lambda k: t[k])
        k = 1 + (self.h.random() - 0.5) * nuance
        c2 = c if c == TRIBU else sum(int(min(255, ((c >> s) & 255) * k)) << s for s in (16, 8, 0))
        d = (self.h.random() * 7, self.h.random() * 7)
        with self.place(p, rot):
            if b <= 0:
                ids = {(a, q, r): self.sommet((a * x, q * y, r * z)) for a in (-1, 1) for q in (-1, 1) for r in (-1, 1)}
            for axe in range(3):
                u, w = [a for a in range(3) if a != axe]
                if u == long:
                    u, w = w, u
                for s in (-1, 1):
                    coins = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                    if (axe, u, w) in ((0, 2, 1), (1, 0, 2), (2, 1, 0)):
                        coins.reverse()
                    if s < 0:
                        coins.reverse()
                    pts, uvs = [], []
                    for cu, cw in coins:
                        q = [0, 0, 0]
                        q[axe], q[u], q[w] = s, cu, cw
                        dim = (x, y, z)
                        if b > 0:
                            r = [q[a] * (dim[a] - (0 if a == axe else b)) for a in range(3)]
                            pts.append(self.sommet(r))
                        else:
                            pts.append(ids[tuple(q)])
                        uvs.append((cu * dim[u] * e + d[0], cw * dim[w] * e + d[1]))
                    self.face(pts, uvs, c2, m, net=True)
            if b > 0:
                self._chanfrein((x, y, z), b, c2, m, d, e)

    def _chanfrein(self, dim, b, c, m, d, e):
        x, y, z = dim

        def coin(axe, s):  # le coin `s` vu de la face `axe`
            return [s[a] * (dim[a] - (0 if a == axe else b)) for a in range(3)]
        for axe in range(3):  # douze arêtes
            u, w = [a for a in range(3) if a != axe]
            for su in (-1, 1):
                for sw in (-1, 1):
                    s0, s1 = [0, 0, 0], [0, 0, 0]
                    s0[u], s0[w], s0[axe] = su, sw, -1
                    s1[u], s1[w], s1[axe] = su, sw, 1
                    pts = [coin(u, s0), coin(u, s1), coin(w, s1), coin(w, s0)]
                    self._tourne(pts, c, m, d, e)
        for s in [(a, q, r) for a in (-1, 1) for q in (-1, 1) for r in (-1, 1)]:
            self._tourne([coin(0, s), coin(1, s), coin(2, s)], c, m, d, e)

    def _tourne(self, pts, c, m, d, e):
        """Une face d'arête, tournée vers l'extérieur."""
        q = [Vector(p) for p in pts]
        n = (q[1] - q[0]).cross(q[2] - q[0])
        if n.dot(sum(q, Vector())) < 0:
            q.reverse()
        self.face([self.sommet(p) for p in q], [((p.x + p.z) * e + d[0], p.y * e + d[1]) for p in q], c, m)

    def tube(self, pts, rayons, c=BRUN, m=BOIS, n=7, bouts=None, plat=1.0, nuance=0.06, irr=0.0, e=3.0, net=False, os=None, haut=None):
        """Un tuyau le long de `pts`. `rayons` : un nombre, ou (rx, rz), par point. `bouts` : la couleur des coupes, ou None sans coupe."""
        pts = [v3(p) for p in pts]
        if not isinstance(rayons, (list, tuple)):
            rayons = [rayons] * len(pts)
        anneaux = []
        avant = None
        long = 0
        d = (self.h.random() * 7, self.h.random() * 7)
        for i, p in enumerate(pts):
            axe = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if avant is None:
                ref = v3(haut) if haut else (Vector((0, 0, 1)) if abs(axe.z) < 0.9 else Vector((1, 0, 0)))
                u = (ref - axe * ref.dot(axe)).normalized()
            else:
                u = (avant - axe * avant.dot(axe)).normalized()
            avant = u
            w = axe.cross(u)
            r = rayons[i]
            ru, rw = r if isinstance(r, (list, tuple)) else (r * plat, r)
            if i:
                long += (p - pts[i - 1]).length
            if os:
                self.os = os[i]
            an = []
            for k in range(n):
                a = 2 * math.pi * k / n
                j = 1 + (self.h.random() - 0.5) * irr
                an.append(self.sommet(p + u * math.cos(a) * ru * j + w * math.sin(a) * rw * j))
            anneaux.append((an, long, max(ru, rw)))
        for i in range(len(anneaux) - 1):
            a, la, ra = anneaux[i]
            b, lb, _ = anneaux[i + 1]
            for k in range(n):
                q = (k + 1) % n
                tour = 2 * math.pi * max(ra, 0.01) * e / n
                self.face([a[k], a[q], b[q], b[k]], [(k * tour + d[0], la * e + d[1]), ((k + 1) * tour + d[0], la * e + d[1]), ((k + 1) * tour + d[0], lb * e + d[1]), (k * tour + d[0], lb * e + d[1])], c, m, nuance, net)
        if bouts is not None:
            for an, sens in ((anneaux[0][0], -1), (anneaux[-1][0], 1)):
                bord = [self.sommet(self.repere.inverted() @ self.s[i]) for i in an]
                if self.poids:
                    for x, y in zip(bord, an):
                        if y in self.poids:
                            self.poids[x] = self.poids[y]
                r = bord if sens > 0 else bord[::-1]
                self.face(r, [(math.cos(2 * math.pi * k / n) * 0.2 + d[0], math.sin(2 * math.pi * k / n) * 0.2 + d[1]) for k in range(n)], bouts, UNI, net=True)
        if os:
            self.os = None
        return anneaux

    def rondin(self, a, b, r, c=BRUN, m=ECORCE, n=7, r2=None, bouts=CLAIR, irr=0.12):
        a, b = v3(a), v3(b)
        mi = a.lerp(b, 0.5) + Vector((self.h.random() - 0.5, self.h.random() - 0.5, self.h.random() - 0.5)) * r * 0.5
        r2 = r if r2 is None else r2
        self.tube([a, mi, b], [r, (r + r2) / 2, r2], c, m, n, bouts, irr=irr, nuance=0.1)

    def tour(self, profil, c=TORCHIS, m=TERRE, n=12, irr=0.0, ferme=False, nuance=0.05, e=2.0, net=False, ovale=1.0, couleurs=None):
        """Une forme tournée : `profil` est une liste de (rayon, hauteur)."""
        an = []
        d = self.h.random() * 5
        for r, y in profil:
            if r <= 0.0005:
                an.append([self.sommet((0, y, 0))] * n)
                continue
            an.append([self.sommet((math.cos(2 * math.pi * k / n) * r * (1 + (self.h.random() - 0.5) * irr), y, -math.sin(2 * math.pi * k / n) * r * ovale * (1 + (self.h.random() - 0.5) * irr))) for k in range(n)])
        long = 0
        for i in range(len(an) - 1):
            pas = math.hypot(profil[i + 1][0] - profil[i][0], profil[i + 1][1] - profil[i][1])
            rm = max(profil[i][0], profil[i + 1][0])
            for k in range(n):
                q = (k + 1) % n
                u0, u1 = k * 2 * math.pi * rm / n * e + d, (k + 1) * 2 * math.pi * rm / n * e + d
                ids = [an[i][k], an[i][q], an[i + 1][q], an[i + 1][k]]
                uvs = [(u0, long * e), (u1, long * e), (u1, (long + pas) * e), (u0, (long + pas) * e)]
                pr = [(a, b) for j, (a, b) in enumerate(zip(ids, uvs)) if a != ids[j - 1]]
                self.face([a for a, _ in pr], [b for _, b in pr], couleurs[i] if couleurs else c, m, nuance, net)
            long += pas

    def chaume(self, r, y0, y1, etages=4, n=14, c=PAILLE, ovale=1.0, pointe=0.0, bombe=0.12):
        """Un toit rond de chaume : des couches qui se recouvrent, au bord effiloché."""
        for i in range(etages):
            f0, f1 = i / etages, (i + 1.35) / etages

            def ray(f):
                f = min(f, 1)
                return r * ((1 - f) + bombe * math.sin(math.pi * f)) + pointe * f

            def haut(f):
                return y0 + (y1 - y0) * min(f, 1)
            bas, sommet = [], []
            m = n * 2
            for k in range(m):
                a = 2 * math.pi * k / m
                frange = (0.0 if k % 2 else 0.05) + self.h.random() * 0.035
                rr = ray(f0) + 0.03
                bas.append(self.sommet((math.cos(a) * rr, haut(f0) - frange * 0.8, -math.sin(a) * rr * ovale)))
                rs = max(ray(f1), 0.012)
                sommet.append(self.sommet((math.cos(a) * rs, haut(f1) + 0.012, -math.sin(a) * rs * ovale)))
            teinte = c if i % 2 == 0 else PAILLE2 if c == PAILLE else c
            for k in range(m):
                q = (k + 1) % m
                L = math.hypot(ray(f0) - ray(f1), haut(f1) - haut(f0)) * 3
                u = k * 2 * math.pi * r / m * 3
                w = 2 * math.pi * r / m * 3
                self.face([bas[k], bas[q], sommet[q], sommet[k]], [(u, 0), (u + w, 0), (u + w, L), (u, L)], teinte, CHAUME, 0.16)
            creux = [self.sommet((math.cos(2 * math.pi * k / m) * (ray(f0) - 0.05), haut(f0) + 0.005, -math.sin(2 * math.pi * k / m) * (ray(f0) - 0.05) * ovale)) for k in range(m)]
            for k in range(m):
                q = (k + 1) % m
                self.face([creux[k], creux[q], bas[q], bas[k]], [(k, 0), (k + 1, 0), (k + 1, 1), (k, 1)], SOMBRE, CHAUME)

    def toit(self, l, p, y0, y1, etages=4, c=PAILLE, m=CHAUME, debord=0.06, z=0.0, n=9):
        """Un toit à deux pentes, faîte le long de x : longueur `l`, demi-largeur `p`."""
        for cote in (-1, 1):
            for i in range(etages):
                f0, f1 = i / etages, min(1, (i + 1.3) / etages)
                ligne0, ligne1, dessous = [], [], []
                for k in range(n + 1):
                    x = (k / n - 0.5) * (l + debord * 2)
                    fr = self.h.random() * 0.035
                    ep = 0.035
                    ligne0.append(self.sommet((x, y0 + (y1 - y0) * f0 - fr + ep * 0.6, z + cote * ((p + debord) * (1 - f0) + 0.012))))
                    ligne1.append(self.sommet((x, y0 + (y1 - y0) * f1 + ep * 0.6, z + cote * (p + debord) * (1 - f1))))
                    dessous.append(self.sommet((x, y0 + (y1 - y0) * f0 - ep, z + cote * ((p + debord) * (1 - f0) - 0.03))))
                L = math.hypot(p, y1 - y0) / etages * 3.4
                teinte = PAILLE2 if (c == PAILLE and i % 2) else c
                for k in range(n):
                    q = [ligne0[k], ligne0[k + 1], ligne1[k + 1], ligne1[k]]
                    w = [(k * l / n * 3, 0), ((k + 1) * l / n * 3, 0), ((k + 1) * l / n * 3, L), (k * l / n * 3, L)]
                    b = [dessous[k], dessous[k + 1], ligne0[k + 1], ligne0[k]]
                    if cote < 0:
                        q, w, b = q[::-1], w[::-1], b[::-1]
                    self.face(q, w, teinte, m, 0.16)
                    self.face(b, [(k, 0), (k + 1, 0), (k + 1, 0.3), (k, 0.3)], SOMBRE, m)

    def pignon(self, x, p, y0, y1, c, m=TERRE, z=0.0):
        for s in (-1, 1):
            i = [self.sommet((x + s * 0.012, y0, z - p)), self.sommet((x + s * 0.012, y0, z + p)), self.sommet((x + s * 0.012, y1, z))]
            w = [(-p * 2, y0 * 2), (p * 2, y0 * 2), (0, y1 * 2)]
            self.face(i[::-1] if s > 0 else i, w[::-1] if s > 0 else w, c, m, net=True)

    def pierre(self, p, t, c=GRIS, n=1, m=PIERRE, aplat=1.0, os=None):
        """Un caillou : une boule taillée à facettes."""
        base = _ico(n)
        g = Vector((self.h.random(), self.h.random(), self.h.random())) * 50
        t = t if isinstance(t, (list, tuple)) else (t, t * 0.8 * aplat, t)
        rot = Matrix.Rotation(self.h.random() * 6.28, 3, 'Y')
        ids = []
        p = v3(p)
        for q in base[0]:
            k = 0.78 + 0.5 * noise.noise(q * 1.3 + g) + 0.1 * self.h.random()
            w = rot @ Vector((q.x * t[0] * k, q.y * t[1] * k, q.z * t[2] * k))
            ids.append(self.sommet(p + w))
        for f in base[1]:
            pts = [base[0][i] for i in f]
            self.face([ids[i] for i in f], [(q.x * t[0] * 4 + q.y * 0.3 + g.x, (q.z * t[2] + q.y * t[1]) * 4 + g.y) for q in pts], c, m, 0.14, net=True)

    def boule(self, p, t, c, m=FEUILLE, n=2, bosse=0.25, freq=1.6, nuance=0.1, e=2.5):
        """Une masse souple (feuillage, fourrure, neige) : une boule bosselée."""
        base = _ico(n)
        g = Vector((self.h.random(), self.h.random(), self.h.random())) * 50
        t = t if isinstance(t, (list, tuple)) else (t, t, t)
        p = v3(p)
        ids = []
        for q in base[0]:
            k = 1 + bosse * noise.noise(q * freq + g) * 2
            ids.append(self.sommet(p + Vector((q.x * t[0], q.y * t[1], q.z * t[2])) * k))
        for f in base[1]:
            pts = [base[0][i] for i in f]
            self.face([ids[i] for i in f], [(math.atan2(q.x, q.z) * t[0] * e + g.x, q.y * t[1] * e * 1.5 + g.y) for q in pts], c, m, nuance)

    def toile(self, a, b, c0, d0, c=PEAU_TENTE, m=CUIR, creux=0.05, n=5, ep=0.008, e=2.5, frange=0.0):
        """Une peau tendue entre quatre points (a-b en bas, d-c en haut), qui pend un peu ; visible des deux côtés."""
        a, b, c1, d = v3(a), v3(b), v3(c0), v3(d0)
        nrm = (b - a).cross(d - a).normalized()
        L, H = (b - a).length * e, (d - a).length * e
        for s in (1, -1):
            g = []
            for j in range(n + 1):
                for i in range(n + 1):
                    u, w = i / n, j / n
                    q = a.lerp(b, u).lerp(d.lerp(c1, u), w)
                    q = q + Vector((0, -1, 0)) * creux * math.sin(math.pi * u) * math.sin(math.pi * w) * (0.7 + 0.3 * abs(nrm.y)) + nrm * (creux * 0.6 * math.sin(math.pi * u) * (1 - w) + s * ep)
                    if j == 0 and frange:
                        q.y -= self.h.random() * frange
                    g.append(self.sommet(q))
            for j in range(n):
                for i in range(n):
                    k = [j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i]
                    w = [(i / n * L, j / n * H), ((i + 1) / n * L, j / n * H), ((i + 1) / n * L, (j + 1) / n * H), (i / n * L, (j + 1) / n * H)]
                    if s < 0:
                        k, w = k[::-1], w[::-1]
                    self.face([g[x] for x in k], w, c, m, 0.05)

    def corde(self, a, b, r=0.007, creux=0.05, n=5, c=CORDE):
        a, b = v3(a), v3(b)
        self.tube([a.lerp(b, i / n) - Vector((0, creux * math.sin(math.pi * i / n), 0)) for i in range(n + 1)], r, c, UNI, 4)

    # ── De petits ensembles, qui reviennent partout ──
    def tas(self, p, n=6, l=0.34, r=0.032, rot=0.0):
        with self.place(p, (0, rot, 0)):
            rang, y = n // 2, r
            while rang > 0:
                for k in range(rang):
                    d = (self.h.random() - 0.5) * 0.04
                    z = (k - (rang - 1) / 2) * r * 2.05
                    self.rondin((-l / 2 + d, y, z), (l / 2 + d, y, z), r * (0.88 + self.h.random() * 0.2), [BRUN, SOMBRE, 0x6B4A2E][self.h.randrange(3)], n=6)
                y += r * 1.75
                rang -= 1

    def panier(self, p, r=0.07, h=0.09, dedans=0xB23A2E, c=0xB98A4E):
        with self.place(p):
            self.tour([(r * 0.72, 0), (r * 0.95, h * 0.45), (r, h), (r * 0.86, h), (r * 0.8, h * 0.72)], c, OSIER, 9, e=5)
            self.tube([(math.cos(a) * r, h, math.sin(a) * r) for a in [k * math.pi / 4 for k in range(9)]], 0.008, SOMBRE, OSIER, 4)
            if dedans:
                for _ in range(9):
                    a, q = self.h.random() * 6.28, math.sqrt(self.h.random()) * r * 0.62
                    self.boule((math.cos(a) * q, h * 0.88 + self.h.random() * 0.012, math.sin(a) * q), r * 0.24, dedans, UNI, 0, 0, nuance=0.35)

    def pot(self, p, r=0.06, h=0.13, c=0xA8623A):
        with self.place(p):
            self.tour([(r * 0.55, 0), (r * 0.98, h * 0.35), (r, h * 0.55), (r * 0.62, h * 0.86), (r * 0.74, h), (r * 0.56, h), (r * 0.45, h * 0.8)], c, TERRE, 10, couleurs=[c, c, 0x6E3B24, c, c, 0x3A241A])

    def poisson(self, p, l=0.11, c=0x9AA7AD):
        with self.place(p):
            self.tube([(0, 0, 0), (0, -l * 0.25, 0), (0, -l * 0.55, 0), (0, -l * 0.85, 0)], [(0.004, 0.004), (0.02, 0.009), (0.016, 0.008), (0.003, 0.003)], c, UNI, 6)
            for s in (1, -1):
                i = [self.sommet((0.002 * s, -l * 0.8, 0)), self.sommet((0.002 * s, -l * 1.05, 0.022)), self.sommet((0.002 * s, -l * 1.05, -0.022))]
                self.face(i if s > 0 else i[::-1], [(0, 0), (1, 0), (1, 1)], 0x7C8A92, UNI)

    def crane(self, p, t=0.05, rot=0.0):
        with self.place(p, (0, rot, 0), t / 0.05):
            self.boule((0, 0, 0), (0.028, 0.03, 0.03), BLANC, UNI, 1, 0.1)
            self.tube([(0, -0.01, 0.01), (0, -0.045, 0.035)], [0.018, 0.01], BLANC, UNI, 5, BLANC)
            for s in (-1, 1):
                self.tube([(s * 0.02, 0.02, 0), (s * 0.06, 0.035, 0), (s * 0.075, 0.075, 0.01)], [0.01, 0.007, 0.001], 0xCFC3A8, UNI, 5)

    def fanion(self, p, h=0.6, l=0.2, t=0.12):
        with self.place(p):
            self.rondin((0, 0, 0), (0, h, 0), 0.013, SOMBRE, n=6, r2=0.009)
            self.toile((0.008, h - t - 0.02, 0), (l, h - t * 0.8, 0.03), (l * 0.96, h - 0.03, 0.02), (0.008, h - 0.02, 0), TRIBU, TISSU, 0.02, 4, 0.003)

    def feu(self, p=(0, 0, 0), r=0.13, braises=True):
        with self.place(p):
            for k in range(9):
                a = k / 9 * 6.28 + self.h.random() * 0.2
                self.pierre((math.cos(a) * r, 0.012, math.sin(a) * r), 0.032 + self.h.random() * 0.012, GRIS2)
            for k in range(5):
                a = k / 5 * 6.28 + 0.3
                self.rondin((math.cos(a) * r * 0.75, 0.015, math.sin(a) * r * 0.75), (math.cos(a) * 0.012, 0.085, math.sin(a) * 0.012), 0.015, 0x3A271C, n=6, bouts=SOMBRE)
            if braises:
                for k in range(6):
                    self.boule((math.cos(k * 1.05) * r * .3, 0.02, math.sin(k * 1.05) * r * .3), r * .17, BRAISE, LUEUR, 0, 0, nuance=.4)

    def chevilles(self, pts, r=0.012, c=CORDE):
        for p in pts:
            self.boule(p, r, c, UNI, 0, 0)


class _Repere:
    def __init__(self, piece, pos, rot, t):
        self.p, self.m = piece, Matrix.Translation(v3(pos)) @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Scale(t, 4)

    def __enter__(self):
        self.avant = self.p.repere
        self.p.repere = self.avant @ self.m
        return self.p

    def __exit__(self, *_):
        self.p.repere = self.avant


_ICO = {}


def _ico(n):
    if n not in _ICO:
        g = (1 + math.sqrt(5)) / 2
        s = [Vector(p).normalized() for p in [(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]]
        f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        for _ in range(n):
            cache, nf = {}, []

            def mil(a, b):
                k = (min(a, b), max(a, b))
                if k not in cache:
                    s.append(((s[a] + s[b]) / 2).normalized())
                    cache[k] = len(s) - 1
                return cache[k]
            for a, b, c in f:
                x, y, z = mil(a, b), mil(b, c), mil(c, a)
                nf += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
            f = nf
        _ICO[n] = (s, f)
    return _ICO[n]


# ── Vers Blender ────────────────────────────────────────────────────────────
def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


_RAYONS = None


def _rayons(n=40):
    global _RAYONS
    if _RAYONS is None:  # une demi-sphère bien répartie, plus dense vers la normale
        _RAYONS = []
        for i in range(n):
            u, a = (i + 0.5) / n, i * 2.399963
            r = math.sqrt(u)
            _RAYONS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    return _RAYONS


def objet(nom, piece, angle=38, sol=True, portee=0.45, ao=True, lisse=True):
    """Fait de la pièce un objet Blender : normales, matières, ombre des recoins."""
    me = bpy.data.meshes.new(nom)
    me.from_pydata([(p.x, -p.z, p.y) for p in piece.s], [], piece.f)
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    if lisse:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(angle))
        for q, net in zip(me.polygons, piece.net):
            if net:
                q.use_smooth = False
    uv, uv2 = me.uv_layers.new(name='UVMap'), me.uv_layers.new(name='Matiere')
    col = me.color_attributes.new(name='Couleur', type='FLOAT_COLOR', domain='CORNER')
    me.update()
    normales = [n.vector.copy() for n in me.corner_normals]
    if piece.normales:
        for li, l in enumerate(me.loops):
            if l.vertex_index in piece.normales:
                n = piece.normales[l.vertex_index][0]
                normales[li] = Vector((n.x, -n.z, n.y))
    arbre = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(q.vertices) for q in me.polygons]) if ao else None
    cache = {}
    for q in me.polygons:
        i = q.index
        couche = piece.mat[i] + 0.5 + (100 if piece.tri[i] else 0)
        for j, li in enumerate(q.loop_indices):
            uv.data[li].uv = piece.uv[i][j]
            col.data[li].color = (*piece.col[i], 1)
            o = 1.0
            if me.loops[li].vertex_index in piece.normales:
                o = piece.normales[me.loops[li].vertex_index][1]
            elif ao:
                n = normales[li]
                p = me.vertices[me.loops[li].vertex_index].co
                k = (me.loops[li].vertex_index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if k not in cache:
                    cache[k] = _recoin(arbre, p, n, sol, portee)
                o = cache[k]
            uv2.data[li].uv = (couche, o)
    me.validate()
    if piece.normales:
        me.normals_split_custom_set(normales)
    return ob


def _recoin(arbre, p, n, sol, portee):
    t = n.orthogonal().normalized()
    b = n.cross(t)
    noir = 0
    rayons = _rayons()
    for r in rayons:
        d = t * r.x + b * r.y + n * r.z
        o = p + n * 0.006
        touche = arbre.ray_cast(o, d, portee)
        dist = touche[3]
        if sol and d.z < -0.02:
            ds = max(o.z, 0) / -d.z
            if ds < portee and (dist is None or ds < dist):
                dist = ds
        if dist is not None:
            noir += 1 - 0.7 * dist / portee
    return max(0.12, 1 - noir / len(rayons))


def exporter(chemin, **plus):
    bpy.ops.export_scene.gltf(filepath=chemin, export_format='GLB', export_yup=True, export_apply=False, export_materials='NONE', export_normals=True, export_texcoords=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True, **plus)


def triangles(piece):
    return sum(len(f) - 2 for f in piece.f)
