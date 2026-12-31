"""Draws climbing boulders. See docs/boulders.md.

python scripts/boulders/make.py                 every boulder, to scripts/boulders/out/
python scripts/boulders/make.py rhino hampi     only these
"""
import os

os.environ.setdefault('OMP_NUM_THREADS', '1')  # one process per boulder already

import argparse
from multiprocessing import Pool
from pathlib import Path

from PIL import Image

from rock import render
from shapes import BOULDERS

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out'
APP = HERE.parents[1] / 'assets/images/film'


def draw(name):
    try:
        images = render(*BOULDERS[name]())
    except ValueError as error:
        raise ValueError(f'{name}: {error}') from error
    for tint, image in images.items():
        image.save(OUT / f'{name}-{tint}.webp', quality=88, method=4)
    return name, image.size


def sheet(names):
    """The boulder of the app first, then the new ones."""
    files = [(APP / 'climbing-bw.webp', APP / 'climbing.webp'), *((OUT / f'{n}-bw.webp', OUT / f'{n}-ochre.webp') for n in names)]
    cell, columns = 360, min(7, len(files))
    rows = -(-len(files) // columns)
    page = Image.new('RGB', (cell * columns, cell * rows * 2), '#EFEFEC')
    page.paste('#161616', (0, cell * rows, page.width, page.height))
    for i, pair in enumerate(files):
        for half, file in enumerate(pair):
            image = Image.open(file).convert('RGBA')
            image.thumbnail((330, 330))
            x, y = i % columns * cell, (i // columns + half * rows) * cell
            page.paste(image, (x + (cell - image.width) // 2, y + (cell - image.height) // 2), image)
    page.save(OUT / 'sheet.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Draws climbing boulders.')
    parser.add_argument('names', nargs='*', metavar='boulder', help=', '.join(BOULDERS))
    names = parser.parse_args().names or list(BOULDERS)
    unknown = set(names) - set(BOULDERS)
    if unknown:
        parser.error(f'unknown boulder: {", ".join(sorted(unknown))}')
    OUT.mkdir(exist_ok=True)
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for name, (width, height) in pool.imap(draw, names, 1):
            print(f'{name}: {width} x {height}')
    sheet(names)
    print(f'Look at {OUT / "sheet.png"}')
