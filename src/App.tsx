import { useCallback, useEffect, useRef, useState } from 'react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { CommandHeader, type ViewTab } from './components/CommandHeader';
import { CrisisMap, type PickTargetMode } from './components/CrisisMap';
import { IncidentInspector } from './components/IncidentInspector';
import { ReportCrisisModal, type NewCrisisPayload } from './components/ReportCrisisModal';
import { RouteRiskPanel, type RouteEndpoint } from './components/RouteRiskPanel';
import { SettingsModal } from './components/SettingsModal';
import { TriageSidebar } from './components/TriageSidebar';
import {
  CRISIS_CATEGORIES,
  createSeedIncidents,
  createSeedUnits
} from './data/seed';
import { interpolateAlongRoute } from './engine/geo';
import { fetchSafeRoutes } from './engine/routingEngine';
import { isIncidentConflicted } from './engine/triageEngine';
import {
  connectSupabaseCloud,
  fetchGeminiCrisisBriefing,
  INCIDENTS_KEY,
  loadAuditLog,
  loadIncidents,
  loadPrefs,
  loadUnits,
  saveAuditLog,
  saveIncidents,
  savePrefs,
  saveUnits,
  syncChannel,
  UNITS_KEY,
  type CloudAdapter
} from './services/syncService';
import type {
  AuditEvent,
  CrisisCategory,
  CrisisIncident,
  EvaluatedRoute,
  FieldUnit,
  LatLng,
  SafeZone,
  UserPrefs
} from './types/crisis';

const SIM_EVENTS: Array<Omit<NewCrisisPayload, 'coord'> & { coord: LatLng }> = [
  {
    category: 'collapse',
    severity: 'high',
    title: 'Osmanbey Eski Yapı Balkon Çökmesi',
    description: 'Ana cadde üzerinde moloz yığılması, 3 kişi hafif yaralı, tramvay/araç yolu tıkalı.',
    road: 'Şişli / Halaskargazi Cad.',
    reporter: 'Canlı Simülasyon • İhbar #402',
    hazardRadiusM: 250,
    affectedCount: 9,
    tags: ['#MahsurRiski', '#KoridorKapalı', '#Öncelik1'],
    coord: { lat: 41.0531, lng: 28.9874 }
  },
  {
    category: 'fire_gas',
    severity: 'high',
    title: 'Dolapdere Trafo Yangını & Duman',
    description: 'Orta gerilim trafosunda patlama sonrası alev ve yoğun duman oluştu.',
    road: 'Beyoğlu / Dolapdere Cad.',
    reporter: 'Canlı Simülasyon • İtfaiye',
    hazardRadiusM: 320,
    affectedCount: 15,
    tags: ['#GazTehlikesi', '#Öncelik1'],
    coord: { lat: 41.0419, lng: 28.9756 }
  },
  {
    category: 'shelter_need',
    severity: 'medium',
    title: 'Fenerbahçe Parkı Mobil Klinik Talebi',
    description: '45 vatandaş için kronik ilaç, su ve mobil enerji desteği talep ediliyor.',
    road: 'Kadıköy / Fenerbahçe',
    reporter: 'Canlı Simülasyon • Gönüllü',
    hazardRadiusM: 180,
    affectedCount: 45,
    tags: ['#Lojistikİhtiyaç'],
    coord: { lat: 40.9685, lng: 29.0372 }
  }
];

