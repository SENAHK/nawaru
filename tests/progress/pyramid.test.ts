import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPyramid, climbsOfLog, pyramidLevel, type Climb, type PyramidSet } from '../../src/features/stats/pyramid';

const set = (values: Partial<PyramidSet>): PyramidSet => ({
  setIndex: 1,
  roundIndex: null,
  itemIndex: null,
  grade: '6B',
  result: 'success',
  ...values,
});

const sends = (grade: string, count: number, sent = true): Climb[] =>
  Array.from({ length: count }, () => ({ grade, sent }));

describe('boulder pyramid', () => {
  it('counts each climb of a free session or of slots', () => {
    const climbs = climbsOfLog('free_duration', null, [
      set({ grade: null }),
      set({ setIndex: 2, grade: '7A' }),
      set({ setIndex: 3, grade: '7A', result: 'fail' }),
    ]);
    assert.deepEqual(climbs, [
      { grade: '7A', sent: true },
      { grade: '7A', sent: false },
    ]);
  });

  it('counts a boulder repeated in a circuit once', () => {
    // Finger transfer: 4 rounds of one boulder climbed 3 times.
    const transfer = [1, 2, 3, 4].flatMap((round) =>
      [1, 2, 3].map((item) =>
        set({
          setIndex: round,
          roundIndex: round,
          itemIndex: item,
          grade: round === 4 ? '6C' : '6B',
          result: round === 3 && item < 3 ? 'fail' : round === 4 ? 'fail' : 'success',
        }),
      ),
    );
    assert.deepEqual(climbsOfLog('circuit', 180, transfer), [
      { grade: '6B', sent: true },
      { grade: '6B', sent: true },
      { grade: '6B', sent: true },
      { grade: '6C', sent: false },
    ]);
    // 4x4: the same 4 boulders in every round.
    const fourByFour = [1, 2, 3, 4].flatMap((round) =>
      ['6A', '6A+', '6B', '6B+'].map((grade, index) =>
        set({ setIndex: round, roundIndex: round, itemIndex: index + 1, grade }),
      ),
    );
    assert.deepEqual(
      climbsOfLog('circuit', null, fourByFour).map((climb) => climb.grade),
      ['6A', '6A+', '6B', '6B+'],
    );
  });

  it('steps half grades in Font and whole grades in V', () => {
    assert.equal(pyramidLevel('7A', 'font')! - pyramidLevel('6C+', 'font')!, 1);
    assert.equal(pyramidLevel('V5', 'v_scale')! - pyramidLevel('V4', 'v_scale')!, 1);
    // A Font grade read on the V scale.
    assert.equal(pyramidLevel('7A', 'v_scale'), pyramidLevel('V6', 'v_scale'));
    assert.equal(pyramidLevel('??', 'font'), null);
  });

  it('builds the pyramid under the max and the next one', () => {
    const pyramid = buildPyramid(
      [...sends('7A', 1), ...sends('6C+', 2), ...sends('6C', 3), ...sends('6B+', 9), ...sends('5', 4)],
      'font',
    )!;
    assert.deepEqual(
      pyramid.tiers.map((tier) => [tier.label, tier.sent, tier.target, tier.missing]),
      [
        ['7A', 1, 1, 0],
        ['6C+', 2, 2, 0],
        ['6C', 3, 4, 1],
        ['6B+', 9, 8, 0],
      ],
    );
    assert.equal(pyramid.profile, 'building');
    assert.deepEqual(
      pyramid.next.map((tier) => [tier.label, tier.sent, tier.target, tier.missing]),
      [
        ['7A+', 0, 1, 1],
        ['7A', 1, 2, 1],
        ['6C+', 2, 4, 2],
        ['6C', 3, 8, 5],
      ],
    );
    assert.equal(pyramid.sends, 19);
    assert.equal(buildPyramid(sends('7A', 3, false), 'font'), null);
  });

  it('tells the profile of the pyramid', () => {
    const balanced = [...sends('7A', 1), ...sends('6C+', 2), ...sends('6C', 4), ...sends('6B+', 8)];
    assert.equal(buildPyramid(balanced, 'font')!.profile, 'balanced');
    // A 7A on two 6C: peak.
    assert.equal(buildPyramid([...sends('7A', 1), ...sends('6C+', 2), ...sends('6C', 1), ...sends('6B+', 8)], 'font')!.profile, 'peak');
    // Twice the base and almost nothing tried above: plateau.
    const wide = [...sends('7A', 1), ...sends('6C+', 4), ...sends('6C', 8), ...sends('6B+', 16)];
    assert.equal(buildPyramid(wide, 'font')!.profile, 'plateau');
    const trying = buildPyramid([...wide, ...sends('7A+', 3, false)], 'font')!;
    assert.deepEqual([trying.profile, trying.attemptsAbove], ['balanced', 3]);
  });
});
