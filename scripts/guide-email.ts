/**
 * Writes the guide's invitation email (docs/plans/guide-live-screens.md, 2.6):
 * the server's own template for the demo trip, once per language, as text the
 * page `/<language>/guide-screen/email/invite-email` shows.
 *
 *   npm run guide:email
 *
 * `npm run guide:check` says when the template, its words or the languages
 * have changed since.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { formatDateRange, renderEmail } from '../apps/server/src/email/templates';
import type { EmailNode } from '../apps/web/components/guide/live/GuideEmail';
import { words } from '../apps/web/content/guide/words';
import { intlLocale, productionLocales, type Language } from '../packages/shared/src/i18n/locales';

export const EMAIL_FILE = fileURLToPath(
  new URL('../apps/web/content/guide-screens/invitation.json', import.meta.url),
);

const ZONE = 'Europe/Stockholm';

function invitation(locale: Language): EmailNode {
  const { html } = renderEmail({
    kind: 'invitation',
    to: 'nora@kickoff.test',
    locale,
    themeId: 'archipelago',
    link: '#',
    params: {
      organizer: 'Sara Berg',
      trip: (words.tripTitle as Partial<Record<Language, string>>)[locale] ?? words.tripTitle.en,
      dates: formatDateRange(
        new Date('2027-06-11T08:00:00+02:00'),
        new Date('2027-06-12T18:00:00+02:00'),
        locale,
        ZONE,
      ),
      expires: new Intl.DateTimeFormat(intlLocale(locale), {
        dateStyle: 'long',
        timeZone: ZONE,
      }).format(new Date('2027-07-03T10:00:00+02:00')),
    },
  });
  return tree(new JSDOM(html).window.document.body, 'div') as EmailNode;
}

/** The email as React can draw it, so the page needs no raw HTML. */
function tree(el: Element, tag = el.tagName.toLowerCase()): EmailNode {
  const props: Record<string, string | Record<string, string>> = {};
  for (const { name, value } of el.attributes) {
    if (name === 'style')
      props.style = Object.fromEntries(
        value
          .split(/;(?![^(]*\))/)
          .filter((rule) => rule.trim())
          .map((rule) => {
            const [property, ...rest] = rule.split(':');
            return [
              property!.trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()),
              rest.join(':').trim(),
            ];
          }),
      );
    else props[{ cellpadding: 'cellPadding', cellspacing: 'cellSpacing' }[name] ?? name] = value;
  }
  const children = [...el.childNodes].flatMap((node): (EmailNode | string)[] => {
    if (node.nodeType === 1) return [tree(node as Element)];
    return node.textContent?.trim() ? [node.textContent] : [];
  });
  return [tag, props, children];
}

/** The file as it should be. */
export const emailFile = () =>
  `{\n${productionLocales.map((l) => `  "${l}": ${JSON.stringify(invitation(l))}`).join(',\n')}\n}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(EMAIL_FILE, emailFile());
  console.log(`The invitation in ${productionLocales.length} languages: ${EMAIL_FILE}`);
}
