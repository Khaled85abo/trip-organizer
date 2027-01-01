'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { FeatureCollection } from 'geojson';
import type { GeoPoint } from '@trip-organizer/shared';
import type * as MapLibre from 'maplibre-gl';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { cx } from '@/lib/cx';
import type { Bounds } from '@/lib/map/nearby';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { loadMap } from './loadMap';
import { useMapSources } from './mapSources';
import { darkPalette, isDarkBackground, lightPalette, tripMapStyle } from './mapStyle';

/**
 * The trip map (docs/04-features.md#trip-map-p3), after design/'s Map screen
 * ("Pastel Stockholm Travel App Mockup"): MapLibre over the app's own pastel
 * base map (./mapStyle), with markers that are ordinary React (the same glossy
 * bubbles as the Journey), rendered into MapLibre markers through portals so
 * they move with the map in the same frame. Lines (the day's route,
 * transfers) and accuracy halos are layers coloured from the trip's theme.
 */
export interface MapMarker {
  id: string;
  geo: GeoPoint;
  node: ReactNode;
  /** Higher sits on top: the selected stop over the others. */
  z?: number;
  anchor?: 'center' | 'bottom';
}

export interface MapLine {
  id: string;
  points: GeoPoint[];
  kind: 'route' | 'transfer';
}

export interface MapHalo {
  id: string;
  geo: GeoPoint;
  metres: number;
}

/** Where the camera goes; a new `key` moves it. */
export interface MapView {
  key: string;
  center?: GeoPoint;
  zoom?: number;
  /** Fit these instead of centring on one point. */
  fit?: GeoPoint[];
}

/** The part of the world in view, once the map has come to rest. */
export interface MapArea extends Bounds {
  zoom: number;
}

export interface MapPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface Api {
  map: MapLibreMap;
  ml: typeof MapLibre;
}

/** A colour from the theme, for the parts of the map drawn on a canvas. */
function themeColour(el: HTMLElement, name: string, fallback: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** A circle of `metres` around a point, as a polygon ring (accuracy halos). */
function circle(center: GeoPoint, metres: number, steps = 40): [number, number][] {
  const lat = (center.lat * Math.PI) / 180;
  const dLat = metres / 111_320;
  const dLng = metres / (111_320 * Math.max(Math.cos(lat), 0.01));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI;
    return [center.lng + dLng * Math.cos(a), center.lat + dLat * Math.sin(a)];
  });
}

const FALLBACK_CENTER: GeoPoint = { lat: 59.33, lng: 18.07 };

