'use client';

import {
  ChartPie,
  Handshake,
  ListChecks,
  ListTodo,
  Route,
  Settings,
  SquarePen,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/** The tabs inside a trip. Organizers see the planning tabs as well. */
export function TripNav({ tripId, organizer }: { tripId: string; organizer: boolean }) {
  const t = useTranslations('tripNav');
  const pathname = usePathname();
  const base = `/trips/${tripId}`;
  const items = [
    { href: base, label: t('journey'), Icon: Route, exact: true },
    { href: `${base}/list`, label: t('list'), Icon: ListChecks },
    { href: `${base}/todo`, label: t('todo'), Icon: ListTodo },
    ...(organizer
      ? [
          { href: `${base}/plan`, label: t('plan'), Icon: SquarePen },
          { href: `${base}/people`, label: t('people'), Icon: Users },
          { href: `${base}/dashboard`, label: t('dashboard'), Icon: ChartPie },
          { href: `${base}/partners`, label: t('partners'), Icon: Handshake },
          { href: `${base}/settings`, label: t('settings'), Icon: Settings },
        ]
      : []),
  ];
  return (
    <nav aria-label={t('label')} className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-border/70">
        {items.map(({ href, label, Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'relative flex min-h-11 items-center gap-2 px-3 text-sm font-medium',
                  active ? 'text-primary' : 'text-text-muted hover:text-text',
                )}
              >
                <Icon aria-hidden className="size-4" />
                {label}
                {active ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-pill bg-primary"
                  />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
