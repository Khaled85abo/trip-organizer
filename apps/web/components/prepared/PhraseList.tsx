'use client';

import { Volume2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  languages,
  phraseKeys,
  phrases,
  phraseSounds,
  type Language,
} from '@trip-organizer/shared';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeading } from '@/components/ui/PageHero';
import { Link } from '@/i18n/navigation';
import { useReadAloud } from '@/lib/speech/readAloud';

/** Twelve phrases in the destination's language, read aloud when the phone has a voice for it. */
export function PhraseList({ tripId, language }: { tripId: string; language: Language }) {
  const t = useTranslations('goodToKnow.phrases');
  const own = (useLocale().split('-')[0] ?? 'en') as Language;
  const { available, read } = useReadAloud(language);
  const local = phrases[language];
  const sounds = phraseSounds[language];
  const mine = phrases[own] ?? phrases.en;
  return (
    <section aria-labelledby="phrases" className="flex flex-col gap-3">
      <SectionHeading
        id="phrases"
        title={t('title', { language: languages[language].name })}
        hint={available ? t('hint') : undefined}
      />
      <ul className="card flex flex-col divide-y divide-border/60 px-4 sm:px-5">
        {phraseKeys.map((key) => (
          <li key={key} className="flex min-h-16 items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm text-text-muted">{mine[key]}</p>
              <p className="text-lg font-bold leading-snug text-text">
                <bdi lang={language} dir={languages[language].dir}>
                  {local[key]}
                </bdi>
              </p>
              {sounds ? (
                <p className="text-sm text-text-muted">
                  <bdi dir="ltr">{sounds[key]}</bdi>
                </p>
              ) : null}
            </div>
            {available ? (
              <IconButton
                label={t('listen', { phrase: mine[key] })}
                icon={<Volume2 aria-hidden className="size-5" />}
                onClick={() => read([local[key]])}
              />
            ) : null}
          </li>
        ))}
      </ul>
      <p className="px-1 text-sm text-text-muted">
        {t.rich('allergyCard', {
          link: (chunks) => (
            <Link
              href={`/trips/${tripId}/allergy-card`}
              className="font-bold text-primary underline-offset-2 hover:underline"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </section>
  );
}
