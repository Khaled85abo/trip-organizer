import { CircleHelp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/**
 * A small "?" beside a setting that opens its page in the guide
 * (docs/plans/guide.md, 6). A new tab, so nothing being edited is lost.
 */
export function GuideLink({ href, className }: { href: string; className?: string }) {
  const t = useTranslations('guide');
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener"
      aria-label={t('howThisWorks')}
      title={t('howThisWorks')}
      className={cx(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-primary/10 hover:text-primary',
        className,
      )}
    >
      <CircleHelp aria-hidden className="size-[18px]" />
    </Link>
  );
}
