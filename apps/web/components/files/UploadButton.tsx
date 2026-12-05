'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { acceptAttribute, mediaPurposeOf, type UploadPurpose } from '@trip-organizer/shared';
import { Button, type ButtonVariant } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { uploadFile, UploadFailure, type UploadResult } from '@/lib/files/upload';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';

/**
 * Picks a file and uploads it for one purpose (a photo, a document, the
 * cover…). The parent receives the `uploadId` and claims it with its own
 * Cloud function, so nothing is attached until that call succeeds.
 */
export function UploadButton({
  tripId,
  purpose,
  onUploaded,
  label,
  variant = 'secondary',
  icon,
  multiple = false,
  disabled,
  media = false,
}: {
  tripId: string;
  purpose: UploadPurpose;
  /** The photo wall: photos and videos, each sent for its own purpose. */
  media?: boolean;
  /** Called once per file. A rejected promise shows the generic error. */
  onUploaded: (result: UploadResult, file: File) => Promise<void> | void;
  label?: string;
  variant?: ButtonVariant;
  icon?: ReactNode;
  multiple?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations('files');
  const { sessionToken } = useParseSession();
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<UploadFailure | null>(null);

  const send = async (files: File[]) => {
    setError(null);
    for (const file of files) {
      setProgress(0);
      try {
        const result = await uploadFile(file, {
          tripId,
          purpose: media ? mediaPurposeOf(file) : purpose,
          sessionToken,
          onProgress: setProgress,
        });
        await onUploaded(result, file);
      } catch (err) {
        setError(err instanceof UploadFailure ? err : new UploadFailure('GENERIC'));
        break;
      } finally {
        setProgress(null);
      }
    }
    if (input.current) input.current.value = '';
  };

  const busy = progress !== null;
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={
          media
            ? `${acceptAttribute('photo')},${acceptAttribute('video')}`
            : acceptAttribute(purpose)
        }
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void send([...(e.target.files ?? [])])}
      />
      <Button
        variant={variant}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        onClick={() => input.current?.click()}
      >
        {icon ?? <Upload aria-hidden className="size-4" />}
        {busy
          ? (progress ?? 0) >= 1
            ? // Sent: the server is checking it (a video takes a few seconds).
              t('preparing')
            : t('uploading', { percent: Math.round((progress ?? 0) * 100) })
          : (label ?? t('choose'))}
      </Button>
      {busy ? (
        <span
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((progress ?? 0) * 100)}
          aria-label={t('uploading', { percent: Math.round((progress ?? 0) * 100) })}
          className="block h-1 overflow-hidden rounded-pill bg-surface-sunken"
        >
          <span
            className="block h-full origin-left bg-primary transition-transform duration-200 rtl:origin-right"
            style={{ transform: `scaleX(${progress ?? 0})` }}
          />
        </span>
      ) : null}
      {error ? (
        <Notice tone="danger">{t(`errors.${error.reason}`, { limit: error.limitMb ?? 0 })}</Notice>
      ) : null}
    </div>
  );
}
