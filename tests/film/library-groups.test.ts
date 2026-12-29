import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  filterGear,
  gearOptions,
  groupMembers,
  isLibraryGroup,
  NO_GEAR,
  regionSections,
  searchSections,
} from '../../src/features/film/library-groups';
import type { LibraryExercise } from '../../src/features/library/filter';

const lats = { id: 'lats', name: 'Lats', region: 'back', role: 'primary' } as const;
const biceps = { id: 'biceps', name: 'Biceps', region: 'arms', role: 'primary' } as const;
const abs = { id: 'abs', name: 'Abs', region: 'core', role: 'primary' } as const;
const bar = { id: 'bar', name: 'Pull-up bar' };

const exercise = (id: string, name: string, overrides: Partial<LibraryExercise> = {}): LibraryExercise => ({
  id,
  name,
  category: 'strength',
  scheme: 'reps',
  muscles: [],
  equipment: [],
  favorite: false,
  ...overrides,
});

const library = [
  exercise('pull', 'Pull-ups', { muscles: [lats, biceps, { ...abs, role: 'secondary' }], equipment: [bar] }),
  exercise('plank', 'Plank', { muscles: [abs], favorite: true }),
  exercise('back', 'Back stretch', { category: 'mobility' }),
];
const ids = (items: LibraryExercise[]) => items.map((item) => item.id);

describe('Film library', () => {
  it('lists a category and the favorites by name, the recent ones in their order', () => {
    assert.deepEqual(ids(groupMembers(library, 'strength', [])), ['plank', 'pull']);
    assert.deepEqual(ids(groupMembers(library, 'favorites', [])), ['plank']);
    // An exercise that left the library is skipped.
    assert.deepEqual(ids(groupMembers(library, 'recent', ['pull', 'gone', 'back'])), ['pull', 'back']);
  });

  it('puts an exercise in the region of each primary muscle, never of a secondary one', () => {
    const sections = regionSections(library, null).map(({ title, data }) => [title, ids(data)]);
    assert.deepEqual(sections, [['Back', ['pull']], ['Arms', ['pull']], ['Core', ['plank']], ['Other', ['back']]]);
    assert.deepEqual(regionSections(library, 'arms').map(({ title, data }) => [title, ids(data)]), [['', ['pull']]]);
    assert.deepEqual(regionSections(library, 'legs'), []);
  });

  it('filters by equipment, or by none', () => {
    assert.deepEqual(gearOptions(library).map(({ name, count }) => [name, count]), [['No gear', 2], ['Pull-up bar', 1]]);
    assert.deepEqual(ids(filterGear(library, 'bar')), ['pull']);
    assert.deepEqual(ids(filterGear(library, NO_GEAR)), ['plank', 'back']);
    assert.equal(filterGear(library, null).length, 3);
  });

  it('searches names first, then muscles, regions and equipment', () => {
    const found = (query: string) => searchSections(library, query).map(({ key, data }) => [key, ids(data)]);
    assert.deepEqual(found('BACK'), [['name', ['back']], ['related', ['pull']]]);
    assert.deepEqual(found('biceps'), [['related', ['pull']]]);
    assert.deepEqual(found('pull'), [['name', ['pull']]]);
    assert.deepEqual(found('nothing'), []);
  });

  it('knows its pages', () => {
    assert.ok(isLibraryGroup('strength') && isLibraryGroup('recent'));
    // Retired category.
    assert.ok(!isLibraryGroup('conditioning') && !isLibraryGroup(undefined));
  });
});
