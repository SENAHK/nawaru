// Native Sign in with Apple (docs/sync.md §5). Apple returns an identity
// token, which Supabase exchanges for a session.

import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';

import { supabase } from './supabase';

function isCancellation(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ERR_REQUEST_CANCELED';
}

/** Resolves without a session if the user closes the Apple sheet; throws on any other failure. */
export async function signInWithApple(): Promise<void> {
  if (!supabase) return;
  // Apple signs the hash; Supabase checks it against the raw value.
  const nonce = randomUUID();
  const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (isCancellation(error)) return;
    throw error;
  }
  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token. Try again.');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce,
  });
  if (error) throw error;

  // Apple gives the name on the first sign-in only: keep it in the account.
  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  if (fullName) {
    // A failure only means onboarding starts with an empty name.
    await supabase.auth.updateUser({ data: { full_name: fullName } });
  }
}
