'use client';

import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { useScreenAwake } from '@/lib/pwa/screenAwake';
import { codeReader } from '@/lib/tags/scan';

/** Time between two looks at the picture: quick enough for people walking past. */
const LOOK_MS = 120;
/** The same code in the picture again is the same person standing there. */
const AGAIN_MS = 4_000;

/**
 * The camera over a roll call (docs/plans/well-prepared.md, section 6): hold it
 * at badges or wristbands, and each name appears as it is ticked off.
 */
export function ScanDialog({
  onClose,
  onCode,
  left,
}: {
  onClose: () => void;
  /** What a code meant, to show and read out; null when it is none of this trip's. */
  onCode: (scanned: string) => Promise<string | null>;
  /** How many are still missing. */
  left: number;
}) {
  const t = useTranslations('rollCall');
  const tc = useTranslations('common');
  const video = useRef<HTMLVideoElement>(null);
  const handle = useRef(onCode);
  const [problem, setProblem] = useState<'denied' | 'none' | null>(null);
  const [last, setLast] = useState<{ text: string; good: boolean; n: number } | null>(null);
  useScreenAwake(true);
  useEffect(() => {
    handle.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    const seen = new Map<string, number>();
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 } },
        });
      } catch (error) {
        if (!done)
          setProblem((error as { name?: string }).name === 'NotAllowedError' ? 'denied' : 'none');
        return;
      }
      const view = video.current;
      if (done || !view) return stream.getTracks().forEach((track) => track.stop());
      view.srcObject = stream;
      await view.play().catch(() => undefined);
      const read = await codeReader().catch(() => null);
      if (!read) return setProblem('none');
      const look = async () => {
        if (done) return;
        for (const code of await read(view).catch(() => [])) {
          const now = Date.now();
          const before = seen.get(code) ?? 0;
          seen.set(code, now);
          if (now - before < AGAIN_MS) continue;
          const name = await handle.current(code);
          if (done) return;
          navigator.vibrate?.(name ? 60 : [40, 60, 40]);
          setLast((l) => ({ text: name ?? '', good: name !== null, n: (l?.n ?? 0) + 1 }));
        }
        timer = setTimeout(() => void look(), LOOK_MS);
      };
      void look();
    };
    void run();
    return () => {
      done = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('scan')}
      description={t('left', { count: left })}
      closeLabel={tc('close')}
      size="lg"
    >
      {problem ? (
        <Notice tone="danger">{t(problem === 'denied' ? 'cameraDenied' : 'cameraNone')}</Notice>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-control bg-[#000000]">
            <video
              ref={video}
              muted
              playsInline
              aria-label={t('picture')}
              className="aspect-[3/4] max-h-[55dvh] w-full object-cover sm:aspect-video"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 m-auto size-44 rounded-card border-4 border-[#ffffff]/80"
            />
          </div>
          <p
            role="status"
            aria-live="assertive"
            className="flex min-h-14 items-center justify-center gap-2 text-center text-2xl font-extrabold text-text"
          >
            {last ? (
              last.good ? (
                <span key={last.n} className="inline-flex items-center gap-2">
                  <CircleCheck aria-hidden className="size-7 shrink-0 text-success" />
                  {last.text}
                </span>
              ) : (
                <span key={last.n} className="text-base font-semibold text-text-muted">
                  {t('unknownCode')}
                </span>
              )
            ) : (
              <span className="text-base font-semibold text-text-muted">{t('aim')}</span>
            )}
          </p>
        </div>
      )}
    </Dialog>
  );
}
