"""Climbing holds as height fields, lit like the first holds of the Film theme.

A shape builds a height map `z` on a `Hold`; `shade` turns it into a black and
white print; `render` adds the grain, the tint and the white cut-out edge.
Lengths are in design units: a hold is about 400 units long. See docs/holds.md.
"""
import numpy as np
from matplotlib.path import Path
from PIL import Image
from scipy.interpolate import RBFInterpolator, splev, splprep
from scipy.ndimage import distance_transform_edt, gaussian_filter as blur, map_coordinates
from scipy.spatial import cKDTree

SUPERSAMPLE = 2
LONG_SIDE = 840  # px of the full-size render
U = LONG_SIDE * SUPERSAMPLE / 420  # working px per design unit
EDGE = 6.2  # width of the white cut-out edge


# --- Visual identity: changing these changes every hold ---------------------

# From the top left, toward the viewer.
LIGHT = np.array([-0.52, -0.62, 0.60])
LIGHT /= np.linalg.norm(LIGHT)

# Shadow to highlight, measured on the first holds of the app.
TINTS = {
    'orange': [(46, 12, 0), (83, 42, 10), (111, 65, 26), (198, 132, 61), (231, 180, 111), (245, 204, 136), (255, 224, 158)],
    'pink': [(60, 1, 23), (91, 25, 50), (116, 44, 71), (189, 90, 124), (226, 154, 178), (243, 193, 209), (255, 212, 227)],
    'purple': [(22, 7, 57), (49, 30, 85), (71, 50, 112), (129, 103, 175), (179, 158, 214), (201, 182, 231), (225, 206, 252)],
    'red': [(80, 6, 0), (110, 26, 8), (131, 38, 16), (175, 61, 33), (234, 131, 97), (248, 169, 136), (255, 200, 167)],
    'teal': [(0, 47, 40), (13, 73, 64), (26, 91, 80), (49, 130, 115), (128, 199, 183), (173, 227, 214), (208, 253, 241)],
}


# --- Small maths ------------------------------------------------------------

def smoothstep(a, b, x):
    """0 at a, 1 at b. Also works with a > b."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smooth_min(a, b, k):
    """Lower of two surfaces, with a rounded join k units wide."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


# --- Shapes -----------------------------------------------------------------

