'use client';

import type ParseSdk from 'parse';
import { publicEnv } from '@/lib/env';

export type Parse = typeof ParseSdk;

let loading: Promise<Parse> | null = null;

/**
 * The Parse browser SDK, loaded on first use in the browser only. Requests pass
 * the session token explicitly, so the SDK never stores a "current user" in
 * localStorage (docs/06-architecture.md#authentication-keycloak--parse).
 */
export function loadParse(): Promise<Parse> {
  loading ??= import('parse').then((module) => {
    const Parse = ((module as { default?: Parse }).default ?? module) as Parse;
    // No JavaScript key: Parse Server here relies on sessions, CLPs and ACLs, not client keys.
    Parse.initialize(publicEnv.parseAppId, undefined as unknown as string);
    Parse.serverURL = publicEnv.parseServerUrl;
    Parse.liveQueryServerURL = publicEnv.parseLiveQueryUrl;
    return Parse;
  });
  return loading;
}

export const INVALID_SESSION_TOKEN = 209;

/** Parse's "object not found": gone, never there, or not for this member. */
const OBJECT_NOT_FOUND = 101;

export const isNotFound = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: number }).code === OBJECT_NOT_FOUND;

export function isSessionExpired(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: number }).code === INVALID_SESSION_TOKEN
  );
}
