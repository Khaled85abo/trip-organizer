'use client';

import { AlignLeft, ListCollapse, Volume2, VolumeX } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  briefingConfigSchema,
  customConfigSchema,
  pickText,
  sentencesOf,
} from '@trip-organizer/shared';
import { useEasyRead } from '@/lib/easyRead/useEasyRead';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { useReadAloud } from '@/lib/speech/readAloud';
import { spokenText } from '@/lib/text/bidi';

/** Everything a step says in running text: its description, then a briefing's or a block's own. */
export function textsOf(activity: TimelineActivity, locale: string): string[] {
  const config =
    activity.type === 'briefing'
      ? briefingConfigSchema.safeParse(activity.config)
      : activity.type === 'custom'
        ? customConfigSchema.safeParse(activity.config)
        : null;
  return [activity.description, config?.success ? config.data.body : null]
    .map((text) => pickText(text, locale).trim())
    .filter(Boolean);
}

const quiet =
  'inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary underline-offset-4 hover:underline';

/**
 * What a step says (docs/plans/in-good-company.md, section 3). With *Easy to
 * read* on, the easier version comes first and the whole text a tap away;
 * without one, the text stands one sentence at a time. Either can be read
 * aloud by a voice that lives on the phone.
 */
export function StepText({ activity }: { activity: TimelineActivity }) {
  const t = useTranslations('easyRead');
  const locale = useLocale();
  const { on } = useEasyRead();
  // What the member chose here, until they leave the step; else as in Settings.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const { available, reading, read, stop } = useReadAloud(locale);
  const texts = textsOf(activity, locale);
  const easier = pickText(activity.easyText, locale).trim();
  if (!texts.length && !easier) return null;

  const easy = easier && (chosen ?? (on || !texts.length));
  const shown = easy ? [easier] : texts;
  const spaced = Boolean(easy || on);
  return (
    <div className="flex flex-col gap-3">
      {spaced ? (
        <div dir="auto" className="flex max-w-prose flex-col gap-3 text-lg leading-relaxed">
          {shown.flatMap((text, i) =>
            sentencesOf(text, locale).map((sentence, j) => <p key={`${i}-${j}`}>{sentence}</p>),
          )}
        </div>
      ) : (
        shown.map((text, i) => (
          <p key={i} dir="auto" className="whitespace-pre-line leading-relaxed">
            {text}
          </p>
        ))
      )}
      <div className="flex flex-wrap items-center gap-x-5 empty:hidden">
        {easier && texts.length ? (
          <button
            type="button"
            className={quiet}
            onClick={() => {
              stop();
              setChosen(!easy);
            }}
          >
            {easy ? (
              <AlignLeft aria-hidden className="size-4" />
            ) : (
              <ListCollapse aria-hidden className="size-4" />
            )}
            {easy ? t('whole') : t('easier')}
          </button>
        ) : null}
        {available ? (
          <button
            type="button"
            className={quiet}
            onClick={() =>
              reading
                ? stop()
                : read(shown.flatMap((text) => sentencesOf(text, locale)).map(spokenText))
            }
          >
            {reading ? (
              <VolumeX aria-hidden className="size-4" />
            ) : (
              <Volume2 aria-hidden className="size-4" />
            )}
            {reading ? t('stop') : t('read')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
