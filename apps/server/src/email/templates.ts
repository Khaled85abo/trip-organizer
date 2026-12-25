import {
  getTheme,
  gradientStops,
  intlLocale,
  languages,
  PRODUCT_NAME,
  toLanguage,
  type Language,
} from '@trip-organizer/shared';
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

const en = {
  footer: 'You receive this because you take part in a trip on {product}.',
  signInCode: {
    subject: '{code} is your {product} code',
    heading: 'Your sign-in code',
    body: 'Enter this code in {product} to sign in. It works for {minutes} minutes.',
    note: 'Did not ask for it? You can ignore this email: nobody can sign in without the code.',
    footer: 'You receive this because someone asked to sign in to {product} with this address.',
  },
  invitation: {
    subject: '{organizer} invited you to {trip}',
    heading: 'You are invited',
    body: '{organizer} invited you to {trip}, {dates}.',
    button: 'Open your invitation',
    note: 'This link is personal. It works until {expires}.',
  },
  reminder: {
    subject: 'Reminder: {action}',
    heading: 'A quick reminder',
    body: '{action} for {trip} closes {deadline}.',
    button: 'Answer now',
  },
  nudge: {
    subject: '{trip}: your answer is needed',
    heading: 'Your answer is needed',
    body: '{organizer} is waiting for your answer: {action}.',
    button: 'Answer now',
  },
  activityChanged: {
    subject: '{trip}: {activity} has changed',
    heading: 'The plan changed',
    body: '{activity} has changed: {changes}.',
    button: 'See what is new',
  },
  activityCancelled: {
    subject: '{trip}: {activity} is cancelled',
    heading: 'Cancelled',
    body: '{activity} on {trip} is cancelled.',
    button: 'Open the trip',
  },
  chooseAgain: {
    subject: '{trip}: please choose again',
    heading: 'The menu changed',
    body: 'The menu for {activity} changed and your choice is no longer on it. Please choose again.',
    button: 'Choose again',
  },
  travelChanged: {
    subject: '{trip}: choose how you travel again',
    heading: 'The travel plan changed',
    body: 'The ways to travel for {activity} changed and your choice is no longer offered. Please choose again.',
    button: 'Choose again',
  },
  rideChanged: {
    subject: '{trip}: choose how you travel again',
    heading: 'Your ride changed',
    body: '{driver} no longer has a seat for you on {activity}. Please choose how you travel again.',
    button: 'Choose again',
  },
  helpRequested: {
    subject: '{trip}: {name} needs help',
    heading: '{name} needs help',
    body: '{name} asked the guides for help: {reason}. {message}',
    button: 'See where they are',
    note: 'Shared locations are visible only to the trip organizers and guides, and only while the member shares them.',
  },
  chatToOrganizers: {
    subject: '{trip}: {name} wrote to the organizers',
    heading: '{name} wrote to the organizers',
    body: '{name} sent the organizers a message in the trip chat. Only the organizers and {name} can read it.',
    button: 'Read and answer',
    note: 'The message itself is never in the email. Open the chat to read it.',
  },
  chatFromOrganizers: {
    subject: '{trip}: a message from {name}',
    heading: 'A message from the organizers',
    body: '{name} wrote to you in the trip chat. Only you and the organizers can read it.',
    button: 'Read and answer',
    note: 'The message itself is never in the email. Open the chat to read it.',
  },
  needsApproval: {
    subject: '{trip}: {name} wants to join',
    heading: 'Someone wants to join',
    body: '{name} opened an invitation sent to another address. Approve or decline on the People page.',
    button: 'Review',
  },
  approved: {
    subject: 'You are in: {trip}',
    heading: 'Welcome aboard',
    body: 'An organizer approved you for {trip}.',
    button: 'Open the trip',
  },
  consentWithdrawn: {
    subject: '{trip}: {name} withdrew consent',
    heading: 'Consent withdrawn',
    body: '{name} no longer shares their needs on {trip}. Please handle their dietary and accessibility needs with them directly.',
    button: 'Open the dashboard',
  },
  menuPublished: {
    subject: '{trip}: {partner} published the menu',
    heading: 'Menu published',
    body: '{partner} published the menu for {activity}.',
    button: 'Open the trip',
  },
  partnerLink: {
    subject: '{trip}: your link for {activity}',
    heading: 'Your group information',
    body: '{organizer} shares the details for {activity} with you. Open the link to see the numbers and needs, always up to date.',
    button: 'Open the group view',
    note: 'This link is meant for you only. It works until {expires}.',
    pin: 'You also need a PIN, which the organizer gives you by phone.',
  },
};

