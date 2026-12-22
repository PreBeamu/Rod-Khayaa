import type { Coordinates, TruckTelemetry } from '../types';

// Default map center (Bangkok) used only when neither user GPS nor ESP8266 signal is available yet
export const DEFAULT_CENTER: Coordinates = {
  lat: 13.7649,
  lng: 100.5383,
};

export interface TruckStreamController {
  unsubscribe: () => void;
}

/**
 * Subscribes exclusively to live ESP8266 telemetry via Server-Sent Events (`/api/truck/stream`).
 * No client-side fake GPS simulation is used.
 */
export function subscribeToTruckTelemetry(
  onUpdate: (telemetry: TruckTelemetry | null) => void
): TruckStreamController {
  if (typeof EventSource === 'undefined') {
    onUpdate(null);
    return { unsubscribe: () => {} };
  }

  let active = true;
  const eventSource = new EventSource('/api/truck/stream');

  eventSource.onmessage = (event) => {
    if (!active) return;
    try {
      const data = JSON.parse(event.data) as
        | TruckTelemetry
        | { online?: boolean };
      if (
        'lat' in data &&
        typeof data.lat === 'number' &&
        typeof data.lng === 'number'
      ) {
        onUpdate(data);
      } else {
        onUpdate(null);
      }
    } catch {
      // Ignore malformed keepalive frames
    }
  };

  return {
    unsubscribe() {
      active = false;
      eventSource.close();
    },
  };
}
