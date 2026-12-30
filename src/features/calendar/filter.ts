import type { SessionSummary } from '@/db/queries/schedule';

/** Stands for the sessions outside any program. */
export const FREE = 'free';

/** Filters are kept as what is hidden, so new programs show up by default. */
export type Hidden = ReadonlySet<string>;

export const isShown = (session: Pick<SessionSummary, 'program'>, hidden: Hidden) => !hidden.has(session.program?.id ?? FREE);

/** The filter as a route parameter, and back. */
export const hiddenToParam = (hidden: Hidden) => [...hidden].join(',');
export const hiddenFromParam = (param: string | undefined): Hidden => new Set(param ? param.split(',') : []);
