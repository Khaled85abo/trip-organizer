import {
  distanceMeters,
  productionLocales,
  STORY_RADIUS_M,
  type BuiltYear,
  type GeoPoint,
  type Language,
  type PlaceStoryOption,
  type StoryCredit,
  type StoryTexts,
} from '@trip-organizer/shared';
import type { CloudDeps } from '../types';

/**
 * What the server asks Wikipedia, Wikidata and Wikimedia Commons (free, no
 * key) for the story of a place (docs/plans/shared-moments.md, section 2).
 * Only a step's position and an article's name are sent, never who asks or for
 * which trip. The hosts are fixed: nothing an organizer types becomes one.
 */
const TIMEOUT_MS = 10_000;
/** Asked to wait longer than this, the server stops asking instead. */
const LONGEST_WAIT_S = 5;
/** Requests at once: Wikimedia asks its clients to be gentle. */
const AT_ONCE = 3;
/** The start of an article: enough for a card on a step. */
const TEXT_LENGTH = 600;
/** A width Wikimedia keeps ready; others are refused or made on request. */
const IMAGE_WIDTH = 1280;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_OPTIONS = 8;

type Json = Record<string, unknown>;
const obj = (value: unknown): Json =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(obj) : []);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Who asks. Wikimedia lets a client that names a contact ask 200 times a
 * minute, and any other 10 times (mediawiki.org, *Wikimedia APIs/Rate limits*,
 * 2026-12); a story in ten languages takes about 13 requests. The contact is
 * whatever the installation's administrator chose to give, nothing else.
 */
const userAgent = (deps: CloudDeps) =>
  `trip-organizer/1 (${deps.config.PLACE_STORIES_CONTACT ?? 'place stories'})`;

/** Wikimedia asks us to wait: no more requests now. */
class Busy extends Error {}

async function get(deps: CloudDeps, url: URL, accept?: string, tries = 2): Promise<Response> {
  const res = await deps.fetch(url, {
    headers: { ...(accept ? { Accept: accept } : {}), 'User-Agent': userAgent(deps) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'error',
  });
  if (res.status === 429 || res.status === 503) {
    const wait = Number(res.headers.get('retry-after') ?? NaN);
    if (tries > 1 && wait <= LONGEST_WAIT_S) {
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      return get(deps, url, accept, tries - 1);
    }
    throw new Busy(`${url.hostname} answered ${res.status}`);
  }
  if (!res.ok) throw new Error(`${url.hostname} answered ${res.status}`);
  return res;
}

async function ask(deps: CloudDeps, host: string, params: Record<string, string>): Promise<Json> {
  const url = new URL(`https://${host}/w/api.php`);
  for (const [key, value] of Object.entries({ format: 'json', formatversion: '2', ...params }))
    url.searchParams.set(key, value);
  return obj(await (await get(deps, url, 'application/json')).json());
}

/** Lower case, without accents or punctuation, as words. */
function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2);
}

/** How well an article's title fits the step's names: 0 (no word in common) to 1. */
export function nameFit(title: string, names: string[]): number {
  const wanted = new Set(wordsOf(title));
  if (!wanted.size) return 0;
  return Math.max(
    0,
    ...names.map((name) => {
      const have = new Set(wordsOf(name));
      const common = [...wanted].filter((w) => have.has(w)).length;
      return (2 * common) / (wanted.size + have.size || 1);
    }),
  );
}

type Found = PlaceStoryOption & { fit: number };

