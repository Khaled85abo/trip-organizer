import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentItem } from '@/lib/parse/media';
import type { Timeline } from '@/lib/parse/timeline';
import en from '@/messages/en.json';

let online = true;
const file = { url: '/__kept-file/Document/d1/full/0', contentType: 'image/webp', size: 10 };
vi.mock('@/lib/files/urls', () => ({
  useFileUrls: (_c: string, id: string | null) => ({ data: id ? [file] : undefined }),
}));
vi.mock('@/i18n/navigation', () => ({ Link: () => null }));
vi.mock('@/lib/pwa/connection', () => ({ useConnection: () => ({ online }) }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:token', userId: 'u1' }),
}));
vi.mock('@/lib/parse/cloud', () => ({ cloud: vi.fn(), errorKey: () => 'errors.GENERIC' }));

const { DocumentRow, QrDialog } = await import('./DocumentsVault');
const { forgetPins } = await import('@/lib/offline/pins');

const NOW = new Date('2026-12-25T10:00:00Z');

const timeline = {
  trip: {
    id: 't1',
    startDate: '2026-12-24T00:00:00.000+01:00',
    endDate: '2026-12-30T00:00:00.000+01:00',
    timeZone: 'Europe/Stockholm',
    status: 'live',
  },
  me: { memberId: 'me' },
  roster: [],
  activities: [
    { id: 'tonight', title: { default: 'Dinner' }, startAt: '2026-12-25T18:00:00Z', endAt: null },
    { id: 'monday', title: { default: 'Museum' }, startAt: '2026-12-29T09:00:00Z', endAt: null },
  ],
} as unknown as Timeline;

const doc = (over: Partial<DocumentItem>): DocumentItem => ({
  id: 'd1',
  kind: 'ticket',
  title: 'Museum ticket',
  note: null,
  memberId: 'me',
  activityId: 'monday',
  createdById: 'me',
  qrPayload: null,
  file: { name: 'ticket.webp', size: 10, contentType: 'image/webp' } as DocumentItem['file'],
  updatedAt: NOW.toISOString(),
  ...over,
});

const show = (d: DocumentItem) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} now={NOW} timeZone="Europe/Stockholm">
      <ul>
        <DocumentRow doc={d} timeline={timeline} owner={null} onQr={() => undefined} />
      </ul>
    </NextIntlClientProvider>,
  );

describe('DocumentRow offline', () => {
  beforeEach(() => {
    online = true;
    localStorage.clear();
    forgetPins();
  });

  it('says a ticket for tonight is available offline', () => {
    show(doc({ activityId: 'tonight' }));
    expect(screen.getByText('Available offline')).toBeTruthy();
  });

  it('keeps a later ticket for the whole trip once pinned', () => {
    show(doc({}));
    expect(screen.queryByText('Available offline')).toBeNull();
    const pin = screen.getByRole('button', {
      name: 'Keep Museum ticket on this phone for the whole trip',
    });
    expect(pin.getAttribute('aria-pressed')).toBe('false');
    act(() => fireEvent.click(pin));
    expect(pin.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Available offline')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('trip-organizer:pins:u1')!)).toEqual(['d1']);
  });

  it('offers no pin for another member’s document (an organizer sees it online)', () => {
    show(doc({ memberId: 'someone' }));
    expect(screen.queryByRole('button', { name: /on this phone/ })).toBeNull();
  });

  it('offline, opens the kept file in the app instead of a new tab', () => {
    online = false;
    show(doc({ activityId: 'tonight' }));
    expect(screen.queryByRole('link', { name: 'Open Museum ticket' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Museum ticket' }));
    const dialog = screen.getByRole('dialog', { name: 'Museum ticket' });
    expect(dialog.querySelector('img')!.getAttribute('src')).toBe(file.url);
  });

  it('online, opens the file as before', () => {
    show(doc({}));
    expect(screen.getByRole('link', { name: 'Open Museum ticket' }).getAttribute('target')).toBe(
      '_blank',
    );
  });
});

describe('QrDialog', () => {
  it('keeps the screen on while a code is shown', async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={en}>
        <QrDialog doc={doc({ qrPayload: 'GATE-42' })} onClose={() => undefined} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('GATE-42')).toBeTruthy();
    await act(async () => undefined);
    expect(request).toHaveBeenCalledWith('screen');
    unmount();
    expect(release).toHaveBeenCalled();
  });
});
