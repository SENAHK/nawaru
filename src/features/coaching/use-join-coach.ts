import { useState } from 'react';

import { showToast } from '@/components/toast';
import { requestSync } from '@/sync/controller';

import { acceptCoachInvite, formatInviteCode, normalizeInviteCode } from './api';

const CODE_LENGTH = 8;

/** Joins a coach with their code (docs/screens.md, S14 and S0b). */
export function useJoinCoach(onJoined: () => void) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !busy && code.length === CODE_LENGTH;

  const join = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      // The server needs the athlete's profile, maybe created a moment ago.
      await requestSync();
      const { coach_name: coachName } = await acceptCoachInvite(code);
      // Brings the coach profile, then their programs as they write them.
      await requestSync();
      showToast(`${coachName} is now your coach`);
      onJoined();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return {
    code: code.length > 4 ? formatInviteCode(code) : code,
    setCode: (text: string) => setCode(normalizeInviteCode(text)),
    busy,
    ready,
    error,
    join,
  };
}
