(() => {
  'use strict';

  const STORAGE_KEY = 'yolnabiz_incidents_v1';
  const CHANNEL_NAME = 'yolnabiz_live_sync';
  const PREFS_KEY = 'yolnabiz_prefs_v1';
  const PROFILE_KEY = 'yolnabiz_profile_v1';
  const WATCH_RADIUS_M = 3000;
  const DEFAULT_TTL_MS = 60 * 60 * 1000;
  const CRITICAL_TTL_MS = 90 * 60 * 1000;
  const CONFIRM_EXTEND_MS = 20 * 60 * 1000;
  const COMMENT_EXTEND_MS = 10 * 60 * 1000;
  const DUPLICATE_RADIUS_M = 350;

  const TILE_LAYERS = {
    standard: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: { maxZoom: 19, attribution: '&copy; OpenStreetMap katkıda bulunanları' }
    },
    voyager: {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      options: { maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO' }
    },
    dark: {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      options: { maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO' }
    }
  };

  const ICONS = {
    accident: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 2.2 6.5L21 9l-5 4 1.8 6.5L12 16l-5.8 3.5L8 13 3 9l6.8-.5Z"/></svg>',
    traffic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg>',
    roadwork: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4l4 16H6L10 3Z"/><path d="M8.7 9h6.6M7.4 14h9.2M4 19h16"/></svg>',
    hazard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17h.01"/></svg>',
    police: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-3Z"/><path d="m9.5 12 1.8 1.8 3.5-3.8"/></svg>',
    weather: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 16a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.2 7.2 4 4 0 0 0 6.5 15"/><path d="m10 17-1 3M14 17l-1 3M18 17l-1 3"/></svg>'
  };

  function iconBadge(type) {
    const svg = ICONS[type] || ICONS.hazard;
    return `<span class="cat-icon" aria-hidden="true">${svg}</span>`;
  }

  const CATEGORIES = {
    accident: {
      id: 'accident',
      label: 'Kaza',
      color: '#ef4444',
      softBg: '#fef2f2',
      keywords: ['kaza', 'çarp', 'carp', 'zincirleme', 'yaralı', 'yarali', 'takla', 'ambulans', 'maddi hasar']
    },
    traffic: {
      id: 'traffic',
      label: 'Yoğunluk',
      color: '#f59e0b',
      softBg: '#fffbeb',
      keywords: ['trafik', 'yoğun', 'yogun', 'kilit', 'dur kalk', 'kuyruk', 'sıkışık', 'sikisik', 'yavaş']
    },
    roadwork: {
      id: 'roadwork',
      label: 'Yol Çalışması',
      color: '#ea580c',
      softBg: '#fff7ed',
      keywords: ['çalışma', 'calisma', 'asfalt', 'kazı', 'kazi', 'kapalı şerit', 'tadilat', 'bariyer', 'inşaat']
    },
    hazard: {
      id: 'hazard',
      label: 'Tehlike / Engel',
      color: '#8b5cf6',
      softBg: '#f5f3ff',
      keywords: ['çukur', 'cukur', 'taş', 'tas', 'engel', 'yağ', 'cam', 'arızalı', 'ariza', 'hayvan', 'tehlike', 'dökülmüş']
    },
    police: {
      id: 'police',
      label: 'Polis / Kontrol',
      color: '#2563eb',
      softBg: '#eff6ff',
      keywords: ['polis', 'çevirme', 'cevirme', 'kontrol', 'radar', 'denetim', 'ekip']
    },
    weather: {
      id: 'weather',
      label: 'Hava / Buz',
      color: '#0ea5e9',
      softBg: '#f0f9ff',
      keywords: ['buz', 'kar', 'sis', 'su birikintisi', 'sel', 'yağmur', 'yagmur', 'kaygan', 'fırtına']
    }
  };

  const SEVERITY_META = {
    low: { label: 'Düşük', rank: 1 },
    medium: { label: 'Orta', rank: 2 },
    high: { label: 'Kritik', rank: 3 }
  };

  const CRITICAL_WORDS = [
    'ağır', 'agir', 'zincirleme', 'yaralı', 'yarali', 'kapalı', 'kapali',
    'ambulans', 'itfaiye', 'kilit', 'acil', 'çok kötü', 'takla', 'alev', 'yangın'
  ];

  const LOW_WORDS = ['hafif', 'küçük', 'kucuk', 'normal', 'kısa', 'kisa', 'yavaşça'];

  // State
  let incidents = [];
  let activeCategory = 'all';
  let sortMode = 'newest';
  let pickMode = false;
  let pendingLatLng = null;
  let selectedType = 'accident';
  let selectedSeverity = 'medium';
  let aiSuggestion = null;
  let userMarker = null;
  let clusteringEnabled = true;
  let heatmapEnabled = false;
  let markersLayer = null;
  let heatLayer = null;
  let activeDetailId = null;
  let nearbyDuplicateId = null;
  let simTimer = null;
  let simIndex = 0;
  let watchZoneCircle = null;
  let watchZoneCenter = null;

  const markersById = new Map();
  const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  // DOM References
  const sidebar = document.getElementById('sidebar');
  const openSidebarBtn = document.getElementById('openSidebarBtn');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  const mapWrapper = document.querySelector('.map-wrapper');
  const startReportBtn = document.getElementById('startReportBtn');
  const locateBtn = document.getElementById('locateBtn');
  const pickBanner = document.getElementById('pickBanner');
  const cancelPickBtn = document.getElementById('cancelPickBtn');
  const categoryChips = document.getElementById('categoryChips');
  const sortSelect = document.getElementById('sortSelect');
  const incidentFeed = document.getElementById('incidentFeed');
  const resetDemoBtn = document.getElementById('resetDemoBtn');
  const statActive = document.getElementById('statActive');
  const statCritical = document.getElementById('statCritical');
  const statConfirmations = document.getElementById('statConfirmations');
  const toastContainer = document.getElementById('toastContainer');

  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const searchResults = document.getElementById('searchResults');

  const reportModal = document.getElementById('reportModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const cancelModalBtn = document.getElementById('cancelModalBtn');
  const reportForm = document.getElementById('reportForm');
  const modalCoords = document.getElementById('modalCoords');
  const incidentDesc = document.getElementById('incidentDesc');
  const aiHint = document.getElementById('aiHint');
  const aiHintText = document.getElementById('aiHintText');
  const applyAiBtn = document.getElementById('applyAiBtn');
  const typeSelector = document.getElementById('typeSelector');
  const severitySelector = document.getElementById('severitySelector');
  const reporterName = document.getElementById('reporterName');
  const roadName = document.getElementById('roadName');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const mapLayerSelect = document.getElementById('mapLayerSelect');
  const clusterToggleBtn = document.getElementById('clusterToggleBtn');
  const heatmapToggleBtn = document.getElementById('heatmapToggleBtn');

  const duplicateHint = document.getElementById('duplicateHint');
  const duplicateText = document.getElementById('duplicateText');
  const confirmDuplicateBtn = document.getElementById('confirmDuplicateBtn');

  const detailModal = document.getElementById('detailModal');
  const closeDetailBtn = document.getElementById('closeDetailBtn');
  const detailBadges = document.getElementById('detailBadges');
  const detailTitle = document.getElementById('detailTitle');
  const detailMeta = document.getElementById('detailMeta');
  const detailDesc = document.getElementById('detailDesc');
  const detailTtlLabel = document.getElementById('detailTtlLabel');
  const detailTtlFill = document.getElementById('detailTtlFill');
  const detailConfirmBtn = document.getElementById('detailConfirmBtn');
  const detailResolveBtn = document.getElementById('detailResolveBtn');
  const detailUpdateCount = document.getElementById('detailUpdateCount');
  const detailUpdatesList = document.getElementById('detailUpdatesList');
  const detailCommentForm = document.getElementById('detailCommentForm');
  const detailCommentInput = document.getElementById('detailCommentInput');

  const aiRiskPill = document.getElementById('aiRiskPill');
  const aiBriefingText = document.getElementById('aiBriefingText');
  const refreshAiBriefBtn = document.getElementById('refreshAiBriefBtn');
  const voiceReportBtn = document.getElementById('voiceReportBtn');
  const simToggleBtn = document.getElementById('simToggleBtn');
  const watchZoneBtn = document.getElementById('watchZoneBtn');
  const trustBadgeText = document.getElementById('trustBadgeText');
  const trustContribText = document.getElementById('trustContribText');

  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const settingsForm = document.getElementById('settingsForm');
  const syncStatusText = document.getElementById('syncStatusText');
  const supabaseUrlInput = document.getElementById('supabaseUrlInput');
  const supabaseKeyInput = document.getElementById('supabaseKeyInput');
  const geminiKeyInput = document.getElementById('geminiKeyInput');
  const resetCloudBtn = document.getElementById('resetCloudBtn');

  let supabaseClient = null;
  let supabaseChannel = null;

  // Map Init (Istanbul)
  const map = L.map('map', {
    zoomControl: true
  }).setView([41.0369, 28.9990], 12);

  let activeTileLayer = null;

  function loadPrefs() {
    try {
      return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function savePrefs(patch) {
    try {
      const next = { ...loadPrefs(), ...patch };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch (_) {
      // ignore storage errors
    }
  }

  function applyMapLayer(layerKey) {
    const def = TILE_LAYERS[layerKey] || TILE_LAYERS.standard;
    if (activeTileLayer) map.removeLayer(activeTileLayer);
    activeTileLayer = L.tileLayer(def.url, def.options).addTo(map);
    if (mapLayerSelect) mapLayerSelect.value = TILE_LAYERS[layerKey] ? layerKey : 'standard';
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>';
    }
  }

  const initialPrefs = loadPrefs();
  applyTheme(initialPrefs.theme || 'light');
  applyMapLayer(initialPrefs.mapLayer || (initialPrefs.theme === 'dark' ? 'dark' : 'standard'));

  function createMarkersLayer() {
    if (clusteringEnabled && typeof L.markerClusterGroup === 'function') {
      return L.markerClusterGroup({
        maxClusterRadius: 46,
        disableClusteringAtZoom: 15,
        showCoverageOnHover: false,
        iconCreateFunction: (cluster) => {
          const children = cluster.getAllChildMarkers();
          const hasCritical = children.some((m) => m._severity === 'high');
          return L.divIcon({
            html: `<div class="yn-cluster-badge ${hasCritical ? 'has-critical' : ''}">${cluster.getChildCount()}</div>`,
            className: 'yn-cluster-icon',
            iconSize: [40, 40]
          });
        }
      });
    }
    return L.layerGroup();
  }

  function rebuildMarkersLayer() {
    if (markersLayer) {
      map.removeLayer(markersLayer);
    }
    markersById.clear();
    markersLayer = createMarkersLayer().addTo(map);
  }

  rebuildMarkersLayer();

  // Helpers
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function timeAgo(timestamp) {
    const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (diffSec < 60) return 'az önce';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} dk önce`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} sa önce`;
    return `${Math.floor(diffHour / 24)} gün önce`;
  }

  function showToast(message, variant = 'default') {
    const el = document.createElement('div');
    el.className = variant === 'critical' ? 'toast toast-critical' : 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function loadProfile() {
    try {
      const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
      return { points: p.points || 0, contributions: p.contributions || 0 };
    } catch (_) {
      return { points: 0, contributions: 0 };
    }
  }

  function getTrustRank(points) {
    if (points >= 120) return 'Şehir Muhafızı';
    if (points >= 50) return 'Yol Rehberi';
    if (points >= 15) return 'Aktif Sürücü';
    return 'Gözlemci';
  }

  function renderTrustBar() {
    if (!trustBadgeText || !trustContribText) return;
    const profile = loadProfile();
    trustBadgeText.textContent = `⭐ ${profile.points} Puan • ${getTrustRank(profile.points)}`;
    trustContribText.textContent = `${profile.contributions} katkı`;
  }

  function awardPoints(points) {
    const profile = loadProfile();
    const next = {
      points: profile.points + points,
      contributions: profile.contributions + 1
    };
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch (_) {
      // ignore storage errors
    }
    renderTrustBar();
  }

  function checkWatchZoneAlert(inc) {
    if (!watchZoneCenter || inc.severity !== 'high') return;
    const dist = distanceMeters(watchZoneCenter.lat, watchZoneCenter.lng, inc.lat, inc.lng);
    if (dist > WATCH_RADIUS_M) return;

    const msg = `🚨 Takip bölgenizde (${Math.round(dist)}m) kritik olay: ${inc.road}`;
    showToast(msg, 'critical');
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('YolNabız Kritik Uyarı', { body: `${inc.road}: ${inc.description}` });
      } catch (_) {
        // ignore notification errors
      }
    }
  }

  function getBaseTtlMs(severity) {
    return severity === 'high' ? CRITICAL_TTL_MS : DEFAULT_TTL_MS;
  }

  function isIncidentActive(inc) {
    if (inc.resolved) return false;
    if (inc.expiresAt && inc.expiresAt <= Date.now()) return false;
    return true;
  }

  function getRemainingMinutes(inc) {
    const expiry = inc.expiresAt || inc.createdAt + getBaseTtlMs(inc.severity);
    return Math.max(0, Math.ceil((expiry - Date.now()) / 60000));
  }

  function getFreshnessPercent(inc) {
    const total = getBaseTtlMs(inc.severity);
    const expiry = inc.expiresAt || inc.createdAt + total;
    const left = Math.max(0, expiry - Date.now());
    return Math.min(100, Math.max(4, Math.round((left / total) * 100)));
  }

  function distanceMeters(lat1, lng1, lat2, lng2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function normalizeIncident(inc) {
    return {
      ...inc,
      updates: Array.isArray(inc.updates) ? inc.updates : [],
      expiresAt: inc.expiresAt || inc.createdAt + getBaseTtlMs(inc.severity)
    };
  }

  function generateDemoIncidents() {
    const now = Date.now();
    return [
      {
        id: 'demo-1',
        type: 'accident',
        severity: 'high',
        description: 'Köprü girişinde 3 araçlı maddi hasarlı kaza. Sol iki şerit kapalı, ekipler yönlendirme yapıyor.',
        road: '15 Temmuz Şehitler Köprüsü',
        reporter: 'Mert K.',
        lat: 41.0451,
        lng: 29.0342,
        confirmations: 14,
        resolved: false,
        createdAt: now - 7 * 60 * 1000,
        expiresAt: now + 83 * 60 * 1000,
        updates: [
          {
            id: 'upd-1',
            author: 'Ayşe D.',
            text: 'Çekici olay yerine ulaştı, sağ şeritten yavaş geçiş veriliyor.',
            createdAt: now - 3 * 60 * 1000
          }
        ]
      },
      {
        id: 'demo-2',
        type: 'traffic',
        severity: 'medium',
        description: 'Barbaros Bulvarı iniş yönünde yoğunluk var, ortalama hız 15 km/s.',
        road: 'Beşiktaş / Barbaros Blv.',
        reporter: 'Selin Y.',
        lat: 41.0485,
        lng: 29.0077,
        confirmations: 8,
        resolved: false,
        createdAt: now - 16 * 60 * 1000,
        expiresAt: now + 44 * 60 * 1000,
        updates: [
          {
            id: 'upd-2',
            author: 'Kerem Ö.',
            text: 'Yıldız ışıklardan sonra akış kısmen açılıyor.',
            createdAt: now - 5 * 60 * 1000
          }
        ]
      },
      {
        id: 'demo-3',
        type: 'roadwork',
        severity: 'medium',
        description: 'Asfalt yenileme çalışması nedeniyle sağ şerit daraltıldı.',
        road: 'Kadıköy / Bağdat Cad.',
        reporter: 'Anonim',
        lat: 40.9698,
        lng: 29.0642,
        confirmations: 5,
        resolved: false,
        createdAt: now - 34 * 60 * 1000,
        expiresAt: now + 35 * 60 * 1000,
        updates: []
      },
      {
        id: 'demo-4',
        type: 'hazard',
        severity: 'high',
        description: 'Sağ şeritte derin çukur ve gevşek taşlar var, gece fark etmek zor.',
        road: 'Taksim / Tarlabaşı Blv.',
        reporter: 'Emre T.',
        lat: 41.0365,
        lng: 28.9781,
        confirmations: 11,
        resolved: false,
        createdAt: now - 48 * 60 * 1000,
        expiresAt: now + 42 * 60 * 1000,
        updates: []
      },
      {
        id: 'demo-5',
        type: 'police',
        severity: 'low',
        description: 'Rutin trafik kontrol noktası mevcut, belgelerinizi hazır bulundurun.',
        road: 'Üsküdar Sahil Yolu',
        reporter: 'Deniz A.',
        lat: 41.0268,
        lng: 29.0156,
        confirmations: 6,
        resolved: false,
        createdAt: now - 22 * 60 * 1000,
        expiresAt: now + 38 * 60 * 1000,
        updates: []
      },
      {
        id: 'demo-6',
        type: 'weather',
        severity: 'medium',
        description: 'Alt geçit çıkışında su birikintisi oluştu, sağ şeritte kayma riski var.',
        road: 'E-5 Mecidiyeköy',
        reporter: 'Can B.',
        lat: 41.0668,
        lng: 28.9953,
        confirmations: 4,
        resolved: false,
        createdAt: now - 40 * 60 * 1000,
        expiresAt: now + 24 * 60 * 1000,
        updates: []
      }
    ];
  }

  function loadIncidents() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(normalizeIncident);
      }
    } catch (_) {
      // ignore storage errors
    }
    const seeded = generateDemoIncidents();
    saveIncidents(seeded, false);
    return seeded;
  }

  function saveIncidents(nextList, broadcast = true) {
    incidents = nextList;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(incidents));
    } catch (_) {
      // ignore quota errors
    }
    if (broadcast && syncChannel) {
      syncChannel.postMessage({ type: 'SYNC_INCIDENTS', timestamp: Date.now() });
    }
  }

  // AI-like lightweight local classifier & NLP tag extractor
  const TAG_RULES = [
    { tag: '#ŞeritKapalı', words: ['şerit', 'serit', 'kapalı', 'kapali', 'daraltıldı'] },
    { tag: '#EkipYönlendirmesi', words: ['ekip', 'polis', 'ambulans', 'çekici', 'cekici', 'itfaiye'] },
    { tag: '#KayganZemin', words: ['su birikintisi', 'buz', 'kaygan', 'yağ', 'yagmur', 'kar'] },
    { tag: '#YüksekGecikme', words: ['kilit', 'durdu', 'zincirleme', '15 km', 'yoğunluk', 'kuyruk'] },
    { tag: '#GeceRiski', words: ['çukur', 'cukur', 'gece', 'karanlık', 'taş', 'tas'] }
  ];

  function extractIncidentTags(text, severity) {
    const lower = String(text || '').toLowerCase();
    const tags = [];
    for (const rule of TAG_RULES) {
      if (rule.words.some((w) => lower.includes(w))) {
        tags.push(rule.tag);
      }
    }
    if (severity === 'high' && !tags.includes('#YüksekGecikme')) {
      tags.push('~20+ dk gecikme');
    } else if (severity === 'medium' && tags.length === 0) {
      tags.push('~10 dk gecikme');
    }
    return tags.slice(0, 3);
  }

  function analyzeDescription(text) {
    const lower = text.toLowerCase();
    if (lower.trim().length < 5) return null;

    let bestType = null;
    let bestScore = 0;

    for (const cat of Object.values(CATEGORIES)) {
      let score = 0;
      for (const kw of cat.keywords) {
        if (lower.includes(kw)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestType = cat.id;
      }
    }

    let suggestedSeverity = null;
    if (CRITICAL_WORDS.some((w) => lower.includes(w))) {
      suggestedSeverity = 'high';
    } else if (LOW_WORDS.some((w) => lower.includes(w))) {
      suggestedSeverity = 'low';
    }

    const tags = extractIncidentTags(text, suggestedSeverity || 'medium');
    if (!bestType && !suggestedSeverity && tags.length === 0) return null;
    return { type: bestType, severity: suggestedSeverity, tags };
  }

  function buildLocalAiBriefing(active) {
    if (active.length === 0) {
      return {
        risk: 'Düşük',
        riskClass: '',
        summary: 'Haritada aktif olay görünmüyor. Tüm ana arterler açık görünüyor.'
      };
    }

    const critical = active.filter((i) => i.severity === 'high');
    const medium = active.filter((i) => i.severity === 'medium');
    const counts = {};
    for (const inc of active) {
      counts[inc.type] = (counts[inc.type] || 0) + 1;
    }
    const topTypeId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const topCat = CATEGORIES[topTypeId]?.label || 'Olay';

    const hotspots = (critical.length > 0 ? critical : active)
      .slice(0, 2)
      .map((i) => (i.road || 'Bilinmeyen bölge').split('/')[0].trim());

    if (critical.length >= 2) {
      return {
        risk: 'Kritik Yoğunluk',
        riskClass: 'risk-high',
        summary: `${active.length} aktif olayın ${critical.length} tanesi kritik seviyede (${hotspots.join(', ')}). Baskın durum: ${topCat}; alternatif güzergâh önerilir.`
      };
    }
    if (critical.length === 1 || medium.length >= 2) {
      return {
        risk: 'Orta Risk',
        riskClass: 'risk-medium',
        summary: `${hotspots.join(' ve ')} çevresinde dikkat gerektiren ${active.length} aktif bildirim var. En sık görülen durum: ${topCat}.`
      };
    }
    return {
      risk: 'Akıcı',
      riskClass: '',
      summary: `Bölgede ${active.length} düşük öncelikli bildirim var; genel trafik akışı normal seyrediyor.`
    };
  }

  function renderAiBriefing(forceRemote = false) {
    if (!aiBriefingText || !aiRiskPill) return;
    const active = incidents.filter(isIncidentActive);
    const local = buildLocalAiBriefing(active);
    aiRiskPill.textContent = local.risk;
    aiRiskPill.className = `ai-risk-pill ${local.riskClass}`;
    aiBriefingText.textContent = local.summary;

    const prefs = loadPrefs();
    if (forceRemote && prefs.geminiKey && active.length > 0) {
      aiBriefingText.textContent = 'Gemini ile canlı şehir özeti hazırlanıyor...';
      const contextLines = active
        .slice(0, 8)
        .map((i) => `- [${CATEGORIES[i.type]?.label || i.type} / ${i.severity}] ${i.road}: ${i.description}`)
        .join('\n');

      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(prefs.geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Sen YolNabız canlı trafik asistanısın. Aşağıdaki aktif bildirimlere göre sürücülere tek paragraflık (en fazla 2 cümle) net Türkçe durum özeti ve tavsiye ver:\n${contextLines}`
                  }
                ]
              }
            ]
          })
        }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (reply) {
            aiBriefingText.textContent = reply;
            showToast('Gemini AI trafik özeti güncellendi.');
          } else {
            aiBriefingText.textContent = local.summary;
          }
        })
        .catch(() => {
          aiBriefingText.textContent = local.summary;
        });
    }
  }

  // Render Filter Chips & Modal Selectors
  function renderCategoryChips() {
    const active = incidents.filter(isIncidentActive);
    let html = `<button class="chip ${activeCategory === 'all' ? 'active' : ''}" data-cat="all">Tümü (${active.length})</button>`;
    for (const cat of Object.values(CATEGORIES)) {
      const count = active.filter((i) => i.type === cat.id).length;
      html += `<button class="chip ${activeCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">${iconBadge(cat.id)} ${cat.label} (${count})</button>`;
    }
    categoryChips.innerHTML = html;

    categoryChips.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat;
        renderAll();
      });
    });
  }

  function renderTypeSelector() {
    typeSelector.innerHTML = Object.values(CATEGORIES)
      .map(
        (cat) => `
        <button type="button" class="type-option ${selectedType === cat.id ? 'active' : ''}" data-type="${cat.id}">
          ${iconBadge(cat.id)}
          <span>${cat.label}</span>
        </button>`
      )
      .join('');

    typeSelector.querySelectorAll('.type-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedType = btn.dataset.type;
        renderTypeSelector();
      });
    });
  }

  function updateSeverityButtons() {
    severitySelector.querySelectorAll('.sev-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.severity === selectedSeverity);
    });
  }

  // Build Marker & Popup
  function createPinIcon(incident) {
    const cat = CATEGORIES[incident.type] || CATEGORIES.hazard;
    const isCritical = incident.severity === 'high';
    const svg = ICONS[cat.id] || ICONS.hazard;
    return L.divIcon({
      className: '',
      html: `<div class="pin-marker ${isCritical ? 'critical' : ''}" style="--pin-color:${cat.color};">${svg}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18]
    });
  }

  function confirmIncident(id) {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    target.confirmations = (target.confirmations || 0) + 1;
    target.expiresAt = Math.max(target.expiresAt || Date.now(), Date.now()) + CONFIRM_EXTEND_MS;
    saveIncidents([...incidents]);
    cloudUpdateIncident(target.id, {
      confirmations: target.confirmations,
      expires_at: new Date(target.expiresAt).toISOString()
    });
    awardPoints(5);
    renderAll();
    showToast('Bildirim doğrulandı (+5 puan, +20 dk süre)!');
  }

  function resolveIncident(id) {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    target.resolved = true;
    saveIncidents([...incidents]);
    cloudUpdateIncident(target.id, { resolved: true });
    awardPoints(10);
    if (activeDetailId === id) closeDetailModal();
    renderAll();
    map.closePopup();
    showToast('Olay çözüldü işaretlendi (+10 puan).');
  }

  function handlePopupAction(action, id) {
    if (action === 'confirm') confirmIncident(id);
    else if (action === 'resolve') resolveIncident(id);
    else if (action === 'detail') openDetailModal(id);
  }

  function buildPopupElement(inc) {
    const cat = CATEGORIES[inc.type] || CATEGORIES.hazard;
    const sev = SEVERITY_META[inc.severity] || SEVERITY_META.medium;
    const updateCount = (inc.updates || []).length;
    const ttlMin = getRemainingMinutes(inc);
    const wrapper = document.createElement('div');
    wrapper.className = 'popup-box';
    wrapper.innerHTML = `
      <div class="popup-head">
        <span class="popup-title" style="color:${cat.color};">${iconBadge(cat.id)} ${escapeHtml(cat.label)}</span>
        <span class="sev-badge sev-${escapeHtml(inc.severity)}">${escapeHtml(sev.label)}</span>
      </div>
      <p class="popup-desc">${escapeHtml(inc.description)}</p>
      <div class="popup-meta">
        📍 ${escapeHtml(inc.road || 'Belirtilmedi')}<br/>
        👤 ${escapeHtml(inc.reporter || 'Anonim')} • ${timeAgo(inc.createdAt)} • ⏳ ${ttlMin} dk
      </div>
      <div class="popup-actions">
        <button type="button" class="popup-btn" data-action="confirm">
          👍 Hala var (${inc.confirmations})
        </button>
        <button type="button" class="popup-btn" data-action="detail">
          💬 Detay (${updateCount})
        </button>
        <button type="button" class="popup-btn resolve" data-action="resolve">
          ✓ Çözüldü
        </button>
      </div>
    `;

    wrapper.querySelectorAll('.popup-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handlePopupAction(btn.dataset.action, inc.id);
      });
    });
    return wrapper;
  }

  function getFilteredIncidents() {
    const list = incidents.filter(
      (i) => isIncidentActive(i) && (activeCategory === 'all' || i.type === activeCategory)
    );

    if (sortMode === 'severity') {
      list.sort((a, b) => {
        const diff = (SEVERITY_META[b.severity]?.rank || 0) - (SEVERITY_META[a.severity]?.rank || 0);
        return diff !== 0 ? diff : b.createdAt - a.createdAt;
      });
    } else if (sortMode === 'votes') {
      list.sort((a, b) => b.confirmations - a.confirmations || b.createdAt - a.createdAt);
    } else if (sortMode === 'expiring') {
      list.sort((a, b) => getRemainingMinutes(a) - getRemainingMinutes(b));
    } else {
      list.sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }

  function renderMarkers(filtered) {
    const visibleIds = new Set(filtered.map((i) => i.id));

    for (const [id, marker] of markersById.entries()) {
      if (!visibleIds.has(id)) {
        markersLayer.removeLayer(marker);
        markersById.delete(id);
      }
    }

    for (const inc of filtered) {
      const iconKey = `${inc.type}-${inc.severity}`;
      if (markersById.has(inc.id)) {
        const marker = markersById.get(inc.id);
        marker._severity = inc.severity;
        if (marker._iconKey !== iconKey) {
          marker.setIcon(createPinIcon(inc));
          marker._iconKey = iconKey;
          if (typeof markersLayer.refreshClusters === 'function') {
            markersLayer.refreshClusters(marker);
          }
        }
        if (marker.isPopupOpen()) {
          const popupEl = marker.getPopup()?.getElement();
          const confirmBtn = popupEl?.querySelector('[data-action="confirm"]');
          if (confirmBtn) {
            confirmBtn.textContent = `👍 Hala var (${inc.confirmations})`;
          }
          const detailBtn = popupEl?.querySelector('[data-action="detail"]');
          if (detailBtn) {
            detailBtn.textContent = `💬 Detay (${(inc.updates || []).length})`;
          }
        } else {
          marker.setPopupContent(buildPopupElement(inc));
        }
      } else {
        const marker = L.marker([inc.lat, inc.lng], { icon: createPinIcon(inc) });
        marker._iconKey = iconKey;
        marker._severity = inc.severity;
        marker.bindPopup(buildPopupElement(inc));
        markersLayer.addLayer(marker);
        markersById.set(inc.id, marker);
      }
    }
  }

  function renderHeatmap(filtered) {
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }
    if (!heatmapEnabled || typeof L.heatLayer !== 'function' || filtered.length === 0) return;

    const points = filtered.map((inc) => {
      const base = inc.severity === 'high' ? 0.95 : inc.severity === 'medium' ? 0.65 : 0.35;
      const boost = Math.min(0.25, (inc.confirmations || 1) * 0.02);
      return [inc.lat, inc.lng, Math.min(1, base + boost)];
    });

    heatLayer = L.heatLayer(points, {
      radius: 34,
      blur: 24,
      maxZoom: 15,
      gradient: { 0.25: '#38bdf8', 0.55: '#f59e0b', 0.85: '#ef4444' }
    }).addTo(map);
  }

  function focusIncidentMarker(inc, minZoom = 15) {
    const marker = markersById.get(inc.id);
    if (!marker) {
      map.flyTo([inc.lat, inc.lng], minZoom, { duration: 0.6 });
      return;
    }
    if (typeof markersLayer.zoomToShowLayer === 'function') {
      markersLayer.zoomToShowLayer(marker, () => {
        map.panTo([inc.lat, inc.lng]);
        marker.openPopup();
      });
    } else {
      map.flyTo([inc.lat, inc.lng], Math.max(map.getZoom(), minZoom), { duration: 0.6 });
      setTimeout(() => marker.openPopup(), 320);
    }
  }

  function renderFeed(filtered) {
    if (filtered.length === 0) {
      incidentFeed.innerHTML = `<div class="empty-state">Bu filtrede aktif olay yok.<br/>Yeni bir olay bildirmek için haritayı kullan.</div>`;
      return;
    }

    incidentFeed.innerHTML = filtered
      .map((inc) => {
        const cat = CATEGORIES[inc.type] || CATEGORIES.hazard;
        const sev = SEVERITY_META[inc.severity] || SEVERITY_META.medium;
        const updatesCount = (inc.updates || []).length;
        const ttlMin = getRemainingMinutes(inc);
        const tags = Array.isArray(inc.tags) && inc.tags.length > 0
          ? inc.tags
          : extractIncidentTags(inc.description, inc.severity);
        const tagHtml = tags.length
          ? `<div class="tag-row">${tags.map((t) => `<span class="ai-tag">${escapeHtml(t)}</span>`).join('')}</div>`
          : '';
        return `
          <article class="incident-card" data-id="${escapeHtml(inc.id)}">
            <div class="incident-card-top">
              <span class="type-pill" style="background:${cat.softBg}; color:${cat.color};">
                ${iconBadge(cat.id)} ${escapeHtml(cat.label)}
              </span>
              <span class="sev-badge sev-${escapeHtml(inc.severity)}">${escapeHtml(sev.label)}</span>
            </div>
            <p class="incident-desc">${escapeHtml(inc.description)}</p>
            ${tagHtml}
            <div class="incident-meta">
              <span>📍 ${escapeHtml(inc.road || 'Konum pini')}</span>
              <span>👍 ${inc.confirmations} • 💬 ${updatesCount} • ⏳ ${ttlMin} dk</span>
            </div>
          </article>
        `;
      })
      .join('');

    incidentFeed.querySelectorAll('.incident-card').forEach((card) => {
      card.addEventListener('click', () => {
        const inc = incidents.find((i) => i.id === card.dataset.id);
        if (!inc) return;
        sidebar.classList.remove('open');
        focusIncidentMarker(inc, 15);
      });
    });
  }

  function renderStats() {
    const active = incidents.filter(isIncidentActive);
    statActive.textContent = String(active.length);
    statCritical.textContent = String(active.filter((i) => i.severity === 'high').length);
    statConfirmations.textContent = String(active.reduce((sum, i) => sum + (i.confirmations || 0), 0));
  }

  function renderDetailModal() {
    if (!activeDetailId || detailModal.hidden) return;
    const inc = incidents.find((i) => i.id === activeDetailId);
    if (!inc || !isIncidentActive(inc)) {
      closeDetailModal();
      return;
    }

    const cat = CATEGORIES[inc.type] || CATEGORIES.hazard;
    const sev = SEVERITY_META[inc.severity] || SEVERITY_META.medium;
    const pct = getFreshnessPercent(inc);
    const ttlMin = getRemainingMinutes(inc);
    const updates = inc.updates || [];

    detailBadges.innerHTML = `
      <span class="type-pill" style="background:${cat.softBg}; color:${cat.color};">
        ${iconBadge(cat.id)} ${escapeHtml(cat.label)}
      </span>
      <span class="sev-badge sev-${escapeHtml(inc.severity)}">${escapeHtml(sev.label)}</span>
    `;
    detailTitle.textContent = inc.road || 'Olay Detayı';
    detailMeta.textContent = `${inc.reporter || 'Anonim'} • ${timeAgo(inc.createdAt)} • ${inc.lat.toFixed(4)}, ${inc.lng.toFixed(4)}`;
    detailDesc.textContent = inc.description;
    detailTtlLabel.textContent = `${ttlMin} dk kaldı (%${pct})`;
    detailTtlFill.style.width = `${pct}%`;
    detailTtlFill.style.background = pct > 50 ? 'var(--success)' : pct > 25 ? 'var(--warning)' : 'var(--danger)';

    detailConfirmBtn.textContent = `👍 Hala var (${inc.confirmations})`;
    detailUpdateCount.textContent = `${updates.length} güncelleme`;

    if (updates.length === 0) {
      detailUpdatesList.innerHTML = '<div class="timeline-empty">Henüz durum güncellemesi eklenmemiş. İlk bilgiyi sen paylaş!</div>';
    } else {
      detailUpdatesList.innerHTML = updates
        .slice()
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(
          (u) => `
          <div class="timeline-item">
            <div class="timeline-item-head">
              <strong>${escapeHtml(u.author || 'Anonim')}</strong>
              <span>${timeAgo(u.createdAt)}</span>
            </div>
            <div>${escapeHtml(u.text)}</div>
          </div>`
        )
        .join('');
    }
  }

  function openDetailModal(id) {
    activeDetailId = id;
    detailModal.hidden = false;
    detailCommentInput.value = '';
    renderDetailModal();
  }

  function closeDetailModal() {
    detailModal.hidden = true;
    activeDetailId = null;
  }

  function renderAll() {
    renderCategoryChips();
    renderStats();
    renderAiBriefing(false);
    const filtered = getFilteredIncidents();
    renderMarkers(filtered);
    renderHeatmap(filtered);
    renderFeed(filtered);
    renderDetailModal();
  }

  // Pick Mode & Modal
  function setPickMode(enabled) {
    pickMode = enabled;
    pickBanner.hidden = !enabled;
    mapWrapper.classList.toggle('pick-mode', enabled);
    if (enabled) sidebar.classList.remove('open');
  }

  function findNearbyDuplicate(latlng) {
    let closest = null;
    let closestDist = Infinity;
    for (const inc of incidents) {
      if (!isIncidentActive(inc)) continue;
      const dist = distanceMeters(latlng.lat, latlng.lng, inc.lat, inc.lng);
      if (dist <= DUPLICATE_RADIUS_M && dist < closestDist) {
        closest = inc;
        closestDist = dist;
      }
    }
    return closest ? { incident: closest, distance: Math.round(closestDist) } : null;
  }

  function openReportModal(latlng) {
    pendingLatLng = latlng;
    modalCoords.textContent = `Koordinat: ${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`;
    incidentDesc.value = '';
    roadName.value = '';
    aiHint.hidden = true;
    aiSuggestion = null;
    selectedType = 'accident';
    selectedSeverity = 'medium';

    const nearby = findNearbyDuplicate(latlng);
    if (nearby) {
      nearbyDuplicateId = nearby.incident.id;
      const cat = CATEGORIES[nearby.incident.type] || CATEGORIES.hazard;
      duplicateText.textContent = `${nearby.distance}m yakında "${cat.label}": ${nearby.incident.road || nearby.incident.description.slice(0, 45)}`;
      duplicateHint.hidden = false;
    } else {
      nearbyDuplicateId = null;
      duplicateHint.hidden = true;
    }

    renderTypeSelector();
    updateSeverityButtons();
    reportModal.hidden = false;
    setTimeout(() => incidentDesc.focus(), 60);

    // Best-effort reverse geocode for road name
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latlng.lat}&lon=${latlng.lng}&zoom=16&accept-language=tr`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || roadName.value.trim() !== '') return;
        const addr = data.address || {};
        const label = [addr.road || addr.neighbourhood || addr.suburb, addr.city_district || addr.town]
          .filter(Boolean)
          .join(' / ');
        if (label) roadName.value = label;
      })
      .catch(() => {
        // offline fallback: user can type road name manually
      });
  }

  function closeReportModal() {
    reportModal.hidden = true;
    pendingLatLng = null;
  }

  // Events
  map.on('click', (e) => {
    if (!pickMode) return;
    setPickMode(false);
    openReportModal(e.latlng);
  });

  startReportBtn.addEventListener('click', () => setPickMode(true));
  cancelPickBtn.addEventListener('click', () => setPickMode(false));

  closeModalBtn.addEventListener('click', closeReportModal);
  cancelModalBtn.addEventListener('click', closeReportModal);
  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) closeReportModal();
  });

  severitySelector.querySelectorAll('.sev-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedSeverity = btn.dataset.severity;
      updateSeverityButtons();
    });
  });

  incidentDesc.addEventListener('input', () => {
    const result = analyzeDescription(incidentDesc.value);
    if (!result) {
      aiHint.hidden = true;
      aiSuggestion = null;
      return;
    }
    aiSuggestion = result;
    const parts = [];
    if (result.type && CATEGORIES[result.type]) {
      parts.push(`Tür: ${CATEGORIES[result.type].label}`);
    }
    if (result.severity && SEVERITY_META[result.severity]) {
      parts.push(`Şiddet: ${SEVERITY_META[result.severity].label}`);
    }
    if (result.tags && result.tags.length > 0) {
      parts.push(result.tags.join(' '));
    }
    aiHintText.textContent = parts.join(' • ');
    aiHint.hidden = parts.length === 0;
  });

  applyAiBtn.addEventListener('click', () => {
    if (!aiSuggestion) return;
    if (aiSuggestion.type) {
      selectedType = aiSuggestion.type;
      renderTypeSelector();
    }
    if (aiSuggestion.severity) {
      selectedSeverity = aiSuggestion.severity;
      updateSeverityButtons();
    }
    aiHint.hidden = true;
    showToast('AI önerisi uygulandı.');
  });

  reportForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!pendingLatLng) return;

    const newIncident = {
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: selectedType,
      severity: selectedSeverity,
      description: incidentDesc.value.trim(),
      road: roadName.value.trim() || 'Seçilen Konum',
      reporter: reporterName.value.trim() || 'Anonim',
      lat: pendingLatLng.lat,
      lng: pendingLatLng.lng,
      confirmations: 1,
      resolved: false,
      createdAt: Date.now(),
      expiresAt: Date.now() + getBaseTtlMs(selectedSeverity),
      tags: extractIncidentTags(incidentDesc.value.trim(), selectedSeverity),
      updates: []
    };

    saveIncidents([newIncident, ...incidents]);
    cloudInsertIncident(newIncident);
    awardPoints(15);
    activeCategory = 'all';
    closeReportModal();
    renderAll();
    checkWatchZoneAlert(newIncident);

    focusIncidentMarker(newIncident, 14);
    showToast('Olay yayınlandı (+15 puan)! Diğer sekmelerde anlık görünür.');
  });

  sortSelect.addEventListener('change', () => {
    sortMode = sortSelect.value;
    renderAll();
  });

  resetDemoBtn.addEventListener('click', () => {
    saveIncidents(generateDemoIncidents());
    activeCategory = 'all';
    renderAll();
    map.setView([41.0369, 28.9990], 12);
    showToast('Demo verileri yenilendi.');
  });

  // Geolocation
  locateBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Tarayıcın konum servisini desteklemiyor.');
      return;
    }
    showToast('Konumun alınıyor...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (userMarker) map.removeLayer(userMarker);
        userMarker = L.circleMarker([latitude, longitude], {
          radius: 8,
          fillColor: '#2563eb',
          color: '#ffffff',
          weight: 3,
          opacity: 1,
          fillOpacity: 1
        })
          .addTo(map)
          .bindPopup('Şu an buradasın');
        map.flyTo([latitude, longitude], 15, { duration: 0.8 });
      },
      () => showToast('Konum izni alınamadı.')
    );
  });

  // Search with Nominatim (debounced)
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    clearSearchBtn.hidden = q.length === 0;
    clearTimeout(searchTimer);

    if (q.length < 3) {
      searchResults.hidden = true;
      searchResults.innerHTML = '';
      return;
    }

    searchTimer = setTimeout(() => {
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=tr&countrycodes=tr&q=${encodeURIComponent(q)}`
      )
        .then((res) => (res.ok ? res.json() : []))
        .then((items) => {
          if (!items || items.length === 0) {
            searchResults.innerHTML = '<li>Sonuç bulunamadı</li>';
            searchResults.hidden = false;
            return;
          }
          searchResults.innerHTML = items
            .map(
              (item) =>
                `<li data-lat="${escapeHtml(item.lat)}" data-lon="${escapeHtml(item.lon)}">${escapeHtml(item.display_name)}</li>`
            )
            .join('');
          searchResults.hidden = false;

          searchResults.querySelectorAll('li[data-lat]').forEach((li) => {
            li.addEventListener('click', () => {
              const lat = parseFloat(li.dataset.lat);
              const lon = parseFloat(li.dataset.lon);
              map.flyTo([lat, lon], 15, { duration: 0.7 });
              searchResults.hidden = true;
              searchInput.value = li.textContent.split(',')[0];
              sidebar.classList.remove('open');
            });
          });
        })
        .catch(() => {
          searchResults.hidden = true;
        });
    }, 350);
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.hidden = true;
    searchResults.hidden = true;
    searchResults.innerHTML = '';
  });

  // Mobile sidebar toggles
  openSidebarBtn.addEventListener('click', () => sidebar.classList.add('open'));
  closeSidebarBtn.addEventListener('click', () => sidebar.classList.remove('open'));

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const nextTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme);
      const nextLayer = nextTheme === 'dark' ? 'dark' : 'standard';
      applyMapLayer(nextLayer);
      savePrefs({ theme: nextTheme, mapLayer: nextLayer });
    });
  }

  if (mapLayerSelect) {
    mapLayerSelect.addEventListener('change', () => {
      const layer = mapLayerSelect.value;
      applyMapLayer(layer);
      savePrefs({ mapLayer: layer });
    });
  }

  if (clusterToggleBtn) {
    clusterToggleBtn.addEventListener('click', () => {
      clusteringEnabled = !clusteringEnabled;
      clusterToggleBtn.classList.toggle('active', clusteringEnabled);
      rebuildMarkersLayer();
      renderAll();
      showToast(clusteringEnabled ? 'Pin kümeleme açıldı.' : 'Pin kümeleme kapatıldı.');
    });
  }

  if (heatmapToggleBtn) {
    heatmapToggleBtn.addEventListener('click', () => {
      heatmapEnabled = !heatmapEnabled;
      heatmapToggleBtn.classList.toggle('active', heatmapEnabled);
      renderHeatmap(getFilteredIncidents());
      showToast(heatmapEnabled ? 'Isı haritası katmanı açıldı.' : 'Isı haritası kapatıldı.');
    });
  }

  confirmDuplicateBtn.addEventListener('click', () => {
    if (!nearbyDuplicateId) return;
    const id = nearbyDuplicateId;
    closeReportModal();
    confirmIncident(id);
    const inc = incidents.find((i) => i.id === id);
    if (inc) focusIncidentMarker(inc, 15);
  });

  closeDetailBtn.addEventListener('click', closeDetailModal);
  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeDetailModal();
  });
  detailConfirmBtn.addEventListener('click', () => {
    if (activeDetailId) confirmIncident(activeDetailId);
  });
  detailResolveBtn.addEventListener('click', () => {
    if (activeDetailId) resolveIncident(activeDetailId);
  });

  detailCommentForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeDetailId) return;
    const text = detailCommentInput.value.trim();
    if (!text) return;
    const target = incidents.find((i) => i.id === activeDetailId);
    if (!target) return;

    const update = {
      id: `upd-${Date.now()}`,
      author: reporterName.value.trim() || 'Kullanıcı',
      text,
      createdAt: Date.now()
    };
    target.updates = [...(target.updates || []), update];
    target.expiresAt = Math.max(target.expiresAt || Date.now(), Date.now()) + COMMENT_EXTEND_MS;
    detailCommentInput.value = '';
    saveIncidents([...incidents]);
    cloudInsertUpdate(target.id, update, target.expiresAt);
    awardPoints(5);
    renderAll();
    showToast('Durum güncellemesi eklendi (+5 puan).');
  });

  if (refreshAiBriefBtn) {
    refreshAiBriefBtn.addEventListener('click', () => {
      renderAiBriefing(true);
      showToast('AI brifingi güncellendi.');
    });
  }

  if (voiceReportBtn) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    voiceReportBtn.addEventListener('click', () => {
      if (!SpeechRec) {
        showToast('Tarayıcın sesle yazdırmayı (Web Speech API) desteklemiyor.');
        return;
      }
      const recognition = new SpeechRec();
      recognition.lang = 'tr-TR';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      voiceReportBtn.classList.add('recording');
      voiceReportBtn.textContent = '🔴 Dinleniyor...';

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          incidentDesc.value = incidentDesc.value
            ? `${incidentDesc.value.trim()} ${transcript}`
            : transcript;
          incidentDesc.dispatchEvent(new Event('input'));
        }
      };
      recognition.onerror = () => {
        showToast('Ses alınamadı, lütfen mikrofon iznini kontrol et.');
      };
      recognition.onend = () => {
        voiceReportBtn.classList.remove('recording');
        voiceReportBtn.textContent = '🎙️ Sesle Yazdır';
      };
      recognition.start();
    });
  }

  const SIM_POOL = [
    {
      type: 'accident',
      severity: 'high',
      description: 'Haliç Köprüsü güney şeritte araç arızası ve zincirleme kaza, trafik durma noktasında.',
      road: 'Haliç Köprüsü / E-5',
      reporter: 'Simülasyon • Kaan E.',
      lat: 41.0397,
      lng: 28.9408
    },
    {
      type: 'traffic',
      severity: 'medium',
      description: 'Levent Büyükdere Caddesi çıkışında yoğunluk artıyor, ortalama hız 12 km/s.',
      road: 'Levent / Büyükdere Cad.',
      reporter: 'Simülasyon • Zeynep M.',
      lat: 41.0789,
      lng: 29.0112
    },
    {
      type: 'hazard',
      severity: 'high',
      description: 'TEM Kavacık bağlantısında yola dökülen yük nedeniyle sağ şerit kapalı.',
      road: 'Kavacık TEM Bağlantısı',
      reporter: 'Simülasyon • Burak S.',
      lat: 41.0894,
      lng: 29.0938
    },
    {
      type: 'weather',
      severity: 'medium',
      description: 'Sahil yolunda yoğun yağış ve su birikintisi var, görüş mesafesi düştü.',
      road: 'Bakırköy Sahil Yolu',
      reporter: 'Simülasyon • Elif N.',
      lat: 40.9746,
      lng: 28.8753
    }
  ];

  function runSimulationTick() {
    const active = incidents.filter(isIncidentActive);
    if (simIndex < SIM_POOL.length || active.length === 0) {
      const tpl = SIM_POOL[simIndex % SIM_POOL.length];
      simIndex += 1;
      const jitterLat = (Math.random() - 0.5) * 0.008;
      const jitterLng = (Math.random() - 0.5) * 0.008;
      const inc = {
        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: tpl.type,
        severity: tpl.severity,
        description: tpl.description,
        road: tpl.road,
        reporter: tpl.reporter,
        lat: tpl.lat + jitterLat,
        lng: tpl.lng + jitterLng,
        confirmations: 1,
        resolved: false,
        createdAt: Date.now(),
        expiresAt: Date.now() + getBaseTtlMs(tpl.severity),
        tags: extractIncidentTags(tpl.description, tpl.severity),
        updates: []
      };
      saveIncidents([inc, ...incidents]);
      renderAll();
      showToast(`⚡ Canlı akış: ${inc.road} (${CATEGORIES[inc.type].label})`);
      checkWatchZoneAlert(inc);
      return;
    }

    const pick = active[Math.floor(Math.random() * active.length)];
    pick.confirmations = (pick.confirmations || 1) + 1;
    pick.expiresAt = Math.max(pick.expiresAt || Date.now(), Date.now()) + CONFIRM_EXTEND_MS;
    if ((pick.updates || []).length < 3) {
      pick.updates = [
        ...(pick.updates || []),
        {
          id: `sim-upd-${Date.now()}`,
          author: 'Canlı Kullanıcı',
          text: 'Bölgeden geçtim, durum hâlâ devam ediyor.',
          createdAt: Date.now()
        }
      ];
    }
    simIndex = 0;
    saveIncidents([...incidents]);
    renderAll();
    showToast(`⚡ Topluluk doğrulaması: ${pick.road} (+1)`);
  }

  if (simToggleBtn) {
    simToggleBtn.addEventListener('click', () => {
      if (simTimer) {
        clearInterval(simTimer);
        simTimer = null;
        simToggleBtn.classList.remove('active');
        showToast('Canlı simülasyon durduruldu.');
      } else {
        simToggleBtn.classList.add('active');
        showToast('Canlı simülasyon başlatıldı (her 7 sn yeni akış).');
        setTimeout(runSimulationTick, 1200);
        simTimer = setInterval(runSimulationTick, 7000);
      }
    });
  }

  if (watchZoneBtn) {
    watchZoneBtn.addEventListener('click', () => {
      if (watchZoneCircle) {
        map.removeLayer(watchZoneCircle);
        watchZoneCircle = null;
        watchZoneCenter = null;
        watchZoneBtn.classList.remove('active');
        showToast('Bölge takibi kapatıldı.');
        return;
      }
      const center = map.getCenter();
      watchZoneCenter = { lat: center.lat, lng: center.lng };
      watchZoneCircle = L.circle([center.lat, center.lng], {
        radius: WATCH_RADIUS_M,
        color: '#2563eb',
        fillColor: '#3b82f6',
        fillOpacity: 0.1,
        weight: 2,
        dashArray: '6 6'
      }).addTo(map);
      watchZoneBtn.classList.add('active');
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      showToast('3 km yarıçaplı kritik olay takibi açıldı!');
    });
  }

  // Optional Pluggable Supabase Realtime Sync Adapter
  function mapRowToIncident(row) {
    return {
      id: row.id,
      type: row.type,
      severity: row.severity,
      description: row.description,
      road: row.road,
      reporter: row.reporter,
      lat: row.lat,
      lng: row.lng,
      confirmations: row.confirmations || 1,
      resolved: Boolean(row.resolved),
      tags: Array.isArray(row.tags) ? row.tags : [],
      createdAt: new Date(row.created_at).getTime(),
      expiresAt: new Date(row.expires_at).getTime(),
      updates: Array.isArray(row.incident_updates)
        ? row.incident_updates.map((u) => ({
            id: u.id,
            author: u.author,
            text: u.text,
            createdAt: new Date(u.created_at).getTime()
          }))
        : []
    };
  }

  async function refreshFromSupabase() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
      .from('incidents')
      .select('*, incident_updates(*)')
      .eq('resolved', false)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      incidents = data.map(mapRowToIncident);
      renderAll();
    }
  }

  async function cloudInsertIncident(inc) {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
      .from('incidents')
      .insert({
        type: inc.type,
        severity: inc.severity,
        description: inc.description,
        road: inc.road,
        reporter: inc.reporter,
        lat: inc.lat,
        lng: inc.lng,
        confirmations: inc.confirmations,
        tags: inc.tags || [],
        expires_at: new Date(inc.expiresAt).toISOString()
      })
      .select('*, incident_updates(*)')
      .single();

    if (!error && data) {
      const mapped = mapRowToIncident(data);
      incidents = [mapped, ...incidents.filter((i) => i.id !== inc.id && i.id !== mapped.id)];
      renderAll();
    }
  }

  async function cloudUpdateIncident(id, patch) {
    if (!supabaseClient || !String(id).includes('-')) return;
    await supabaseClient.from('incidents').update(patch).eq('id', id);
  }

  async function cloudInsertUpdate(incidentId, update, newExpiresAt) {
    if (!supabaseClient) return;
    await supabaseClient.from('incident_updates').insert({
      incident_id: incidentId,
      author: update.author,
      text: update.text
    });
    await cloudUpdateIncident(incidentId, {
      expires_at: new Date(newExpiresAt).toISOString()
    });
  }

  async function initSupabaseFromPrefs() {
    const prefs = loadPrefs();
    if (!prefs.supabaseUrl || !prefs.supabaseKey) {
      if (supabaseChannel && supabaseClient) {
        supabaseClient.removeChannel(supabaseChannel);
      }
      supabaseClient = null;
      supabaseChannel = null;
      if (syncStatusText) syncStatusText.textContent = 'Mod: Yerel + Sekmeler Arası Canlı';
      return false;
    }

    try {
      if (syncStatusText) syncStatusText.textContent = 'Supabase bağlantısı kuruluyor...';
      const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
      supabaseClient = createClient(prefs.supabaseUrl, prefs.supabaseKey);
      await refreshFromSupabase();

      if (supabaseChannel) supabaseClient.removeChannel(supabaseChannel);
      supabaseChannel = supabaseClient
        .channel('yolnabiz-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, (payload) => {
          refreshFromSupabase();
          if (payload.eventType === 'INSERT' && payload.new) {
            checkWatchZoneAlert(mapRowToIncident(payload.new));
          }
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incident_updates' }, () => {
          refreshFromSupabase();
        })
        .subscribe();

      if (syncStatusText) syncStatusText.textContent = 'Mod: Supabase Bulut Realtime (Aktif)';
      return true;
    } catch (_) {
      supabaseClient = null;
      if (syncStatusText) syncStatusText.textContent = 'Bağlantı hatası — Yerel modda çalışıyor';
      return false;
    }
  }

  function openSettingsModal() {
    const prefs = loadPrefs();
    supabaseUrlInput.value = prefs.supabaseUrl || '';
    supabaseKeyInput.value = prefs.supabaseKey || '';
    geminiKeyInput.value = prefs.geminiKey || '';
    settingsModal.hidden = false;
  }

  function closeSettingsModal() {
    settingsModal.hidden = true;
  }

  if (openSettingsBtn) openSettingsBtn.addEventListener('click', openSettingsModal);
  if (closeSettingsBtn) closeSettingsBtn.addEventListener('click', closeSettingsModal);
  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) closeSettingsModal();
    });
  }

  if (settingsForm) {
    settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      savePrefs({
        supabaseUrl: supabaseUrlInput.value.trim(),
        supabaseKey: supabaseKeyInput.value.trim(),
        geminiKey: geminiKeyInput.value.trim()
      });
      const connected = await initSupabaseFromPrefs();
      closeSettingsModal();
      showToast(
        connected
          ? 'Supabase Bulut Realtime bağlantısı aktif!'
          : 'Ayarlar kaydedildi (Yerel mod / Gemini anahtarı güncellendi).'
      );
    });
  }

  if (resetCloudBtn) {
    resetCloudBtn.addEventListener('click', async () => {
      savePrefs({ supabaseUrl: '', supabaseKey: '', geminiKey: '' });
      supabaseUrlInput.value = '';
      supabaseKeyInput.value = '';
      geminiKeyInput.value = '';
      await initSupabaseFromPrefs();
      incidents = loadIncidents();
      renderAll();
      closeSettingsModal();
      showToast('Yerel demo moduna dönüldü.');
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!settingsModal.hidden) closeSettingsModal();
    else if (!detailModal.hidden) closeDetailModal();
    else if (!reportModal.hidden) closeReportModal();
    else if (pickMode) setPickMode(false);
  });

  // Periodic TTL & relative timestamp refresh
  setInterval(() => {
    renderAll();
  }, 30000);

  // Cross-tab Real-Time Sync
  if (syncChannel) {
    syncChannel.addEventListener('message', (event) => {
      if (event.data?.type === 'SYNC_INCIDENTS' && !supabaseClient) {
        incidents = loadIncidents();
        renderAll();
        showToast('Harita başka bir kullanıcı tarafından güncellendi.');
      }
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY && !supabaseClient) {
      incidents = loadIncidents();
      renderAll();
    }
  });

  // Initial Load
  incidents = loadIncidents();
  renderTypeSelector();
  renderTrustBar();
  renderAll();
  initSupabaseFromPrefs();
})();
