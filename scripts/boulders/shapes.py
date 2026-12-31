"""One function per boulder, after a real one. Each returns (boulder, print)."""
from functools import partial

import numpy as np

from rock import Boulder, shade, smooth_min, smoothstep


def columbia(**look):
    """Columbia Boulder, Camp 4, Yosemite (Midnight Lightning). Granite: tall block, overhanging face under a big lip."""
    s = Boulder(420, 400, 101, **look).outline([(40, 150), (70, 70), (150, 28), (262, 18), (352, 50), (398, 120), (396, 190), (366, 262), (342, 330), (300, 380), (170, 382), (92, 372), (70, 300), (48, 226)])
    z = s.relief([[(46, 160, 40), (120, 150, 104), (232, 164, 122), (330, 158, 96), (394, 150, 26)],
                  [(232, 164, 122), (222, 250, 88), (208, 378, 30)], [(150, 32, 14), (170, 90, 78)]])
    z = z + s.chisel(60, 0.16) + s.chisel(24, 0.08)
    z = s.crack(z, [(296, 172), (286, 214), (302, 246), (288, 300), (296, 352)], 2.4)
    z = s.step(z, [(80, 262), (140, 250), (206, 262)], 10)
    s.stain(0.35); s.streaks(0.6, 20, 230)
    return s, shade(s, z)


def grandpa():
    """Grandpa Peabody, Buttermilks, Bishop. Quartz monzonite: a giant egg, patina plates, undercut foot."""
    s = Boulder(370, 420, 102).outline([(48, 190), (66, 108), (112, 48), (180, 18), (246, 26), (304, 76), (338, 156), (346, 236), (322, 308), (276, 366), (214, 398), (150, 396), (104, 356), (66, 282)], smooth=True)
    z = s.relief([[(70, 230, 40), (130, 296, 96), (214, 312, 112), (322, 268, 40)], [(180, 30, 20), (176, 120, 108), (200, 220, 134), (214, 312, 112)]], soft=9, shoulder=80)
    plates = s.chisel(46, 0.10, 0.9)
    z = z + plates + 6 * smoothstep(0.1, 0.35, s.fractal(80, 3.0))
    z = s.crack(z, [(250, 60), (262, 130), (252, 206), (270, 262)], 1.8)
    s.stain(0.45, 60); s.streaks(0.35, 30, 160)
    return s, shade(s, z)


def mandala(**look):
    """The Mandala, Buttermilks, Bishop. A leaning prow, its edge catching the light."""
    s = Boulder(420, 380, 103, **look).outline([(24, 214), (60, 120), (130, 48), (214, 20), (300, 34), (372, 82), (400, 134), (352, 206), (306, 282), (290, 314), (272, 338), (248, 353), (218, 359), (150, 362), (66, 350), (30, 290)])
    z = s.relief([[(214, 28, 24), (252, 100, 104), (238, 190, 132), (204, 280, 104), (180, 356, 30)], [(396, 134, 14), (322, 146, 74), (252, 100, 104)]])
    z = z + s.chisel(50, 0.15) + s.chisel(20, 0.08)
    z = s.step(z, [(248, 190), (290, 204), (338, 196)], 9)
    z = s.crack(z, [(84, 268), (112, 226), (150, 204), (176, 156)], 1.8)
    s.stain(0.4); s.streaks(0.3, 30, 140)
    return s, shade(s, z)


def dreamtime(**look):
    """Dreamtime, Cresciano. Banded gneiss: a sharp block thrown forward over a 45 degree wall."""
    s = Boulder(420, 330, 104, **look).outline([(18, 120), (90, 50), (208, 16), (330, 34), (402, 88), (380, 150), (318, 214), (262, 286), (228, 312), (120, 312), (52, 296), (34, 210)])
    z = s.relief([[(24, 128, 30), (120, 128, 92), (246, 116, 128), (398, 92, 20)], [(246, 116, 128), (212, 214, 84), (178, 308, 26)]], soft=1.1)
    z = s.beds(z, 17, 4.5, -14, 6, 0.35) + s.chisel(40, 0.12)
    z = s.crack(z, [(110, 140), (128, 200), (112, 262)], 2.2)
    s.stain(0.3)
    return s, shade(s, z)


