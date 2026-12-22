import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export type Remote<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

type RemoteOptions<T> = {
  /** Loads again when it changes; the previous data stays until the answer comes. */
  key?: string;
  /** Data already known, shown while the first load runs. */
  initial?: () => T | null;
};

/** Loads server data each time the screen comes into view. */
export function useRemote<T>(load: () => Promise<T>, { key, initial }: RemoteOptions<T> = {}): Remote<T> {
  const [data, setData] = useState<T | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      load()
        .then((result) => {
          if (cancelled) return;
          setData(result);
          setError(null);
        })
        .catch((failure: unknown) => {
          if (!cancelled) setError(failure instanceof Error ? failure.message : String(failure));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
      // `load` is a module function or stable callback; `attempt` and `key` force a reload.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [attempt, key]),
  );

  return { data, error, loading, reload: () => setAttempt((n) => n + 1) };
}
