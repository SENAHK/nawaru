import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { AppleSignInButton } from '@/components/apple-sign-in-button';
import { Halo } from '@/components/halo';
import { Illustration } from '@/components/illustrations';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { signInWithApple } from '@/sync/apple-sign-in';
import { ensureAccountData, useSyncStatus } from '@/sync/controller';
import { reviewAccountEmail } from '@/sync/config';
import { supabase } from '@/sync/supabase';
import { space, useTheme } from '@/theme';

// Sign-in with a code sent by email, or with Apple on iOS (docs/sync.md §5). Once signed
// in, the sync controller downloads the account's data or uploads this
// device's; the navigator then moves on to onboarding or the app by itself.
// Supabase codes are 6 to 10 digits long (project setting). The App Store
// review account signs in with a password instead (reviewAccountEmail).
const CODE_MIN = 6;
const CODE_MAX = 10;

const ILLUSTRATION_SIZE = 140;

export default function SignInScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useSyncStatus();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signedIn = status.auth === 'signed-in';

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

  const useAnotherEmail = () => {
    setStep('email');
    setCode('');
    setPassword('');
    setError(null);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { backgroundColor: colors.bg }]}>
      <Halo />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[8], paddingBottom: insets.bottom + space[6] },
        ]}>
        <View style={styles.heading}>
          <Illustration name="mountain" size={ILLUSTRATION_SIZE} />
          <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
            Nawaru
          </AppText>
          <AppText color="textSecondary" style={styles.centered}>
            {signedIn
              ? 'Getting your training data ready…'
              : step === 'email'
                ? 'Sign in with your email. We send you a code, no password needed.'
                : step === 'password'
                  ? `Enter the password of ${email.trim()}.`
                  : `Enter the code sent to ${email.trim()}.`}
          </AppText>
        </View>

        {signedIn ? (
          status.adoptError ? (
            <>
              <AppText color="danger">{status.adoptError}</AppText>
              <Button title="Try again" size="lg" onPress={() => ensureAccountData()} />
            </>
          ) : (
            <ActivityIndicator color={colors.accent} />
          )
        ) : step === 'email' ? (
          <>
            <TextField
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={sendCode}
            />
            <Button
              title={busy ? 'Sending…' : 'Send code'}
              size="lg"
              disabled={busy || !email.includes('@')}
              onPress={sendCode}
            />
            {Platform.OS === 'ios' ? (
              <View style={styles.apple}>
                <AppleSignInButton onPress={continueWithApple} />
                <AppText variant="bodySm" color="textSecondary" style={styles.centered}>
                  Already have an account? Share the same email with Apple. Hiding it creates a new account.
                </AppText>
              </View>
            ) : null}
          </>
        ) : step === 'password' ? (
          <>
            <TextField
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              autoComplete="current-password"
              returnKeyType="done"
              onSubmitEditing={signInWithPassword}
            />
            <Button
              title={busy ? 'Checking…' : 'Sign in'}
              size="lg"
              disabled={busy || password.length === 0}
              onPress={signInWithPassword}
            />
            <Button title="Use another email" variant="ghost" onPress={useAnotherEmail} />
          </>
        ) : (
          <>
            <TextField
              value={code}
              onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, CODE_MAX))}
              placeholder="Code"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              returnKeyType="done"
              onSubmitEditing={verify}
            />
            <Button
              title={busy ? 'Checking…' : 'Sign in'}
              size="lg"
              disabled={busy || code.length < CODE_MIN}
              onPress={verify}
            />
            <Button title="Send a new code" variant="ghost" disabled={busy} onPress={sendCode} />
            <Button title="Use another email" variant="ghost" onPress={useAnotherEmail} />
          </>
        )}

        {error ? <AppText color="danger">{error}</AppText> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: space[4], gap: space[6] },
  heading: { alignItems: 'center', gap: space[2] },
  apple: { gap: space[2] },
  centered: { textAlign: 'center' },
});
