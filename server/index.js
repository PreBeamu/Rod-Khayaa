import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
// Optional API key for ESP8266 hardware authentication in production (leave unset during testing)
const DEVICE_API_KEY = process.env.DEVICE_API_KEY || '';
// How long to hold live ESP8266 mode before falling back to testing simulation (30 seconds)
const HARDWARE_TIMEOUT_MS = 30_000;

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ============================================================================
// Stateless In-Memory Truck Telemetry State (Zero Database Required!)
// ============================================================================

const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

function distanceMeters(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function bearingDeg(from, to) {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function buildLoopWaypoints(anchor) {
  const offsets = [
    [0.0072, 0.0065],
    [0.0052, 0.0045],
    [0.0034, 0.0028],
    [0.0018, 0.0014],
    [0.0007, -0.0006],
    [-0.0014, -0.0025],
    [-0.0038, -0.0048],
    [-0.0065, -0.0032],
    [-0.0055, 0.0025],
    [-0.0015, 0.0062],
    [0.0035, 0.0075],
  ];
  return offsets.map(([dLat, dLng]) => ({
    lat: anchor.lat + dLat,
    lng: anchor.lng + dLng,
  }));
}

let simAnchor = { lat: 13.7649, lng: 100.5383 };
let waypoints = buildLoopWaypoints(simAnchor);
let segIdx = 1;
let segProgress = 0;
let lastHardwarePingAt = 0;

let currentTruck = {
  lat: waypoints[1].lat,
  lng: waypoints[1].lng,
  heading: 225,
  speedMps: 5.5,
  updatedAt: Date.now(),
  source: 'simulation',
};

/** @type {Set<import('express').Response>} */
const sseClients = new Set();

function broadcastTruckUpdate() {
  const payload = `data: ${JSON.stringify(currentTruck)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

// Background testing simulation tick whenever no ESP8266 GPS ping arrived within 30s
setInterval(() => {
  const isHardwareActive = Date.now() - lastHardwarePingAt < HARDWARE_TIMEOUT_MS;
  if (isHardwareActive) return;

  const from = waypoints[segIdx % waypoints.length];
  const to = waypoints[(segIdx + 1) % waypoints.length];
  const segDist = Math.max(1, distanceMeters(from, to));

  const simMoveSpeedMps = 9.5;
  const tickSec = 1.5;
  segProgress += (simMoveSpeedMps * tickSec) / segDist;

  if (segProgress >= 1) {
    segProgress -= 1;
    segIdx = (segIdx + 1) % waypoints.length;
  }

  const currFrom = waypoints[segIdx % waypoints.length];
  const currTo = waypoints[(segIdx + 1) % waypoints.length];

  currentTruck = {
    lat: currFrom.lat + (currTo.lat - currFrom.lat) * segProgress,
    lng: currFrom.lng + (currTo.lng - currFrom.lng) * segProgress,
    heading: bearingDeg(currFrom, currTo),
    speedMps: 5.5,
    updatedAt: Date.now(),
    source: 'simulation',
  };

  broadcastTruckUpdate();
}, 1500);

// ============================================================================
// ESP8266 & Live Telemetry Ingestion Helper
// ============================================================================

function handleIncomingGpsPing(req, res) {
  if (DEVICE_API_KEY) {
    const providedKey =
      req.get('x-api-key') || req.query.key || req.body?.apiKey || '';
    if (providedKey !== DEVICE_API_KEY) {
      return res.status(401).json({ error: 'Unauthorized device API key' });
    }
  }

  const src = { ...req.query, ...(req.body ?? {}) };
  const rawLat = src.lat ?? src.latitude;
  const rawLng = src.lng ?? src.lon ?? src.longitude;

  const lat = typeof rawLat === 'string' ? Number.parseFloat(rawLat) : rawLat;
  const lng = typeof rawLng === 'string' ? Number.parseFloat(rawLng) : rawLng;

  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return res.status(400).json({ error: 'Invalid GPS lat/lng coordinates' });
  }

  const now = Date.now();
  const nextCoord = { lat, lng };
  const wasHardwareActive = now - lastHardwarePingAt < HARDWARE_TIMEOUT_MS;
  const movedMeters = wasHardwareActive
    ? distanceMeters(currentTruck, nextCoord)
    : 0;
  const elapsedSec = wasHardwareActive
    ? Math.max(0.5, (now - lastHardwarePingAt) / 1000)
    : 0;

  // Parse optional heading/course from ESP8266 TinyGPS++ (`course` or `heading`),
  // or auto-compute bearing if truck moved > 3 meters since previous hardware ping.
  const rawHeading = src.heading ?? src.course;
  let parsedHeading =
    rawHeading !== undefined ? Number.parseFloat(String(rawHeading)) : Number.NaN;

  if (!Number.isFinite(parsedHeading) || parsedHeading < 0) {
    parsedHeading =
      wasHardwareActive && movedMeters > 3
        ? bearingDeg(currentTruck, nextCoord)
        : currentTruck.heading;
  }

  // Parse optional speed (`speedMps` or `speedKmh` from TinyGPS++ `gps.speed.kmph()`),
  // or derive from moved distance / elapsed time.
  let speedMps = Number.NaN;
  if (src.speedMps !== undefined) {
    speedMps = Number.parseFloat(String(src.speedMps));
  } else if (src.speedKmh !== undefined || src.speed !== undefined) {
    const kmh = Number.parseFloat(String(src.speedKmh ?? src.speed));
    if (Number.isFinite(kmh)) {
      speedMps = kmh / 3.6;
    }
  }
  if (!Number.isFinite(speedMps) || speedMps < 0) {
    speedMps =
      wasHardwareActive && elapsedSec > 0
        ? Math.min(25, movedMeters / elapsedSec)
        : 5.0;
  }

  lastHardwarePingAt = now;
  currentTruck = {
    lat,
    lng,
    heading: ((parsedHeading % 360) + 360) % 360,
    speedMps,
    updatedAt: now,
    source: src.device === 'driver-web' ? 'live' : 'esp8266',
  };

  broadcastTruckUpdate();
  return res.json({ ok: true, truck: currentTruck });
}

// ============================================================================
// API Endpoints
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    source: currentTruck.source,
    connectedViewers: sseClients.size,
    lastHardwarePingAgoMs:
      lastHardwarePingAt > 0 ? Date.now() - lastHardwarePingAt : null,
  });
});

// Current truck snapshot (useful for debugging ESP8266 pings)
app.get('/api/truck/status', (_req, res) => {
  res.json(currentTruck);
});

// Server-Sent Events (SSE) stream for real-time map updates
app.get('/api/truck/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify(currentTruck)}\n\n`);
  sseClients.add(res);

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 20_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// ESP8266 GPS ingestion endpoints (supports both JSON POST and lightweight query-param GET)
app.post('/api/truck/location', handleIncomingGpsPing);
app.get('/api/truck/update', handleIncomingGpsPing);

// Moves the testing simulation route loop near the viewer's neighborhood when no ESP8266 is active
app.post('/api/truck/anchor', (req, res) => {
  const { lat, lng } = req.body ?? {};
  const isHardwareActive = Date.now() - lastHardwarePingAt < HARDWARE_TIMEOUT_MS;
  if (
    isHardwareActive ||
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return res.json({ ok: false, skipped: true });
  }

  if (distanceMeters(simAnchor, { lat, lng }) >= 150) {
    simAnchor = { lat, lng };
    waypoints = buildLoopWaypoints(simAnchor);
    segIdx = 1;
    segProgress = 0;
  }

  return res.json({ ok: true });
});

// ============================================================================
// Static PWA Hosting (Production / Docker)
// ============================================================================

app.use(
  express.static(DIST_DIR, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('.webmanifest')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Rod-Khayaa server running on http://0.0.0.0:${PORT}`);
});
