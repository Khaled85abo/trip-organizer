'use client';

import { ArrowLeft, Compass, FileText, Pencil } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { pickText } from '@trip-organizer/shared';
import { ActionPanel } from '@/components/actions/ActionPanel';
import { OwnTicketInfo } from '@/components/actions/TravelPicker';
import { NextTimeCard } from '@/components/earlier/StepNotes';
import { FacilitiesSection } from '@/components/facilities/FacilitiesSection';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { geoOf } from '@/components/map/routes';
import { WifiCard } from '@/components/wifi/WifiCard';
import { Link } from '@/i18n/navigation';
import { useTimeline } from '@/lib/parse/timeline';
import { buildPoints } from '@/lib/trip/points';
import { StepText } from '@/components/easyRead/StepText';
import { EventTickets } from '@/components/documents/EventTickets';
import { KeepMeal } from '@/components/moments/KeepMeal';
import { PlaceStory } from '@/components/moments/PlaceStory';
import { StepQuestions } from '@/components/quietHelpers/StepQuestions';
import { SitOut } from '@/components/quietHelpers/SitOut';
import { MealCheck } from '@/components/companions/MealCheck';
import { SoundtrackRow } from '@/components/soundtrack/Soundtrack';
import { StampButton } from '@/components/passport/StampButton';
import { TalkCard } from '@/components/talk/Talk';
import { SendPostcard } from '@/components/postcards/PostcardComposer';
import { FactTable, useActivityFacts } from './ActivityFacts';
import { Countdown, Directions, LiveStatusChip, ModuleContent, YourPart } from './ActivityParts';
import { PodBoard } from './PodBoard';

/**
 * One activity in full, after design/: the illustration and the name, the
 * facts that matter to the member, their choices, then everything else.
 */
export function ActivityScreen({ tripId, activityId }: { tripId: string; activityId: string }) {
  const t = useTranslations('journey');
  const { data, isPending } = useTimeline(tripId);
  const points = useMemo(() => (data ? buildPoints(data) : []), [data]);
  const point = points.find((p) => p.activity.id === activityId);
  // What the member still has that day after this step: *Sit out the rest of the day*.
  const laterThatDay =
    point !== undefined &&
    points.some(
      (p) =>
        p.day === point.day &&
        p.joined &&
        p.activity.status !== 'cancelled' &&
        p.activity.startAt > point.activity.startAt,
    );
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data || !point) return <EmptyState title={t('activityMissing')} />;
  return <ActivityView tripId={tripId} point={point} timeline={data} laterThatDay={laterThatDay} />;
}

