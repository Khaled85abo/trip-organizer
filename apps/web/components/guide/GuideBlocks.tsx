import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Lightbulb, Pointer } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { clipInfo, clipSources } from '@/lib/guide/clips';
import { shotAnchor, shotInfo, shotSrc } from '@/lib/guide/shots';
import { ClipPlayer } from './ClipPlayer';
import { ShotFigure, type ShotSpot } from './ShotFigure';

/**
 * The pieces a chapter is written with (content/guide/<locale>/…mdx). Server
 * components: they read the capture manifest and the app's own messages, so
 * a chapter's words and pictures stay in step with the app.
 */

/** A numbered part of a `<Screen>`: `<Spot at="gluten">Tick what you can't eat</Spot>`. */
export function Spot(_: { at?: string; children: ReactNode }) {
  return null;
}

/** A captured screen with its numbered parts: `<Screen id="profile-allergy" alt="…">`. */
export async function Screen({
  id,
  alt,
  caption,
  children,
}: {
  id: string;
  alt: string;
  caption?: ReactNode;
  children?: ReactNode;
}) {
  const locale = await getLocale();
  const t = await getTranslations('guide');
  const info = shotInfo(id);
  if (!info) {
    // A screen not captured yet: the words still stand; the check (scripts/check-guide.mjs) fails.
    return (
      <p role="note" className="my-6 rounded-card bg-surface-sunken p-4 text-sm text-text-muted">
        {alt}
      </p>
    );
  }
  const spots: ShotSpot[] = Children.toArray(children)
    .filter((child): child is ReactElement<{ at?: string; children: ReactNode }> =>
      isValidElement(child),
    )
    .map((child, i) => ({
      n: i + 1,
      box: child.props.at ? (shotAnchor(info, locale, child.props.at) ?? null) : null,
      label: child.props.children,
    }));
  return (
    <ShotFigure
      device={info.device}
      width={info.width}
      height={info.height}
      light={shotSrc(id, locale, 'light')}
      dark={shotSrc(id, locale, 'dark')}
      alt={alt}
      spots={spots}
      caption={caption}
      spotsLabel={t('onThisScreen')}
    />
  );
}

/** A clip of a real gesture: `<Clip id="swipe-days" alt="…" caption="…" />`. */
export async function Clip({ id, alt, caption }: { id: string; alt: string; caption?: string }) {
  const locale = await getLocale();
  const t = await getTranslations('guide');
  const info = clipInfo(id);
  if (!info) return null;
  return (
    <ClipPlayer
      {...clipSources(id, locale)}
      width={info.width}
      height={info.height}
      label={alt}
      caption={caption}
      playLabel={t('play')}
      pauseLabel={t('pause')}
    />
  );
}

/** "Your turn": what the reader does, in at most three steps (an ordered list inside). */
export async function YourTurn({ children }: { children: ReactNode }) {
  const t = await getTranslations('guide');
  return (
    <section className="guide-your-turn my-8" aria-label={t('yourTurn')}>
      <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-primary">
        <Pointer aria-hidden className="size-4" />
        {t('yourTurn')}
      </p>
      <div className="guide-your-turn-body">{children}</div>
    </section>
  );
}

/** "Good to know": a calm note, such as what the kitchen sees. */
export async function GoodToKnow({ children }: { children: ReactNode }) {
  const t = await getTranslations('guide');
  return (
    <aside className="guide-good-to-know my-8" aria-label={t('goodToKnow')}>
      <span aria-hidden className="guide-good-to-know-icon">
        <Lightbulb className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="font-bold text-text">{t('goodToKnow')}</p>
        <div className="text-text">{children}</div>
      </div>
    </aside>
  );
}

/**
 * A label exactly as the app shows it, from the app's messages:
 * `<Ui k="meal.confirm" />` → **Confirm choice**. scripts/check-guide.mjs
 * fails when the key is gone, so the guide never names a button that moved.
 */
export async function Ui({ k, values }: { k: string; values?: Record<string, string | number> }) {
  const t = await getTranslations();
  // Keys are checked by scripts/check-guide.mjs, not by the type system.
  const label = (t as unknown as (key: string, values?: Record<string, string | number>) => string)(
    k,
    values,
  );
  return <strong className="guide-ui">{label}</strong>;
}
