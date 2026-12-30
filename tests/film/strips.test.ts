import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cutStrips } from '@/features/film/strips';

const points = (path: string) =>
  path
    .slice(1, -1)
    .split('L')
    .map((point) => point.split(' ').map(Number));

describe('cutStrips', () => {
  it('keeps the same cut for the same seed, and changes it for another', () => {
    const strips = [{ amount: 12 }, { amount: 6 }];
    assert.deepEqual(cutStrips(strips, 254, 17, 'a'), cutStrips(strips, 254, 17, 'a'));
    assert.notDeepEqual(cutStrips(strips, 254, 17, 'a'), cutStrips(strips, 254, 17, 'b'));
  });

  it('stays inside the bar, in order, even with many pieces in a month cell', () => {
    for (const [width, height] of [[42, 13], [42, 9], [254, 17], [326, 24]]) {
      for (let count = 1; count <= 10; count += 1) {
        const strips = Array.from({ length: count }, (_, index) => ({ amount: index === 0 ? 30 : 1 }));
        const middles = cutStrips(strips, width, height, `${count}`).map((path) => {
          const own = points(path);
          for (const [x, y] of own) {
            assert.ok(x >= 0 && x <= width, `${x} in ${width}`);
            assert.ok(y >= 0 && y <= height, `${y} in ${height}`);
          }
          return own.reduce((sum, [x]) => sum + x, 0) / own.length;
        });
        assert.equal(middles.length, count);
        middles.slice(1).forEach((middle, index) => assert.ok(middle > middles[index]));
      }
    }
  });

  it('gives a longer piece to more sets, and nothing to nothing', () => {
    const [long, short] = cutStrips([{ amount: 12 }, { amount: 4 }], 254, 17, 'a').map((path) => {
      const xs = points(path).map(([x]) => x);
      return Math.max(...xs) - Math.min(...xs);
    });
    assert.ok(long > short * 2);
    assert.deepEqual(cutStrips([], 254, 17, 'a'), []);
  });
});
