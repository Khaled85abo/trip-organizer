'use client';

import { Check, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import {
  DEFAULT_QUIET_HOURS,
  emailOnlyGroups,
  notificationGroups,
  quietHoursOf,
  wantsChannel,
  type NotificationChannel,
  type NotificationGroup,
  type QuietHours,
} from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import type { AppIconName } from '@/components/icons/catalog';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import { useNotificationPrefs, type NotificationPrefsControl } from '@/lib/notifications/prefs';
import type { PushState } from '@/lib/pwa/push';
import { usePhoneNotifications } from '@/lib/pwa/usePush';

/**
 * Notifications (docs/plans/web-push.md, section 3.4), after design/'s
 * Settings and Dietary Preferences screens: this phone, email, what the member
 * hears about (five groups, phone and email each) and quiet hours. The bell
 * gets everything whatever is chosen here.
 */
export const groupIcons: Record<NotificationGroup, AppIconName> = {
  safety: 'safety',
  plan: 'trip-route',
  reminders: 'schedule',
  chat: 'support',
  organizer: 'profile',
  memories: 'old-trips',
};

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="card flex flex-col gap-4 p-5">
      <h2 id={id} className="text-lg font-extrabold text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** What stops this phone, when something does. */
const blockers: Partial<Record<PushState, string>> = {
  'production-only': 'productionOnly',
  'install-first': 'installFirst',
  unsupported: 'unsupported',
  blocked: 'blocked',
};

function ThisPhone() {
  const t = useTranslations('notificationSettings');
  const te = useTranslations();
  const phone = usePhoneNotifications();
  const [test, setTest] = useState<'sent' | 'failed' | null>(null);
  const on = phone.state === 'on';
  const blocker = phone.state ? blockers[phone.state] : undefined;
  // When the browser says no, the switch gives way to the reason: focus goes there, not to the page.
  const reason = useRef<HTMLParagraphElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (blocker && toggled.current) reason.current?.focus();
  }, [blocker]);

  if (phone.available === false)
    return (
      <Card title={t('phone.title')}>
        <p className="text-sm text-text-muted">{t('phone.unavailable')}</p>
      </Card>
    );
  return (
    <Card title={t('phone.title')}>
      {blocker ? (
        <p ref={reason} tabIndex={-1} className="text-sm text-text-muted outline-none">
          {t(`phone.${blocker}` as 'phone.blocked')}
        </p>
      ) : (
        <Switch
          label={t('phone.label')}
          description={on ? t('phone.on') : t('phone.off')}
          checked={on}
          disabled={phone.state === null || phone.busy || phone.available === null}
          onChange={(next) => {
            setTest(null);
            toggled.current = true;
            void (next ? phone.turnOn() : phone.turnOff());
          }}
        />
      )}
      {phone.error ? <Notice tone="danger">{te(phone.error as 'errors.GENERIC')}</Notice> : null}
      {on ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setTest(null);
              void phone
                .test()
                .then((sent) => setTest(sent ? 'sent' : 'failed'))
                .catch(() => setTest('failed'));
            }}
          >
            <Send aria-hidden className="size-4 rtl:-scale-x-100" />
            {t('phone.test')}
          </Button>
          <p role="status" className="text-sm text-text-muted">
            {test === 'sent' ? t('phone.testSent') : test === 'failed' ? t('phone.testFailed') : ''}
          </p>
        </div>
      ) : null}
    </Card>
  );
}

/** A small on/off chip for one channel of one group. */
function ChannelChip({
  label,
  name,
  on,
  disabled,
  onChange,
}: {
  label: string;
  name: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={name}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cx(
        'inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-sm font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50',
        on
          ? 'bg-primary text-on-primary'
          : 'bg-surface-sunken text-text-muted ring-1 ring-inset ring-border-strong/50',
      )}
    >
      {on ? <Check aria-hidden className="size-4" strokeWidth={3} /> : null}
      {label}
    </button>
  );
}

