import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { tagTokenSchema, type FoundTag } from '@trip-organizer/shared';
import { FoundTagView } from '@/components/tag-view/FoundTagView';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/** Someone scanned a badge, a wristband or a luggage tag (docs/plans/well-prepared.md, section 6). */
export default async function FoundTagPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const res = tagTokenSchema.safeParse(token).success
    ? await parseFunction<FoundTag>('foundTag', { token })
    : null;
  // A server that does not answer is not an ended code: somebody may be waiting for the call.
  const ended = res === null || (!res.ok && res.error === 'LINK_INVALID');
  return (
    <FoundTagView
      locale={locale}
      token={token}
      found={res?.ok ? (res.result ?? null) : null}
      ended={ended}
      mode={mode}
    />
  );
}
