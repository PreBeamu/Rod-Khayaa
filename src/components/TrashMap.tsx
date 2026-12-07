import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

// Explicitly register the bundled Vite worker asset so MapLibre v6 can decode .pbf vector tiles in production
maplibregl.setWorkerUrl(maplibreWorkerUrl);
import type { Coordinates, MapStyleType, TruckTelemetry, UserPosition } from '../types';
import truckMarkerStrokeUrl from '../assets/figma/truck-marker-stroke.svg';
import truckMarkerFillUrl from '../assets/figma/truck-marker-fill.svg';
import userDotUrl from '../assets/figma/user-dot.svg';

interface TrashMapProps {
  truck: TruckTelemetry;
  userPosition: UserPosition | null;
  proximityRadiusMeters: number;
  mapStyle: MapStyleType;
  onMapReady: (actions: MapActions) => void;
}

export interface MapActions {
  flyToUser: () => void;
  flyToTruck: () => void;
}

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: '&copy; Esri',
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

function getMapStyleSpec(style: MapStyleType): string | StyleSpecification {
  switch (style) {
    case 'street':
      // High-DPI WebGL vector street map with crisp native Retina Thai labels
      return 'https://tiles.openfreemap.org/styles/liberty';
    case 'minimal':
      // Less-detail minimalist WebGL vector map without POI clutter
      return 'https://tiles.openfreemap.org/styles/positron';
    case 'satellite':
      return SATELLITE_STYLE;
  }
}

const GEOFENCE_SOURCE_ID = 'user-geofence-source';
const GEOFENCE_FILL_LAYER_ID = 'user-geofence-fill';
const GEOFENCE_LINE_LAYER_ID = 'user-geofence-line';

// The Figma truck arrow SVG naturally points at ~40.24° NE when unrotated (0deg).
const SVG_NATURAL_BEARING_OFFSET = 40.24;

/**
 * Generates a meter-accurate GeoJSON Polygon circle around `center` for 60fps WebGL rendering.
 */
function buildGeofenceGeoJson(
  center: Coordinates | null,
  radiusMeters: number,
  steps = 72
): GeoJSON.FeatureCollection {
  if (!center) {
    return { type: 'FeatureCollection', features: [] };
  }

  const earthRadius = 6371000;
  const latRad = (center.lat * Math.PI) / 180;
  const lngRad = (center.lng * Math.PI) / 180;
  const angularDist = radiusMeters / earthRadius;

  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (i * 2 * Math.PI) / steps;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(angularDist) +
        Math.cos(latRad) * Math.sin(angularDist) * Math.cos(bearing)
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDist) * Math.cos(latRad),
        Math.cos(angularDist) - Math.sin(latRad) * Math.sin(pLat)
      );
    ring.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      },
    ],
  };
}

function ensureGeofenceLayers(
  map: maplibregl.Map,
  userPos: UserPosition | null,
  radiusMeters: number
) {
  if (!map.isStyleLoaded()) return;

  const data = buildGeofenceGeoJson(userPos, radiusMeters);
  const existingSource = map.getSource(GEOFENCE_SOURCE_ID) as
    | maplibregl.GeoJSONSource
    | undefined;

  if (existingSource) {
    existingSource.setData(data);
  } else {
    map.addSource(GEOFENCE_SOURCE_ID, {
      type: 'geojson',
      data,
    });
  }

  if (!map.getLayer(GEOFENCE_FILL_LAYER_ID)) {
    map.addLayer({
      id: GEOFENCE_FILL_LAYER_ID,
      type: 'fill',
      source: GEOFENCE_SOURCE_ID,
      paint: {
        'fill-color': '#7ca5c7',
        'fill-opacity': 0.24,
      },
    });
  }

  if (!map.getLayer(GEOFENCE_LINE_LAYER_ID)) {
    map.addLayer({
      id: GEOFENCE_LINE_LAYER_ID,
      type: 'line',
      source: GEOFENCE_SOURCE_ID,
      paint: {
        'line-color': '#6ca5d6',
        'line-width': 2,
        'line-opacity': 0.85,
        'line-dasharray': [3, 3],
      },
    });
  }
}

function createTruckElement(headingDeg: number): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'figma-truck-marker';
  const rotation = (headingDeg - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
  el.innerHTML = `
    <div class="figma-truck-arrow-rotator" style="transform: rotate(${rotation}deg);">
      <img class="figma-truck-stroke" src="${truckMarkerStrokeUrl}" alt="" draggable="false" />
      <img class="figma-truck-fill" src="${truckMarkerFillUrl}" alt="" draggable="false" />
    </div>
    <div class="figma-truck-pill">รถเก็บขยะ</div>
  `;
  return el;
}

function createUserElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'figma-user-marker';
  el.innerHTML = `
    <img class="figma-user-dot" src="${userDotUrl}" alt="" draggable="false" />
    <div class="figma-user-pill">คุณ</div>
  `;
  return el;
}

