import { router } from 'expo-router';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { AppleSignInButton } from '@/components/apple-sign-in-button';
import type { SignIn } from '@/features/auth/use-sign-in';
import { ensureAccountData } from '@/sync/controller';
import { space, useTheme } from '@/theme';

import { AccountPage, FilmField } from './account-page';
import type { Hold } from './holds';
import { FilmButton } from './parts';

const EMAIL_HOLDS: Hold[] = [
  { name: 'pocket-purple', width: 118, rotation: 8, dx: 10 },
  { name: 'edge-red', width: 150, rotation: -5, dx: -6 },
  { name: 'sloper-orange', width: 98, rotation: 14, dx: 20 },
];

const CODE_HOLDS: Hold[] = [
  { name: 'edge-teal', width: 150, rotation: -5, dx: -4 },
  { name: 'sloper-pink', width: 98, rotation: -12, dx: 22 },
  { name: 'pocket-teal', width: 118, rotation: 6, dx: 0 },
];

/** S0a in the Film theme: email, then the code (or the password of the review account). */
export function FilmSignIn({ form }: { form: SignIn }) {
  const { colors } = useTheme();
  const error = form.error ? <AppText color="danger">{form.error}</AppText> : null;

  if (form.signedIn) {
    return (
      <AccountPage holds={EMAIL_HOLDS} pile={{ top: -24, bottom: 274 }} title={['Almost', 'there']} text="Getting your training data ready…">
        {form.adoptError ? (
          <>
            <AppText color="danger">{form.adoptError}</AppText>
            <FilmButton title="Try again" onPress={() => ensureAccountData()} />
          </>
        ) : (
          <ActivityIndicator color={colors.textPrimary} />
        )}
      </AccountPage>
    );
  }

  if (form.step === 'email') {
    return (
      <AccountPage
        holds={EMAIL_HOLDS}
        pile={{ top: -24, bottom: 274 }}
        title={['Sign in']}
        text="New or back again, we email you a code. No password."
        // No page below when this device already holds the data of an account.
        onBack={router.canGoBack() ? () => router.back() : undefined}>
        <FilmField
          label="Email"
          value={form.email}
          onChangeText={form.setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={form.sendCode}
        />
        <FilmButton title={form.busy ? 'Sending…' : 'Send code'} disabled={!form.emailReady} onPress={form.sendCode} />
        {error}
        {Platform.OS === 'ios' ? (
          <>
            <View style={styles.or}>
              <View style={[styles.line, { backgroundColor: colors.border }]} />
              <AppText variant="bodySm" color="textSecondary">
                or
              </AppText>
              <View style={[styles.line, { backgroundColor: colors.border }]} />
            </View>
            <AppleSignInButton onPress={form.continueWithApple} />
            <AppText variant="bodySm" color="textSecondary" style={styles.note}>
              Already have an account? Share the same email with Apple. Hiding it creates a new account.
            </AppText>
          </>
        ) : null}
      </AccountPage>
    );
  }

  const email = form.email.trim();
  if (form.step === 'password') {
    return (
      <AccountPage holds={CODE_HOLDS} pile={{ top: -20, bottom: 262 }} title={['Password']} text={`Enter the password of ${email}.`} onBack={form.changeEmail}>
        <FilmField
          label="Password"
          value={form.password}
          onChangeText={form.setPassword}
          placeholder="Password"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="done"
          onSubmitEditing={form.signInWithPassword}
        />
        <FilmButton title={form.busy ? 'Checking…' : 'Sign in'} disabled={!form.passwordReady} onPress={form.signInWithPassword} />
        {error}
      </AccountPage>
    );
  }

  return (
    <AccountPage holds={CODE_HOLDS} pile={{ top: -20, bottom: 262 }} title={['Check', 'your mail']} text={`Enter the code sent to ${email}.`} onBack={form.changeEmail}>
      <FilmField
        code
        label="Code"
        value={form.code}
        onChangeText={form.setCode}
        placeholder="000000"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        returnKeyType="done"
        onSubmitEditing={form.verify}
      />
      <FilmButton title={form.busy ? 'Checking…' : 'Sign in'} disabled={!form.codeReady} onPress={form.verify} />
      {error}
      <View>
        <FilmButton look="quiet" title="Send a new code" disabled={form.busy} onPress={form.sendCode} />
        <FilmButton look="quiet" title="Use another email" onPress={form.changeEmail} />
      </View>
    </AccountPage>
  );
}

const styles = StyleSheet.create({
  or: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginVertical: space[2] },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  note: { paddingHorizontal: space[1] },
});
