'use client';

import { Copy, Eye, Link2, Pencil, Plus, Share2, Trash2, UserPlus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  languages,
  MAX_HOME_LINKS,
  MAX_OWN_JOURNEYS,
  OWN_LEG,
  pickText,
  productionLocales,
  toLanguage,
  type HomeLeg,
  type HomeLinkView,
  type Language,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select, Switch, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { homeKey, useHome } from '@/lib/parse/atHome';
import { useTimeline } from '@/lib/parse/timeline';
import { useLegName, useLegWhen } from './legWords';
import { OwnJourneyForm } from './OwnJourneyForm';

/**
 * People at home (docs/plans/people-at-home.md): who follows, and exactly what
 * they see. The member's alone; no organizer sees that anybody does.
 */
export function AtHome({ tripId }: { tripId: string }) {
  const t = useTranslations('atHome');
  const format = useFormatter();
  const { data: timeline } = useTimeline(tripId);
  const { data: home, isPending } = useHome(tripId);
  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!home) return <EmptyState title={t('loadError')} />;
  const over = new Date(home.ends) <= new Date() || timeline.trip.status === 'archived';
  const { timeZone } = timeline.trip;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-7">
      <PageHero art="plane" title={t('title')} tagline={t('tagline')} />
      {home.on ? (
        <>
          <Notice>{t('what')}</Notice>
          <Followers
            tripId={tripId}
            links={home.links}
            name={timeline.me.displayName.split(/\s+/)[0] ?? ''}
          />
          <Journeys tripId={tripId} legs={home.legs} timeZone={timeZone} />
          <p className="text-sm text-text-muted">
            {t('ends', {
              date: format.dateTime(new Date(home.ends), {
                day: 'numeric',
                month: 'long',
                timeZone,
              }),
            })}
          </p>
        </>
      ) : (
        <Notice>{t(over ? 'over' : 'off')}</Notice>
      )}
    </div>
  );
}

