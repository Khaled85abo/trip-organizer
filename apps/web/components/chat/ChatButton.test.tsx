import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '@/messages/en.json';
import type * as ChatModule from '@/lib/parse/chat';
import type { ChatInbox } from '@/lib/parse/chat';

let inbox: Partial<ChatInbox> | undefined;
let pathname = '/trips/t1';
vi.mock('@/lib/parse/chat', async (original) => ({
  ...(await original<typeof ChatModule>()),
  useChatInbox: () => ({ data: inbox }),
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string }) => <a href={href} {...props} />,
  usePathname: () => pathname,
}));

const { ChatButton } = await import('./ChatButton');

const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <ChatButton tripId="t1" />
    </NextIntlClientProvider>,
  );

describe('ChatButton', () => {
  it('opens the trip’s chat, named plainly when nothing is unread', () => {
    inbox = { group: { unread: 0 } as ChatInbox['group'], lines: [] };
    show();
    const link = screen.getByRole('link', { name: 'Chat' });
    expect(link.getAttribute('href')).toBe('/trips/t1/chat');
    expect(link.getAttribute('aria-current')).toBeNull();
    expect(link.querySelector('.app-icon')!.getAttribute('data-state')).toBe('default');
  });

  it('counts unread messages across the group and the private lines, and calls for attention', () => {
    inbox = {
      group: { unread: 6 } as ChatInbox['group'],
      lines: [{ unread: 1 }, { unread: 2 }] as ChatInbox['lines'],
    };
    show();
    const link = screen.getByRole('link', { name: 'Chat, 9 unread messages' });
    expect(link.querySelector('.app-icon')!.getAttribute('data-state')).toBe('attention');
    expect(link.textContent).toContain('9');
  });

  it('marks itself as the current page inside the chat', () => {
    inbox = undefined;
    pathname = '/trips/t1/chat/group';
    show();
    expect(screen.getByRole('link', { name: 'Chat' }).getAttribute('aria-current')).toBe('page');
  });
});
