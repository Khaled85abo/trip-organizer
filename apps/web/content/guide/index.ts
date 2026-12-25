import type { ComponentType } from 'react';
import type { MDXComponents } from 'mdx/types';

/**
 * The guide's words (docs/plans/guide.md, 7): one MDX file per chapter and
 * language. Listed here so the bundler sees every file; scripts/check-guide.mjs
 * checks that every language has the same chapters and the same ids.
 */
export interface GuideMeta {
  title: string;
  tagline: string;
}

export interface GuideModule {
  default: ComponentType<{ components?: MDXComponents }>;
  meta: GuideMeta;
}

type Loader = () => Promise<GuideModule>;

const en: Record<string, Loader> = {
  'story/invitation': () => import('./en/story/invitation.mdx'),
  'story/six-digits': () => import('./en/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./en/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./en/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./en/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./en/story/getting-there.mdx'),
  'story/trip-morning': () => import('./en/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./en/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./en/story/plan-changes.mdx'),
  'story/lost': () => import('./en/story/lost.mdx'),
  'story/memories': () => import('./en/story/memories.mdx'),
  'organizer/start': () => import('./en/organizer/start.mdx'),
  'organizer/look': () => import('./en/organizer/look.mdx'),
  'organizer/plan': () => import('./en/organizer/plan.mdx'),
  'organizer/choices': () => import('./en/organizer/choices.mdx'),
  'organizer/invite': () => import('./en/organizer/invite.mdx'),
  'organizer/partners': () => import('./en/organizer/partners.mdx'),
  'organizer/progress': () => import('./en/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./en/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./en/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./en/group-guide.mdx'),
  'partner/partner': () => import('./en/partner.mdx'),
};

const sv: Record<string, Loader> = {
  'story/invitation': () => import('./sv/story/invitation.mdx'),
  'story/six-digits': () => import('./sv/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./sv/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./sv/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./sv/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./sv/story/getting-there.mdx'),
  'story/trip-morning': () => import('./sv/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./sv/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./sv/story/plan-changes.mdx'),
  'story/lost': () => import('./sv/story/lost.mdx'),
  'story/memories': () => import('./sv/story/memories.mdx'),
  'organizer/start': () => import('./sv/organizer/start.mdx'),
  'organizer/look': () => import('./sv/organizer/look.mdx'),
  'organizer/plan': () => import('./sv/organizer/plan.mdx'),
  'organizer/choices': () => import('./sv/organizer/choices.mdx'),
  'organizer/invite': () => import('./sv/organizer/invite.mdx'),
  'organizer/partners': () => import('./sv/organizer/partners.mdx'),
  'organizer/progress': () => import('./sv/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./sv/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./sv/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./sv/group-guide.mdx'),
  'partner/partner': () => import('./sv/partner.mdx'),
};

const ar: Record<string, Loader> = {
  'story/invitation': () => import('./ar/story/invitation.mdx'),
  'story/six-digits': () => import('./ar/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./ar/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./ar/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./ar/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./ar/story/getting-there.mdx'),
  'story/trip-morning': () => import('./ar/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./ar/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./ar/story/plan-changes.mdx'),
  'story/lost': () => import('./ar/story/lost.mdx'),
  'story/memories': () => import('./ar/story/memories.mdx'),
  'organizer/start': () => import('./ar/organizer/start.mdx'),
  'organizer/look': () => import('./ar/organizer/look.mdx'),
  'organizer/plan': () => import('./ar/organizer/plan.mdx'),
  'organizer/choices': () => import('./ar/organizer/choices.mdx'),
  'organizer/invite': () => import('./ar/organizer/invite.mdx'),
  'organizer/partners': () => import('./ar/organizer/partners.mdx'),
  'organizer/progress': () => import('./ar/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./ar/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./ar/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./ar/group-guide.mdx'),
  'partner/partner': () => import('./ar/partner.mdx'),
};