def lappnor(**look):
    """Burden of Dreams, Lappnor. Red granite: a low wedge, one clean 45 degree board."""
    s = Boulder(420, 270, 105, **look).outline([(20, 176), (58, 96), (150, 40), (268, 18), (370, 34), (402, 74), (370, 138), (322, 206), (290, 248), (120, 250), (40, 236)])
    z = s.relief([[(24, 180, 20), (110, 122, 74), (230, 92, 108), (340, 82, 86), (400, 76, 16)], [(110, 122, 74), (106, 246, 24)]], warp=3, soft=1.2)
    z = z + s.chisel(80, 0.07) + s.chisel(26, 0.05)
    z = s.crack(z, [(176, 160), (226, 150), (282, 158)], 2.0, 7)
    z = s.crack(z, [(210, 196), (262, 190)], 1.6, 6)
    s.stain(0.3, 90); s.streaks(0.35, 30, 120)
    return s, shade(s, z, grit=1.3)


def bowderstone():
    """Bowder Stone, Borrowdale. Andesite: a ship poised on its keel, two great roofs."""
    s = Boulder(420, 330, 106).outline([(16, 150), (70, 78), (158, 30), (250, 16), (338, 52), (404, 122), (372, 176), (304, 226), (252, 286), (226, 312), (176, 310), (150, 268), (96, 216), (34, 184)])
    z = s.relief([[(20, 156, 20), (110, 166, 96), (208, 186, 134), (310, 166, 98), (400, 126, 16)], [(208, 186, 134), (200, 308, 40)], [(250, 22, 16), (222, 100, 100), (208, 186, 134)]])
    z = z + s.chisel(44, 0.20) + s.chisel(18, 0.10)
    z = s.crack(z, [(262, 60), (278, 118), (262, 168)], 2.0)
    s.stain(0.45, 50); s.streaks(0.3, 20, 120)
    return s, shade(s, z)


def bilboquet():
    """Le Bilboquet, Cul de Chien. Sandstone: a dog's head on a thin neck, cracked at the base."""
    s = Boulder(390, 420, 107).outline([(22, 168), (40, 118), (104, 92), (136, 44), (212, 18), (302, 30), (362, 92), (374, 176), (346, 240), (300, 274), (292, 318), (316, 384), (110, 388), (140, 326), (142, 270), (96, 236), (40, 214)], rough=3)
    z = s.dome(112, 78) + 0.5 * s.relief([[(50, 158, 40), (140, 168, 84), (250, 176, 96), (356, 170, 30)]], soft=8)
    z = s.beds(z, 30, 7, 3, 7)
    z = s.crack(z, [(144, 304), (190, 296), (240, 306), (290, 300)], 2.6)
    z = s.hole(z, 118, 146, 15, 9, 8, 16)
    z = s.crack(z, [(40, 176), (90, 180), (134, 172)], 2.0)
    s.stain(0.35); s.streaks(0.25, 30, 160)
    return s, shade(s, z, grit=0.6)


def cul_de_chien():
    """Toit du Cul de Chien, Trois Pignons. Sandstone: a long roof held by one side, waves underneath."""
    s = Boulder(420, 310, 108).outline([(20, 104), (56, 46), (150, 20), (270, 18), (364, 44), (402, 116), (398, 214), (378, 288), (228, 292), (222, 236), (196, 190), (120, 166), (44, 146)], smooth=True, rough=1.6)
    z = s.relief([[(24, 112, 30), (110, 112, 92), (216, 124, 122), (310, 116, 110), (396, 130, 24)], [(216, 124, 122), (262, 196, 70), (282, 286, 30)]], soft=5, shoulder=40)
    z = s.beds(z, 24, 6, 4, 9)
    z = s.hole(z, 300, 218, 34, 20, -20, 30)
    z = s.hole(z, 344, 172, 13, 9, 0, 16)
    s.stain(0.35); s.streaks(0.4, 20, 130)
    return s, shade(s, z, grit=0.6)


def elephant():
    """L'Elephant, Larchant. Sandstone: the back, the head and the trunk down to the sand."""
    body = [(20, 300), (22, 220), (34, 140), (70, 80), (138, 58), (196, 26), (286, 16), (360, 48), (400, 118), (406, 210), (396, 302), (170, 306), (160, 252), (142, 206), (118, 192), (98, 222), (92, 302)]
    s = Boulder(420, 324, 109).outline(body, rough=3)
    z = s.relief([[(40, 160, 40), (120, 130, 90), (250, 120, 124), (396, 130, 40)], [(250, 120, 124), (262, 220, 100), (270, 300, 30)]], soft=8, shoulder=50) + 14 * np.exp(-(((s.x - 176 - 0.2 * (s.y - 130)) / 16) ** 2)) * smoothstep(230, 150, s.y) * -1
    z = s.beds(z, 34, 6, -4, 8)
    z = s.hole(z, 110, 126, 9, 6, 0, 10)
    z = s.crack(z, [(186, 70), (178, 120), (190, 176), (180, 226)], 2.4)
    s.stain(0.35); s.streaks(0.35, 30, 170)
    return s, shade(s, z, grit=0.6)


