import { countryOfTimeZone, currencyOf, type ExchangeRates } from '@trip-organizer/shared';

/**
 * The converter on *Good to know* (docs/plans/well-prepared.md, section 3).
 * Pure: the page gives it the bank's rates the phone keeps, and the rate a
 * member typed for a currency the bank does not list.
 */

/** Arabic and Persian digits, and the decimal signs people type. */
const digits = (text: string) =>
  text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/[\s\u066c'’]/g, '');

/** An amount as typed: `12,50`, `1.200,50`, `1,200`, `١٢٫٥`. Null when it is no amount. */
export function readAmount(text: string): number | null {
  let s = digits(text);
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0)
    // Both: the last one is the decimal sign.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else {
    const sign = comma >= 0 ? ',' : '.';
    const parts = s.split(sign);
    // Several, or exactly three digits after it: a thousands sign ("1,200").
    const grouped =
      parts.length > 2 ||
      (parts.length === 2 && /^[1-9]\d{0,2}$/.test(parts[0]!) && parts[1]!.length === 3);
    s = parts.join(grouped ? '' : '.');
  }
  if (!/^\d{1,12}(\.\d*)?$/.test(s)) return null;
  return Number(s);
}

/** How much of `to` one of `from` is, by the bank; null when it does not list one of them. */
export function bankRate(rates: ExchangeRates | null, from: string, to: string): number | null {
  const a = rates?.perEuro[from];
  const b = rates?.perEuro[to];
  return a && b ? b / a : null;
}

/** The member's own money, guessed from where the phone's clock is set; never the destination's. */
export function likelyHome(phoneZone: string, local: string): string {
  const own = currencyOf(countryOfTimeZone(phoneZone));
  return [own, 'EUR', 'USD'].find((c) => c && c !== local)!;
}

export interface MoneySettings {
  home: string | null;
  /** Rates the member typed: how much of the second one of the first is (`EUR>SYP`). */
  own: Record<string, number>;
}
export const moneyKey = (userId: string) => `to_money:${userId}`;

export function readMoney(raw: string | null): MoneySettings {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<MoneySettings> | null;
    const home =
      typeof value?.home === 'string' && /^[A-Z]{3}$/.test(value.home) ? value.home : null;
    const own = Object.fromEntries(
      Object.entries(value?.own ?? {}).filter(
        ([pair, rate]) => /^[A-Z]{3}>[A-Z]{3}$/.test(pair) && typeof rate === 'number' && rate > 0,
      ),
    );
    return { home, own };
  } catch {
    return { home: null, own: {} };
  }
}

/** No decimals for large or whole amounts and currencies without small change, two otherwise. */
export function formatMoney(amount: number, currency: string, locale: string): string {
  const whole = amount >= 1000 || Number.isInteger(amount);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(whole ? { maximumFractionDigits: 0 } : {}),
  }).format(amount);
}

/** To the coin, however large: what somebody paid and gets back. */
export const formatExact = (amount: number, currency: string, locale: string): string =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(Number.isInteger(amount) ? { minimumFractionDigits: 0 } : {}),
  }).format(amount);
