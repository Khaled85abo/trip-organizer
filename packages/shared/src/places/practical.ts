import { countries, countryInfo } from './countries';

/**
 * Good to know about a destination (docs/plans/well-prepared.md, section 3):
 * its money, its roads, and which of the shared customs notes belong to it.
 * The notes' words are in the message catalogues (`goodToKnow.notes`). Nothing
 * is looked up online, so all of it works offline.
 *
 * What a wrong line could hurt someone with is left out on purpose: emergency
 * numbers come from the organizers, except 112, which the whole EU guarantees,
 * and tap water is only called fine where that is well established.
 */
const list = (codes: string) => new Set(codes.split(' '));

const currencies: Record<string, string> = {
  EUR: 'AX FI EE LV LT DE AT FR MC BE LU NL IE MT ES AD PT IT SM VA GR CY SK SI HR BG ME XK',
  SEK: 'SE',
  NOK: 'NO',
  DKK: 'DK',
  ISK: 'IS',
  CHF: 'CH LI',
  GBP: 'GB',
  PLN: 'PL',
  CZK: 'CZ',
  HUF: 'HU',
  BAM: 'BA',
  RSD: 'RS',
  MKD: 'MK',
  ALL: 'AL',
  RON: 'RO',
  MDL: 'MD',
  UAH: 'UA',
  BYN: 'BY',
  RUB: 'RU',
  KZT: 'KZ',
  KGS: 'KG',
  GEL: 'GE',
  AMD: 'AM',
  AZN: 'AZ',
  TRY: 'TR',
  SYP: 'SY',
  LBP: 'LB',
  JOD: 'JO',
  ILS: 'IL PS',
  IQD: 'IQ',
  SAR: 'SA',
  AED: 'AE',
  QAR: 'QA',
  KWD: 'KW',
  BHD: 'BH',
  OMR: 'OM',
  YER: 'YE',
  EGP: 'EG',
  LYD: 'LY',
  TND: 'TN',
  DZD: 'DZ',
  MAD: 'MA',
  SDG: 'SD',
  IRR: 'IR',
  AFN: 'AF',
  PKR: 'PK',
  INR: 'IN',
  MYR: 'MY',
  IDR: 'ID',
  SGD: 'SG',
  THB: 'TH',
  VND: 'VN',
  CNY: 'CN',
  HKD: 'HK',
  JPY: 'JP',
  KRW: 'KR',
  AUD: 'AU',
  NZD: 'NZ',
  ZAR: 'ZA',
  KES: 'KE',
  USD: 'US PR PA EC',
  CAD: 'CA',
  MXN: 'MX',
  CUP: 'CU',
  DOP: 'DO',
  GTQ: 'GT',
  CRC: 'CR',
  COP: 'CO',
  VES: 'VE',
  PEN: 'PE',
  BOB: 'BO',
  CLP: 'CL',
  ARS: 'AR',
  UYU: 'UY',
  PYG: 'PY',
  BRL: 'BR',
};
const currencyByCountry = new Map(
  Object.entries(currencies).flatMap(([currency, codes]) =>
    codes.split(' ').map((code) => [code, currency] as const),
  ),
);
/** Every currency the app knows, by its ISO code. */
export const knownCurrencies: readonly string[] = Object.keys(currencies);
export const currencyOf = (country: string | null): string | null =>
  (country && currencyByCountry.get(country)) || null;

const drivesLeft = list('GB IE MT CY IN PK MY ID SG TH HK JP AU NZ ZA KE');
const tapWaterFine = list(
  'SE AX FI NO DK IS EE LV LT DE AT CH LI FR MC BE LU NL GB IE ES AD PT IT SM VA GR PL CZ SK SI HR HU IL SG JP KR AU NZ US CA',
);
/** The European Union: 112 answers in all of it, also from a phone without credit. */
const eu112 = list(
  'SE AX FI DK EE LV LT DE AT FR BE LU NL IE MT ES PT IT GR CY PL CZ SK HU SI HR RO BG',
);

