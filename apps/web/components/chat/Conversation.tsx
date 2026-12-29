'use client';

import * as Popover from '@radix-ui/react-popover';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  BookOpenCheck,
  ChevronLeft,
  Copy,
  Mic,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Reply,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  CHAT_MESSAGE_MAX,
  chatReactionEmoji,
  chatReactions,
  normalizeChatText,
  type ChatReaction,
} from '@trip-organizer/shared';
import { QuestionForm, type QuestionStart } from '@/components/quietHelpers/QuestionForm';
import { QuestionSuggestions } from '@/components/quietHelpers/QuestionSuggestions';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Link, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import {
  CHAT_PAGE,
  chatInboxKey,
  chatKey,
  newClientId,
  useChatInbox,
  useChatMessages,
  useChatPinned,
  type ChatMessage,
  type ChatReply,
  type ChatVoice,
} from '@/lib/parse/chat';
import { useRecorder, type Recording } from '@/lib/voice/useRecorder';
import { uploadFile, UploadFailure } from '@/lib/files/upload';
import { useFileUrls } from '@/lib/files/urls';
import { cloud, errorKey } from '@/lib/parse/cloud';
import type { MemberCard } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';
import {
  firstName,
  MemberAvatar,
  MessageText,
  RoleTag,
  tripClock,
  useMemberIndex,
  useMessageLine,
} from './parts';
import { VoiceComposer } from './VoiceComposer';
import { VoicePlayer } from './VoicePlayer';

/**
 * One conversation (docs/04-features.md#chat-p3): the group chat, a member's
 * line to the organizers, or (for organizers) one member's line. Messages
 * arrive live; the newest are at the bottom, above a composer that floats
 * over the tab bar. A message's menu replies, reacts, edits, deletes and
 * (organizers, group chat) pins. An edited message keeps its earlier
 * versions, which anyone in the conversation can open under it.
 */
export type ChatTargetProp = { kind: 'trip' } | { kind: 'organizers'; memberId?: string };

interface Pending {
  clientId: string;
  text: string;
  voice?: Recording;
  /** The recording has reached the server: trying again does not send it twice. */
  voiceId?: string;
  replyTo: ChatReply | null;
  status: 'sending' | 'failed';
  error?: string;
  createdAt: string;
}

type MessagesPage = { messages: ChatMessage[]; more: boolean };

/** Messages by one person within this long of each other read as one group. */
const GROUP_GAP_MS = 5 * 60_000;

const nearBottom = () =>
  window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}
const useDocumentVisible = () =>
  useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    () => false,
  );

