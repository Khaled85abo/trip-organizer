'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useMemo, type ReactNode } from 'react';
import { isOrganizerRole } from '@trip-organizer/shared';
import { Avatar } from '@/components/ui/Avatar';
import { SecureImage } from '@/components/ui/SecureImage';
import { cx } from '@/lib/cx';
import type { ChatLastMessage } from '@/lib/parse/chat';
import { useDirectory, type MemberCard } from '@/lib/parse/media';
import { isolate } from '@/lib/text/bidi';
import { useClock } from './VoicePlayer';

/** Everyone on the trip by member id: names, roles and photos for the chat. */
export function useMemberIndex(tripId: string): Map<string, MemberCard> {
  const { data } = useDirectory(tripId);
  return useMemo(() => new Map((data ?? []).map((m) => [m.id, m])), [data]);
}

export const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] ?? '';

const avatarSizes = { sm: 'size-8', md: 'size-11', lg: 'size-16' } as const;

/** A member's photo, or their initials. */
export function MemberAvatar({
  member,
  name,
  size = 'sm',
}: {
  member: MemberCard | undefined;
  /** Used when the member is not (or no longer) on the trip. */
  name?: string;
  size?: keyof typeof avatarSizes;
}) {
  const fallback = (
    <Avatar
      name={member?.displayName || name || '?'}
      size={size}
      decorative
      className="ring-2 ring-surface-raised"
    />
  );
  if (!member?.hasPhoto) return fallback;
  return (
    <SecureImage
      objectClass="TripMember"
      objectId={member.id}
      variant="thumb"
      alt=""
      fallback={fallback}
      className={cx(
        'shrink-0 rounded-pill ring-2 ring-surface-raised shadow-card',
        avatarSizes[size],
      )}
    />
  );
}

/** "Organizer" or "Group guide" beside a name in the chat; members get nothing. */
export function RoleTag({ member }: { member: MemberCard | undefined }) {
  const tr = useTranslations('trips.role');
  if (!member || !(isOrganizerRole(member.role) || member.role === 'helper')) return null;
  return (
    <span className="rounded-pill bg-primary-soft px-1.5 py-px text-[0.6875rem] font-bold text-on-primary-soft">
      {tr(member.role === 'helper' ? 'helper' : 'owner')}
    </span>
  );
}

/** A message in one line: its text, or that it is a voice message and how long. */
export function useMessageLine() {
  const t = useTranslations('chat.voice');
  const clock = useClock();
  return (text: string | null | undefined, voiceSeconds: number | null | undefined): string =>
    text || (voiceSeconds == null ? '' : t('line', { time: clock(voiceSeconds) }));
}

/** A conversation's newest message in one line: "Anna: See you at the pier". */
export function usePreview(members: Map<string, MemberCard>, meId: string | undefined) {
  const t = useTranslations('chat');
  const lineOf = useMessageLine();
  return (last: ChatLastMessage | null): string | null => {
    if (!last) return null;
    const line = lineOf(last.text, last.voice);
    if (last.deleted || !line) return t('previewDeleted');
    // Isolated, so an English message reads right in an Arabic list, and the other way round.
    const text = isolate(line.replace(/\s+/g, ' '));
    if (last.authorId === meId) return t('previewMine', { text });
    return t('preview', {
      name: isolate(firstName(members.get(last.authorId)?.displayName) || t('someone')),
      text,
    });
  };
}

/** A day key and clock time in the trip's time zone, as the rest of the trip shows times. */
export function tripClock(timeZone: string) {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return { dayKey: (iso: string | Date) => day.format(new Date(iso)) };
}

const URL_PATTERN = /(https?:\/\/[^\s<>"]+[^\s<>".,:;!?)\]'])/g;

/** A message's text with its web addresses as links. Everything else stays plain text. */
export function MessageText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <p dir="auto" className={cx('whitespace-pre-wrap [overflow-wrap:anywhere]', className)}>
      {parts.map((part, i): ReactNode =>
        i % 2 === 1 ? (
          // Isolated, left to right: an address reads as the address it opens,
          // whatever text is around it (docs/plans/security-review-2.md, S47).
          <bdi key={i} dir="ltr">
            <a
              href={part}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="font-semibold underline underline-offset-2"
            >
              {part}
            </a>
          </bdi>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </p>
  );
}