/** One question to Wikipedia in English and the organizer's language, answers merged by item. */
async function articles(
  deps: CloudDeps,
  language: string,
  params: Record<string, string>,
  geo: GeoPoint | undefined,
  /** How well a title fits; `index` is Wikipedia's own order. */
  fit: (title: string, index: number) => number,
): Promise<Found[]> {
  const own = productionLocales.find((l) => l === language);
  // The organizer's language last: its title and description win.
  const asked = [...new Set<Language>(own ? ['en', own] : ['en'])];
  const answers = await Promise.allSettled(
    asked.map((lang) =>
      ask(deps, `${lang}.wikipedia.org`, {
        action: 'query',
        ...params,
        prop: 'description|pageprops|coordinates',
        ppprop: 'wikibase_item|disambiguation',
        colimit: '20',
      }),
    ),
  );
  const failed = answers.filter((a) => a.status === 'rejected');
  if (failed.length === answers.length) throw failed[0]!.reason as Error;

  const found = new Map<string, Found>();
  for (const answer of answers) {
    if (answer.status !== 'fulfilled') continue;
    for (const page of list(obj(answer.value.query).pages)) {
      const props = obj(page.pageprops);
      const wikidataId = str(props.wikibase_item);
      const title = str(page.title).slice(0, 200);
      // A list of things with the same name tells no story.
      if (!/^Q[1-9]\d{0,11}$/.test(wikidataId) || !title || 'disambiguation' in props) continue;
      const at = list(page.coordinates)[0];
      const place = at && { lat: Number(at.lat), lng: Number(at.lon) };
      const before = found.get(wikidataId);
      found.set(wikidataId, {
        wikidataId,
        title,
        description: str(page.description).slice(0, 200) || before?.description || null,
        distance:
          geo && place && Number.isFinite(place.lat) && Number.isFinite(place.lng)
            ? Math.round(distanceMeters(geo, place))
            : (before?.distance ?? null),
        fit: Math.max(before?.fit ?? -Infinity, fit(title, Number(page.index ?? 0))),
      });
    }
  }
  return [...found.values()].sort(
    (a, b) => b.fit - a.fit || (a.distance ?? Infinity) - (b.distance ?? Infinity),
  );
}

const options = (found: Found[]): PlaceStoryOption[] =>
  found.slice(0, MAX_OPTIONS).map(({ fit: _fit, ...option }) => option);

/** Articles about places near a position, the best fit for the step's names first. */
export async function articlesNear(
  deps: CloudDeps,
  geo: GeoPoint,
  language: string,
  names: string[],
): Promise<PlaceStoryOption[]> {
  const params = {
    generator: 'geosearch',
    ggscoord: `${geo.lat.toFixed(5)}|${geo.lng.toFixed(5)}`,
    ggsradius: String(STORY_RADIUS_M),
    ggslimit: '20',
  };
  return options(await articles(deps, language, params, geo, (title) => nameFit(title, names)));
}

/** Articles by name, in Wikipedia's own order: many famous places have no position there. */
export async function articlesNamed(
  deps: CloudDeps,
  query: string,
  language: string,
  geo: GeoPoint | undefined,
): Promise<PlaceStoryOption[]> {
  const params = { generator: 'search', gsrsearch: query, gsrlimit: '8', gsrnamespace: '0' };
  return options(await articles(deps, language, params, geo, (_title, index) => -index));
}