def marie_rose():
    """La Marie-Rose, Bas Cuvier. Sandstone: a rounded bulge over a small foot, polished slopers."""
    s = Boulder(420, 350, 110).outline([(26, 210), (40, 120), (100, 52), (190, 22), (290, 32), (366, 84), (398, 166), (384, 236), (340, 278), (318, 330), (110, 334), (88, 286), (42, 262)], smooth=True, rough=1.6)
    z = s.dome(128, 118) + 0.35 * s.relief([[(40, 236, 40), (150, 244, 104), (270, 240, 104), (386, 220, 40)]], soft=6)
    z = s.crack(z, [(48, 176), (130, 164), (226, 176), (320, 162), (384, 176)], 3.0, 12)
    z = s.step(z, [(60, 258), (170, 250), (280, 256), (360, 250)], 13)
    z = s.hole(z, 188, 126, 20, 9, -6, 11, 0.4)
    s.stain(0.35); s.streaks(0.3, 20, 170)
    return s, shade(s, z, grit=0.6)


def karma():
    """Karma, Franchard Cuisiniere. Sandstone: a leaning fin, one round arete from foot to top."""
    s = Boulder(330, 420, 111).outline([(30, 390), (44, 280), (76, 170), (120, 80), (186, 26), (248, 20), (292, 64), (306, 150), (296, 250), (300, 340), (290, 396), (160, 402)], smooth=True, rough=1.6)
    z = s.relief([[(214, 28, 24), (190, 110, 104), (166, 220, 128), (170, 320, 104), (176, 398, 30)]], soft=9, shoulder=46)
    z = s.beds(z, 52, 6, 8, 8)
    z = s.hole(z, 226, 190, 15, 10, 20, 14, 0.7)
    z = s.crack(z, [(182, 262), (232, 254), (294, 268)], 2.2)
    s.stain(0.4); s.streaks(0.35, 20, 210)
    return s, shade(s, z, grit=0.6)


def mushroom():
    """Mushroom Boulder, Hueco Tanks. Syenite: a wide cap over a short stem, riddled with huecos."""
    s = Boulder(420, 320, 112).outline([(18, 134), (48, 74), (128, 30), (232, 18), (334, 40), (396, 96), (402, 142), (352, 186), (298, 214), (300, 256), (320, 302), (92, 304), (110, 256), (100, 214), (60, 184)], rough=2.2)
    z = s.relief([[(24, 144, 24), (110, 150, 98), (220, 158, 128), (320, 148, 98), (398, 128, 20)], [(130, 226, 56), (208, 232, 74), (290, 226, 50)]], soft=5, shoulder=36)
    z = z + s.chisel(50, 0.10)
    for cx, cy, a, b, t in [(96, 118, 22, 13, -8), (168, 98, 15, 10, 5), (232, 124, 27, 16, 4), (308, 106, 19, 12, 10), (150, 182, 17, 9, 6), (252, 190, 15, 8, -6), (356, 128, 10, 7, 0), (196, 58, 9, 6, 0), (278, 66, 11, 7, 0), (212, 254, 12, 9, 0)]:
        z = s.hole(z, cx, cy, a, b, t, 24)
    s.stain(0.4, 55); s.streaks(0.3, 20, 130)
    return s, shade(s, z)


def rhino():
    """The Rhino, Rocklands. Orange sandstone: a lowered head, the horn in front, a clean flank."""
    s = Boulder(420, 330, 113).outline([(26, 216), (22, 150), (40, 128), (70, 150), (104, 124), (150, 66), (230, 26), (326, 24), (392, 70), (404, 170), (392, 262), (366, 312), (196, 314), (168, 270), (112, 254), (56, 250)], rough=2.0)
    z = s.relief([[(34, 200, 26), (110, 176, 78), (196, 146, 116), (292, 100, 118), (394, 84, 24)], [(196, 146, 116), (216, 226, 100), (212, 310, 28)], [(42, 140, 10), (56, 172, 34)]], soft=2.6)
    z = s.beds(z, 26, 5, -10, 6, 0.2) + s.chisel(56, 0.10)
    z = s.crack(z, [(250, 112), (286, 180), (276, 248), (300, 308)], 2.0)
    z = s.hole(z, 122, 164, 8, 5, -10, 9)
    s.stain(0.4); s.streaks(0.55, 24, 190)
    return s, shade(s, z, grit=0.7)


