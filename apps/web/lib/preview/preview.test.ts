import { travelProfileSchema } from '@trip-organizer/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Timeline } from '@/lib/parse/timeline';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { uploadFile } from '@/lib/files/upload';
import { readLocal, writeLocal } from '@/lib/storage/local';
import { forgetPreview, isPreviewing, onPreviewRefused, refuseInPreview } from './preview';
import { closedInPreview } from './screens';
import { PREVIEW_MEMBER, viewAs } from './viewAs';

const run = vi.hoisted(() => vi.fn(async () => 'answered'));
vi.mock('@/lib/parse/client', () => ({ loadParse: async () => ({ Cloud: { run } }) }));

const profile = travelProfileSchema.parse({
  allergies: [{ code: 'peanuts', severity: 'severe' }],
  accessibility: { wheelchair: true },
});
const at = (path: string) => window.history.replaceState(null, '', path);
const preview = (kind = 'member') =>
  sessionStorage.setItem(
    'to-preview',
    JSON.stringify({ tripId: 'trip000001', persona: { kind, profile } }),
  );

beforeEach(() => {
  run.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  at('/en/trips/trip000001');
});
afterEach(() => forgetPreview());

describe('a preview (docs/plans/close-at-hand.md, section 3)', () => {
  it('is on inside its own trip only', () => {
    expect(isPreviewing()).toBe(false);
    preview();
    expect(isPreviewing()).toBe(true);
    at('/en/trips');
    expect(isPreviewing()).toBe(false);
    at('/en/trips/trip000002/packing');
    expect(isPreviewing()).toBe(false);
    at('/en/trips/trip000001/packing');
    expect(isPreviewing()).toBe(true);
    forgetPreview();
    expect(isPreviewing()).toBe(false);
  });

  it('is off when what the tab keeps is not a preview', () => {
    for (const odd of ['no json', '{}', '{"tripId":"trip000001","persona":{"profile":{"x":1}}}']) {
      sessionStorage.setItem('to-preview', odd);
      expect(isPreviewing(), odd).toBe(false);
    }
  });

  it('asks the server only to read, and says why nothing else was sent', async () => {
    preview();
    const refused = vi.fn();
    const stop = onPreviewRefused(refused);
    await expect(cloud('tripWeather', {}, 'token')).resolves.toBe('answered');
    const error = await cloud('completeAction', { actionId: 'a' }, 'token').catch((e) => e);
    expect(errorKey(error)).toBe('errors.PREVIEW');
    expect(refused).toHaveBeenCalledTimes(1);
    // A function nobody thought of here yet is refused as well.
    await expect(cloud('somethingNew', {}, 'token')).rejects.toThrow();
    expect(refused).toHaveBeenCalledTimes(2);
    // What a screen reads by itself is left out without a word.
    await expect(cloud('chatInbox', {}, 'token')).rejects.toThrow();
    expect(refused).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenCalledTimes(1);
    stop();
  });

  it('still lets the organizer answer a safety check in person', () => {
    preview();
    expect(() => refuseInPreview('answerSafetyCheck')).not.toThrow();
  });

  it('uploads nothing', async () => {
    preview();
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    await expect(
      uploadFile(file, { purpose: 'photo', tripId: 'trip000001', sessionToken: 'token' }),
    ).rejects.toMatchObject({ reason: 'PREVIEW' });
  });

  it('keeps the phone’s own notes out of the preview, and the preview’s out of the phone', () => {
    writeLocal('to-packing-trip000001', 'mine');
    preview();
    expect(readLocal('to-packing-trip000001')).toBeNull();
    writeLocal('to-packing-trip000001', 'a tick');
    expect(readLocal('to-packing-trip000001')).toBe('a tick');
    forgetPreview();
    expect(readLocal('to-packing-trip000001')).toBe('mine');
  });
});

describe('the trip somebody else gets', () => {
  const timeline = {
    trip: { startDate: '2027-06-18T00:00:00Z' },
    me: { memberId: 'olivia', role: 'owner', isOrganizer: true, guestNumber: 4, rsvp: 'yes' },
    responses: [{ id: 'r' }],
    choices: [{ id: 'c' }],
    skips: ['a'],
    actions: [{ id: 'a' }],
    profile: null,
    consent: null,
  } as unknown as Timeline;

  it('is a member with needs who has answered nothing, and changes nothing', () => {
    const before = structuredClone(timeline);
    const seen = viewAs(timeline, { kind: 'member', profile });
    expect(seen.me).toMatchObject({
      memberId: PREVIEW_MEMBER,
      role: 'member',
      isOrganizer: false,
      guestNumber: null,
    });
    expect([seen.responses, seen.choices, seen.skips]).toEqual([[], [], []]);
    expect(seen.profile).toBe(profile);
    expect(seen.actions).toBe(timeline.actions);
    expect(timeline).toEqual(before);
  });

  it('is a group guide when asked', () => {
    expect(viewAs(timeline, { kind: 'guide', profile }).me.role).toBe('helper');
  });

  it('has no screens of one person or of the organizers', () => {
    expect(closedInPreview(null, 'member')).toBeNull();
    expect(closedInPreview('packing', 'member')).toBeNull();
    expect(closedInPreview('chat', 'guide')).toBe('own');
    expect(closedInPreview('dashboard', 'guide')).toBe('organizers');
    expect(closedInPreview('safety', 'member')).toBe('guides');
    expect(closedInPreview('safety', 'guide')).toBeNull();
  });
});
