import { describe, expect, it } from 'vitest';
import { detectTier, QualityController } from './quality';

describe('ambient quality', () => {
  it('starts low on small devices', () => {
    expect(detectTier({ hardwareConcurrency: 4, deviceMemory: 4 })).toBe('low');
    expect(detectTier({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe('high');
    expect(detectTier({})).toBe('low');
  });

  it('lowers quality when frames go over the 2 ms budget', () => {
    const q = new QualityController(1);
    for (let i = 0; i < 200; i++) q.record(5);
    expect(q.quality).toBeLessThan(0.5);
    expect(q.quality).toBeGreaterThanOrEqual(0.2);
  });

  it('recovers when frames are cheap again, up to the device maximum', () => {
    const q = new QualityController(0.7);
    for (let i = 0; i < 200; i++) q.record(5);
    for (let i = 0; i < 5000; i++) q.record(0.2);
    expect(q.quality).toBeCloseTo(0.7, 5);
  });
});
