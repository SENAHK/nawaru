// Device side of the sync (docs/sync.md §3): sends the outbox, pulls the
// exercise catalog then the account's data and applies them, and decides
// what happens to local data the first time an account signs in on this device.
// Network calls go through a SyncTransport so tests can use a local server.

import { sql } from 'drizzle-orm';

import type { Database } from '@/db/client';

import { catalogTables, isCatalogTable, isSyncedTable, syncedTables, type SyncedTable } from './tables';

type Row = Record<string, unknown>;
export type SyncChange = { t: SyncedTable; r: Row };
export type PullResult = { rows: { t: string; r: Row }[]; cursor: number };

export type SyncTransport = {
  push(changes: SyncChange[]): Promise<number>;
  pull(since: number): Promise<PullResult>;
  /** Catalog rows changed since the catalog cursor (the same for every account). */
  pullCatalog(since: number): Promise<PullResult>;
};

export type SyncState = {
  userId: string | null;
  pullCursor: number;
  catalogCursor: number;
  lastSyncAt: number | null;
  lastError: string | null;
  pending: number;
};

const PUSH_BATCH = 500;

export function readSyncState(db: Database): SyncState {
  const [row] = db.all<{
    user_id: string | null;
    pull_cursor: number;
    catalog_cursor: number;
    last_sync_at: number | null;
    last_error: string | null;
  }>(sql`select user_id, pull_cursor, catalog_cursor, last_sync_at, last_error from sync_state where id = 1`);
  const [{ n }] = db.all<{ n: number }>(sql`select count(*) as n from sync_outbox`);
  return {
    userId: row?.user_id ?? null,
    pullCursor: row?.pull_cursor ?? 0,
    catalogCursor: row?.catalog_cursor ?? 0,
    lastSyncAt: row?.last_sync_at ?? null,
    lastError: row?.last_error ?? null,
    pending: n,
  };
}

type StateUpdate = {
  userId?: string | null;
  pullCursor?: number;
  catalogCursor?: number;
  lastSyncAt?: number;
  lastError?: string | null;
};

function setState(db: Database, values: StateUpdate) {
  if ('userId' in values) db.run(sql`update sync_state set user_id = ${values.userId ?? null} where id = 1`);
  if (values.pullCursor !== undefined) db.run(sql`update sync_state set pull_cursor = ${values.pullCursor} where id = 1`);
  if (values.catalogCursor !== undefined) {
    db.run(sql`update sync_state set catalog_cursor = ${values.catalogCursor} where id = 1`);
  }
  if (values.lastSyncAt !== undefined) db.run(sql`update sync_state set last_sync_at = ${values.lastSyncAt} where id = 1`);
  if ('lastError' in values) db.run(sql`update sync_state set last_error = ${values.lastError ?? null} where id = 1`);
}

const columnsCache = new Map<string, Set<string>>();
function localColumns(db: Database, table: string): Set<string> {
  let columns = columnsCache.get(table);
  if (!columns) {
    columns = new Set(db.all<{ name: string }>(sql`select name from pragma_table_info(${table})`).map((r) => r.name));
    columnsCache.set(table, columns);
  }
  return columns;
}

/** Sends every queued row, in batches. A row changed again meanwhile stays queued. */
async function pushOutbox(db: Database, transport: SyncTransport): Promise<number> {
  const queued = db.all<{ table_name: string; row_id: string; queued_at: number }>(
    sql`select table_name, row_id, queued_at from sync_outbox`,
  );
  const order = new Map<string, number>(syncedTables.map((name, index) => [name, index]));
  queued.sort((a, b) => (order.get(a.table_name) ?? 99) - (order.get(b.table_name) ?? 99));

  let sent = 0;
  for (let start = 0; start < queued.length; start += PUSH_BATCH) {
    const batch = queued.slice(start, start + PUSH_BATCH);
    const changes: SyncChange[] = [];
    for (const entry of batch) {
      if (!isSyncedTable(entry.table_name)) continue;
      const [row] = db.all<Row>(
        sql`select * from ${sql.identifier(entry.table_name)} where id = ${entry.row_id}`,
      );
      if (row) changes.push({ t: entry.table_name, r: row });
    }
    if (changes.length > 0) await transport.push(changes);
    db.transaction((tx) => {
      for (const entry of batch) {
        tx.run(
          sql`delete from sync_outbox where table_name = ${entry.table_name} and row_id = ${entry.row_id} and queued_at <= ${entry.queued_at}`,
        );
      }
    });
    sent += changes.length;
  }
  return sent;
}

/**
 * Writes pulled rows in one transaction, outbox triggers silenced. A pulled
 * row replaces the local one only if it is at least as recent. A row that
 * cannot be written (e.g. a local unique constraint) is skipped, not fatal.
 */