const strings: Record<Language, typeof en> = {
  en,
  sv: {
    footer: 'Du får detta eftersom du är med på en resa i {product}.',
    signInCode: {
      subject: '{code} är din kod till {product}',
      heading: 'Din inloggningskod',
      body: 'Skriv in koden i {product} för att logga in. Den gäller i {minutes} minuter.',
      note: 'Bad du inte om den? Då kan du strunta i mejlet: ingen kan logga in utan koden.',
      footer: 'Du får detta eftersom någon bad om att logga in i {product} med den här adressen.',
    },
    invitation: {
      subject: '{organizer} har bjudit in dig till {trip}',
      heading: 'Du är inbjuden',
      body: '{organizer} har bjudit in dig till {trip}, {dates}.',
      button: 'Öppna inbjudan',
      note: 'Länken är personlig. Den fungerar till och med {expires}.',
    },
    reminder: {
      subject: 'Påminnelse: {action}',
      heading: 'En snabb påminnelse',
      body: '{action} för {trip} stänger {deadline}.',
      button: 'Svara nu',
    },
    nudge: {
      subject: '{trip}: ditt svar behövs',
      heading: 'Ditt svar behövs',
      body: '{organizer} väntar på ditt svar: {action}.',
      button: 'Svara nu',
    },
    activityChanged: {
      subject: '{trip}: {activity} har ändrats',
      heading: 'Planen har ändrats',
      body: '{activity} har ändrats: {changes}.',
      button: 'Se vad som är nytt',
    },
    activityCancelled: {
      subject: '{trip}: {activity} är inställd',
      heading: 'Inställt',
      body: '{activity} på {trip} är inställd.',
      button: 'Öppna resan',
    },
    chooseAgain: {
      subject: '{trip}: välj igen',
      heading: 'Menyn har ändrats',
      body: 'Menyn för {activity} har ändrats och ditt val finns inte längre kvar. Välj igen.',
      button: 'Välj igen',
    },
    travelChanged: {
      subject: '{trip}: välj hur du reser igen',
      heading: 'Reseplanen har ändrats',
      body: 'Sätten att resa till {activity} har ändrats och ditt val finns inte längre. Välj igen.',
      button: 'Välj igen',
    },
    rideChanged: {
      subject: '{trip}: välj hur du reser igen',
      heading: 'Din skjuts har ändrats',
      body: '{driver} har inte längre plats för dig till {activity}. Välj hur du reser igen.',
      button: 'Välj igen',
    },
    helpRequested: {
      subject: '{trip}: {name} behöver hjälp',
      heading: '{name} behöver hjälp',
      body: '{name} bad guiderna om hjälp: {reason}. {message}',
      button: 'Se var de är',
      note: 'Delade platser syns bara för resans arrangörer och guider, och bara medan deltagaren delar dem.',
    },
    chatToOrganizers: {
      subject: '{trip}: {name} skrev till arrangörerna',
      heading: '{name} skrev till arrangörerna',
      body: '{name} skickade ett meddelande till arrangörerna i resans chatt. Bara arrangörerna och {name} kan läsa det.',
      button: 'Läs och svara',
      note: 'Själva meddelandet står aldrig i mejlet. Öppna chatten för att läsa det.',
    },
    chatFromOrganizers: {
      subject: '{trip}: ett meddelande från {name}',
      heading: 'Ett meddelande från arrangörerna',
      body: '{name} skrev till dig i resans chatt. Bara du och arrangörerna kan läsa det.',
      button: 'Läs och svara',
      note: 'Själva meddelandet står aldrig i mejlet. Öppna chatten för att läsa det.',
    },
    needsApproval: {
      subject: '{trip}: {name} vill vara med',
      heading: 'Någon vill vara med',
      body: '{name} öppnade en inbjudan som skickades till en annan adress. Godkänn eller avböj på sidan Deltagare.',
      button: 'Granska',
    },
    approved: {
      subject: 'Du är med: {trip}',
      heading: 'Välkommen',
      body: 'En arrangör har godkänt dig för {trip}.',
      button: 'Öppna resan',
    },
    consentWithdrawn: {
      subject: '{trip}: {name} har återkallat sitt samtycke',
      heading: 'Samtycke återkallat',
      body: '{name} delar inte längre sina behov på {trip}. Ta hand om kost- och tillgänglighetsbehov direkt med personen.',
      button: 'Öppna översikten',
    },
    menuPublished: {
      subject: '{trip}: {partner} har publicerat menyn',
      heading: 'Menyn är publicerad',
      body: '{partner} har publicerat menyn för {activity}.',
      button: 'Öppna resan',
    },
    partnerLink: {
      subject: '{trip}: din länk för {activity}',
      heading: 'Information om gruppen',
      body: '{organizer} delar uppgifterna för {activity} med dig. Öppna länken för att se antal och behov, alltid aktuellt.',
      button: 'Öppna gruppvyn',
      note: 'Länken är bara till för dig. Den fungerar till och med {expires}.',
      pin: 'Du behöver också en PIN-kod, som arrangören ger dig per telefon.',
    },
  },
  ar: {
    footer: 'وصلتك هذه الرسالة لأنك مشارك في رحلة على {product}.',
    signInCode: {
      subject: '{code} هو رمز الدخول إلى {product}',
      heading: 'رمز تسجيل الدخول',
      body: 'أدخل هذا الرمز في {product} لتسجيل الدخول. يبقى صالحًا لمدة {minutes} دقائق.',
      note: 'لم تطلب الرمز؟ يمكنك تجاهل هذه الرسالة، فلا أحد يستطيع الدخول من دونه.',
      footer: 'وصلتك هذه الرسالة لأن أحدًا طلب تسجيل الدخول إلى {product} بهذا العنوان.',
    },
    invitation: {
      subject: '{organizer} يدعوك إلى {trip}',
      heading: 'أنت مدعو',
      body: '{organizer} يدعوك إلى {trip}، {dates}.',
      button: 'افتح الدعوة',
      note: 'هذا الرابط خاص بك. يبقى صالحًا حتى {expires}.',
    },
    reminder: {
      subject: 'تذكير: {action}',
      heading: 'تذكير سريع',
      body: 'يُغلق «{action}» في {trip} {deadline}.',
      button: 'أجب الآن',
    },
    nudge: {
      subject: '{trip}: نحتاج إلى إجابتك',
      heading: 'نحتاج إلى إجابتك',
      body: '{organizer} ينتظر إجابتك: {action}.',
      button: 'أجب الآن',
    },
    activityChanged: {
      subject: '{trip}: تغيّر موعد «{activity}»',
      heading: 'تغيّرت الخطة',
      body: 'تغيّر «{activity}»: {changes}.',
      button: 'اطّلع على الجديد',
    },
    activityCancelled: {
      subject: '{trip}: أُلغي «{activity}»',
      heading: 'أُلغي',
      body: 'أُلغي «{activity}» في {trip}.',
      button: 'افتح الرحلة',
    },
    chooseAgain: {
      subject: '{trip}: يُرجى الاختيار من جديد',
      heading: 'تغيّرت قائمة الطعام',
      body: 'تغيّرت قائمة الطعام في «{activity}» ولم يعد اختيارك موجودًا فيها. يُرجى الاختيار من جديد.',
      button: 'اختر من جديد',
    },
    travelChanged: {
      subject: '{trip}: اختر طريقة سفرك من جديد',
      heading: 'تغيّرت خطة التنقل',
      body: 'تغيّرت طرق التنقل إلى «{activity}» ولم يعد اختيارك متاحًا. يُرجى الاختيار من جديد.',
      button: 'اختر من جديد',
    },
    rideChanged: {
      subject: '{trip}: اختر طريقة سفرك من جديد',
      heading: 'تغيّرت رحلتك بالسيارة',
      body: 'لم يعد لدى {driver} مقعد لك إلى «{activity}». يُرجى اختيار طريقة التنقل من جديد.',
      button: 'اختر من جديد',
    },
    helpRequested: {
      subject: '{trip}: {name} يحتاج إلى مساعدة',
      heading: '{name} يحتاج إلى مساعدة',
      body: 'طلب {name} المساعدة من المرشدين: {reason}. {message}',
      button: 'اعرف مكانه',
      note: 'لا يرى المواقع المشتركة إلا منظمو الرحلة ومرشدوها، وفقط ما دام العضو يشارك موقعه.',
    },
    chatToOrganizers: {
      subject: '{trip}: كتب {name} إلى المنظمين',
      heading: 'كتب {name} إلى المنظمين',
      body: 'أرسل {name} رسالة إلى المنظمين في محادثة الرحلة. لا يقرؤها إلا المنظمون و{name}.',
      button: 'اقرأ وأجب',
      note: 'لا تحتوي هذه الرسالة الإلكترونية على نص الرسالة أبدًا. افتح المحادثة لقراءتها.',
    },
    chatFromOrganizers: {
      subject: '{trip}: رسالة من {name}',
      heading: 'رسالة من المنظمين',
      body: 'كتب إليك {name} في محادثة الرحلة. لا يقرؤها إلا أنت والمنظمون.',
      button: 'اقرأ وأجب',
      note: 'لا تحتوي هذه الرسالة الإلكترونية على نص الرسالة أبدًا. افتح المحادثة لقراءتها.',
    },
    needsApproval: {
      subject: '{trip}: {name} يريد الانضمام',
      heading: 'شخص يريد الانضمام',
      body: 'فتح {name} دعوة أُرسلت إلى عنوان آخر. وافق أو ارفض من صفحة الأشخاص.',
      button: 'راجِع الطلب',
    },
    approved: {
      subject: 'تم قبولك: {trip}',
      heading: 'أهلًا بك معنا',
      body: 'وافق أحد المنظمين على انضمامك إلى {trip}.',
      button: 'افتح الرحلة',
    },
    consentWithdrawn: {
      subject: '{trip}: سحب {name} موافقته',
      heading: 'سُحبت الموافقة',
      body: 'لم يعد {name} يشارك احتياجاته في {trip}. يُرجى التنسيق معه مباشرة بشأن احتياجاته الغذائية واحتياجات الوصول.',
      button: 'افتح لوحة المتابعة',
    },
    menuPublished: {
      subject: '{trip}: نشر {partner} قائمة الطعام',
      heading: 'نُشرت قائمة الطعام',
      body: 'نشر {partner} قائمة الطعام لـ«{activity}».',
      button: 'افتح الرحلة',
    },
    partnerLink: {
      subject: '{trip}: رابطك الخاص بـ«{activity}»',
      heading: 'معلومات مجموعتك',
      body: 'يشارك معك {organizer} تفاصيل «{activity}». افتح الرابط لترى الأعداد والاحتياجات، محدّثة دائمًا.',
      button: 'افتح صفحة المجموعة',
      note: 'هذا الرابط مخصّص لك وحدك. يبقى صالحًا حتى {expires}.',
      pin: 'ستحتاج أيضًا إلى رمز PIN يعطيك إياه المنظم عبر الهاتف.',
    },
  },
};

