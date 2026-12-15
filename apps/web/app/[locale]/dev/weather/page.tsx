import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { WeatherGallery } from '@/components/weather/WeatherGallery';
import { isDev } from '@/lib/env';

/**
 * Development only: every weather state (9 conditions × day and night × 4
 * seasons) with the temporary plates, the graded cover photo or the graded
 * sky, for review and screenshots (docs/plans/weather-scenes.md, 4.3).
 * `?show=cover|sky`, `?season=winter`; `?weather=rain&light=night…` shows one
 * state full screen. Not translated.
 */
export default async function WeatherGalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isDev) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return <WeatherGallery query={await searchParams} />;
}
