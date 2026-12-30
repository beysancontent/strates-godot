"""matieres.py — Les douze matières, calculées : relief (rouge, vert), clair-obscur (bleu). Une bande de tuiles de 256, qui se répètent sans couture."""
import numpy as np
from PIL import Image, ImageDraw

T = 256
rng = np.random.default_rng(7)
Y, X = np.mgrid[0:T, 0:T] / T


def bruit(fx, fy, octaves=4, k=0.5, g=0):
    """Du bruit doux qui se répète : `fx`, `fy` mailles sur la tuile."""
    r = np.random.default_rng(100 + g)
    s, a, tot = np.zeros((T, T)), 1.0, 0
    for o in range(octaves):
        nx, ny = fx * 2 ** o, fy * 2 ** o
        if max(nx, ny) > T // 2:
            break
        v = r.random((ny, nx))
        x, y = X * nx, Y * ny
        i, j = x.astype(int), y.astype(int)
        u, w = x - i, y - j
        u, w = u * u * (3 - 2 * u), w * w * (3 - 2 * w)
        b = lambda q, p: v[q % ny, p % nx]
        s += a * ((b(j, i) * (1 - u) + b(j, i + 1) * u) * (1 - w) + (b(j + 1, i) * (1 - u) + b(j + 1, i + 1) * u) * w)
        tot += a
        a *= k
    return s / tot


def cellules(n, g=0):
    """Distances aux deux points les plus proches, et numéro de la cellule."""
    r = np.random.default_rng(200 + g)
    P = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + r.random((n * n, 2))) / n
    d1, d2, q = np.full((T, T), 9.0), np.full((T, T), 9.0), np.zeros((T, T), int)
    for i, (px, py) in enumerate(P):
        dx, dy = np.abs(X - px), np.abs(Y - py)
        d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
        pres = d < d1
        d2 = np.where(pres, d1, np.minimum(d2, d))
        q = np.where(pres, i, q)
        d1 = np.where(pres, d, d1)
    return d1 * n, d2 * n, r.random(n * n)[q]


def norme(h):
    return (h - h.min()) / (h.max() - h.min())


def brins(n, larg, long, incl, g):
    """Des brins posés les uns sur les autres (chaume, herbe, poil), le long de v."""
    r = np.random.default_rng(300 + g)
    h, t = np.zeros((T, T)), np.full((T, T), 0.35)
    for k in range(n):
        x0, y0, L, p = r.random(), r.random(), long * (0.6 + 0.8 * r.random()), (r.random() - 0.5) * incl
        dy = (Y - y0) % 1
        dans = dy < L
        dx = (X - x0 - p * dy + 0.5) % 1 - 0.5
        prof = 1 - np.abs(dx) / larg
        z = (k / n) * 0.7 + 0.3 * np.clip(prof, 0, 1)
        ici = dans & (prof > 0)
        h = np.where(ici, z, h)
        t = np.where(ici, 0.45 + 0.5 * r.random() * (0.6 + 0.4 * np.clip(prof, 0, 1)) + 0.1 * dy / L, t)
    return h, t


def couche(h, t, relief):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * relief
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * relief
    n = 1 / np.sqrt(dx * dx + dy * dy + 1)
    t = t - t.mean() + 0.5
    return np.stack([(-dx * n + 1) / 2, (-dy * n + 1) / 2, np.clip(t, 0, 1)], -1)


def bois(g=1):
    v = bruit(3, 1, 3, g=g)
    fil = 0.5 + 0.5 * np.sin((X * 9 + v * 4.5) * 2 * np.pi)
    fin = bruit(64, 3, 2, g=g + 1)
    h = fil * 0.4 + fin * 0.6
    return couche(h, 0.35 + 0.28 * fil + 0.35 * (fin - 0.5) + 0.2 * bruit(2, 2, 3, g=5), 3)


def ecorce():
    d1, d2, _ = cellules(9, 3)
    f = bruit(18, 3, 4, g=11)
    h = norme(np.abs(f - 0.5)) ** 0.7
    return couche(h, 0.25 + 0.6 * h + 0.2 * bruit(3, 3, 3, g=12), 7)


def tissu():
    a = np.sin(X * 48 * np.pi * 2 / 2) * np.sign(np.sin(Y * 24 * np.pi * 2))
    b = np.sin(Y * 48 * np.pi * 2 / 2) * np.sign(np.sin(X * 24 * np.pi * 2))
    h = np.maximum(a, b)
    return couche(h, 0.5 + 0.12 * h + 0.35 * (bruit(4, 4, 4, g=21) - 0.5), 0.6)


