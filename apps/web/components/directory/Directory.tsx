'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Camera, Mail, Pencil, Phone, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  funFactPrompts,
  interests as allInterests,
  isOrganizerRole,
  MAX_INTERESTS,
  type FunFactPrompt,
  type Interest,
} from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { UploadButton } from '@/components/files/UploadButton';
import { ChipToggles } from '@/components/plan/helpers';
import { KnownFaces } from '@/components/quietHelpers/NameGame';
import { InCommonLine } from '@/components/talk/Talk';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Switch, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useNameGame } from '@/lib/nameGame/useNameGame';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { directoryKey, useDirectory, type MemberCard } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { ltr } from '@/lib/text/bidi';

/**
 * Who's who (docs/04-features.md#whos-who-p3): a card per member with a
 * photo, a short "about me" and fun-fact answers, so people can put names to
 * faces before they arrive. Phone and email appear only while the member
 * chooses to share them.
 */
export function Directory({ tripId }: { tripId: string }) {
  const t = useTranslations('directory');
  const { data: timeline } = useTimeline(tripId);
  const { data: cards, isPending } = useDirectory(tripId);
  const [editing, setEditing] = useState(false);

  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  const all = cards ?? [];
  const me = all.find((c) => c.id === timeline.me.memberId);
  const others = all.filter((c) => c.id !== timeline.me.memberId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-3xl font-extrabold">{t('title')}</h2>
        <p className="text-text-muted">{t('body', { count: all.length })}</p>
      </div>

      {me ? (
        <section
          aria-labelledby="my-card"
          className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <MemberPhoto card={me} className="size-16" />
            <div className="min-w-0 flex-1">
              <h3 id="my-card" className="text-lg font-extrabold">
                {t('yourCard')}
              </h3>
              <p className="line-clamp-2 text-sm text-text-muted">
                {me.about ||
                  (Object.keys(me.funFacts).length || me.interests?.length
                    ? t('yourCardDone')
                    : t('yourCardEmpty'))}
              </p>
            </div>
          </div>
          <Button
            variant={me.about ? 'secondary' : 'primary'}
            className="w-full sm:w-auto"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden className="size-4" />
            {t('editCard')}
          </Button>
        </section>
      ) : null}

      <NameGameCard tripId={tripId} />

      {others.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((card) => (
            <PersonCard key={card.id} card={card} me={me} />
          ))}
        </ul>
      ) : (
        <EmptyState
          illustration={<ModuleArt kind="people" live />}
          tone="sunset"
          title={t('emptyTitle')}
          body={t('emptyBody')}
        />
      )}

      {editing && me ? (
        <CardForm tripId={tripId} card={me} onClose={() => setEditing(false)} />
      ) : null}
    </div>
  );
}

/** The way into the name game, once there are faces enough to play it. */
function NameGameCard({ tripId }: { tripId: string }) {
  const t = useTranslations('nameGame');
  const game = useNameGame(tripId);
  if (!game?.on || !game.faces.length) return null;
  return (
    <section
      aria-labelledby="name-game"
      className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 id="name-game" className="text-lg font-extrabold">
          {t('title')}
        </h3>
        <KnownFaces known={game.known} total={game.faces.length} />
      </div>
      <Button asChild variant="secondary" className="w-full sm:w-auto">
        <Link href={`/trips/${tripId}/name-game`}>{t('play')}</Link>
      </Button>
    </section>
  );
}

function MemberPhoto({ card, className }: { card: MemberCard; className?: string }) {
  const fallback = <Avatar name={card.displayName} size="lg" decorative className={className} />;
  if (!card.hasPhoto) return fallback;
  return (
    <SecureImage
      objectClass="TripMember"
      objectId={card.id}
      variant="thumb"
      alt=""
      fallback={fallback}
      className={cx('shrink-0 rounded-pill ring-4 ring-surface-raised shadow-card', className)}
    />
  );
}