function Followers({
  tripId,
  links,
  name,
}: {
  tripId: string;
  links: HomeLinkView[];
  name: string;
}) {
  const t = useTranslations('atHome');
  const [editing, setEditing] = useState<HomeLinkView | 'new' | null>(null);
  const add = (
    <Button
      variant={links.length ? 'secondary' : 'primary'}
      className="w-fit"
      onClick={() => setEditing('new')}
    >
      <UserPlus aria-hidden className="size-4" />
      {t('add')}
    </Button>
  );
  return (
    <section aria-labelledby="home-who" className="flex flex-col gap-3">
      <SectionHeading id="home-who" title={t('who')} />
      {links.length ? (
        <>
          <ul className="flex flex-col gap-3">
            {links.map((link) => (
              <Follower
                key={link.id}
                tripId={tripId}
                link={link}
                name={name}
                onEdit={() => setEditing(link)}
              />
            ))}
          </ul>
          {links.length < MAX_HOME_LINKS ? add : null}
        </>
      ) : (
        <div className="card flex flex-col items-start gap-3 p-5">
          <p className="text-text">{t('noneBody')}</p>
          {add}
        </div>
      )}
      {editing ? (
        <FollowerForm
          tripId={tripId}
          link={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}

function Follower({
  tripId,
  link,
  name,
  onEdit,
}: {
  tripId: string;
  link: HomeLinkView;
  name: string;
  onEdit: () => void;
}) {
  const t = useTranslations('atHome');
  const tr = useTranslations();
  const renew = useCloud('renewHomeLink', [homeKey(tripId)]);
  const remove = useCloud('deleteHomeLink', [homeKey(tripId)]);
  const [copied, setCopied] = useState(false);
  const url = link.token ? `${window.location.origin}/${link.locale}/follow/${link.token}` : null;
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  const send = async () => {
    if (!url) return;
    if (canShare)
      await navigator.share({ url, title: t('shareTitle', { name }) }).catch(() => undefined);
    else {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
    }
  };
  const error = renew.error ?? remove.error;
  return (
    <li className="card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold text-text [overflow-wrap:anywhere]">
            <bdi>{link.name}</bdi>
          </p>
          <p className="text-sm text-text-muted" lang={link.locale}>
            {languages[link.locale].name}
          </p>
        </div>
        <RowMenu
          label={t('more', { name: link.name })}
          items={[
            {
              key: 'edit',
              label: t('edit'),
              icon: <Pencil className="size-4" />,
              onSelect: onEdit,
            },
            {
              key: 'renew',
              label: t('renew'),
              icon: <Link2 className="size-4" />,
              onSelect: () =>
                window.confirm(t('renewConfirm')) && renew.mutate({ linkId: link.id }),
            },
            {
              key: 'remove',
              label: t('remove'),
              icon: <Trash2 className="size-4" />,
              tone: 'danger',
              onSelect: () =>
                window.confirm(t('removeConfirm', { name: link.name })) &&
                remove.mutate({ linkId: link.id }),
            },
          ]}
        />
      </div>
      {url ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void send()}>
            {canShare ? (
              <Share2 aria-hidden className="size-4" />
            ) : (
              <Copy aria-hidden className="size-4" />
            )}
            {copied ? t('copied') : t('send')}
          </Button>
          <Button asChild variant="secondary">
            <a href={url} target="_blank" rel="noopener">
              <Eye aria-hidden className="size-4" />
              {t('see')}
            </a>
          </Button>
        </div>
      ) : (
        <Notice tone="warning">{t('lost')}</Notice>
      )}
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </li>
  );
}

function FollowerForm({
  tripId,
  link,
  onClose,
}: {
  tripId: string;
  link: HomeLinkView | null;
  onClose: () => void;
}) {
  const t = useTranslations('atHome');
  const tr = useTranslations();
  const locale = useLocale();
  const save = useCloud('saveHomeLink', [homeKey(tripId)]);
  const [name, setName] = useState(link?.name ?? '');
  const [lang, setLang] = useState<Language>(link?.locale ?? toLanguage(locale));
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={link ? t('edit') : t('add')}
      closeLabel={tr('common.close')}
      footer={
        <Button
          disabled={!name.trim() || save.isPending}
          onClick={() =>
            save.mutate(
              { tripId, name: name.trim(), locale: lang, ...(link ? { linkId: link.id } : {}) },
              { onSuccess: onClose },
            )
          }
        >
          {save.isPending ? tr('common.saving') : link ? tr('common.save') : t('make')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('name')} hint={t('nameHint')}>
          <TextInput
            value={name}
            maxLength={40}
            placeholder={t('namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t('language')}>
          <Select value={lang} onChange={(e) => setLang(e.target.value as Language)}>
            {productionLocales.map((l) => (
              <option key={l} value={l} lang={l}>
                {languages[l].name}
              </option>
            ))}
          </Select>
        </Field>
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}

function Journeys({
  tripId,
  legs,
  timeZone,
}: {
  tripId: string;
  legs: HomeLeg[];
  timeZone: string;
}) {
  const t = useTranslations('atHome');
  const [editing, setEditing] = useState<HomeLeg | 'new' | null>(null);
  const own = legs.filter((l) => l.own).length;
  return (
    <section aria-labelledby="home-journeys" className="flex flex-col gap-3">
      <SectionHeading
        id="home-journeys"
        title={t('journeys')}
        hint={legs.length ? t('journeysHint') : undefined}
      />
      {legs.length ? (
        <ul className="card divide-y divide-border/70 px-4 py-1 sm:px-5">
          {legs.map((leg) => (
            <JourneyRow
              key={leg.id}
              tripId={tripId}
              leg={leg}
              timeZone={timeZone}
              onEdit={() => setEditing(leg)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-text-muted">{t('noJourneys')}</p>
      )}
      {own < MAX_OWN_JOURNEYS ? (
        <div className="flex flex-col items-start gap-2">
          <Button variant="secondary" onClick={() => setEditing('new')}>
            <Plus aria-hidden className="size-4" />
            {t('addJourney')}
          </Button>
          <p className="text-sm text-text-muted">{t('addJourneyHint')}</p>
        </div>
      ) : null}
      {editing ? (
        <OwnJourneyForm
          tripId={tripId}
          leg={editing === 'new' ? null : editing}
          tripZone={timeZone}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}

function JourneyRow({
  tripId,
  leg,
  timeZone,
  onEdit,
}: {
  tripId: string;
  leg: HomeLeg;
  timeZone: string;
  onEdit: () => void;
}) {
  const t = useTranslations('atHome');
  const tr = useTranslations();
  const locale = useLocale();
  const when = useLegWhen(timeZone);
  const { what, where } = useLegName()(leg);
  const show = useCloud('showHomeLeg', [homeKey(tripId)]);
  const remove = useCloud('deleteOwnJourney', [homeKey(tripId)]);
  const error = show.error ?? remove.error;
  // At once under the finger; the server's answer follows.
  const shown = show.isPending ? Boolean(show.variables?.shown) : leg.shown;
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {leg.blocked ? (
            <>
              <p className="font-medium text-text">{what}</p>
              <p className="text-sm text-text-muted">{t(`blocked.${leg.blocked}`)}</p>
            </>
          ) : (
            <Switch
              label={[what, where].filter(Boolean).join(' · ')}
              description={[
                when.span(leg),
                leg.cancelled ? tr('follow.phase.cancelled') : '',
                leg.own || leg.from || leg.to ? '' : t('noPlaces'),
              ]
                .filter(Boolean)
                .join(' · ')}
              checked={shown}
              onChange={(next) => show.mutate({ tripId, legId: leg.id, shown: next })}
            />
          )}
        </div>
        {leg.own ? (
          <RowMenu
            label={t('more', { name: [what, where].filter(Boolean).join(' · ') })}
            items={[
              {
                key: 'edit',
                label: t('editJourney'),
                icon: <Pencil className="size-4" />,
                onSelect: onEdit,
              },
              {
                key: 'remove',
                label: t('remove'),
                icon: <Trash2 className="size-4" />,
                tone: 'danger',
                onSelect: () => remove.mutate({ tripId, id: leg.id.slice(OWN_LEG.length) }),
              },
            ]}
          />
        ) : null}
      </div>
      {leg.title ? (
        <p className="text-xs text-text-muted">
          {t('inPlan', { step: pickText(leg.title, locale) })}
        </p>
      ) : null}
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </li>
  );
}