def cuir():
    d1, d2, _ = cellules(26, 4)
    pli = bruit(3, 3, 5, g=31)
    h = np.clip(d2 - d1, 0, 0.4) * 1.2 + pli
    return couche(h, 0.5 + 0.9 * (pli - 0.5) + 0.12 * np.clip(d2 - d1, 0, 0.4), 2.2)


def pierre():
    a = bruit(4, 4, 6, 0.6, g=41)
    f = 1 - np.abs(bruit(5, 5, 4, g=42) - 0.5) * 2
    h = a - 0.35 * np.clip(f - 0.93, 0, 1) * 8
    lichen = np.clip((bruit(6, 6, 4, g=43) - 0.6) * 5, 0, 1)
    return couche(h, 0.5 + 1.0 * (a - 0.5) - 1.5 * np.clip(f - 0.95, 0, 1) + 0.12 * lichen, 6)


def terre():
    a = bruit(6, 6, 6, 0.65, g=51)
    d1, d2, r = cellules(20, 5)
    g = np.clip(0.3 - d1, 0, 1) * (r > 0.7)
    return couche(a + g * 1.4, 0.5 + 0.75 * (a - 0.5) + g * 0.8, 5)


def osier():
    n = 12
    rang = np.floor(Y * n)
    s = np.sin((X * n + (rang % 2) * 1.0) * np.pi)
    h = np.sqrt(np.abs(s)) * np.sin(((Y * n) % 1) * np.pi) ** 0.6 * np.where(s > 0, 1, 0.6)
    return couche(h, 0.15 + 0.6 * h + 0.2 * bruit(30, 6, 2, g=61), 3)


def feuille():
    r = np.random.default_rng(9)
    h, t = np.zeros((T, T)), np.full((T, T), 0.15)
    for k in range(420):
        x0, y0, a, L = r.random(), r.random(), r.random() * 6.28, 0.035 + 0.03 * r.random()
        dx, dy = (X - x0 + 0.5) % 1 - 0.5, (Y - y0 + 0.5) % 1 - 0.5
        u, w = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        f = 1 - (u / L) ** 2 - (np.abs(w) / (L * 0.5)) ** 1.5
        ici = f > 0
        h = np.where(ici, k / 420 * 0.8 + 0.2 * f, h)
        t = np.where(ici, 0.2 + 0.5 * k / 420 + 0.25 * r.random() + 0.12 * (w > 0), t)
    return couche(h, t, 3)


uni = couche(bruit(4, 4, 5, g=71), 0.5 + 0.5 * (bruit(5, 5, 5, g=72) - 0.5), 0.8)
ch, ct = brins(900, 0.008, 0.5, 0.05, 1)
fh, ft = brins(1500, 0.007, 0.16, 0.12, 2)
hh, ht = brins(1300, 0.008, 0.2, 0.25, 3)
tuiles = [uni, bois(), ecorce(), couche(ch, ct, 3), cuir(), tissu(), pierre(), terre(), osier(), couche(fh, ft, 2.5), feuille(), couche(hh, ht, 3)]


