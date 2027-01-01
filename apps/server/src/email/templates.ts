import {
  getTheme,
  gradientStops,
  intlLocale,
  languages,
  PRODUCT_NAME,
  toLanguage,
  type Language,
} from '@trip-organizer/shared';
import { serverMessages, type ServerMessages } from '../i18n/messages';
import type { MailMessage } from './mailer';

/**
 * Themed emails in the recipient's language (docs/06-architecture.md#notifications).
 * Plain HTML with inline styles, built from the trip theme's light tokens, so
 * mail clients render them without scripts or web fonts. Every value that
 * comes from users is escaped.
 */
export type EmailLocale = Language;

export function emailLocale(value: unknown): EmailLocale {
  return toLanguage(value);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

type Params = Record<string, string>;

/** Fills `{name}` placeholders. Values are escaped for HTML by the caller of `html`. */
function fill(template: string, params: Params): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => params[key] ?? '');
}

type EmailStrings = ServerMessages['email'];

export type EmailKind = Exclude<keyof EmailStrings, 'footer'>;

export interface EmailInput {
  kind: EmailKind;
  to: string;
  locale: EmailLocale;
  themeId?: string;
  /** The button's target. Without one, the email has no button (a sign-in code). */
  link?: string;
  /** A one-time code, shown large where the button would be. */
  code?: string;
  params: Params;
  /** Show the PIN note (partner links). */
  withPin?: boolean;
  /** Where the reader stops these emails, linked under them with the kind's `stop` text. */
  stopLink?: string;
  /** A digest's items, listed under the body, each with its own link (D11). */
  items?: { text: string; detail?: string; link?: string }[];
}

export function renderEmail(input: EmailInput): MailMessage {
  const t: EmailStrings = serverMessages[input.locale].email;
  const s = t[input.kind] as Record<string, string>;
  const params: Params = {
    product: PRODUCT_NAME,
    ...input.params,
    ...(input.code ? { code: input.code } : {}),
  };
  const theme = getTheme(input.themeId).light;
  const c = theme.colors;
  // Mail clients without gradients show the first stop, which on-hero and on-cta are tested against.
  const heroSolid = gradientStops(theme.gradients.hero)[0] ?? c.background;
  const ctaStops = gradientStops(theme.gradients.cta);
  const ctaSolid = ctaStops[Math.floor(ctaStops.length / 2)] ?? c.primary;
  const esc = (key: string) => escapeHtml(fill(s[key] ?? '', params));
  const dir = languages[input.locale].dir;
  const notes = [s.note ? esc('note') : null, input.withPin && s.pin ? esc('pin') : null].filter(
    Boolean,
  );

  const html = `<!doctype html>
<html lang="${input.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc('subject')}</title></head>
<body dir="${dir}" style="margin:0;padding:0;background:${c.background};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,'Noto Sans Arabic',Tahoma,sans-serif;color:${c.text}">
<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" style="background:${c.background};padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-radius:24px;overflow:hidden;background:${c['surface-raised']};border:1px solid ${c.border}">
<tr><td style="background:${heroSolid};background-image:${theme.gradients.hero};color:${c['on-hero']};padding:28px 28px 24px">
<p style="margin:0 0 8px;font-size:14px;opacity:.9">${escapeHtml(params.trip ?? PRODUCT_NAME)}</p>
<h1 style="margin:0;font-size:26px;line-height:1.25;font-weight:700">${esc('heading')}</h1>
</td></tr>
<tr><td style="padding:24px 28px">
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc('body')}</p>
${input.items?.length ? `<ul style="margin:0 0 20px;padding-inline-start:20px;font-size:15px;line-height:1.5">${input.items.map((item) => `<li style="margin:0 0 8px">${item.link ? `<a href="${escapeHtml(item.link)}" style="color:${c.primary};font-weight:600">${escapeHtml(item.text)}</a>` : escapeHtml(item.text)}${item.detail ? `<br><span style="color:${c['text-muted']}">${escapeHtml(item.detail)}</span>` : ''}</li>`).join('')}</ul>` : ''}
${input.code ? `<p dir="ltr" style="margin:0;display:inline-block;padding:14px 22px;border-radius:16px;background:${c['surface-sunken']};border:1px solid ${c.border};font-size:34px;line-height:1;font-weight:800;letter-spacing:.3em;font-variant-numeric:tabular-nums;color:${c.text}">${escapeHtml(input.code)}</p>` : ''}
${input.link ? `<a href="${escapeHtml(input.link)}" style="display:inline-block;background:${ctaSolid};background-image:${theme.gradients.cta};color:${c['on-cta']};text-decoration:none;font-weight:700;padding:13px 24px;border-radius:999px">${esc('button')}</a>` : ''}
${notes.map((n) => `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:${c['text-muted']}">${n}</p>`).join('\n')}
</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:${c['text-muted']}">${escapeHtml(fill(s.footer ?? t.footer, params))}${input.stopLink ? ` <a href="${escapeHtml(input.stopLink)}" style="color:${c['text-muted']}">${esc('stop')}</a>` : ''}</p>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    fill(s.heading ?? '', params),
    '',
    fill(s.body ?? '', params),
    ...(input.items?.length
      ? [
          '',
          ...input.items.map(
            (item) =>
              `- ${item.text}${item.detail ? ` (${item.detail})` : ''}${item.link ? `\n  ${item.link}` : ''}`,
          ),
        ]
      : []),
    ...(input.code ? ['', input.code] : []),
    ...(input.link ? ['', `${fill(s.button ?? '', params)}: ${input.link}`] : []),
    ...(s.note && fill(s.note, params) ? ['', fill(s.note, params)] : []),
    ...(input.withPin && s.pin ? ['', fill(s.pin, params)] : []),
    ...(input.stopLink ? ['', `${fill(s.stop ?? '', params)}: ${input.stopLink}`] : []),
  ].join('\n');

  return { to: input.to, subject: fill(s.subject ?? '', params), html, text };
}

/** "18–20 June 2027" in the recipient's language and the trip's time zone. */
export function formatDateRange(
  start: Date,
  end: Date,
  locale: EmailLocale,
  timeZone: string,
): string {
  const format = new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'long',
    timeZone,
  });
  return format.formatRange(start, end);
}

export function formatDateTime(date: Date, locale: EmailLocale, timeZone: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}