function subscribePointer(onChange: () => void) {
  const media = window.matchMedia('(pointer: fine)');
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
/** With a keyboard and mouse, Enter sends; on touch screens it starts a new line. */
const useFinePointer = () =>
  useSyncExternalStore(
    subscribePointer,
    () => window.matchMedia('(pointer: fine)').matches,
    () => false,
  );

export function Conversation({ tripId, target }: { tripId: string; target: ChatTargetProp }) {
  const t = useTranslations('chat');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const focusId = useSearchParams().get('m');
  const reduced = useReducedMotionPreference();
  const visible = useDocumentVisible();
  const finePointer = useFinePointer();

  const { data: inbox, error: inboxError } = useChatInbox(tripId);
  const { data: timeline } = useTimeline(tripId);
  const members = useMemberIndex(tripId);
  const meId = timeline?.me.memberId;
  const timeZone = timeline?.trip.timeZone ?? 'UTC';
  const isOrganizer = inbox?.isOrganizer ?? false;
  const canWrite = inbox?.canWrite ?? false;

  // Organizers have no line of their own; members have only theirs.
  const misplaced =
    inbox &&
    target.kind === 'organizers' &&
    (inbox.isOrganizer ? !target.memberId : Boolean(target.memberId && target.memberId !== meId));
  useEffect(() => {
    if (misplaced)
      router.replace(
        inbox!.isOrganizer ? `/trips/${tripId}/chat` : `/trips/${tripId}/chat/organizers`,
      );
  }, [misplaced, inbox, router, tripId]);

  const line = !inbox
    ? undefined
    : target.kind === 'trip'
      ? inbox.group
      : inbox.isOrganizer
        ? (inbox.lines.find((l) => l.memberId === target.memberId) ?? null)
        : (inbox.lines[0] ?? null);
  const threadId = line?.threadId ?? null;
  const [limit, setLimit] = useState(CHAT_PAGE);
  // While a longer page loads, the shorter one stays on screen (placeholder data); the
  // first view waits for this thread's own messages.
  const { data: page, isPlaceholderData } = useChatMessages(tripId, threadId, limit);
  const { data: pinned = [] } = useChatPinned(tripId, target.kind === 'trip' ? threadId : null);
  const messages = page?.messages ?? [];
  const lineMember =
    target.kind === 'organizers' && target.memberId ? members.get(target.memberId) : undefined;

  // Composer.
  const [text, setText] = useState('');
  const recorder = useRecorder();
  const recording = recorder.state.step !== 'idle';
  /** What a voice message says, written by its author. */
  const [words, setWords] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ message: ChatMessage; remove: boolean } | null>(null);
  // Answer once (docs/plans/quiet-helpers.md, section 3): an organizer's reply, for everyone.
  const [asQuestion, setAsQuestion] = useState<QuestionStart | null>(null);
  const lineOf = useMessageLine();
  const [flashId, setFlashId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<Set<string>>(new Set());
  const [pinsOpen, setPinsOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();

  // Where the member had read up to when they opened the conversation: the "New messages" line.
  const [readMark, setReadMark] = useState<string | null | undefined>(undefined);
  if (
    readMark === undefined &&
    line !== undefined &&
    (threadId === null || (page && !isPlaceholderData))
  )
    setReadMark(line?.lastReadAt ?? null);
  const dividerIndex = readMark
    ? messages.findIndex((m) => m.createdAt > readMark && m.authorId !== meId)
    : -1;

  // Delivered messages replace their pending copies.
  const delivered = (p: Pending) => messages.some((m) => m.clientId === p.clientId);
  const shownPending = pending.filter((p) => !delivered(p));
  useEffect(() => {
    if (!pending.some(delivered)) return;
    for (const p of pending) if (p.voice && delivered(p)) URL.revokeObjectURL(p.voice.url);
    setPending((list) => list.filter((p) => !delivered(p)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `delivered` reads `messages`
  }, [messages, pending]);

  // Scrolling: the page scrolls; the newest messages sit at its bottom.
  const stuck = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const bottom = nearBottom();
      stuck.current = bottom;
      setAtBottom(bottom);
      if (bottom) setUnseen(0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  /** Whether the first page has been put in view. */
  const placed = useRef(false);
  /**
   * What the first paint showed (a linked message, the first unread, or the
   * bottom). Pins, photos and reactions load after it and push things down,
   * so it is held in view until the member scrolls themselves.
   */
  const firstView = useRef<string | null>(null);
  const userMoved = useRef(false);
  const showFirstView = () => {
    const id = firstView.current;
    if (id === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight });
    else if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  };
  useEffect(() => {
    const moved = () => {
      userMoved.current = true;
    };
    const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    for (const e of events) window.addEventListener(e, moved, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, moved);
    };
  }, []);
  // The root appears only once the data is in (a skeleton stands in before): observe it then.
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!root || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!placed.current) return;
      if (!userMoved.current) showFirstView();
      else if (stuck.current) window.scrollTo({ top: document.documentElement.scrollHeight });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);
  const scrollToBottom = (smooth: boolean) =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: smooth && !reduced ? 'smooth' : 'auto',
    });
  const flash = (id: string) => {
    setFlashId(id);
    window.setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1800);
  };
  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    flash(id);
  };

  // First paint: the message a link points to, else the first unread, else the newest.
  useLayoutEffect(() => {
    if (placed.current || !page || isPlaceholderData || readMark === undefined) return;
    placed.current = true;
    const linked = focusId && document.getElementById(`msg-${focusId}`) ? `msg-${focusId}` : null;
    firstView.current = linked ?? (dividerIndex > 0 ? 'chat-new' : 'bottom');
    showFirstView();
    if (linked) flash(focusId!);
    stuck.current = nearBottom();
    setAtBottom(stuck.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the first page is in
  }, [page, isPlaceholderData, readMark]);

  // A new message at the bottom: follow it if the member was at the bottom, else count it.
  const lastId = messages.at(-1)?.id;
  const prevLast = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const before = prevLast.current;
    prevLast.current = lastId;
    if (!placed.current || !before || !lastId || before === lastId) return;
    const fresh = messages.slice(messages.findIndex((m) => m.id === before) + 1);
    if (stuck.current || fresh.some((m) => m.authorId === meId)) scrollToBottom(true);
    else setUnseen((n) => n + fresh.filter((m) => m.authorId !== meId).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the newest message changes
  }, [lastId]);

  // Earlier messages load above: keep what the member is reading where it is.
  const anchor = useRef<{ height: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a || !page) return;
    anchor.current = null;
    window.scrollTo({ top: a.y + document.documentElement.scrollHeight - a.height });
  }, [page]);
  const loadEarlier = () => {
    anchor.current = { height: document.documentElement.scrollHeight, y: window.scrollY };
    setLimit((l) => l + CHAT_PAGE);
  };

  // Read: once the member is at the bottom, with the page in front of them.
  const newest = messages.at(-1);
  useEffect(() => {
    if (!threadId || !newest || !visible || !atBottom) return;
    if (line?.lastReadAt && line.lastReadAt >= newest.createdAt) return;
    const timer = window.setTimeout(() => {
      void cloud('markChatRead', { threadId, upTo: newest.createdAt }, sessionToken)
        .then(() => queryClient.invalidateQueries({ queryKey: chatInboxKey(tripId) }))
        .catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [threadId, newest, visible, atBottom, line?.lastReadAt, sessionToken, queryClient, tripId]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: chatKey(tripId) });
  const run = async (name: string, params: Record<string, unknown>): Promise<boolean> => {
    setActionError(null);
    try {
      await cloud(name, params, sessionToken);
      await refresh();
      return true;
    } catch (err) {
      setActionError(tr(errorKey(err) as 'errors.GENERIC'));
      await refresh();
      return false;
    }
  };

  const to =
    target.kind === 'trip'
      ? { kind: 'trip' }
      : isOrganizer
        ? { kind: 'organizers', memberId: target.memberId }
        : { kind: 'organizers' };
  /** Why a message was not sent; a recording has reasons of its own. */
  const failureOf = (err: unknown): string => {
    if (!(err instanceof UploadFailure)) return tr(errorKey(err) as 'errors.GENERIC');
    switch (err.reason) {
      case 'TOO_LONG':
      case 'TOO_LARGE':
        return t('voice.tooLong');
      case 'UNSUPPORTED_TYPE':
        return t('voice.problems.failed');
      case 'VIDEO_UNAVAILABLE':
        return tr('files.errors.GENERIC');
      default:
        return tr(`files.errors.${err.reason}`);
    }
  };
  const deliver = async (p: Pending) => {
    setPending((list) =>
      list.map((x) =>
        x.clientId === p.clientId ? { ...x, status: 'sending', error: undefined } : x,
      ),
    );
    try {
      let voiceId = p.voiceId;
      if (p.voice && !voiceId) {
        const sent = await uploadFile(p.voice.blob, { tripId, purpose: 'voice', sessionToken });
        voiceId = sent.uploadId;
        setPending((list) => list.map((x) => (x.clientId === p.clientId ? { ...x, voiceId } : x)));
      }
      await cloud(
        'sendChatMessage',
        {
          tripId,
          to,
          ...(p.text ? { text: p.text } : {}),
          ...(voiceId ? { voiceId } : {}),
          clientId: p.clientId,
          ...(p.replyTo ? { replyToId: p.replyTo.id } : {}),
        },
        sessionToken,
      );
      await refresh();
    } catch (err) {
      setPending((list) =>
        list.map((x) =>
          x.clientId === p.clientId
            ? {
                ...x,
                status: 'failed',
                error: failureOf(err),
                // The server answered and kept nothing: the next try sends the recording again.
                voiceId: errorKey(err) === 'errors.NETWORK' ? x.voiceId : undefined,
              }
            : x,
        ),
      );
    }
  };

  const clean = normalizeChatText(text);
  const over = clean.length - CHAT_MESSAGE_MAX;
  const submit = async () => {
    if (!clean || over > 0) return;
    if (editing) {
      if (await run('editChatMessage', { messageId: editing.id, text: clean })) {
        setEditing(null);
        setText('');
      }
      return;
    }
    setText('');
    await send({ text: clean });
  };
  const send = async (content: Pick<Pending, 'text' | 'voice'>) => {
    const p: Pending = {
      clientId: newClientId(),
      ...content,
      replyTo: replyTo
        ? {
            id: replyTo.id,
            authorId: replyTo.authorId,
            text: replyTo.text,
            voice: replyTo.voice?.seconds ?? null,
            deleted: false,
          }
        : null,
      status: 'sending',
      createdAt: new Date().toISOString(),
    };
    setPending((list) => [...list, p]);
    setReplyTo(null);
    requestAnimationFrame(() => scrollToBottom(true));
    await deliver(p);
  };
  const sendVoice = async () => {
    const voice = recorder.take();
    if (!voice) return;
    setWords('');
    await send({ text: normalizeChatText(words), voice });
  };

  const startReply = (m: ChatMessage) => {
    setEditing(null);
    setReplyTo(m);
    inputRef.current?.focus();
  };
  const startEdit = (m: ChatMessage) => {
    setReplyTo(null);
    setEditing(m);
    setText(m.text ?? '');
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const cancelCompose = () => {
    if (editing) setText('');
    setEditing(null);
    setReplyTo(null);
  };

  const react = (m: ChatMessage, reaction: ChatReaction) => {
    if (!meId) return;
    const on = !(m.reactions[reaction] ?? []).includes(meId);
    // The chip changes at once; the server's answer follows through LiveQuery.
    queryClient.setQueriesData<MessagesPage>(
      { queryKey: [...chatKey(tripId), 'messages'] },
      (old) =>
        old && {
          ...old,
          messages: old.messages.map((x) => {
            if (x.id !== m.id) return x;
            const ids = x.reactions[reaction] ?? [];
            return {
              ...x,
              reactions: {
                ...x.reactions,
                [reaction]: on ? [...ids, meId] : ids.filter((id) => id !== meId),
              },
            };
          }),
        },
    );
    void run('reactToChatMessage', { messageId: m.id, reaction, on });
  };

  if (inboxError)
    return <Notice tone="danger">{tr(errorKey(inboxError) as 'errors.GENERIC')}</Notice>;
  if (
    !inbox ||
    !timeline ||
    misplaced ||
    (threadId && (!page || (isPlaceholderData && !placed.current)))
  )
    return <Skeleton className="h-96 rounded-card" />;

  const title =
    target.kind === 'trip'
      ? t('group.title')
      : isOrganizer
        ? lineMember?.displayName || t('someone')
        : t('conversation.organizersTitle');
  const hint =
    target.kind === 'trip'
      ? t('conversation.groupHint', { count: inbox.memberCount })
      : isOrganizer
        ? t('conversation.memberHint', { name: firstName(lineMember?.displayName) })
        : t('conversation.organizersHint');
  const placeholder =
    target.kind === 'trip'
      ? t('composer.placeholderGroup')
      : isOrganizer
        ? t('composer.placeholderMember', { name: firstName(lineMember?.displayName) })
        : t('composer.placeholderOrganizers');
  const { dayKey } = tripClock(timeZone);
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000));
  const dayLabel = (iso: string) => {
    const key = dayKey(iso);
    if (key === today) return t('today');
    if (key === yesterday) return t('yesterday');
    return format.dateTime(new Date(iso), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone,
    });
  };
  const clock = (iso: string) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone });
  const nameOf = (memberId: string | null) =>
    memberId === meId ? t('you') : members.get(memberId ?? '')?.displayName || t('someone');

  const empty = !messages.length && !shownPending.length;
  const pins = pinned.filter((m) => !m.deletedAt);

  return (
    <div ref={setRoot} className="flex flex-col">
      {/* The conversation's header stays at the top while the messages scroll. */}
      <header className="sticky top-2 z-20 -mx-1 flex flex-col gap-2 rounded-card bg-surface-raised/95 px-2 py-2 shadow-card ring-1 ring-inset ring-border/40 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <Link
            href={`/trips/${tripId}/chat`}
            aria-label={t('conversation.back')}
            title={t('conversation.back')}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-text-muted hover:bg-text/8 hover:text-text"
          >
            <ChevronLeft aria-hidden className="size-6 rtl:-scale-x-100" />
          </Link>
          {target.kind === 'organizers' && isOrganizer ? (
            <MemberAvatar member={lineMember} size="md" />
          ) : (
            <Bubble tone={target.kind === 'trip' ? 'sunset' : 'sky'} className="size-11 shrink-0">
              <ModuleArt kind={target.kind === 'trip' ? 'people' : 'chat'} />
            </Bubble>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-extrabold leading-tight">{title}</h2>
            <p className="truncate text-sm text-text-muted">{hint}</p>
          </div>
        </div>
        {pins.length ? (
          <div className="flex flex-col gap-1 border-t border-border/60 px-2 pt-2">
            {(pinsOpen ? pins : pins.slice(0, 1)).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => jumpTo(m.id)}
                className="flex min-h-9 items-center gap-2 rounded-control text-start text-sm hover:bg-text/6"
              >
                <Pin aria-hidden className="size-4 shrink-0 text-primary" />
                <span className="sr-only">{t('pinned')}: </span>
                <span className="line-clamp-1 flex-1">
                  <span className="font-bold">{firstName(nameOf(m.authorId))}: </span>
                  <bdi>{lineOf(m.text, m.voice?.seconds)}</bdi>
                </span>
              </button>
            ))}
            {pins.length > 1 ? (
              <button
                type="button"
                onClick={() => setPinsOpen((o) => !o)}
                className="self-start rounded-control px-1 text-xs font-bold text-primary"
              >
                {pinsOpen ? t('pinnedLess') : t('pinnedMore', { count: pins.length - 1 })}
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {!canWrite ? <Notice className="mt-4">{t('archived')}</Notice> : null}
      {actionError ? (
        <Notice tone="danger" className="mt-4">
          {actionError}
        </Notice>
      ) : null}

      <div className="pb-20 pt-2">
        {page?.more ? (
          <div className="flex justify-center py-3">
            <Button variant="secondary" onClick={loadEarlier}>
              {t('earlier')}
            </Button>
          </div>
        ) : null}

        {empty ? (
          <EmptyState
            illustration={<ModuleArt kind={target.kind === 'trip' ? 'people' : 'chat'} live />}
            tone={target.kind === 'trip' ? 'sunset' : 'sky'}
            title={
              target.kind === 'trip'
                ? t('conversation.groupEmptyTitle')
                : isOrganizer
                  ? t('conversation.memberEmptyTitle', {
                      name: firstName(lineMember?.displayName),
                    })
                  : t('conversation.organizersEmptyTitle')
            }
            body={
              target.kind === 'trip'
                ? t('conversation.groupEmptyBody')
                : isOrganizer
                  ? t('conversation.memberEmptyBody', {
                      name: firstName(lineMember?.displayName),
                    })
                  : t('conversation.organizersEmptyBody')
            }
          />
        ) : null}

        <div role="log" aria-label={title} aria-live="polite" aria-relevant="additions">
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const next = messages[i + 1];
            const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
            const divider = i === dividerIndex;
            const joins = (a: ChatMessage | undefined, b: ChatMessage | undefined) =>
              Boolean(
                a &&
                b &&
                a.authorId === b.authorId &&
                dayKey(a.createdAt) === dayKey(b.createdAt) &&
                Date.parse(b.createdAt) - Date.parse(a.createdAt) < GROUP_GAP_MS,
              );
            const first = newDay || divider || !joins(prev, m);
            const last = !next || i + 1 === dividerIndex || !joins(m, next);
            return (
              <div key={m.id}>
                {newDay ? <DaySeparator label={dayLabel(m.createdAt)} /> : null}
                {divider ? (
                  <div
                    id="chat-new"
                    className="my-4 flex scroll-mt-40 items-center gap-3 text-xs font-bold uppercase tracking-wider text-primary"
                  >
                    <span aria-hidden className="h-px flex-1 bg-primary/40" />
                    {t('newDivider')}
                    <span aria-hidden className="h-px flex-1 bg-primary/40" />
                  </div>
                ) : null}
                <MessageRow
                  message={m}
                  mine={m.authorId === meId}
                  author={members.get(m.authorId)}
                  authorName={nameOf(m.authorId)}
                  replyName={m.replyTo ? nameOf(m.replyTo.authorId) : ''}
                  meId={meId}
                  first={first}
                  last={last}
                  time={clock(m.createdAt)}
                  fullTime={format.dateTime(new Date(m.createdAt), {
                    dateStyle: 'full',
                    timeStyle: 'short',
                    timeZone,
                  })}
                  flashing={flashId === m.id}
                  historyOpen={historyOpen.has(m.id)}
                  onToggleHistory={() =>
                    setHistoryOpen((open) => {
                      const nextOpen = new Set(open);
                      if (nextOpen.has(m.id)) nextOpen.delete(m.id);
                      else nextOpen.add(m.id);
                      return nextOpen;
                    })
                  }
                  versionTime={(iso) =>
                    format.dateTime(new Date(iso), {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone,
                    })
                  }
                  reactorNames={(ids) => ids.map((id) => firstName(nameOf(id))).join(', ')}
                  onJump={jumpTo}
                  menu={
                    m.deletedAt ? null : (
                      <MessageMenu
                        message={m}
                        mine={m.authorId === meId}
                        meId={meId}
                        canWrite={canWrite}
                        canEdit={canWrite && !recording}
                        canPin={isOrganizer && target.kind === 'trip'}
                        canRemove={isOrganizer && m.authorId !== meId}
                        onQuestion={
                          isOrganizer &&
                          canWrite &&
                          target.kind === 'organizers' &&
                          m.authorId === meId
                            ? () =>
                                setAsQuestion({
                                  // What the member last wrote before it: the likely question.
                                  question: (
                                    messages
                                      .slice(0, i)
                                      .findLast(
                                        (x) =>
                                          x.authorId === target.memberId && x.text && !x.deletedAt,
                                      )?.text ?? ''
                                  ).slice(0, 200),
                                  answer: (m.text ?? '').slice(0, 1000),
                                })
                            : undefined
                        }
                        onReact={(r) => react(m, r)}
                        onReply={() => startReply(m)}
                        onEdit={() => startEdit(m)}
                        onPin={() =>
                          void run('pinChatMessage', { messageId: m.id, pinned: !m.pinned })
                        }
                        onDelete={() => setConfirm({ message: m, remove: m.authorId !== meId })}
                      />
                    )
                  }
                  onReact={canWrite ? (r) => react(m, r) : undefined}
                />
              </div>
            );
          })}
          {shownPending.map((p, i) => (
            <PendingRow
              key={p.clientId}
              pending={p}
              first={i === 0 && messages.at(-1)?.authorId !== meId}
              replyName={p.replyTo ? nameOf(p.replyTo.authorId) : ''}
              onRetry={() => void deliver(p)}
              onDiscard={() => {
                if (p.voice) URL.revokeObjectURL(p.voice.url);
                setPending((list) => list.filter((x) => x.clientId !== p.clientId));
              }}
            />
          ))}
        </div>
      </div>

      {unseen > 0 && !atBottom ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(11rem+env(safe-area-inset-bottom))] z-30 flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="pointer-events-auto inline-flex min-h-10 items-center gap-2 rounded-pill bg-primary px-4 text-sm font-bold text-on-primary shadow-raised"
          >
            <ArrowDown aria-hidden className="size-4" />
            {t('newPill', { count: unseen })}
          </button>
        </div>
      ) : null}

      {canWrite ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.6rem+env(safe-area-inset-bottom))] z-30 px-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            className="pointer-events-auto mx-auto flex max-w-3xl flex-col gap-1 rounded-card bg-surface-raised/95 p-1.5 shadow-raised ring-1 ring-inset ring-border/40 backdrop-blur-xl"
          >
            {target.kind === 'organizers' && inbox && !isOrganizer && !editing ? (
              <QuestionSuggestions tripId={tripId} text={text} />
            ) : null}
            {replyTo || editing ? (
              <div className="flex items-center gap-2 rounded-control bg-surface-sunken/70 py-1 pe-1 ps-3 text-sm">
                {editing ? (
                  <Pencil aria-hidden className="size-4 shrink-0 text-primary" />
                ) : (
                  <Reply aria-hidden className="size-4 shrink-0 text-primary rtl:-scale-x-100" />
                )}
                <span className="line-clamp-1 min-w-0 flex-1">
                  <span className="font-bold">
                    {editing
                      ? editing.voice
                        ? t('voice.editingWords')
                        : t('composer.editing')
                      : t('composer.replyingTo', { name: firstName(nameOf(replyTo!.authorId)) })}
                  </span>{' '}
                  {replyTo ? (
                    <span className="text-text-muted">
                      {lineOf(replyTo.text, replyTo.voice?.seconds)}
                    </span>
                  ) : null}
                </span>
                <IconButton
                  label={t('composer.cancel')}
                  icon={<X className="size-4" />}
                  onClick={cancelCompose}
                />
              </div>
            ) : null}
            {recorder.state.step === 'idle' && recorder.state.problem ? (
              <p role="alert" className="px-3 pt-1 text-xs font-semibold text-danger">
                {t(`voice.problems.${recorder.state.problem}`)}
              </p>
            ) : null}
            {recording ? (
              <VoiceComposer
                recorder={recorder}
                words={words}
                onWords={setWords}
                onSend={() => void sendVoice()}
              />
            ) : (
              <div className="flex items-end gap-1.5">
                <label htmlFor={`${hintId}-input`} className="sr-only">
                  {t('composer.label')}
                </label>
                <textarea
                  dir="auto"
                  id={`${hintId}-input`}
                  ref={inputRef}
                  rows={1}
                  value={text}
                  placeholder={placeholder}
                  aria-describedby={finePointer ? hintId : undefined}
                  onChange={(e) => {
                    setText(e.target.value);
                    const el = e.target;
                    el.style.height = 'auto';
                    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && (replyTo || editing)) {
                      e.preventDefault();
                      cancelCompose();
                    } else if (
                      e.key === 'Enter' &&
                      finePointer &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                  className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-base leading-snug text-text outline-none placeholder:text-text-muted"
                />
                {recorder.available && !text && !editing ? (
                  <button
                    type="button"
                    onClick={() => void recorder.start()}
                    aria-label={t('voice.record')}
                    title={t('voice.record')}
                    className="grid size-11 shrink-0 place-items-center rounded-pill bg-cta text-on-cta shadow-card transition-transform active:scale-95"
                  >
                    <Mic aria-hidden className="size-5" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!clean || over > 0}
                    aria-label={editing ? t('composer.save') : t('composer.send')}
                    title={editing ? t('composer.save') : t('composer.send')}
                    className="grid size-11 shrink-0 place-items-center rounded-pill bg-cta text-on-cta shadow-card transition-transform active:scale-95 disabled:opacity-45"
                  >
                    {editing ? (
                      <Pencil aria-hidden className="size-5" />
                    ) : (
                      <SendHorizontal aria-hidden className="size-5 rtl:-scale-x-100" />
                    )}
                  </button>
                )}
              </div>
            )}
            {finePointer ? (
              <p id={hintId} className="sr-only">
                {t('composer.enterHint')}
              </p>
            ) : null}
            {over > 0 ? (
              <p className="px-3 pb-1 text-xs font-semibold text-danger">
                {t('composer.tooLong', { count: over })}
              </p>
            ) : null}
          </form>
        </div>
      ) : null}

      {asQuestion ? (
        <QuestionForm
          tripId={tripId}
          start={asQuestion}
          hint={t('questionHint')}
          onClose={() => setAsQuestion(null)}
        />
      ) : null}

      {confirm ? (
        <Dialog
          open
          onOpenChange={(open) => !open && setConfirm(null)}
          title={confirm.remove ? t('removeTitle') : t('deleteTitle')}
          description={confirm.remove ? t('removeBody') : t('deleteBody')}
          closeLabel={tc('close')}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                {tc('cancel')}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const m = confirm.message;
                  setConfirm(null);
                  if (editing?.id === m.id) cancelCompose();
                  void run('deleteChatMessage', { messageId: m.id });
                }}
              >
                <Trash2 aria-hidden className="size-4" />
                {confirm.remove ? t('actions.remove') : t('actions.delete')}
              </Button>
            </>
          }
        >
          {confirm.message.text || confirm.message.voice ? (
            <MessageText
              text={lineOf(confirm.message.text, confirm.message.voice?.seconds)}
              className="rounded-control bg-surface-sunken/70 px-3 py-2 text-sm"
            />
          ) : null}
        </Dialog>
      ) : null}
    </div>
  );
}

