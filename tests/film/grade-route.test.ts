import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import { gradeBeside, gradeHold, routeHolds, routeX } from '../../src/features/film/grade-route';
import { boulderGrades } from '../../src/lib/grades';

const systems = ['font', 'v_scale'] as const;

describe('grade route', () => {
  it('has a photo for the hold of every grade', () => {
    for (const system of systems) {
      for (const grade of boulderGrades(system)) {
        assert.ok(existsSync(`assets/images/film/holds/${gradeHold(system, grade)}.webp`), `${system} ${grade}`);
      }
    }
    assert.deepEqual([gradeHold('font', '6B+'), gradeHold('v_scale', 'V7'), gradeHold('font', 'V7')], ['ridge-red', 'ridge-red', null]);
  });

  it('gives every grade its own hold, and every level of the route its own shape', () => {
    for (const system of systems) {
      const grades = boulderGrades(system);
      assert.equal(new Set(grades.map((grade) => gradeHold(system, grade))).size, grades.length, system);
      const shapes = routeHolds(system).map(({ hold }) => hold.split('-')[0]);
      assert.equal(new Set(shapes).size, shapes.length, system);
    }
  });

  it('brings a shape back only after seven others', () => {
    for (const system of systems) {
      const shapes = boulderGrades(system).map((grade) => gradeHold(system, grade)?.split('-')[0]);
      shapes.forEach((shape, index) => {
        const before = shapes.lastIndexOf(shape, index - 1);
        if (index > 0 && before >= 0) assert.ok(index - before >= 8, `${system} ${shape} at ${before} and ${index}`);
      });
    }
  });

  it('goes from the easiest grade to the hardest', () => {
    for (const system of systems) {
      const holds = routeHolds(system);
      const indexes = holds.map((hold) => hold.index);
      assert.deepEqual([indexes[0], indexes.at(-1)], [0, boulderGrades(system).length - 1]);
      assert.deepEqual(indexes, [...new Set(indexes)].sort((a, b) => a - b));
    }
    const font = routeHolds('font');
    assert.deepEqual([routeX(font, 0), routeX(font, 5), routeX(font, 8), routeX(font, 23)], [262, 330, 285, 286]);
  });

  it('steps along the scale and stops at its ends', () => {
    assert.deepEqual(
      [gradeBeside('font', '6C+', 1), gradeBeside('font', '3', -1), gradeBeside('v_scale', 'VB', 1), gradeBeside('v_scale', 'V17', 1)],
      ['7A', null, 'V0', null],
    );
  });
});
