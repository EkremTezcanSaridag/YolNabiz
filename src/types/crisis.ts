export type CrisisCategory =
  | 'collapse'
  | 'road_blocked'
  | 'medical'
  | 'fire_gas'
  | 'shelter_need'
  | 'flood_landslide';

export type CrisisSeverity = 'low' | 'medium' | 'high';

export type CrisisLifecycle =
  | 'reported'
  | 'verified'
  | 'dispatched'
  | 'in_progress'
  | 'conflicted'
  | 'resolved';

export type UnitType = 'afad' | 'medical' | 'fire' | 'machinery' | 'logistics';

export type UnitStatus = 'available' | 'en_route' | 'on_scene';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface IncidentUpdate {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface CrisisIncident {
  id: string;
  category: CrisisCategory;
  severity: CrisisSeverity;
  lifecycle: CrisisLifecycle;
  title: string;
  description: string;
  road: string;
  reporter: string;
  lat: number;
  lng: number;
  hazardRadiusM: number;
  affectedCount: number;
  confirmations: number;
  disputeVotes: number;
  assignedUnitId?: string;
  tags: string[];
  createdAt: number;
  expiresAt: number;
  resolvedAt?: number;
  updates: IncidentUpdate[];
}

export interface FieldUnit {
  id: string;
  callSign: string;
  name: string;
  unitType: UnitType;
  status: UnitStatus;
  lat: number;
  lng: number;
  baseLat: number;
  baseLng: number;
  capacityLabel: string;
  assignedIncidentId?: string;
  routeCoords?: LatLng[];
  routeProgress?: number;
  etaSec?: number;
}

export interface SafeZone {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  capacity: number;
  occupancy: number;
  hasMedical: boolean;
  hasPower: boolean;
  hasWater: boolean;
}

export type HazardImpactLevel = 'critical_block' | 'exposure' | 'near_miss';

export interface RouteHazardHit {
  incidentId: string;
  title: string;
  category: CrisisCategory;
  severity: CrisisSeverity;
  minDistanceM: number;
  hazardRadiusM: number;
  impact: HazardImpactLevel;
  penaltySec: number;
  riskPoints: number;
}

export interface EvaluatedRoute {
  id: string;
  label: string;
  source: 'osrm' | 'fallback';
  coords: LatLng[];
  distanceM: number;
  baseDurationSec: number;
  riskAdjustedDurationSec: number;
  riskScore: number;
  safetyScore: number;
  isBlocked: boolean;
  isRecommendedSafe: boolean;
  isFastestRaw: boolean;
  hits: RouteHazardHit[];
}

export interface UnitDispatchRecommendation {
  unit: FieldUnit;
  score: number;
  capabilityMatch: number;
  directDistanceM: number;
  estimatedEtaSec: number;
  reason: string;
}

export interface AuditEvent {
  id: string;
  timestamp: number;
  kind: 'report' | 'dispatch' | 'verify' | 'conflict' | 'resolve' | 'route' | 'system';
  message: string;
}

export interface UserPrefs {
  theme: 'dark' | 'light';
  mapLayer: 'dark' | 'standard' | 'voyager';
  supabaseUrl?: string;
  supabaseKey?: string;
  geminiKey?: string;
}
