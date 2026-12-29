import type { Map as MapLibreMap } from 'maplibre-gl';
import type { GeoPoint } from '@trip-organizer/shared';
import { loadMap } from '@/components/map/loadMap';
import type { MapSources } from '@/components/map/mapSources';
import { lightPalette, tripMapStyle } from '@/components/map/mapStyle';
import type { MapLine } from '@/components/map/TripMap';
import { mergeMarks, type MapMark } from './marks';

/**
 * Pictures of maps for paper (docs/plans/well-prepared.md, section 7): the
 * app's own map, drawn off screen, one picture after the other, sharp enough
 * to print. Always the light one, as paper is. The numbers go on top as text.
 */
export interface MapJob {
  id: string;
  stops: { n: number; geo: GeoPoint }[];
  lines: MapLine[];
}
export interface MapPicture {
  src: string;
  marks: MapMark[];
  /** Whom the streets come from: they ask to be named wherever the map is shown. */
  credits: string;
}
export interface MapPictureSize {
  /** On screen, in pixels: decides how large the map's names look. */
  width: number;
  height: number;
  /** How many times sharper the picture is than that. */
  ratio: number;
}

const settled = (map: MapLibreMap, ms: number) =>
  new Promise<void>((resolve) => {
    // A tile that never comes must not keep the book waiting.
    const timer = setTimeout(resolve, ms);
    void map.once('idle', () => {
      clearTimeout(timer);
      resolve();
    });
  });

const plainText = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';

/** Draws each job and hands it over as soon as it is ready. Resolves when done or stopped. */
export async function drawMaps(
  jobs: MapJob[],
  { width, height, ratio }: MapPictureSize,
  { sources, lineColour }: { sources: MapSources; lineColour: string },
  onPicture: (id: string, picture: MapPicture) => void,
  signal: AbortSignal,
): Promise<void> {
  const ml = await loadMap();
  if (signal.aborted || !jobs.length) return;
  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:${height}px;pointer-events:none`;
  document.body.append(container);
  const map = new ml.Map({
    container,
    style: tripMapStyle({
      tilesUrl: sources.tiles,
      glyphsUrl: sources.glyphs,
      palette: lightPalette,
    }),
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
    pixelRatio: ratio,
    canvasContextAttributes: { preserveDrawingBuffer: true },
  });
  // A missing tile leaves a gap, never an unhandled error.
  map.on('error', () => undefined);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The map did not load.')), 20_000);
      void map.once('load', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    map.addSource('way', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const line = (id: string, paint: object, kind?: MapLine['kind']) =>
      map.addLayer({
        id,
        type: 'line',
        source: 'way',
        ...(kind ? { filter: ['==', ['get', 'kind'], kind] } : {}),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint,
      });
    line('way-edge', { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.95 }, 'route');
    line('way-route', { 'line-color': lineColour, 'line-width': 4 }, 'route');
    line(
      'way-transfer',
      { 'line-color': lineColour, 'line-width': 4, 'line-dasharray': [0.1, 2] },
      'transfer',
    );
    for (const job of jobs) {
      if (signal.aborted) return;
      const lines = job.lines.filter((l) => l.points.length > 1);
      (map.getSource('way') as unknown as { setData(d: unknown): void }).setData({
        type: 'FeatureCollection',
        features: lines.map((l) => ({
          type: 'Feature',
          properties: { kind: l.kind },
          geometry: { type: 'LineString', coordinates: l.points.map((p) => [p.lng, p.lat]) },
        })),
      });
      const bounds = new ml.LngLatBounds();
      for (const p of [...job.stops.map((s) => s.geo), ...lines.flatMap((l) => l.points)])
        bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, {
        animate: false,
        maxZoom: 14.5,
        padding: Math.round(Math.min(width, height) * 0.14),
      });
      map.triggerRepaint();
      await settled(map, 12_000);
      if (signal.aborted) return;
      const blob = await new Promise<Blob | null>((resolve) =>
        map.getCanvas().toBlob(resolve, 'image/jpeg', 0.92),
      );
      if (!blob || signal.aborted) continue;
      onPicture(job.id, {
        src: URL.createObjectURL(blob),
        marks: mergeMarks(
          job.stops.map((s) => ({ n: s.n, ...map.project([s.geo.lng, s.geo.lat]) })),
          { width, height },
        ),
        credits: plainText(
          (map.getSource('base') as { attribution?: string } | undefined)?.attribution ?? '',
        ),
      });
    }
  } finally {
    map.remove();
    container.remove();
  }
}
