'use server';

import { signIn, signOut } from '@/auth';

export async function signInWithKeycloak(redirectTo: string) {
  await signIn('keycloak', { redirectTo: safeRedirect(redirectTo) });
}

export async function signOutEverywhere(locale: string) {
  await signOut({ redirectTo: `/${encodeURIComponent(locale)}` });
}

/** Only same-site paths: never an open redirect. */
function safeRedirect(path: string): string {
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') ? path : '/';
}
