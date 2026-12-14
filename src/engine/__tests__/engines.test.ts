import { describe, expect, it } from 'vitest';
import { createSeedIncidents, createSeedUnits } from '../../data/seed';
import { rankUnitsForIncident } from '../dispatchEngine';
import {
  distanceMeters,
  interpolateAlongRoute,
  pointToSegmentDistanceMeters
} from '../geo';
import { rankEvaluatedRoutes, scoreRouteAgainstHazards } from '../routingEngine';
import {
  analyzeCrisisText,
  computeBayesianConfidence,
  computeTriageScore,
  isIncidentConflicted
} from '../triageEngine';

describe('geo geometry primitives', () => {
  it('computes accurate segment-to-point distance in meters', () => {
    const a = { lat: 41.0365, lng: 28.9700 };
    const b = { lat: 41.0365, lng: 28.9860 };
    const onLine = { lat: 41.0365, lng: 28.9780 };
    const northOfLine = { lat: 41.0375, lng: 28.9780 };

    expect(pointToSegmentDistanceMeters(onLine, a, b)).toBeLessThan(1);
    const offset = pointToSegmentDistanceMeters(northOfLine, a, b);
    expect(offset).toBeGreaterThan(95);
    expect(offset).toBeLessThan(125);
  });

  it('interpolates unit progress along a polyline', () => {
    const line = [
      { lat: 41.0, lng: 29.0 },
      { lat: 41.01, lng: 29.0 }
    ];
    const mid = interpolateAlongRoute(line, 0.5);
    expect(mid.lat).toBeCloseTo(41.005, 4);
    expect(distanceMeters(line[0], line[1])).toBeGreaterThan(1000);
  });
});

describe('triage & Bayesian consensus engine', () => {
  it('scores critical collapse incidents higher than low shelter needs', () => {
    const seeds = createSeedIncidents();
    const collapse = seeds.find((i) => i.category === 'collapse')!;
    const shelter = seeds.find((i) => i.category === 'shelter_need')!;
    expect(computeTriageScore(collapse)).toBeGreaterThan(computeTriageScore(shelter));
  });

  it('detects conflicted reports when dispute ratio is high', () => {
    const seeds = createSeedIncidents();
    const conflicted = seeds.find((i) => i.id === 'cr-105')!;
    const verified = seeds.find((i) => i.id === 'cr-101')!;
    expect(isIncidentConflicted(conflicted)).toBe(true);
    expect(isIncidentConflicted(verified)).toBe(false);
    expect(computeBayesianConfidence(verified)).toBeGreaterThan(
      computeBayesianConfidence(conflicted)
    );
  });

  it('extracts category, severity, and people count from Turkish crisis text', () => {
    const parsed = analyzeCrisisText('Bina çöktü, 6 kişi enkaz altında mahsur olabilir!');
    expect(parsed).not.toBeNull();
    expect(parsed!.category).toBe('collapse');
    expect(parsed!.severity).toBe('high');
    expect(parsed!.affectedCount).toBe(6);
    expect(parsed!.tags).toContain('#MahsurRiski');
  });
});

describe('risk-scored routing engine', () => {
  it('penalizes routes passing through hazard zones and recommends the safe detour', () => {
    const incidents = createSeedIncidents();
    const collapse = incidents.find((i) => i.id === 'cr-101')!;

    // Route 1 cuts directly across cr-101 (41.0365, 28.9781)
    const directRisky = scoreRouteAgainstHazards(
      {
        id: 'r-fast',
        label: 'Hızlı Ama Tehlikeli',
        source: 'osrm',
        coords: [
          { lat: collapse.lat, lng: collapse.lng - 0.01 },
          { lat: collapse.lat, lng: collapse.lng + 0.01 }
        ],
        distanceM: 1600,
        baseDurationSec: 180
      },
      incidents
    );

    // Route 2 detours 1.2 km south away from cr-101
    const safeDetour = scoreRouteAgainstHazards(
      {
        id: 'r-safe',
        label: 'Güvenli Kaçış Koridoru',
        source: 'osrm',
        coords: [
          { lat: collapse.lat - 0.012, lng: collapse.lng - 0.01 },
          { lat: collapse.lat - 0.012, lng: collapse.lng + 0.01 }
        ],
        distanceM: 2300,
        baseDurationSec: 270
      },
      incidents
    );

    expect(directRisky.isBlocked).toBe(true);
    expect(directRisky.riskScore).toBeGreaterThan(safeDetour.riskScore);
    expect(safeDetour.safetyScore).toBeGreaterThan(directRisky.safetyScore);

    const ranked = rankEvaluatedRoutes([directRisky, safeDetour]);
    const recSafe = ranked.find((r) => r.isRecommendedSafe)!;
    const fastestRaw = ranked.find((r) => r.isFastestRaw)!;
    expect(recSafe.id).toBe('r-safe');
    expect(fastestRaw.id).toBe('r-fast');
  });
});

describe('dispatch ranking engine', () => {
  it('prioritizes capability-matched available units for medical vs collapse incidents', () => {
    const incidents = createSeedIncidents();
    const units = createSeedUnits();

    const medical = incidents.find((i) => i.category === 'medical')!;
    const rankedForMed = rankUnitsForIncident(medical, units, incidents);
    expect(rankedForMed[0].unit.unitType).toBe('medical');

    const collapse = incidents.find((i) => i.category === 'collapse')!;
    const rankedForCollapse = rankUnitsForIncident(collapse, units, incidents);
    expect(['afad', 'machinery']).toContain(rankedForCollapse[0].unit.unitType);
  });
});
