import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';

/**
 * The trip map's own base map, drawn after design/ ("Pastel Stockholm Travel
 * App Mockup": the Map screen): warm cream land, sky-blue water, mint parks,
 * white streets with a soft edge, and few, quiet labels, so the trip's stops
 * and route are what stand out. A dusk palette serves dark mode. It reads any
 * vector tiles in the OpenMapTiles schema (OpenFreeMap by default).
 */
export interface MapPalette {
  land: string;
  residential: string;
  water: string;
  waterLine: string;
  park: string;
  wood: string;
  sand: string;
  building: string;
  buildingLine: string;
  road: string;
  roadMinor: string;
  casing: string;
  path: string;
  rail: string;
  label: string;
  labelMuted: string;
  waterLabel: string;
  halo: string;
}

export const lightPalette: MapPalette = {
  land: '#F8F2E7',
  residential: '#F3EADB',
  water: '#AFD9F4',
  waterLine: '#9CCDEE',
  park: '#CFEBBE',
  wood: '#BFE3AE',
  sand: '#F6E7C4',
  building: '#EDE3D2',
  buildingLine: '#E2D5BF',
  road: '#FFFFFF',
  roadMinor: '#FFFFFF',
  casing: '#E6DCCB',
  path: '#D9CDB8',
  rail: '#D3C8B6',
  label: '#2E3A55',
  labelMuted: '#6B7489',
  waterLabel: '#4A88B8',
  halo: '#FFFFFF',
};

export const darkPalette: MapPalette = {
  land: '#1C2335',
  residential: '#212A3E',
  water: '#22405F',
  waterLine: '#2A4C70',
  park: '#1F3A33',
  wood: '#1D3830',
  sand: '#2E2C2A',
  building: '#283149',
  buildingLine: '#2F3A55',
  road: '#3A4663',
  roadMinor: '#313C57',
  casing: '#171D2C',
  path: '#3C4865',
  rail: '#3A4560',
  label: '#E3E8F2',
  labelMuted: '#A4AEC2',
  waterLabel: '#8EC2EA',
  halo: '#1C2335',
};

const zoomWidth = (stops: [number, number][]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()] as ExpressionSpecification;

const name: ExpressionSpecification = ['coalesce', ['get', 'name'], ['get', 'name:latin']];

