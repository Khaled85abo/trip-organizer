import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

/** The way back up: The guide › For members. The page itself is the heading below. */
export async function Breadcrumbs({ trail }: { trail: { href: string; label: string }[] }) {
  const t = await getTranslations('guide');
  return (
    <nav aria-label={t('breadcrumb')} className="guide-no-print mb-3 px-1">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm">
        {trail.map(({ href, label }, i) => (
          <li key={href} className="flex items-center gap-1">
            {i > 0 ? (
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-text-muted rtl:-scale-x-100"
              />
            ) : null}
            <Link
              href={href}
              className="inline-flex min-h-8 items-center font-bold text-primary hover:underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
