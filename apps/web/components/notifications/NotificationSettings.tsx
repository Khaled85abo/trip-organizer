'use client';

import { Check, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import {
  DEFAULT_QUIET_HOURS,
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
import { useNotificationPrefs } from '@/lib/notifications/prefs';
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

  if (phone.available === false)
    return (
      <Card title={t('phone.title')}>
        <p className="text-sm text-text-muted">{t('phone.unavailable')}</p>
      </Card>
    );
  return (
    <Card title={t('phone.title')}>
      {blocker ? (
        <p className="text-sm text-text-muted">{t(`phone.${blocker}` as 'phone.blocked')}</p>
      ) : (
        <Switch
          label={t('phone.label')}
          description={on ? t('phone.on') : t('phone.off')}
          checked={on}
          disabled={phone.state === null || phone.busy || phone.available === null}
          onChange={(next) => {
            setTest(null);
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

function Groups() {
  const t = useTranslations('notificationSettings');
  const { prefs, setChannel } = useNotificationPrefs();
  const emailOff = prefs?.emailNotifications === false;
  return (
    <Card title={t('groups.title')}>
      <p className="-mt-2 text-sm text-text-muted">{t('groups.hint')}</p>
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
                ) : (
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

function QuietHoursCard() {
  const t = useTranslations('notificationSettings');
  const { prefs, setQuietHours } = useNotificationPrefs();
  const quiet = prefs ? quietHoursOf(prefs) : DEFAULT_QUIET_HOURS;
  const change = (patch: Partial<QuietHours>) => setQuietHours({ ...quiet, ...patch });
  const time = (which: 'from' | 'to') => (
    <label className="flex items-center gap-2 text-sm font-semibold text-text">
      {t(`quiet.${which}`)}
      <input
        type="time"
        required
        value={quiet[which]}
        disabled={!prefs || !quiet.on}
        onChange={(e) =>
          /^\d{2}:\d{2}$/.test(e.target.value) && change({ [which]: e.target.value })
        }
        className="min-h-11 rounded-control border border-border-strong/60 bg-surface-raised px-3 tabular-nums text-text disabled:opacity-50"
      />
    </label>
  );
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
        {time('from')}
        {time('to')}
      </div>
    </Card>
  );
}

export function NotificationSettings() {
  const t = useTranslations('notificationSettings');
  const { prefs, setEmail, failed } = useNotificationPrefs();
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
      <Groups />
      <QuietHoursCard />
      {failed ? <Notice tone="danger">{t('saveFailed')}</Notice> : null}
    </div>
  );
}
