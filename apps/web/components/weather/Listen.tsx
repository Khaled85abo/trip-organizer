'use client';

import { Play, Square } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { soundPlaces } from '@/lib/soundscape/layers';
import { commaList } from '@/lib/text/bidi';
import type { SoundChoice, SoundscapeControl } from '@/lib/soundscape/useSoundscape';

/**
 * *Listen to the place*, in the weather's sheet (docs/plans/in-good-company.md,
 * section 5). What is heard stands there in words too.
 */
export function Listen({ sound }: { sound: SoundscapeControl }) {
  const t = useTranslations('soundscape');
  const locale = useLocale();
  if (!sound.available) return null;
  const words = commaList(
    sound.sounds.map((kind) => t(`kinds.${kind}`)),
    locale,
  );
  return (
    <section
      aria-labelledby="listen"
      className="mb-4 flex flex-col gap-3 rounded-card bg-primary-soft/60 p-4"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 id="listen" className="font-bold text-text">
            {t('title')}
          </h3>
          <p className="text-sm text-text-muted" aria-live="polite">
            {words}
          </p>
        </div>
        <Button
          variant={sound.playing ? 'secondary' : 'primary'}
          onClick={sound.playing ? sound.stop : sound.start}
        >
          {sound.playing ? (
            <Square aria-hidden className="size-4 fill-current" />
          ) : (
            <Play aria-hidden className="size-4 fill-current" />
          )}
          {sound.playing ? t('stop') : t('play')}
        </Button>
      </div>
      <SegmentedControl<SoundChoice>
        label={t('choice')}
        value={sound.choice}
        onChange={sound.choose}
        options={(['step', ...soundPlaces] as const).map((value) => ({
          value,
          label: t(`places.${value}`),
        }))}
      />
      <p className="text-xs text-text-muted">{t('hint')}</p>
    </section>
  );
}

/** Beside the weather while it sounds: one tap ends it. */
export function StopListening({ sound }: { sound: SoundscapeControl }) {
  const t = useTranslations('soundscape');
  if (!sound.playing) return null;
  return (
    <IconButton
      floating
      label={t('stopLong')}
      icon={<Square className="size-4 fill-current" />}
      onClick={sound.stop}
    />
  );
}
