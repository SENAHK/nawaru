import { Image } from 'expo-image';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { AppleSignInButton } from '@/components/apple-sign-in-button';
import { Halo } from '@/components/halo';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useSignIn, type SignIn } from '@/features/auth/use-sign-in';
import { FilmSignIn } from '@/features/film/sign-in';
import { ensureAccountData } from '@/sync/controller';
import { space, useTheme } from '@/theme';

const LOGO_SIZE = 120;

// S0a Sign in (docs/screens.md), with a code sent by email, or with Apple on
// iOS (docs/sync.md §5). Once signed in, the sync controller downloads the
// account's data or uploads this device's; the navigator then moves on to
// onboarding or the app by itself.
export default function SignInScreen() {
  const { film } = useTheme();
  const form = useSignIn();
  return film ? <FilmSignIn form={form} /> : <PlainSignIn form={form} />;
}

/** Signing back in on a device whose profile has another theme. */
function PlainSignIn({ form }: { form: SignIn }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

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
          <Image source={require('@/assets/images/logo.png')} contentFit="contain" style={styles.logo} />
          <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
            Nawaru
          </AppText>
          <AppText color="textSecondary" style={styles.centered}>
            {form.signedIn
              ? 'Getting your training data ready…'
              : form.step === 'email'
                ? 'Sign in with your email. We send you a code, no password needed.'
                : form.step === 'password'
                  ? `Enter the password of ${form.email.trim()}.`
                  : `Enter the code sent to ${form.email.trim()}.`}
          </AppText>
        </View>

        {form.signedIn ? (
          form.adoptError ? (
            <>
              <AppText color="danger">{form.adoptError}</AppText>
              <Button title="Try again" size="lg" onPress={() => ensureAccountData()} />
            </>
          ) : (
            <ActivityIndicator color={colors.accent} />
          )
        ) : form.step === 'email' ? (
          <>
            <TextField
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
            <Button
              title={form.busy ? 'Sending…' : 'Send code'}
              size="lg"
              disabled={!form.emailReady}
              onPress={form.sendCode}
            />
            {Platform.OS === 'ios' ? (
              <View style={styles.apple}>
                <AppleSignInButton onPress={form.continueWithApple} />
                <AppText variant="bodySm" color="textSecondary" style={styles.centered}>
                  Already have an account? Share the same email with Apple. Hiding it creates a new account.
                </AppText>
              </View>
            ) : null}
          </>
        ) : form.step === 'password' ? (
          <>
            <TextField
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
            <Button
              title={form.busy ? 'Checking…' : 'Sign in'}
              size="lg"
              disabled={!form.passwordReady}
              onPress={form.signInWithPassword}
            />
            <Button title="Use another email" variant="ghost" onPress={form.changeEmail} />
          </>
        ) : (
          <>
            <TextField
              value={form.code}
              onChangeText={form.setCode}
              placeholder="Code"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              returnKeyType="done"
              onSubmitEditing={form.verify}
            />
            <Button
              title={form.busy ? 'Checking…' : 'Sign in'}
              size="lg"
              disabled={!form.codeReady}
              onPress={form.verify}
            />
            <Button title="Send a new code" variant="ghost" disabled={form.busy} onPress={form.sendCode} />
            <Button title="Use another email" variant="ghost" onPress={form.changeEmail} />
          </>
        )}

        {form.error ? <AppText color="danger">{form.error}</AppText> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  logo: { width: LOGO_SIZE, height: LOGO_SIZE },
  root: { flex: 1 },
  content: { paddingHorizontal: space[4], gap: space[6] },
  heading: { alignItems: 'center', gap: space[2] },
  apple: { gap: space[2] },
  centered: { textAlign: 'center' },
});