class Hold:
    """A canvas of w x h units. The seed fixes the skin: same seed, same image."""

    def __init__(self, w, h, seed):
        self.shape = (int(h * U), int(w * U))
        self.y, self.x = np.mgrid[0:self.shape[0], 0:self.shape[1]] / U
        self.random = np.random.default_rng(seed)
        self.rough = np.ones(self.shape)  # 1: gritty resin, 0: polished
        self.dark = np.zeros(self.shape)  # 1: black, for the bottom of holes
        self.mask = self.depth = None

    def outline(self, points, smooth=False, corner=6):
        """Cuts the hold: a polygon, or a closed curve when smooth. Leave 10 units around it."""
        p = np.array(points, float)
        if smooth:
            tck, _ = splprep(np.vstack([p, p[:1]]).T, s=0, per=True)
            p = np.array(splev(np.linspace(0, 1, 600), tck)).T
        grid = np.c_[self.x.ravel() * U, self.y.ravel() * U]
        inside = Path(p * U).contains_points(grid).reshape(self.shape).astype(float)
        self.mask = blur(inside, corner * U) > 0.5 if corner else inside > 0.5
        self.depth = distance_transform_edt(self.mask) / U  # distance to the outline
        return self

    def dome(self, height, shoulder, power=2.0):
        """Rounded volume: flat top, edges that fall over `shoulder` units."""
        t = np.clip(self.depth / shoulder, 0, 1)
        z = height * (1 - (1 - t) ** power) ** (1 / power)
        w = smoothstep(4, 26, self.depth)
        return z * (1 - w) + blur(z, 7 * U) * w

    def crest(self, line, heights, at, power=1.0, curved=True, soft=3.0, base=5, shoulder=26):
        """Two slopes on each side of a ridge line. `heights` are read at `at` (0 to 1) along it."""
        p, u = np.array(line, float), np.linspace(0, 1, 400)
        if curved:
            tck, _ = splprep(p.T, s=0)
            curve = np.array(splev(u, tck)).T
        else:
            run = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
            run /= run[-1]
            curve = np.c_[np.interp(u, run, p[:, 0]), np.interp(u, run, p[:, 1])]
        gx, gy = self.x[::4, ::4], self.y[::4, ::4]
        away, nearest = cKDTree(curve).query(np.c_[gx.ravel(), gy.ravel()])
        away = self._enlarge(away.reshape(gx.shape))
        along = blur(self._enlarge(u[nearest].reshape(gx.shape)), 9 * U)
        z = np.interp(along, at, heights) * (self.depth / (self.depth + away + 1e-3)) ** power
        return smooth_min(blur(z, soft * U) + base, self.dome(140, shoulder, 2), 10)

    def facets(self, corners, slopes, soft=2.2, base=10):
        """Flat faces, one per side of the outline, each rising with its own slope."""
        middle, z = np.mean(corners, 0), np.full(self.shape, 1e3)
        for i, slope in enumerate(slopes):
            p, q = np.array(corners[i]), np.array(corners[(i + 1) % len(corners)])
            side = (q - p) / np.hypot(*(q - p))
            inward = np.array([-side[1], side[0]])
            if np.dot(middle - p, inward) < 0:
                inward = -inward
            z = np.minimum(z, ((self.x - p[0]) * inward[0] + (self.y - p[1]) * inward[1]) * slope)
        return blur(z, soft * U) + base

    def through(self, points):
        """Smooth surface through (x, y, height) points."""
        a = np.array(points, float)
        gx, gy = self.x[::16, ::16], self.y[::16, ::16]
        z = RBFInterpolator(a[:, :2], a[:, 2])(np.c_[gx.ravel(), gy.ravel()])
        return self._enlarge(z.reshape(gx.shape))

    def ellipse(self, cx, cy, a, b, angle=0):
        """Distance to an ellipse: 0 in its middle, 1 on it. For cups, pockets and seams."""
        t = np.radians(angle)
        dx, dy = self.x - cx, self.y - cy
        return np.hypot((dx * np.cos(t) + dy * np.sin(t)) / a, (-dx * np.sin(t) + dy * np.cos(t)) / b)

    def bolt(self, z, cx, cy, r=8.5, depth=14):
        """Countersunk bolt hole. Keep it on one full face, away from ridges and edges."""
        away = np.hypot(self.x - cx, self.y - cy)
        level = z[int(cy * U), int(cx * U)]
        k = 1 / (1 + np.exp(np.clip((away - r) / 0.9, -50, 50)))
        self.dark = np.maximum(self.dark, 1 / (1 + np.exp(np.clip((away - r * 0.55) / 0.45, -50, 50))))
        self.rough *= 1 - 0.8 * (away < r * 1.1)
        return z * (1 - k) + (level - depth * 0.55 - (r - np.clip(away, 0, r)) * 0.7) * k

    def insert_bolt(self, z, cx, cy):
        """Main bolt of a wood or two-tone hold: finish it with `washer=(cx, cy, 15.5)`."""
        z = self.bolt(z, cx, cy, 22, 30)
        away = np.hypot(self.x - cx, self.y - cy)
        self.dark = 0.97 * smoothstep(8.2, 7.2, away)
        return z

    def noise(self, size):
        n = blur(self.random.standard_normal(self.shape), size * U)
        return n / n.std()

    def _enlarge(self, z):
        yy = np.arange(self.shape[0]) * z.shape[0] / self.shape[0]
        xx = np.arange(self.shape[1]) * z.shape[1] / self.shape[1]
        return map_coordinates(z, np.meshgrid(yy, xx, indexing='ij'), order=1, mode='nearest')


# --- Light ------------------------------------------------------------------

