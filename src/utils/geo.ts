import type { Coordinates } from '../types';

const EARTH_RADIUS_METERS = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Calculates great-circle distance in meters between two GPS coordinates using Haversine formula.
 */
export function calculateDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));

  return EARTH_RADIUS_METERS * c;
}

/**
 * Calculates compass bearing in degrees (0° = North, 90° = East, 180° = South, 270° = West)
 * from point `from` to point `to`.
 */
export function calculateBearing(from: Coordinates, to: Coordinates): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Smallest angle difference (0° to 180°) between two compass headings.
 */
export function angleDifference(headingA: number, headingB: number): number {
  const diff = Math.abs(((headingA - headingB) % 360) + 360) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Determines whether the trash truck's current heading vector is generally pointed
 * toward the user's location (within an 85° forward cone).
 * Since trash truck routes aren't fixed in a database, this gives an honest directional hint.
 */
export function isTruckHeadingTowardUser(
  truck: Coordinates,
  truckHeadingDeg: number,
  user: Coordinates
): boolean {
  const bearingToUser = calculateBearing(truck, user);
  const diff = angleDifference(truckHeadingDeg, bearingToUser);
  return diff <= 85;
}

/**
 * Formats distance in Thai ("350 เมตร" or "2.8 กิโลเมตร").
 */
export function formatDistanceThai(meters: number): string {
  if (meters < 1000) {
    return `${Math.max(10, Math.round(meters / 10) * 10)} เมตร`;
  }
  const km = meters / 1000;
  return `${km.toFixed(1)} กิโลเมตร`;
}

/**
 * Estimates arrival duration in Thai ("4 นาที", "2 ชั่วโมง") assuming urban trash collection speed.
 */
export function formatEtaThai(meters: number, speedMps: number): string {
  // Fallback to ~16 km/h (4.5 m/s) urban trash truck speed if stationary/slow ping
  const effectiveSpeedMps = speedMps > 1.2 ? speedMps : 4.5;
  const seconds = meters / effectiveSpeedMps;
  const minutes = Math.round(seconds / 60);

  if (minutes <= 1) {
    return '1 นาที';
  }
  if (minutes < 60) {
    return `${minutes} นาที`;
  }
  const hours = Math.round(minutes / 60);
  return `${hours} ชั่วโมง`;
}
