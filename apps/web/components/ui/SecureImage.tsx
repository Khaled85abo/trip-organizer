'use client';

import { useState } from 'react';
import type { FileVariant } from '@trip-organizer/shared';
import { useFileUrls } from '@/lib/files/urls';
import { cx } from '@/lib/cx';
import { Skeleton } from './Skeleton';

/**
 * An image stored by the app (photo, cover, avatar, attachment). Its URL is
 * signed per request and expires, so it is fetched through `fileUrls`. While
 * it loads, the image's own dominant colour (known from the upload) or a
 * shimmer holds its place.
 */
export function SecureImage({
  objectClass,
  objectId,
  variant = 'thumb',
  index = 0,
  alt,
  imgClassName,
  className,
  fallback,
}: {
  /** The Parse class the file belongs to: Photo, Document, Message, Trip, TripMember… */
  objectClass: string;
  objectId: string;
  variant?: FileVariant;
  /** For objects with several files (message attachments). */
  index?: number;
  /** Required: describe the image, or pass "" when it is decorative. */
  alt: string;
  imgClassName?: string;
  /** Classes for the wrapper (size, radius). */
  className?: string;
  /** Shown when the object has no file. */
  fallback?: React.ReactNode;
}) {
  const { data, isPending } = useFileUrls(objectClass, objectId, variant);
  const [loaded, setLoaded] = useState(false);
  const file = data?.[index];

  if (!isPending && !file) return <>{fallback ?? null}</>;
  return (
    <span
      className={cx('relative block overflow-hidden', className)}
      style={file?.dominant ? { backgroundColor: file.dominant } : undefined}
    >
      {!file || !loaded ? <Skeleton className="absolute inset-0 rounded-none" /> : null}
      {file ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
        <img
          src={file.url}
          alt={alt}
          width={file.width}
          height={file.height}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          className={cx(
            'relative size-full object-cover transition-opacity duration-300',
            loaded ? 'opacity-100' : 'opacity-0',
            imgClassName,
          )}
        />
      ) : null}
    </span>
  );
}
