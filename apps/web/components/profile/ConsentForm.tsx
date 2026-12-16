'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { hasNeeds } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, useTimeline, type Timeline } from '@/lib/parse/timeline';

/**
 * The consent step (docs/08-privacy-and-security.md#consent): in plain
 * language, per trip, and changeable at any time. Without consent the
 * organizer handles needs directly with the member.
 */
export function ConsentForm({ tripId, firstTime }: { tripId: string; firstTime: boolean }) {
  const { data } = useTimeline(tripId);
  if (!data) return <Skeleton className="h-80" />;
  return <ConsentEditor tripId={tripId} firstTime={firstTime} data={data} />;
}

function ConsentEditor({
  tripId,
  firstTime,
  data,
}: {
  tripId: string;
  firstTime: boolean;
  data: Timeline;
}) {
  const t = useTranslations('consent');
  const tr = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const current = data.consent;
  // Defaults for a first answer: share with organizers and anonymously with partners, never names.
  const [organizers, setOrganizers] = useState(
    current ? current.organizers && !current.withdrawnAt : true,
  );
  const [partners, setPartners] = useState(current ? current.partners : true);
  const [partnerNames, setPartnerNames] = useState(current ? current.partnerNames : false);
  const [emergency, setEmergency] = useState(current ? current.shareEmergencyContact : true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const profileFilled = Boolean(
    data.profile && (hasNeeds(data.profile) || data.profile.emergencyContact),
  );

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await cloud(
        'setConsent',
        {
          tripId,
          organizers,
          partners: organizers && partners,
          partnerNames: organizers && partners && partnerNames,
          shareEmergencyContact: emergency,
        },
        sessionToken,
      );
      await queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });
      router.push(`/trips/${tripId}`);
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-3xl">
          {firstTime ? t('welcomeTitle', { name: data.me.displayName || '' }) : t('title')}
        </h2>
        <p className="text-text-muted">{t('intro')}</p>
      </div>

      <section className="card flex flex-col gap-3 p-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <UserRound aria-hidden className="size-5 text-primary" />
          {t('profileTitle')}
        </h3>
        <p className="text-sm text-text-muted">
          {profileFilled ? t('profileFilled') : t('profileEmpty')}
        </p>
        <Button asChild variant="secondary" className="w-fit">
          <Link href={`/profile?returnTo=${encodeURIComponent(`/trips/${tripId}/welcome`)}`}>
            {profileFilled ? t('editProfile') : t('fillProfile')}
          </Link>
        </Button>
      </section>

      <section className="card flex flex-col gap-5 p-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <ShieldCheck aria-hidden className="size-5 text-primary" />
          {t('shareTitle')}
        </h3>
        <Switch
          label={t('organizers')}
          description={t('organizersHint')}
          checked={organizers}
          onChange={setOrganizers}
        />
        <Switch
          label={t('partners')}
          description={t('partnersHint')}
          checked={organizers && partners}
          disabled={!organizers}
          onChange={setPartners}
        />
        <Switch
          label={t('partnerNames')}
          description={t('partnerNamesHint')}
          checked={organizers && partners && partnerNames}
          disabled={!organizers || !partners}
          onChange={setPartnerNames}
        />
        <Switch
          label={t('emergency')}
          description={t('emergencyHint')}
          checked={organizers && emergency}
          disabled={!organizers}
          onChange={setEmergency}
        />
        {!organizers ? <Notice tone="warning">{t('declineNote')}</Notice> : null}
        <p className="text-sm text-text-muted">{t('withdrawNote')}</p>
      </section>

      <Notice tone="info">{t('safety')}</Notice>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button size="lg" onClick={save} disabled={busy} className="w-fit">
        {busy ? tr('common.saving') : t('continue')}
        <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </Button>
      {firstTime ? (
        // What comes after joining, told as a story (docs/plans/guide.md, 6).
        <p className="text-sm text-text-muted">
          {t('guideIntro')}{' '}
          <Link
            href="/guide/story/things-that-need-you"
            className="font-bold text-primary underline"
          >
            {t('guideLink')}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
