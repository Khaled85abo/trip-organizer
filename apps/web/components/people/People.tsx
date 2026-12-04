'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Mail, RotateCw, Send, Upload, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, type ChangeEvent } from 'react';
import { parseEmailList, type InvitableRole } from '@trip-organizer/shared';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Select, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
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
        { tripId, emails: emails.valid, role, locale: locale === 'sv' ? 'sv' : 'en' },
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

  return (
    <div className="flex flex-col gap-8">
      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-display text-2xl">{t('inviteTitle')}</h2>
        <Field label={t('emails')} hint={t('emailsHint')}>
          <TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="maria@example.se, ahmed@example.se"
          />
        </Field>
        <div className="flex flex-wrap items-end gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control bg-primary-soft px-4 text-sm font-medium text-on-primary-soft">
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
              <option value="co_organizer">{tr('trips.role.co_organizer')}</option>
            </Select>
          </Field>
          <Button onClick={invite} disabled={busy || !emails.valid.length}>
            <Send aria-hidden className="size-4" />
            {t('send', { count: emails.valid.length })}
          </Button>
        </div>
        {emails.invalid.length ? (
          <p className="text-sm text-danger">
            {t('invalid', { list: emails.invalid.slice(0, 5).join(', ') })}
          </p>
        ) : null}
        {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
      </section>

      {pending.length ? (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-2xl">{t('approvalsTitle')}</h2>
          <p className="text-sm text-text-muted">{t('approvalsBody')}</p>
          <ul className="flex flex-col gap-2">
            {pending.map((i) => (
              <li
                key={i.id}
                className="flex flex-wrap items-center gap-3 rounded-control bg-surface-sunken px-3 py-2"
              >
                <span className="flex-1 text-sm">
                  {t('approvalLine', {
                    name: i.acceptedByName ?? '—',
                    account: i.acceptedByEmail ?? '—',
                    invited: i.email,
                  })}
                </span>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void act('approveInvitation', { invitationId: i.id, approve: true })
                  }
                >
                  <Check aria-hidden className="size-4" />
                  {t('approve')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    void act('approveInvitation', { invitationId: i.id, approve: false })
                  }
                >
                  <X aria-hidden className="size-4" />
                  {t('decline')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">{t('invitationsTitle')}</h2>
        {isPending ? (
          <Skeleton className="h-24" />
        ) : !invitations?.length ? (
          <p className="text-text-muted">{t('noInvitations')}</p>
        ) : (
          <ul className="card divide-y divide-border p-0">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Mail aria-hidden className="size-4 text-text-muted" />
                <span className="min-w-0 flex-1 truncate text-sm">{i.email}</span>
                <Badge tone={statusTone[i.status]}>{t(`statuses.${i.status}`)}</Badge>
                {i.lastSentAt ? (
                  <span className="text-xs text-text-muted">
                    {t('sentAt', {
                      date: format.dateTime(new Date(i.lastSentAt), { dateStyle: 'medium' }),
                    })}
                  </span>
                ) : null}
                {i.status === 'sent' || i.status === 'expired' ? (
                  <Button
                    variant="ghost"
                    onClick={() => void act('resendInvitation', { invitationId: i.id })}
                  >
                    <RotateCw aria-hidden className="size-4" />
                    {t('resend')}
                  </Button>
                ) : null}
                {i.status === 'sent' ? (
                  <Button
                    variant="ghost"
                    onClick={() => void act('revokeInvitation', { invitationId: i.id })}
                  >
                    <X aria-hidden className="size-4" />
                    {t('revoke')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">
          {t('rosterTitle', { count: timeline?.roster.length ?? 0 })}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(timeline?.roster ?? []).map((m) => (
            <li key={m.id} className="card flex items-center gap-3 px-4 py-3">
              <Avatar name={m.displayName || '?'} decorative />
              <span className="flex-1 truncate font-medium">{m.displayName || tc('loading')}</span>
              <Badge tone={m.role === 'member' ? 'neutral' : 'primary'}>
                {tr(`trips.role.${m.role}`)}
              </Badge>
              {m.rsvp === 'no' ? <Badge tone="warning">{t('notComing')}</Badge> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
