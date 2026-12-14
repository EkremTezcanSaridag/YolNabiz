import { AlertOctagon, MapPin, Navigation, ShieldCheck, Zap } from 'lucide-react';
import { CRISIS_CATEGORIES, SAFE_ZONES } from '../data/seed';
import { formatDistance, formatDuration } from '../engine/geo';
import { isIncidentActive } from '../engine/triageEngine';
import type { CrisisIncident, EvaluatedRoute, LatLng } from '../types/crisis';

export interface RouteEndpoint {
  label: string;
  coord: LatLng;
}

const ORIGIN_PRESETS: RouteEndpoint[] = [
  { label: 'Mecidiyeköy / Şişli Merkez', coord: { lat: 41.0662, lng: 28.9922 } },
  { label: 'Eminönü / Fatih', coord: { lat: 41.0176, lng: 28.9704 } },
  { label: 'Kadıköy İskele', coord: { lat: 40.9904, lng: 29.0235 } },
  { label: 'Beşiktaş Meydan', coord: { lat: 41.0422, lng: 29.0067 } },
  { label: 'Levent Metro', coord: { lat: 41.0782, lng: 29.0114 } }
];

interface RouteRiskPanelProps {
  incidents: CrisisIncident[];
  origin: RouteEndpoint;
  destination: RouteEndpoint;
  onOriginChange: (ep: RouteEndpoint) => void;
  onDestinationChange: (ep: RouteEndpoint) => void;
  onPickOriginOnMap: () => void;
  onPickDestOnMap: () => void;
  onAnalyzeRoutes: () => void;
  analyzing: boolean;
  routes: EvaluatedRoute[];
  selectedRouteId: string | null;
  onSelectRoute: (id: string) => void;
}

