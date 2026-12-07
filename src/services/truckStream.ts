import type { Coordinates, TruckTelemetry } from '../types';
import { calculateBearing, calculateDistanceMeters } from '../utils/geo';

// Default center (Bangkok residential area) before user enables GPS
export const DEFAULT_CENTER: Coordinates = {
  lat: 13.7649,
  lng: 100.5383,
};

/**
 * Generates a realistic neighborhood collection loop around `anchor`
 * that approaches within ~180m of `anchor` (inside the proximity radius)
 * and then loops out to ~950m (outside the proximity radius), so both
 * "Coming" (กำลังมา) and "Opposite" (ไม่ได้กำลังมาทางคุณ) states occur naturally.
 */
function buildNeighborhoodWaypoints(anchor: Coordinates): Coordinates[] {
  // 0.001 deg lat ≈ 111m
  const offsets: Array<[number, number]> = [
    [0.0072, 0.0065],   // ~1.05 km NE
    [0.0052, 0.0045],   // ~750 m NE (heading SW toward user)
    [0.0034, 0.0028],   // ~480 m NE (enters 600m radius! Coming!)
    [0.0018, 0.0014],   // ~250 m NE (very close! Coming!)
    [0.0007, -0.0006],  // ~100 m NW (passing near house)
    [-0.0014, -0.0025], // ~310 m SW (now moving AWAY inside radius -> Opposite!)
    [-0.0038, -0.0048], // ~670 m SW (exits 600m radius)
    [-0.0065, -0.0032], // ~800 m SSW
    [-0.0055, 0.0025],  // ~660 m SSE
    [-0.0015, 0.0062],  // ~700 m E
    [0.0035, 0.0075],   // ~900 m ENE
  ];

  return offsets.map(([dLat, dLng]) => ({
    lat: anchor.lat + dLat,
    lng: anchor.lng + dLng,
  }));
}

export interface TruckStreamController {
  setSimulationAnchor: (coords: Coordinates) => void;
  unsubscribe: () => void;
}

/**
 * Subscribes to live trash truck telemetry:
 * 1. Tries Server-Sent Events (`/api/truck/stream`) when running with the Node/Docker relay server.
 * 2. Automatically falls back to a smooth client-side route simulator when hosted as a pure
 *    serverless static site or during standalone `vite` frontend development.
 */
export function subscribeToTruckTelemetry(
  onUpdate: (telemetry: TruckTelemetry) => void
): TruckStreamController {
  let active = true;
  let usingSse = false;
  let anchor: Coordinates = { ...DEFAULT_CENTER };
  let waypoints = buildNeighborhoodWaypoints(anchor);
  let segmentIndex = 1; // Start approaching the neighborhood
  let segmentProgress = 0; // 0..1 along current waypoint segment
  let simTimer: number | null = null;
  let eventSource: EventSource | null = null;

  const stepLocalSimulation = () => {
    if (!active || usingSse) return;

    const from = waypoints[segmentIndex % waypoints.length];
    const to = waypoints[(segmentIndex + 1) % waypoints.length];
    const segmentDist = Math.max(1, calculateDistanceMeters(from, to));

    // Move at ~9.5 m/s (~34 km/h) so movement is clearly visible in real time
    const speedMps = 9.5;
    const tickSeconds = 1.5;
    const progressStep = (speedMps * tickSeconds) / segmentDist;

    segmentProgress += progressStep;
    if (segmentProgress >= 1) {
      segmentProgress -= 1;
      segmentIndex = (segmentIndex + 1) % waypoints.length;
    }

    const currFrom = waypoints[segmentIndex % waypoints.length];
    const currTo = waypoints[(segmentIndex + 1) % waypoints.length];

    const lat = currFrom.lat + (currTo.lat - currFrom.lat) * segmentProgress;
    const lng = currFrom.lng + (currTo.lng - currFrom.lng) * segmentProgress;
    const heading = calculateBearing(currFrom, currTo);

    onUpdate({
      lat,
      lng,
      heading,
      speedMps: 5.5, // Realistic collection speed for ETA calculation (~20 km/h)
      updatedAt: Date.now(),
      source: 'simulation',
    });
  };

  const startLocalFallback = () => {
    if (!active || simTimer !== null) return;
    stepLocalSimulation();
    simTimer = window.setInterval(stepLocalSimulation, 1500);
  };

  // Try connecting to stateless SSE backend first
  if (typeof EventSource !== 'undefined') {
    try {
      eventSource = new EventSource('/api/truck/stream');

      const fallbackTimeout = window.setTimeout(() => {
        if (!usingSse) {
          startLocalFallback();
        }
      }, 1800);

      eventSource.onmessage = (event) => {
        if (!active) return;
        try {
          const data = JSON.parse(event.data) as TruckTelemetry;
          if (typeof data.lat === 'number' && typeof data.lng === 'number') {
            usingSse = true;
            window.clearTimeout(fallbackTimeout);
            if (simTimer !== null) {
              window.clearInterval(simTimer);
              simTimer = null;
            }
            onUpdate(data);
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      eventSource.onerror = () => {
        usingSse = false;
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        startLocalFallback();
      };
    } catch {
      startLocalFallback();
    }
  } else {
    startLocalFallback();
  }

  return {
    setSimulationAnchor(coords: Coordinates) {
      const distFromCurrentAnchor = calculateDistanceMeters(anchor, coords);
      if (distFromCurrentAnchor < 150) return;

      anchor = { ...coords };
      waypoints = buildNeighborhoodWaypoints(anchor);
      segmentIndex = 1;
      segmentProgress = 0;

      // Also notify the stateless backend simulator (if running and no real driver is active)
      fetch('/api/truck/anchor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coords),
      }).catch(() => {});

      if (!usingSse) {
        stepLocalSimulation();
      }
    },
    unsubscribe() {
      active = false;
      if (simTimer !== null) {
        window.clearInterval(simTimer);
      }
      if (eventSource) {
        eventSource.close();
      }
    },
  };
}
