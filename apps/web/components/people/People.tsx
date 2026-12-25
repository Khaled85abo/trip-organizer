'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Crown, Mail, RotateCw, Send, Upload, UserMinus, UserRound, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, type ChangeEvent } from 'react';
import {
  type InvitableRole,
  invitableRoles,
  parseEmailList,
  toLanguage,
} from '@trip-organizer/shared';
import { FactDot } from '@/components/activity/ActivityFacts';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Select, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowCard } from '@/components/ui/RowCard';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';

interface InvitationRow {
  id: string;
  email: string;
  role: InvitableRole;
  status: 'sent' | 'accepted' | 'needs_approval' | 'revoked' | 'expired';
  expiresAt: string;
  sentCount: number;
  lastSentAt: string | null;
  acceptedByName: string | null;
  acceptedByEmail: string | null;
}

const statusTone: Record<InvitationRow['status'], BadgeTone> = {
  sent: 'primary',
  accepted: 'success',
  needs_approval: 'warning',
  revoked: 'neutral',
  expired: 'neutral',
};

/** Invite people, follow their invitations, approve joiners, and see who is on the trip. */
export function People({ tripId }: { tripId: string }) {
  const t = useTranslations('people');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const { data: timeline } = useTimeline(tripId);
  const invitationsKey = ['trip', tripId, 'invitations'];
  const { data: invitations, isPending } = useQuery({
    queryKey: invitationsKey,
    queryFn: () => cloud<InvitationRow[]>('listInvitations', { tripId }, sessionToken),
  });

  const [text, setText] = useState('');
  const [role, setRole] = useState<InvitableRole>('member');
  const [status, setStatus] = useState<{
    tone: 'success' | 'danger' | 'info';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const emails = useMemo(() => parseEmailList(text), [text]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['trip', tripId] });

  const readCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || file.size > 1_000_000) return;
    const content = await file.text();
    setText((current) => [current, content].filter(Boolean).join('\n'));
  };

  const invite = async () => {
    if (!emails.valid.length) return;
    setBusy(true);
    try {
      const result = await cloud<{
        sent: string[];
        resent: string[];
        skipped: string[];
        failed: string[];
      }>(
        'inviteMembers',
        { tripId, emails: emails.valid, role, locale: toLanguage(locale) },
        sessionToken,
      );
      setStatus({
        tone: result.failed.length ? 'danger' : 'success',
        text: t('result', {
          sent: result.sent.length + result.resent.length,
          skipped: result.skipped.length,
          failed: result.failed.length,
        }),
      });
      setText('');
      await refresh();
    } catch (error) {
      setStatus({ tone: 'danger', text: tr(errorKey(error) as 'errors.GENERIC') });
    } finally {
      setBusy(false);
    }
  };

  const act = async (name: string, params: Record<string, unknown>) => {
    try {
      await cloud(name, params, sessionToken);
      await refresh();
    } catch (error) {
      setStatus({ tone: 'danger', text: tr(errorKey(error) as 'errors.GENERIC') });
    }
  };

  const pending = (invitations ?? []).filter((i) => i.status === 'needs_approval');

  const roster = timeline?.roster ?? [];
  const me = timeline?.me;

  /** What an organizer can do about someone else on the trip; the owner is left alone. */
  const memberActions = (m: (typeof roster)[number]) => {
    if (!me?.isOrganizer || m.id === me.memberId || m.role === 'owner') return [];
    const name = m.displayName || '—';
    return [
      ...invitableRoles
        .filter((r) => r !== m.role)
        .map((r) => ({
          key: `role-${r}`,
          label: t('makeRole', { role: tr(`trips.role.${r}`) }),
          icon: <UserRound className="size-4" />,
          onSelect: () => void act('setMemberRole', { tripId, memberId: m.id, role: r }),
        })),
      me.role === 'owner' &&
        m.userId !== null && {
          key: 'hand-over',
          label: t('handOver'),
          icon: <Crown className="size-4" />,
          onSelect: () => {
            if (window.confirm(t('handOverConfirm', { name })))
              void act('transferOwnership', { tripId, memberId: m.id });
          },
        },
      {
        key: 'remove',
        label: t('remove'),
        icon: <UserMinus className="size-4" />,
        tone: 'danger' as const,
        onSelect: () => {
          if (window.confirm(t('removeConfirm', { name })))
            void act('removeMember', { tripId, memberId: m.id });
        },
      },
    ];
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHero art="people" title={t('heroTitle')} tagline={t('heroTagline')} />

      <section aria-labelledby="invite" className="flex flex-col gap-3">
        <SectionHeading id="invite" as="h2" title={t('inviteTitle')} />
        <div className="card flex flex-col gap-4 p-4 sm:p-5">
          <Field label={t('emails')} hint={t('emailsHint')}>
            <TextArea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="maria@example.se, ahmed@example.se"
            />
          </Field>
          <div className="flex flex-wrap items-end gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill bg-surface-raised/80 px-5 text-sm font-semibold text-primary ring-1 ring-inset ring-border-strong/45 transition-colors focus-within:outline focus-within:outline-3 focus-within:outline-focus hover:bg-surface-raised">
              <Upload aria-hidden className="size-4" />
              {t('csv')}
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={readCsv}
                className="sr-only"
              />
            </label>
            <Field label={t('role')} className="w-48">
              <Select value={role} onChange={(e) => setRole(e.target.value as InvitableRole)}>
                <option value="member">{tr('trips.role.member')}</option>
                <option value="helper">{tr('trips.role.helper')}</option>
                <option value="co_organizer">{tr('trips.role.co_organizer')}</option>
              </Select>
            </Field>
            {role === 'helper' ? (
              <p className="basis-full text-sm text-text-muted">{t('guideHint')}</p>
            ) : null}
          </div>
          {emails.invalid.length ? (
            <p className="text-sm font-semibold text-danger">
              {t('invalid', { list: emails.invalid.slice(0, 5).join(', ') })}
            </p>
          ) : null}
          {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
          <Button
            size="lg"
            className="w-full sm:w-fit"
            onClick={invite}
            disabled={busy || !emails.valid.length}
          >
            <Send aria-hidden className="size-4" />
            {t('send', { count: emails.valid.length })}
          </Button>
        </div>
      </section>

      {pending.length ? (
        <section aria-labelledby="approvals" className="flex flex-col gap-3">
          <SectionHeading
            id="approvals"
            as="h2"
            title={t('approvalsTitle')}
            hint={t('approvalsBody')}
          />
          <ul className="flex flex-col gap-3">
            {pending.map((i) => (
              <li key={i.id}>
                <RowCard
                  leading={<Avatar name={i.acceptedByName ?? '?'} decorative />}
                  title={i.acceptedByName ?? '—'}
                  subtitle={t('approvalLine', {
                    name: i.acceptedByName ?? '—',
                    account: i.acceptedByEmail ?? '—',
                    invited: i.email,
                  })}
                >
                  <div className="flex flex-wrap gap-2 ps-14">
                    <Button
                      onClick={() =>
                        void act('approveInvitation', { invitationId: i.id, approve: true })
                      }
                    >
                      <Check aria-hidden className="size-4" />
                      {t('approve')}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void act('approveInvitation', { invitationId: i.id, approve: false })
                      }
                    >
                      <X aria-hidden className="size-4" />
                      {t('decline')}
                    </Button>
                  </div>
                </RowCard>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="roster" className="flex flex-col gap-3">
        <SectionHeading id="roster" as="h2" title={t('rosterTitle', { count: roster.length })} />
        <ul className="grid gap-3 sm:grid-cols-2">
          {roster.map((m) => (
            <li key={m.id} className="card flex min-h-16 items-center gap-3 px-4 py-3">
              <Avatar name={m.displayName || '?'} decorative />
              <span className="min-w-0 flex-1 truncate font-bold text-text">
                {m.displayName || tc('loading')}
              </span>
              {m.rsvp === 'no' ? <Badge tone="warning">{t('notComing')}</Badge> : null}
              <Badge tone={m.role === 'member' ? 'neutral' : 'primary'}>
                {tr(`trips.role.${m.role}`)}
              </Badge>
              {memberActions(m).length ? (
                <RowMenu
                  label={t('moreFor', { email: m.displayName || '—' })}
                  items={memberActions(m)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="invitations" className="flex flex-col gap-3">
        <SectionHeading id="invitations" as="h2" title={t('invitationsTitle')} />
        {isPending ? (
          <Skeleton className="h-24" />
        ) : !invitations?.length ? (
          <Notice>{t('noInvitations')}</Notice>
        ) : (
          <ul className="card divide-y divide-border/80 px-4 py-1 sm:px-5">
            {invitations.map((i) => (
              <li key={i.id} className="flex min-h-16 items-center gap-3 py-2.5">
                <FactDot Icon={Mail} hue="blue" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold text-text">{i.email}</span>
                  {i.lastSentAt ? (
                    <span className="text-xs text-text-muted">
                      {t('sentAt', {
                        date: format.dateTime(new Date(i.lastSentAt), { dateStyle: 'medium' }),
                      })}
                    </span>
                  ) : null}
                </span>
                <Badge tone={statusTone[i.status]}>{t(`statuses.${i.status}`)}</Badge>
                {i.status === 'sent' || i.status === 'expired' ? (
                  <RowMenu
                    label={t('moreFor', { email: i.email })}
                    items={[
                      {
                        key: 'resend',
                        label: t('resend'),
                        icon: <RotateCw className="size-4" />,
                        onSelect: () => void act('resendInvitation', { invitationId: i.id }),
                      },
                      i.status === 'sent' && {
                        key: 'revoke',
                        label: t('revoke'),
                        icon: <X className="size-4" />,
                        tone: 'danger',
                        onSelect: () => void act('revokeInvitation', { invitationId: i.id }),
                      },
                    ]}
                  />
                ) : (
                  <span aria-hidden className="size-11 shrink-0" />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
