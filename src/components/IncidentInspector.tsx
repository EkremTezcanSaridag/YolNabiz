import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquarePlus,
  Navigation,
  Radio,
  ShieldAlert,
  ThumbsUp,
  Truck,
  Users,
  X
} from 'lucide-react';
import { CRISIS_CATEGORIES, LIFECYCLE_META, UNIT_TYPE_META } from '../data/seed';
import { rankUnitsForIncident } from '../engine/dispatchEngine';
import { formatDistance, timeAgo } from '../engine/geo';
import {
  computeBayesianConfidence,
  computeTriageScore,
  getRemainingMinutes,
  isIncidentConflicted
} from '../engine/triageEngine';
import type { CrisisIncident, FieldUnit } from '../types/crisis';

interface IncidentInspectorProps {
  incident: CrisisIncident;
  allIncidents: CrisisIncident[];
  units: FieldUnit[];
  onClose: () => void;
  onConfirm: (id: string) => void;
  onDispute: (id: string) => void;
  onResolve: (id: string) => void;
  onDispatchUnit: (incidentId: string, unitId: string) => void;
  onAddComment: (incidentId: string, text: string) => void;
  onAnalyzeSafeRouteToIncident: (inc: CrisisIncident) => void;
}

export function IncidentInspector({
  incident,
  allIncidents,
  units,
  onClose,
  onConfirm,
  onDispute,
  onResolve,
  onDispatchUnit,
  onAddComment,
  onAnalyzeSafeRouteToIncident
}: IncidentInspectorProps) {
  const [commentText, setCommentText] = useState('');

  const cat = CRISIS_CATEGORIES[incident.category];
  const triage = computeTriageScore(incident);
  const confidence = computeBayesianConfidence(incident);
  const conflicted = incident.lifecycle === 'conflicted' || isIncidentConflicted(incident);
  const life = LIFECYCLE_META[conflicted ? 'conflicted' : incident.lifecycle];
  const assignedUnit = units.find((u) => u.id === incident.assignedUnitId);
  const recommendations = rankUnitsForIncident(incident, units, allIncidents).slice(0, 3);

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    onAddComment(incident.id, trimmed);
    setCommentText('');
  };

  return (
    <aside className="inspector-drawer" aria-label="Kriz komuta detayı">
      <div className="inspector-header">
        <div>
          <div className="inspector-badges">
            <span className="cat-pill" style={{ background: cat.softBg, color: cat.color }}>
              {cat.label}
            </span>
            <span className="life-pill" style={{ borderColor: life.color, color: life.color }}>
              {life.label}
            </span>
          </div>
          <h2>{incident.title}</h2>
          <p className="inspector-sub">
            {incident.road} • {incident.reporter} • {timeAgo(incident.createdAt)}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Detayı kapat">
          <X size={16} />
        </button>
      </div>

      {/* Triage & Telemetry Metrics */}
      <div className="inspector-metrics">
        <div className="metric-box">
          <span className="metric-val">{triage}/100</span>
          <span className="metric-lbl">Triyaj Skoru</span>
        </div>
        <div className="metric-box">
          <span className="metric-val">%{confidence}</span>
          <span className="metric-lbl">Bayesyen Güven</span>
        </div>
        <div className="metric-box">
          <span className="metric-val">{incident.hazardRadiusM} m</span>
          <span className="metric-lbl">Etki Çemberi</span>
        </div>
        <div className="metric-box">
          <span className="metric-val">
            <Users size={13} /> {incident.affectedCount}
          </span>
          <span className="metric-lbl">Etkilenen</span>
        </div>
      </div>

      <p className="inspector-desc">{incident.description}</p>

      {incident.tags.length > 0 && (
        <div className="tag-row">
          {incident.tags.map((t) => (
            <span key={t} className="tag-chip">
              {t}
            </span>
          ))}
          <span className="tag-chip">TTL: {getRemainingMinutes(incident)} dk</span>
        </div>
      )}

      {conflicted && (
        <div className="conflict-alert">
          <AlertTriangle size={16} />
          <div>
            <strong>Çelişkili Saha Raporları ({incident.confirmations} onay vs {incident.disputeVotes} itiraz)</strong>
            <p>Olayın kapandığı veya hafiflediği yönünde karşıt bildirimler var; ek doğrulama önerilir.</p>
          </div>
        </div>
      )}

      {/* Crowd Consensus & Lifecycle Controls */}
      <div className="inspector-actions">
        <button type="button" className="btn-outline-sm" onClick={() => onConfirm(incident.id)}>
          <ThumbsUp size={14} /> Doğrula ({incident.confirmations})
        </button>
        <button type="button" className="btn-outline-sm warn" onClick={() => onDispute(incident.id)}>
          <ShieldAlert size={14} /> Çelişki ({incident.disputeVotes})
        </button>
        <button type="button" className="btn-outline-sm ok" onClick={() => onResolve(incident.id)}>
          <CheckCircle2 size={14} /> Çözüldü
        </button>
      </div>

      <button
        type="button"
        className="btn-route-shortcut"
        onClick={() => onAnalyzeSafeRouteToIncident(incident)}
      >
        <Navigation size={14} />
        <span>Bu Kriz Noktasına Risk-Skorlu Güvenli Rota Bul</span>
      </button>

      {/* Dispatch Section */}
      <section className="dispatch-section">
        <div className="section-label">
          <Truck size={14} />
          <span>Saha Ekibi Yönlendirme (AI Dispatch)</span>
        </div>

        {assignedUnit ? (
          <div className="assigned-unit-card">
            <div className="assigned-head">
              <strong>
                <Radio size={14} className="spin-pulse" /> {assignedUnit.callSign} — {assignedUnit.name}
              </strong>
              <span className="unit-status-pill">
                {assignedUnit.status === 'on_scene' ? 'Olay Yerinde' : 'Yolda (Güvenli Koridor)'}
              </span>
            </div>
            <p className="assigned-meta">
              {assignedUnit.capacityLabel} •{' '}
              {assignedUnit.status === 'on_scene'
                ? 'Aktif müdahale sürüyor'
                : `İlerleme %${Math.round((assignedUnit.routeProgress ?? 0) * 100)} • Tahmini kalan ~${Math.max(1, Math.round((assignedUnit.etaSec ?? 120) / 60))} dk`}
            </p>
          </div>
        ) : recommendations.length === 0 ? (
          <div className="empty-box">Şu an tüm saha birimleri başka görevlerde.</div>
        ) : (
          <div className="dispatch-list">
            {recommendations.map((rec, idx) => {
              const uMeta = UNIT_TYPE_META[rec.unit.unitType];
              return (
                <div key={rec.unit.id} className="dispatch-item">
                  <div className="dispatch-info">
                    <div className="dispatch-title">
                      <span className="unit-dot" style={{ background: uMeta.color }} />
                      <strong>{rec.unit.callSign}</strong>
                      {idx === 0 && <span className="best-match-pill">En Uygun</span>}
                    </div>
                    <div className="dispatch-sub">
                      {rec.unit.name} • {formatDistance(rec.directDistanceM)}
                    </div>
                    <div className="dispatch-reason">{rec.reason} • Uyum: %{rec.capabilityMatch}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-dispatch"
                    onClick={() => onDispatchUnit(incident.id, rec.unit.id)}
                  >
                    Yönlendir
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Timeline Comments */}
      <section className="timeline-box">
        <div className="section-label">
          <MessageSquarePlus size={14} />
          <span>Saha Zaman Çizelgesi ({incident.updates.length})</span>
        </div>

        <div className="timeline-items">
          {incident.updates.length === 0 ? (
            <p className="muted-note">Henüz saha güncellemesi yok.</p>
          ) : (
            incident.updates
              .slice()
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((u) => (
                <div key={u.id} className="timeline-row">
                  <div className="timeline-meta">
                    <strong>{u.author}</strong>
                    <span>{timeAgo(u.createdAt)}</span>
                  </div>
                  <p>{u.text}</p>
                </div>
              ))
          )}
        </div>

        <form className="comment-inline" onSubmit={handleCommentSubmit}>
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Saha notu ekle (örn: Yol açılıyor)..."
            maxLength={180}
          />
          <button type="submit" className="btn-primary btn-xs">
            Ekle
          </button>
        </form>
      </section>
    </aside>
  );
}
