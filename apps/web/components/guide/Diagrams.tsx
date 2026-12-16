import type { ReactNode } from 'react';
import { ArrowDown, Check, RotateCcw, X } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone, type ArtKind } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { cx } from '@/lib/cx';

/**
 * The guide's diagrams (docs/plans/guide.md, 5): drawn with the app's own
 * glossy bubbles and art, laid out in HTML so they translate, wrap on a phone
 * and mirror in RTL. Each is a figure with a title; the words carry the
 * meaning, the pictures are decorative.
 */
type DiagramId = 'allergy-flow' | 'choice-life' | 'roles' | 'trip-life' | 'partner-scopes';

export async function Diagram({ id }: { id: DiagramId }) {
  const t = await getTranslations('guide.diagrams');
  const body = {
    'allergy-flow': <AllergyFlow />,
    'choice-life': <ChoiceLife />,
    roles: <Roles />,
    'trip-life': <TripLife />,
    'partner-scopes': <PartnerScopes />,
  }[id];
  return (
    <figure className="guide-diagram card my-8 flex flex-col gap-5 p-5 sm:p-6">
      <figcaption className="text-lg font-extrabold text-text">{t(`${id}.title`)}</figcaption>
      {body}
    </figure>
  );
}

function Art({ kind, className }: { kind: ArtKind; className?: string }) {
  return (
    <Bubble tone={artTone(kind)} className={cx('size-14 shrink-0', className)}>
      <ModuleArt kind={kind} />
    </Bubble>
  );
}

function Box({
  art,
  title,
  children,
  tone = 'plain',
}: {
  art: ArtKind;
  title: ReactNode;
  children?: ReactNode;
  tone?: 'plain' | 'yes' | 'no';
}) {
  return (
    <div
      className={cx(
        'flex items-center gap-3 rounded-2xl p-3 text-start',
        tone === 'no'
          ? 'bg-surface-sunken text-text-muted'
          : 'bg-[color-mix(in_srgb,var(--color-primary)_7%,var(--color-surface-raised))]',
      )}
    >
      <Art kind={art} className={tone === 'no' ? 'opacity-60' : undefined} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-bold text-text">{title}</span>
        {children ? <span className="text-sm text-text-muted">{children}</span> : null}
      </div>
      {tone === 'yes' ? (
        <Check aria-hidden className="ms-auto size-5 shrink-0 text-success" />
      ) : tone === 'no' ? (
        <X aria-hidden className="ms-auto size-5 shrink-0 text-text-muted" />
      ) : null}
    </div>
  );
}

function Down() {
  return <ArrowDown aria-hidden className="mx-auto size-5 text-text-muted" />;
}

/** D2: Ahmed's profile, his choice for this trip, and who sees what. */
async function AllergyFlow() {
  const t = await getTranslations('guide.diagrams.allergy-flow');
  return (
    <div className="flex flex-col gap-3">
      <Box art="care" title={t('profile')}>
        {t('profileBody')}
      </Box>
      <Down />
      <Box art="shield" title={t('consent')}>
        {t('consentBody')}
      </Box>
      <Down />
      <div className="grid gap-3 sm:grid-cols-3">
        <Box art="calendar" title={t('organizer')} tone="yes">
          {t('organizerBody')}
        </Box>
        <Box art="cloche" title={t('kitchen')} tone="yes">
          {t('kitchenBody')}
        </Box>
        <Box art="people" title={t('members')} tone="no">
          {t('membersBody')}
        </Box>
      </div>
    </div>
  );
}

/** D3: a choice from open to the default. */
async function ChoiceLife() {
  const t = await getTranslations('guide.diagrams.choice-life');
  const stops: { art: ArtKind; key: 'open' | 'reminder' | 'close' | 'default' }[] = [
    { art: 'calendar', key: 'open' },
    { art: 'megaphone', key: 'reminder' },
    { art: 'check', key: 'close' },
    { art: 'plate', key: 'default' },
  ];
  return (
    <ol className="guide-timeline grid gap-4 sm:grid-cols-4">
      {stops.map(({ art, key }, i) => (
        <li
          key={key}
          className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:text-center"
        >
          <Art kind={art} />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
              {i + 1}
            </span>
            <span className="font-bold text-text">{t(key)}</span>
            <span className="text-sm text-text-muted">{t(`${key}Body`)}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** D1: who is who on a trip. */
async function Roles() {
  const t = await getTranslations('guide.diagrams.roles');
  const roles: { art: ArtKind; key: 'organizer' | 'guide' | 'member' | 'partner' }[] = [
    { art: 'calendar', key: 'organizer' },
    { art: 'binoculars', key: 'guide' },
    { art: 'people', key: 'member' },
    { art: 'store', key: 'partner' },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {roles.map(({ art, key }) => (
        <Box key={key} art={art} title={t(key)}>
          {t(`${key}Body`)}
        </Box>
      ))}
    </div>
  );
}

/** D4: a trip's life, from planning to a keepsake. */
async function TripLife() {
  const t = await getTranslations('guide.diagrams.trip-life');
  const stages: { art: ArtKind; key: 'planning' | 'live' | 'wrapped' | 'archived' }[] = [
    { art: 'calendar', key: 'planning' },
    { art: 'sailboat', key: 'live' },
    { art: 'sparkles', key: 'wrapped' },
    { art: 'camera', key: 'archived' },
  ];
  return (
    <div className="flex flex-col gap-4">
      <ol className="grid gap-4 sm:grid-cols-4">
        {stages.map(({ art, key }) => (
          <li
            key={key}
            className="flex items-start gap-3 sm:flex-col sm:items-center sm:text-center"
          >
            <Art kind={art} />
            <div className="flex flex-col gap-0.5">
              <span className="font-bold text-text">{t(key)}</span>
              <span className="text-sm text-text-muted">{t(`${key}Body`)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="flex items-center gap-2 text-sm text-text-muted">
        <RotateCcw aria-hidden className="size-4 shrink-0 text-primary" />
        {t('reopen')}
      </p>
    </div>
  );
}

/** D5: what a restaurant's link can do, as the app names the scopes. */
async function PartnerScopes() {
  const t = await getTranslations('guide.diagrams.partner-scopes');
  const tp = await getTranslations('partners');
  const on = [
    'activity:read',
    'headcount:read',
    'dietary:read',
    'choices:read',
    'menu:write',
    'status:write',
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <Box art="cloche" title={tp('types.restaurant')}>
        {t('preset')}
      </Box>
      <ul className="grid gap-2 sm:grid-cols-2">
        {on.map((scope) => (
          <li key={scope} className="flex items-start gap-2 text-text">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            <span>
              <span className="font-bold">{tp(`scopes.${scope}`)}</span>
              <span className="block text-sm text-text-muted">{tp(`scopeHints.${scope}`)}</span>
            </span>
          </li>
        ))}
        <li className="flex items-start gap-2 text-text-muted">
          <X aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="font-bold">{tp('scopes.names:read')}</span>
            <span className="block text-sm">{t('namesOff')}</span>
          </span>
        </li>
      </ul>
    </div>
  );
}
