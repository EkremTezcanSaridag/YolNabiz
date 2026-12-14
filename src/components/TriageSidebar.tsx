import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  LocateFixed,
  Search,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { CRISIS_CATEGORIES, LIFECYCLE_META } from '../data/seed';
import { timeAgo } from '../engine/geo';
import {
  buildCrisisAiBriefing,
  computeBayesianConfidence,
  computeTriageScore,
  getRemainingMinutes,
  isIncidentActive,
  isIncidentConflicted
} from '../engine/triageEngine';
import type { CrisisCategory, CrisisIncident, FieldUnit, LatLng } from '../types/crisis';

interface GeoSearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

interface TriageSidebarProps {
  incidents: CrisisIncident[];
  units: FieldUnit[];
  selectedIncidentId: string | null;
  categoryFilter: CrisisCategory | 'all';
  onCategoryFilterChange: (cat: CrisisCategory | 'all') => void;
  lifecycleFilter: 'all' | 'unassigned' | 'conflicted';
  onLifecycleFilterChange: (f: 'all' | 'unassigned' | 'conflicted') => void;
  onSelectIncident: (inc: CrisisIncident) => void;
  onFlyToLocation: (pos: LatLng, label: string) => void;
  onLocateUser: () => void;
  geminiBriefing: string | null;
  onRequestAiBriefing: () => void;
  aiLoading: boolean;
}