export function tripMapStyle({
  tilesUrl,
  glyphsUrl,
  palette,
}: {
  /** A TileJSON URL for vector tiles in the OpenMapTiles schema; null draws only the land colour. */
  tilesUrl: string | null;
  glyphsUrl: string;
  palette: MapPalette;
}): StyleSpecification {
  const p = palette;
  const base: StyleSpecification = {
    version: 8,
    glyphs: glyphsUrl,
    sources: {},
    layers: [{ id: 'land', type: 'background', paint: { 'background-color': p.land } }],
  };
  if (!tilesUrl) return base;
  const src = { source: 'base' };
  const road = (
    id: string,
    classes: string[],
    minzoom: number,
    width: [number, number][],
    color: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id,
    type: 'line' as const,
    ...src,
    'source-layer': 'transportation',
    minzoom,
    filter: [
      'all',
      ['in', ['get', 'class'], ['literal', classes]],
      ['!=', ['get', 'brunnel'], 'tunnel'],
    ] as ExpressionSpecification,
    layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
    paint: { 'line-color': color, 'line-width': zoomWidth(width), ...extra },
  });
  const major = ['motorway', 'trunk', 'primary'];
  const middle = ['secondary', 'tertiary'];
  const minor = ['minor', 'service', 'track'];

  return {
    ...base,
    sources: { base: { type: 'vector', url: tilesUrl } },
    layers: [
      ...base.layers,
      {
        id: 'residential',
        type: 'fill',
        ...src,
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]],
        paint: { 'fill-color': p.residential, 'fill-opacity': 0.7 },
      },
      {
        id: 'wood',
        type: 'fill',
        ...src,
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'wood'],
        paint: { 'fill-color': p.wood, 'fill-opacity': 0.85 },
      },
      {
        id: 'grass',
        type: 'fill',
        ...src,
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'farmland', 'wetland']]],
        paint: { 'fill-color': p.park, 'fill-opacity': 0.6 },
      },
      {
        id: 'sand',
        type: 'fill',
        ...src,
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'sand'],
        paint: { 'fill-color': p.sand },
      },
      {
        id: 'green-landuse',
        type: 'fill',
        ...src,
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['cemetery', 'grass', 'recreation_ground', 'pitch', 'playground']],
        ],
        paint: { 'fill-color': p.park },
      },
      {
        id: 'park',
        type: 'fill',
        ...src,
        'source-layer': 'park',
        paint: { 'fill-color': p.park, 'fill-opacity': 0.9 },
      },
      {
        id: 'water',
        type: 'fill',
        ...src,
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': p.water, 'fill-antialias': true },
      },
      {
        id: 'waterway',
        type: 'line',
        ...src,
        'source-layer': 'waterway',
        paint: {
          'line-color': p.waterLine,
          'line-width': zoomWidth([
            [8, 0.6],
            [16, 4],
          ]),
        },
      },
      {
        id: 'building',
        type: 'fill',
        ...src,
        'source-layer': 'building',
        minzoom: 14,
        paint: {
          'fill-color': p.building,
          'fill-outline-color': p.buildingLine,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1],
        },
      },
      road(
        'path',
        ['path'],
        14,
        [
          [14, 0.6],
          [18, 2],
        ],
        p.path,
        { 'line-dasharray': [2, 2] },
      ),
      road(
        'rail',
        ['rail', 'transit'],
        11,
        [
          [11, 0.6],
          [18, 2],
        ],
        p.rail,
        {
          'line-dasharray': [3, 3],
        },
      ),
      road(
        'ferry',
        ['ferry'],
        8,
        [
          [8, 0.6],
          [16, 1.2],
        ],
        p.waterLabel,
        {
          'line-dasharray': [2, 4],
          'line-opacity': 0.25,
        },
      ),
      road(
        'minor-casing',
        minor,
        13,
        [
          [13, 1.5],
          [18, 14],
        ],
        p.casing,
      ),
      road(
        'middle-casing',
        middle,
        10,
        [
          [10, 1.6],
          [18, 22],
        ],
        p.casing,
      ),
      road(
        'major-casing',
        major,
        6,
        [
          [6, 1.6],
          [18, 28],
        ],
        p.casing,
      ),
      road(
        'minor',
        minor,
        13,
        [
          [13, 0.8],
          [18, 11],
        ],
        p.roadMinor,
      ),
      road(
        'middle',
        middle,
        10,
        [
          [10, 0.8],
          [18, 18],
        ],
        p.road,
      ),
      road(
        'major',
        major,
        6,
        [
          [6, 0.9],
          [18, 24],
        ],
        p.road,
      ),
      {
        id: 'road-label',
        type: 'symbol',
        ...src,
        'source-layer': 'transportation_name',
        minzoom: 15,
        // Street names only: ferry routes are not worth a label on a trip map.
        filter: ['!', ['in', ['get', 'class'], ['literal', ['ferry', 'rail', 'transit']]]],
        layout: {
          'symbol-placement': 'line',
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
        },
        paint: { 'text-color': p.labelMuted, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'water-label',
        type: 'symbol',
        ...src,
        'source-layer': 'water_name',
        minzoom: 9,
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 12 },
        paint: { 'text-color': p.waterLabel, 'text-halo-color': p.water, 'text-halo-width': 1 },
      },
      {
        id: 'place-small',
        type: 'symbol',
        ...src,
        'source-layer': 'place',
        minzoom: 11,
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['suburb', 'neighbourhood', 'quarter', 'island', 'islet', 'hamlet']],
        ],
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11.5,
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
        },
        paint: { 'text-color': p.labelMuted, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'place-town',
        type: 'symbol',
        ...src,
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['town', 'village']]],
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 14],
        },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
      },
      {
        id: 'place-city',
        type: 'symbol',
        ...src,
        'source-layer': 'place',
        maxzoom: 14,
        filter: ['==', ['get', 'class'], 'city'],
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6, 13, 12, 18],
        },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 2 },
      },
    ],
  };
}

/** Whether the themed element is in a dark mode, from its background's lightness. */
export function isDarkBackground(color: string): boolean {
  const hex = color.trim().match(/^#([0-9a-f]{6})$/i)?.[1];
  if (!hex) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
}
