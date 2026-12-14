import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CRISIS_CATEGORIES, SAFE_ZONES, UNIT_TYPE_META } from '../data/seed';
import { computeTriageScore, isIncidentActive } from '../engine/triageEngine';
import type {
  CrisisIncident,
  EvaluatedRoute,
  FieldUnit,
  LatLng
} from '../types/crisis';
import type { RouteEndpoint } from './RouteRiskPanel';

const TILE_LAYERS = {
  dark: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap katkıda bulunanları'
  },
  voyager: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap katkıda bulunanları'
  },
  standard: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap katkıda bulunanları'
  }
};

export type PickTargetMode = 'none' | 'report' | 'route-origin' | 'route-dest';

interface CrisisMapProps {
  incidents: CrisisIncident[];
  units: FieldUnit[];
  selectedIncidentId: string | null;
  onSelectIncident: (inc: CrisisIncident) => void;
  mapLayer: 'dark' | 'standard' | 'voyager';
  onMapLayerChange: (layer: 'dark' | 'standard' | 'voyager') => void;
  pickMode: PickTargetMode;
  onCancelPick: () => void;
  onMapPick: (coord: LatLng) => void;
  flyToRequest: { coord: LatLng; zoom?: number; ts: number } | null;
  userLocation: LatLng | null;
  evaluatedRoutes: EvaluatedRoute[];
  selectedRouteId: string | null;
  onSelectRoute: (id: string) => void;
  routeOrigin: RouteEndpoint;
  routeDest: RouteEndpoint;
  showRouteEndpoints: boolean;
}

