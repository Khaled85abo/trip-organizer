'use client';

import { Check, ListCollapse } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useDeferredValue, useState } from 'react';
import { LONG_SENTENCE, readingHints } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { commaList } from '@/lib/text/bidi';

/** How many of each hint fit before they are more to read than the text. */
const MOST = 5;

/**
 * *An easier version* of what a step says (docs/plans/in-good-company.md,
 * section 3), with what makes a text hard: long sentences and long words. It
 * suggests and never refuses.
 */
export function EasyTextEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('easyRead.editor');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [open, setOpen] = useState(Boolean(value));
  const hints = readingHints(useDeferredValue(value), locale);
  const fine = !hints.sentences.length && !hints.words.length;

  if (!open)
    return (
      <Button variant="ghost" className="w-fit" onClick={() => setOpen(true)}>
        <ListCollapse aria-hidden className="size-4" />
        {t('add')}
      </Button>
    );
  return (
    <div className="flex flex-col gap-2">
      <Field label={t('label')} hint={t('hint')} optional optionalLabel={tc('optional')}>
        <TextArea value={value} maxLength={2000} onChange={(e) => onChange(e.target.value)} />
      </Field>
      {value.trim() ? (
        <div role="status" className="flex flex-col gap-1.5 text-sm text-text-muted">
          {fine ? (
            <p className="flex items-center gap-2 font-semibold text-text">
              <Check aria-hidden className="size-4 text-success" strokeWidth={3} />
              {t('fine')}
            </p>
          ) : null}
          {hints.sentences.length ? (
            <div>
              <p className="font-semibold text-text">{t('sentences', { max: LONG_SENTENCE })}</p>
              <ul className="list-inside list-disc">
                {hints.sentences.slice(0, MOST).map((s, i) => (
                  <li key={i}>
                    {t('sentence', {
                      start: s.text.split(/\s+/).slice(0, 5).join(' '),
                      count: s.words,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {hints.words.length ? (
            <p>
              <span className="font-semibold text-text">{t('words')}</span>{' '}
              {commaList(hints.words.slice(0, MOST * 2), locale)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
