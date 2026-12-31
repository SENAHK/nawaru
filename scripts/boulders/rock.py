"""Climbing boulders as height fields, printed like assets/images/film/climbing.webp.

A shape builds a relief on a `Boulder` from its outline and its ridge lines; `shade`
lights it, `render` prints it with film grain and a white scissor-cut edge.
Lengths are in design units: a boulder is about 400 units long. See docs/boulders.md.
"""
import numpy as np
from matplotlib.path import Path
from PIL import Image, ImageDraw
from scipy.interpolate import LinearNDInterpolator, splev, splprep
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter as blur, label, map_coordinates
from scipy.spatial import cKDTree

SUPERSAMPLE = 2
LONG_SIDE = 880  # px of the full-size render
U = LONG_SIDE * SUPERSAMPLE / 440  # working px per design unit
EDGE = 6.5  # width of the white edge
MARGIN = 32  # room around the canvas for the white edge

# From the top left, toward the viewer: undersides fall in the shade.
LIGHT = np.array([-0.55, -0.60, 0.58])
LIGHT /= np.linalg.norm(LIGHT)

# Shadow to highlight, measured on climbing.webp.
OCHRE = [(27, 4, 0), (61, 26, 9), (88, 43, 20), (119, 64, 31), (161, 93, 48), (211, 136, 77), (246, 184, 116), (252, 226, 150), (254, 253, 183)]
OCHRE_AT = [0.0, 0.03, 0.12, 0.23, 0.38, 0.59, 0.81, 0.97, 1.0]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smooth_min(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def curve(points, step=5, smooth=True):
    """Points every `step` units along a line. Extra columns (heights) follow."""
    p = np.array(points, float)
    n = max(int(np.hypot(*np.diff(p[:, :2], axis=0).T).sum() / step), 2)
    if smooth and len(p) > 2:
        tck, _ = splprep(p.T, s=0, k=min(3, len(p) - 1))
        return np.array(splev(np.linspace(0, 1, n), tck)).T
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    at = np.linspace(0, run[-1], n)
    return np.stack([np.interp(at, run, column) for column in p.T], -1)


class Boulder:
    """A canvas of w x h units. Same seed, same image.

    `polish`, 0 to 1, turns broken rock into smooth granite: same silhouette and faces, calmer skin.
    `cracks=False` leaves out fissures, ledges and bedding lines, and changes nothing else.
    """

    def __init__(self, w, h, seed, polish=0.0, cracks=True):
        self.polish, self.cracks = polish, cracks
        self.shape = (int((h + 2 * MARGIN) * U), int((w + 2 * MARGIN) * U))
        self.y, self.x = np.mgrid[0:self.shape[0], 0:self.shape[1]] / U - MARGIN
        self.random = np.random.default_rng(seed)
        self.tone = np.ones(self.shape)  # colour of the rock, 1: pale
        self.dark = np.zeros(self.shape)  # 1: black, for cracks and caves

    def fractal(self, size, slope=2.0, stretch=(1, 1)):
        """Natural noise: large patches of `size` units, finer and finer details."""
        h, w = self.shape
        fy = np.fft.fftfreq(h)[:, None] * U * size * stretch[1]
        fx = np.fft.rfftfreq(w)[None] * U * size * stretch[0]
        gain = (1 + fx * fx + fy * fy) ** (-slope / 2)
        n = np.fft.irfft2(np.fft.rfft2(self.random.standard_normal(self.shape)) * gain, s=self.shape)
        return (n - n.mean()) / n.std()

    def outline(self, points, smooth=False, rough=2.5, holes=()):
        """Silhouette of the rock."""
        mask = np.zeros(self.shape)
        for sign, polygon in [(1, points), *((-1, hole) for hole in holes)]:
            p = np.array(polygon, float)
            if smooth:
                tck, _ = splprep(np.vstack([p, p[:1]]).T, s=0, per=True)
                loop = np.array(splev(np.linspace(0, 1, 700), tck)).T
                p = np.clip(loop, p.min(0) - 2, p.max(0) + 2)  # keeps the foot flat on the ground
            image = Image.new('L', self.shape[::-1])
            ImageDraw.Draw(image).polygon([tuple(q) for q in (p + MARGIN) * U], fill=1)
            mask += sign * np.asarray(image, float)
        signed = (distance_transform_edt(mask > 0.5) - distance_transform_edt(mask <= 0.5)) / U
        ground = self.y < np.array(points, float)[:, 1].max() - 2 + self.fractal(90, 3.0)
        parts, _ = label((blur(signed, 2 * U) + rough * self.fractal(55, 3.0) > 0) & ground)
        sizes = np.bincount(parts.ravel())[1:]
        self.mask = parts == 1 + sizes.argmax()
        self.depth = distance_transform_edt(self.mask) / U
        self.points = p if smooth and not holes else np.array(points, float)
        return self

    def relief(self, ridges, rim=6, warp=5, soft=1.6, shoulder=16, height=150):
        """Faces between the outline (at height `rim`) and ridge lines of (x, y, height) points."""
        loop = curve(np.vstack([self.points, self.points[:1]]), smooth=False)
        points = [np.c_[loop, np.full(len(loop), float(rim))]]
        points += [curve(line, smooth=False) if len(line) > 1 else np.array(line, float) for line in ridges]
        p = np.vstack(points)
        step = 4
        warp, fine = warp * (1 - 0.3 * self.polish), 2.4 + 0.9 * self.polish
        gx = self.x + warp * self.fractal(60, fine)  # broken, not ruled, ridges
        gy = self.y + warp * self.fractal(60, fine)
        z = LinearNDInterpolator(p[:, :2], p[:, 2], fill_value=rim)(gx[::step, ::step], gy[::step, ::step])
        z = blur(self.enlarge(z), soft * U)
        return smooth_min(z, self.dome(height, shoulder), 8)

    def dome(self, height, shoulder, power=2.0):
        t = np.clip(self.depth / shoulder, 0, 1)
        z = height * (1 - (1 - t) ** power) ** (1 / power)
        w = smoothstep(4, 30, self.depth)
        return z * (1 - w) + blur(z, 7 * U) * w

    def chisel(self, size, tilt, soft=1.2):
        """Broken rock: flat facets about `size` wide that meet along edges, sloping by about `tilt`."""
        h, w = self.shape[0] / U - 2 * MARGIN, self.shape[1] / U - 2 * MARGIN
        n = int((w + 400) * (h + 400) / size**2) + 4
        corners = self.random.uniform(-200, (w + 200, h + 200), (n, 2))
        gx, gy = self.x + size * 0.12 * self.fractal(size, 2.4), self.y + size * 0.12 * self.fractal(size, 2.4)
        z = LinearNDInterpolator(corners, self.random.normal(0, tilt * size * 0.75, n), fill_value=0)(gx[::4, ::4], gy[::4, ::4])
        return blur(self.enlarge(z), soft * U * (1 + 2 * self.polish)) * (1 - self.polish)

    def away(self, line, smooth=True, wander=1.5):
        """Distance to a line, and place along it from 0 to 1."""
        p = curve(np.array(line, float), 2, smooth)
        fine = 1.8 + self.polish  # a clean fissure in smooth rock
        gx, gy = self.x + wander * self.fractal(18, fine), self.y + wander * self.fractal(18, fine)
        d, i = cKDTree(p).query(np.c_[gx[::2, ::2].ravel(), gy[::2, ::2].ravel()])
        shape = gx[::2, ::2].shape
        return self.enlarge(d.reshape(shape)), self.enlarge((i / (len(p) - 1)).reshape(shape))

    def crack(self, z, line, width=2.2, deep=9, smooth=True, black=0.95):
        """A fissure, thinner at both ends."""
        d, t = self.away(line, smooth)  # drawn even without cracks: the next noises stay the same
        if not self.cracks:
            return z
        w = width * (0.35 + 0.65 * np.sqrt(np.clip(4 * t * (1 - t), 0, 1)))
        self.dark = np.maximum(self.dark, black * smoothstep(w, w * 0.35, d))
        return z - deep * np.exp(-((d / (w * 1.7)) ** 2))

    def step(self, z, line, drop, width=2.5, smooth=True):
        """A ledge: the rock below (or right of) the line sits `drop` lower, fading at a distance."""
        p = curve(np.array(line, float), 2, smooth)
        gx, gy = self.x + 2 * self.fractal(25, 1.9), self.y + 2 * self.fractal(25, 1.9)
        if not self.cracks:
            return z
        d, i = cKDTree(p).query(np.c_[gx[::3, ::3].ravel(), gy[::3, ::3].ravel()])
        i = np.clip(i, 1, len(p) - 2)
        way = p[i + 1] - p[i - 1]
        side = way[:, 0] * (gy[::3, ::3].ravel() - p[i, 1]) - way[:, 1] * (gx[::3, ::3].ravel() - p[i, 0])
        t = i / (len(p) - 1)
        s = np.sign(side) * d
        amount = smoothstep(-width, width, s) * np.exp(-np.clip(s, 0, None) / 55) * smoothstep(0, 0.12, t) * smoothstep(1, 0.88, t)
        return z - drop * blur(self.enlarge(amount.reshape(gx[::3, ::3].shape)), 0.8 * U)

    def hole(self, z, cx, cy, a, b, angle=0, deep=26, black=0.9):
        """A pocket or hueco: sharp upper lip, black bottom."""
        t = np.radians(angle)
        dx, dy = self.x - cx + 2 * self.fractal(20), self.y - cy + 2 * self.fractal(20)
        e = np.hypot((dx * np.cos(t) + dy * np.sin(t)) / a, (-dx * np.sin(t) + dy * np.cos(t)) / b)
        self.dark = np.maximum(self.dark, black * smoothstep(0.85, 0.45, e + 0.25 * dy / b))
        return z - deep * (1 - smoothstep(0.3, 1.05, e))

    def stain(self, amount=0.3, size=70, slope=1.7):
        """Pale and dark patches of weathered rock."""
        self.tone *= 1 - amount * smoothstep(-0.5, 1.5, self.fractal(size, slope))

    def streaks(self, amount=0.5, top=0, length=160, width=9):
        """Dark water runs falling from `top`."""
        n = self.fractal(width, 1.6, (1, 14))
        fall = smoothstep(top + length, top, self.y + 25 * self.fractal(30, 1.6, (1, 4)))
        self.tone *= 1 - amount * smoothstep(0.35, 1.5, n) * fall

    def beds(self, z, step, amount, angle=0, wave=5, tone=0.0):
        """Sedimentary layers (or gneiss bands), `step` units thick, leaning by `angle`."""
        t = np.radians(angle)
        v = (self.y * np.cos(t) - self.x * np.sin(t) + wave * self.fractal(120, 2.2)) / step + 0.2 * self.fractal(60, 2.8)
        year = np.floor(v).astype(int)
        f = v - year
        weight = self.random.uniform(0.15, 1, year.max() - year.min() + 1)[year - year.min()]
        tone, amount = tone * (1 - 0.6 * self.polish), amount * (1 - self.polish) * self.cracks
        self.tone *= 1 - tone * weight * smoothstep(0.35, 0.9, f)
        return z + amount * weight * smoothstep(0, 0.35, f) * (1 - smoothstep(0.72, 1, f))

    def enlarge(self, z):
        yy = np.arange(self.shape[0]) * z.shape[0] / self.shape[0]
        xx = np.arange(self.shape[1]) * z.shape[1] / self.shape[1]
        return map_coordinates(z, np.meshgrid(yy, xx, indexing='ij'), order=1, mode='nearest')


def shade(s, z, grit=1.0, bumps=1.0, contrast=3.9, exposure=-0.05):
    """Relief to a black and white print, 0 to 1. `grit`: crystals; `bumps`: weathering."""
    z = np.where(s.mask, z, 0)
    bumps, grit = bumps * (1 - s.polish), grit * (1 - 0.45 * s.polish)
    skin = bumps * (1.5 * s.fractal(30, 2.6) + 0.34 * s.fractal(6, 2.3)) + grit * 0.20 * s.fractal(1.6, 2.6)
    lit = z + skin
    gy, gx = np.gradient(blur(lit, 0.45 * U), 1 / U)
    normal = 1 / np.sqrt(gx**2 + gy**2 + 1)
    direct = np.clip((-gx * LIGHT[0] - gy * LIGHT[1] + LIGHT[2]) * normal, 0, 1)

    q = 4
    coarse, step = blur(z, 1.5 * U)[::q, ::q], q / U
    shadow, flat = np.zeros_like(coarse), np.hypot(LIGHT[0], LIGHT[1])
    yy, xx = np.mgrid[0:coarse.shape[0], 0:coarse.shape[1]].astype(float)
    for k in range(2, 90):
        over = map_coordinates(coarse, [yy + LIGHT[1] / flat * k, xx + LIGHT[0] / flat * k], order=1, mode='constant')
        shadow = np.maximum(shadow, (over - coarse - k * step * LIGHT[2] / flat) / (3 + 0.12 * k * step))
    shadow = blur(s.enlarge(np.clip(shadow, 0, 1)), 1.6 * U)

    hollow = np.clip((blur(z, 12 * U) - z) / 24, 0, 1) * smoothstep(4, 20, s.depth)
    bounce = np.clip((gx * 0.40 + gy * 0.30 + 0.85) * normal, 0, 1) ** 1.4
    v = (direct * (1 - 0.82 * shadow) + 0.50 * bounce) * (1 - 0.45 * hollow)
    clouds = 1 - 0.34 * smoothstep(-0.6, 1.7, s.fractal(38, 1.55))  # weathered film-like patches on the calm faces
    v = v * (0.30 + 0.70 * s.tone) * clouds + exposure
    if s.polish:  # crystals: black mica and pale feldspar
        crystals = s.fractal(1.5, 2.6)
        v = v - s.polish * 0.20 * smoothstep(1.0, 2.0, crystals) + s.polish * 0.10 * smoothstep(1.1, 2.1, -crystals)
    v = np.where(v > 0.80, 0.80 + (v - 0.80) * 0.6, v)
    v = 1 / (1 + np.exp(-(v - 0.60) * contrast))
    v = np.clip((v - 0.085) / 0.80, 0, 1)
    return v * (1 - s.dark)


def scissors(mask):
    """White edge cut by hand: short straight snips around the rock, never inside it."""
    import contourpy

    away = distance_transform_edt(~binary_fill_holes(mask)) / U
    line = max(contourpy.contour_generator(z=away).lines(EDGE + 1.5), key=len) / U

    def snip(p):  # Douglas-Peucker
        if len(p) < 3:
            return p
        way = p[-1] - p[0]
        n = np.hypot(*way)
        off = np.abs(way[0] * (p[:, 1] - p[0, 1]) - way[1] * (p[:, 0] - p[0, 0])) / n if n > 1e-6 else np.hypot(*(p - p[0]).T)
        i = off.argmax()
        return np.vstack([snip(p[: i + 1])[:-1], snip(p[i:])]) if off[i] > 3.2 else p[[0, -1]]

    image = Image.new('L', mask.shape[::-1])
    ImageDraw.Draw(image).polygon([tuple(q) for q in snip(line) * U], fill=255)
    return np.maximum(np.asarray(image) / 255.0, away < 3)


def render(s, v):
    """Full-size RGBA images: 'bw' and 'ochre'."""
    cut = scissors(s.mask)
    if max(cut[0].max(), cut[-1].max(), cut[:, 0].max(), cut[:, -1].max()) > 0:
        raise ValueError('The white edge is cut by the canvas: move the outline in, or enlarge the canvas')
    pad = 14 * SUPERSAMPLE

    def shrink(a):
        a = np.pad(a.astype(np.float32), pad)
        size = (a.shape[1] // SUPERSAMPLE, a.shape[0] // SUPERSAMPLE)
        return np.clip(np.asarray(Image.fromarray(a).resize(size, Image.LANCZOS)), 0, 1)

    shadow = blur(np.pad(cut, pad), 3.5 * U)
    shadow = np.roll(shadow, int(3 * U), 0)[pad:-pad, pad:-pad]
    v, alpha, cut, shadow = shrink(np.clip(v, 0, 1)), shrink(blur(s.mask.astype(float), 0.6 * U)), shrink(cut), shrink(shadow) * 0.22
    noise = s.random.standard_normal
    grain = blur(noise(v.shape), 0.9) * 3.0 + blur(noise(v.shape), 1.8) * 2.6
    grain /= grain.std()
    level = np.clip(v + grain * (0.035 + 0.30 * v * (1 - v)), 0, 1)
    images = {}
    for tint in ['bw', 'ochre']:
        if tint == 'bw':
            rgb = np.repeat(level[..., None] * 255, 3, -1)
        else:
            ramp = np.array(OCHRE, float)
            rgb = np.stack([np.interp(level, OCHRE_AT, ramp[:, i]) for i in range(3)], -1)
        rgb = rgb * alpha[..., None] + 255 * (1 - alpha[..., None])
        a = cut + shadow * (1 - cut)
        rgb = rgb * (cut / np.maximum(a, 1e-6))[..., None]
        image = Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).round().astype(np.uint8))
        images[tint] = image.crop(image.getchannel('A').point(lambda p: 255 * (p > 6)).getbbox())
    return images
