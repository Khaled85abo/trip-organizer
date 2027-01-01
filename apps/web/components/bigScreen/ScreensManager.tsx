'use client';

import { Cast, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import {
  bigScreenEnds,
  bigScreenModes,
  MAX_BIG_SCREENS,
  type BigScreenMode,
} from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { RowMenu } from '@/components/ui/RowMenu';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { bigScreensKey, useBigScreens, type BigScreenItem } from '@/lib/parse/sharedMoments';
import { useTimeline } from '@/lib/parse/timeline';

/** What the server gives once: the link and the number of a screen. */
interface Connected {
  screenId: string;
  token: string;
  code: string;
  codeExpiresAt: string;
}

/** A screen asks every few seconds and is noted once a minute: this long without it is off. */
const ON_MS = 150_000;

/**
 * The trip's big screens (docs/plans/shared-moments.md, section 5): organizers
 * connect a TV or a projector and choose what it shows, from their phone.
 */
export function ScreensManager({ tripId }: { tripId: string }) {
  const t = useTranslations('screens');
  const te = useTranslations();
  const tc = useTranslations('common');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const { data: timeline } = useTimeline(tripId);
  const { data: screens, isPending } = useBigScreens(tripId);
  const key = [bigScreensKey(tripId)];
  const create = useCloud<{ tripId: string; name: string }, Connected>('createBigScreen', key);
  const connect = useCloud<{ screenId: string }, Connected>('connectBigScreen', key);
  const update = useCloud<{ screenId: string; mode?: BigScreenMode; name?: string }>(
    'updateBigScreen',
    key,
  );
  const remove = useCloud<{ screenId: string }>('deleteBigScreen', key);
  const [naming, setNaming] = useState<BigScreenItem | 'new' | null>(null);
  const [connected, setConnected] = useState<Connected | null>(null);

  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!timeline.me.isOrganizer || !screens) return <EmptyState title={t('loadError')} />;
  const ends = bigScreenEnds(new Date(timeline.trip.endDate));
  const over = ends <= now || timeline.trip.status === 'archived';
  const busy = [create, connect, update, remove].some((m) => m.isPending);
  const error = [create, connect, update, remove].find((m) => m.error)?.error;
  const full = screens.length >= MAX_BIG_SCREENS;
  const add =
    over || full ? undefined : (
      <Button onClick={() => setNaming('new')} disabled={busy}>
        <Plus aria-hidden className="size-4" />
        {t('add')}
      </Button>
    );

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero
        art="cinema"
        title={t('title')}
        tagline={t('tagline')}
        actions={screens.length ? add : undefined}
      />
      {over ? <Notice>{t('over')}</Notice> : null}
      {error ? <Notice tone="danger">{te(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      {screens.length ? (
        <ul className="flex flex-col gap-3">
          {screens.map((s) => {
            const on = s.lastSeenAt && now.getTime() - Date.parse(s.lastSeenAt) < ON_MS;
            return (
              <li key={s.id} className="card flex flex-col gap-4 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-xl font-extrabold text-text">
                      <bdi>{s.name}</bdi>
                    </h3>
                    <p className="flex items-center gap-2 text-sm text-text-muted">
                      <span
                        aria-hidden
                        className={`size-2.5 rounded-full ${on ? 'bg-success' : 'bg-border-strong'}`}
                      />
                      {on
                        ? t('on')
                        : s.lastSeenAt
                          ? t('lastSeen', {
                              when: format.relativeTime(new Date(s.lastSeenAt), now),
                            })
                          : t('neverSeen')}
                    </p>
                  </div>
                  <RowMenu
                    label={t('more', { name: s.name })}
                    items={[
                      {
                        key: 'rename',
                        label: t('rename'),
                        icon: <Pencil className="size-4" />,
                        onSelect: () => setNaming(s),
                      },
                      {
                        key: 'end',
                        label: t('end'),
                        icon: <Trash2 className="size-4" />,
                        tone: 'danger',
                        onSelect: () => {
                          if (window.confirm(t('endConfirm', { name: s.name })))
                            remove.mutate({ screenId: s.id });
                        },
                      },
                    ]}
                  />
                </div>
                <SegmentedControl
                  label={t('shows')}
                  value={s.mode}
                  onChange={(mode) => update.mutate({ screenId: s.id, mode })}
                  options={bigScreenModes.map((m) => ({ value: m, label: t(`modes.${m}`) }))}
                />
                {over ? null : (
                  <Button
                    variant="secondary"
                    className="w-fit"
                    disabled={busy}
                    onClick={() => {
                      // A new number ends what the old link shows: say so while it is in use.
                      if (on && !window.confirm(t('connectAgain'))) return;
                      connect.mutate({ screenId: s.id }, { onSuccess: setConnected });
                    }}
                  >
                    <Cast aria-hidden className="size-4" />
                    {t('connect')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          illustration={<ModuleArt kind="cinema" live />}
          title={t('empty')}
          body={t('emptyBody')}
        >
          {add}
        </EmptyState>
      )}
      <p className="px-1 text-sm text-text-muted">
        {t('privacy', {
          // It ends at midnight: the last day it works is the one before.
          date: format.dateTime(new Date(ends.getTime() - 1), {
            dateStyle: 'medium',
            timeZone: timeline.trip.timeZone,
          }),
        })}
        {full ? ` ${t('full', { count: MAX_BIG_SCREENS })}` : ''}
      </p>

      {naming ? (
        <NameDialog
          initial={naming === 'new' ? '' : naming.name}
          title={naming === 'new' ? t('add') : t('rename')}
          submit={naming === 'new' ? t('connect') : tc('save')}
          busy={busy}
          onClose={() => setNaming(null)}
          onSave={(name) => {
            if (naming === 'new') create.mutate({ tripId, name }, { onSuccess: setConnected });
            else update.mutate({ screenId: naming.id, name });
            setNaming(null);
          }}
        />
      ) : null}
      {connected ? (
        <ConnectDialog connected={connected} onClose={() => setConnected(null)} />
      ) : null}
    </div>
  );
}

function NameDialog({
  initial,
  title,
  submit,
  busy,
  onClose,
  onSave,
}: {
  initial: string;
  title: string;
  submit: string;
  busy: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const t = useTranslations('screens');
  const tc = useTranslations('common');
  const [name, setName] = useState(initial);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave(name.trim());
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button type="submit" form="screen-name" disabled={busy || !name.trim()}>
            {submit}
          </Button>
        </>
      }
    >
      <form id="screen-name" onSubmit={send}>
        <Field label={t('name')} hint={t('nameHint')}>
          <TextInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            dir="auto"
            autoFocus
          />
        </Field>
      </form>
    </Dialog>
  );
}

/** Two ways in: a number to type on a TV, a link for a computer on a projector. */
function ConnectDialog({ connected, onClose }: { connected: Connected; onClose: () => void }) {
  const t = useTranslations('screens');
  const tc = useTranslations('common');
  const locale = useLocale();
  const format = useFormatter();
  const [copied, setCopied] = useState(false);
  const { origin, host } = window.location;
  const url = `${origin}/${locale}/screen/${connected.token}`;
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('connectTitle')}
      closeLabel={tc('close')}
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <h3 className="font-extrabold text-text">{t('onTv')}</h3>
          <p className="text-text-muted">
            {t.rich('onTvBody', {
              address: () => (
                <bdi dir="ltr" className="font-bold text-text">
                  {host}/screen
                </bdi>
              ),
            })}
          </p>
          <p
            dir="ltr"
            className="rounded-card bg-surface-sunken py-4 text-center text-4xl font-extrabold tabular-nums tracking-widest text-text"
          >
            {connected.code.slice(0, 4)} {connected.code.slice(4)}
          </p>
          <p className="text-sm text-text-muted">
            {t('codeUntil', {
              time: format.dateTime(new Date(connected.codeExpiresAt), {
                hour: 'numeric',
                minute: '2-digit',
              }),
            })}
          </p>
        </section>
        <section className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="font-extrabold text-text">{t('onComputer')}</h3>
          <p className="text-text-muted">{t('onComputerBody')}</p>
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() =>
              void navigator.clipboard?.writeText(url).then(
                () => setCopied(true),
                () => undefined,
              )
            }
          >
            <Copy aria-hidden className="size-4" />
            {copied ? tc('copied') : t('copyLink')}
          </Button>
        </section>
      </div>
    </Dialog>
  );
}
