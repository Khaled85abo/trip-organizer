import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '@/messages/en.json';
import { photosKey, type PhotoItem } from '@/lib/parse/media';
import { HeartButton } from './HeartButton';

const cloud = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => ({})));
vi.mock('@/lib/parse/cloud', async (original) => ({ ...(await original<object>()), cloud }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 's' }),
}));

const photo = { id: 'p1', hearts: ['m2'] } as unknown as PhotoItem;
const show = () => {
  const client = new QueryClient();
  client.setQueryData(photosKey('t1'), [photo, { ...photo, id: 'p2' }]);
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HeartButton photo={photo} tripId="t1" memberId="m1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  const hearts = () => client.getQueryData<PhotoItem[]>(photosKey('t1'))!.map((p) => p.hearts);
  return { client, hearts };
};
afterEach(cleanup);

it('fills at once, on that photo only', async () => {
  const { hearts } = show();
  const button = screen.getByRole('button', { name: 'Heart, 1 so far' });
  expect(button.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(button);
  await waitFor(() => expect(hearts()).toEqual([['m2', 'm1'], ['m2']]));
  expect(cloud).toHaveBeenCalledWith('heartPhoto', { photoId: 'p1', on: true }, 's');
});

describe('when the server does not take it', () => {
  it('asks what is true', async () => {
    cloud.mockRejectedValueOnce(new Error('offline'));
    const { client } = show();
    const again = vi.spyOn(client, 'invalidateQueries');
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(again).toHaveBeenCalledWith({ queryKey: photosKey('t1') }));
  });
});
