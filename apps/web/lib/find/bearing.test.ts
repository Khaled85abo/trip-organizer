import { describe, expect, it } from 'vitest';
import { bearingDeg, displayDistance, headingFrom, relativeAngle, smoothHeading } from './bearing';

describe('compass maths', () => {
  it('points north, east, south and west', () => {
    const here = { lat: 33.5, lng: 36.3 };
    expect(bearingDeg(here, { lat: 33.6, lng: 36.3 })).toBeCloseTo(0, 0);
    expect(bearingDeg(here, { lat: 33.5, lng: 36.4 })).toBeCloseTo(90, 0);
    expect(bearingDeg(here, { lat: 33.4, lng: 36.3 })).toBeCloseTo(180, 0);
    expect(bearingDeg(here, { lat: 33.5, lng: 36.2 })).toBeCloseTo(270, 0);
  });

  it('turns the bearing into where the arrow points', () => {
    expect(relativeAngle(90, 0)).toBe(90);
    expect(relativeAngle(10, 350)).toBe(20);
    expect(relativeAngle(350, 10)).toBe(-20);
    expect(relativeAngle(180, 0)).toBe(180);
  });

  it('reads the heading from Safari and from absolute events', () => {
    expect(headingFrom({ webkitCompassHeading: 45, alpha: 0 })).toBe(45);
    expect(headingFrom({ alpha: 90, absolute: true })).toBe(270);
    expect(headingFrom({ alpha: 90, absolute: false })).toBeNull();
    expect(headingFrom({ webkitCompassHeading: 350, alpha: 0 }, 90)).toBe(80);
  });

  it('eases the short way round north', () => {
    expect(smoothHeading(null, 10)).toBe(10);
    expect(smoothHeading(350, 10, 0.5)).toBe(0);
    expect(smoothHeading(10, 350, 0.5)).toBe(0);
  });

  it('rounds the distance for reading at a glance', () => {
    expect(displayDistance(142)).toEqual({ value: 140, unit: 'meter' });
    expect(displayDistance(1260)).toEqual({ value: 1.3, unit: 'kilometer' });
  });
});
