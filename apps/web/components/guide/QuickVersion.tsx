import { getTranslations } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone, type ArtKind } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Link } from '@/i18n/navigation';

/** "In a hurry?": the story in three cards, each linked to its chapter (plan 3.2). */
export async function QuickVersion() {
  const t = await getTranslations('guide.quick');
  const cards: { key: 'join' | 'needs' | 'day'; art: ArtKind; href: string }[] = [
    { key: 'join', art: 'sparkles', href: '/guide/story/six-digits' },
    { key: 'needs', art: 'care', href: '/guide/story/tell-them-once' },
    { key: 'day', art: 'sailboat', href: '/guide/story/trip-morning' },
  ];
  return (
    <section aria-labelledby="quick-title" className="mt-8">
      <h2 id="quick-title" className="px-1 text-2xl font-extrabold text-text">
        {t('title')}
      </h2>
      <p className="px-1 text-text-muted">{t('body')}</p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {cards.map(({ key, art, href }, i) => (
          <li key={key}>
            <Link href={href} className="card flex h-full flex-col gap-3 p-4 hover:shadow-raised">
              <span className="flex items-center gap-3">
                <Bubble tone={artTone(art)} className="size-12 shrink-0">
                  <ModuleArt kind={art} />
                </Bubble>
                <span className="text-3xl font-extrabold text-primary">{i + 1}</span>
              </span>
              <span className="font-extrabold leading-snug text-text">{t(key)}</span>
              <span className="text-sm text-text-muted">{t(`${key}Body`)}</span>
              <span className="mt-auto text-sm font-bold text-primary">{t('read')}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