export function RouteRiskPanel({
  incidents,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  onPickOriginOnMap,
  onPickDestOnMap,
  onAnalyzeRoutes,
  analyzing,
  routes,
  selectedRouteId,
  onSelectRoute
}: RouteRiskPanelProps) {
  const activeIncidents = incidents.filter((i) => isIncidentActive(i));
  const fastest = routes.find((r) => r.isFastestRaw);
  const safe = routes.find((r) => r.isRecommendedSafe);

  const destinationPresets: RouteEndpoint[] = [
    ...SAFE_ZONES.map((z) => ({
      label: `🛡️ ${z.name}`,
      coord: { lat: z.lat, lng: z.lng }
    })),
    ...activeIncidents.map((inc) => ({
      label: `🚨 ${inc.title}`,
      coord: { lat: inc.lat, lng: inc.lng }
    }))
  ];

  return (
    <aside className="route-sidebar" aria-label="Risk-skorlu rota analizi">
      <div className="route-panel-head">
        <h2>Risk-Skorlu Rota Motoru</h2>
        <p>
          Standart haritalar sadece en kısa yolu seçer. CrisisOps tüm aktif tehlike çemberlerini
          hesaplayıp <strong>en güvenli tahliye ve müdahale koridorunu</strong> bulur.
        </p>
      </div>

      {/* Origin & Destination Pickers */}
      <div className="route-form-box">
        <div className="route-field">
          <div className="route-field-top">
            <label>Başlangıç Noktası (A)</label>
            <button type="button" className="link-btn" onClick={onPickOriginOnMap}>
              <MapPin size={12} /> Haritadan Seç
            </button>
          </div>
          <select
            value=""
            onChange={(e) => {
              const found = ORIGIN_PRESETS.find((p) => p.label === e.target.value);
              if (found) onOriginChange(found);
            }}
          >
            <option value="">{origin.label}</option>
            {ORIGIN_PRESETS.map((p) => (
              <option key={p.label} value={p.label}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="route-field">
          <div className="route-field-top">
            <label>Varış / Güvenli Alan / Kriz (B)</label>
            <button type="button" className="link-btn" onClick={onPickDestOnMap}>
              <MapPin size={12} /> Haritadan Seç
            </button>
          </div>
          <select
            value=""
            onChange={(e) => {
              const found = destinationPresets.find((p) => p.label === e.target.value);
              if (found) onDestinationChange(found);
            }}
          >
            <option value="">{destination.label}</option>
            {destinationPresets.map((p) => (
              <option key={p.label} value={p.label}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn-primary btn-full"
          onClick={onAnalyzeRoutes}
          disabled={analyzing}
        >
          <Navigation size={15} />
          <span>{analyzing ? 'Yol Geometrisi & Risk Analiz Ediliyor...' : 'Koridor Risklerini Hesapla'}</span>
        </button>
      </div>

      {/* Google Maps vs CrisisOps Trade-off Insight */}
      {routes.length >= 2 && fastest && safe && fastest.id !== safe.id && (
        <div className="tradeoff-callout">
          <ShieldCheck size={17} />
          <div>
            <strong>Google Maps vs CrisisOps Farkı</strong>
            <p>
              Standart en hızlı rota {formatDuration(fastest.baseDurationSec)} sürse de{' '}
              <strong>{fastest.hits.length} tehlike bölgesiyle</strong> çakışıyor (Risk:{' '}
              {fastest.riskScore}/100). Önerilen koridor riski{' '}
              <strong>%{Math.max(0, fastest.riskScore - safe.riskScore)}</strong> düşürüyor.
            </p>
          </div>
        </div>
      )}

      {/* Evaluated Routes List */}
      <div className="route-results-list">
        {routes.length === 0 ? (
          <div className="empty-box">
            A ve B noktalarını seçip <strong>Koridor Risklerini Hesapla</strong> butonuna basın.
          </div>
        ) : (
          routes.map((route) => {
            const isSelected = selectedRouteId === route.id;
            return (
              <article
                key={route.id}
                className={`route-card ${isSelected ? 'selected' : ''} ${
                  route.isRecommendedSafe ? 'safe-card' : route.isBlocked ? 'blocked-card' : ''
                }`}
                onClick={() => onSelectRoute(route.id)}
              >
                <div className="route-card-badges">
                  {route.isRecommendedSafe && (
                    <span className="r-badge r-safe">
                      <ShieldCheck size={12} /> Önerilen Güvenli
                    </span>
                  )}
                  {route.isFastestRaw && (
                    <span className="r-badge r-fast">
                      <Zap size={12} /> Ham En Hızlı
                    </span>
                  )}
                  {route.isBlocked && (
                    <span className="r-badge r-blocked">
                      <AlertOctagon size={12} /> Koridor Kapalı
                    </span>
                  )}
                </div>

                <div className="route-card-head">
                  <h3>{route.label}</h3>
                  <span
                    className={`safety-pill ${
                      route.safetyScore >= 75
                        ? 'safety-ok'
                        : route.safetyScore >= 45
                          ? 'safety-warn'
                          : 'safety-bad'
                    }`}
                  >
                    Güvenlik: {route.safetyScore}/100
                  </span>
                </div>

                <div className="route-metrics-grid">
                  <div>
                    <span>Mesafe</span>
                    <strong>{formatDistance(route.distanceM)}</strong>
                  </div>
                  <div>
                    <span>Normal Süre</span>
                    <strong>{formatDuration(route.baseDurationSec)}</strong>
                  </div>
                  <div>
                    <span>Risk Cezalı ETA</span>
                    <strong>{formatDuration(route.riskAdjustedDurationSec)}</strong>
                  </div>
                </div>

                {route.hits.length === 0 ? (
                  <p className="route-clear-msg">✓ Aktif tehlike çemberiyle kesişim yok.</p>
                ) : (
                  <ul className="route-hits-list">
                    {route.hits.map((hit) => {
                      const cat = CRISIS_CATEGORIES[hit.category];
                      return (
                        <li key={hit.incidentId}>
                          <span className="dot" style={{ background: cat.color }} />
                          <span>
                            <strong>{hit.title}</strong> ({hit.minDistanceM}m mesafe •{' '}
                            {hit.impact === 'critical_block'
                              ? 'Kritik Engel'
                              : hit.impact === 'exposure'
                                ? 'Tehlike İçi'
                                : 'Yakın Geçiş'}
                            )
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
