'use client';

import { Share, Smartphone, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { AppMark } from '@/components/art/AppMark';
import { Button } from '@/components/ui/Button';
import { promptInstall, useInstallState, type InstallState } from '@/lib/pwa/install';

const DISMISSED = 'pwa-install-dismissed-at';
const QUIET_DAYS = 30;

/** Whether this device can add the app to its home screen, and it is not there yet. */
function installable(s: InstallState) {
  return !s.installed && (s.canPrompt || s.ios);
}

/** iOS has no install button: Safari's Share sheet does it, in two steps. */
function IosSteps() {
  const t = useTranslations('pwa');
  return (
    <p className="text-sm leading-relaxed text-text">
      {t.rich('iosSteps', {
        share: (chunks) => (
          <span className="whitespace-nowrap font-bold">
            <Share
              aria-hidden
              className="me-1 inline size-4 align-[-0.2em] text-primary"
              strokeWidth={2.25}
            />
            {chunks}
          </span>
        ),
        add: (chunks) => <span className="font-bold">{chunks}</span>,
      })}
    </p>
  );
}

function useDismissed(): [boolean, () => void] {
  const [dismissedNow, setDismissedNow] = useState(false);
  const stored = useSyncExternalStore(
    () => () => undefined,
    () => {
      const at = Number(localStorage.getItem(DISMISSED) ?? 0);
      return Date.now() - at < QUIET_DAYS * 24 * 3600_000;
    },
    // Hidden until the browser can tell: nothing flashes in and out.
    () => true,
  );
  return [
    stored || dismissedNow,
    () => {
      localStorage.setItem(DISMISSED, String(Date.now()));
      setDismissedNow(true);
    },
  ];
}

/**
 * "Keep your trip one tap away": a soft card on the trip list that offers to
 * add the app to the home screen. Not now hides it for a month; the Settings
 * sheet keeps the option.
 */
export function InstallCard() {
  const t = useTranslations('pwa');
  const tApp = useTranslations('app');
  const install = useInstallState();
  const [dismissed, dismiss] = useDismissed();
  if (dismissed || !installable(install)) return null;
  return (
    <section
      aria-labelledby="install-title"
      className="card relative flex items-start gap-4 p-4 pe-12 motion-safe:animate-[fade-in_300ms_ease-out] sm:p-5 sm:pe-14"
    >
      <AppMark className="size-12 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 id="install-title" className="text-lg font-extrabold leading-snug text-text">
          {t('title')}
        </h2>
        <p className="text-sm text-text-muted">{t('body', { app: tApp('name') })}</p>
        {install.canPrompt ? (
          <Button className="self-start" onClick={() => void promptInstall()}>
            <Smartphone aria-hidden className="size-4" />
            {t('install')}
          </Button>
        ) : (
          <IosSteps />
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('dismiss')}
        title={t('dismiss')}
        className="absolute end-2 top-2 grid size-11 place-items-center rounded-pill text-text-muted hover:bg-text/6"
      >
        <X aria-hidden className="size-5" />
      </button>
    </section>
  );
}

/** The same offer in the Settings sheet, always there until the app is installed. */
export function InstallRow() {
  const t = useTranslations('pwa');
  const install = useInstallState();
  const [showSteps, setShowSteps] = useState(false);
  if (!installable(install)) return null;
  return (
    <div className="card flex flex-col gap-3 p-4">
      <button
        type="button"
        aria-expanded={install.canPrompt ? undefined : showSteps}
        onClick={() => {
          if (install.canPrompt) void promptInstall();
          else setShowSteps((v) => !v);
        }}
        className="flex min-h-11 items-center gap-3 rounded-control text-start font-bold text-text"
      >
        <AppMark className="size-9 shrink-0" />
        {t('install')}
      </button>
      {showSteps ? <IosSteps /> : null}
    </div>
  );
}