export function CrisisMap({
  incidents,
  units,
  selectedIncidentId,
  onSelectIncident,
  mapLayer,
  onMapLayerChange,
  pickMode,
  onCancelPick,
  onMapPick,
  flyToRequest,
  userLocation,
  evaluatedRoutes,
  selectedRouteId,
  onSelectRoute,
  routeOrigin,
  routeDest,
  showRouteEndpoints
}: CrisisMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const hazardLayerRef = useRef<L.LayerGroup | null>(null);
  const safeZoneLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const crisisLayerRef = useRef<L.LayerGroup | null>(null);
  const unitLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);

  const [showHazards, setShowHazards] = useState(true);
  const [showSafeZones, setShowSafeZones] = useState(true);
  const [showUnits, setShowUnits] = useState(true);

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onMapPickRef = useRef(onMapPick);
  onMapPickRef.current = onMapPick;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView([41.033, 29.0], 12);

    hazardLayerRef.current = L.layerGroup().addTo(map);
    safeZoneLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    crisisLayerRef.current = L.layerGroup().addTo(map);
    unitLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current !== 'none') {
        onMapPickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Tile layer updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const def = TILE_LAYERS[mapLayer] || TILE_LAYERS.dark;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(def.url, { maxZoom: 19, attribution: def.attr }).addTo(map);
  }, [mapLayer]);

  // Fly-to requests
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToRequest) return;
    map.flyTo([flyToRequest.coord.lat, flyToRequest.coord.lng], flyToRequest.zoom ?? 14, {
      duration: 0.65
    });
  }, [flyToRequest]);

  // User GPS marker
  useEffect(() => {
    const group = userLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!userLocation) return;
    L.circleMarker([userLocation.lat, userLocation.lng], {
      radius: 8,
      fillColor: '#3b82f6',
      color: '#ffffff',
      weight: 3,
      fillOpacity: 1
    })
      .bindTooltip('Konumunuz', { direction: 'top' })
      .addTo(group);
  }, [userLocation]);

  // Safe Assembly Zones
  useEffect(() => {
    const group = safeZoneLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showSafeZones) return;

    for (const z of SAFE_ZONES) {
      const icon = L.divIcon({
        className: '',
        html: `<div class="sz-marker" title="${z.name}"><span>ÜS</span></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      const pct = Math.round((z.occupancy / z.capacity) * 100);
      L.marker([z.lat, z.lng], { icon })
        .bindPopup(
          `<div class="map-mini-popup">
            <strong>🛡️ ${z.name}</strong><br/>
            <span>${z.district} • Doluluk %${pct} (${z.occupancy}/${z.capacity})</span><br/>
            <span>${z.hasMedical ? '✓ Medikal ' : ''}${z.hasWater ? '✓ Su ' : ''}${z.hasPower ? '✓ Jeneratör' : ''}</span>
          </div>`
        )
        .addTo(group);
    }
  }, [showSafeZones]);

  // Hazard Impact Radii + Crisis Markers
  useEffect(() => {
    const hazardGroup = hazardLayerRef.current;
    const crisisGroup = crisisLayerRef.current;
    if (!hazardGroup || !crisisGroup) return;

    hazardGroup.clearLayers();
    crisisGroup.clearLayers();

    const active = incidents.filter((i) => isIncidentActive(i));
    for (const inc of active) {
      const cat = CRISIS_CATEGORIES[inc.category];
      const triage = computeTriageScore(inc);
      const isSelected = inc.id === selectedIncidentId;

      if (showHazards) {
        L.circle([inc.lat, inc.lng], {
          radius: inc.hazardRadiusM,
          color: cat.color,
          fillColor: cat.color,
          fillOpacity: isSelected ? 0.22 : 0.12,
          weight: isSelected ? 2.2 : 1.2,
          dashArray: inc.category === 'road_blocked' ? '6 5' : undefined
        }).addTo(hazardGroup);
      }

      const icon = L.divIcon({
        className: '',
        html: `<div class="crisis-pin ${inc.severity === 'high' ? 'crit' : ''} ${
          isSelected ? 'selected' : ''
        }" style="--pin:${cat.color}"><span>${triage}</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });

      const marker = L.marker([inc.lat, inc.lng], { icon });
      marker.on('click', () => onSelectIncident(inc));
      marker.bindTooltip(`${inc.title} (Triyaj ${triage})`, { direction: 'top', offset: [0, -16] });
      marker.addTo(crisisGroup);
    }
  }, [incidents, selectedIncidentId, showHazards, onSelectIncident]);

  // Field Units + Live Dispatch Routes
  useEffect(() => {
    const unitGroup = unitLayerRef.current;
    if (!unitGroup) return;
    unitGroup.clearLayers();
    if (!showUnits) return;

    for (const u of units) {
      const meta = UNIT_TYPE_META[u.unitType];
      if (u.status === 'en_route' && u.routeCoords && u.routeCoords.length > 1) {
        L.polyline(
          u.routeCoords.map((p) => [p.lat, p.lng]),
          {
            color: '#38bdf8',
            weight: 3.5,
            opacity: 0.85,
            dashArray: '8 8'
          }
        ).addTo(unitGroup);
      }

      const icon = L.divIcon({
        className: '',
        html: `<div class="unit-badge ${u.status !== 'available' ? 'busy' : ''}" style="--ucolor:${meta.color}">${u.callSign}</div>`,
        iconSize: [68, 24],
        iconAnchor: [34, 12]
      });

      L.marker([u.lat, u.lng], { icon })
        .bindTooltip(`${u.name} (${u.status === 'available' ? 'Hazır' : u.status === 'en_route' ? 'Yolda' : 'Müdahalede'})`, {
          direction: 'top'
        })
        .addTo(unitGroup);
    }
  }, [units, showUnits]);

  // Route Risk Comparison Polylines + A/B Markers
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (showRouteEndpoints) {
      const mkPin = (label: string, bg: string, coord: LatLng) => {
        const icon = L.divIcon({
          className: '',
          html: `<div class="ab-pin" style="background:${bg}">${label}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        L.marker([coord.lat, coord.lng], { icon }).addTo(group);
      };
      mkPin('A', '#2563eb', routeOrigin.coord);
      mkPin('B', '#10b981', routeDest.coord);
    }

    // Draw non-selected routes first, selected route on top
    const ordered = [...evaluatedRoutes].sort((a, b) =>
      a.id === selectedRouteId ? 1 : b.id === selectedRouteId ? -1 : 0
    );

    for (const r of ordered) {
      const isSelected = r.id === selectedRouteId;
      const color = r.isRecommendedSafe
        ? '#10b981'
        : r.isBlocked
          ? '#ef4444'
          : '#f59e0b';

      const poly = L.polyline(
        r.coords.map((p) => [p.lat, p.lng]),
        {
          color,
          weight: isSelected ? 6.5 : 4,
          opacity: isSelected ? 0.95 : 0.6,
          dashArray: r.isBlocked ? '10 8' : undefined
        }
      );
      poly.on('click', () => onSelectRoute(r.id));
      poly.bindTooltip(
        `${r.label} • Güvenlik ${r.safetyScore}/100 (${r.hits.length} tehlike teması)`,
        { sticky: true }
      );
      poly.addTo(group);
    }
  }, [evaluatedRoutes, selectedRouteId, showRouteEndpoints, routeOrigin, routeDest, onSelectRoute]);

  const pickBannerMessage =
    pickMode === 'report'
      ? 'Haritada kriz noktasını tıklayın'
      : pickMode === 'route-origin'
        ? 'Rota Başlangıç (A) noktasını haritadan seçin'
        : pickMode === 'route-dest'
          ? 'Rota Varış (B) noktasını haritadan seçin'
          : '';

  return (
    <div
      className={`crisis-map-wrap ${pickMode !== 'none' ? 'pick-active' : ''} ${
        mapLayer === 'dark' ? 'dark-tiles' : mapLayer === 'voyager' ? 'muted-tiles' : ''
      }`}
    >
      <div ref={containerRef} className="leaflet-canvas" />

      {/* Map Layer Toolbar */}
      <div className="map-floating-bar">
        <button
          type="button"
          className={`map-pill-btn ${showHazards ? 'active' : ''}`}
          onClick={() => setShowHazards((v) => !v)}
        >
          Etki Çemberleri
        </button>
        <button
          type="button"
          className={`map-pill-btn ${showUnits ? 'active' : ''}`}
          onClick={() => setShowUnits((v) => !v)}
        >
          Saha Ekipleri
        </button>
        <button
          type="button"
          className={`map-pill-btn ${showSafeZones ? 'active' : ''}`}
          onClick={() => setShowSafeZones((v) => !v)}
        >
          Toplanma Üsleri
        </button>
        <select
          className="map-pill-select"
          value={mapLayer}
          onChange={(e) => onMapLayerChange(e.target.value as 'dark' | 'standard' | 'voyager')}
          aria-label="Harita katmanı"
        >
          <option value="dark">Katman: Komuta Gece</option>
          <option value="voyager">Katman: Modern</option>
          <option value="standard">Katman: Standart</option>
        </select>
      </div>

      {/* Map Legend */}
      <div className="map-legend">
        <span><i style={{ background: '#ef4444' }} /> Kritik / Kapalı</span>
        <span><i style={{ background: '#10b981' }} /> Güvenli Rota / Üs</span>
        <span><i style={{ background: '#38bdf8' }} /> Aktif Dispatch</span>
      </div>

      {pickMode !== 'none' && (
        <div className="pick-overlay-banner">
          <span>📍 {pickBannerMessage}</span>
          <button type="button" onClick={onCancelPick}>
            İptal
          </button>
        </div>
      )}
    </div>
  );
}