function DaySeparator({ label }: { label: string }) {
  return (
    <div className="my-4 flex justify-center">
      <span className="rounded-pill bg-surface-raised/85 px-3 py-1 text-xs font-bold text-text-muted shadow-card backdrop-blur-md">
        {label}
      </span>
    </div>
  );
}

function bubbleClass(mine: boolean, last: boolean) {
  return cx(
    'min-w-0 rounded-[1.35rem] px-3.5 py-2 text-[0.95rem] leading-relaxed shadow-card',
    mine ? 'bg-primary text-on-primary' : 'bg-surface-raised text-text',
    last && (mine ? 'rounded-ee-md' : 'rounded-es-md'),
  );
}

function ReplyQuote({
  name,
  reply,
  mine,
  onJump,
}: {
  name: string;
  reply: ChatReply;
  mine: boolean;
  onJump?: (id: string) => void;
}) {
  const t = useTranslations('chat');
  const lineOf = useMessageLine();
  const body = (
    <>
      <span className="block text-xs font-bold">{reply.deleted ? '' : name}</span>
      <span className={cx('line-clamp-2 opacity-90', reply.deleted && 'italic')}>
        {reply.deleted ? t('replyDeleted') : lineOf(reply.text, reply.voice)}
      </span>
    </>
  );
  const cls = cx(
    'mb-1.5 block w-full rounded-[0.9rem] border-s-4 px-2.5 py-1 text-start text-sm',
    mine ? 'border-on-primary/60 bg-on-primary/15' : 'border-primary bg-primary-soft/60',
  );
  return onJump && !reply.deleted ? (
    <button type="button" onClick={() => onJump(reply.id)} className={cls}>
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

function MessageRow({
  message: m,
  mine,
  author,
  authorName,
  replyName,
  meId,
  first,
  last,
  time,
  fullTime,
  flashing,
  historyOpen,
  onToggleHistory,
  versionTime,
  reactorNames,
  onJump,
  menu,
  onReact,
}: {
  message: ChatMessage;
  mine: boolean;
  author: MemberCard | undefined;
  authorName: string;
  replyName: string;
  meId: string | undefined;
  first: boolean;
  last: boolean;
  time: string;
  fullTime: string;
  flashing: boolean;
  historyOpen: boolean;
  onToggleHistory: () => void;
  versionTime: (iso: string) => string;
  reactorNames: (ids: string[]) => string;
  onJump: (id: string) => void;
  menu: ReactNode;
  onReact?: (reaction: ChatReaction) => void;
}) {
  const t = useTranslations('chat');
  const deleted = Boolean(m.deletedAt);
  const reactions = chatReactions
    .map((r) => [r, m.reactions[r] ?? []] as const)
    .filter(([, ids]) => ids.length > 0);
  const edited = !deleted && m.history.length > 0;

  return (
    <div
      id={`msg-${m.id}`}
      className={cx(
        'flex scroll-mt-40 items-end gap-2',
        mine ? 'justify-end' : 'justify-start',
        first ? 'mt-3' : 'mt-0.5',
      )}
    >
      {!mine ? (
        last ? (
          <MemberAvatar member={author} name={authorName} />
        ) : (
          <span aria-hidden className="w-8 shrink-0" />
        )
      ) : null}
      <div
        className={cx(
          'group flex min-w-0 max-w-[85%] flex-col sm:max-w-[70%]',
          mine ? 'items-end' : 'items-start',
        )}
      >
        {first && !mine ? (
          <p className="mb-0.5 flex items-center gap-1.5 px-3 text-xs font-bold text-text-muted">
            {authorName}
            <RoleTag member={author} />
          </p>
        ) : null}
        <div className={cx('flex max-w-full items-center gap-1', mine && 'flex-row-reverse')}>
          <div
            title={fullTime}
            className={cx(
              bubbleClass(mine, last),
              deleted &&
                'bg-surface-raised/60 text-text-muted shadow-none ring-1 ring-inset ring-border/60',
              flashing && 'ring-4 ring-cta/70',
              'transition-shadow',
            )}
          >
            <span className="sr-only">{first && !mine ? '' : `${authorName}: `}</span>
            {m.pinned && !deleted ? (
              <p className="mb-0.5 flex items-center gap-1 text-xs font-bold opacity-80">
                <Pin aria-hidden className="size-3" />
                {t('pinned')}
              </p>
            ) : null}
            {m.replyTo && !deleted ? (
              <ReplyQuote name={replyName} reply={m.replyTo} mine={mine} onJump={onJump} />
            ) : null}
            {deleted ? (
              <p className="italic">{m.moderated ? t('removed') : t('deleted')}</p>
            ) : (
              <>
                {m.voice ? <StoredVoice id={m.id} voice={m.voice} mine={mine} /> : null}
                {m.text ? <MessageText text={m.text} className={m.voice ? 'mt-1' : ''} /> : null}
              </>
            )}
          </div>
          {menu}
        </div>

        {reactions.length ? (
          <div className={cx('mt-1 flex flex-wrap gap-1 px-1', mine && 'justify-end')}>
            {reactions.map(([r, ids]) => {
              const own = Boolean(meId && ids.includes(meId));
              const label = t('reactionLabel', {
                reaction: t(`reactions.${r}`),
                count: ids.length,
                mine: own ? 'yes' : 'no',
              });
              return (
                <button
                  key={r}
                  type="button"
                  disabled={!onReact}
                  aria-pressed={own}
                  aria-label={label}
                  title={reactorNames(ids)}
                  onClick={() => onReact?.(r)}
                  className={cx(
                    'inline-flex min-h-8 items-center gap-1 rounded-pill px-2 text-sm font-bold shadow-card ring-1 ring-inset transition-transform active:scale-95',
                    own
                      ? 'bg-primary-soft text-on-primary-soft ring-primary/60'
                      : 'bg-surface-raised text-text ring-border/60',
                  )}
                >
                  <span aria-hidden>{chatReactionEmoji[r]}</span>
                  <span aria-hidden>{ids.length}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {last || edited ? (
          <p
            className={cx(
              'mt-0.5 flex items-center gap-1 px-2 text-[0.6875rem] text-text-muted',
              mine && 'flex-row-reverse',
            )}
          >
            {last ? <span>{time}</span> : null}
            {edited ? (
              <button
                type="button"
                onClick={onToggleHistory}
                aria-expanded={historyOpen}
                className="rounded-control font-semibold underline-offset-2 hover:underline"
              >
                {historyOpen ? t('history.hide') : t('history.show')}
              </button>
            ) : null}
          </p>
        ) : null}

        {edited && historyOpen ? (
          <section
            aria-label={t('history.title')}
            className={cx(
              'mt-1 flex max-w-full flex-col gap-1',
              mine ? 'items-end' : 'items-start',
            )}
          >
            {[...m.history].reverse().map((v, i) => (
              <div
                key={`${v.at}-${i}`}
                className="max-w-full rounded-[1.1rem] bg-surface-sunken/80 px-3 py-1.5 text-sm text-text-muted ring-1 ring-inset ring-border/50"
              >
                <p className="text-[0.6875rem] font-bold uppercase tracking-wider">
                  {t('history.version', { time: versionTime(v.at) })}
                </p>
                <MessageText text={v.text} />
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** A sent voice message: its link is fetched with the others' on the screen, its sound when played. */
function StoredVoice({ id, voice, mine }: { id: string; voice: ChatVoice; mine: boolean }) {
  const { data } = useFileUrls('Message', id, 'full');
  return (
    <VoicePlayer
      src={data?.[0]?.url}
      seconds={voice.seconds}
      peaks={voice.peaks}
      onPrimary={mine}
      className="w-60 max-w-full py-0.5 sm:w-72"
    />
  );
}

function PendingRow({
  pending: p,
  first,
  replyName,
  onRetry,
  onDiscard,
}: {
  pending: Pending;
  first: boolean;
  replyName: string;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const t = useTranslations('chat');
  return (
    <div className={cx('flex justify-end', first ? 'mt-3' : 'mt-0.5')}>
      <div className="flex max-w-[85%] flex-col items-end sm:max-w-[70%]">
        <div
          className={cx(
            bubbleClass(true, true),
            p.status === 'sending' ? 'opacity-70' : 'ring-2 ring-danger',
          )}
        >
          {p.replyTo ? <ReplyQuote name={replyName} reply={p.replyTo} mine /> : null}
          {p.voice ? (
            <VoicePlayer
              src={p.voice.url}
              seconds={p.voice.seconds}
              peaks={p.voice.peaks}
              onPrimary
              className="w-60 max-w-full py-0.5 sm:w-72"
            />
          ) : null}
          {p.text ? <MessageText text={p.text} className={p.voice ? 'mt-1' : ''} /> : null}
        </div>
        {p.status === 'sending' ? (
          <p className="mt-0.5 px-2 text-[0.6875rem] text-text-muted">{t('sending')}</p>
        ) : (
          <p
            className="mt-1 flex flex-wrap items-center justify-end gap-2 px-1 text-xs"
            role="alert"
          >
            <span className="font-semibold text-danger">
              {t('failed')} {p.error}
            </span>
            <button type="button" onClick={onRetry} className="font-bold text-primary">
              {t('retry')}
            </button>
            <button type="button" onClick={onDiscard} className="font-semibold text-text-muted">
              {t('discard')}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

function MessageMenu({
  message: m,
  mine,
  meId,
  canWrite,
  canEdit,
  canPin,
  canRemove,
  onReact,
  onReply,
  onEdit,
  onQuestion,
  onPin,
  onDelete,
}: {
  message: ChatMessage;
  mine: boolean;
  meId: string | undefined;
  canWrite: boolean;
  /** Not while a voice message is made: it has the place of the text field. */
  canEdit: boolean;
  canPin: boolean;
  canRemove: boolean;
  onReact: (reaction: ChatReaction) => void;
  onReply: () => void;
  onEdit: () => void;
  /** *Add to the trip's questions*, on an organizer's own reply on a private line. */
  onQuestion?: () => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations('chat');
  const [open, setOpen] = useState(false);
  const [triggerRef, container] = usePortalContainer();
  const items: {
    key: string;
    label: string;
    icon: ReactNode;
    run: () => void;
    danger?: boolean;
  }[] = [];
  if (canWrite)
    items.push({
      key: 'reply',
      label: t('actions.reply'),
      icon: <Reply className="size-4 rtl:-scale-x-100" />,
      run: onReply,
    });
  if (m.text)
    items.push({
      key: 'copy',
      label: t('actions.copy'),
      icon: <Copy className="size-4" />,
      run: () => void navigator.clipboard?.writeText(m.text ?? ''),
    });
  if (mine && canEdit)
    items.push({
      key: 'edit',
      label: m.voice && !m.text ? t('voice.addWords') : t('actions.edit'),
      icon: <Pencil className="size-4" />,
      run: onEdit,
    });
  if (onQuestion && m.text)
    items.push({
      key: 'question',
      label: t('actions.addQuestion'),
      icon: <BookOpenCheck className="size-4" />,
      run: onQuestion,
    });
  if (canPin && canWrite)
    items.push({
      key: 'pin',
      label: m.pinned ? t('actions.unpin') : t('actions.pin'),
      icon: m.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />,
      run: onPin,
    });
  if (mine || canRemove)
    items.push({
      key: 'delete',
      label: mine ? t('actions.delete') : t('actions.remove'),
      icon: <Trash2 className="size-4" />,
      run: onDelete,
      danger: true,
    });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={t('actions.label')}
        title={t('actions.label')}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill text-text-muted opacity-0 transition-opacity hover:bg-text/8 hover:text-text focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-60"
      >
        <MoreHorizontal aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          side="top"
          align={mine ? 'end' : 'start'}
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex w-[17rem] flex-col gap-0.5 rounded-card bg-surface-raised p-1.5 text-text shadow-raised [animation:fade-in_150ms_ease]"
        >
          {canWrite ? (
            <div className="flex justify-between px-0.5 pb-1">
              {chatReactions.map((r) => {
                const own = Boolean(meId && (m.reactions[r] ?? []).includes(meId));
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={own}
                    aria-label={t(`reactions.${r}`)}
                    title={t(`reactions.${r}`)}
                    onClick={() => {
                      setOpen(false);
                      onReact(r);
                    }}
                    className={cx(
                      'grid size-10 place-items-center rounded-pill text-xl transition-transform hover:scale-110 hover:bg-text/6',
                      own && 'bg-primary-soft',
                    )}
                  >
                    <span aria-hidden>{chatReactionEmoji[r]}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setOpen(false);
                item.run();
              }}
              className={cx(
                'flex min-h-11 items-center gap-3 rounded-control px-3 text-start text-sm font-semibold',
                item.danger ? 'text-danger hover:bg-danger/10' : 'hover:bg-text/6',
              )}
            >
              <span aria-hidden className={cx('inline-flex', !item.danger && 'text-text-muted')}>
                {item.icon}
              </span>
              {item.label}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
