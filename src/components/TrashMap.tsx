import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Coordinates, MapStyleType, TruckTelemetry, UserPosition } from '../types';
import { DEFAULT_CENTER } from '../services/truckStream';
import { calculateDistanceMeters } from '../utils/geo';
import truckMarkerStrokeUrl from '../assets/figma/truck-marker-stroke.svg';
import truckMarkerFillUrl from '../assets/figma/truck-marker-fill.svg';
import userDotUrl from '../assets/figma/user-dot.svg';

// Explicitly register the bundled Vite worker asset so MapLibre v6 can decode .pbf vector tiles in production
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface TrashMapProps {
  truck: TruckTelemetry | null;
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
      return 'https://tiles.openfreemap.org/styles/liberty';
    case 'minimal':
      return 'https://tiles.openfreemap.org/styles/positron';
    case 'satellite':
      return SATELLITE_STYLE;
  }
}

// The Figma truck arrow SVG naturally points at ~40.24° NE when unrotated (0deg).
const SVG_NATURAL_BEARING_OFFSET = 40.24;

// Web Mercator meters-per-pixel diameter for the user geofence ring
function computeRadiusPixels(
  lat: number,
  zoom: number,
  radiusMeters: number
): number {
  const metersPerPixel =
    (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return radiusMeters / Math.max(0.01, metersPerPixel);
}

function createTruckElement(headingDeg: number): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'relative w-[80px] h-[82px] flex flex-col items-center pointer-events-none';
  const rotation = (headingDeg - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
  el.innerHTML = `
    <div class="figma-truck-arrow-rotator relative w-[58px] h-[61px] flex items-center justify-center transition-transform duration-500 ease-out will-change-transform" style="transform: rotate(${rotation}deg);">
      <img class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-w-none block" src="${truckMarkerStrokeUrl}" alt="" draggable="false" />
      <img class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-w-none block" src="${truckMarkerFillUrl}" alt="" draggable="false" />
    </div>
    <div class="-mt-[5px] w-[70px] h-[18px] rounded-full bg-truck-badge text-white text-[13px] font-medium leading-none flex items-center justify-center shadow-[0_2px_4px_rgba(0,0,0,0.16)] z-[2]">รถเก็บขยะ</div>
  `;
  return el;
}

function createUserElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'relative w-[52px] h-[48px] flex flex-col items-center pointer-events-none';
  el.innerHTML = `
    <div class="figma-user-area-ring absolute left-[26px] top-[15px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7ca5c7]/24 border-2 border-dashed border-[#6ca5d6]/85 pointer-events-none"></div>
    <img class="absolute top-0 left-1/2 -translate-x-1/2 max-w-none block z-[1]" src="${userDotUrl}" alt="" draggable="false" />
    <div class="absolute top-[29px] left-1/2 -translate-x-1/2 w-[37px] h-[18px] rounded-full bg-user-badge text-white text-[13px] font-medium leading-none flex items-center justify-center shadow-[0_2px_4px_rgba(0,0,0,0.16)] z-[1]">คุณ</div>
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
  const userAreaElRef = useRef<HTMLElement | null>(null);
  const hasCenteredOnUserRef = useRef(false);
  const appliedStyleRef = useRef<MapStyleType>(mapStyle);

  // Smooth 60fps coordinate interpolation state for the truck marker
  const animFrameRef = useRef<number | null>(null);
  const currentTruckCoordRef = useRef<Coordinates | null>(
    truck ? { lat: truck.lat, lng: truck.lng } : null
  );

  const latestUserRef = useRef<UserPosition | null>(userPosition);
  const latestTruckRef = useRef<TruckTelemetry | null>(truck);
  const latestRadiusRef = useRef<number>(proximityRadiusMeters);
  latestUserRef.current = userPosition;
  latestTruckRef.current = truck;
  latestRadiusRef.current = proximityRadiusMeters;

  const updateUserAreaPixelSize = () => {
    const map = mapRef.current;
    const areaEl = userAreaElRef.current;
    const userPos = latestUserRef.current;
    if (!map || !areaEl || !userPos) return;

    const radiusPx = computeRadiusPixels(
      userPos.lat,
      map.getZoom(),
      latestRadiusRef.current
    );
    const diameterPx = Math.round(radiusPx * 2);
    areaEl.style.width = `${diameterPx}px`;
    areaEl.style.height = `${diameterPx}px`;
  };

  // Initialize WebGL MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = truck ?? userPosition ?? DEFAULT_CENTER;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getMapStyleSpec(mapStyle),
      center: [initialCenter.lng, initialCenter.lat],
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

    // Scale user geofence DOM ring smoothly during zoom so it stays in the exact same marker layer
    map.on('zoom', updateUserAreaPixelSize);

    mapRef.current = map;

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
        if (mapRef.current && currentTruckCoordRef.current) {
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
      map.off('zoom', updateUserAreaPixelSize);
      userMarkerRef.current?.remove();
      truckMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      truckMarkerRef.current = null;
      truckRotatorRef.current = null;
      userMarkerRef.current = null;
      userAreaElRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch WebGL style cleanly when user selects Default / Minimal / Satellite
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedStyleRef.current === mapStyle) return;
    appliedStyleRef.current = mapStyle;
    map.setStyle(getMapStyleSpec(mapStyle));
  }, [mapStyle]);

  // Render / update ESP8266 truck marker only when board telemetry is available
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (!truck) {
      if (truckMarkerRef.current) {
        truckMarkerRef.current.remove();
        truckMarkerRef.current = null;
        truckRotatorRef.current = null;
      }
      currentTruckCoordRef.current = null;
      return;
    }

    if (!truckMarkerRef.current) {
      const truckEl = createTruckElement(truck.heading);
      truckRotatorRef.current = truckEl.querySelector<HTMLElement>(
        '.figma-truck-arrow-rotator'
      );
      const marker = new maplibregl.Marker({
        element: truckEl,
        anchor: 'top-left',
        offset: [-40, -34],
      })
        .setLngLat([truck.lng, truck.lat])
        .addTo(map);
      marker.getElement().style.zIndex = '2';

      truckMarkerRef.current = marker;
      currentTruckCoordRef.current = { lat: truck.lat, lng: truck.lng };
      return;
    }

    const marker = truckMarkerRef.current;
    if (truckRotatorRef.current) {
      const rotation = (truck.heading - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
      truckRotatorRef.current.style.transform = `rotate(${rotation}deg)`;
    }

    const startCoord = currentTruckCoordRef.current;
    const jumpDistance = startCoord
      ? calculateDistanceMeters(startCoord, truck)
      : Infinity;

    if (!startCoord || jumpDistance > 250) {
      currentTruckCoordRef.current = { lat: truck.lat, lng: truck.lng };
      marker.setLngLat([truck.lng, truck.lat]);
      return;
    }

    const startLat = startCoord.lat;
    const startLng = startCoord.lng;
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

  // Render / update unified user marker + dashed geofence ring in the same DOM layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userPosition) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
        userAreaElRef.current = null;
      }
      return;
    }

    if (!userMarkerRef.current) {
      const userEl = createUserElement();
      userAreaElRef.current = userEl.querySelector<HTMLElement>(
        '.figma-user-area-ring'
      );
      userMarkerRef.current = new maplibregl.Marker({
        element: userEl,
        anchor: 'top-left',
        offset: [-26, -15],
      })
        .setLngLat([userPosition.lng, userPosition.lat])
        .addTo(map);
      userMarkerRef.current.getElement().style.zIndex = '1';
    } else {
      userMarkerRef.current.setLngLat([userPosition.lng, userPosition.lat]);
    }

    updateUserAreaPixelSize();

    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      if (latestTruckRef.current) {
        const bounds = new maplibregl.LngLatBounds(
          [userPosition.lng, userPosition.lat],
          [userPosition.lng, userPosition.lat]
        );
        bounds.extend([
          latestTruckRef.current.lng,
          latestTruckRef.current.lat,
        ]);
        map.fitBounds(bounds, {
          padding: { top: 100, bottom: 140, left: 60, right: 80 },
          maxZoom: 15,
          duration: 500,
        });
      } else {
        map.easeTo({
          center: [userPosition.lng, userPosition.lat],
          zoom: 15,
          duration: 500,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userPosition, proximityRadiusMeters]);

  return <div ref={containerRef} className="absolute inset-0 w-full h-full z-[1]" />;
}
