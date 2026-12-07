import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MapStyleType, TruckTelemetry, UserPosition } from '../types';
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

const TILE_CONFIGS: Record<
  MapStyleType,
  { url: string; attribution: string; maxZoom: number; maxNativeZoom: number }
> = {
  // Default: Full-detail OpenStreetMap street view
  street: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxNativeZoom: 19,
    maxZoom: 19,
  },
  // Less Detail: Clean minimal roads & blocks without POI/label clutter
  minimal: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxNativeZoom: 16,
    maxZoom: 19,
  },
  // Satellite: High-detail aerial view
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxNativeZoom: 18,
    maxZoom: 19,
  },
};

// The Figma truck arrow SVG naturally points at ~40.24° NE when unrotated (0deg).
// Subtracting 40.24 aligns 0° bearing with due North on the map.
const SVG_NATURAL_BEARING_OFFSET = 40.24;

function buildTruckMarkerHtml(headingDeg: number): string {
  const rotation = (headingDeg - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
  return `
    <div class="figma-truck-marker">
      <div class="figma-truck-arrow-rotator" style="transform: rotate(${rotation}deg);">
        <img class="figma-truck-stroke" src="${truckMarkerStrokeUrl}" alt="" draggable="false" />
        <img class="figma-truck-fill" src="${truckMarkerFillUrl}" alt="" draggable="false" />
      </div>
      <div class="figma-truck-pill">รถเก็บขยะ</div>
    </div>
  `;
}

function buildUserMarkerHtml(): string {
  return `
    <div class="figma-user-marker">
      <img class="figma-user-dot" src="${userDotUrl}" alt="" draggable="false" />
      <div class="figma-user-pill">คุณ</div>
    </div>
  `;
}

function smoothCenterMap(map: L.Map, lat: number, lng: number) {
  if (map.getZoom() >= 14) {
    // Pure GPU CSS translation — avoids zoom re-projection lag on the dashed user radius circle
    map.panTo([lat, lng], { animate: true, duration: 0.35, easeLinearity: 0.25 });
  } else {
    map.setView([lat, lng], 15, { animate: true, duration: 0.4 });
  }
}

export function TrashMap({
  truck,
  userPosition,
  proximityRadiusMeters,
  mapStyle,
  onMapReady,
}: TrashMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const truckMarkerRef = useRef<L.Marker | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userCircleRef = useRef<L.Circle | null>(null);
  const hasCenteredOnUserRef = useRef(false);

  const latestUserRef = useRef<UserPosition | null>(userPosition);
  const latestTruckRef = useRef<TruckTelemetry>(truck);
  latestUserRef.current = userPosition;
  latestTruckRef.current = truck;

  // Initialize Leaflet map once with hardware-accelerated Canvas renderer
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const canvasRenderer = L.canvas({ padding: 0.85 });
    canvasRendererRef.current = canvasRenderer;

    const map = L.map(containerRef.current, {
      center: [truck.lat, truck.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
      renderer: canvasRenderer,
    });

    map.attributionControl.setPrefix(false);

    const cfg = TILE_CONFIGS[mapStyle];
    const tileLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: cfg.maxZoom,
    }).addTo(map);

    const truckIcon = L.divIcon({
      className: 'custom-leaflet-div-icon truck-div-icon',
      html: buildTruckMarkerHtml(truck.heading),
      iconSize: [80, 82],
      iconAnchor: [40, 34],
    });

    const truckMarker = L.marker([truck.lat, truck.lng], {
      icon: truckIcon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 500,
    }).addTo(map);

    map.on('zoomstart', () => {
      containerRef.current?.classList.add('is-zooming');
    });
    map.on('zoomend', () => {
      containerRef.current?.classList.remove('is-zooming');
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    truckMarkerRef.current = truckMarker;

    onMapReady({
      flyToUser: () => {
        if (latestUserRef.current && mapRef.current) {
          smoothCenterMap(
            mapRef.current,
            latestUserRef.current.lat,
            latestUserRef.current.lng
          );
        }
      },
      flyToTruck: () => {
        if (mapRef.current) {
          smoothCenterMap(
            mapRef.current,
            latestTruckRef.current.lat,
            latestTruckRef.current.lng
          );
        }
      },
    });

    return () => {
      map.remove();
      mapRef.current = null;
      canvasRendererRef.current = null;
      tileLayerRef.current = null;
      truckMarkerRef.current = null;
      userMarkerRef.current = null;
      userCircleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch tile style without recreating map or markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const cfg = TILE_CONFIGS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxNativeZoom: cfg.maxNativeZoom,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
  }, [mapStyle]);

  // Dynamically update truck marker coordinates & arrow rotation without reloading map
  useEffect(() => {
    const marker = truckMarkerRef.current;
    if (!marker) return;

    marker.setLatLng([truck.lat, truck.lng]);

    const el = marker.getElement();
    const rotator = el?.querySelector<HTMLElement>('.figma-truck-arrow-rotator');
    if (rotator) {
      const rotation = (truck.heading - SVG_NATURAL_BEARING_OFFSET).toFixed(2);
      rotator.style.transform = `rotate(${rotation}deg)`;
    }
  }, [truck]);

  // Dynamically render / update user marker & Canvas-accelerated dashed proximity radius circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userPosition) {
      if (userMarkerRef.current) {
        map.removeLayer(userMarkerRef.current);
        userMarkerRef.current = null;
      }
      if (userCircleRef.current) {
        map.removeLayer(userCircleRef.current);
        userCircleRef.current = null;
      }
      return;
    }

    if (!userCircleRef.current) {
      userCircleRef.current = L.circle([userPosition.lat, userPosition.lng], {
        renderer: canvasRendererRef.current ?? undefined,
        radius: proximityRadiusMeters,
        color: '#6ca5d6',
        weight: 2,
        opacity: 0.78,
        dashArray: '8, 8',
        fillColor: '#7ca5c7',
        fillOpacity: 0.24,
        interactive: false,
      }).addTo(map);
    } else {
      userCircleRef.current.setLatLng([userPosition.lat, userPosition.lng]);
      userCircleRef.current.setRadius(proximityRadiusMeters);
    }

    if (!userMarkerRef.current) {
      const userIcon = L.divIcon({
        className: 'custom-leaflet-div-icon user-div-icon',
        html: buildUserMarkerHtml(),
        iconSize: [52, 48],
        iconAnchor: [26, 15],
      });
      userMarkerRef.current = L.marker([userPosition.lat, userPosition.lng], {
        icon: userIcon,
        interactive: false,
        keyboard: false,
        zIndexOffset: 400,
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng([userPosition.lat, userPosition.lng]);
    }

    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      const bounds = L.latLngBounds(
        [userPosition.lat, userPosition.lng],
        [latestTruckRef.current.lat, latestTruckRef.current.lng]
      );
      map.fitBounds(bounds.pad(0.35), { maxZoom: 15, animate: true, duration: 0.45 });
    }
  }, [userPosition, proximityRadiusMeters]);

  return (
    <div
      ref={containerRef}
      className={`trash-map-canvas map-style-${mapStyle}`}
    />
  );
}
