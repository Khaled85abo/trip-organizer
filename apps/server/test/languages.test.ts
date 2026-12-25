import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderEmail } from '../src/email/templates';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Arabic, and every language from the shared table (docs/plans/languages.md):
 * emails in the recipient's language and direction, the language saved on the
 * account, and exports with their column names.
 */
let t: TestServer;
let owner: TestUser;
let tripId: string;

beforeAll(async () => {
  t = await startTestServer();
  owner = await t.signIn('samira');
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
});
afterAll(async () => t?.close());

describe('emails in Arabic', () => {
  it('read right to left, with the sign-in code kept left to right', () => {
    const mail = renderEmail({
      kind: 'signInCode',
      to: 'a@example.test',
      locale: 'ar',
      code: '482913',
      params: { minutes: '10' },
    });
    expect(mail.subject).toBe('482913 هو رمز الدخول إلى Trip Organizer');
    expect(mail.html).toContain('<html lang="ar" dir="rtl">');
    expect(mail.html).toContain('<body dir="rtl"');
    expect(mail.html).toMatch(/<p dir="ltr"[^>]*>482913<\/p>/);
    expect(mail.text).toContain('يبقى صالحًا لمدة 10 دقائق');
  });

  it('stay left to right in English and Swedish', () => {
    const mail = renderEmail({
      kind: 'signInCode',
      to: 'a@example.test',
      locale: 'sv',
      code: '482913',
      params: { minutes: '10' },
    });
    expect(mail.html).toContain('<html lang="sv" dir="ltr">');
  });

  it('invites in Arabic, with Arabic dates and an Arabic link', async () => {
    const result = await t.ok(
      'inviteMembers',
      { tripId, emails: ['rana@example.test'], locale: 'ar' },
      owner.session,
    );
    expect(result.sent).toEqual(['rana@example.test']);
    const mail = t.mailer.outbox.at(-1)!;
    expect(mail.subject).toBe('Samira يدعوك إلى Archipelago kick-off');
    expect(mail.text).toContain('18–20 يونيو 2027');
    expect(mail.text).toMatch(/http:\/\/localhost:3000\/ar\/invite\/[A-Za-z0-9_-]{43}/);
    expect(mail.html).toContain('dir="rtl"');
  });

  it('refuses a language the app does not ship', async () => {
    const res = await t.call(
      'inviteMembers',
      { tripId, emails: ['x@example.test'], locale: 'en-XB' },
      owner.session,
    );
    expect(res.code).toBe(142);
    expect(res.error).toContain('"en"|"sv"|"ar"');
  });
});

describe('the language on the account', () => {
  it('can be set to Arabic, and only to a shipped language', async () => {
    const user = await t.signIn('yusuf');
    const ok = await t.api('PUT', `/users/${user.id}`, {
      session: user.session,
      body: { locale: 'ar' },
    });
    expect(ok.status).toBe(200);
    const me = await t.api('GET', '/users/me', { session: user.session });
    expect(me.body.locale).toBe('ar');
    const bad = await t.api('PUT', `/users/${user.id}`, {
      session: user.session,
      body: { locale: 'en-XB' },
    });
    expect(bad.status).toBe(400);
  });
});

describe('exports in Arabic', () => {
  it('name the CSV columns and the file in Arabic', async () => {
    const { activityId } = await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'custom',
        title: { default: 'Lunch', i18n: { ar: 'غداء' } },
        startAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
        config: {},
      },
      owner.session,
    );
    const { csv, filename } = await t.ok(
      'exportActivityCsv',
      { activityId, locale: 'ar' },
      owner.session,
    );
    expect(filename).toBe('غداء.csv');
    expect(csv.replace(/^\uFEFF/, '').split('\r\n')[0]).toBe(
      'الضيف,الاسم,يحضر,الاختيار,الكحول,الموعد,ملاحظة,النظام الغذائي,الحساسية,عدم التحمّل,إمكانية الوصول',
    );
  });
});
