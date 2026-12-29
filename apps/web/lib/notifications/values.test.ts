import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { notificationKinds, productionLocales } from '@trip-organizer/shared';
import { notificationValues } from './values';

const load = async (lang: string) =>
  (await import(`../../messages/${lang}.json`)).default as Record<string, never>;

describe('notificationValues', () => {
  it.each([...productionLocales])('gives every line its values in %s', async (locale) => {
    const messages = await load(locale);
    const problems: string[] = [];
    const t = createTranslator({
      locale,
      messages,
      onError: (e) => problems.push(e.message),
    }) as unknown as (key: string, values: object) => string;
    for (const kind of notificationKinds) t(`notifications.kinds.${kind}`, notificationValues({}));
    expect(problems).toEqual([]);
  });

  it('says how long someone sits out, and when they are back', async () => {
    const t = createTranslator({ locale: 'en', messages: await load('en') }) as unknown as (
      key: string,
      values: object,
    ) => string;
    const line = (scope: string) =>
      t(
        'notifications.kinds.sits_out',
        notificationValues({ name: 'Lina', activity: 'Dinner', scope }),
      );
    expect(line('step')).toBe('Lina sits out Dinner.');
    expect(line('day')).toBe('Lina sits out the rest of the day, from Dinner.');
    expect(line('back')).toBe('Lina is coming after all: Dinner.');
  });
});
