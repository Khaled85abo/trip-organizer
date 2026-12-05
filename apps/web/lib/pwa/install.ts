'use client';

import { useSyncExternalStore } from 'react';

/**
 * Installing the app (docs/06-architecture.md#offline--pwa). Chromium offers
 * `beforeinstallprompt`, which the app keeps and replays when the member taps
 * "Add to home screen"; iOS has no prompt, only Safari's Share sheet, so the
 * app explains those two steps instead. The event can fire before any
 * component mounts, so it is caught here, once, by `listenForInstall`.
 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallState {
  /** Running from the home screen already. */
  installed: boolean;
  /** The browser can show its own install prompt. */
  canPrompt: boolean;
  /** iPhone or iPad: install through the Share sheet. */
  ios: boolean;
}

const SERVER: InstallState = { installed: false, canPrompt: false, ios: false };
let deferred: InstallPromptEvent | null = null;
let state: InstallState = SERVER;
const listeners = new Set<() => void>();

function update(next: Partial<InstallState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function standalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

let listening = false;
export function listenForInstall() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  update({ installed: standalone(), ios });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    update({ canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    update({ installed: true, canPrompt: false });
  });
  window
    .matchMedia('(display-mode: standalone)')
    .addEventListener('change', () => update({ installed: standalone() }));
}

/** Shows the browser's install prompt. Each prompt can be used once. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  update({ canPrompt: false });
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => SERVER,
  );
}
