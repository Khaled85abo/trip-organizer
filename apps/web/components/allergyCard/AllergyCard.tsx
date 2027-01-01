'use client';

import { Maximize2, Siren, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  destinationLanguage,
  isReviewed,
  languages,
  productionLocales,
  toLanguage,
  type Language,
} from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { buildCard, type CardProfile, type CardText } from '@/lib/allergyCard/card';
import { useModalIsolation } from '@/lib/a11y/useModalIsolation';
import { cx } from '@/lib/cx';
import { useTimeline } from '@/lib/parse/timeline';
import { useScreenAwake } from '@/lib/pwa/screenAwake';

/**
 * The allergy card (docs/plans/day-companions.md, section 2): the member's
 * allergies, intolerances and diet in the destination's language, with their
 * own below, to show a waiter at a café or a stall that is not a partner.
 * Black on white whatever the theme, large type, the screen kept on. It is
 * built on the phone from the travel profile and sends nothing.
 */
export function AllergyCardScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('allergyCard');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return (
    <AllergyCardView
      tripId={tripId}
      profile={data.profile}
      local={destinationLanguage(data.trip.timeZone)}
    />
  );
}

export function AllergyCardView({
  tripId,
  profile,
  local,
}: {
  tripId: string;
  profile: CardProfile | null;
  /** The destination's language: where the card opens. */
  local: Language;
}) {
  const t = useTranslations('allergyCard');
  const own = toLanguage(useLocale());
  const [lang, setLang] = useState<Language>(local);
  const [full, setFull] = useState(false);
  const card = buildCard(profile, lang);
  const ownCard = lang === own ? null : buildCard(profile, own);
  useScreenAwake(Boolean(card));

  if (!card) {
    return (
      <EmptyState
        illustration={<ModuleArt kind="salad" live />}
        tone="mint"
        title={t('emptyTitle')}
        body={t('emptyBody')}
      >
        <Button asChild>
          <Link href="/profile">{t('editProfile')}</Link>
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHero art="salad" tone="mint" title={t('title')} tagline={t('tagline')} />

      <div role="group" aria-label={t('languageLabel')} className="flex flex-wrap gap-2">
        {productionLocales.map((code) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={code === lang}
            onClick={() => setLang(code)}
            className={cx(
              'min-h-11 rounded-pill px-4 text-sm font-semibold ring-1 ring-inset transition-colors',
              code === lang
                ? 'bg-text text-surface-raised ring-text'
                : 'glass text-text ring-border',
            )}
          >
            {languages[code].name}
            {code === local ? (
              <span className="ms-1.5 text-xs font-normal opacity-80">· {t('local')}</span>
            ) : null}
          </button>
        ))}
      </div>

      {!isReviewed(lang) ? <Notice tone="warning">{t('notReviewed')}</Notice> : null}

      <section className="flex flex-col gap-6 rounded-card bg-[#fff] p-6 text-[#000] shadow-raised ring-1 ring-[rgb(0_0_0/0.1)] sm:p-8">
        <CardBody card={card} lang={lang} large />
        {ownCard ? (
          <div className="border-t-2 border-dashed border-[rgb(0_0_0/0.2)] pt-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[rgb(0_0_0/0.62)]">
              {t('inYourLanguage')}
            </p>
            <CardBody card={ownCard} lang={own} />
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFull(true)}>
          <Maximize2 aria-hidden className="size-4" />
          {t('fullScreen')}
        </Button>
        <Button asChild variant="secondary">
          <Link href={`/trips/${tripId}/emergency`}>
            <Siren aria-hidden className="size-4" />
            {t('emergency')}
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/profile">{t('editProfile')}</Link>
        </Button>
      </div>
      <p className="text-sm text-text-muted">{t('screenOn')}</p>

      {full ? <FullCard card={card} lang={lang} onClose={() => setFull(false)} /> : null}
    </div>
  );
}

/** The card alone, full screen, to hand over: Escape or the button closes it. */
function FullCard({
  card,
  lang,
  onClose,
}: {
  card: CardText;
  lang: Language;
  onClose: () => void;
}) {
  const t = useTranslations('allergyCard');
  const ref = useRef<HTMLDivElement>(null);
  useModalIsolation(ref, true, onClose);
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={card.title}
      className="fixed inset-0 z-[70] overflow-y-auto bg-[#fff] p-6 pt-[max(1.5rem,env(safe-area-inset-top))] text-[#000]"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        className="fixed end-4 top-[max(1rem,env(safe-area-inset-top))] grid size-12 place-items-center rounded-full bg-[#000] text-[#fff]"
        autoFocus
      >
        <X aria-hidden className="size-6" />
      </button>
      <div className="mx-auto max-w-2xl pt-10">
        <CardBody card={card} lang={lang} large />
      </div>
    </div>,
    document.body,
  );
}

function CardBody({ card, lang, large }: { card: CardText; lang: Language; large?: boolean }) {
  return (
    <div lang={lang} dir={languages[lang].dir} className="flex flex-col gap-4">
      <h3 className={cx('font-extrabold leading-tight', large ? 'text-4xl' : 'text-2xl')}>
        {card.title}
      </h3>
      <p className={large ? 'text-xl' : 'text-base'}>{card.intro}</p>
      {card.entries.length ? (
        <ul className="flex flex-col gap-3">
          {card.entries.map((e) => (
            <li
              key={e.key}
              className={cx(
                'rounded-control border-s-8 ps-4',
                e.severe ? 'border-[#b00020]' : 'border-[rgb(0_0_0/0.3)]',
              )}
            >
              <p className={cx('font-extrabold', large ? 'text-3xl' : 'text-xl')}>{e.name}</p>
              <p className={cx(e.severe && 'font-bold', large ? 'text-xl' : 'text-base')}>
                {e.line}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {card.pen ? (
        <p className={cx('font-extrabold text-[#b00020]', large ? 'text-2xl' : 'text-lg')}>
          {card.pen}
        </p>
      ) : null}
      {card.diet ? <p className={large ? 'text-xl' : 'text-base'}>{card.diet}</p> : null}
      {card.note ? (
        <p dir="auto" className={cx('italic', large ? 'text-xl' : 'text-base')}>
          {card.note}
        </p>
      ) : null}
      <p className={cx('font-semibold', large ? 'text-xl' : 'text-base')}>{card.check}</p>
      <p className={large ? 'text-xl' : 'text-base'}>{card.thanks}</p>
    </div>
  );
}
