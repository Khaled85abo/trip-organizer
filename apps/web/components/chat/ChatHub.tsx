'use client';

import { PenLine, Search } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { isOrganizerRole } from '@trip-organizer/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { useRouter } from '@/i18n/navigation';
import { errorKey } from '@/lib/parse/cloud';
import { useChatInbox, type ChatLine } from '@/lib/parse/chat';
import { useTimeline } from '@/lib/parse/timeline';
import { MemberAvatar, tripClock, useMemberIndex, usePreview } from './parts';

/**
 * The Chat item of the menu (docs/04-features.md#chat-p3): a member chooses
 * between the whole group and a private line to the organizers. Organizers
 * find the group chat and, under it, every member's line, newest first, and
 * can start one with any member.
 */
export function ChatHub({ tripId }: { tripId: string }) {
  const t = useTranslations('chat');
  const tr = useTranslations();
  const { data: inbox, isPending, error } = useChatInbox(tripId);
  const { data: timeline } = useTimeline(tripId);
  const members = useMemberIndex(tripId);
  const preview = usePreview(members, timeline?.me.memberId);
  const [picking, setPicking] = useState(false);
  const base = `/trips/${tripId}/chat`;

  if (error) return <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice>;
  if (isPending || !inbox || !timeline) return <Skeleton className="h-96 rounded-card" />;

  const lines = inbox.lines.filter((l) => l.memberId);
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        art="chat"
        title={t('title')}
        tagline={inbox.isOrganizer ? t('taglineOrganizer') : t('tagline')}
      />
      {!inbox.canWrite ? <Notice>{t('archived')}</Notice> : null}

      <ul className="flex flex-col gap-3">
        <li>
          <ConversationRow
            href={`${base}/group`}
            leading={<RowArt art="people" />}
            title={t('group.title')}
            line={inbox.group}
            subtitle={
              preview(inbox.group.lastMessage) ?? t('group.hint', { count: inbox.memberCount })
            }
            timeZone={timeline.trip.timeZone}
          />
        </li>
        {!inbox.isOrganizer ? (
          <li>
            <ConversationRow
              href={`${base}/organizers`}
              leading={<RowArt art="chat" />}
              title={t('organizers.title')}
              line={lines[0]}
              subtitle={preview(lines[0]?.lastMessage ?? null) ?? t('organizers.hint')}
              timeZone={timeline.trip.timeZone}
            />
          </li>
        ) : null}
      </ul>

      {inbox.isOrganizer ? (
        <section aria-labelledby="member-lines" className="flex flex-col gap-3">
          <SectionHeading
            id="member-lines"
            title={t('lines.title')}
            hint={t('lines.hint')}
            action={
              inbox.canWrite ? (
                <Button variant="secondary" onClick={() => setPicking(true)}>
                  <PenLine aria-hidden className="size-4" />
                  {t('lines.write')}
                </Button>
              ) : null
            }
          />
          {lines.length ? (
            <ul className="flex flex-col gap-3">
              {lines.map((line) => {
                const member = members.get(line.memberId!);
                return (
                  <li key={line.threadId ?? line.memberId}>
                    <ConversationRow
                      href={`${base}/organizers/${line.memberId}`}
                      leading={<MemberAvatar member={member} size="lg" />}
                      title={member?.displayName || t('someone')}
                      line={line}
                      subtitle={preview(line.lastMessage)}
                      timeZone={timeline.trip.timeZone}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-1 text-text-muted">{t('lines.empty')}</p>
          )}
        </section>
      ) : null}

      {picking ? (
        <MemberPicker
          tripId={tripId}
          meId={timeline.me.memberId}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </div>
  );
}

function ConversationRow({
  href,
  leading,
  title,
  subtitle,
  line,
  timeZone,
}: {
  href: string;
  leading: ReactNode;
  title: string;
  subtitle: string | null;
  line: ChatLine | undefined;
  timeZone: string;
}) {
  const t = useTranslations('chat');
  const format = useFormatter();
  const unread = line?.unread ?? 0;
  const at = line?.lastMessageAt ? new Date(line.lastMessageAt) : null;
  const { dayKey } = tripClock(timeZone);
  const when = at
    ? dayKey(at) === dayKey(new Date())
      ? format.dateTime(at, { hour: 'numeric', minute: '2-digit', timeZone })
      : format.dateTime(at, { day: 'numeric', month: 'short', timeZone })
    : null;
  return (
    <RowCard
      href={href}
      leading={leading}
      title={title}
      subtitle={subtitle ? <span className="line-clamp-1">{subtitle}</span> : null}
      label={unread ? `${title}, ${t('unread', { count: unread })}` : undefined}
      trailing={
        when || unread ? (
          <span className="flex flex-col items-end gap-1">
            {when ? <span className="text-xs text-text-muted">{when}</span> : null}
            {unread ? (
              <Badge tone="accent" aria-hidden>
                {unread > 99 ? '99+' : unread}
              </Badge>
            ) : null}
          </span>
        ) : null
      }
    />
  );
}

/** Organizers start a private line with a member who has not written yet. */
function MemberPicker({
  tripId,
  meId,
  onClose,
}: {
  tripId: string;
  meId: string;
  onClose: () => void;
}) {
  const t = useTranslations('chat');
  const tc = useTranslations('common');
  const router = useRouter();
  const members = useMemberIndex(tripId);
  const [query, setQuery] = useState('');
  const candidates = useMemo(
    () =>
      [...members.values()]
        .filter((m) => m.id !== meId && !isOrganizerRole(m.role))
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [members, meId],
  );
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = candidates.filter((m) =>
    words.every((w) => m.displayName.toLocaleLowerCase().includes(w)),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('lines.pick')}
      description={t('lines.pickHint')}
      closeLabel={tc('close')}
    >
      <div className="flex flex-col gap-3">
        {candidates.length > 6 ? (
          <label className="relative block">
            <span className="sr-only">{t('lines.search')}</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            />
            <TextInput
              type="search"
              value={query}
              placeholder={t('lines.search')}
              onChange={(e) => setQuery(e.target.value)}
              className="ps-9"
            />
          </label>
        ) : null}
        {shown.length ? (
          <ul className="flex flex-col gap-1">
            {shown.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => router.push(`/trips/${tripId}/chat/organizers/${m.id}`)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-control px-2 text-start font-semibold hover:bg-text/6"
                >
                  <MemberAvatar member={m} size="md" />
                  {m.displayName}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-muted">
            {candidates.length ? t('lines.noMatch') : t('lines.noMembers')}
          </p>
        )}
      </div>
    </Dialog>
  );
}
