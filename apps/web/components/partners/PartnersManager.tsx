'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Link2, Lock, Pencil, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  availablePartnerScopes,
  partnerTypes,
  pickText,
  pinRequired,
  scopePresets,
  type AvailablePartnerScope,
  type PartnerType,
} from '@trip-organizer/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Checkbox, Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { loadParse } from '@/lib/parse/client';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';

interface PartnerRow {
  id: string;
  name: string;
  type: PartnerType;
  contact: { name?: string; email?: string; phone?: string };
  locale: 'en' | 'sv';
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-text-muted">{t('intro')}</p>
        <Button onClick={() => setEditing({ type: 'restaurant', locale: 'sv', contact: {} })}>
          <Plus aria-hidden className="size-4" />
          {t('add')}
        </Button>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {isPending ? <Skeleton className="h-40" /> : null}
      {partners && partners.length === 0 ? <p className="text-text-muted">{t('empty')}</p> : null}
      <ul className="flex flex-col gap-4">
        {(partners ?? []).map((partner) => {
          const mine = (links ?? []).filter((l) => l.partnerId === partner.id);
          return (
            <li key={partner.id} className="card flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl">{partner.name}</h2>
                <Badge>{t(`types.${partner.type}`)}</Badge>
                <span className="ms-auto flex gap-1">
                  <Button variant="ghost" onClick={() => setEditing(partner)}>
                    <Pencil aria-hidden className="size-4" />
                    {tc('edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      window.confirm(t('confirmDelete', { name: partner.name })) &&
                      void run('deletePartner', { partnerId: partner.id })
                    }
                  >
                    <Trash2 aria-hidden className="size-4" />
                    {tc('remove')}
                  </Button>
                </span>
              </div>
              {partner.contact.email || partner.contact.phone ? (
                <p className="text-sm text-text-muted">
                  {[partner.contact.name, partner.contact.email, partner.contact.phone]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : null}
              <ul className="flex flex-col gap-2">
                {mine.map((link) => {
                  const live = !link.revokedAt && Date.parse(link.expiresAt) > Date.now();
                  return (
                    <li
                      key={link.id}
                      className="flex flex-col gap-2 rounded-control bg-surface-sunken p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Link2 aria-hidden className="size-4" />
                        <span className="font-medium">
                          {link.activityIds.map((id) => titleOf.get(id) ?? '—').join(', ')}
                        </span>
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
                      <div className="flex flex-wrap gap-1">
                        {link.scopes.map((s) => (
                          <Badge key={s}>{t(`scopes.${s}`)}</Badge>
                        ))}
                      </div>
                      <p className="text-xs text-text-muted">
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
                          date: format.dateTime(new Date(link.expiresAt), { dateStyle: 'medium' }),
                        })}
                      </p>
                      {live ? (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="ghost"
                            onClick={async () => {
                              const pin = link.hasPin
                                ? (window.prompt(t('newPinPrompt')) ?? '')
                                : undefined;
                              if (link.hasPin && !/^[0-9]{4,8}$/.test(pin ?? '')) return;
                              const res = await run<{ url: string }>('regeneratePartnerLink', {
                                linkId: link.id,
                                ...(pin ? { pin } : {}),
                              });
                              if (res) setCreated({ url: res.url, ...(pin ? { pin } : {}) });
                            }}
                          >
                            <RotateCw aria-hidden className="size-4" />
                            {t('regenerate')}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() =>
                              window.confirm(t('confirmRevoke')) &&
                              void run('revokePartnerLink', { linkId: link.id })
                            }
                          >
                            <X aria-hidden className="size-4" />
                            {t('revoke')}
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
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
            onChange={(e) => setP({ ...p, locale: e.target.value as 'en' | 'sv' })}
          >
            <option value="sv">Svenska</option>
            <option value="en">English</option>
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
