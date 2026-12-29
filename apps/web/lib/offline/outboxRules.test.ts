import { describe, expect, it } from 'vitest';
import { isOutboxKey, outboxStateFor, outboxTarget, type OutboxEntry } from './outboxRules';

const entry = (
  id: number,
  target: string,
  status: OutboxEntry['status'],
  error: unknown = null,
): OutboxEntry => ({
  id,
  write: { fn: 'completeAction', params: {}, tripId: 't', target, at: '2027-06-18T10:00:00Z' },
  status,
  paused: status === 'pending',
  error,
});

describe('the outbox’s rules', () => {
  it('knows its own writes only', () => {
    expect(isOutboxKey(['outbox', 'saveChoice'])).toBe(true);
    expect(isOutboxKey(['outbox', 'deleteActivity'])).toBe(false);
    expect(isOutboxKey(['trip', 'x'])).toBe(false);
  });

  it('finds the row a write concerns', () => {
    expect(outboxTarget('completeAction', { actionId: 'a1' })).toBe('a1');
    expect(outboxTarget('saveChoice', { activityId: 's1' })).toBe('s1');
    expect(outboxTarget('stampPassport', { activityId: 's2' })).toBe('s2');
  });

  it('says waiting, or the last refusal, never a lost connection', () => {
    const lost = Object.assign(new Error('Failed to fetch'), { lost: true });
    const isConnection = (e: unknown) => Boolean((e as { lost?: boolean })?.lost);
    expect(outboxStateFor([entry(1, 'a1', 'pending')], 'a1', isConnection)).toEqual({
      waiting: true,
      refused: null,
    });
    const refusedOld = entry(2, 'a1', 'error', { code: 142, message: 'FULL' });
    const refusedNew = entry(3, 'a1', 'error', { code: 142, message: 'DEADLINE_PASSED' });
    expect(outboxStateFor([refusedOld, refusedNew], 'a1', isConnection).refused?.id).toBe(3);
    expect(outboxStateFor([entry(4, 'a1', 'error', lost)], 'a1', isConnection).refused).toBeNull();
    expect(outboxStateFor([entry(5, 'other', 'pending')], 'a1', isConnection).waiting).toBe(false);
  });
});
