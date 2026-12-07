export interface Coordinates {
  lat: number;
  lng: number;
}

export interface TruckTelemetry extends Coordinates {
  heading: number; // Compass degrees: 0 = North, 90 = East, 180 = South, 270 = West
  speedMps: number; // Meters per second
  updatedAt: number;
  source: 'esp8266' | 'live' | 'simulation';
}

export interface UserPosition extends Coordinates {
  accuracy?: number;
  heading?: number | null;
}

export type MapStyleType = 'street' | 'minimal' | 'satellite';

export type GpsStatus = 'off' | 'requesting' | 'active' | 'denied';