function PersonCard({ card, me }: { card: MemberCard; me: MemberCard | undefined }) {
  const t = useTranslations('directory');
  const ti = useTranslations('talk.interests');
  const tt = useTranslations('trips.role');
  const facts = funFactPrompts.filter((p) => card.funFacts[p]);
  return (
    <li className="card flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        <MemberPhoto card={card} className="size-16" />
        <div className="min-w-0">
          <h3 className="truncate text-lg font-extrabold">{card.displayName}</h3>
          {isOrganizerRole(card.role) || card.role === 'helper' ? (
            <Badge tone="primary">{tt(card.role)}</Badge>
          ) : null}
        </div>
      </div>
      {card.about ? (
        <p dir="auto" className="leading-relaxed">
          {card.about}
        </p>
      ) : null}
      <InCommonLine me={me} card={card} />
      {card.interests?.length ? (
        <ul aria-label={t('interests')} className="flex flex-wrap gap-1.5">
          {card.interests.map((i) => (
            <li
              key={i}
              className="rounded-pill bg-primary-soft px-2.5 py-1 text-xs font-semibold text-on-primary-soft"
            >
              {ti(i)}
            </li>
          ))}
        </ul>
      ) : null}
      {facts.length ? (
        <dl className="flex flex-col gap-2">
          {facts.map((p) => (
            <div key={p} className="rounded-control bg-surface-sunken/70 px-3 py-2">
              <dt className="text-xs font-bold uppercase tracking-wider text-text-muted">
                {t(`prompts.${p}`)}
              </dt>
              <dd className="font-semibold">{card.funFacts[p]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {card.contact?.phone || card.contact?.email ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {card.contact.phone ? (
            <a
              href={`tel:${card.contact.phone.replace(/[^+0-9]/g, '')}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-soft px-4 text-sm font-semibold text-on-primary-soft"
            >
              <Phone aria-hidden className="size-4" />
              {ltr(card.contact.phone)}
            </a>
          ) : null}
          {card.contact.email ? (
            <a
              href={`mailto:${card.contact.email}`}
              aria-label={t('emailTo', { name: card.displayName })}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary-soft px-4 text-sm font-semibold text-on-primary-soft"
            >
              <Mail aria-hidden className="size-4" />
              {t('email')}
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function CardForm({
  tripId,
  card,
  onClose,
}: {
  tripId: string;
  card: MemberCard;
  onClose: () => void;
}) {
  const t = useTranslations('directory');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const ti = useTranslations('talk.interests');
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const [about, setAbout] = useState(card.about ?? '');
  const [facts, setFacts] = useState<Partial<Record<FunFactPrompt, string>>>(card.funFacts);
  const [likes, setLikes] = useState<Interest[]>(card.interests ?? []);
  const [share, setShare] = useState(Boolean(card.contact));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = async (params: Record<string, unknown>, close: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await cloud('saveMyCard', { tripId, ...params }, sessionToken);
      await queryClient.invalidateQueries({ queryKey: directoryKey(tripId) });
      await queryClient.invalidateQueries({ queryKey: ['file', 'TripMember', card.id] });
      if (close) onClose();
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('editCard')}
      description={t('editCardHint')}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void call(
                { about: about.trim(), funFacts: facts, interests: likes, shareContact: share },
                true,
              )
            }
          >
            {busy ? tc('saving') : tc('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <MemberPhoto card={card} className="size-20" />
          <div className="flex flex-wrap gap-2">
            <UploadButton
              tripId={tripId}
              purpose="avatar"
              label={card.hasPhoto ? t('replacePhoto') : t('addPhoto')}
              icon={<Camera aria-hidden className="size-4" />}
              disabled={busy}
              onUploaded={({ uploadId }) => call({ photoUploadId: uploadId }, false)}
            />
            {card.hasPhoto ? (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void call({ photoUploadId: null }, false)}
              >
                <Trash2 aria-hidden className="size-4" />
                {t('removePhoto')}
              </Button>
            ) : null}
          </div>
        </div>
        <Field label={t('about')} hint={t('aboutHint')} optional optionalLabel={tc('optional')}>
          <TextArea value={about} maxLength={280} onChange={(e) => setAbout(e.target.value)} />
        </Field>
        <ChipToggles
          label={t('interests')}
          hint={t('interestsHint', { max: MAX_INTERESTS })}
          options={allInterests}
          value={likes}
          onChange={setLikes}
          render={(i) => ti(i)}
          max={MAX_INTERESTS}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-semibold">{t('funFacts')}</legend>
          {funFactPrompts.map((p) => (
            <Field key={p} label={t(`prompts.${p}`)} optional optionalLabel={tc('optional')}>
              <TextInput
                value={facts[p] ?? ''}
                maxLength={140}
                onChange={(e) => setFacts((f) => ({ ...f, [p]: e.target.value }))}
              />
            </Field>
          ))}
        </fieldset>
        <Switch
          checked={share}
          onChange={setShare}
          label={t('shareContact')}
          description={t('shareContactHint')}
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
