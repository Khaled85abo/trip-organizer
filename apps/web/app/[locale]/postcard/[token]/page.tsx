import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  isThemeId,
  postcardTokenSchema,
  type PostcardView,
  type ThemeId,
} from '@trip-organizer/shared';
import { PostcardCard } from '@/components/postcards/PostcardCard';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

/** Never indexed, and the link's token never leaves in a Referer header. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * A painted postcard for the people at home (docs/plans/day-companions.md,
 * section 9): no account, a link that expires, and that card and nothing
 * else of the trip.
 */
export default async function PostcardPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('postcards');
  const { mode } = await readAppearance();
  const res = postcardTokenSchema.safeParse(token).success
    ? await parseFunction<PostcardView>('postcardByToken', { token })
    : null;
  const card = res?.ok ? res.result : undefined;
  const themeId: ThemeId = card && isThemeId(card.themeId) ? card.themeId : 'home';

  return (
    <ThemeScope themeId={themeId} mode={mode} ambient={false} className="min-h-dvh">
      <main
        id="main"
        className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-4 py-8"
      >
        {card ? (
          <>
            <h1 className="text-center font-display text-2xl text-text">
              {t('fromTitle', { name: card.senderName, city: card.city })}
            </h1>
            <PostcardCard
              id={token.slice(0, 12)}
              plate={card.plateUrl}
              photo={
                card.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.photoUrl}
                    alt={t('photoAlt')}
                    className="aspect-square w-full object-cover"
                  />
                ) : null
              }
              message={card.message}
              senderName={card.senderName}
              city={card.city}
              place={card.place}
              date={card.date}
              art={card.art}
            />
            <p className="text-center text-sm text-text-muted">{t('recipientNote')}</p>
          </>
        ) : (
          <div className="card flex flex-col items-center gap-2 p-8 text-center">
            <h1 className="font-display text-2xl text-text">{t('goneTitle')}</h1>
            <p className="text-text-muted">{t('goneBody')}</p>
          </div>
        )}
      </main>
    </ThemeScope>
  );
}