export type EmailKind = Exclude<keyof typeof en, 'footer'>;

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
}

export function renderEmail(input: EmailInput): MailMessage {
  const t = strings[input.locale];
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
${input.code ? `<p dir="ltr" style="margin:0;display:inline-block;padding:14px 22px;border-radius:16px;background:${c['surface-sunken']};border:1px solid ${c.border};font-size:34px;line-height:1;font-weight:800;letter-spacing:.3em;font-variant-numeric:tabular-nums;color:${c.text}">${escapeHtml(input.code)}</p>` : ''}
${input.link ? `<a href="${escapeHtml(input.link)}" style="display:inline-block;background:${ctaSolid};background-image:${theme.gradients.cta};color:${c['on-cta']};text-decoration:none;font-weight:700;padding:13px 24px;border-radius:999px">${esc('button')}</a>` : ''}
${notes.map((n) => `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:${c['text-muted']}">${n}</p>`).join('\n')}
</td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:${c['text-muted']}">${escapeHtml(fill(s.footer ?? t.footer, params))}</p>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    fill(s.heading ?? '', params),
    '',
    fill(s.body ?? '', params),
    ...(input.code ? ['', input.code] : []),
    ...(input.link ? ['', `${fill(s.button ?? '', params)}: ${input.link}`] : []),
    ...(s.note ? ['', fill(s.note, params)] : []),
    ...(input.withPin && s.pin ? ['', fill(s.pin, params)] : []),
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
