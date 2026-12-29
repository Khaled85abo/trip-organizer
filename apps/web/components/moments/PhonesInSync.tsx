'use client';

import { useFormatter, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { SyncMoment, SyncMomentKind } from '@trip-organizer/shared';
import { ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { Celebration } from '@/components/todo/Celebration';
import { useModalIsolation } from '@/lib/a11y/useModalIsolation';
import { useSafety } from '@/lib/parse/companions';
import { useSyncMoment } from '@/lib/parse/sharedMoments';
import { useScreenAwake } from '@/lib/pwa/screenAwake';
import {
  animationDelay,
  countAt,
  GLOW_SECONDS,
  syncPhase,
  untilNextSecond,
  WAVE_SECONDS,
  waveIsUp,
  type SyncPhase,
} from '@/lib/sync/moment';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';

export const syncArt: Record<SyncMomentKind, ArtKind> = {
  light: 'sparkles',
  wave: 'people',
  countdown: 'party',
  toast: 'drinks',
};

/** Where the moment is, changing on the whole seconds of the server's clock. */
export function useSyncPhase(
  moment: SyncMoment | null | undefined,
  offset: number,
): (SyncPhase & { now: number }) | null {
  const [ticked, setTicked] = useState<{ id: string; now: number } | null>(null);
  useEffect(() => {
    if (!moment) return;
    let handle: number;
    const tick = () => {
      const now = Date.now() + offset;
      setTicked({ id: moment.id, now });
      if (now < Date.parse(moment.endsAt))
        handle = window.setTimeout(tick, untilNextSecond(moment, now));
    };
    handle = window.setTimeout(tick, 0);
    return () => window.clearTimeout(handle);
  }, [moment, offset]);
  if (!moment || ticked?.id !== moment.id) return null;
  return { ...syncPhase(moment, ticked.now), now: ticked.now };
}

/**
 * Phones in sync (docs/plans/shared-moments.md, section 6), on every screen of
 * the trip: when an organizer starts a moment, the whole screen takes part, at
 * the same time as everyone else's. A tap closes it on this phone. An open
 * safety check comes first.
 */
export function PhonesInSync({ tripId }: { tripId: string }) {
  const [anchor, themed] = usePortalContainer();
  const { data } = useSyncMoment(tripId);
  const { data: safety } = useSafety(tripId);
  const [closed, setClosed] = useState<string | null>(null);
  const moment = data?.moment ?? null;
  const phase = useSyncPhase(moment, data?.offset ?? 0);
  const close = useCallback(() => setClosed(moment?.id ?? null), [moment?.id]);
  const show =
    moment && phase && phase.phase !== 'over' && closed !== moment.id && !safety?.open && themed;
  return (
    <span ref={anchor} hidden>
      {show
        ? createPortal(
            <SyncOverlay key={moment.id} moment={moment} phase={phase} onClose={close} />,
            themed,
          )
        : null}
    </span>
  );
}

function SyncOverlay({
  moment,
  phase,
  onClose,
}: {
  moment: SyncMoment;
  phase: SyncPhase & { now: number };
  onClose: () => void;
}) {
  const t = useTranslations('inSync');
  const ref = useRef<HTMLDivElement>(null);
  useModalIsolation(ref, true, onClose);
  useScreenAwake(true);
  const ready = phase.phase === 'ready';
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t(`kinds.${moment.kind}.name`)}
      className="fixed inset-0 z-[75] overflow-hidden bg-primary text-on-primary"
    >
      <p role="status" className="sr-only">
        {ready ? t(`kinds.${moment.kind}.ready`) : t(`kinds.${moment.kind}.name`)}
        {moment.text ? `. ${moment.text}` : ''}
      </p>
      {ready ? (
        <Centre>
          <ModuleArt kind={syncArt[moment.kind]} live className="size-40 drop-shadow-xl" />
          <p className="text-4xl font-extrabold">{t(`kinds.${moment.kind}.ready`)}</p>
          {moment.kind === 'countdown' ? null : (
            <p className="text-xl font-semibold tabular-nums">
              {t('startsIn', { seconds: phase.secondsLeft })}
            </p>
          )}
        </Centre>
      ) : phase.phase === 'on' ? (
        <Playing moment={moment} second={phase.second} now={phase.now} />
      ) : null}
      <button
        type="button"
        autoFocus
        onClick={onClose}
        aria-label={t('close')}
        className="absolute inset-0 flex items-end justify-center pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
      >
        <span className="rounded-pill bg-[rgb(0_0_0/0.55)] px-4 py-2 text-sm font-semibold text-[#fff]">
          {t('tapToClose')}
        </span>
      </button>
    </div>
  );
}

/** In the middle of the screen, over whatever moves behind it. */
function Centre({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 pb-20 text-center"
    >
      {children}
    </div>
  );
}

/** The organizer's words, or the app's: readable on any brightness. */
function Words({ children }: { children: string }) {
  return (
    <p
      dir="auto"
      className="max-w-full rounded-card bg-[rgb(0_0_0/0.6)] px-6 py-4 text-4xl font-extrabold text-balance break-words text-[#fff]"
    >
      {children}
    </p>
  );
}

function Playing({ moment, second, now }: { moment: SyncMoment; second: number; now: number }) {
  const t = useTranslations('inSync');
  const format = useFormatter();
  const { kind, text } = moment;
  // Set once, when it begins here: from then on the animation keeps its own time.
  const [begin] = useState(() => ({
    glow: animationDelay(moment, now, GLOW_SECONDS),
    wave: animationDelay(moment, now, WAVE_SECONDS),
  }));
  const glow: CSSProperties = {
    animation: `sync-glow ${GLOW_SECONDS}s ease-in-out infinite`,
    animationDelay: begin.glow,
  };

  if (kind === 'light')
    return (
      <>
        <div aria-hidden className="sync-glow absolute inset-0" style={glow} />
        {text ? (
          <Centre>
            <Words>{text}</Words>
          </Centre>
        ) : null}
      </>
    );
  if (kind === 'wave')
    return (
      <>
        <div aria-hidden className="absolute inset-0 bg-[rgb(0_0_0/0.55)]" />
        <div
          aria-hidden
          className="sync-wave absolute inset-0"
          style={{
            animation: `sync-wave ${WAVE_SECONDS}s ease-in-out infinite`,
            animationDelay: begin.wave,
          }}
        />
        <Centre>
          <Words>{waveIsUp(second) ? t('up') : t('down')}</Words>
          {text ? (
            <p
              dir="auto"
              className="max-w-full rounded-pill bg-[rgb(0_0_0/0.6)] px-5 py-2 text-xl font-bold break-words text-[#fff]"
            >
              {text}
            </p>
          ) : null}
        </Centre>
      </>
    );
  if (kind === 'countdown') {
    const count = countAt(second);
    return count ? (
      <Centre>
        <p
          key={count}
          className="text-[60vmin] leading-none font-extrabold tabular-nums"
          style={{ animation: 'sync-count 0.35s ease-out' }}
        >
          {format.number(count)}
        </p>
      </Centre>
    ) : (
      <>
        <Celebration play />
        <Centre>
          <ModuleArt kind="party" live className="size-48 drop-shadow-xl" />
          <Words>{text ?? t('hooray')}</Words>
        </Centre>
      </>
    );
  }
  return (
    <>
      <div aria-hidden className="sync-glow absolute inset-0" style={glow} />
      <Centre>
        <ModuleArt kind="drinks" live className="size-48 drop-shadow-xl" />
        <Words>{text ?? t('cheers')}</Words>
      </Centre>
    </>
  );
}
