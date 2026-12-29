'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleCheck,
  Copy,
  Eye,
  KeyRound,
  Link2,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  type AvailablePartnerScope,
  availablePartnerScopes,
  type Language,
  languages,
  type PartnerType,
  partnerTypes,
  pickText,
  pinRequired,
  productionLocales,
  scopePresets,
} from '@trip-organizer/shared';
import { FactDot } from '@/components/activity/ActivityFacts';
import { GuideLink } from '@/components/guide/GuideLink';
import { ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Checkbox, Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { loadParse } from '@/lib/parse/client';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';

/** Each kind of partner drawn like the activity it serves. */
const partnerArt: Record<PartnerType, ArtKind> = {
  restaurant: 'meal',
  transport: 'bus',
  spa: 'ticket',
  hotel: 'store',
  guide: 'pin',
  other: 'sparkles',
};

interface PartnerRow {
  id: string;
  name: string;
  type: PartnerType;
  contact: { name?: string; email?: string; phone?: string };
  locale: Language;
}

interface LinkRow {
  id: string;
  partnerId: string;
  activityIds: string[];
  scopes: AvailablePartnerScope[];
  expiresAt: string;
  revokedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  hasPin: boolean;
  locked: boolean;
}

/**
 * Partner management (docs/04-features.md#partner-management-p2): partners,
 * their scoped links, when they last looked, and revoking or regenerating.
 */
export function PartnersManager({ tripId }: { tripId: string }) {
  const t = useTranslations('partners');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const { data: timeline } = useTimeline(tripId);
  const partnersKey = ['trip', tripId, 'partners'];
  const linksKey = ['trip', tripId, 'partnerLinks'];
  const { data: partners, isPending } = useQuery({
    queryKey: partnersKey,
    queryFn: async (): Promise<PartnerRow[]> => {
      const Parse = await loadParse();
      const rows = await new Parse.Query('Partner')
        .equalTo('trip', Parse.Object.extend('Trip').createWithoutData(tripId))
        .ascending('name')
        .find({ sessionToken });
      return rows.map((p) => ({
        id: p.id!,
        name: p.get('name'),
        type: p.get('type'),
        contact: p.get('contact') ?? {},
        locale: p.get('locale') ?? 'sv',
      }));
    },
  });
  const { data: links } = useQuery({
    queryKey: linksKey,
    queryFn: () => cloud<LinkRow[]>('listPartnerLinks', { tripId }, sessionToken),
  });

  const [editing, setEditing] = useState<Partial<PartnerRow> | null>(null);
  const [linking, setLinking] = useState<PartnerRow | null>(null);
  const [created, setCreated] = useState<{ url: string; pin?: string; emailed?: boolean } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: partnersKey }),
      queryClient.invalidateQueries({ queryKey: linksKey }),
    ]);
  const run = async <T,>(name: string, params: Record<string, unknown>): Promise<T | null> => {
    setError(null);
    try {
      const result = await cloud<T>(name, params, sessionToken);
      await refresh();
      return result;
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
      return null;
    }
  };

  const titleOf = new Map(
    (timeline?.activities ?? []).map((a) => [a.id, pickText(a.title, locale)]),
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHero
        art="store"
        title={t('heroTitle')}
        tagline={t('heroTagline')}
        actions={
          <Button
            size="lg"
            onClick={() => setEditing({ type: 'restaurant', locale: 'sv', contact: {} })}
          >
            <Plus aria-hidden className="size-5" />
            {t('add')}
          </Button>
        }
      />
      <Notice action={<GuideLink href="/guide/organizer/partners" />}>{t('intro')}</Notice>
      <RowCard
        href={`/trips/${tripId}/venues`}
        leading={<RowArt art="cloche" />}
        title={t('askVenues')}
        subtitle={t('askVenuesHint')}
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {isPending ? <Skeleton className="h-40 rounded-card" /> : null}
      {partners && partners.length === 0 ? (
        <EmptyState
          illustration={<ModuleArt kind="store" />}
          tone="sand"
          title={t('empty')}
          body={t('emptyBody')}
        />
      ) : null}
      <ul className="flex flex-col gap-4">
        {(partners ?? []).map((partner) => {
          const mine = (links ?? []).filter((l) => l.partnerId === partner.id);
          return (
            <li key={partner.id} className="card flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <RowArt art={partnerArt[partner.type]} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text-muted">{t(`types.${partner.type}`)}</p>
                  <h3 className="text-xl font-extrabold leading-snug text-text">{partner.name}</h3>
                  {partner.contact.email || partner.contact.phone ? (
                    <p className="truncate text-sm text-text-muted">
                      {[partner.contact.name, partner.contact.email, partner.contact.phone]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}
                </div>
                <RowMenu
                  label={t('moreFor', { name: partner.name })}
                  items={[
                    {
                      key: 'edit',
                      label: tc('edit'),
                      icon: <Pencil className="size-4" />,
                      onSelect: () => setEditing(partner),
                    },
                    {
                      key: 'remove',
                      label: tc('remove'),
                      icon: <Trash2 className="size-4" />,
                      tone: 'danger',
                      onSelect: () => {
                        if (window.confirm(t('confirmDelete', { name: partner.name })))
                          void run('deletePartner', { partnerId: partner.id });
                      },
                    },
                  ]}
                />
              </div>
              {mine.length ? (
                <ul className="flex flex-col gap-2">
                  {mine.map((link) => {
                    const live = !link.revokedAt && Date.parse(link.expiresAt) > Date.now();
                    return (
                      <li
                        key={link.id}
                        className={cx(
                          'flex flex-col gap-2.5 rounded-control bg-surface-raised/80 p-3.5 ring-1 ring-inset ring-border/70',
                          !live && 'opacity-75',
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <FactDot Icon={Link2} hue="blue" />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold leading-snug text-text">
                              {link.activityIds.map((id) => titleOf.get(id) ?? '—').join(', ')}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted">
                              <Eye aria-hidden className="size-3.5 shrink-0" />
                              <span>
                                {link.lastViewedAt
                                  ? t('lastViewed', {
                                      when: format.dateTime(new Date(link.lastViewedAt), {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                      }),
                                      count: link.viewCount,
                                    })
                                  : t('notViewed')}
                                {' · '}
                                {t('expires', {
                                  date: format.dateTime(new Date(link.expiresAt), {
                                    dateStyle: 'medium',
                                  }),
                                })}
                              </span>
                            </p>
                          </div>
                          {live ? (
                            <RowMenu
                              label={t('linkMenu')}
                              items={[
                                {
                                  key: 'regenerate',
                                  label: t('regenerate'),
                                  icon: <RotateCw className="size-4" />,
                                  onSelect: async () => {
                                    const pin = link.hasPin
                                      ? (window.prompt(t('newPinPrompt')) ?? '')
                                      : undefined;
                                    if (link.hasPin && !/^[0-9]{4,8}$/.test(pin ?? '')) return;
                                    const res = await run<{ url: string }>(
                                      'regeneratePartnerLink',
                                      { linkId: link.id, ...(pin ? { pin } : {}) },
                                    );
                                    if (res) setCreated({ url: res.url, ...(pin ? { pin } : {}) });
                                  },
                                },
                                {
                                  key: 'revoke',
                                  label: t('revoke'),
                                  icon: <X className="size-4" />,
                                  tone: 'danger',
                                  onSelect: () => {
                                    if (window.confirm(t('confirmRevoke')))
                                      void run('revokePartnerLink', { linkId: link.id });
                                  },
                                },
                              ]}
                            />
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-1.5 ps-11 empty:hidden">
                          {!live ? (
                            <Badge>{link.revokedAt ? t('revoked') : t('expired')}</Badge>
                          ) : null}
                          {link.hasPin ? (
                            <Badge tone="primary">
                              <KeyRound aria-hidden className="size-3" />
                              PIN
                            </Badge>
                          ) : null}
                          {link.locked ? (
                            <Badge tone="danger">
                              <Lock aria-hidden className="size-3" />
                              {t('locked')}
                            </Badge>
                          ) : null}
                        </div>
                        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 ps-11 text-sm text-text">
                          {link.scopes.map((sc) => (
                            <li key={sc} className="flex items-center gap-1.5">
                              <CircleCheck
                                aria-hidden
                                className="size-4 shrink-0"
                                fill="#14B8A6"
                                stroke="#FFFFFF"
                              />
                              {t(`scopes.${sc}`)}
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <Button variant="secondary" className="w-fit" onClick={() => setLinking(partner)}>
                <Link2 aria-hidden className="size-4" />
                {t('newLink')}
              </Button>
            </li>
          );
        })}
      </ul>

      {editing ? (
        <PartnerDialog
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (p) => {
            const ok = await run('savePartner', {
              tripId,
              ...(p.id ? { partnerId: p.id } : {}),
              name: p.name,
              type: p.type,
              contact: p.contact,
              locale: p.locale,
            });
            if (ok) setEditing(null);
          }}
        />
      ) : null}

      {linking && timeline ? (
        <LinkDialog
          partner={linking}
          activities={timeline.activities.map((a) => ({
            id: a.id,
            title: pickText(a.title, locale),
            type: a.type,
          }))}
          organizerName={timeline.me.displayName}
          onClose={() => setLinking(null)}
          onCreate={async (input) => {
            const res = await run<{ url: string; emailed: boolean }>('createPartnerLink', {
              partnerId: linking.id,
              ...input,
            });
            if (res) {
              setLinking(null);
              setCreated({
                url: res.url,
                emailed: res.emailed,
                ...(input.pin ? { pin: input.pin } : {}),
              });
            }
          }}
          error={error}
        />
      ) : null}

      <Dialog
        open={Boolean(created)}
        onOpenChange={(open) => !open && setCreated(null)}
        title={t('createdTitle')}
        description={t('createdBody')}
        closeLabel={tc('close')}
      >
        {created ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <TextInput
                readOnly
                value={created.url}
                aria-label={t('link')}
                onFocus={(e) => e.target.select()}
              />
              <Button
                variant="secondary"
                onClick={() => void navigator.clipboard.writeText(created.url)}
              >
                <Copy aria-hidden className="size-4" />
                {tc('copy')}
              </Button>
            </div>
            {created.emailed ? <Notice tone="success">{t('emailed')}</Notice> : null}
            {created.pin ? (
              <Notice tone="warning">{t('pinReminder', { pin: created.pin })}</Notice>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function PartnerDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: Partial<PartnerRow>;
  onClose: () => void;
  onSave: (p: PartnerRow) => Promise<void>;
}) {
  const t = useTranslations('partners');
  const tc = useTranslations('common');
  const [p, setP] = useState<PartnerRow>({
    id: '',
    name: '',
    type: 'restaurant',
    contact: {},
    locale: 'sv',
    ...initial,
  } as PartnerRow);
  const contact = (patch: Partial<PartnerRow['contact']>) =>
    setP({ ...p, contact: { ...p.contact, ...patch } });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={p.id ? t('editTitle') : t('addTitle')}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button
            disabled={!p.name.trim()}
            onClick={() =>
              void onSave({
                ...p,
                contact: Object.fromEntries(Object.entries(p.contact).filter(([, v]) => v)),
              })
            }
          >
            {tc('save')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('name')} className="sm:col-span-2">
          <TextInput value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </Field>
        <Field label={t('type')}>
          <Select
            value={p.type}
            onChange={(e) => setP({ ...p, type: e.target.value as PartnerType })}
          >
            {partnerTypes.map((type) => (
              <option key={type} value={type}>
                {t(`types.${type}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('language')}>
          <Select
            value={p.locale}
            onChange={(e) => setP({ ...p, locale: e.target.value as Language })}
          >
            {productionLocales.map((l) => (
              <option key={l} value={l} lang={l}>
                {languages[l].name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('contactName')} optional optionalLabel={tc('optional')}>
          <TextInput
            value={p.contact.name ?? ''}
            onChange={(e) => contact({ name: e.target.value })}
          />
        </Field>
        <Field label={t('contactEmail')} optional optionalLabel={tc('optional')}>
          <TextInput
            type="email"
            value={p.contact.email ?? ''}
            onChange={(e) => contact({ email: e.target.value })}
          />
        </Field>
        <Field label={t('contactPhone')} optional optionalLabel={tc('optional')}>
          <TextInput
            inputMode="tel"
            value={p.contact.phone ?? ''}
            onChange={(e) => contact({ phone: e.target.value })}
          />
        </Field>
      </div>
    </Dialog>
  );
}

function LinkDialog({
  partner,
  activities,
  organizerName,
  onClose,
  onCreate,
  error,
}: {
  partner: PartnerRow;
  activities: { id: string; title: string; type: string }[];
  organizerName: string;
  onClose: () => void;
  onCreate: (input: Record<string, unknown> & { pin?: string }) => Promise<void>;
  error: string | null;
}) {
  const t = useTranslations('partners');
  const tc = useTranslations('common');
  const [selected, setSelected] = useState<string[]>(
    activities
      .filter((a) => (partner.type === 'restaurant' ? a.type === 'meal' : false))
      .slice(0, 1)
      .map((a) => a.id),
  );
  const [scopes, setScopes] = useState<AvailablePartnerScope[]>(scopePresets[partner.type]);
  const [pin, setPin] = useState('');
  const [phone, setPhone] = useState('');
  const [sendEmail, setSendEmail] = useState(Boolean(partner.contact.email));
  const needsPin = pinRequired(scopes);
  const ready = selected.length > 0 && (!needsPin || /^[0-9]{4,8}$/.test(pin));

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('linkTitle', { name: partner.name })}
      description={t('linkBody')}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button
            disabled={!ready}
            onClick={() =>
              void onCreate({
                activityIds: selected,
                scopes,
                ...(needsPin ? { pin } : {}),
                organizerContact: {
                  name: organizerName,
                  ...(phone.trim() ? { phone: phone.trim() } : {}),
                },
                sendEmail: sendEmail && Boolean(partner.contact.email),
              })
            }
          >
            <Link2 aria-hidden className="size-4" />
            {t('createLink')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset className="flex flex-col">
          <legend className="mb-1 font-semibold">{t('activities')}</legend>
          {activities.map((a) => (
            <Checkbox
              key={a.id}
              checked={selected.includes(a.id)}
              onChange={(on) =>
                setSelected((s) => (on ? [...s, a.id] : s.filter((x) => x !== a.id)))
              }
              label={a.title}
            />
          ))}
        </fieldset>
        <fieldset className="flex flex-col">
          <legend className="mb-1 font-semibold">{t('whatTheySee')}</legend>
          <p className="mb-2 text-sm text-text-muted">
            {t('presetHint', { type: t(`types.${partner.type}`) })}
          </p>
          {availablePartnerScopes.map((scope) => (
            <Checkbox
              key={scope}
              checked={scopes.includes(scope)}
              onChange={(on) =>
                setScopes((s) =>
                  scope === 'activity:read' ? s : on ? [...s, scope] : s.filter((x) => x !== scope),
                )
              }
              label={
                <span>
                  <span className="font-medium">{t(`scopes.${scope}`)}</span>
                  <span className="block text-text-muted">{t(`scopeHints.${scope}`)}</span>
                </span>
              }
            />
          ))}
        </fieldset>
        {needsPin ? (
          <Field label={t('pin')} hint={t('pinHint')}>
            <TextInput
              inputMode="numeric"
              value={pin}
              maxLength={8}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="max-w-40"
            />
          </Field>
        ) : null}
        <Field
          label={t('yourPhone')}
          hint={t('yourPhoneHint')}
          optional
          optionalLabel={tc('optional')}
        >
          <TextInput
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="max-w-sm"
          />
        </Field>
        {partner.contact.email ? (
          <Switch
            label={t('sendEmail', { email: partner.contact.email })}
            checked={sendEmail}
            onChange={setSendEmail}
          />
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
