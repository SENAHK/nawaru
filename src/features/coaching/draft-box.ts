// Program drafts of a coach (docs/sync.md §6): written on the phone first,
// then sent to the server, so an edit made without network is not lost. Pure:
// storage and network come from drafts.ts, or from the tests.

import type { ProgramDraft } from './program-draft';

export type DraftRecord = {
  /** Same as content.id: the id of the program once sent. */
  id: string;
  /** Client the coach has in mind, if any. */
  athlete_account_id: string | null;
  content: ProgramDraft;
  updated_at: number;
  deleted_at: number | null;
};

/** `saving`: on its way. `local`: the last attempt failed, kept on this phone. */
export type DraftStatus = 'saved' | 'saving' | 'local';

export type DraftBoxOptions = {
  storage: { get: () => string | null; set: (value: string) => void };
  /** Last answer of the server, shown when it cannot be reached. */
  cache?: { get: () => string | null; set: (value: string) => void };
  transport: { list: () => Promise<DraftRecord[]>; write: (record: DraftRecord) => Promise<void> };
  /** Signed-in account: records waiting for another one are left alone. */
  owner: () => string | null;
  now: () => number;
};

type Waiting = { owner: string; record: DraftRecord };

export function createDraftBox({ storage, cache, transport, owner, now }: DraftBoxOptions) {
  const waiting = new Map<string, Waiting>(readWaiting(storage.get()));
  /** Latest updated_at seen per draft: a new write is always more recent. */
  const seen = new Map<string, number>();
  const failed = new Set<string>();
  const listeners = new Set<() => void>();
  let running: Promise<void> | null = null;
  let edits = 0;

  const emit = () => listeners.forEach((listener) => listener());
  const persist = () => storage.set(JSON.stringify([...waiting]));
  const mine = () => [...waiting.values()].filter((entry) => entry.owner === owner());

  function readCache(): DraftRecord[] | null {
    try {
      const kept = JSON.parse(cache?.get() ?? 'null') as { owner: string; records: DraftRecord[] } | null;
      return kept && kept.owner === owner() ? kept.records : null;
    } catch {
      return null;
    }
  }
  const writeCache = (records: DraftRecord[]) => cache?.set(JSON.stringify({ owner: owner(), records }));

  async function sendWaiting() {
    const tried = new Set<Waiting>();
    for (;;) {
      const entry = mine().find((candidate) => !tried.has(candidate));
      if (!entry) return;
      tried.add(entry);
      const { id } = entry.record;
      try {
        await transport.write(entry.record);
        failed.delete(id);
        const kept = readCache();
        if (kept) writeCache([...kept.filter((record) => record.id !== id), entry.record]);
        // Edited again meanwhile: the newer copy goes at the next turn.
        if (waiting.get(id) === entry) {
          waiting.delete(id);
          persist();
        }
      } catch {
        failed.add(id);
      }
      emit();
    }
  }

  /** Sends what is waiting. Never throws: what fails stays on the phone. */
  function flush(): Promise<void> {
    running ??= sendWaiting().finally(() => {
      running = null;
    });
    return running;
  }

  function put(record: Omit<DraftRecord, 'updated_at'>) {
    const account = owner();
    if (!account) throw new Error('Sign in to keep drafts.');
    const updatedAt = Math.max(now(), (seen.get(record.id) ?? 0) + 1);
    seen.set(record.id, updatedAt);
    waiting.set(record.id, { owner: account, record: { ...record, updated_at: updatedAt } });
    persist();
    edits += 1;
    emit();
    void flush();
  }

  return {
    flush,

    save(content: ProgramDraft, athleteId: string | null) {
      put({ id: content.id, athlete_account_id: athleteId, content, deleted_at: null });
    },

    remove(content: ProgramDraft, athleteId: string | null) {
      put({ id: content.id, athlete_account_id: athleteId, content, deleted_at: now() });
    },

    /** Every draft, last edited first, with the edits still on this phone. Offline, the ones last seen. */
    async list(): Promise<DraftRecord[]> {
      await flush();
      let listed: DraftRecord[];
      try {
        listed = await transport.list();
        writeCache(listed);
      } catch (failure) {
        const kept = readCache();
        if (!kept) throw failure;
        listed = kept;
      }
      const records = new Map(listed.map((record) => [record.id, record]));
      for (const { record } of mine()) {
        const stored = records.get(record.id);
        if (!stored || record.updated_at >= stored.updated_at) records.set(record.id, record);
      }
      for (const record of records.values()) {
        seen.set(record.id, Math.max(record.updated_at, seen.get(record.id) ?? 0));
      }
      return [...records.values()]
        .filter((record) => record.deleted_at == null)
        .sort((a, b) => b.updated_at - a.updated_at);
    },

    /** Drops the offline copy (sign out). */
    forget: () => cache?.set('null'),

    /** Grows with each edit: a list on screen loads again when it changes. */
    edits: () => edits,

    waitingCount: () => mine().length,

    status(id: string): DraftStatus {
      if (!waiting.has(id)) return 'saved';
      return failed.has(id) ? 'local' : 'saving';
    },

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function readWaiting(text: string | null): [string, Waiting][] {
  try {
    const parsed: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(parsed) ? (parsed as [string, Waiting][]) : [];
  } catch {
    // A broken value cannot be recovered: start empty.
    return [];
  }
}