def shade(hold, z):
    """Height map to a contrasted black and white print, 0 to 1."""
    s = hold
    z = np.where(s.mask, z, 0)

    # Leathery resin skin: fine worms and soft bumps, calmer on steep walls.
    skin = s.noise(1.2) * 0.27 + s.noise(2.2) * 0.34 + s.noise(9) * 0.7
    a, b = np.gradient(blur(z, 1.5 * U), 1 / U)
    steep = 1 / (1 + 0.9 * (a * a + b * b))
    skinned = z + skin * blur(s.rough * steep, 1.5 * U)
    gy, gx = np.gradient(blur(skinned, 0.5 * U), 1 / U)
    normal = 1 / np.sqrt(gx**2 + gy**2 + 1)
    direct = (-gx * LIGHT[0] - gy * LIGHT[1] + LIGHT[2]) * normal

    # Cast shadow: march toward the light on a coarse grid.
    q = 4
    coarse = blur(z, 1.5 * U)[::q, ::q]
    shadow, step = np.zeros_like(coarse), q / U
    flat = np.hypot(LIGHT[0], LIGHT[1])
    yy, xx = np.mgrid[0:coarse.shape[0], 0:coarse.shape[1]].astype(float)
    for k in range(2, 60):
        over = map_coordinates(coarse, [yy + LIGHT[1] / flat * k, xx + LIGHT[0] / flat * k], order=1, mode='constant')
        shadow = np.maximum(shadow, (over - coarse - k * step * LIGHT[2] / flat) / (3 + 0.12 * k * step))
    shadow = blur(s._enlarge(np.clip(shadow, 0, 1)), 1.6 * U)

    hollow = np.clip((blur(z, 14 * U) - z) / 26, 0, 1) * (s.depth > 4)
    bounce = np.clip((gx * 0.45 + gy * 0.35 + 0.8) * normal, 0, 1) ** 1.5  # shadows keep their texture
    v = (np.clip(direct, 0, 1) * (1 - 0.8 * shadow) + 0.32 * bounce) * (1 - 0.35 * hollow)

    # Shine, on polished parts only.
    half = LIGHT + np.array([0, 0, 1])
    half /= np.linalg.norm(half)
    shine = np.clip((-gx * half[0] - gy * half[1] + half[2]) * normal, 0, 1) ** 60
    v = v + shine * (1 - np.clip(s.rough, 0, 1)) * 0.35 * (1 - shadow)

    # Film curve: near-white lit faces, deep black shadows, few mid greys.
    v = np.where(v > 0.78, 0.78 + (v - 0.78) * 0.6, v)
    v = 1 / (1 + np.exp(-(v - 0.60) * 6.2))
    v = np.clip((v - 0.045) / 0.87, 0, 1)
    speckle = np.clip(s.noise(1.3) - 0.35, 0, 2)
    v = v + 0.085 * speckle * np.clip(1 - v / 0.3, 0, 1) * np.clip(s.rough, 0.25, 1)
    return v * (1 - s.dark) * 0.975 + 0.025


# --- Materials --------------------------------------------------------------

def growth_rings(s, z, cx, cy, a, b, angle, step, wobble=1.0, bend=0.35):
    """Wood pigment, 0.2 to 1: ellipses around a heart, dark late wood, uneven years."""
    r = s.ellipse(cx, cy, a, b, angle) * 100 + (s.noise(34) * 5 + s.noise(12) * 1.1) * wobble - z * bend
    t = np.sign(r) * np.abs(r) ** 0.93 / step + 0.35 * s.noise(60)
    year = np.floor(t).astype(int)
    f, year = t - np.floor(t), year - year.min()
    weight = s.random.uniform(0.45, 1, year.max() + 2)[year]
    late = smoothstep(0.25, 0.86, f) * (1 - smoothstep(0.93, 1.0, f))
    fibre = blur(s.random.standard_normal(s.shape), (0.35 * U, 3 * U))
    return np.clip(1 - 0.86 * weight * late + 0.03 * fibre / fibre.std(), 0.2, 1)


