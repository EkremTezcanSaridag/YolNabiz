import { CRISIS_CATEGORIES, SEVERITY_META } from '../data/seed';
import type {
  CrisisIncident,
  EvaluatedRoute,
  HazardImpactLevel,
  LatLng,
  RouteHazardHit
} from '../types/crisis';
import { distanceMeters, minDistanceToPolylineMeters } from './geo';
import { isIncidentActive } from './triageEngine';

export interface RawCandidateRoute {
  id: string;
  label: string;
  source: 'osrm' | 'fallback';
  coords: LatLng[];
  distanceM: number;
  baseDurationSec: number;
}

const BLOCKING_CATEGORIES = new Set(['collapse', 'road_blocked', 'fire_gas', 'flood_landslide']);

export function scoreRouteAgainstHazards(
  route: RawCandidateRoute,
  incidents: CrisisIncident[]
): EvaluatedRoute {
  const active = incidents.filter((i) => isIncidentActive(i));
  const hits: RouteHazardHit[] = [];
  let totalPenaltySec = 0;
  let totalRiskPoints = 0;
  let isBlocked = false;

  for (const inc of active) {
    const minDist = minDistanceToPolylineMeters({ lat: inc.lat, lng: inc.lng }, route.coords);
    const radius = inc.hazardRadiusM || CRISIS_CATEGORIES[inc.category].defaultRadiusM;
    const sevRank = SEVERITY_META[inc.severity]?.rank ?? 2;

    if (minDist > radius * 1.45) continue;

    let impact: HazardImpactLevel;
    let penaltySec: number;
    let riskPoints: number;

    if (minDist <= radius * 0.65 && BLOCKING_CATEGORIES.has(inc.category)) {
      impact = 'critical_block';
      penaltySec = 420 + sevRank * 200;
      riskPoints = 38 + sevRank * 10;
      if (inc.severity === 'high' || inc.category === 'collapse' || inc.category === 'road_blocked') {
        isBlocked = true;
      }
    } else if (minDist <= radius) {
      impact = 'exposure';
      penaltySec = 160 + sevRank * 90;
      riskPoints = 18 + sevRank * 6;
    } else {
      impact = 'near_miss';
      penaltySec = 50 + sevRank * 30;
      riskPoints = 7 + sevRank * 3;
    }

    totalPenaltySec += penaltySec;
    totalRiskPoints += riskPoints;
    hits.push({
      incidentId: inc.id,
      title: inc.title,
      category: inc.category,
      severity: inc.severity,
      minDistanceM: Math.round(minDist),
      hazardRadiusM: radius,
      impact,
      penaltySec,
      riskPoints
    });
  }

  hits.sort((a, b) => b.riskPoints - a.riskPoints);

  const riskScore = Math.min(100, Math.round(totalRiskPoints));
  const safetyScore = Math.max(0, 100 - riskScore);

  return {
    ...route,
    riskAdjustedDurationSec: Math.round(route.baseDurationSec + totalPenaltySec),
    riskScore,
    safetyScore,
    isBlocked,
    isRecommendedSafe: false,
    isFastestRaw: false,
    hits
  };
}

export function rankEvaluatedRoutes(routes: EvaluatedRoute[]): EvaluatedRoute[] {
  if (routes.length === 0) return [];

  const cloned = routes.map((r) => ({ ...r, isFastestRaw: false, isRecommendedSafe: false }));

  // Fastest raw (Google Maps style shortest base duration)
  let fastestIdx = 0;
  for (let i = 1; i < cloned.length; i += 1) {
    if (cloned[i].baseDurationSec < cloned[fastestIdx].baseDurationSec) {
      fastestIdx = i;
    }
  }
  cloned[fastestIdx].isFastestRaw = true;

  // Safest viable corridor: prefer unblocked, then lowest riskAdjustedDurationSec + riskScore
  let safeIdx = 0;
  const scoreForSafe = (r: EvaluatedRoute) =>
    (r.isBlocked ? 100000 : 0) + r.riskScore * 20 + r.riskAdjustedDurationSec;

  for (let i = 1; i < cloned.length; i += 1) {
    if (scoreForSafe(cloned[i]) < scoreForSafe(cloned[safeIdx])) {
      safeIdx = i;
    }
  }
  cloned[safeIdx].isRecommendedSafe = true;

  return cloned.sort((a, b) => {
    if (a.isRecommendedSafe !== b.isRecommendedSafe) return a.isRecommendedSafe ? -1 : 1;
    return a.riskScore - b.riskScore || a.riskAdjustedDurationSec - b.riskAdjustedDurationSec;
  });
}

function buildDetourWaypoints(start: LatLng, end: LatLng, hazard: LatLng, offsetMeters = 750): LatLng[] {
  const midLat = (start.lat + end.lat) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180);
  const dx = (end.lng - start.lng) * cosLat;
  const dy = end.lat - start.lat;
  const len = Math.hypot(dx, dy) || 1;
  // Orthogonal unit vector
  const nx = -dy / len;
  const ny = dx / len;
  const degOffsetLat = offsetMeters / 111320;
  const degOffsetLng = offsetMeters / (111320 * cosLat);

  return [
    { lat: hazard.lat + ny * degOffsetLat, lng: hazard.lng + nx * degOffsetLng },
    { lat: hazard.lat - ny * degOffsetLat, lng: hazard.lng - nx * degOffsetLng }
  ];
}

