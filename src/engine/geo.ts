import type { LatLng } from '../types/crisis';

const EARTH_RADIUS_M = 6371000;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function pointToSegmentDistanceMeters(p: LatLng, a: LatLng, b: LatLng): number {
  const refLatRad = (p.lat * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos(refLatRad);

  const ax = (a.lng - p.lng) * metersPerDegLng;
  const ay = (a.lat - p.lat) * metersPerDegLat;
  const bx = (b.lng - p.lng) * metersPerDegLng;
  const by = (b.lat - p.lat) * metersPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(ax, ay);
  }

  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(closestX, closestY);
}

export function minDistanceToPolylineMeters(point: LatLng, polyline: LatLng[]): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) return distanceMeters(point, polyline[0]);

  let min = Infinity;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const d = pointToSegmentDistanceMeters(point, polyline[i], polyline[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

export function computePolylineLengthMeters(polyline: LatLng[]): number {
  let total = 0;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    total += distanceMeters(polyline[i], polyline[i + 1]);
  }
  return total;
}

export function interpolateAlongRoute(polyline: LatLng[], progress: number): LatLng {
  if (polyline.length === 0) return { lat: 41.0369, lng: 28.999 };
  if (polyline.length === 1 || progress <= 0) return polyline[0];
  if (progress >= 1) return polyline[polyline.length - 1];

  const totalLen = computePolylineLengthMeters(polyline);
  if (totalLen === 0) return polyline[0];

  const targetDist = totalLen * progress;
  let walked = 0;

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const segLen = distanceMeters(polyline[i], polyline[i + 1]);
    if (walked + segLen >= targetDist && segLen > 0) {
      const ratio = (targetDist - walked) / segLen;
      return {
        lat: polyline[i].lat + (polyline[i + 1].lat - polyline[i].lat) * ratio,
        lng: polyline[i].lng + (polyline[i + 1].lng - polyline[i].lng) * ratio
      };
    }
    walked += segLen;
  }
  return polyline[polyline.length - 1];
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} dk`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h} sa ${rem} dk` : `${h} sa`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function timeAgo(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  return `${Math.floor(diffHour / 24)} gün önce`;
}
