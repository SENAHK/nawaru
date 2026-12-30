import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { justLogged } from '../../src/features/film/just-logged';

type Session = Parameters<typeof justLogged>[0];
const session = (states: Session['items'][number]['state'][], status: Session['status'] = 'in_progress'): Session => ({
  status,
  items: states.map((state, index) => ({ key: `e${index}`, state })),
});

describe('exercise just logged', () => {
  it('finds it, in order or not, with missed sets or not', () => {
    assert.equal(justLogged(session(['todo', 'todo']), session(['done', 'todo']))?.key, 'e0');
    assert.equal(justLogged(session(['todo', 'todo', 'todo']), session(['todo', 'partial', 'todo']))?.key, 'e1');
  });

  it('is null when there is nothing to move on to', () => {
    assert.equal(justLogged(session(['done', 'todo']), session(['done', 'done'], 'done')), null);
    assert.equal(justLogged(session(['todo', 'todo']), session(['done', 'todo'], 'done')), null);
  });

  it('is null for a skipped exercise', () => {
    assert.equal(justLogged(session(['todo', 'todo']), session(['skipped', 'todo'])), null);
  });

  it('is null for an edit or a cleared log', () => {
    assert.equal(justLogged(session(['done', 'todo']), session(['partial', 'todo'])), null);
    assert.equal(justLogged(session(['done', 'todo']), session(['todo', 'todo'])), null);
  });
});