function buildSyntheticFallbackRoutes(
  start: LatLng,
  end: LatLng,
  incidents: CrisisIncident[]
): RawCandidateRoute[] {
  const directDist = distanceMeters(start, end);
  const directCoords: LatLng[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    directCoords.push({
      lat: start.lat + (end.lat - start.lat) * t,
      lng: start.lng + (end.lng - start.lng) * t
    });
  }

  const directRaw: RawCandidateRoute = {
    id: 'fallback-direct',
    label: 'Ana Arter (Doğrudan)',
    source: 'fallback',
    coords: directCoords,
    distanceM: Math.round(directDist * 1.18),
    baseDurationSec: Math.max(120, Math.round((directDist * 1.18) / 9.5))
  };

  const scoredDirect = scoreRouteAgainstHazards(directRaw, incidents);
  const anchorHazard = scoredDirect.hits[0]
    ? incidents.find((i) => i.id === scoredDirect.hits[0].incidentId)
    : null;

  const mid: LatLng = anchorHazard
    ? { lat: anchorHazard.lat, lng: anchorHazard.lng }
    : { lat: (start.lat + end.lat) / 2, lng: (start.lng + end.lng) / 2 };

  const [wpA, wpB] = buildDetourWaypoints(start, end, mid, 900);

  const makeArc = (wp: LatLng, id: string, label: string): RawCandidateRoute => {
    const coords: LatLng[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const omt = 1 - t;
      coords.push({
        lat: omt * omt * start.lat + 2 * omt * t * wp.lat + t * t * end.lat,
        lng: omt * omt * start.lng + 2 * omt * t * wp.lng + t * t * end.lng
      });
    }
    const dist = Math.round(directDist * 1.38);
    return {
      id,
      label,
      source: 'fallback',
      coords,
      distanceM: dist,
      baseDurationSec: Math.max(150, Math.round(dist / 9.0))
    };
  };

  return [
    directRaw,
    makeArc(wpA, 'fallback-detour-a', 'Kuzey/Doğu Kaçış Koridoru'),
    makeArc(wpB, 'fallback-detour-b', 'Güney/Batı Kaçış Koridoru')
  ];
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      coordinates: Array<[number, number]>;
    };
  }>;
}

async function queryOsrm(waypoints: LatLng[], alternatives: boolean, signal?: AbortSignal): Promise<RawCandidateRoute[]> {
  const coordStr = waypoints.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?alternatives=${alternatives ? '3' : 'false'}&overview=full&geometries=geojson&steps=false`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = (await res.json()) as OsrmRouteResponse;
    if (data.code !== 'Ok' || !Array.isArray(data.routes)) return [];
    return data.routes.map((r, idx) => ({
      id: `osrm-${Date.now()}-${idx}`,
      label: idx === 0 ? 'Standart En Hızlı Rota' : `Alternatif Yol ${idx + 1}`,
      source: 'osrm',
      coords: r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
      distanceM: Math.round(r.distance),
      baseDurationSec: Math.round(r.duration)
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSafeRoutes(
  start: LatLng,
  end: LatLng,
  incidents: CrisisIncident[],
  signal?: AbortSignal
): Promise<EvaluatedRoute[]> {
  let rawRoutes = await queryOsrm([start, end], true, signal);

  if (rawRoutes.length === 0) {
    rawRoutes = buildSyntheticFallbackRoutes(start, end, incidents);
  } else {
    // Check if the primary OSRM routes all hit a hazard; if so, actively compute a safe detour via waypoint!
    const prelimScored = rawRoutes.map((r) => scoreRouteAgainstHazards(r, incidents));
    const bestPrelim = prelimScored[0];
    if (bestPrelim && bestPrelim.hits.length > 0 && rawRoutes.length < 4) {
      const worstIncident = incidents.find((i) => i.id === bestPrelim.hits[0].incidentId);
      if (worstIncident) {
        const baseOffset = Math.max(1100, worstIncident.hazardRadiusM * 3.5);
        const [wpA, wpB] = buildDetourWaypoints(
          start,
          end,
          { lat: worstIncident.lat, lng: worstIncident.lng },
          baseOffset
        );
        const [detourA, detourB] = await Promise.all([
          queryOsrm([start, wpA, end], false, signal),
          queryOsrm([start, wpB, end], false, signal)
        ]);
        if (detourA[0]) {
          rawRoutes.push({
            ...detourA[0],
            id: `osrm-safe-a-${Date.now()}`,
            label: 'Tehlike Kaçış Koridoru A'
          });
        }
        if (detourB[0]) {
          rawRoutes.push({
            ...detourB[0],
            id: `osrm-safe-b-${Date.now()}`,
            label: 'Tehlike Kaçış Koridoru B'
          });
        }
      }
    }
  }

  const evaluated = rawRoutes.map((r) => scoreRouteAgainstHazards(r, incidents));
  return rankEvaluatedRoutes(evaluated);
}