def shade_with_grip(s, z, band, wood=None, washer=None):
    """Shades a hold with a black gritty strip (`band`, 0 to 1).

    The rest is varnished wood when `wood` (growth_rings) is given, else resin.
    """
    s.rough = 1 - 0.25 * band if wood is None else 0.07 + 0.75 * band
    holes, s.dark = s.dark, np.zeros(s.shape)
    v = shade(s, z + band * 1.1)
    speckle = s.noise(0.55)
    grit = np.clip(0.15 + 0.055 * speckle + 0.22 * (speckle > 2.3), 0.04, 1) / 0.42
    body = v
    if wood is not None:
        v = v + 0.15 * (1 - v) ** 3 * np.clip(s.depth / 16, 0, 1)  # the rings stay readable in the shade
        body = v * (0.12 + 0.88 * wood)
    v = body * (1 - band) + band * (v * 0.55 + 0.10) * grit
    if washer:
        cx, cy, r = washer
        away, a = np.hypot(s.x - cx, s.y - cy), np.arctan2(s.y - cy, s.x - cx)
        m = smoothstep(r, r - 1, away) * smoothstep(r * 0.52, r * 0.52 + 1, away)
        v = v * (1 - m) + m * (0.50 + 0.30 * np.cos(2 * (a + 2.2)) + 0.12 * np.cos(a - 0.8))
    return v * (1 - holes)


# --- Print ------------------------------------------------------------------

def render(hold, v, turn=0):
    """Full-size RGBA images by tint ('bw' and the five colours). `turn`: degrees, counterclockwise."""
    s = hold
    alpha = blur(s.mask.astype(float), 0.5 * U)
    rim = np.clip((EDGE - distance_transform_edt(~s.mask) / U) / 1.2, 0, 1)
    if max(rim[0].max(), rim[-1].max(), rim[:, 0].max(), rim[:, -1].max()) > 0:
        raise ValueError('The white edge is cut by the canvas: move the outline in, or enlarge the canvas')

    def shrink(a):
        size = (s.shape[1] // SUPERSAMPLE, s.shape[0] // SUPERSAMPLE)
        return np.clip(np.asarray(Image.fromarray(a.astype(np.float32)).resize(size, Image.LANCZOS)), 0, 1)

    v, alpha, rim = shrink(np.clip(v, 0, 1)), shrink(alpha), shrink(rim)
    grain = s.random.standard_normal(v.shape)
    grain = (grain + blur(s.random.standard_normal(v.shape), 0.8) * 2.6) / 1.7
    images = {}
    for tint in ['bw', *TINTS]:
        if tint == 'bw':
            grey = np.clip(v + grain * 0.028 * (0.35 + v * (1 - v) * 3), 0, 1)
            rgb = np.repeat(grey[..., None] * 255, 3, -1)
        else:
            # Softer than the black and white: a duotone never reaches black or white.
            level = np.clip(0.10 + 0.84 * v**0.9 + grain * 0.05, 0, 1)
            ramp = np.array(TINTS[tint], float)
            rgb = np.stack([np.interp(level, np.linspace(0, 1, 7), ramp[:, i]) for i in range(3)], -1)
        rgb = rgb * alpha[..., None] + 255 * (1 - alpha[..., None])
        image = Image.fromarray(np.dstack([rgb, rim * 255]).clip(0, 255).astype(np.uint8))
        if turn:
            # Premultiplied, so the white edge stays clean.
            image = image.convert('RGBa')
            bands = [b.rotate(turn, Image.BICUBIC, expand=True) for b in image.split()]
            image = Image.merge('RGBa', bands).convert('RGBA')
        left, top, right, bottom = image.getchannel('A').point(lambda a: 255 * (a > 5)).getbbox()
        margin = 0 if turn else 2
        images[tint] = image.crop(
            (max(left - margin, 0), max(top - margin, 0), min(right + margin, image.width), min(bottom + margin, image.height)))
    return images
