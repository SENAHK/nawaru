"""Draws climbing holds. See docs/holds.md.

python scripts/holds/make.py                    every hold, to scripts/holds/out/
python scripts/holds/make.py plank pockets      only these
python scripts/holds/make.py crimp --install    also copies crimp to the app images
"""
import os

os.environ.setdefault('OMP_NUM_THREADS', '1')  # one process per hold already

import argparse
from multiprocessing import Pool
from pathlib import Path

from PIL import Image

from engine import TINTS, render
from shapes import DRAFTS, SHIPPED

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out'
APP = HERE.parents[1] / 'assets/images/film/holds'
APP_LONG_SIDE = 420
SHAPES = {**SHIPPED, **DRAFTS}


def file_name(name, tint):
    return f'{name}.webp' if tint == 'bw' else f'{name}-{tint}.webp'


def draw(name):
    images = render(*SHAPES[name]())
    for tint, image in images.items():
        size = [round(side * APP_LONG_SIDE / max(image.size)) for side in image.size]
        # Premultiplied resize, so the white edge stays clean.
        image.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA').save(OUT / file_name(name, tint), quality=80, method=6)
    return name, size


def sheet(names):
    """New holds under the first ones of the app, on the light and dark Film backgrounds."""
    rows = [('edge', APP), ('pocket', APP), ('sloper', APP), *((name, OUT) for name in names)]
    tints = ['bw', 'red', 'teal']
    cell, half = 300, 300 * len(tints)
    page = Image.new('RGB', (half * 2, cell * len(rows)), '#EFEFEC')
    page.paste('#161616', (half, 0, half * 2, page.height))
    for row, (name, folder) in enumerate(rows):
        for column, tint in enumerate(tints * 2):
            image = Image.open(folder / file_name(name, tint)).convert('RGBA')
            scale = 270 / max(image.size)
            image = image.resize([round(side * scale) for side in image.size], Image.LANCZOS)
            page.paste(image, (column * cell + (cell - image.width) // 2, row * cell + (cell - image.height) // 2), image)
    page.save(OUT / 'sheet.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Draws climbing holds.')
    parser.add_argument('names', nargs='*', metavar='hold', help=', '.join(SHAPES))
    parser.add_argument('--install', action='store_true', help='copy the named holds to the app images')
    parser.add_argument('--replace', action='store_true', help='with --install, overwrite images already in the app')
    args = parser.parse_args()
    unknown = set(args.names) - set(SHAPES)
    if unknown:
        parser.error(f'unknown hold: {", ".join(sorted(unknown))}')
    if args.install and not args.names:
        parser.error('--install needs the names of the holds')
    names = args.names or list(SHAPES)
    files = [file_name(name, tint) for name in names for tint in ['bw', *TINTS]]
    if args.install and not args.replace:
        there = [file for file in files if (APP / file).exists()]
        if there:
            parser.error(f'already in the app, add --replace to overwrite: {", ".join(there)}')

    OUT.mkdir(exist_ok=True)
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for name, (width, height) in pool.imap(draw, names, 1):
            print(f'{name}: {height} / {width},')
    sheet(names)
    print(f'Look at {OUT / "sheet.png"}')
    if args.install:
        for file in files:
            (APP / file).write_bytes((OUT / file).read_bytes())
        print(f'{len(files)} images copied to {APP}')
