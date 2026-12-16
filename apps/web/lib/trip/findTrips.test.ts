import { describe, expect, it } from 'vitest';
import type { TripSummary } from '@/lib/parse/trips';
import {
  filterTrips,
  fold,
  initialView,
  matchesQuery,
  noFilters,
  roleGroup,
  roleOptions,
  splitTrips,
  tripYear,
  yearOptions,
} from './findTrips';

const NOW = new Date('2026-12-16T10:00:00Z');

function trip(over: Partial<TripSummary> & { id: string }): TripSummary {
  return {
    title: { default: over.id },
    startDate: '2027-06-11T00:00:00.000Z',
    endDate: '2027-06-12T00:00:00.000Z',
    timeZone: 'Europe/Stockholm',
    themeId: 'home',
    mode: 'auto',
    status: 'planning',
    role: 'member',
    ...over,
  };
}

const sandhamn = trip({
  id: 'sandhamn',
  title: { default: 'Kick-off on Sandhamn', i18n: { sv: 'Kickoff på Sandhamn' } },
  destination: 'Sandhamn',
  role: 'owner',
});
const tromso = trip({
  id: 'tromso',
  title: { default: 'Northern lights' },
  destination: 'Tromsø',
  startDate: '2026-02-01T00:00:00.000Z',
  endDate: '2026-02-04T00:00:00.000Z',
  status: 'archived',
  role: 'helper',
});
const lunch = trip({
  id: 'lunch',
  title: { default: 'Lunch at Strömkajen' },
  startDate: '2026-12-16T00:00:00.000Z',
  endDate: '2026-12-16T00:00:00.000Z',
  status: 'live',
});
const autumn = trip({
  id: 'autumn',
  title: { default: 'Autumn walk' },
  startDate: '2025-10-01T00:00:00.000Z',
  endDate: '2025-10-02T00:00:00.000Z',
  status: 'wrapped',
});
const pastButPlanning = trip({
  id: 'forgotten',
  startDate: '2026-11-01T00:00:00.000Z',
  endDate: '2026-11-02T00:00:00.000Z',
  status: 'planning',
});

describe('splitting trips into upcoming and ended', () => {
  it('keeps today’s trip upcoming and moves wrapped, archived and past ones to ended', () => {
    const split = splitTrips([sandhamn, tromso, lunch, autumn, pastButPlanning], NOW);
    expect(split.upcoming.map((t) => t.id)).toEqual(['lunch', 'sandhamn']);
    expect(split.ended.map((t) => t.id)).toEqual(['forgotten', 'tromso', 'autumn']);
  });

  it('opens on upcoming, or on ended when nothing is coming, or on the view asked for', () => {
    const both = splitTrips([sandhamn, tromso], NOW);
    expect(initialView(both, undefined)).toBe('upcoming');
    expect(initialView(both, 'ended')).toBe('ended');
    expect(initialView(splitTrips([tromso], NOW), undefined)).toBe('ended');
    expect(initialView(splitTrips([], NOW), undefined)).toBe('upcoming');
  });
});

describe('searching', () => {
  it('folds case and accents', () => {
    expect(fold('Strömkajen')).toBe('stromkajen');
    expect(fold('TROMSØ')).toBe('tromso');
    expect(fold('Ærø')).toBe('aero');
  });

  it('finds a trip by any word of its name, in any language, or by its place', () => {
    expect(matchesQuery(sandhamn, 'kick')).toBe(true);
    expect(matchesQuery(sandhamn, 'på sandhamn')).toBe(true);
    expect(matchesQuery(sandhamn, 'SANDHAMN kick')).toBe(true);
    expect(matchesQuery(tromso, 'tromso')).toBe(true);
    expect(matchesQuery(lunch, 'stromkajen')).toBe(true);
    expect(matchesQuery(sandhamn, 'sandhamn lunch')).toBe(false);
    expect(matchesQuery(sandhamn, '   ')).toBe(true);
  });
});

describe('filtering', () => {
  it('groups owners and co-organizers as organizers', () => {
    expect(roleGroup('owner')).toBe('organizer');
    expect(roleGroup('co_organizer')).toBe('organizer');
    expect(roleGroup('helper')).toBe('helper');
    expect(roleGroup('member')).toBe('member');
  });

  it('offers only the roles and years the trips have', () => {
    expect(roleOptions([lunch, tromso, sandhamn])).toEqual(['organizer', 'helper', 'member']);
    expect(roleOptions([lunch, autumn])).toEqual(['member']);
    expect(yearOptions([autumn, sandhamn, tromso, lunch])).toEqual(['2027', '2026', '2025']);
  });

  it('dates a trip by its first day where it happens', () => {
    // Midnight in Stockholm on 1 January is still 31 December in UTC.
    expect(tripYear({ startDate: '2026-12-31T23:00:00.000Z', timeZone: 'Europe/Stockholm' })).toBe(
      '2027',
    );
  });

  it('combines the search, the role and the year', () => {
    const all = [sandhamn, tromso, lunch, autumn];
    const ids = (f: Partial<typeof noFilters>) =>
      filterTrips(all, { ...noFilters, ...f }).map((t) => t.id);
    expect(ids({})).toEqual(['sandhamn', 'tromso', 'lunch', 'autumn']);
    expect(ids({ role: 'member' })).toEqual(['lunch', 'autumn']);
    expect(ids({ year: '2026' })).toEqual(['tromso', 'lunch']);
    expect(ids({ role: 'member', year: '2026' })).toEqual(['lunch']);
    expect(ids({ role: 'member', query: 'walk' })).toEqual(['autumn']);
    expect(ids({ role: 'organizer', query: 'walk' })).toEqual([]);
  });
});
