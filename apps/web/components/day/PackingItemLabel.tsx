'use client';

import { useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import type { PackingItem } from '@/lib/packing/rules';

/** A packing item's name: the app's words, or the organizer's own for *what to bring*. */
export function PackingItemLabel({ item }: { item: PackingItem }) {
  const t = useTranslations('packing.items');
  const locale = useLocale();
  if (item.key === 'organizerBring' && item.text)
    return <span dir="auto">{pickText(item.text, locale)}</span>;
  if (item.key === 'organizerBring') return null;
  return <>{t(item.key, item.values ?? {})}</>;
}
