/**
 * Prayer times (docs/plans/shared-moments.md, section 4): what a member chose,
 * kept on this phone only. Belief is theirs: nothing here is ever sent, and
 * it is wiped at sign-out with the rest (lib/storage/local.ts). Without the
 * library that works the times out, so My Trip can ask "is it on?" for free.
 */
export const prayerMethods = [
  'mwl',
  'ummAlQura',
  'egypt',
  'karachi',
  'dubai',
  'qatar',
  'kuwait',
  'singapore',
  'turkey',
  'tehran',
  'northAmerica',
] as const;
export type PrayerMethod = (typeof prayerMethods)[number];

/** The region each method is named after (a CLDR region code); the Muslim World League has a name of its own. */
export const methodRegions: Record<Exclude<PrayerMethod, 'mwl'>, string> = {
  ummAlQura: 'SA',
  egypt: 'EG',
  karachi: 'PK',
  dubai: 'AE',
  qatar: 'QA',
  kuwait: 'KW',
  singapore: 'SG',
  turkey: 'TR',
  tehran: 'IR',
  northAmerica: '003',
};

const byCountry: Record<string, PrayerMethod> = {
  SA: 'ummAlQura',
  YE: 'ummAlQura',
  EG: 'egypt',
  SY: 'egypt',
  LB: 'egypt',
  PS: 'egypt',
  IQ: 'egypt',
  SD: 'egypt',
  LY: 'egypt',
  PK: 'karachi',
  IN: 'karachi',
  BD: 'karachi',
  AF: 'karachi',
  AE: 'dubai',
  OM: 'dubai',
  QA: 'qatar',
  KW: 'kuwait',
  SG: 'singapore',
  MY: 'singapore',
  ID: 'singapore',
  TR: 'turkey',
  IR: 'tehran',
  US: 'northAmerica',
  CA: 'northAmerica',
};

/** The method a country's mosques usually follow. */
export const methodFor = (country: string | null): PrayerMethod =>
  (country && byCountry[country]) || 'mwl';

export interface PrayerSettings {
  /** Show the next prayer on My Trip. */
  shown: boolean;
  /** Fasting: suhoor and iftar too. */
  fasting: boolean;
  /** Null: the one usual in the country. */
  method: PrayerMethod | null;
  /** The later Asr of the Hanafi school. */
  lateAsr: boolean;
}

export const prayerKey = (userId: string) => `to_prayer:${userId}`;

export function readPrayer(raw: string | null): PrayerSettings {
  let kept: Partial<Record<keyof PrayerSettings, unknown>> = {};
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (parsed && typeof parsed === 'object') kept = parsed;
  } catch {
    // Not ours: start afresh.
  }
  return {
    shown: kept.shown === true,
    fasting: kept.fasting === true,
    method: prayerMethods.find((m) => m === kept.method) ?? null,
    lateAsr: kept.lateAsr === true,
  };
}
