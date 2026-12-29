import { describe, expect, it } from 'vitest';
import { fitText, lockScreenSize, planSignature, rowsThatFit } from './lockScreen';

describe('lock screen picture', () => {
  it('notices when the day changes', () => {
    const day = [{ id: 'a', startAt: '2027-06-18T07:00:00Z', title: 'Bus', place: 'Square' }];
    const same = planSignature(day);
    expect(planSignature([...day])).toBe(same);
    expect(planSignature([{ ...day[0]!, startAt: '2027-06-18T07:15:00Z' }])).not.toBe(same);
    expect(planSignature([{ ...day[0]!, cancelled: true }])).not.toBe(same);
  });

  it('draws at the screen’s size, portrait and capped', () => {
    expect(lockScreenSize({ width: 390, height: 844 }, 3)).toEqual({ width: 1170, height: 2532 });
    expect(lockScreenSize({ width: 844, height: 390 }, 2)).toEqual({ width: 780, height: 1688 });
    expect(lockScreenSize({ width: 1000, height: 2000 }, 3)).toEqual({ width: 1290, height: 2580 });
  });

  it('keeps a row for “more” and cuts long names', () => {
    expect(rowsThatFit(3, 500, 100)).toEqual({ shown: 3, more: 0 });
    expect(rowsThatFit(9, 500, 100)).toEqual({ shown: 4, more: 5 });
    const measure = (s: string) => s.length * 10;
    expect(fitText('Short', 100, measure)).toBe('Short');
    expect(fitText('The Umayyad Mosque', 100, measure)).toBe('The Umayy…');
  });
});
