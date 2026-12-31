"""One function per hold. Each returns (hold, print) or (hold, print, turn)."""
import numpy as np

from engine import U, Hold, blur, growth_rings, shade, shade_with_grip, smooth_min, smoothstep


def ridge():
    """Resin volume with one sharp ridge."""
    s = Hold(420, 276, 3).outline([(60, 14), (150, 20), (262, 110), (404, 236), (372, 262), (250, 222), (118, 178), (16, 120), (18, 60)], corner=9)
    z = s.crest([(48, 92), (120, 84), (200, 122), (290, 186), (384, 246)], [30, 66, 58, 16], [0, 0.3, 0.6, 1], curved=False, soft=2.4)
    for x, y in [(76, 38), (68, 122), (226, 176), (318, 184)]:
        z = s.bolt(z, x, y, 5.5, 10)
    return s, shade(s, z)


def crescent():
    """Resin crescent, scooped on one side. Turned as an image at the end."""
    s = Hold(400, 420, 8).outline(
        [(20, 190), (80, 86), (190, 24), (300, 14), (384, 84), (370, 112), (296, 170), (262, 250), (256, 340), (244, 402), (150, 398), (76, 330), (28, 250)],
        smooth=True, corner=3)
    z = s.crest([(196, 392), (204, 320), (210, 236), (234, 164), (298, 106), (372, 94)], [36, 84, 78, 22], [0, 0.45, 0.65, 1], power=0.9)
    z = s.bolt(z, 178, 150, 12, 18)
    for x, y in CRESCENT_BOLTS:
        z = s.bolt(z, x, y, 6.5, 11)
    return s, shade(s, z), 14


def stump():
    """Light resin with a black grip strip on top and a metal insert."""
    s = Hold(420, 316, 21).outline(
        [(16, 92), (74, 34), (170, 24), (270, 20), (350, 16), (396, 62), (402, 120), (372, 206), (290, 284), (210, 300), (110, 258), (36, 182)],
        smooth=True, corner=4)
    z = s.dome(66, 125)
    seam = 84 - 0.055 * s.x + 5 * np.sin(s.x / 60)
    band = smoothstep(0.8, -0.8, s.y - seam)
    z = s.insert_bolt(blur(z, 1.2 * U), 238, 134)
    for x, y in [(42, 150), (378, 146)]:
        z = s.bolt(z, x, y, 7.5, 12)
    # Not drawn: this hold began in wood, and the call keeps the skin of the shipped image.
    growth_rings(s, z, 182, 74, 150, 118, 6, 7.6)
    return s, shade_with_grip(s, z, band, washer=(238, 134, 15.5))


def pyramid():
    """Triangular volume, one bolt per face near its outer edge."""
    corners = np.array([(206, 16), (400, 330), (18, 300)], float)
    s = Hold(420, 352, 34).outline(corners, corner=11)
    z = smooth_min(s.facets(corners, [0.62, 0.70, 0.55]), s.dome(170, 26), 8)
    for i in range(3):
        p, q = corners[i], corners[(i + 1) % 3]
        inward = corners.mean(0) - (p + q) / 2
        x, y = p + 0.69 * (q - p) + inward / np.hypot(*inward) * 27
        z = s.bolt(z, x, y)
    return s, shade(s, z)


def plank():
    """Varnished wood edge, straight grain, black grip strip on top."""
    s = Hold(420, 176, 44).outline([(14, 22), (406, 14), (408, 126), (372, 162), (48, 164), (12, 130)], corner=15)
    below = s.y - (60 + 0.02 * s.x)
    band = smoothstep(0.8, -0.8, below)
    z = blur(s.dome(64, 34, 2.2) - 13 * smoothstep(-1, 16, below), 1.2 * U)
    for x, y in [(98, 112), (322, 114)]:
        z = s.bolt(z, x, y, 7.5, 12)
    return s, shade_with_grip(s, z, band, wood=growth_rings(s, z, 250, 120, 420, 58, 3, 8.0, 0.8, 0.2))


def pockets():
    """Example, not in the app: a body with two finger pockets."""
    s = Hold(420, 320, 6).outline([(16, 96), (90, 25), (230, 21), (330, 63), (404, 190), (388, 236), (280, 268), (180, 306), (110, 270), (40, 180)], smooth=True, corner=3)
    left, right = s.ellipse(158, 122, 64, 52, 18), s.ellipse(262, 176, 66, 54, 18)
    either = smooth_min(left, right, 0.22)
    z = s.dome(80, 88) + 9 * np.exp(-(((either - 1.12) / 0.2) ** 2))  # raised lip around the pockets
    s.rough = 0.35 + 0.75 / (1 + np.exp((either - 1.16) / 0.05))
    s.rough *= 1 - 0.85 * np.exp(-(((either - 1.02) / 0.17) ** 2))  # smooth lip
    for pocket in (left, right):
        z = z - 74 * (1 - smoothstep(0.35, 1.04, pocket))
        s.dark = np.maximum(s.dark, 0.96 * smoothstep(0.60, 0.40, pocket))
    z = blur(z, 1.2 * U)
    for x, y in [(62, 96), (262, 62), (356, 214), (170, 262)]:
        z = s.bolt(z, x, y, 9, 15)
    return s, shade(s, z)


CRESCENT_BOLTS = [(120, 72), (52, 250), (346, 72), (268, 232), (146, 350)]

# In the app, under these names (HoldShape in src/features/film/pile.ts).
SHIPPED = {'ridge': ridge, 'crescent': crescent, 'stump': stump, 'pyramid': pyramid, 'plank': plank}
# Tried here first. Move a hold to SHIPPED once it is in the app.
DRAFTS = {'pockets': pockets}