def livin_large(**look):
    """Livin' Large, Rocklands. Sandstone: a tower, one soaring arete between light and shade."""
    s = Boulder(280, 440, 114, **look).outline([(34, 400), (28, 300), (40, 190), (56, 90), (98, 34), (168, 18), (226, 48), (250, 130), (246, 240), (232, 330), (222, 414), (120, 422)])
    z = s.relief([[(150, 24, 24), (142, 100, 98), (150, 210, 122), (132, 320, 112), (128, 418, 34)]], soft=1.6)
    z = s.beds(z, 36, 5, 5, 6, 0.15) + s.chisel(54, 0.10)
    z = s.step(z, [(152, 184), (196, 176), (244, 190)], 9)
    z = s.crack(z, [(58, 330), (78, 276), (104, 246), (120, 196)], 2.0)
    s.stain(0.35); s.streaks(0.6, 20, 260)
    return s, shade(s, z, grit=0.7)


def techos():
    """Techos, Albarracin. Red sandstone: a flat top, a deep roof, honeycombs in its shade."""
    s = Boulder(420, 260, 115).outline([(16, 86), (60, 38), (170, 18), (300, 22), (384, 50), (404, 96), (366, 132), (330, 170), (316, 240), (96, 244), (104, 176), (62, 138)], rough=2.2)
    z = s.relief([[(20, 94, 22), (110, 106, 104), (220, 112, 126), (320, 104, 104), (400, 94, 20)], [(100, 172, 38), (210, 184, 56), (326, 172, 36)]], soft=2.4)
    z = s.beds(z, 15, 4.5, 2, 5, 0.25)
    for i in range(20):
        cx, cy = s.random.uniform(110, 316), s.random.uniform(140, 214)
        z = s.hole(z, cx, cy, s.random.uniform(5, 13), s.random.uniform(4, 8), s.random.uniform(-20, 20), 13, 0.85)
    s.stain(0.35); s.streaks(0.5, 16, 100)
    return s, shade(s, z, grit=0.7, exposure=0.0)


def castle_hill():
    """Kura Tawhiti, Castle Hill. Limestone: a smooth swollen dome, rain runnels, no edge anywhere."""
    s = Boulder(410, 400, 116).outline([(28, 330), (24, 230), (56, 140), (110, 84), (150, 30), (222, 18), (284, 52), (318, 120), (372, 176), (390, 270), (374, 352), (300, 380), (110, 382)], smooth=True, rough=1.0)
    z = s.dome(150, 150)
    for line in [[(168, 60), (150, 150), (118, 240), (104, 340)], [(232, 56), (240, 150), (222, 250), (232, 350)], [(286, 110), (310, 200), (300, 290), (316, 356)]]:
        d, t = s.away(line, wander=3)
        z = z - 17 * np.exp(-((d / 17) ** 2)) * smoothstep(0, 0.2, t)
    z = s.hole(z, 176, 292, 30, 15, -8, 22, 0.5)
    z = s.hole(z, 274, 232, 14, 9, 10, 14, 0.6)
    s.stain(0.3, 90); s.streaks(0.45, 20, 250, 13)
    return s, shade(s, z, grit=0.45, bumps=0.7)


def hampi():
    """Hampi, Karnataka. Granite: one round boulder balanced on another, peeling in shells."""
    s = Boulder(400, 420, 117).outline([(66, 130), (100, 58), (182, 20), (276, 24), (340, 78), (356, 150), (322, 214), (268, 250), (336, 262), (384, 312), (386, 396), (18, 400), (22, 330), (74, 278), (152, 256), (92, 206)], rough=3.5)
    top = np.hypot((s.x - 212) / 156, (s.y - 136) / 124)
    base = np.hypot((s.x - 202) / 215, (s.y - 372) / 128)
    dome = lambda e, h: h * np.sqrt(np.clip(1 - e**2, 0, 1))
    z = smooth_min(np.maximum(dome(top, 116), dome(base, 100)) + 8, s.dome(150, 40), 8)
    z = s.crack(z, [(120, 240), (180, 254), (240, 256), (310, 234)], 4.5, 14)
    z = s.step(z, [(160, 72), (214, 92), (292, 84)], 7) + s.chisel(90, 0.05)
    z = s.step(z, [(60, 296), (150, 284), (250, 300), (350, 290)], 8)
    s.stain(0.4, 60); s.streaks(0.55, 18, 150)
    return s, shade(s, z, grit=1.3)


