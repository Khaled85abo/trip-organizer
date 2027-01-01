'use client';

import { Plus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText, type EarlierPartner } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { errorDetail, errorKey, useCloud } from '@/lib/parse/cloud';
import { earlierPartnersKey, useEarlierPartners } from '@/lib/parse/earlier';
import { partnerArt, partnersKey } from '@/lib/parse/partners';

const FIRST = 4;

/**
 * Partners of the trips the organizer had before (docs/plans/close-at-hand.md,
 * section 6): adding one copies its contact to this trip. Nothing when there
 * is nobody to show.
 */
export function EarlierPartners({ tripId }: { tripId: string }) {
  const t = useTranslations('earlier');
  const tp = useTranslations('partners');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { data } = useEarlierPartners(tripId);
  const [all, setAll] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const save = useCloud('savePartner', [partnersKey(tripId), earlierPartnersKey(tripId)]);

  const add = (partner: EarlierPartner) =>
    save.mutate(
      {
        tripId,
        name: partner.name,
        type: partner.type,
        contact: partner.contact,
        locale: partner.locale,
      },
      { onSuccess: () => setAdded(partner.name) },
    );

  if (!data?.length && !added) return null;
  const rows = data ?? [];
  return (
    <section aria-labelledby="earlier-partners" className="flex flex-col gap-3">
      <SectionHeading
        id="earlier-partners"
        title={t('partnersTitle')}
        hint={rows.length ? t('partnersHint') : undefined}
      />
      {save.error ? (
        <Notice tone="danger">
          {errorDetail(save.error) ?? tr(errorKey(save.error) as 'errors.GENERIC')}
        </Notice>
      ) : null}
      {added ? <Notice tone="success">{t('added', { name: added })}</Notice> : null}
      <ul className="flex flex-col gap-3">
        {rows.slice(0, all ? rows.length : FIRST).map((partner) => {
          const date = format.dateTime(new Date(partner.lastAt), {
            month: 'long',
            year: 'numeric',
          });
          return (
            <li key={partner.partnerId}>
              <RowCard
                leading={<RowArt art={partnerArt[partner.type]} />}
                meta={`${tp(`types.${partner.type}`)} · ${t('times', { count: partner.trips })}`}
                title={partner.name}
                subtitle={
                  partner.lastFor
                    ? t('lastFor', { title: pickText(partner.lastFor, locale), date })
                    : t('lastOn', { date })
                }
                trailing={
                  <Button
                    variant="secondary"
                    aria-label={t('addName', { name: partner.name })}
                    disabled={save.isPending}
                    onClick={() => add(partner)}
                  >
                    <Plus aria-hidden className="size-4" />
                    {t('add')}
                  </Button>
                }
              />
            </li>
          );
        })}
      </ul>
      {rows.length > FIRST && !all ? (
        <Button variant="ghost" className="w-fit" onClick={() => setAll(true)}>
          {t('showAll', { count: rows.length })}
        </Button>
      ) : null}
    </section>
  );
}