function ActivityView({
  tripId,
  point,
  timeline,
  laterThatDay,
}: {
  laterThatDay: boolean;
  tripId: string;
  point: NonNullable<ReturnType<typeof buildPoints>[number]>;
  timeline: NonNullable<ReturnType<typeof useTimeline>['data']>;
}) {
  const t = useTranslations('journey');
  const tm = useTranslations('modules');
  const locale = useLocale();
  // The network has its own card below, with the password.
  const facts = useActivityFacts(point, timeline).filter((f) => f.key !== 'wifi');
  const { activity } = point;
  const muted = point.phase === 'past' || activity.status === 'cancelled' || point.skipped;
  const showDetails = Boolean(
    activity.description ||
    activity.easyText ||
    activity.location ||
    !['gathering', 'meal'].includes(activity.type),
  );

  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/trips/${tripId}?focus=${activity.id}`}
          aria-label={t('backToJourney')}
          title={t('backToJourney')}
          className="glass inline-flex size-11 items-center justify-center rounded-pill text-text"
        >
          <ArrowLeft aria-hidden className="size-5 rtl:-scale-x-100" />
        </Link>
        {timeline.me.isOrganizer ? (
          <div className="flex gap-2">
            <Button asChild variant="secondary">
              <Link href={`/trips/${tripId}/plan`}>
                <Pencil aria-hidden className="size-4" />
                {t('editInPlan')}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={`/trips/${tripId}/report/${activity.id}`}>
                <FileText aria-hidden className="size-4" />
                {t('report')}
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      <header className="flex items-center gap-4 sm:gap-6">
        <Bubble
          tone={activityTone(activity)}
          active={!muted}
          muted={muted}
          className="size-32 sm:size-44"
        >
          <ModuleArt kind={activityArt(activity)} />
        </Bubble>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-text-muted">
            {tm(`${activity.type}.name`)}
          </p>
          <h2 className="text-3xl font-extrabold leading-tight text-text sm:text-4xl">
            {pickText(activity.title, locale)}
          </h2>
          <p className="text-base text-text-muted sm:text-lg">{t(`taglines.${activity.type}`)}</p>
          <div className="mt-1">
            <Countdown activity={activity} />
          </div>
        </div>
      </header>

      <LiveStatusChip status={activity.liveStatus} />
      {point.skipped ? <SitOut timeline={timeline} point={point} laterThatDay={false} /> : null}
      <MealCheck tripId={tripId} activity={activity} timeline={timeline} joined={point.joined} />
      {point.joined ? (
        <div className="flex flex-wrap items-start gap-2 empty:hidden">
          <StampButton
            tripId={tripId}
            activity={activity}
            passportOn={timeline.trip.settings.passport}
          />
          <SendPostcard timeline={timeline} activity={activity} />
        </div>
      ) : null}
      <FactTable facts={facts} />
      <WifiCard timeline={timeline} activity={activity} />
      <TalkCard point={point} timeline={timeline} />

      {point.actions.length ? (
        <section aria-labelledby="your-choices" className="flex flex-col gap-3">
          <div className="px-1">
            <h3 id="your-choices" className="text-2xl font-extrabold text-text">
              {t('yourChoices')}
            </h3>
            <p className="text-text-muted">{t('yourChoicesHint')}</p>
          </div>
          <div className="card p-4 sm:p-5">
            <ActionPanel
              tripId={tripId}
              point={point}
              profile={timeline.profile}
              timeZone={timeline.trip.timeZone}
            />
          </div>
        </section>
      ) : point.skipped ? null : (
        <YourPart point={point} timeline={timeline} />
      )}
      <KeepMeal timeline={timeline} point={point} />
      {point.skipped ? null : (
        <SitOut timeline={timeline} point={point} laterThatDay={laterThatDay} />
      )}

      {showDetails ? (
        <section aria-labelledby="details" className="flex flex-col gap-3">
          <h3 id="details" className="px-1 text-2xl font-extrabold text-text">
            {t('details')}
          </h3>
          <div className="card flex flex-col gap-4 p-4 sm:p-5">
            <StepText activity={activity} />
            <ModuleContent activity={activity} />
            <Directions location={activity.location} />
            {activity.location?.geo && activity.status !== 'cancelled' && point.phase !== 'past' ? (
              <Button asChild variant="secondary" className="w-fit">
                <Link href={`/trips/${tripId}/find?step=${activity.id}`}>
                  <Compass aria-hidden className="size-4" />
                  {t('findIt')}
                </Link>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {activity.type === 'transport' && activity.status !== 'cancelled' ? (
        <SoundtrackRow timeline={timeline} />
      ) : null}

      <PlaceStory timeline={timeline} activity={activity} />

      <FacilitiesSection
        tripId={tripId}
        geo={activity.status === 'cancelled' ? null : geoOf(activity)}
        facilities={activity.facilities}
        profile={timeline.profile}
      />

      <StepQuestions tripId={tripId} activityId={activity.id} />

      <OwnTicketInfo tripId={tripId} activity={activity} />
      <EventTickets tripId={tripId} activity={activity} timeline={timeline} />

      {activity.type === 'free_time' && point.joined ? (
        <section className="card p-4 sm:p-5">
          <PodBoard activity={activity} timeline={timeline} />
        </section>
      ) : null}

      <NextTimeCard timeline={timeline} activity={activity} />
    </article>
  );
}