const fi: Record<string, Loader> = {
  'story/invitation': () => import('./fi/story/invitation.mdx'),
  'story/six-digits': () => import('./fi/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./fi/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./fi/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./fi/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./fi/story/getting-there.mdx'),
  'story/trip-morning': () => import('./fi/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./fi/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./fi/story/plan-changes.mdx'),
  'story/lost': () => import('./fi/story/lost.mdx'),
  'story/memories': () => import('./fi/story/memories.mdx'),
  'organizer/start': () => import('./fi/organizer/start.mdx'),
  'organizer/look': () => import('./fi/organizer/look.mdx'),
  'organizer/plan': () => import('./fi/organizer/plan.mdx'),
  'organizer/choices': () => import('./fi/organizer/choices.mdx'),
  'organizer/invite': () => import('./fi/organizer/invite.mdx'),
  'organizer/partners': () => import('./fi/organizer/partners.mdx'),
  'organizer/progress': () => import('./fi/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./fi/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./fi/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./fi/group-guide.mdx'),
  'partner/partner': () => import('./fi/partner.mdx'),
};

const fa: Record<string, Loader> = {
  'story/invitation': () => import('./fa/story/invitation.mdx'),
  'story/six-digits': () => import('./fa/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./fa/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./fa/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./fa/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./fa/story/getting-there.mdx'),
  'story/trip-morning': () => import('./fa/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./fa/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./fa/story/plan-changes.mdx'),
  'story/lost': () => import('./fa/story/lost.mdx'),
  'story/memories': () => import('./fa/story/memories.mdx'),
  'organizer/start': () => import('./fa/organizer/start.mdx'),
  'organizer/look': () => import('./fa/organizer/look.mdx'),
  'organizer/plan': () => import('./fa/organizer/plan.mdx'),
  'organizer/choices': () => import('./fa/organizer/choices.mdx'),
  'organizer/invite': () => import('./fa/organizer/invite.mdx'),
  'organizer/partners': () => import('./fa/organizer/partners.mdx'),
  'organizer/progress': () => import('./fa/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./fa/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./fa/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./fa/group-guide.mdx'),
  'partner/partner': () => import('./fa/partner.mdx'),
};

const fr: Record<string, Loader> = {
  'story/invitation': () => import('./fr/story/invitation.mdx'),
  'story/six-digits': () => import('./fr/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./fr/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./fr/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./fr/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./fr/story/getting-there.mdx'),
  'story/trip-morning': () => import('./fr/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./fr/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./fr/story/plan-changes.mdx'),
  'story/lost': () => import('./fr/story/lost.mdx'),
  'story/memories': () => import('./fr/story/memories.mdx'),
  'organizer/start': () => import('./fr/organizer/start.mdx'),
  'organizer/look': () => import('./fr/organizer/look.mdx'),
  'organizer/plan': () => import('./fr/organizer/plan.mdx'),
  'organizer/choices': () => import('./fr/organizer/choices.mdx'),
  'organizer/invite': () => import('./fr/organizer/invite.mdx'),
  'organizer/partners': () => import('./fr/organizer/partners.mdx'),
  'organizer/progress': () => import('./fr/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./fr/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./fr/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./fr/group-guide.mdx'),
  'partner/partner': () => import('./fr/partner.mdx'),
};

const de: Record<string, Loader> = {
  'story/invitation': () => import('./de/story/invitation.mdx'),
  'story/six-digits': () => import('./de/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./de/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./de/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./de/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./de/story/getting-there.mdx'),
  'story/trip-morning': () => import('./de/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./de/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./de/story/plan-changes.mdx'),
  'story/lost': () => import('./de/story/lost.mdx'),
  'story/memories': () => import('./de/story/memories.mdx'),
  'organizer/start': () => import('./de/organizer/start.mdx'),
  'organizer/look': () => import('./de/organizer/look.mdx'),
  'organizer/plan': () => import('./de/organizer/plan.mdx'),
  'organizer/choices': () => import('./de/organizer/choices.mdx'),
  'organizer/invite': () => import('./de/organizer/invite.mdx'),
  'organizer/partners': () => import('./de/organizer/partners.mdx'),
  'organizer/progress': () => import('./de/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./de/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./de/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./de/group-guide.mdx'),
  'partner/partner': () => import('./de/partner.mdx'),
};