# ── Les feuillages : quatre images découpées, dessinées en grand puis réduites. Le clair est dans les couleurs, la découpe dans la transparence. Le pied est en haut de l'image (v = 0).
def feuillages():
    G = 1024
    r = np.random.default_rng(21)

    def feuille_(d, x, y, a, l, g, k):
        """Une feuille en amande : deux moitiés, l'une un peu plus claire."""
        ca, sa = np.cos(a), np.sin(a)
        def q(u, w):
            return (x + u * ca - w * sa, y + u * sa + w * ca)
        bord = [q(l * t, g * np.sin(np.pi * t ** 0.8)) for t in np.linspace(0, 1, 7)]
        autre = [q(l * t, -g * np.sin(np.pi * t ** 0.8)) for t in np.linspace(1, 0, 7)]
        n = int(255 * min(1, k))
        d.polygon(bord + autre, fill=(n, n, n, 255))
        n = int(255 * min(1, k * 1.16))
        d.polygon(bord + [q(l, 0), q(0, 0)], fill=(n, n, n, 255))

    def toile_(fond):
        im = Image.new('RGBA', (G, G), (fond, fond, fond, 0))
        return im, ImageDraw.Draw(im)
    lot = []
    # Un rameau feuillu, en touffe ronde au bord déchiqueté.
    im, d = toile_(120)
    for k in range(9):
        a = k * 0.7 + r.random() * 0.4
        d.line([(G / 2, G / 2), (G / 2 + np.cos(a) * G * 0.40, G / 2 + np.sin(a) * G * 0.40)], fill=(70, 62, 50, 255), width=9)
    n = 760
    pousses = [(k * 0.898, 0.62 + 0.38 * r.random()) for k in range(7)]  # sept pousses de longueurs inégales, et des jours entre elles
    for k in range(n):
        f = k / n
        b, long = pousses[k % 7]
        t = r.random() ** 0.7
        a, e = b + (r.random() - 0.5) * (1.15 - 0.55 * t), G * 0.43 * long * t
        feuille_(d, G / 2 + np.cos(a) * e, G / 2 + np.sin(a) * e, a + (r.random() - 0.5) * 2.4, G * (0.046 + 0.022 * r.random()), G * (0.013 + 0.007 * r.random()), 0.26 + 0.52 * f + 0.22 * r.random())
    lot.append(im)
    # Une branche de sapin : un axe, des rameaux en biais, des aiguilles.
    im, d = toile_(120)
    def aiguilles(x0, y0, a, L, l, k0):
        m = max(5, int(L / 9))
        for i in range(m):
            t = i / m
            x, y = x0 + np.cos(a) * L * t, y0 + np.sin(a) * L * t
            for s in (-1, 1):
                b = a + s * (0.75 + 0.25 * r.random())
                ll = l * (1 - 0.45 * t) * (0.8 + 0.4 * r.random())
                c = int(255 * min(1, k0 * (0.62 + 0.50 * r.random())))
                d.line([(x, y), (x + np.cos(b) * ll, y + np.sin(b) * ll)], fill=(c, c, c, 255), width=7)
        d.line([(x0, y0), (x0 + np.cos(a) * L, y0 + np.sin(a) * L)], fill=(96, 82, 64, 255), width=8)
    for i in range(13):
        t = i / 13
        for s in (-1, 1):
            aiguilles(G / 2, G * (0.02 + 0.80 * t), np.pi / 2 + s * (1.02 - 0.30 * t), G * 0.46 * (1 - t) ** 0.75 * (0.85 + 0.25 * r.random()) + 40, 46, 0.62 + 0.35 * t)
    aiguilles(G / 2, 4, np.pi / 2, G * 0.95, 50, 0.95)
    lot.append(im)
    # Une palme : une nervure et de longues folioles.
    im, d = toile_(140)
    for i in range(46):
        t = i / 46
        for s in (-1, 1):
            a = np.pi / 2 + s * (1.15 - 0.75 * t)
            feuille_(d, G / 2, G * (0.05 + 0.86 * t), a, G * 0.46 * np.sin(np.pi * min(1, 0.22 + 0.78 * t)) ** 0.7 * (0.9 + 0.15 * r.random()) + 30, 13, 0.55 + 0.30 * r.random())
    d.line([(G / 2, 0), (G / 2, G * 0.95)], fill=(205, 205, 170, 255), width=12)
    lot.append(im)
    # Une broussaille : de petites feuilles rares sur des brindilles qui montent.
    im, d = toile_(120)
    for k in range(17):
        a, L = np.pi / 2 + (r.random() - 0.5) * 2.0, G * (0.55 + 0.40 * r.random())
        x, y = G / 2 + (r.random() - 0.5) * G * 0.2, 0.0
        for i in range(22):
            x2, y2 = x + np.cos(a) * L / 22, y + np.sin(a) * L / 22
            d.line([(x, y), (x2, y2)], fill=(92, 78, 60, 255), width=7)
            x, y, a = x2, y2, a + (r.random() - 0.5) * 0.25
            if i > 3:
                for _ in range(2):
                    feuille_(d, x, y, a + (r.random() - 0.5) * 2.6, G * (0.040 + 0.02 * r.random()), G * 0.013, 0.42 + 0.35 * i / 22 + 0.25 * r.random())
    lot.append(im)
    return lot


def produire(chemin):
    im = np.concatenate(tuiles, 0)
    Image.fromarray((im * 255).astype(np.uint8)).save(chemin, quality=88, method=6)
    bande = Image.new('RGBA', (T, T * 4))
    for k, im in enumerate(feuillages()):
        # Le fond reprend la teinte moyenne des feuilles : pas de liseré autour de la découpe.
        plein = Image.new('RGBA', im.size, (118, 118, 112, 255))
        plein.alpha_composite(im)
        petit = plein.resize((T, T), Image.LANCZOS)
        petit.putalpha(im.getchannel('A').resize((T, T), Image.LANCZOS))
        bande.paste(petit, (0, T * k))
    bande.save(chemin.replace('matieres', 'feuillages'), quality=86, method=6, exact=True)


if __name__ == '__main__':
    import sys
    produire(sys.argv[1])
