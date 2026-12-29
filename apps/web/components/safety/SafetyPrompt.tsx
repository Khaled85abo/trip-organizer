'use client';

import { HandHeart, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Link } from '@/i18n/navigation';
import { useModalIsolation } from '@/lib/a11y/useModalIsolation';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { safetyKey, useSafety } from '@/lib/parse/companions';
import { useTimeline } from '@/lib/parse/timeline';

/** Where the member is, if they allow it and it comes within a few seconds. */
function currentPlace(): Promise<{ lat: number; lng: number; accuracy?: number } | undefined> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator))
    return Promise.resolve(undefined);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: Math.min(p.coords.accuracy, 100_000),
        }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 },
    ),
  );
}

/**
 * "Are you safe?" (docs/plans/day-companions.md, section 6): while a safety
 * check is open and the member has not answered, every trip screen shows
 * this one full-screen question. It is the one place where a strong signal is
 * right, and it appears only while a check is open.
 */
export function SafetyPrompt({ tripId }: { tripId: string }) {
  const tr = useTranslations();
  // Even in a preview: the question is for the person holding the phone.
  const { data: timeline } = useTimeline(tripId, { asMyself: true });
  const { data } = useSafety(tripId);
  const answer = useCloud('answerSafetyCheck', [safetyKey(tripId)]);
  const [helpSent, setHelpSent] = useState<string | null>(null);
  // From the first tap until the answer is stored (the location can take seconds): one answer only.
  const [sending, setSending] = useState(false);
  const me = timeline?.me.memberId;
  const check = data?.open;
  if (!check || !me || check.startedBy === me) return null;
  const mine = data.answers.find((a) => a.memberId === me);
  if (mine && helpSent !== check.id && !sending) return null;

  const send = async (value: 'safe' | 'help') => {
    if (sending) return;
    setSending(true);
    const location = value === 'help' ? await currentPlace() : undefined;
    // Shown at once, so the screen never flickers back to the question while the list refreshes.
    if (value === 'help') setHelpSent(check.id);
    answer.mutate(
      { checkId: check.id, answer: value, ...(location ? { location } : {}) },
      {
        onError: () => setHelpSent(null),
        onSettled: () => setSending(false),
      },
    );
  };

  return (
    <SafetyOverlay
      tripId={tripId}
      check={check}
      helpShown={helpSent === check.id}
      sending={sending || answer.isPending}
      error={answer.error ? tr(errorKey(answer.error) as 'errors.GENERIC') : null}
      onSend={(v) => void send(v)}
      onDone={() => setHelpSent(null)}
    />
  );
}

function SafetyOverlay({
  tripId,
  check,
  helpShown,
  sending,
  error,
  onSend,
  onDone,
}: {
  tripId: string;
  check: { message: string | null; startedByName: string };
  helpShown: boolean;
  sending: boolean;
  error: string | null;
  onSend: (value: 'safe' | 'help') => void;
  onDone: () => void;
}) {
  const t = useTranslations('safety');
  const ref = useRef<HTMLDivElement>(null);
  // The question cannot be dismissed, only answered; the help screen closes with Escape.
  useModalIsolation(ref, true, helpShown ? onDone : undefined);
  return createPortal(
    <div
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="safety-question"
      aria-describedby="safety-message"
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-[#10151f] p-6 text-center text-[#fff]"
    >
      {helpShown ? (
        <>
          <HandHeart aria-hidden className="size-16 text-[#ffb4a2]" />
          <h2 id="safety-question" className="text-3xl font-extrabold">
            {t('helpSentTitle')}
          </h2>
          <p id="safety-message" className="max-w-md text-lg">
            {t('helpSentBody')}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" variant="danger">
              <Link href={`/trips/${tripId}/emergency`} onClick={onDone}>
                {t('emergencyCard')}
              </Link>
            </Button>
            <Button size="lg" variant="secondary" onClick={onDone}>
              {t('close')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <ShieldCheck aria-hidden className="size-16 text-[#9be7c4]" />
          <h2 id="safety-question" className="text-4xl font-extrabold">
            {t('question')}
          </h2>
          <p id="safety-message" className="max-w-md text-lg">
            {check.message ? (
              <span dir="auto" className="block font-semibold">
                {check.message}
              </span>
            ) : null}
            {t('askedBy', { name: check.startedByName })}
          </p>
          <div className="flex w-full max-w-sm flex-col gap-3">
            <button
              type="button"
              autoFocus
              disabled={sending}
              onClick={() => onSend('safe')}
              className="min-h-20 rounded-card bg-[#2e9e6b] text-2xl font-extrabold text-[#fff] shadow-raised disabled:opacity-60"
            >
              {t('safe')}
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => onSend('help')}
              className="min-h-20 rounded-card bg-[#d64545] text-2xl font-extrabold text-[#fff] shadow-raised disabled:opacity-60"
            >
              {t('help')}
            </button>
          </div>
          <p className="max-w-sm text-sm text-[rgb(255_255_255/0.75)]">{t('helpHint')}</p>
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </>
      )}
    </div>,
    document.body,
  );
}
