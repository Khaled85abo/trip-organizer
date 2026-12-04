import type { ReactNode } from 'react';
import { SectionHeading } from '@/components/ui/PageHero';

/** A settings block: its heading on the page, its fields on a card (design/'s rhythm). */
export function SettingsSection({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <SectionHeading id={id} as="h2" title={title} hint={hint} />
      <div className="card flex flex-col gap-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}
