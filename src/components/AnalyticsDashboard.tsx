import {
  Activity,
  Navigation,
  RotateCcw,
  Shield,
  Truck,
  Users
} from 'lucide-react';
import {
  CRISIS_CATEGORIES,
  LIFECYCLE_META,
  SAFE_ZONES,
  UNIT_TYPE_META
} from '../data/seed';
import { timeAgo } from '../engine/geo';
import { computeTriageScore, isIncidentActive } from '../engine/triageEngine';
import type { AuditEvent, CrisisIncident, FieldUnit, SafeZone } from '../types/crisis';

interface AnalyticsDashboardProps {
  incidents: CrisisIncident[];
  units: FieldUnit[];
  auditLog: AuditEvent[];
  onRecallUnit: (unitId: string) => void;
  onRouteToSafeZone: (zone: SafeZone) => void;
}

export function AnalyticsDashboard({
  incidents,
  units,
  auditLog,
  onRecallUnit,
  onRouteToSafeZone
}: AnalyticsDashboardProps) {
  const active = incidents.filter((i) => isIncidentActive(i));
  const avgTriage = active.length
    ? Math.round(active.reduce((s, i) => s + computeTriageScore(i), 0) / active.length)
    : 0;
  const totalAffected = active.reduce((s, i) => s + (i.affectedCount || 0), 0);
  const availableUnits = units.filter((u) => u.status === 'available').length;
  const totalZoneCap = SAFE_ZONES.reduce((s, z) => s + z.capacity, 0);
  const totalZoneOcc = SAFE_ZONES.reduce((s, z) => s + z.occupancy, 0);

  const categoryCounts = Object.values(CRISIS_CATEGORIES).map((cat) => ({
    cat,
    count: active.filter((i) => i.category === cat.id).length
  }));
  const maxCatCount = Math.max(1, ...categoryCounts.map((c) => c.count));

  const lifecycleCounts = Object.entries(LIFECYCLE_META).map(([key, meta]) => ({
    key,
    meta,
    count: incidents.filter((i) => i.lifecycle === key).length
  }));

  return (
    <div className="analytics-page">
      {/* Top KPI Cards */}
      <div className="analytics-kpis">
        <div className="a-kpi-card">
          <div className="a-kpi-icon">
            <Activity size={18} />
          </div>
          <div>
            <span className="a-kpi-val">{avgTriage}/100</span>
            <span className="a-kpi-lbl">Ortalama Triyaj Önceliği</span>
          </div>
        </div>
        <div className="a-kpi-card">
          <div className="a-kpi-icon warn">
            <Users size={18} />
          </div>
          <div>
            <span className="a-kpi-val">{totalAffected}</span>
            <span className="a-kpi-lbl">Aktif Etkilenen Kişi</span>
          </div>
        </div>
        <div className="a-kpi-card">
          <div className="a-kpi-icon info">
            <Truck size={18} />
          </div>
          <div>
            <span className="a-kpi-val">
              {availableUnits} / {units.length}
            </span>
            <span className="a-kpi-lbl">Hazır Müdahale Ekibi</span>
          </div>
        </div>
        <div className="a-kpi-card">
          <div className="a-kpi-icon ok">
            <Shield size={18} />
          </div>
          <div>
            <span className="a-kpi-val">
              %{Math.round((totalZoneOcc / totalZoneCap) * 100)}
            </span>
            <span className="a-kpi-lbl">Toplanma Alanı Doluluğu</span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="analytics-grid">
        <section className="a-panel">
          <h3>Kriz Türü Dağılımı (Aktif)</h3>
          <div className="bar-chart">
            {categoryCounts.map(({ cat, count }) => (
              <div key={cat.id} className="bar-row">
                <span className="bar-label">{cat.shortLabel}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.round((count / maxCatCount) * 100)}%`,
                      background: cat.color
                    }}
                  />
                </div>
                <span className="bar-val">{count}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="a-panel">
          <h3>Müdahale Yaşam Döngüsü Hunisi</h3>
          <div className="funnel-grid">
            {lifecycleCounts.map(({ key, meta, count }) => (
              <div key={key} className="funnel-item" style={{ borderLeftColor: meta.color }}>
                <span className="funnel-count">{count}</span>
                <span className="funnel-label">{meta.label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Fleet + Safe Zones + Audit Log */}
      <div className="analytics-grid-3">
        <section className="a-panel">
          <h3>Saha Filo Durumu</h3>
          <div className="table-list">
            {units.map((u) => {
              const meta = UNIT_TYPE_META[u.unitType];
              const assigned = incidents.find((i) => i.id === u.assignedIncidentId);
              return (
                <div key={u.id} className="table-row">
                  <div>
                    <div className="row-title">
                      <span className="unit-dot" style={{ background: meta.color }} />
                      <strong>{u.callSign}</strong> — {u.name}
                    </div>
                    <div className="row-sub">
                      {u.capacityLabel} •{' '}
                      {assigned ? `Hedef: ${assigned.title}` : 'Üs noktasında hazır'}
                    </div>
                  </div>
                  <div className="row-right">
                    <span className={`status-tag st-${u.status}`}>
                      {u.status === 'available'
                        ? 'Hazır'
                        : u.status === 'en_route'
                          ? 'Yolda'
                          : 'Müdahalede'}
                    </span>
                    {u.status !== 'available' && (
                      <button
                        type="button"
                        className="icon-btn"
                        title="Üsse geri çağır"
                        onClick={() => onRecallUnit(u.id)}
                      >
                        <RotateCcw size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="a-panel">
          <h3>Güvenli Toplanma &amp; Lojistik Üsleri</h3>
          <div className="table-list">
            {SAFE_ZONES.map((z) => {
              const pct = Math.round((z.occupancy / z.capacity) * 100);
              return (
                <div key={z.id} className="table-row">
                  <div>
                    <div className="row-title">{z.name}</div>
                    <div className="row-sub">
                      {z.district} • {z.occupancy}/{z.capacity} kişi (%{pct})
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={() => onRouteToSafeZone(z)}
                    title="Bu toplanma alanına güvenli rota hesapla"
                  >
                    <Navigation size={13} /> Rota
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="a-panel">
          <h3>Komuta Denetim Kaydı (Audit Log)</h3>
          <div className="audit-list">
            {auditLog.slice(0, 15).map((ev) => (
              <div key={ev.id} className="audit-row">
                <span className={`audit-kind kind-${ev.kind}`}>{ev.kind.toUpperCase()}</span>
                <span className="audit-msg">{ev.message}</span>
                <span className="audit-time">{timeAgo(ev.timestamp)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