export function App() {
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const [incidents, setIncidents] = useState<CrisisIncident[]>(() => loadIncidents());
  const [units, setUnits] = useState<FieldUnit[]>(() => loadUnits());
  const [auditLog, setAuditLog] = useState<AuditEvent[]>(() => loadAuditLog());

  const [activeTab, setActiveTab] = useState<ViewTab>('map');
  const [categoryFilter, setCategoryFilter] = useState<CrisisCategory | 'all'>('all');
  const [lifecycleFilter, setLifecycleFilter] = useState<'all' | 'unassigned' | 'conflicted'>('all');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>('cr-101');
  const [pickMode, setPickMode] = useState<PickTargetMode>('none');
  const [pendingReportCoord, setPendingReportCoord] = useState<LatLng | null>(null);
  const [flyToReq, setFlyToReq] = useState<{ coord: LatLng; zoom?: number; ts: number } | null>(null);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);

  const [routeOrigin, setRouteOrigin] = useState<RouteEndpoint>({
    label: 'Taksim / Elmadağ',
    coord: { lat: 41.0415, lng: 28.9865 }
  });
  const [routeDest, setRouteDest] = useState<RouteEndpoint>({
    label: '🛡️ Yenikapı Ana Lojistik & Tahliye Alanı',
    coord: { lat: 41.0034, lng: 28.9532 }
  });
  const [evaluatedRoutes, setEvaluatedRoutes] = useState<EvaluatedRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [analyzingRoutes, setAnalyzingRoutes] = useState(false);

  const [simulationOn, setSimulationOn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [geminiBriefing, setGeminiBriefing] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [toasts, setToasts] = useState<Array<{ id: string; text: string; tone?: string }>>([]);

  const cloudRef = useRef<CloudAdapter | null>(null);
  const simIdxRef = useRef(0);

  const pushToast = useCallback((text: string, tone?: 'crit' | 'ok') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const addAudit = useCallback((kind: AuditEvent['kind'], message: string) => {
    setAuditLog((prev) => {
      const next: AuditEvent[] = [
        { id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, timestamp: Date.now(), kind, message },
        ...prev
      ].slice(0, 60);
      saveAuditLog(next);
      return next;
    });
  }, []);

  // Theme attribute sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

  // Connect optional Supabase Cloud or cross-tab sync
  useEffect(() => {
    let cancelled = false;
    if (cloudRef.current) {
      cloudRef.current.disconnect();
      cloudRef.current = null;
    }

    if (prefs.supabaseUrl && prefs.supabaseKey) {
      connectSupabaseCloud(prefs, (remoteList) => {
        if (!cancelled) {
          setIncidents(remoteList);
        }
      }).then((adapter) => {
        if (cancelled) {
          adapter?.disconnect();
          return;
        }
        cloudRef.current = adapter;
        setCloudConnected(Boolean(adapter?.connected));
      });
    } else {
      setCloudConnected(false);
    }

    return () => {
      cancelled = true;
      cloudRef.current?.disconnect();
      cloudRef.current = null;
    };
  }, [prefs.supabaseUrl, prefs.supabaseKey]);

  // Cross-tab BroadcastChannel + storage sync
  useEffect(() => {
    const onChannel = (e: MessageEvent) => {
      if (e.data?.type === 'SYNC_STATE' && !cloudRef.current) {
        setIncidents(loadIncidents());
        setUnits(loadUnits());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (cloudRef.current) return;
      if (e.key === INCIDENTS_KEY) setIncidents(loadIncidents());
      if (e.key === UNITS_KEY) setUnits(loadUnits());
    };
    syncChannel?.addEventListener('message', onChannel);
    window.addEventListener('storage', onStorage);
    return () => {
      syncChannel?.removeEventListener('message', onChannel);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Live animated movement for en-route units
  useEffect(() => {
    const hasEnRoute = units.some((u) => u.status === 'en_route');
    if (!hasEnRoute) return;

    const timer = setInterval(() => {
      let arrivedUnit: FieldUnit | null = null;
      setUnits((prevUnits) => {
        const nextUnits = prevUnits.map((u) => {
          if (u.status !== 'en_route' || !u.routeCoords || u.routeCoords.length < 2) return u;
          const nextProg = Math.min(1, (u.routeProgress ?? 0) + 0.08);
          const pos = interpolateAlongRoute(u.routeCoords, nextProg);
          const remainingEta = Math.max(0, Math.round((u.etaSec ?? 180) * (1 - nextProg)));
          if (nextProg >= 1) {
            const doneUnit: FieldUnit = {
              ...u,
              lat: pos.lat,
              lng: pos.lng,
              routeProgress: 1,
              etaSec: 0,
              status: 'on_scene'
            };
            arrivedUnit = doneUnit;
            return doneUnit;
          }
          return {
            ...u,
            lat: pos.lat,
            lng: pos.lng,
            routeProgress: nextProg,
            etaSec: remainingEta
          };
        });
        saveUnits(nextUnits, false);
        return nextUnits;
      });

      if (arrivedUnit) {
        const targetUnit = arrivedUnit as FieldUnit;
        pushToast(`${targetUnit.callSign} olay yerine ulaştı — müdahale başladı!`, 'ok');
        addAudit('dispatch', `${targetUnit.callSign} hedef bölgeye vardı ve müdahaleye başladı.`);
        if (targetUnit.assignedIncidentId) {
          setIncidents((prevInc) => {
            const next = prevInc.map((inc) =>
              inc.id === targetUnit.assignedIncidentId
                ? {
                    ...inc,
                    lifecycle: 'in_progress' as const,
                    updates: [
                      ...inc.updates,
                      {
                        id: `u-arr-${Date.now()}`,
                        author: targetUnit.callSign,
                        text: 'Ekip olay yerine ulaştı, aktif müdahale başlatıldı.',
                        createdAt: Date.now()
                      }
                    ]
                  }
                : inc
            );
            saveIncidents(next);
            return next;
          });
        }
      }
    }, 650);

    return () => clearInterval(timer);
  }, [units, addAudit, pushToast]);

  // Run route risk evaluation
  const runRouteAnalysis = useCallback(
    async (originEp = routeOrigin, destEp = routeDest) => {
      setAnalyzingRoutes(true);
      const result = await fetchSafeRoutes(originEp.coord, destEp.coord, incidents);
      setEvaluatedRoutes(result);
      const rec = result.find((r) => r.isRecommendedSafe) || result[0];
      setSelectedRouteId(rec ? rec.id : null);
      setAnalyzingRoutes(false);
      if (rec) {
        addAudit(
          'route',
          `Rota risk analizi: ${originEp.label} → ${destEp.label} (En güvenli skor ${rec.safetyScore}/100).`
        );
      }
    },
    [routeOrigin, routeDest, incidents, addAudit]
  );

  // Auto-run route analysis the first time user opens Route tab
  useEffect(() => {
    if (activeTab === 'routes' && evaluatedRoutes.length === 0 && !analyzingRoutes) {
      runRouteAnalysis();
    }
  }, [activeTab, evaluatedRoutes.length, analyzingRoutes, runRouteAnalysis]);

  // Simulation mode tick
  useEffect(() => {
    if (!simulationOn) return;
    const runTick = () => {
      const tpl = SIM_EVENTS[simIdxRef.current % SIM_EVENTS.length];
      simIdxRef.current += 1;
      const newInc: CrisisIncident = {
        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        category: tpl.category,
        severity: tpl.severity,
        lifecycle: 'reported',
        title: tpl.title,
        description: tpl.description,
        road: tpl.road,
        reporter: tpl.reporter,
        lat: tpl.coord.lat + (Math.random() - 0.5) * 0.004,
        lng: tpl.coord.lng + (Math.random() - 0.5) * 0.004,
        hazardRadiusM: tpl.hazardRadiusM,
        affectedCount: tpl.affectedCount,
        confirmations: 2,
        disputeVotes: 0,
        tags: tpl.tags,
        createdAt: Date.now(),
        expiresAt: Date.now() + 90 * 60 * 1000,
        updates: []
      };
      setIncidents((prev) => {
        const next = [newInc, ...prev];
        saveIncidents(next);
        return next;
      });
      pushToast(`⚡ Yeni canlı ihbar: ${newInc.title}`, 'crit');
      addAudit('report', `Simülasyon ihbarı: ${newInc.title} (${newInc.road})`);
    };

    const first = setTimeout(runTick, 1200);
    const loop = setInterval(runTick, 7500);
    return () => {
      clearTimeout(first);
      clearInterval(loop);
    };
  }, [simulationOn, addAudit, pushToast]);

  const handleConfirm = (id: string) => {
    setIncidents((prev) => {
      const next = prev.map((inc) => {
        if (inc.id !== id) return inc;
        const updated: CrisisIncident = {
          ...inc,
          confirmations: inc.confirmations + 1,
          expiresAt: Math.max(inc.expiresAt, Date.now()) + 20 * 60 * 1000,
          lifecycle:
            inc.lifecycle === 'reported'
              ? 'verified'
              : isIncidentConflicted({ ...inc, confirmations: inc.confirmations + 1 })
                ? 'conflicted'
                : inc.lifecycle === 'conflicted'
                  ? 'verified'
                  : inc.lifecycle
        };
        cloudRef.current?.updateIncident(id, {
          confirmations: updated.confirmations,
          lifecycle: updated.lifecycle,
          expires_at: new Date(updated.expiresAt).toISOString()
        });
        return updated;
      });
      saveIncidents(next);
      return next;
    });
    pushToast('Olay doğrulandı ve TTL +20 dk uzatıldı.', 'ok');
    addAudit('verify', `Kriz ihbarı doğrulandı (${id}).`);
  };

  const handleDispute = (id: string) => {
    setIncidents((prev) => {
      const next = prev.map((inc) => {
        if (inc.id !== id) return inc;
        const disputeVotes = inc.disputeVotes + 1;
        const conflicted = isIncidentConflicted({ ...inc, disputeVotes });
        const lifecycle = conflicted ? 'conflicted' : inc.lifecycle;
        cloudRef.current?.updateIncident(id, { dispute_votes: disputeVotes, lifecycle });
        return { ...inc, disputeVotes, lifecycle };
      });
      saveIncidents(next);
      return next;
    });
    pushToast('Çelişkili bilgi oyu işlendi.', 'crit');
    addAudit('conflict', `İhbar hakkında çelişki bildirimi eklendi (${id}).`);
  };

  const handleResolve = (id: string) => {
    const target = incidents.find((i) => i.id === id);
    setIncidents((prev) => {
      const next = prev.map((inc) =>
        inc.id === id ? { ...inc, lifecycle: 'resolved' as const, resolvedAt: Date.now() } : inc
      );
      saveIncidents(next);
      return next;
    });
    cloudRef.current?.updateIncident(id, {
      lifecycle: 'resolved',
      resolved_at: new Date().toISOString()
    });

    if (target?.assignedUnitId) {
      setUnits((prev) => {
        const next = prev.map((u) =>
          u.id === target.assignedUnitId
            ? {
                ...u,
                status: 'available' as const,
                assignedIncidentId: undefined,
                routeCoords: undefined,
                routeProgress: 0,
                lat: u.baseLat,
                lng: u.baseLng
              }
            : u
        );
        saveUnits(next);
        return next;
      });
    }

    if (selectedIncidentId === id) setSelectedIncidentId(null);
    pushToast('Kriz çözüldü olarak kapatıldı ve birim boşa çıkarıldı.', 'ok');
    addAudit('resolve', `Kriz çözüldü: ${target?.title || id}`);
  };

  const handleDispatchUnit = async (incidentId: string, unitId: string) => {
    const inc = incidents.find((i) => i.id === incidentId);
    const unit = units.find((u) => u.id === unitId);
    if (!inc || !unit) return;

    pushToast(`${unit.callSign} için güvenli koridor hesaplanıyor...`);
    const otherHazards = incidents.filter((i) => i.id !== incidentId);
    const routes = await fetchSafeRoutes(
      { lat: unit.lat, lng: unit.lng },
      { lat: inc.lat, lng: inc.lng },
      otherHazards
    );
    const safeRoute = routes.find((r) => r.isRecommendedSafe) || routes[0];
    const coords = safeRoute?.coords || [
      { lat: unit.lat, lng: unit.lng },
      { lat: inc.lat, lng: inc.lng }
    ];
    const etaSec = safeRoute?.riskAdjustedDurationSec || 240;

    setUnits((prev) => {
      const next = prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              status: 'en_route' as const,
              assignedIncidentId: incidentId,
              routeCoords: coords,
              routeProgress: 0,
              etaSec
            }
          : u
      );
      saveUnits(next);
      return next;
    });

    setIncidents((prev) => {
      const next = prev.map((item) =>
        item.id === incidentId
          ? {
              ...item,
              lifecycle: 'dispatched' as const,
              assignedUnitId: unitId,
              updates: [
                ...item.updates,
                {
                  id: `u-disp-${Date.now()}`,
                  author: 'Komuta Merkezi',
                  text: `${unit.callSign} (${unit.name}) güvenli rota üzerinden yönlendirildi (Güvenlik ${safeRoute?.safetyScore ?? 90}/100).`,
                  createdAt: Date.now()
                }
              ]
            }
          : item
      );
      saveIncidents(next);
      return next;
    });

    cloudRef.current?.updateIncident(incidentId, {
      lifecycle: 'dispatched',
      assigned_unit_id: unitId
    });
    pushToast(`${unit.callSign} güvenli koridordan yola çıktı!`, 'ok');
    addAudit('dispatch', `${unit.callSign} → ${inc.title} noktasına yönlendirildi.`);
  };

  const handleRecallUnit = (unitId: string) => {
    const unit = units.find((u) => u.id === unitId);
    if (!unit) return;
    setUnits((prev) => {
      const next = prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              status: 'available' as const,
              assignedIncidentId: undefined,
              routeCoords: undefined,
              routeProgress: 0,
              lat: u.baseLat,
              lng: u.baseLng
            }
          : u
      );
      saveUnits(next);
      return next;
    });
    if (unit.assignedIncidentId) {
      setIncidents((prev) => {
        const next = prev.map((inc) =>
          inc.id === unit.assignedIncidentId
            ? { ...inc, assignedUnitId: undefined, lifecycle: 'verified' as const }
            : inc
        );
        saveIncidents(next);
        return next;
      });
    }
    pushToast(`${unit.callSign} üssüne geri çağrıldı.`);
  };

  const handleAddComment = (incidentId: string, text: string) => {
    const upd = {
      id: `u-${Date.now()}`,
      author: 'Saha Operatörü',
      text,
      createdAt: Date.now()
    };
    setIncidents((prev) => {
      const next = prev.map((inc) => {
        if (inc.id !== incidentId) return inc;
        const expiresAt = Math.max(inc.expiresAt, Date.now()) + 15 * 60 * 1000;
        cloudRef.current?.insertUpdate(incidentId, upd, expiresAt);
        return { ...inc, expiresAt, updates: [...inc.updates, upd] };
      });
      saveIncidents(next);
      return next;
    });
    pushToast('Saha notu eklendi (+15 dk TTL).', 'ok');
  };

  const handleCreateCrisis = (payload: NewCrisisPayload) => {
    const newInc: CrisisIncident = {
      id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category: payload.category,
      severity: payload.severity,
      lifecycle: 'reported',
      title: payload.title,
      description: payload.description,
      road: payload.road,
      reporter: payload.reporter,
      lat: payload.coord.lat,
      lng: payload.coord.lng,
      hazardRadiusM: payload.hazardRadiusM,
      affectedCount: payload.affectedCount,
      confirmations: 1,
      disputeVotes: 0,
      tags: payload.tags,
      createdAt: Date.now(),
      expiresAt: Date.now() + 90 * 60 * 1000,
      updates: []
    };

    setIncidents((prev) => {
      const next = [newInc, ...prev];
      saveIncidents(next);
      return next;
    });
    cloudRef.current?.insertIncident(newInc);
    setPendingReportCoord(null);
    setSelectedIncidentId(newInc.id);
    setFlyToReq({ coord: payload.coord, zoom: 15, ts: Date.now() });
    pushToast(`Kriz yayınlandı: ${CRISIS_CATEGORIES[newInc.category].shortLabel}`, 'crit');
    addAudit('report', `Yeni kriz bildirildi: ${newInc.title} (${newInc.road})`);
  };

  const handleMapPick = (coord: LatLng) => {
    const mode = pickMode;
    setPickMode('none');
    if (mode === 'report') {
      setPendingReportCoord(coord);
    } else if (mode === 'route-origin') {
      const ep = { label: `Seçilen A (${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)})`, coord };
      setRouteOrigin(ep);
      runRouteAnalysis(ep, routeDest);
    } else if (mode === 'route-dest') {
      const ep = { label: `Seçilen B (${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)})`, coord };
      setRouteDest(ep);
      runRouteAnalysis(routeOrigin, ep);
    }
  };

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      pushToast('Tarayıcı konum servisini desteklemiyor.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coord);
        setFlyToReq({ coord, zoom: 15, ts: Date.now() });
        pushToast('Konumunuz haritada işaretlendi.', 'ok');
      },
      () => pushToast('Konum izni alınamadı.')
    );
  };

  const handleResetDemo = () => {
    const seedInc = createSeedIncidents();
    const seedUnit = createSeedUnits();
    setIncidents(seedInc);
    setUnits(seedUnit);
    saveIncidents(seedInc);
    saveUnits(seedUnit);
    setSelectedIncidentId('cr-101');
    setEvaluatedRoutes([]);
    setSelectedRouteId(null);
    setGeminiBriefing(null);
    setFlyToReq({ coord: { lat: 41.033, lng: 29.0 }, zoom: 12, ts: Date.now() });
    pushToast('Kriz senaryosu sıfırlandı.', 'ok');
    addAudit('system', 'Komuta merkezi demo senaryosu yenilendi.');
  };

  const handleAnalyzeToIncident = (inc: CrisisIncident) => {
    const destEp: RouteEndpoint = {
      label: `🚨 ${inc.title}`,
      coord: { lat: inc.lat, lng: inc.lng }
    };
    setRouteDest(destEp);
    setActiveTab('routes');
    runRouteAnalysis(routeOrigin, destEp);
  };

  const handleRouteToSafeZone = (zone: SafeZone) => {
    const destEp: RouteEndpoint = {
      label: `🛡️ ${zone.name}`,
      coord: { lat: zone.lat, lng: zone.lng }
    };
    setRouteDest(destEp);
    setActiveTab('routes');
    runRouteAnalysis(routeOrigin, destEp);
  };

  const handleRequestAiBriefing = async () => {
    if (!prefs.geminiKey) {
      setGeminiBriefing(null);
      pushToast('Yerel Triyaj & AI brifingi güncellendi.');
      return;
    }
    setAiLoading(true);
    const remote = await fetchGeminiCrisisBriefing(prefs.geminiKey, incidents, units);
    setAiLoading(false);
    if (remote) {
      setGeminiBriefing(remote);
      pushToast('Gemini 2.5 Flash komuta özeti güncellendi.', 'ok');
    } else {
      pushToast('Gemini yanıt vermedi, yerel AI özeti aktif.');
    }
  };

  const selectedIncident = incidents.find((i) => i.id === selectedIncidentId) || null;

  return (
    <div className="cmd-shell">
      <CommandHeader
        incidents={incidents}
        units={units}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab !== 'map') setSelectedIncidentId(null);
        }}
        theme={prefs.theme}
        onToggleTheme={() => {
          const nextTheme = prefs.theme === 'dark' ? 'light' : 'dark';
          const nextLayer = nextTheme === 'dark' ? 'dark' : 'voyager';
          setPrefs(savePrefs({ theme: nextTheme, mapLayer: nextLayer }));
        }}
        simulationOn={simulationOn}
        onToggleSimulation={() => setSimulationOn((v) => !v)}
        onStartReport={() => {
          if (activeTab === 'analytics') setActiveTab('map');
          setPickMode('report');
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onResetDemo={handleResetDemo}
      />

      {activeTab === 'analytics' ? (
        <AnalyticsDashboard
          incidents={incidents}
          units={units}
          auditLog={auditLog}
          onRecallUnit={handleRecallUnit}
          onRouteToSafeZone={handleRouteToSafeZone}
        />
      ) : (
        <div className="cmd-workspace">
          {activeTab === 'map' ? (
            <TriageSidebar
              incidents={incidents}
              units={units}
              selectedIncidentId={selectedIncidentId}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              lifecycleFilter={lifecycleFilter}
              onLifecycleFilterChange={setLifecycleFilter}
              onSelectIncident={(inc) => {
                setSelectedIncidentId(inc.id);
                setFlyToReq({ coord: { lat: inc.lat, lng: inc.lng }, zoom: 14, ts: Date.now() });
              }}
              onFlyToLocation={(coord) => setFlyToReq({ coord, zoom: 14, ts: Date.now() })}
              onLocateUser={handleLocateUser}
              geminiBriefing={geminiBriefing}
              onRequestAiBriefing={handleRequestAiBriefing}
              aiLoading={aiLoading}
            />
          ) : (
            <RouteRiskPanel
              incidents={incidents}
              origin={routeOrigin}
              destination={routeDest}
              onOriginChange={(ep) => {
                setRouteOrigin(ep);
                runRouteAnalysis(ep, routeDest);
              }}
              onDestinationChange={(ep) => {
                setRouteDest(ep);
                runRouteAnalysis(routeOrigin, ep);
              }}
              onPickOriginOnMap={() => setPickMode('route-origin')}
              onPickDestOnMap={() => setPickMode('route-dest')}
              onAnalyzeRoutes={() => runRouteAnalysis()}
              analyzing={analyzingRoutes}
              routes={evaluatedRoutes}
              selectedRouteId={selectedRouteId}
              onSelectRoute={setSelectedRouteId}
            />
          )}

          <main className="cmd-map-stage">
            <CrisisMap
              incidents={incidents}
              units={units}
              selectedIncidentId={selectedIncidentId}
              onSelectIncident={(inc) => {
                setSelectedIncidentId(inc.id);
                setFlyToReq({ coord: { lat: inc.lat, lng: inc.lng }, zoom: 14, ts: Date.now() });
              }}
              mapLayer={prefs.mapLayer}
              onMapLayerChange={(layer) => setPrefs(savePrefs({ mapLayer: layer }))}
              pickMode={pickMode}
              onCancelPick={() => setPickMode('none')}
              onMapPick={handleMapPick}
              flyToRequest={flyToReq}
              userLocation={userLocation}
              evaluatedRoutes={activeTab === 'routes' ? evaluatedRoutes : []}
              selectedRouteId={selectedRouteId}
              onSelectRoute={setSelectedRouteId}
              routeOrigin={routeOrigin}
              routeDest={routeDest}
              showRouteEndpoints={activeTab === 'routes'}
            />

            {activeTab === 'map' && selectedIncident && (
              <IncidentInspector
                incident={selectedIncident}
                allIncidents={incidents}
                units={units}
                onClose={() => setSelectedIncidentId(null)}
                onConfirm={handleConfirm}
                onDispute={handleDispute}
                onResolve={handleResolve}
                onDispatchUnit={handleDispatchUnit}
                onAddComment={handleAddComment}
                onAnalyzeSafeRouteToIncident={handleAnalyzeToIncident}
              />
            )}
          </main>
        </div>
      )}

      <ReportCrisisModal
        coord={pendingReportCoord}
        incidents={incidents}
        onClose={() => setPendingReportCoord(null)}
        onSubmit={handleCreateCrisis}
        onConfirmExisting={(id) => {
          setPendingReportCoord(null);
          handleConfirm(id);
          setSelectedIncidentId(id);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        prefs={prefs}
        cloudConnected={cloudConnected}
        onClose={() => setSettingsOpen(false)}
        onSave={(patch) => {
          setPrefs(savePrefs(patch));
          pushToast('Ayarlar kaydedildi.', 'ok');
        }}
        onResetCloud={() => {
          setPrefs(savePrefs({ supabaseUrl: '', supabaseKey: '', geminiKey: '' }));
          setGeminiBriefing(null);
          pushToast('Yerel moda dönüldü.');
        }}
      />

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.tone ? `tone-${t.tone}` : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
