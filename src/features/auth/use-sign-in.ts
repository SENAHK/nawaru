import { useState } from 'react';

import { signInWithApple } from '@/sync/apple-sign-in';
import { reviewAccountEmail } from '@/sync/config';
import { useSyncStatus } from '@/sync/controller';
import { supabase } from '@/sync/supabase';

// Supabase codes are 6 to 10 digits long (project setting). The App Store
// review account signs in with a password instead (reviewAccountEmail).
const CODE_MIN = 6;
const CODE_MAX = 10;

/** State and actions of the sign-in screen, shared by its two looks. */
export function useSignIn() {
  const status = useSyncStatus();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();

  const sendCode = async () => {
    if (!supabase) return;
    if (normalizedEmail === reviewAccountEmail) {
      setError(null);
      setStep('password');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.auth.signInWithOtp({ email: normalizedEmail });
    setBusy(false);
    if (failure) setError(failure.message);
    else setStep('code');
  };

  const verify = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    if (failure) setError(failure.message);
  };

  const signInWithPassword = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: failure } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    setBusy(false);
    if (failure) setError(failure.message);
  };

  const continueWithApple = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithApple();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = () => {
    setStep('email');
    setCode('');
    setPassword('');
    setError(null);
  };

  return {
    step,
    busy,
    error,
    signedIn: status.auth === 'signed-in',
    /** The account's data could not be brought to this device. */
    adoptError: status.adoptError,
    email,
    setEmail,
    emailReady: !busy && email.includes('@'),
    sendCode,
    code,
    setCode: (text: string) => setCode(text.replace(/\D/g, '').slice(0, CODE_MAX)),
    codeReady: !busy && code.length >= CODE_MIN,
    verify,
    password,
    setPassword,
    passwordReady: !busy && password.length > 0,
    signInWithPassword,
    continueWithApple,
    changeEmail,
  };
}

export type SignIn = ReturnType<typeof useSignIn>;