/** The first sentences of an article, whole ones, up to about `max` characters. */
export function firstSentences(text: string, language: string, max = TEXT_LENGTH): string {
  const clean = text
    // What templates leave behind in the plain text: "( )", "(; )".
    .replace(/\s*\(\s*[,;:\s]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  let end = 0;
  for (const part of new Intl.Segmenter(language, { granularity: 'sentence' }).segment(clean)) {
    if (part.index + part.segment.trimEnd().length > max) break;
    end = part.index + part.segment.length;
  }
  if (end) return clean.slice(0, end).trim();
  const space = clean.lastIndexOf(' ', max - 1);
  return `${clean.slice(0, space > 0 ? space : max - 1).trimEnd()}…`;
}

/** The statement Wikidata prefers, else the first one that is not deprecated. */
function bestClaim(claims: Json, property: string): unknown {
  const all = list(claims[property]).filter((c) => c.rank !== 'deprecated');
  const best = all.find((c) => c.rank === 'preferred') ?? all[0];
  return obj(obj(best?.mainsnak).datavalue).value;
}

/** The year a place dates from, when Wikidata knows it to the year or the decade. */
export function builtYear(value: unknown): BuiltYear | null {
  const { time, precision } = obj(value);
  const match = /^([+-])(\d{1,6})-/.exec(str(time));
  if (!match || typeof precision !== 'number' || precision < 8) return null;
  const year = Number(match[2]) * (match[1] === '-' ? -1 : 1);
  if (!year || year > new Date().getUTCFullYear()) return null;
  return precision === 8
    ? { year: Math.trunc(year / 10) * 10, decade: true }
    : { year, decade: false };
}

const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** The words of a snippet of HTML (Commons writes authors as links). Shown as text only. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
      const code = dec ? Number(dec) : hex ? parseInt(hex as string, 16) : 0;
      if (code) return code <= 0x10ffff ? String.fromCodePoint(code) : '';
      return entities[String(name).toLowerCase()] ?? all;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Licences that let anyone show the picture with a credit. */
const FREE_LICENSE = /^(cc0|cc-zero|pd|cc-by(-sa)?-\d)/i;

interface Picture {
  bytes: Buffer;
  credit: StoryCredit;
}

/** An article's main picture, when Wikimedia Commons lists a free licence for it. */
async function pictureOf(deps: CloudDeps, fileName: string): Promise<Picture | null> {
  const answer = await ask(deps, 'commons.wikimedia.org', {
    action: 'query',
    prop: 'imageinfo',
    titles: `File:${fileName}`,
    iiprop: 'url|extmetadata',
    iiurlwidth: String(IMAGE_WIDTH),
    iiextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Artist',
  });
  const info = list(obj(list(obj(answer.query).pages)[0]).imageinfo)[0];
  const meta = obj(info?.extmetadata);
  const value = (key: string) => str(obj(meta[key]).value);
  if (!info || !FREE_LICENSE.test(value('License'))) return null;

  const source = new URL(str(info.thumburl) || str(info.url));
  if (source.protocol !== 'https:' || source.hostname !== 'upload.wikimedia.org') return null;
  const res = await get(deps, source);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES) return null;

  const licenseUrl = /^https?:\/\/creativecommons\.org\/[\w./-]+$/.exec(value('LicenseUrl'))?.[0];
  return {
    bytes,
    credit: {
      author: plainText(value('Artist')).slice(0, 120) || null,
      license: plainText(value('LicenseShortName')).slice(0, 60) || 'Public domain',
      licenseUrl: licenseUrl?.replace(/^http:/, 'https:') ?? null,
      url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(`File:${fileName}`.replaceAll(' ', '_'))}`,
    },
  };
}

export interface FetchedStory {
  texts: StoryTexts;
  built: BuiltYear | null;
  picture: Picture | null;
  /** Wikipedia was busy: a language or the picture is missing that could be there. */
  incomplete: boolean;
}

/** An article's introduction in each of the app's languages, its year and its picture. */
export async function fetchStory(
  deps: CloudDeps,
  wikidataId: string,
): Promise<FetchedStory | null> {
  const answer = await ask(deps, 'www.wikidata.org', {
    action: 'wbgetentities',
    ids: wikidataId,
    props: 'sitelinks|claims',
    sitefilter: productionLocales.map((l) => `${l}wiki`).join('|'),
  });
  const entity = obj(obj(answer.entities)[wikidataId]);
  const links = obj(entity.sitelinks);
  const claims = obj(entity.claims);

  const texts: StoryTexts = {};
  let incomplete = false;
  let busy = false;
  const waiting = productionLocales.filter((l) => str(obj(links[`${l}wiki`]).title));
  const lane = async () => {
    for (let language = waiting.shift(); language; language = waiting.shift()) {
      if (busy) return;
      const title = str(obj(links[`${language}wiki`]).title);
      try {
        const page = await ask(deps, `${language}.wikipedia.org`, {
          action: 'query',
          prop: 'extracts',
          exintro: '1',
          explaintext: '1',
          redirects: '1',
          titles: title,
        });
        const text = firstSentences(str(list(obj(page.query).pages)[0]?.extract), language);
        if (text)
          texts[language] = {
            title: title.slice(0, 200),
            text,
            url: `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`,
          };
      } catch (err) {
        // One language missing is no reason to lose the others.
        deps.logger.warn({ err: (err as Error).message, language }, 'Article unavailable');
        incomplete = true;
        busy ||= err instanceof Busy;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, lane));
  if (!Object.keys(texts).length) return null;

  const fileName = str(bestClaim(claims, 'P18'));
  const picture =
    fileName && !busy
      ? await pictureOf(deps, fileName).catch((err: Error) => {
          deps.logger.warn({ err: err.message }, 'Picture of a place unavailable');
          incomplete = true;
          return null;
        })
      : null;
  incomplete ||= busy;
  return { texts, built: builtYear(bestClaim(claims, 'P571')), picture, incomplete };
}