export function applyPulled(db: Database, rows: PullResult['rows']): { applied: number; skipped: number } {
  let applied = 0;
  let skipped = 0;
  const order = new Map<string, number>(syncedTables.map((name, index) => [name, index]));
  const sorted = rows
    .filter((row) => isSyncedTable(row.t))
    .sort((a, b) => (order.get(a.t) ?? 0) - (order.get(b.t) ?? 0));

  db.transaction((tx) => {
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);
    tx.run(sql`update sync_state set applying = 1 where id = 1`);
    for (const { t, r } of sorted) {
      const known = localColumns(db, t);
      const columns = Object.keys(r).filter((column) => known.has(column));
      if (!columns.includes('id')) continue;
      const values = columns.map((column) => {
        const value = r[column];
        return typeof value === 'boolean' ? (value ? 1 : 0) : (value as string | number | null);
      });
      const updates = columns.filter((column) => column !== 'id');
      try {
        tx.run(
          sql`insert into ${sql.identifier(t)} (${sql.join(columns.map((c) => sql.identifier(c)), sql`, `)})
              values (${sql.join(values.map((v) => sql`${v}`), sql`, `)})
              on conflict (id) do update set ${sql.join(
                updates.map((c) => sql`${sql.identifier(c)} = excluded.${sql.identifier(c)}`),
                sql`, `,
              )}
              where excluded.updated_at >= ${sql.identifier(t)}.updated_at`,
        );
        applied += 1;
      } catch {
        skipped += 1;
      }
    }
    tx.run(sql`update sync_state set applying = 0 where id = 1`);
  });
  return { applied, skipped };
}

/**
 * Writes pulled catalog rows in one transaction. The server is the reference
 * for the catalog: its version always replaces the local one, whatever the
 * timestamps (the device never writes the catalog).
 */
export function applyCatalog(db: Database, rows: PullResult['rows']): { applied: number; skipped: number } {
  let applied = 0;
  let skipped = 0;
  const order = new Map<string, number>(catalogTables.map((name, index) => [name, index]));
  const sorted = rows
    .filter((row) => isCatalogTable(row.t))
    .sort((a, b) => (order.get(a.t) ?? 0) - (order.get(b.t) ?? 0));

  db.transaction((tx) => {
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);
    for (const { t, r } of sorted) {
      const known = localColumns(db, t);
      const columns = Object.keys(r).filter((column) => known.has(column));
      if (!columns.includes('id')) continue;
      const values = columns.map((column) => {
        const value = r[column];
        return typeof value === 'boolean' ? (value ? 1 : 0) : (value as string | number | null);
      });
      const updates = columns.filter((column) => column !== 'id');
      try {
        tx.run(
          sql`insert into ${sql.identifier(t)} (${sql.join(columns.map((c) => sql.identifier(c)), sql`, `)})
              values (${sql.join(values.map((v) => sql`${v}`), sql`, `)})
              on conflict (id) do update set ${sql.join(
                updates.map((c) => sql`${sql.identifier(c)} = excluded.${sql.identifier(c)}`),
                sql`, `,
              )}`,
        );
        applied += 1;
      } catch {
        skipped += 1;
      }
    }
  });
  return { applied, skipped };
}

/** Pulls and applies what changed in the catalog since the last time. */
async function pullCatalog(db: Database, transport: SyncTransport): Promise<number> {
  const { rows, cursor } = await transport.pullCatalog(readSyncState(db).catalogCursor);
  applyCatalog(db, rows);
  setState(db, { catalogCursor: cursor });
  return rows.length;
}

/**
 * One sync cycle: push the outbox, then pull the catalog, then the account's
 * data. The catalog comes first so that rows pointing at a new exercise find it.
 */
export async function syncOnce(db: Database, transport: SyncTransport): Promise<{ pushed: number; pulled: number }> {
  try {
    const pushed = await pushOutbox(db, transport);
    await pullCatalog(db, transport);
    const { rows, cursor } = await transport.pull(readSyncState(db).pullCursor);
    applyPulled(db, rows);
    setState(db, { pullCursor: cursor, lastSyncAt: Date.now(), lastError: null });
    return { pushed, pulled: rows.length };
  } catch (error) {
    setState(db, { lastError: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

/** Removes every synced row and the outbox (account change or sign-out). */
export function wipeAccountData(db: Database): void {
  db.transaction((tx) => {
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);
    tx.run(sql`delete from active_timer`);
    for (const table of [...syncedTables].reverse()) tx.run(sql`delete from ${sql.identifier(table)}`);
    tx.run(sql`delete from sync_outbox`);
    tx.run(sql`update sync_state set user_id = null, pull_cursor = 0 where id = 1`);
  });
}

/** Queues every local synced row for upload. */
function queueEverything(db: Database): void {
  const now = Date.now();
  db.transaction((tx) => {
    for (const table of syncedTables) {
      tx.run(
        sql`insert into sync_outbox (table_name, row_id, queued_at)
            select ${table}, id, ${now} from ${sql.identifier(table)} where true
            on conflict (table_name, row_id) do update set queued_at = excluded.queued_at`,
      );
    }
  });
}

/** Whether pulled rows hold an athlete profile (the account already has data). */
const hasAthlete = (rows: PullResult['rows']) =>
  rows.some((row) => row.t === 'user_profile' && !row.r.is_coach && row.r.deleted_at == null);

export type AdoptOutcome = 'same-account' | 'downloaded' | 'uploaded';

/**
 * Called after sign-in (docs/sync.md §3). Same account as before: nothing to
 * do. Otherwise, if the server already has data for this account, it replaces
 * the local data; if not, local data is queued and sent.
 */
export async function adoptAccount(db: Database, transport: SyncTransport, userId: string): Promise<AdoptOutcome> {
  const state = readSyncState(db);
  if (state.userId === userId) return 'same-account';
  if (state.userId != null) wipeAccountData(db);

  await pullCatalog(db, transport);
  const remote = await transport.pull(0);
  if (hasAthlete(remote.rows)) {
    wipeAccountData(db);
    applyPulled(db, remote.rows);
    setState(db, { userId, pullCursor: remote.cursor, lastSyncAt: Date.now(), lastError: null });
    return 'downloaded';
  }
  queueEverything(db);
  setState(db, { userId });
  await syncOnce(db, transport);
  return 'uploaded';
}
