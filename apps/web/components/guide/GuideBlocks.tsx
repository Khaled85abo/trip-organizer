import { cache, Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { CircleAlert, Lightbulb } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { isLiveScreen, liveDevice, liveScreenPath, liveSizes } from '@/lib/guide/live';
import { cx } from '@/lib/cx';
import { ScreenFigure, type ScreenPart } from './ScreenFigure';

/**
 * The pieces a topic is written with (content/guide/<locale>/…mdx). Server
 * components: they show the app's own screens and messages, so a topic's words
 * and screens stay in step with the app.
 */

/** A numbered part of a `<Screen>`: `<Spot at="gluten">Tick what you can't eat</Spot>`. */
export function Spot(_: { at?: string; children: ReactNode }) {
  return null;
}

/** The screens of the page being written so far: React keeps one per request. */
const shownSoFar = cache(() => ({ screens: 0 }));

/**
 * A screen of the app with its numbered parts: `<Screen id="profile-allergy" alt="…">`.
 * It is the app's own screen (docs/plans/guide-live-screens.md); what it shows and
 * which parts it has is in content/guide-screens/screens.ts.
 */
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
  // Before anything is waited for, so they are counted in their order on the page.
  const first = isLiveScreen(id) && shownSoFar().screens++ === 0;
  const locale = await getLocale();
  const t = await getTranslations('guide');
  if (!isLiveScreen(id)) {
    // A screen not recorded yet: the words still stand; the check (scripts/check-guide.mjs) fails.
    return (
      <p role="note" className="my-6 rounded-card bg-surface-sunken p-4 text-sm text-text-muted">
        {alt}
      </p>
    );
  }
  const parts: ScreenPart[] = Children.toArray(children)
    .filter((child): child is ReactElement<{ at?: string; children: ReactNode }> =>
      isValidElement(child),
    )
    .map((child, i) => ({
      n: i + 1,
      at: child.props.at ?? null,
      label: child.props.children,
    }));
  const device = liveDevice(id);
  return (
    <ScreenFigure
      device={device}
      {...liveSizes[device]}
      src={liveScreenPath(id, locale)}
      alt={alt}
      first={first}
      parts={parts}
      caption={caption}
      partsLabel={t('onThisScreen')}
    />
  );
}

/** "Good to know": a calm note, such as what the kitchen sees. */
export async function GoodToKnow({ children }: { children: ReactNode }) {
  const t = await getTranslations('guide');
  return (
    <Note className="guide-note-good" title={t('goodToKnow')} icon={<Lightbulb />}>
      {children}
    </Note>
  );
}

/** "Important": what the reader must not miss, such as when an answer cannot be changed. */
export async function Important({ children }: { children: ReactNode }) {
  const t = await getTranslations('guide');
  return (
    <Note className="guide-note-important" title={t('important')} icon={<CircleAlert />}>
      {children}
    </Note>
  );
}

function Note({
  title,
  icon,
  className,
  children,
}: {
  title: string;
  icon: ReactNode;
  className: string;
  children: ReactNode;
}) {
  return (
    <aside className={cx('guide-note', className)} aria-label={title}>
      <span aria-hidden className="guide-note-icon">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-extrabold text-text">{title}</p>
        <div className="guide-note-body">{children}</div>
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
