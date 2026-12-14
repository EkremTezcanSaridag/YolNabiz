import {
  Activity,
  BarChart3,
  Plus,
  Route,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sun,
  Moon,
  Zap
} from 'lucide-react';
import type { CrisisIncident, FieldUnit } from '../types/crisis';
import { computeTriageScore, isIncidentActive } from '../engine/triageEngine';

export type ViewTab = 'map' | 'routes' | 'analytics';

interface CommandHeaderProps {
  incidents: CrisisIncident[];
  units: FieldUnit[];
  activeTab: ViewTab;
  onTabChange: (tab: ViewTab) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  simulationOn: boolean;
  onToggleSimulation: () => void;
  onStartReport: () => void;
  onOpenSettings: () => void;
  onResetDemo: () => void;
}

export function CommandHeader({
  incidents,
  units,
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  simulationOn,
  onToggleSimulation,
  onStartReport,
  onOpenSettings,
  onResetDemo
}: CommandHeaderProps) {
  const active = incidents.filter((i) => isIncidentActive(i));
  const criticalCount = active.filter((i) => computeTriageScore(i) >= 70 || i.severity === 'high').length;
  const busyUnits = units.filter((u) => u.status !== 'available').length;
  const resolvedCount = incidents.filter((i) => i.lifecycle === 'resolved').length;

  return (
    <header className="cmd-header">
      <div className="cmd-brand">
        <div className="cmd-logo" aria-hidden="true">
          <ShieldAlert size={20} />
          <span className="cmd-live-ping" />
        </div>
        <div>
          <div className="cmd-title-row">
            <h1>YolNabız CrisisOps</h1>
            <span className="cmd-version">v3.0</span>
          </div>
          <p className="cmd-subtitle">Afet Koordinasyon • Risk-Skorlu Rota • Dispatch Merkezi</p>
        </div>
      </div>

      <nav className="cmd-tabs" aria-label="Görünüm modları">
        <button
          type="button"
          className={`cmd-tab ${activeTab === 'map' ? 'active' : ''}`}
          onClick={() => onTabChange('map')}
        >
          <Activity size={15} />
          <span>Komuta &amp; Dispatch</span>
        </button>
        <button
          type="button"
          className={`cmd-tab ${activeTab === 'routes' ? 'active' : ''}`}
          onClick={() => onTabChange('routes')}
        >
          <Route size={15} />
          <span>Rota Risk Analizi</span>
        </button>
        <button
          type="button"
          className={`cmd-tab ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => onTabChange('analytics')}
        >
          <BarChart3 size={15} />
          <span>Analitik &amp; Filo</span>
        </button>
      </nav>

      <div className="cmd-kpis" aria-label="Canlı özet metrikleri">
        <div className="kpi-pill">
          <span className="kpi-num">{active.length}</span>
          <span className="kpi-lbl">Aktif Kriz</span>
        </div>
        <div className="kpi-pill kpi-danger">
          <span className="kpi-num">{criticalCount}</span>
          <span className="kpi-lbl">Yüksek Triyaj</span>
        </div>
        <div className="kpi-pill kpi-warn">
          <span className="kpi-num">
            {busyUnits}/{units.length}
          </span>
          <span className="kpi-lbl">Görevdeki Ekip</span>
        </div>
        <div className="kpi-pill kpi-ok">
          <span className="kpi-num">{resolvedCount}</span>
          <span className="kpi-lbl">Çözülen</span>
        </div>
      </div>

      <div className="cmd-actions">
        <button type="button" className="btn-primary btn-cmd" onClick={onStartReport}>
          <Plus size={16} />
          <span>Kriz Bildir</span>
        </button>
        <button
          type="button"
          className={`btn-ghost ${simulationOn ? 'active-sim' : ''}`}
          onClick={onToggleSimulation}
          title="Canlı saha olay ve ekip hareketi simülasyonu"
        >
          <Zap size={15} />
          <span>{simulationOn ? 'Simülasyon Açık' : 'Simüle Et'}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title="Tema değiştir"
          aria-label="Tema değiştir"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          title="Bulut & AI Ayarları"
          aria-label="Ayarlar"
        >
          <Settings size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onResetDemo}
          title="Senaryoyu sıfırla"
          aria-label="Demo verilerini sıfırla"
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </header>
  );
}
