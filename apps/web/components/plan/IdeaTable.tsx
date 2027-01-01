'use client';

import { CalendarHeart, CornerDownRight, Gift, Heart, Pin, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  pickText,
  rollIdeas,
  type Idea,
  type IdeaReason,
  type StepKind,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { cx } from '@/lib/cx';
import type { TimelineActivity } from '@/lib/parse/timeline';

const HAND = 3;
const reasonIcon: Record<IdeaReason, typeof Heart> = {
  wish: Heart,
  after: CornerDownRight,
  flavour: Sparkles,
  season: CalendarHeart,
  surprise: Gift,
};

/**
 * Roll for ideas (docs/plans/playful-planning.md, section 3): a die deals
 * three activities for the day, each with the reason it was dealt. The
 * organizer keeps the ones they like, rolls the rest again, and adds one with
 * a tap. Nothing is added by chance.
 */
export function IdeaTable({
  activities,
  last,
  month,
  latitude,
  hearts,
  onPick,
}: {
  activities: TimelineActivity[];
  /** The day's last step so far. */
  last: TimelineActivity | null;
  /** The day's month, 1–12. */
  month: number;
  latitude: number | null;
  hearts: Readonly<Record<string, number>>;
  onPick: (kind: StepKind) => void;
}) {
  const t = useTranslations('steps');
  const locale = useLocale();
  const [hand, setHand] = useState<Idea[]>([]);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [rolls, setRolls] = useState(0);
  const name = (kind: StepKind) => t(`kinds.${kind.id as 'zoo'}.name`);

  const roll = () => {
    const dealt = rollIdeas({
      steps: activities,
      last,
      month,
      latitude,
      hearts,
      not: hand.map((i) => i.kind.id),
      count: HAND - hand.filter((i) => kept.has(i.kind.id)).length,
      random: Math.random,
    });
    // A kept card stays where it lies; new ones fill the gaps.
    const next = hand.length
      ? hand.flatMap((i) => (kept.has(i.kind.id) ? [i] : (dealt.shift() ?? [])))
      : dealt;
    setHand(next);
    setRolls((n) => n + 1);
  };
  const keep = (id: string) =>
    setKept((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const reason = (idea: Idea) => {
    if (idea.reason === 'wish') return t('hearts', { count: idea.hearts });
    if (idea.reason === 'after')
      return t('ideas.reasons.after', { step: last ? pickText(last.title, locale) : '' });
    if (idea.reason === 'flavour')
      return t('ideas.reasons.flavour', { flavour: t(`categories.${idea.kind.category}`) });
    return t(`ideas.reasons.${idea.reason}`);
  };
  const allKept = hand.length === HAND && hand.every((i) => kept.has(i.kind.id));
  const rollButton = (className: string) => (
    <Button onClick={roll} disabled={allKept} className={className}>
      {hand.length ? t('ideas.again') : t('ideas.roll')}
    </Button>
  );

  return (
    <section
      aria-labelledby="idea-table"
      className="idea-table flex flex-col gap-4 rounded-card p-4 sm:p-5"
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <span aria-hidden key={rolls} className={cx('grid shrink-0', rolls > 0 && 'die-throw')}>
          <Bubble tone="sand" className="size-16 sm:size-20">
            <ModuleArt kind="dice" live />
          </Bubble>
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="idea-table" className="text-lg font-extrabold leading-tight text-text">
            {t('ideas.title')}
          </h3>
          <p className="text-sm text-text-muted">{t('ideas.hint')}</p>
        </div>
        <div className="hidden shrink-0 sm:block">{rollButton('')}</div>
      </div>

      <p role="status" className="sr-only">
        {hand.length
          ? t('ideas.dealt', {
              names: hand.map((i) => `${name(i.kind)} (${reason(i)})`).join('; '),
            })
          : ''}
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {hand.length
          ? hand.map((idea, i) => {
              const { kind } = idea;
              const Icon = reasonIcon[idea.reason];
              const isKept = kept.has(kind.id);
              return (
                <li
                  // A card that was kept keeps its key, so only new ones are dealt.
                  key={kind.id}
                  className="idea-dealt relative"
                  style={{ '--i': i } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={() => onPick(kind)}
                    data-tone={artTone(kind.art)}
                    className={cx(
                      'step-tile flex h-full w-full flex-col items-center gap-1.5 rounded-card px-1.5 pb-3 pt-4 text-center sm:px-3',
                      isKept && 'ring-2 ring-primary',
                    )}
                  >
                    <Bubble tone={artTone(kind.art)} className="size-16 sm:size-24">
                      <ModuleArt kind={kind.art} live />
                    </Bubble>
                    <span
                      lang={locale}
                      className="mt-1 hyphens-auto text-[0.8125rem] font-extrabold leading-tight text-text [overflow-wrap:anywhere] sm:text-base"
                    >
                      {name(kind)}
                    </span>
                    <span className="mt-auto inline-flex items-start gap-1 text-start text-[0.6875rem] font-semibold leading-tight text-text-muted sm:text-xs">
                      <Icon
                        aria-hidden
                        className={cx(
                          'mt-px size-3 shrink-0',
                          idea.reason === 'wish' ? 'fill-[#e11d48] text-[#e11d48]' : 'text-primary',
                        )}
                      />
                      <span className="line-clamp-3">{reason(idea)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={isKept}
                    aria-label={t('ideas.keep', { name: name(kind) })}
                    onClick={() => keep(kind.id)}
                    className={cx(
                      'absolute -end-1.5 -top-1.5 grid size-9 place-items-center rounded-pill shadow-card ring-1 ring-inset transition-transform active:scale-90',
                      isKept
                        ? 'bg-primary text-on-primary ring-primary'
                        : 'bg-surface-raised text-text-muted ring-border/70 hover:text-text',
                    )}
                  >
                    <Pin aria-hidden className={cx('size-4', isKept && 'fill-current')} />
                  </button>
                </li>
              );
            })
          : Array.from({ length: HAND }, (_, i) => (
              <li
                key={i}
                aria-hidden
                className="card-back grid aspect-[3/3.4] place-items-center rounded-card"
              >
                <Sparkles className="size-7 text-[#fff]" />
              </li>
            ))}
      </ul>
      <div className="sm:hidden">{rollButton('w-full')}</div>
    </section>
  );
}
