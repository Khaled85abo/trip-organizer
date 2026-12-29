import type * as MapLibre from 'maplibre-gl';

/** Copied from the installed package (scripts/copy-maplibre-worker.mjs); its version makes a new address. */
export const MAP_WORKER = `/vendor/maplibre-gl-worker.mjs?v=${process.env.MAPLIBRE_VERSION}`;

let loading: Promise<typeof MapLibre> | null = null;

/**
 * MapLibre, only on pages that show a map. A page with one calls this when it
 * opens, before it has what goes on the map: the code is large, and so is its
 * worker, which would otherwise be asked for only once the code has started.
 */
export function loadMap(): Promise<typeof MapLibre> {
  loading ??= Promise.all([
    import('maplibre-gl'),
    // Into the browser's cache: MapLibre asks for it itself, and says so if it fails.
    fetch(MAP_WORKER)
      .then((res) => res.blob())
      .catch(() => null),
  ]).then(
    ([ml]) => {
      ml.setWorkerUrl(MAP_WORKER);
      return ml;
    },
    (err: unknown) => {
      loading = null;
      throw err;
    },
  );
  return loading;
}
