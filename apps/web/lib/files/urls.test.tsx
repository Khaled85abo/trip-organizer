import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
const cloud = vi.fn();
const keptFileUrls = vi.fn();
vi.mock('@/lib/parse/cloud', () => ({ cloud: (...args: unknown[]) => cloud(...args) }));
vi.mock('@/lib/offline/files', () => ({
  keptFileUrls: (...args: unknown[]) => keptFileUrls(...args),
}));
vi.mock('@/lib/pwa/connection', () => ({ useConnection: () => ({ online }) }));
vi.mock('@/lib/parse/ParseSessionProvider', () => ({
  useParseSession: () => ({ sessionToken: 'r:token', userId: 'u1' }),
}));

const { useFileUrls } = await import('./urls');

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const signed = { url: 'https://files.test/cover.webp?sig=1', contentType: 'image/webp', size: 1 };
const kept = { url: '/__kept-file/Trip/t1/full/0', contentType: 'image/webp', size: 1 };

describe('useFileUrls', () => {
  beforeEach(() => {
    online = true;
    cloud.mockReset();
    keptFileUrls.mockReset().mockResolvedValue([kept]);
  });

  it('answers the signed link while it can be had, and never reads the kept copy', async () => {
    cloud.mockResolvedValue({ files: { t1: [signed] } });
    const { result } = renderHook(() => useFileUrls('Trip', 't1', 'full'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([signed]));
    expect(keptFileUrls).not.toHaveBeenCalled();
  });

  it('offline, answers the phone’s kept copy instead', async () => {
    online = false;
    cloud.mockRejectedValue(Object.assign(new Error('Failed to fetch'), { code: undefined }));
    const { result } = renderHook(() => useFileUrls('Trip', 't1', 'full'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([kept]));
    expect(result.current.isPending).toBe(false);
    expect(keptFileUrls).toHaveBeenCalledWith('Trip', 't1', 'full');
  });

  it('falls back too when the call fails online, and stays empty when nothing is kept', async () => {
    cloud.mockRejectedValue(new Error('server down'));
    keptFileUrls.mockResolvedValue(null);
    const { result } = renderHook(() => useFileUrls('Trip', 't1', 'full'), { wrapper });
    await waitFor(() => expect(keptFileUrls).toHaveBeenCalled());
    expect(result.current.data).toBeUndefined();
  });
});