/** One marker: a MapLibre marker whose element React renders into. */
function MarkerHost({ api, marker }: { api: Api; marker: MapMarker }) {
  const [element] = useState(() => document.createElement('div'));
  const instance = useRef<Marker | null>(null);
  const { lat, lng } = marker.geo;
  useEffect(() => {
    const m = new api.ml.Marker({ element, anchor: marker.anchor ?? 'center' })
      .setLngLat([lng, lat])
      .addTo(api.map);
    m.getElement().style.setProperty('z-index', String(marker.z ?? 1));
    instance.current = m;
    return () => {
      m.remove();
      instance.current = null;
    };
    // Created once per map; position and stacking update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, element]);
  useEffect(() => {
    instance.current?.setLngLat([lng, lat]);
  }, [lat, lng]);
  useEffect(() => {
    instance.current?.getElement().style.setProperty('z-index', String(marker.z ?? 1));
  }, [marker.z]);
  return createPortal(marker.node, element);
}

export function TripMap({
  markers = [],
  lines = [],
  halos = [],
  view,
  padding,
  onPick,
  onArea,
  label,
  className,
  children,
}: {
  markers?: MapMarker[];
  lines?: MapLine[];
  halos?: MapHalo[];
  view: MapView;
  /** Space the map keeps clear for what floats over it (cards, tabs), in pixels. */
  padding?: MapPadding;
  /** Picker mode: a tap on the map chooses a point. */
  onPick?: (geo: GeoPoint) => void;
  /** Told what is in view, at first and after every move. */
  onArea?: (area: MapArea) => void;
  label: string;
  className?: string;
  /** Floating controls and cards, laid over the map. */
  children?: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<Api | null>(null);
  const [failed, setFailed] = useState(false);
  const reduced = useReducedMotionPreference();
  const onPickRef = useRef(onPick);
  const onAreaRef = useRef(onArea);
  const firstView = useRef(view);
  const firstPadding = useRef(padding);
  const firstSources = useRef(useMapSources());
  useEffect(() => {
    onPickRef.current = onPick;
    onAreaRef.current = onArea;
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let instance: MapLibreMap | null = null;
    void loadMap()
      .then((ml) => {
        if (cancelled || !container.current) return;
        const el = container.current;
        const dark = isDarkBackground(themeColour(el, '--color-background', '#ffffff'));
        const start = firstView.current;
        const center = start.center ?? start.fit?.[0] ?? FALLBACK_CENTER;
        instance = new ml.Map({
          container: el,
          style: tripMapStyle({
            tilesUrl: firstSources.current.tiles,
            glyphsUrl: firstSources.current.glyphs,
            palette: dark ? darkPalette : lightPalette,
          }),
          center: [center.lng, center.lat],
          zoom: start.zoom ?? (start.center || start.fit ? 13 : 4),
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          fadeDuration: reduced ? 0 : 300,
        });
        if (firstPadding.current) instance.setPadding(firstPadding.current);
        instance.touchZoomRotate.disableRotation();
        instance.on('load', () => {
          if (cancelled || !instance) return;
          // The credits stay one tap away (the ⓘ) instead of covering a phone's map.
          el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
          setApi({ map: instance, ml });
          tellArea();
        });
        const tellArea = () => {
          const box = instance?.getBounds();
          if (!box || !instance) return;
          onAreaRef.current?.({
            north: box.getNorth(),
            south: box.getSouth(),
            east: box.getEast(),
            west: box.getWest(),
            zoom: instance.getZoom(),
          });
        };
        instance.on('moveend', tellArea);
        instance.on('error', (e) => {
          // A missing tile is not a broken map; a style that never loads is.
          if (!instance?.isStyleLoaded() && (e.error as { status?: number } | undefined)?.status)
            setFailed(true);
        });
        instance.on('click', (e) => onPickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      instance?.remove();
    };
    // The map is created once; later changes go through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lines and halos: GeoJSON layers coloured from the theme.
  useEffect(() => {
    const el = container.current;
    if (!api || !el) return;
    const { map } = api;
    const primary = themeColour(el, '--color-primary', '#2F80ED');
    const accent = themeColour(el, '--color-accent', '#F59E0B');
    const dark = isDarkBackground(themeColour(el, '--color-background', '#ffffff'));
    const lineData: FeatureCollection = {
      type: 'FeatureCollection',
      features: lines
        .filter((l) => l.points.length > 1)
        .map((l) => ({
          type: 'Feature',
          properties: { kind: l.kind },
          geometry: { type: 'LineString', coordinates: l.points.map((p) => [p.lng, p.lat]) },
        })),
    };
    const haloData: FeatureCollection = {
      type: 'FeatureCollection',
      features: halos.map((h) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [circle(h.geo, Math.min(h.metres, 2000))] },
      })),
    };
    const set = (id: string, data: FeatureCollection) => {
      const source = map.getSource(id) as { setData?: (d: unknown) => void } | undefined;
      if (source?.setData) {
        source.setData(data);
        return false;
      }
      map.addSource(id, { type: 'geojson', data });
      return true;
    };
    if (set('trip-halos', haloData)) {
      map.addLayer({
        id: 'trip-halo',
        type: 'fill',
        source: 'trip-halos',
        paint: { 'fill-color': accent, 'fill-opacity': 0.16 },
      });
    }
    if (set('trip-lines', lineData)) {
      // A white edge under the route, as on the mock-up.
      map.addLayer({
        id: 'trip-route-edge',
        type: 'line',
        source: 'trip-lines',
        filter: ['==', ['get', 'kind'], 'route'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': dark ? darkPalette.land : '#ffffff',
          'line-width': 9,
          'line-opacity': 0.95,
        },
      });
      map.addLayer({
        id: 'trip-route',
        type: 'line',
        source: 'trip-lines',
        filter: ['==', ['get', 'kind'], 'route'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': primary, 'line-width': 5 },
      });
      // A transfer (boat, bus) is a dotted line of the same colour.
      map.addLayer({
        id: 'trip-transfer',
        type: 'line',
        source: 'trip-lines',
        filter: ['==', ['get', 'kind'], 'transfer'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': primary, 'line-width': 5, 'line-dasharray': [0.1, 2] },
      });
    }
  }, [api, lines, halos]);

  // Room for what floats over the map, so "centre" means the visible middle.
  const pad = padding ? `${padding.top},${padding.right},${padding.bottom},${padding.left}` : '';
  useEffect(() => {
    if (api && padding) api.map.setPadding(padding);
    // `pad` stands for the padding's values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, pad]);

  // The camera follows the view: a point (the next step), or everything of a day.
  useEffect(() => {
    if (!api) return;
    const { map, ml } = api;
    const { center, zoom, fit } = view;
    const duration = reduced ? 0 : 900;
    if (fit && fit.length > 1) {
      const bounds = new ml.LngLatBounds();
      for (const p of fit) bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, { maxZoom: 15, duration });
      return;
    }
    const target = center ?? fit?.[0];
    if (target)
      map.flyTo({
        center: [target.lng, target.lat],
        zoom: zoom ?? Math.max(map.getZoom(), 14),
        duration,
      });
    // Moves only when the view's key changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, view.key]);

  return (
    <div className={cx('relative overflow-hidden bg-surface-sunken', className)}>
      <div
        ref={container}
        role="region"
        aria-label={label}
        // MapLibre's own CSS makes the container `position: relative`, so it is sized, not inset.
        // Isolated: markers stack among themselves, never over the cards that float on the map.
        className={cx('isolate size-full', onPick && 'cursor-crosshair')}
      />
      {api ? markers.map((m) => <MarkerHost key={m.id} api={api} marker={m} />) : null}
      {children}
      {failed ? (
        <p className="absolute inset-x-3 top-16 rounded-card bg-surface-raised/90 p-3 text-sm text-text-muted shadow-card">
          {label}
        </p>
      ) : null}
    </div>
  );
}
