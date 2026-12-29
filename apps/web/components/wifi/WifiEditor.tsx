'use client';

import { useTranslations } from 'next-intl';
import { Field, Switch, TextInput } from '@/components/ui/Field';

/** What the organizer types; empty fields are left out when it is saved. */
export interface WifiDraft {
  name: string;
  password: string;
  note: string;
}

export const wifiDraft = (wifi: Partial<WifiDraft> | null | undefined): WifiDraft | null =>
  wifi ? { name: wifi.name ?? '', password: wifi.password ?? '', note: wifi.note ?? '' } : null;

/** The step's network as `saveActivity` takes it; nothing typed is no network. */
export function cleanWifi(draft: WifiDraft | null) {
  if (!draft || !(draft.name.trim() || draft.password || draft.note.trim())) return undefined;
  return {
    name: draft.name.trim(),
    ...(draft.password ? { password: draft.password } : {}),
    ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
  };
}

/** Wi-Fi at a step, in the editor (docs/plans/close-at-hand.md, section 4). */
export function WifiEditor({
  value,
  onChange,
}: {
  value: WifiDraft | null;
  onChange: (value: WifiDraft | null) => void;
}) {
  const t = useTranslations('wifi');
  const tc = useTranslations('common');
  const set = (patch: Partial<WifiDraft>) => onChange({ ...wifiDraft(value ?? {})!, ...patch });
  return (
    <section className="flex flex-col gap-4">
      <Switch
        label={t('editor.on')}
        description={t('editor.hint')}
        checked={Boolean(value)}
        onChange={(on) => onChange(on ? wifiDraft({}) : null)}
      />
      {value ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('network')} hint={t('editor.networkHint')}>
            <TextInput
              value={value.name}
              maxLength={32}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field
            label={t('password')}
            hint={t('editor.passwordHint')}
            optional
            optionalLabel={tc('optional')}
          >
            <TextInput
              value={value.password}
              dir="ltr"
              maxLength={63}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="font-mono"
              onChange={(e) => set({ password: e.target.value })}
            />
          </Field>
          <Field
            label={t('editor.note')}
            hint={t('editor.noteHint')}
            optional
            optionalLabel={tc('optional')}
            className="sm:col-span-2"
          >
            <TextInput
              value={value.note}
              maxLength={200}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
        </div>
      ) : null}
    </section>
  );
}
