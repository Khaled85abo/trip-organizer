import type { ReactNode } from 'react';
import { ArrowDown, Check, Minus, RotateCcw, X } from 'lucide-react';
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
type DiagramId =
  'allergy-flow' | 'choice-life' | 'roles' | 'permissions' | 'trip-life' | 'partner-scopes';

export async function Diagram({ id }: { id: DiagramId }) {
  const t = await getTranslations('guide.diagrams');
  const body = {
    'allergy-flow': <AllergyFlow />,
    'choice-life': <ChoiceLife />,
    roles: <Roles />,
    permissions: <Permissions />,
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

/** D2: a member's profile, their choice for this trip, and who sees what. */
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

const permissionRoles = [
  { role: 'member', art: 'people' },
  { role: 'helper', art: 'binoculars' },
  { role: 'co_organizer', art: 'calendar' },
  { role: 'owner', art: 'sparkles' },
] as const;

/** What each role can do, and from which role on (docs/02-roles-and-permissions.md). */
const permissions = [
  { task: 'plan', from: 0 },
  { task: 'choices', from: 0 },
  { task: 'help', from: 1 },
  { task: 'safety', from: 1 },
  { task: 'edit', from: 2 },
  { task: 'invite', from: 2 },
  { task: 'partners', from: 2 },
  { task: 'needs', from: 2 },
  { task: 'messages', from: 2 },
  { task: 'own', from: 3 },
] as const;

/** D6: who can do what. On a phone the columns are pictures, named above the table. */
async function Permissions() {
  const t = await getTranslations('guide.diagrams.permissions');
  const roleName = await getTranslations('trips.role');
  return (
    <div className="flex flex-col gap-4">
      <ul aria-hidden className="grid grid-cols-2 gap-2 sm:hidden">
        {permissionRoles.map(({ role, art }) => (
          <li key={role} className="flex items-center gap-2 text-sm font-bold text-text">
            <Art kind={art} className="size-8!" />
            <span className="min-w-0 hyphens-auto">{roleName(role)}</span>
          </li>
        ))}
      </ul>
      <table className="w-full border-collapse text-start">
        <thead>
          <tr>
            <th scope="col" className="pb-2 text-start align-bottom">
              <span className="sr-only">{t('task')}</span>
            </th>
            {permissionRoles.map(({ role, art }) => (
              <th
                key={role}
                scope="col"
                className="w-10 px-0.5 pb-2 text-center align-bottom text-sm font-bold leading-tight text-text sm:w-28 sm:px-1"
              >
                <Art kind={art} className="mx-auto size-8! sm:size-10!" />
                <span className="sr-only sm:not-sr-only sm:mt-1.5 sm:block sm:hyphens-auto">
                  {roleName(role)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {permissions.map(({ task, from }) => (
            <tr key={task} className="border-t border-border/70">
              <th
                scope="row"
                className="py-2.5 pe-2 text-start text-sm font-semibold leading-snug text-text sm:text-base"
              >
                {t(task)}
              </th>
              {permissionRoles.map(({ role }, i) => (
                <td key={role} className="px-0.5 py-2.5 text-center align-middle">
                  {i >= from ? (
                    <Check aria-hidden className="mx-auto size-5 text-success" strokeWidth={3} />
                  ) : (
                    <Minus aria-hidden className="mx-auto size-4 text-text-muted" />
                  )}
                  <span className="sr-only">{t(i >= from ? 'yes' : 'no')}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