def cacodemon(**look):
    """Cacodemon Boulder, Squamish (Dreamcatcher). Granite: a slab, then a leaning wall split by a rising rail."""
    s = Boulder(420, 360, 118, **look).outline([(20, 300), (34, 196), (80, 104), (156, 42), (256, 18), (346, 34), (400, 92), (398, 176), (372, 260), (352, 336), (190, 344), (50, 342)])
    z = s.relief([[(156, 46, 20), (168, 120, 96), (152, 220, 112), (150, 342, 32)], [(168, 120, 96), (270, 92, 112), (396, 100, 26)]], soft=1.4)
    z = z + s.chisel(70, 0.10) + s.chisel(24, 0.05)
    z = s.crack(z, [(164, 296), (214, 246), (270, 208), (330, 148), (388, 122)], 4.0, 14)
    z = s.step(z, [(176, 270), (232, 226), (300, 176), (380, 132)], 12)
    s.stain(0.35); s.streaks(0.5, 20, 170)
    return s, shade(s, z, grit=1.2)


def pebble():
    """The Pebble, Stanage Plantation. Gritstone: a blunt block, round breaks, a bulging nose."""
    s = Boulder(390, 390, 119).outline([(36, 340), (24, 240), (34, 140), (74, 66), (156, 26), (260, 22), (338, 62), (366, 140), (360, 230), (330, 300), (320, 366), (180, 372), (60, 370)], smooth=True, rough=1.8)
    z = s.relief([[(200, 26, 20), (206, 110, 116), (214, 210, 132), (196, 300, 98), (190, 368, 30)], [(34, 220, 24), (214, 210, 132), (358, 200, 26)]], soft=10, shoulder=56)
    z = s.beds(z, 44, 9, 3, 5)
    z = s.crack(z, [(30, 178), (120, 170), (220, 182), (362, 168)], 3.2, 11)
    z = s.crack(z, [(40, 282), (130, 290), (204, 280)], 2.6, 9)
    s.stain(0.4, 50); s.streaks(0.3, 24, 160)
    return s, shade(s, z, grit=1.4)


def horse_pens():
    """Horse Pens 40, Alabama. Sandstone: stacked bulges, all slopers, thin iron bands."""
    s = Boulder(400, 390, 120).outline([(40, 176), (34, 110), (78, 52), (160, 22), (256, 26), (334, 66), (366, 130), (342, 186), (350, 236), (330, 296), (284, 330), (270, 372), (128, 374), (108, 326), (66, 288), (58, 228)], smooth=True, rough=1.4)
    z = s.dome(116, 80)
    for y, h in [(110, 34), (238, 26), (330, 12)]:
        z = z + h * np.exp(-(((s.y - y - 8 * np.sin(s.x / 60)) / 40) ** 2))
    for y in (182, 292):
        z = s.crack(z, [(40, y), (140, y + 8), (250, y - 2), (360, y + 6)], 2.6, 9, black=0.8)
    bands = s.beds(z * 0, 9, 3.2, 6, 10, 0.3)
    z = z + bands * smoothstep(-0.3, 0.8, s.fractal(90, 2))
    s.stain(0.35); s.streaks(0.4, 24, 180)
    return s, shade(s, z, grit=0.8)


BOULDERS = {
    'columbia': columbia, 'grandpa': grandpa, 'mandala': mandala, 'dreamtime': dreamtime, 'lappnor': lappnor,
    'bowderstone': bowderstone, 'bilboquet': bilboquet, 'culdechien': cul_de_chien, 'elephant': elephant, 'marierose': marie_rose,
    'karma': karma, 'mushroom': mushroom, 'rhino': rhino, 'livinlarge': livin_large, 'techos': techos,
    'castlehill': castle_hill, 'hampi': hampi, 'cacodemon': cacodemon, 'pebble': pebble, 'horsepens': horse_pens,
}

# The selection, in smooth granite. Only cacodemon keeps its rail.
BOULDERS |= {
    f'{name}-granite': partial(BOULDERS[name], polish=0.8, cracks=name == 'cacodemon')
    for name in ['columbia', 'mandala', 'dreamtime', 'lappnor', 'livinlarge', 'cacodemon']
}