export function TrashMap({
  truck,
  userPosition,
  proximityRadiusMeters,
  mapStyle,
  onMapReady,
}: TrashMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const truckMarkerRef = useRef<maplibregl.Marker | null>(null);
  const truckRotatorRef = useRef<HTMLElement | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasCenteredOnUserRef = useRef(false);
  const appliedStyleRef = useRef<MapStyleType>(mapStyle);

  // Smooth 60fps coordinate interpolation state for the truck marker
  const animFrameRef = useRef<number | null>(null);
  const currentTruckCoordRef = useRef<Coordinates>({
    lat: truck.lat,
    lng: truck.lng,
  });

  const latestUserRef = useRef<UserPosition | null>(userPosition);
  const latestTruckRef = useRef<TruckTelemetry>(truck);
  const latestRadiusRef = useRef<number>(proximityRadiusMeters);
  latestUserRef.current = userPosition;
  latestTruckRef.current = truck;
  latestRadiusRef.current = proximityRadiusMeters;

  // Initialize WebGL MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getMapStyleSpec(mapStyle),
      center: [truck.lng, truck.lat],
      zoom: 14.5,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });

    // Keep map North-up on mobile pinch-zoom
    map.touchZoomRotate.disableRotation();

    // Info (i) attribution button: top-right on wide screens, top-left on mobile
    const wideQuery = window.matchMedia('(min-width: 768px)');
    let attribControl: maplibregl.AttributionControl | null = null;
    const placeAttribution = () => {
      if (attribControl) map.removeControl(attribControl);
      attribControl = new maplibregl.AttributionControl({ compact: true });
      map.addControl(attribControl, wideQuery.matches ? 'top-right' : 'top-left');
    };
    placeAttribution();
    wideQuery.addEventListener('change', placeAttribution);

    const truckEl = createTruckElement(truck.heading);
    truckRotatorRef.current = truckEl.querySelector<HTMLElement>(
      '.figma-truck-arrow-rotator'
    );

    const truckMarker = new maplibregl.Marker({
      element: truckEl,
      anchor: 'top-left',
      offset: [-40, -34],
    })
      .setLngLat([truck.lng, truck.lat])
      .addTo(map);

    const syncLayers = () => {
      ensureGeofenceLayers(
        map,
        latestUserRef.current,
        latestRadiusRef.current
      );
    };

    map.on('load', syncLayers);
    map.on('style.load', syncLayers);

    mapRef.current = map;
    truckMarkerRef.current = truckMarker;

    onMapReady({
      flyToUser: () => {
        if (latestUserRef.current && mapRef.current) {
          mapRef.current.easeTo({
            center: [latestUserRef.current.lng, latestUserRef.current.lat],
            zoom: Math.max(mapRef.current.getZoom(), 14.5),
            duration: 380,
          });
        }
      },
      flyToTruck: () => {
        if (mapRef.current) {
          mapRef.current.easeTo({
            center: [
              currentTruckCoordRef.current.lng,
              currentTruckCoordRef.current.lat,
            ],
            zoom: Math.max(mapRef.current.getZoom(), 14.5),
            duration: 380,
          });
        }
      },
    });

    return () => {
      if (animFrameRef.current !== null) {
        window.cancelAnimationFrame(animFrameRef.current);
      }
      wideQuery.removeEventListener('change', placeAttribution);
      userMarkerRef.current?.remove();
      truckMarker.remove();
      map.remove();
      mapRef.current = null;
      truckMarkerRef.current = null;
      userMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch WebGL style cleanly when user selects Default / Less Detail / Satellite
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedStyleRef.current === mapStyle) return;
    appliedStyleRef.current = mapStyle;
    map.setStyle(getMapStyleSpec(mapStyle));
  }, [mapStyle]);

  // Smoothly interpolate truck position at 60fps & rotate arrow
  useEffect(() => {
    const marker = truckMarkerRef.current;
    if (!marker) return;

    if (truckRotatorRef.current) {
      const rotation = (truck.heading - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
      truckRotatorRef.current.style.transform = `rotate(${rotation}deg)`;
    }

    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
    }

    const startLat = currentTruckCoordRef.current.lat;
    const startLng = currentTruckCoordRef.current.lng;
    const targetLat = truck.lat;
    const targetLng = truck.lng;
    const durationMs = 1350;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const lat = startLat + (targetLat - startLat) * t;
      const lng = startLng + (targetLng - startLng) * t;
      currentTruckCoordRef.current = { lat, lng };
      marker.setLngLat([lng, lat]);

      if (t < 1) {
        animFrameRef.current = window.requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };

    animFrameRef.current = window.requestAnimationFrame(step);
  }, [truck]);

  // Update user marker & WebGL GPU geofence circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    ensureGeofenceLayers(map, userPosition, proximityRadiusMeters);

    if (!userPosition) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }

    if (!userMarkerRef.current) {
      const userEl = createUserElement();
      userMarkerRef.current = new maplibregl.Marker({
        element: userEl,
        anchor: 'top-left',
        offset: [-26, -15],
      })
        .setLngLat([userPosition.lng, userPosition.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userPosition.lng, userPosition.lat]);
    }

    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      const bounds = new maplibregl.LngLatBounds(
        [userPosition.lng, userPosition.lat],
        [userPosition.lng, userPosition.lat]
      );
      bounds.extend([latestTruckRef.current.lng, latestTruckRef.current.lat]);
      map.fitBounds(bounds, {
        padding: { top: 100, bottom: 140, left: 60, right: 80 },
        maxZoom: 15,
        duration: 500,
      });
    }
  }, [userPosition, proximityRadiusMeters]);

  return <div ref={containerRef} className="trash-map-canvas" />;
}