function Groups({ control }: { control: NotificationPrefsControl }) {
  const t = useTranslations('notificationSettings');
  const { prefs, setChannel } = control;
  const emailOff = prefs?.emailNotifications === false;
  return (
    <Card title={t('groups.title')}>
      <p className="-mt-2 text-sm text-text-muted">{t('groups.hint')}</p>
      {/* Why some news never buzzes (docs/plans/web-push.md, D7–D10). */}
      <p className="rounded-control bg-surface-sunken/70 px-3 py-2 text-sm text-text">
        {t('groups.phoneRule')}
      </p>
      <ul className="flex flex-col divide-y divide-border/70">
        {notificationGroups.map((group) => {
          const name = t(`groups.${group}.name`);
          const chip = (channel: NotificationChannel) => (
            <ChannelChip
              label={t(`groups.${channel}`)}
              name={t('groups.channel', { group: name, channel: t(`groups.${channel}`) })}
              on={wantsChannel(prefs, group, channel)}
              disabled={!prefs || (channel === 'email' && emailOff)}
              onChange={(on) => group !== 'safety' && setChannel(group, channel, on)}
            />
          );
          return (
            <li key={group} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-start gap-3">
                <AppIcon name={groupIcons[group]} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-text">{name}</p>
                  <p className="text-sm text-text-muted">{t(`groups.${group}.hint`)}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 ps-11">
                {group === 'safety' ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-success/15 px-3 text-sm font-semibold text-text">
                    <Check aria-hidden className="size-4 text-success" strokeWidth={3} />
                    {t('groups.phoneAlways')}
                  </span>
                ) : emailOnlyGroups.includes(group) ? null : (
                  chip('push')
                )}
                {group === 'safety' ? null : chip('email')}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** A time that is saved when the member is done with it, not at every keystroke. */
function ClockInput({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onCommit: (value: string) => void;
}) {
  // A draft only while the member edits; otherwise the stored time.
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && /^\d{2}:\d{2}$/.test(draft) && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-text">
      {label}
      <input
        type="time"
        value={draft ?? value}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        className="min-h-11 rounded-control border border-border-strong/60 bg-surface-raised px-3 tabular-nums text-text disabled:opacity-50"
      />
    </label>
  );
}

function QuietHoursCard({ control }: { control: NotificationPrefsControl }) {
  const t = useTranslations('notificationSettings');
  const { prefs, setQuietHours } = control;
  const quiet = prefs ? quietHoursOf(prefs) : DEFAULT_QUIET_HOURS;
  const change = (patch: Partial<QuietHours>) => setQuietHours({ ...quiet, ...patch });
  return (
    <Card title={t('quiet.title')}>
      <Switch
        label={t('quiet.label')}
        description={t('quiet.hint')}
        checked={quiet.on}
        disabled={!prefs}
        onChange={(on) => change({ on })}
      />
      <div className="flex flex-wrap gap-4">
        {(['from', 'to'] as const).map((which) => (
          <ClockInput
            key={which}
            label={t(`quiet.${which}`)}
            value={quiet[which]}
            disabled={!prefs || !quiet.on}
            onCommit={(value) => change({ [which]: value })}
          />
        ))}
      </div>
    </Card>
  );
}

export function NotificationSettings() {
  const t = useTranslations('notificationSettings');
  // One set of settings for every card, so a refused save anywhere is said here.
  const control = useNotificationPrefs();
  const { prefs, setEmail, failed } = control;
  return (
    <div className="flex flex-col gap-4">
      <ThisPhone />
      <Card title={t('email.title')}>
        <Switch
          label={t('email.label')}
          description={t('email.hint')}
          checked={prefs?.emailNotifications !== false}
          disabled={!prefs}
          onChange={setEmail}
        />
      </Card>
      <Groups control={control} />
      <QuietHoursCard control={control} />
      {failed ? <Notice tone="danger">{t('saveFailed')}</Notice> : null}
    </div>
  );
}
