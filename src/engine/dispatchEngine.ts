import { CRISIS_CATEGORIES, UNIT_TYPE_META } from '../data/seed';
import type {
  CrisisIncident,
  FieldUnit,
  UnitDispatchRecommendation
} from '../types/crisis';
import { distanceMeters } from './geo';
import { scoreRouteAgainstHazards } from './routingEngine';

export function rankUnitsForIncident(
  incident: CrisisIncident,
  units: FieldUnit[],
  allIncidents: CrisisIncident[]
): UnitDispatchRecommendation[] {
  const preferred = CRISIS_CATEGORIES[incident.category]?.preferredUnits ?? [];
  const available = units.filter((u) => u.status === 'available');

  const recommendations: UnitDispatchRecommendation[] = available.map((unit) => {
    const prefIdx = preferred.indexOf(unit.unitType);
    const capabilityMatch =
      prefIdx === 0 ? 100 : prefIdx === 1 ? 75 : prefIdx === 2 ? 55 : 30;

    const directDist = distanceMeters(
      { lat: unit.lat, lng: unit.lng },
      { lat: incident.lat, lng: incident.lng }
    );

    // Quick corridor hazard check along unit -> incident line (excluding the target incident itself)
    const otherIncidents = allIncidents.filter((i) => i.id !== incident.id);
    const evalLine = scoreRouteAgainstHazards(
      {
        id: 'dispatch-check',
        label: 'direct',
        source: 'fallback',
        coords: [
          { lat: unit.lat, lng: unit.lng },
          { lat: incident.lat, lng: incident.lng }
        ],
        distanceM: directDist * 1.2,
        baseDurationSec: Math.max(90, Math.round((directDist * 1.2) / 10))
      },
      otherIncidents
    );

    const etaSec = evalLine.riskAdjustedDurationSec;
    const distancePenalty = Math.min(45, (directDist / 1000) * 6.5);
    const hazardPenalty = Math.round(evalLine.riskScore * 0.25);
    const score = Math.max(
      1,
      Math.round(capabilityMatch * 0.55 + (45 - distancePenalty) - hazardPenalty)
    );

    const unitMeta = UNIT_TYPE_META[unit.unitType];
    const etaMin = Math.max(1, Math.round(etaSec / 60));
    const reason =
      prefIdx === 0
        ? `${unitMeta.short} birincil uzmanlık • ~${etaMin} dk`
        : `${unitMeta.short} destek birimi • ~${etaMin} dk`;

    return {
      unit,
      score,
      capabilityMatch,
      directDistanceM: Math.round(directDist),
      estimatedEtaSec: etaSec,
      reason
    };
  });

  return recommendations.sort((a, b) => b.score - a.score || a.estimatedEtaSec - b.estimatedEtaSec);
}
