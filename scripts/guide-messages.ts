/**
 * Writes which of the app's words each view of the guide's live screens needs
 * (docs/plans/guide-live-screens.md, 2.3), so a frame loads those and not the
 * whole app's: every group named in a file that the view's page can reach. That
 * is rather too many than too few; a word that is missing after all fails the
 * browser test that opens every live screen (e2e/tests/guide.spec.ts).
 *
 *   npm run guide:messages
 *
 * `npm run guide:check` says when a view uses other groups since.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../apps/web/', import.meta.url));
export const VIEWS = join(WEB, 'app/(guide-screen)/[locale]/guide-screen');
/** The words of its steps and parts are looked up on the server (lib/guide/scene.ts). */
const SCREENS = join(WEB, 'content/guide-screens/screens.ts');
export const MESSAGES_FILE = join(WEB, 'content/guide-screens/messages.json');

interface Code {
  imports: string[];
  groups: string[];
}

const GROUPS = Object.keys(
  JSON.parse(readFileSync(join(WEB, 'messages/en.json'), 'utf8')) as Record<string, unknown>,
);
/** `useTranslations('packing')`, or a whole key: `t('errors.offline')`, `errors.${code}`. */
const NAMED = new RegExp(
  `useTranslations\\(\\s*'(${GROUPS.join('|')})\\b|['"\`](${GROUPS.join('|')})\\.`,
  'g',
);

const read = new Map<string, Code>();

/** The app's own files a file imports, now or later, and the groups of words it uses. */
function codeOf(file: string): Code {
  const known = read.get(file);
  if (known) return known;
  const source = readFileSync(file, 'utf8');
  const from = [
    ...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^;'"]*?\sfrom\s+)?'([^']+)'/gm),
    ...source.matchAll(/\bimport\(\s*'([^']+)'\s*\)/g),
  ].map((m) => m[1]!);
  const groups = [...source.matchAll(NAMED)].map((m) => (m[1] ?? m[2])!);
  const code = { imports: from.flatMap((name) => fileOf(name, file) ?? []), groups };
  read.set(file, code);
  return code;
}

function fileOf(name: string, from: string): string | null {
  const path = name.startsWith('@/')
    ? join(WEB, name.slice(2))
    : name.startsWith('.')
      ? join(dirname(from), name)
      : null;
  if (!path) return null;
  const file = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path + end);
  return file.find((f) => /\.tsx?$/.test(f) && existsSync(f) && statSync(f).isFile()) ?? null;
}

function groupsOf(page: string): string[] {
  const files = new Set([page]);
  const groups = new Set<string>();
  for (const file of files) {
    const code = codeOf(file);
    for (const f of code.imports) if (f !== SCREENS) files.add(f);
    code.groups.forEach((g) => groups.add(g));
  }
  return [...groups].sort();
}

export function messagesFile(): string {
  const views = readdirSync(VIEWS).sort();
  const lines = views.map(
    (view) => `  "${view}": ${JSON.stringify(groupsOf(join(VIEWS, view, '[id]/page.tsx')))}`,
  );
  return `{\n${lines.join(',\n')}\n}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(MESSAGES_FILE, messagesFile());
  console.log(`The words of ${readdirSync(VIEWS).length} views: ${MESSAGES_FILE}`);
}