/** Outside the EU, where 112 answers too. Elsewhere organizers are asked to check the number. */
const also112 = list('NO IS LI CH GB TR UA GE IN');

/** The customs notes, in the order the page shows them. */
export const customsNotes = [
  'mostlyCard',
  'cardAndCash',
  'carryCash',
  'foreignCards',
  'tipNone',
  'tipRound',
  'tipTen',
  'tipTwenty',
  'bargain',
  'ramadan',
  'friday',
  'sunday',
  'lateDinner',
  'stateShops',
  'noAlcohol',
  'mosque',
  'church',
  'shoesOff',
  'rightHand',
  'askPhoto',
  'publicAccess',
] as const;
export type CustomsNote = (typeof customsNotes)[number];

const only: Partial<Record<CustomsNote, ReadonlySet<string>>> = {
  mostlyCard: list('SE NO DK FI IS NL AX EE GB AU NZ KR'),
  carryCash: list('SY LB IQ YE LY EG MA DZ TN SD AF PK VN CU VE KG AM BO PY'),
  // Cards from abroad: cut off from the international networks.
  foreignCards: list('IR RU'),
  tipNone: list('JP KR CN IS SG AU NZ'),
  tipTwenty: list('US CA PR'),
  tipRound: list(
    'SE AX FI NO DK EE LV LT DE AT CH LI FR MC BE LU NL ES AD PT IT SM VA GR PL CZ SK SI HR BA RS ME MK AL XK BG MD UA BY RU KZ KG GE AM TH VN ID MY',
  ),
  bargain: list('SY LB JO IQ TR EG MA TN DZ YE IR AF PK IN VN TH ID KE'),
  sunday: list('DE AT CH LI NO PL'),
  lateDinner: list('ES AD AR'),
  stateShops: list('SE NO FI IS'),
  noAlcohol: list('IR KW SA LY YE SD AF'),
  church: list('IT VA SM ES PT GR CY MT HR ME RS RO BG MK GE AM RU UA PL'),
  shoesOff: list(
    'SE AX FI NO DK IS EE LV LT PL CZ SK HU UA BY RU KZ KG TR SY LB JO PS IQ SA AE QA KW BH OM YE IR AF PK IN MY ID SG TH VN JP KR',
  ),
  askPhoto: list('SY LB IQ JO PS EG LY DZ TN MA YE SD IR AF PK SA KW QA BH OM AE RU BY'),
  publicAccess: list('SE NO FI'),
};

export interface Practical {
  country: string;
  currency: string | null;
  drivesLeft: boolean;
  /** Only when it is well established; `false` means *better to ask*. */
  tapWaterFine: boolean;
  /** 112 answers there by EU law. */
  eu112: boolean;
  /** Not known to answer 112: the number a trip starts with needs a look. */
  check112: boolean;
  notes: CustomsNote[];
}

/** What to know about a country; `inRamadan` when a day of the trip falls in it. */
export function practicalFor(country: string | null, inRamadan: boolean): Practical | null {
  const info = countryInfo(country);
  if (!country || !info || !(country in countries)) return null;
  const has = (note: CustomsNote) => only[note]?.has(country) ?? false;
  const applies: Partial<Record<CustomsNote, boolean>> = {
    cardAndCash: !has('mostlyCard') && !has('carryCash') && !has('foreignCards'),
    tipTen: !has('tipNone') && !has('tipTwenty') && !has('tipRound'),
    friday: Boolean(info.friday),
    ramadan: Boolean(info.ramadan) && inRamadan,
    mosque: Boolean(info.friday),
    rightHand: Boolean(info.friday) && country !== 'TR' && country !== 'AZ',
  };
  return {
    country,
    currency: currencyOf(country),
    drivesLeft: drivesLeft.has(country),
    tapWaterFine: tapWaterFine.has(country),
    eu112: eu112.has(country),
    check112: !eu112.has(country) && !also112.has(country),
    notes: customsNotes.filter((note) => applies[note] ?? has(note)),
  };
}
