import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { periodAt, periodIndex, releaseStep } from '@/features/calendar/period';

describe('periods', () => {
  it('numbers weeks one after the other, across years and clock changes', () => {
    const index = periodIndex('week', '2026-12-27');
    assert.deepEqual(periodAt('week', index), { start: '2026-12-21', from: '2026-12-21', to: '2026-12-27' });
    assert.equal(periodAt('week', index + 2).from, '2027-01-04');
    for (let week = index - 60; week < index + 60; week += 1) {
      assert.equal(periodIndex('week', periodAt('week', week).to), week);
    }
  });

  it('numbers months and bounds their grid with whole weeks', () => {
    const index = periodIndex('month', '2026-12-22');
    assert.deepEqual(periodAt('month', index), { start: '2026-12-01', from: '2026-11-30', to: '2027-01-03' });
    assert.equal(periodAt('month', index + 1).start, '2027-01-01');
    assert.equal(periodIndex('month', '2027-01-31'), index + 1);
  });
});

describe('releaseStep', () => {
  it('turns past half a page or on a flick, and cancels otherwise', () => {
    assert.equal(releaseStep(0.6, 0), 1);
    assert.equal(releaseStep(-0.6, 0), -1);
    assert.equal(releaseStep(0.3, 0), 0);
    assert.equal(releaseStep(0.15, 3), 1);
  });

  it('cancels when the finger comes back before lifting', () => {
    assert.equal(releaseStep(0.6, -2), 0);
    assert.equal(releaseStep(0.1, -5), 0);
  });
});
