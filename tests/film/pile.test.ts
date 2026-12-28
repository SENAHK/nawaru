import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HOLD_RATIOS, pileHolds } from '../../src/features/film/pile';

const frame = { axis: 100, top: 10, bottom: 300 };

describe('pileHolds', () => {
  it('fills the space from top to bottom, in order', () => {
    const holds = [
      { name: 'edge', width: 100, rotation: 0, dx: 0 },
      { name: 'sloper-pink', width: 80, rotation: 0, dx: 10 },
      { name: 'pocket', width: 100, rotation: 0, dx: -10 },
    ];
    const placed = pileHolds(holds, frame);
    assert.equal(placed[0].top, 10);
    assert.ok(Math.abs(placed[2].top + placed[2].height - 300) < 1e-6);
    assert.ok(placed[0].top < placed[1].top && placed[1].top < placed[2].top);
    const gaps = [1, 2].map((i) => placed[i].top - placed[i - 1].top - placed[i - 1].height);
    assert.ok(Math.abs(gaps[0] - gaps[1]) < 1e-6);
  });

  it('centres each hold on the axis, moved by its offset', () => {
    const [hold] = pileHolds([{ name: 'sloper-pink', width: 80, rotation: 30, dx: 12 }], frame);
    assert.equal(hold.left + hold.width / 2, 112);
    assert.equal(hold.height, 80 * HOLD_RATIOS.sloper);
  });

  it('gives a turned hold the height it takes', () => {
    const below = (rotation: number) =>
      pileHolds(
        [
          { name: 'edge', width: 150, rotation, dx: 0 },
          { name: 'edge', width: 150, rotation: 0, dx: 0 },
        ],
        { axis: 0, top: 0, bottom: 150 },
      )[0];
    const middle = (hold: { top: number; height: number }) => hold.top + hold.height / 2;
    assert.ok(middle(below(30)) > middle(below(0)));
  });
});
