// Drafts kept on the phone until the server has them (src/features/coaching/draft-box.ts).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDraftBox, type DraftRecord } from '../../src/features/coaching/draft-box';
import { duplicateDraft, freeColor, newProgramDraft } from '../../src/features/coaching/program-draft';

const draft = (id: string, name = id) => ({ ...newProgramDraft({ id, enrollmentId: `${id}-enr` }, '2026-12-28', 'red'), name });

function setup() {
  const server = new Map<string, DraftRecord>();
  const world = { online: true, owner: 'mike' as string | null, stored: null as string | null, seen: null as string | null, time: 100, onWrite: () => {} };
  const open = () =>
    createDraftBox({
      storage: { get: () => world.stored, set: (value) => (world.stored = value) },
      cache: { get: () => world.seen, set: (value) => (world.seen = value) },
      transport: {
        async list() {
          if (!world.online) throw new Error('offline');
          return [...server.values()].filter((record) => record.deleted_at == null);
        },
        async write(record) {
          await Promise.resolve();
          world.onWrite();
          if (!world.online) throw new Error('offline');
          const before = server.get(record.id);
          if (!before || before.updated_at <= record.updated_at) server.set(record.id, record);
        },
      },
      owner: () => world.owner,
      now: () => world.time++,
    });
  return { server, world, open };
}

describe('draft box', () => {
  it('keeps several drafts, last edited first', async () => {
    const box = setup().open();
    box.save(draft('a'), null);
    box.save(draft('b'), 'lea');
    box.save(draft('a', 'A again'), null);
    const list = await box.list();
    assert.deepEqual(list.map((record) => [record.content.name, record.athlete_account_id]), [['A again', null], ['b', 'lea']]);
    assert.equal(box.status('a'), 'saved');
  });

  it('keeps an offline edit across a restart, then sends it', async () => {
    const { server, world, open } = setup();
    world.online = false;
    const box = open();
    box.save(draft('a'), null);
    assert.equal(box.status('a'), 'saving');
    await box.flush();
    assert.equal(box.status('a'), 'local');

    world.online = true;
    const restarted = open();
    assert.equal(restarted.waitingCount(), 1);
    assert.equal((await restarted.list()).length, 1);
    assert.equal(restarted.waitingCount(), 0);
    assert.ok(server.has('a'));
  });

  it('sends an edit made while the previous one was on its way', async () => {
    const { server, world, open } = setup();
    const box = open();
    world.onWrite = () => {
      world.onWrite = () => {};
      box.save(draft('a', 'second'), null);
    };
    box.save(draft('a', 'first'), null);
    await box.flush();
    assert.equal(server.get('a')?.content.name, 'second');
    assert.equal(box.waitingCount(), 0);
  });

  it('writes after a phone whose clock is ahead', async () => {
    const { server, open } = setup();
    server.set('a', { id: 'a', athlete_account_id: null, content: draft('a'), updated_at: 9_000, deleted_at: null });
    const box = open();
    await box.list();
    box.save(draft('a', 'newer'), null);
    await box.flush();
    assert.equal(server.get('a')?.content.name, 'newer');
  });

  it('hides a removed draft, and leaves the drafts of another account alone', async () => {
    const { server, world, open } = setup();
    const box = open();
    box.save(draft('a'), null);
    box.remove(draft('a'), null);
    assert.deepEqual(await box.list(), []);

    world.online = false;
    box.save(draft('b'), null);
    await box.flush();
    world.online = true;
    world.owner = 'someone else';
    assert.deepEqual(await box.list(), []);
    assert.equal(server.has('b'), false);
    world.owner = 'mike';
    assert.equal((await box.list()).length, 1);
  });
});

describe('draft box without network', () => {
  it('lists the drafts last seen, with what changed since', async () => {
    const { world, open } = setup();
    const box = open();
    box.save(draft('a'), null);
    box.save(draft('b'), null);
    await box.list();
    box.save(draft('a', 'A, sent after the list'), null);
    await box.flush();

    world.online = false;
    const restarted = open();
    restarted.remove(draft('b'), null);
    assert.deepEqual((await restarted.list()).map(({ content }) => content.name), ['A, sent after the list']);
    world.owner = 'someone else';
    await assert.rejects(restarted.list(), /offline/);
    world.owner = 'mike';
    restarted.forget();
    await assert.rejects(restarted.list(), /offline/);
  });
});

describe('draft helpers', () => {
  it('duplicates with new ids only', () => {
    let n = 0;
    const item = { id: 'i', exerciseId: 'ex:max-hang', dosage: { sets: 5 }, loadKg: 10, effortScale: 'rpe' as const, targetEffort: 8, notes: '' };
    const source = { ...draft('a', 'Fingers'), sessions: [{ id: 's', week: 1, day: 2, name: 'Hangs', notes: '', items: [item] }] };
    const copy = duplicateDraft(source, () => `new-${++n}`);
    assert.equal(copy.name, 'Fingers (copy)');
    assert.equal(new Set([copy.id, copy.enrollmentId, copy.sessions[0].id, copy.sessions[0].items[0].id]).size, 4);
    assert.ok([copy.id, copy.enrollmentId, copy.sessions[0].id, copy.sessions[0].items[0].id].every((id) => id.startsWith('new-')));
    copy.sessions[0].items[0].dosage.sets = 3;
    assert.equal(source.sessions[0].items[0].dosage.sets, 5);
  });

  it('picks a colour the client does not have', () => {
    const rows = [{ t: 'enrollment', r: { color: 'red' } }];
    assert.equal(freeColor(rows, ['red', 'blue']), 'blue');
    assert.equal(freeColor(rows, ['red']), 'red');
  });
});
