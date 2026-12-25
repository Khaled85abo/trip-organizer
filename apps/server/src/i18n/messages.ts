import type { Language } from '@trip-organizer/shared';
import ar from '../../messages/ar.json';
import de from '../../messages/de.json';
import en from '../../messages/en.json';
import es from '../../messages/es.json';
import fa from '../../messages/fa.json';
import fi from '../../messages/fi.json';
import fr from '../../messages/fr.json';
import ru from '../../messages/ru.json';
import sv from '../../messages/sv.json';
import tr from '../../messages/tr.json';

/**
 * The server's own words (docs/plans/languages.md): emails, change notices,
 * help reasons and CSV column names, one catalogue per language in
 * apps/server/messages. `{name}` fills a value. The same tools as the web
 * app's messages keep them complete: `npm run i18n:check` and
 * `npm run i18n:translate`. A language missing here fails the type check.
 */
export type ServerMessages = typeof en;

export const serverMessages: Record<Language, ServerMessages> = {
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
