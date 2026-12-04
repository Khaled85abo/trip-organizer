import { cx } from '@/lib/cx';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = [...parts[0]!][0] ?? '';
  const last = parts.length > 1 ? ([...parts[parts.length - 1]!][0] ?? '') : '';
  return (first + last).toUpperCase();
}

const sizes = { sm: 'size-8 text-xs', md: 'size-11 text-sm', lg: 'size-16 text-lg' } as const;

/** A person's photo, or their initials. Decorative when the name is shown next to it. */
export function Avatar({
  name,
  src,
  size = 'md',
  decorative = false,
  className,
}: {
  name: string;
  src?: string;
  size?: keyof typeof sizes;
  decorative?: boolean;
  className?: string;
}) {
  const label = decorative ? undefined : name;
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={label}
      aria-hidden={decorative || undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-primary-soft font-semibold text-on-primary-soft',
        sizes[size],
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- user avatars come from presigned URLs
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
