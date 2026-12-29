import { Languages } from 'lucide-react';
import { languages, productionLocales } from '@trip-organizer/shared';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/** The same page in another language, for pages people open without an account. */
export function LanguageLinks({
  path,
  locale,
  label,
  className,
}: {
  path: string;
  locale: string;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cx('flex flex-wrap gap-1 text-sm', className)}>
      <Languages aria-hidden className="size-4 self-center text-text-muted" />
      {productionLocales.map((l) => (
        <Link
          key={l}
          href={path}
          locale={l}
          lang={l}
          aria-current={l === locale ? 'true' : undefined}
          className="inline-flex min-h-11 items-center rounded-pill px-3 aria-[current=true]:bg-primary-soft aria-[current=true]:font-semibold"
        >
          {languages[l].name}
        </Link>
      ))}
    </nav>
  );
}
