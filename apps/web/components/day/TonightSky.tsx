'use client';

import { ChevronRight, Footprints, MoonStar, Shirt, Smartphone } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AuroraTonight } from '@trip-organizer/shared';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/lib/cx';
import { AuroraIcon } from './AuroraIcon';

/**
 * Tonight's chance of northern lights in one line, and how to see them a tap
 * away (docs/plans/close-at-hand.md, section 7). In the evening card when that
 * is open, on its own under the weather otherwise. It never notifies.
 */
export function TonightSky({
  sky,
  timeZone,
  inCard = false,
}: {
  sky: AuroraTonight;
  timeZone: string;
  inCard?: boolean;
}) {
  const t = useTranslations('aurora');
  const tc = useTranslations('common');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const { pole } = sky;
  const title = t(sky.chance, { pole });
  const time = (iso: string) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone });
  // Not `dateTimeRange`: past midnight it writes both dates out.
  const hours = t('hours', { from: time(sky.from), to: time(sky.to) });
  const tips = [
    { Icon: MoonStar, text: t('tips.dark') },
    { Icon: Footprints, text: t('tips.look', { pole }) },
    { Icon: Smartphone, text: t('tips.camera') },
    { Icon: Shirt, text: t('tips.warm') },
  ];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cx(
          'flex items-center gap-3 text-start text-text',
          inCard
            ? 'rounded-control bg-surface-sunken/70 px-3 py-2'
            : 'glass w-full rounded-[1.75rem] py-2 pe-4 ps-2.5 shadow-card',
        )}
      >
        <AuroraIcon className="size-10" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold leading-snug">{title}</span>
          <span className="text-sm text-text-muted">
            <span className="tabular-nums">{hours}</span>
            {sky.but ? ` · ${t(`but.${sky.but}`, { pole })}` : null}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-text-muted rtl:-scale-x-100" />
      </button>
      <Dialog open={open} onOpenChange={setOpen} title={title} closeLabel={tc('close')}>
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <AuroraIcon className="size-20" />
            <div className="min-w-0">
              <p className="text-2xl font-extrabold tabular-nums text-text">{hours}</p>
              <p className="text-text-muted">
                {sky.but ? t(`but.${sky.but}`, { pole }) : t('open')}
              </p>
            </div>
          </div>
          <section aria-labelledby="aurora-tips" className="flex flex-col gap-3">
            <h3 id="aurora-tips" className="font-bold text-text">
              {t('tipsTitle')}
            </h3>
            <ul className="flex flex-col gap-3">
              {tips.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-3">
                  <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-sm text-text-muted">
            {t('source', { kp: format.number(sky.kp, { maximumFractionDigits: 1 }) })}
          </p>
        </div>
      </Dialog>
    </>
  );
}
