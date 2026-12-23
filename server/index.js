import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
// Optional API key for ESP8266 hardware authentication in production
const DEVICE_API_KEY = process.env.DEVICE_API_KEY || '';

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ============================================================================
// Stateless In-Memory Truck Telemetry State (ESP8266 Hardware Only)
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

/** @type {null | { lat: number, lng: number, heading: number, speedMps: number, updatedAt: number, source: 'esp8266' }} */
let currentTruck = null;
let lastHardwarePingAt = 0;
const HARDWARE_TIMEOUT_MS = 30_000;

/** @type {Set<import('express').Response>} */
const sseClients = new Set();

function broadcastTruckUpdate() {
  const payload = `data: ${JSON.stringify(currentTruck ?? { online: false })}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

setInterval(() => {
  if (currentTruck !== null && Date.now() - lastHardwarePingAt > HARDWARE_TIMEOUT_MS) {
    currentTruck = null;
    broadcastTruckUpdate();
  }
}, 5_000);

// ============================================================================
// ESP8266 GPS Ingestion Helper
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
  const hasPrev = currentTruck !== null;
  const movedMeters = hasPrev ? distanceMeters(currentTruck, nextCoord) : 0;
  const elapsedSec = hasPrev ? Math.max(0.5, (now - lastHardwarePingAt) / 1000) : 0;

  // Parse optional heading/course from ESP8266 TinyGPS++ (`course` or `heading`),
  // or auto-compute bearing if truck moved > 3 meters since previous ping.
  const rawHeading = src.heading ?? src.course;
  let parsedHeading =
    rawHeading !== undefined ? Number.parseFloat(String(rawHeading)) : Number.NaN;

  if (!Number.isFinite(parsedHeading) || parsedHeading < 0) {
    parsedHeading =
      hasPrev && movedMeters > 3
        ? bearingDeg(currentTruck, nextCoord)
        : (currentTruck?.heading ?? 0);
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
      hasPrev && elapsedSec > 0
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
    source: 'esp8266',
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
    online: currentTruck !== null,
    source: currentTruck ? 'esp8266' : null,
    connectedViewers: sseClients.size,
    lastHardwarePingAgoMs:
      lastHardwarePingAt > 0 ? Date.now() - lastHardwarePingAt : null,
  });
});

// Current truck snapshot (useful for debugging ESP8266 pings)
app.get('/api/truck/status', (_req, res) => {
  res.json(currentTruck ?? { online: false });
});

// Server-Sent Events (SSE) stream for real-time map updates
app.get('/api/truck/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify(currentTruck ?? { online: false })}\n\n`);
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
