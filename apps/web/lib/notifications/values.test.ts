import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import type en from '@/messages/en.json';
import { notificationValues } from './values';

const folder = path.resolve(import.meta.dirname, '../../messages');
type Kind = keyof typeof en.notifications.kinds;
// The bell words this one itself.
const own = new Set<string>(['partner_status']);

describe('the values of a notification', () => {
  it.each(readdirSync(folder).filter((file) => file.endsWith('.json')))(
    'fill every place in %s',
    (file) => {
      const messages = JSON.parse(readFileSync(path.join(folder, file), 'utf8')) as typeof en;
      const problems: string[] = [];
      const t = createTranslator({
        locale: file.slice(0, 2),
        messages,
        namespace: 'notifications',
        onError: (error) => problems.push(error.message),
      });
      for (const kind of Object.keys(messages.notifications.kinds) as Kind[])
        if (!own.has(kind)) t(`kinds.${kind}`, notificationValues({}));
      expect(problems).toEqual([]);
    },
  );
});
