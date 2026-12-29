'use client';

import { Check, ChevronUp, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useOffline } from 'next/offline';
import { useEffect, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { cx } from '@/lib/cx';
import { useOutboxCount } from '@/lib/offline/outbox';
import { connection, useConnection } from '@/lib/pwa/connection';

/** How long "You're back online" stays before it fades. */
const BACK_FOR_MS = 4_000;
/** What is younger than this needs no age. */
const MIN_AGE_MS = 60_000;

export type ConnectionNoticePhase = 'hidden' | 'offline' | 'back';

/** The round, filled icon of design/'s notes (components/ui/Notice.tsx), in the chrome's size. */
function Bubble({ tone }: { tone: 'warning' | 'success' }) {
  const Icon = tone === 'warning' ? WifiOff : Check;
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-8 shrink-0 place-items-center rounded-pill shadow-[inset_0_1px_0_#ffffff59,0_4px_10px_-4px_#0000004d]',
        tone === 'warning' ? 'bg-warning text-on-warning' : 'bg-success text-on-success',
      )}
    >
      <Icon className="size-4" strokeWidth={2.75} />
    </span>
  );
}

/**
 * Nearly solid, unlike the frosted chrome: it floats over the cover photo and
 * the header's own buttons, and must read at once on any of them.
 */
const SURFACE =
  'bg-[color-mix(in_srgb,var(--color-surface-raised)_96%,transparent)] shadow-raised ring-1 ring-inset ring-surface-raised/70 backdrop-blur-xl';

const enter = { opacity: 0, y: -16, scale: 0.96 };
const shown = { opacity: 1, y: 0, scale: 1 };

/**
 * What the connection notice shows, without knowing where the state comes from
 * (the tests drive it). Floats at the top, over the trip’s cover,
 * where nothing of the screen's own sits: the tab bar and the chat's composer
 * hold the bottom. Calm, not alarming: the warning tint, and it folds into a
 * small "Offline" pill that stays while the connection is lost.
 */
export function ConnectionNoticeView({
  phase,
  folded,
  checking,
  updatedAt,
  now,
  onFold,
  onUnfold,
  onRetry,
  waiting = 0,
}: {
  phase: ConnectionNoticePhase;
  folded: boolean;
  checking: boolean;
  /** When the server last answered, to say how old what is shown is. */
  updatedAt: number | null;
  now: Date;
  onFold: () => void;
  onUnfold: () => void;
  onRetry: () => void;
  /** Changes made offline that wait to be sent (the outbox). */
  waiting?: number;
}) {
  const t = useTranslations('connection');
  const format = useFormatter();
  const view = phase === 'offline' ? (folded ? 'pill' : 'card') : phase;
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
      {/* Always in the page, so a screen reader hears each change of the connection. */}
      <div role="status" aria-live="polite" className="flex w-full max-w-md justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {view === 'card' ? (
            <motion.div
              key="card"
              initial={enter}
              animate={shown}
              exit={enter}
              className={cx(
                SURFACE,
                'pointer-events-auto flex w-full items-start gap-3 rounded-card py-3 ps-3.5 pe-1.5 text-sm text-text',
              )}
            >
              <Bubble tone="warning" />
              <div className="min-w-0 flex-1 self-center">
                <p className="font-bold">{t('offlineTitle')}</p>
                <p className="leading-snug text-text-muted">{t('offlineBody')}</p>
                {waiting ? (
                  <p className="mt-1 font-semibold">{t('waiting', { count: waiting })}</p>
                ) : null}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {/* The age once it matters: what loaded a moment ago needs none. */}
                  {updatedAt !== null && now.getTime() - updatedAt >= MIN_AGE_MS ? (
                    <span className="text-xs text-text-muted">
                      {t('updated', { when: format.relativeTime(new Date(updatedAt), now) })}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={onRetry}
                    disabled={checking}
                    aria-busy={checking}
                    className="-mx-2 min-h-11 rounded-pill px-2 text-xs font-bold text-primary hover:bg-text/8 disabled:text-text-muted"
                  >
                    {checking ? t('checking') : t('retry')}
                  </button>
                </div>
              </div>
              <IconButton
                label={t('fold')}
                aria-expanded
                icon={<ChevronUp className="size-5" />}
                onClick={onFold}
              />
            </motion.div>
          ) : view === 'pill' ? (
            <motion.button
              key="pill"
              type="button"
              initial={enter}
              animate={shown}
              exit={enter}
              onClick={onUnfold}
              aria-expanded={false}
              className={cx(
                SURFACE,
                'pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-pill py-1 ps-1.5 pe-4 text-sm font-bold text-text',
              )}
            >
              <Bubble tone="warning" />
              {t('offlineShort')}
              {waiting ? (
                <span className="rounded-pill bg-surface-sunken px-2 text-xs tabular-nums">
                  {t('waitingShort', { count: waiting })}
                </span>
              ) : null}
              <span className="sr-only">{t('unfold')}</span>
            </motion.button>
          ) : view === 'back' ? (
            <motion.div
              key="back"
              initial={enter}
              animate={shown}
              exit={enter}
              className={cx(
                SURFACE,
                'inline-flex min-h-11 items-center gap-2 rounded-pill py-1 ps-1.5 pe-4 text-sm font-bold text-text',
              )}
            >
              <Bubble tone="success" />
              {t('back')}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * Tells the member at once when the connection is lost (docs/06-architecture.md#offline--pwa):
 * what stays on screen, what waits, and how old it is; then, briefly, that it is back.
 */
export function ConnectionNotice() {
  const { online, checking, updatedAt } = useConnection();
  const waiting = useOutboxCount();
  // Next.js's own signal (experimental.useOffline): a screen that could not be
  // fetched. The monitor checks whether the connection is really lost.
  const pageOffline = useOffline();
  useEffect(() => {
    if (pageOffline) connection().suspect();
  }, [pageOffline]);
  const now = useNow({ updateInterval: 30_000 });
  const [wasOnline, setWasOnline] = useState(online);
  const [phase, setPhase] = useState<ConnectionNoticePhase>(online ? 'hidden' : 'offline');
  const [folded, setFolded] = useState(false);

  // A change of the connection, seen while rendering: lost opens the notice in full, back thanks.
  if (online !== wasOnline) {
    setWasOnline(online);
    setPhase(online ? 'back' : 'offline');
    if (!online) setFolded(false);
  }

  useEffect(() => {
    if (phase !== 'back') return;
    const timer = setTimeout(() => setPhase('hidden'), BACK_FOR_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <ConnectionNoticeView
      phase={phase}
      folded={folded}
      checking={checking}
      updatedAt={updatedAt}
      now={now}
      onFold={() => setFolded(true)}
      onUnfold={() => setFolded(false)}
      onRetry={() => void connection().check()}
      waiting={waiting}
    />
  );
}
