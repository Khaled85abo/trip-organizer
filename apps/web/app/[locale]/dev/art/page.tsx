import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { AppMark } from '@/components/art/AppMark';
import { Bubble } from '@/components/art/Bubble';
import { artKinds, artTone } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Scenery } from '@/components/art/Scenery';
import { isDev } from '@/lib/env';

/** Development only: every illustration and scenery, for reviewing the art. Not translated. */
export default async function ArtGalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  if (!isDev) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main id="main" className="relative mx-auto flex max-w-6xl flex-col gap-10 p-6">
      <div aria-hidden className="app-backdrop" />
      <h1 className="flex items-center gap-3 text-3xl font-extrabold">
        <AppMark className="size-14" />
        Art
      </h1>
      <ul className="grid grid-cols-3 gap-10 sm:grid-cols-4">
        {artKinds.map((kind, i) => (
          <li key={kind} className="flex flex-col items-center gap-3">
            <Bubble tone={artTone(kind)} active={i === 0} className="size-40">
              <ModuleArt kind={kind} live />
            </Bubble>
            <span className="text-sm font-semibold">{kind}</span>
          </li>
        ))}
      </ul>
      {(['archipelago', 'winter-aurora', 'home'] as const).map((id) => (
        <div
          key={id}
          data-theme={id}
          data-mode="light"
          className="relative h-72 overflow-hidden rounded-card"
        >
          <div className="app-backdrop !absolute" />
          <Scenery themeId={id} className="absolute inset-0 size-full" />
        </div>
      ))}
      <div
        data-theme="winter-aurora"
        data-mode="dark"
        className="relative h-72 overflow-hidden rounded-card"
      >
        <div className="app-backdrop !absolute" />
        <Scenery themeId="winter-aurora" className="absolute inset-0 size-full" />
      </div>
    </main>
  );
}
