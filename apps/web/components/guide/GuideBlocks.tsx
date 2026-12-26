import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { CircleAlert, Lightbulb } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { clipInfo, clipSources } from '@/lib/guide/clips';
import { isLiveScreen, liveDevice, liveScreenPath, liveSizes } from '@/lib/guide/live';
import { shotAnchor, shotInfo, shotSrc } from '@/lib/guide/shots';
import { cx } from '@/lib/cx';
import { ClipPlayer } from './ClipPlayer';
import { ShotFigure, type ShotSpot } from './ShotFigure';

/**
 * The pieces a topic is written with (content/guide/<locale>/…mdx). Server
 * components: they read the capture manifest and the app's own messages, so
 * a topic's words and pictures stay in step with the app.
 */

/** A numbered part of a `<Screen>`: `<Spot at="gluten">Tick what you can't eat</Spot>`. */
export function Spot(_: { at?: string; children: ReactNode }) {
  return null;
}

/**
 * A screen of the app with its numbered parts: `<Screen id="profile-allergy" alt="…">`.
 * The app's own screen when it has a recording (lib/guide/live.ts), a picture otherwise.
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
  const locale = await getLocale();
  const t = await getTranslations('guide');
  if (isLiveScreen(id)) {
    const device = liveDevice(id);
    return (
      <ShotFigure
        device={device}
        {...liveSizes[device]}
        show={{ live: liveScreenPath(id, locale) }}
        alt={alt}
        spots={[]}
        caption={caption}
        spotsLabel={t('onThisScreen')}
      />
    );
  }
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
      show={{ light: shotSrc(id, locale, 'light'), dark: shotSrc(id, locale, 'dark') }}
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
