import { cx } from '@/lib/cx';

/**
 * Loading placeholder that shimmers in the theme's colours. Never a bare
 * spinner (docs/05-design-system.md#signature-moments). Static under
 * reduced motion.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton rounded-control', className)} />;
}