export function TriageSidebar({
  incidents,
  units,
  selectedIncidentId,
  categoryFilter,
  onCategoryFilterChange,
  lifecycleFilter,
  onLifecycleFilterChange,
  onSelectIncident,
  onFlyToLocation,
  onLocateUser,
  geminiBriefing,
  onRequestAiBriefing,
  aiLoading
}: TriageSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=tr&countrycodes=tr&q=${encodeURIComponent(q)}`
      )
        .then((res) => (res.ok ? res.json() : []))
        .then((items: GeoSearchResult[]) => setSearchResults(Array.isArray(items) ? items : []))
        .catch(() => setSearchResults([]));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const activeIncidents = incidents.filter((i) => isIncidentActive(i));
  const briefing = buildCrisisAiBriefing(incidents, units);

  const filtered = activeIncidents
    .filter((i) => categoryFilter === 'all' || i.category === categoryFilter)
    .filter((i) => {
      if (lifecycleFilter === 'unassigned') return !i.assignedUnitId;
      if (lifecycleFilter === 'conflicted') {
        return i.lifecycle === 'conflicted' || isIncidentConflicted(i);
      }
      return true;
    })
    .sort((a, b) => computeTriageScore(b) - computeTriageScore(a) || b.createdAt - a.createdAt);

  return (
    <aside className="triage-sidebar">
      {/* Search + Locate */}
      <div className="search-row">
        <div className="search-box">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Bölge, cadde veya ilçe ara..."
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-btn"
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              aria-label="Aramayı temizle"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          type="button"
          className="icon-btn locate-btn"
          onClick={onLocateUser}
          title="Konumuma odaklan"
        >
          <LocateFixed size={16} />
        </button>
      </div>

      {searchResults.length > 0 && (
        <ul className="search-dropdown">
          {searchResults.map((item, idx) => (
            <li
              key={`${item.lat}-${item.lon}-${idx}`}
              onClick={() => {
                onFlyToLocation(
                  { lat: parseFloat(item.lat), lng: parseFloat(item.lon) },
                  item.display_name.split(',')[0]
                );
                setSearchResults([]);
                setSearchQuery(item.display_name.split(',')[0]);
              }}
            >
              {item.display_name}
            </li>
          ))}
        </ul>
      )}

      {/* AI Crisis Command Briefing */}
      <section className={`ai-brief-panel level-${briefing.riskLevel}`}>
        <div className="ai-brief-head">
          <span className="ai-tag-pill">
            <Bot size={13} /> AI Kriz Brifingi
          </span>
          <span className={`risk-badge risk-${briefing.riskLevel}`}>{briefing.riskLabel}</span>
          <button
            type="button"
            className="link-btn"
            onClick={onRequestAiBriefing}
            disabled={aiLoading}
          >
            {aiLoading ? 'Analiz...' : 'Analiz Et'}
          </button>
        </div>
        <p className="ai-brief-headline">{geminiBriefing || briefing.headline}</p>
        {!geminiBriefing && <p className="ai-brief-sub">{briefing.recommendation}</p>}
      </section>

      {/* Lifecycle Quick Filter */}
      <div className="subfilter-tabs">
        <button
          type="button"
          className={`subtab ${lifecycleFilter === 'all' ? 'active' : ''}`}
          onClick={() => onLifecycleFilterChange('all')}
        >
          Tümü ({activeIncidents.length})
        </button>
        <button
          type="button"
          className={`subtab ${lifecycleFilter === 'unassigned' ? 'active' : ''}`}
          onClick={() => onLifecycleFilterChange('unassigned')}
        >
          Ekip Bekleyen ({activeIncidents.filter((i) => !i.assignedUnitId).length})
        </button>
        <button
          type="button"
          className={`subtab ${lifecycleFilter === 'conflicted' ? 'active' : ''}`}
          onClick={() => onLifecycleFilterChange('conflicted')}
        >
          Çelişkili (
          {activeIncidents.filter((i) => i.lifecycle === 'conflicted' || isIncidentConflicted(i)).length}
          )
        </button>
      </div>

      {/* Category Filter Chips */}
      <div className="chip-scroll">
        <button
          type="button"
          className={`chip ${categoryFilter === 'all' ? 'active' : ''}`}
          onClick={() => onCategoryFilterChange('all')}
        >
          Tümü
        </button>
        {Object.values(CRISIS_CATEGORIES).map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`chip ${categoryFilter === cat.id ? 'active' : ''}`}
            onClick={() => onCategoryFilterChange(cat.id)}
          >
            <span className="dot" style={{ background: cat.color }} />
            <span>{cat.shortLabel}</span>
          </button>
        ))}
      </div>

      {/* Triage Sorted Incident List */}
      <div className="triage-list">
        {filtered.length === 0 ? (
          <div className="empty-box">Bu filtrede aktif kriz kaydı bulunmuyor.</div>
        ) : (
          filtered.map((inc) => {
            const cat = CRISIS_CATEGORIES[inc.category];
            const triage = computeTriageScore(inc);
            const confidence = computeBayesianConfidence(inc);
            const conflicted = inc.lifecycle === 'conflicted' || isIncidentConflicted(inc);
            const life = LIFECYCLE_META[conflicted ? 'conflicted' : inc.lifecycle];
            const assigned = units.find((u) => u.id === inc.assignedUnitId);

            return (
              <article
                key={inc.id}
                className={`triage-card ${selectedIncidentId === inc.id ? 'selected' : ''}`}
                onClick={() => onSelectIncident(inc)}
              >
                <div className="triage-card-head">
                  <span
                    className="cat-pill"
                    style={{ background: cat.softBg, color: cat.color }}
                  >
                    {cat.shortLabel}
                  </span>
                  <div className="triage-right-badges">
                    <span
                      className="life-pill"
                      style={{ borderColor: life.color, color: life.color }}
                    >
                      {life.label}
                    </span>
                    <span
                      className={`score-badge ${
                        triage >= 75 ? 'score-crit' : triage >= 50 ? 'score-med' : 'score-low'
                      }`}
                      title="AI Triyaj Öncelik Skoru"
                    >
                      {triage}
                    </span>
                  </div>
                </div>

                <h3 className="triage-title">{inc.title}</h3>
                <p className="triage-road">{inc.road}</p>

                <div className="triage-meta-row">
                  <span title="Etkilenen kişi">
                    <Users size={12} /> {inc.affectedCount} kişi
                  </span>
                  <span title="Bayesyen Güven Skoru">
                    {conflicted ? (
                      <span className="conflict-inline">
                        <AlertTriangle size={12} /> %{confidence} İhtilaflı
                      </span>
                    ) : (
                      <span className="trust-inline">
                        <ShieldCheck size={12} /> %{confidence} Güven
                      </span>
                    )}
                  </span>
                  <span>{getRemainingMinutes(inc)} dk</span>
                </div>

                <div className="triage-footer">
                  <span>{timeAgo(inc.createdAt)}</span>
                  {assigned ? (
                    <span className="unit-chip">{assigned.callSign}</span>
                  ) : (
                    <span className="unit-needed">Ekip Atanmadı</span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
