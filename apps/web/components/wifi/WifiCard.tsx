'use client';

import { Check, Copy, Printer, QrCode } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText, wifiPayload, type Wifi } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { PrintSheet } from '@/components/ui/PrintSheet';
import { QrCodeSvg } from '@/components/ui/QrCodeSvg';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';

/**
 * A step's Wi-Fi (docs/plans/close-at-hand.md, section 4): the network, the
 * password to copy, and the code another phone joins with. It comes with the
 * plan the phone keeps, so it is there before there is any network. Organizers
 * print it for the door.
 */
export function WifiCard({
  timeline,
  activity,
}: {
  timeline: Timeline;
  activity: TimelineActivity;
}) {
  const t = useTranslations('wifi');
  const tc = useTranslations('common');
  const [showing, setShowing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [copied, setCopied] = useState(false);
  const { wifi } = activity;
  if (!wifi || activity.status === 'cancelled') return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(wifi.password!);
      setCopied(true);
    } catch {
      // The browser would not: the password is there to read and to mark.
      setCopied(false);
    }
  };

  return (
    <section id="wifi" aria-labelledby="wifi-title" className="card flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <AppIcon name="wifi" size="lg" />
        <div className="min-w-0">
          <h3 id="wifi-title" className="text-sm text-text-muted">
            {t('title')}
          </h3>
          <p className="text-xl font-extrabold leading-snug break-words text-text">
            <bdi>{wifi.name}</bdi>
          </p>
        </div>
      </div>
      {wifi.password ? (
        <p className="flex flex-col">
          <span className="text-sm text-text-muted">{t('password')}</span>
          <span
            dir="ltr"
            className="select-all self-start font-mono text-lg font-semibold break-all text-text"
          >
            {wifi.password}
          </span>
        </p>
      ) : (
        <p className="text-sm text-text-muted">{t('open')}</p>
      )}
      {wifi.note ? (
        <p dir="auto" className="text-sm text-text">
          {wifi.note}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {wifi.password ? (
          <Button variant="secondary" onClick={() => void copy()}>
            {copied ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <Copy aria-hidden className="size-4" />
            )}
            {copied ? tc('copied') : t('copy')}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={() => setShowing(true)}>
          <QrCode aria-hidden className="size-4" />
          {t('showCode')}
        </Button>
        {timeline.me.isOrganizer ? (
          <Button variant="ghost" onClick={() => setPrinting(true)}>
            <Printer aria-hidden className="size-4" />
            {t('print')}
          </Button>
        ) : null}
      </div>
      <Dialog
        open={showing}
        onOpenChange={setShowing}
        title={wifi.name}
        description={t('scan')}
        closeLabel={tc('close')}
      >
        {/* White in every theme: that is what cameras read. */}
        <div className="flex justify-center rounded-card bg-white p-3">
          <QrCodeSvg payload={wifiPayload(wifi)} label={t('codeLabel', { name: wifi.name })} />
        </div>
      </Dialog>
      {printing ? (
        <PrintSheet themeId={timeline.trip.themeId} onPrinted={() => setPrinting(false)}>
          <WifiSheet wifi={wifi} timeline={timeline} activity={activity} />
        </PrintSheet>
      ) : null}
    </section>
  );
}

/** For the reception desk or the cabin's door: one block that fits an A5 as well as an A4. */
function WifiSheet({
  wifi,
  timeline,
  activity,
}: {
  wifi: Wifi;
  timeline: Timeline;
  activity: TimelineActivity;
}) {
  const t = useTranslations('wifi');
  const locale = useLocale();
  return (
    <div className="mx-auto flex w-[116mm] flex-col items-center gap-[5mm] rounded-[8mm] border-[0.5mm] border-border p-[8mm] text-center text-text">
      <p className="text-[4.5mm] text-text-muted">
        {pickText(timeline.trip.title, locale)} · {pickText(activity.title, locale)}
      </p>
      <p className="font-display text-[13mm] leading-none font-extrabold">{t('title')}</p>
      <div className="w-[70mm]">
        <QrCodeSvg payload={wifiPayload(wifi)} label={t('codeLabel', { name: wifi.name })} />
      </div>
      <p className="text-[4.5mm]">{t('scan')}</p>
      <dl className="flex flex-col gap-[3mm]">
        <div>
          <dt className="text-[4mm] text-text-muted">{t('network')}</dt>
          <dd className="text-[7mm] font-extrabold break-words">
            <bdi>{wifi.name}</bdi>
          </dd>
        </div>
        {wifi.password ? (
          <div>
            <dt className="text-[4mm] text-text-muted">{t('password')}</dt>
            <dd dir="ltr" className="font-mono text-[7mm] font-bold break-all">
              {wifi.password}
            </dd>
          </div>
        ) : null}
      </dl>
      {wifi.note ? (
        <p dir="auto" className="text-[4.5mm]">
          {wifi.note}
        </p>
      ) : null}
    </div>
  );
}
