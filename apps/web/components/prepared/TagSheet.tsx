import { Scissors } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TagKind } from '@trip-organizer/shared';
import { QrCodeSvg } from '@/components/ui/QrCodeSvg';
import { cx } from '@/lib/cx';
import { ltr } from '@/lib/text/bidi';

export interface PrintedTag {
  id: string;
  /** Large on a badge; on a stub to cut off for a wristband or a luggage tag. */
  name: string;
  /** The address in the code. */
  url: string;
}

/**
 * Badges, wristbands and luggage tags on paper, in millimetres: 8 badges or
 * luggage tags on a page, 10 wristbands. What is worn or hangs on a bag never
 * shows a name: that is on a strip to cut off, so that each finds its owner.
 */
export function TagSheet({
  kind,
  tags,
  trip,
  phone,
}: {
  kind: TagKind;
  tags: PrintedTag[];
  /** Name and days on a badge; null leaves them out. */
  trip: { title: string; dates: string } | null;
  /** Printed beside the code; null when only the code should lead to it. */
  phone: string | null;
}) {
  return (
    <ul
      className={cx(
        'grid w-fit gap-[4mm] print:mx-[1mm]',
        kind === 'wristband' ? 'grid-cols-1' : 'grid-cols-1 print:grid-cols-[90mm_90mm]',
      )}
    >
      {tags.map((tag) => (
        <li key={tag.id} className="break-inside-avoid">
          {kind === 'badge' ? (
            <Badge tag={tag} trip={trip} phone={phone} />
          ) : (
            <Cut tag={tag} phone={phone} band={kind === 'wristband'} />
          )}
        </li>
      ))}
    </ul>
  );
}

const paper = 'overflow-hidden border border-[#9aa3b2] bg-[#ffffff] text-[#000000]';

function Badge({
  tag,
  trip,
  phone,
}: {
  tag: PrintedTag;
  trip: { title: string; dates: string } | null;
  phone: string | null;
}) {
  const t = useTranslations('tags');
  const long = tag.name.length > 16;
  return (
    <div className={cx(paper, 'flex h-[60mm] w-[90mm] flex-col rounded-[3mm]')}>
      <div className="flex min-h-[11mm] items-center bg-primary px-[5mm] text-on-primary">
        <bdi className="line-clamp-1 text-[4.2mm] font-bold">{trip?.title}</bdi>
      </div>
      <div className="flex flex-1 items-center gap-[4mm] px-[5mm]">
        <div className="min-w-0 flex-1">
          <p
            className={cx(
              'break-words font-extrabold leading-[1.1]',
              long ? 'text-[6.5mm]' : 'text-[9mm]',
            )}
          >
            <bdi>{tag.name}</bdi>
          </p>
          {trip ? <p className="mt-[2mm] text-[3.6mm] text-[#4a5568]">{trip.dates}</p> : null}
        </div>
        <div className="w-[27mm] shrink-0 text-center">
          <QrCodeSvg payload={tag.url} label={t('code', { name: tag.name })} />
          <p className="text-[2.6mm] leading-tight text-[#4a5568]">{t('ifFound')}</p>
          {phone ? <p className="text-[2.8mm] font-bold">{ltr(phone)}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** A wristband or a luggage tag, with the owner's name on a strip to cut off. */
function Cut({ tag, phone, band }: { tag: PrintedTag; phone: string | null; band: boolean }) {
  const t = useTranslations('tags');
  return (
    <div className={cx(paper, 'flex', band ? 'h-[24mm] w-[186mm]' : 'h-[60mm] w-[90mm] flex-col')}>
      <div
        className={cx(
          'flex flex-1 items-center',
          band ? 'gap-[5mm] ps-[8mm]' : 'gap-[4mm] ps-[4mm] pe-[4mm]',
        )}
      >
        {band ? null : (
          <span
            aria-hidden
            className="size-[5mm] shrink-0 self-start rounded-full border border-[#9aa3b2] mt-[4mm]"
          />
        )}
        <div className={cx('shrink-0', band ? 'w-[21mm]' : 'w-[34mm]')}>
          <QrCodeSvg payload={tag.url} label={t('code', { name: tag.name })} />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cx('font-extrabold leading-tight', band ? 'text-[5mm]' : 'text-[4.4mm]')}>
            {t('ifFound')}
          </p>
          {phone ? (
            <p className={cx('font-bold', band ? 'text-[6mm]' : 'text-[3.8mm]')}>{ltr(phone)}</p>
          ) : null}
        </div>
      </div>
      <div
        className={cx(
          'flex items-center gap-[2mm] border-dashed border-[#6b7280] text-[3.2mm]',
          band ? 'w-[46mm] border-s px-[3mm]' : 'h-[11mm] border-t px-[4mm]',
        )}
      >
        <Scissors aria-hidden className="size-[4mm] shrink-0" />
        <bdi className="line-clamp-2 font-semibold">{tag.name}</bdi>
      </div>
    </div>
  );
}
