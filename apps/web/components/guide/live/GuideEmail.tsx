import { createElement, type ReactNode } from 'react';
import emails from '@/content/guide-screens/invitation.json';

/** An element of the email: its tag, its attributes, and what is in it. */
export type EmailNode = [
  tag: string,
  props: Record<string, string | Record<string, string>>,
  children: (EmailNode | string)[],
];

const draw = (node: EmailNode | string, i: number): ReactNode =>
  typeof node === 'string'
    ? node
    : createElement(node[0], { ...node[1], key: i }, ...node[2].map(draw));

/**
 * The invitation as it arrives in the invitee's mailbox: the server's own
 * email (apps/server/src/email/templates.ts) for the demo trip, written in
 * every language by `npm run guide:email`. It keeps its light colours in dark
 * mode, as in most mail apps.
 */
export function GuideEmail({ locale }: { locale: string }) {
  const all = emails as unknown as Record<string, EmailNode>;
  return <div className="guide-email min-h-dvh">{draw(all[locale] ?? all.en!, 0)}</div>;
}