const tr: Record<string, Loader> = {
  'story/invitation': () => import('./tr/story/invitation.mdx'),
  'story/six-digits': () => import('./tr/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./tr/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./tr/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./tr/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./tr/story/getting-there.mdx'),
  'story/trip-morning': () => import('./tr/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./tr/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./tr/story/plan-changes.mdx'),
  'story/lost': () => import('./tr/story/lost.mdx'),
  'story/memories': () => import('./tr/story/memories.mdx'),
  'organizer/start': () => import('./tr/organizer/start.mdx'),
  'organizer/look': () => import('./tr/organizer/look.mdx'),
  'organizer/plan': () => import('./tr/organizer/plan.mdx'),
  'organizer/choices': () => import('./tr/organizer/choices.mdx'),
  'organizer/invite': () => import('./tr/organizer/invite.mdx'),
  'organizer/partners': () => import('./tr/organizer/partners.mdx'),
  'organizer/progress': () => import('./tr/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./tr/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./tr/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./tr/group-guide.mdx'),
  'partner/partner': () => import('./tr/partner.mdx'),
};

const es: Record<string, Loader> = {
  'story/invitation': () => import('./es/story/invitation.mdx'),
  'story/six-digits': () => import('./es/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./es/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./es/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./es/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./es/story/getting-there.mdx'),
  'story/trip-morning': () => import('./es/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./es/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./es/story/plan-changes.mdx'),
  'story/lost': () => import('./es/story/lost.mdx'),
  'story/memories': () => import('./es/story/memories.mdx'),
  'organizer/start': () => import('./es/organizer/start.mdx'),
  'organizer/look': () => import('./es/organizer/look.mdx'),
  'organizer/plan': () => import('./es/organizer/plan.mdx'),
  'organizer/choices': () => import('./es/organizer/choices.mdx'),
  'organizer/invite': () => import('./es/organizer/invite.mdx'),
  'organizer/partners': () => import('./es/organizer/partners.mdx'),
  'organizer/progress': () => import('./es/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./es/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./es/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./es/group-guide.mdx'),
  'partner/partner': () => import('./es/partner.mdx'),
};

const ru: Record<string, Loader> = {
  'story/invitation': () => import('./ru/story/invitation.mdx'),
  'story/six-digits': () => import('./ru/story/six-digits.mdx'),
  'story/tell-them-once': () => import('./ru/story/tell-them-once.mdx'),
  'story/things-that-need-you': () => import('./ru/story/things-that-need-you.mdx'),
  'story/choosing-lunch': () => import('./ru/story/choosing-lunch.mdx'),
  'story/getting-there': () => import('./ru/story/getting-there.mdx'),
  'story/trip-morning': () => import('./ru/story/trip-morning.mdx'),
  'story/free-afternoon': () => import('./ru/story/free-afternoon.mdx'),
  'story/plan-changes': () => import('./ru/story/plan-changes.mdx'),
  'story/lost': () => import('./ru/story/lost.mdx'),
  'story/memories': () => import('./ru/story/memories.mdx'),
  'organizer/start': () => import('./ru/organizer/start.mdx'),
  'organizer/look': () => import('./ru/organizer/look.mdx'),
  'organizer/plan': () => import('./ru/organizer/plan.mdx'),
  'organizer/choices': () => import('./ru/organizer/choices.mdx'),
  'organizer/invite': () => import('./ru/organizer/invite.mdx'),
  'organizer/partners': () => import('./ru/organizer/partners.mdx'),
  'organizer/progress': () => import('./ru/organizer/progress.mdx'),
  'organizer/on-the-day': () => import('./ru/organizer/on-the-day.mdx'),
  'organizer/after': () => import('./ru/organizer/after.mdx'),
  'group-guide/group-guide': () => import('./ru/group-guide.mdx'),
  'partner/partner': () => import('./ru/partner.mdx'),
};

const byLocale: Record<string, Record<string, Loader>> = {
  en,
  sv,
  ar,
  fi,
  fa,
  fr,
  de,
  tr,
  es,
  ru,
};

/** A chapter's words in a language, falling back to English (pseudo-RTL, and a language without a guide yet). */
export function loadChapter(locale: string, book: string, slug: string): Promise<GuideModule> {
  const key = `${book}/${slug}`;
  const loader = byLocale[locale]?.[key] ?? en[key];
  if (!loader) throw new Error(`No guide chapter ${key}`);
  return loader();
}
