import type {
  CrisisCategory,
  CrisisIncident,
  CrisisLifecycle,
  CrisisSeverity,
  FieldUnit,
  SafeZone,
  UnitType
} from '../types/crisis';

export interface CategoryMeta {
  id: CrisisCategory;
  label: string;
  shortLabel: string;
  color: string;
  softBg: string;
  defaultRadiusM: number;
  triageWeight: number;
  preferredUnits: UnitType[];
  keywords: string[];
}

export const CRISIS_CATEGORIES: Record<CrisisCategory, CategoryMeta> = {
  collapse: {
    id: 'collapse',
    label: 'Enkaz / Yapısal Hasar',
    shortLabel: 'Enkaz',
    color: '#ef4444',
    softBg: 'rgba(239, 68, 68, 0.14)',
    defaultRadiusM: 280,
    triageWeight: 42,
    preferredUnits: ['afad', 'machinery', 'medical'],
    keywords: ['enkaz', 'çöktü', 'coktu', 'yıkım', 'yikim', 'göçük', 'gocuk', 'bina', 'mahsur', 'çatlak']
  },
  road_blocked: {
    id: 'road_blocked',
    label: 'Kapalı Koridor / Çökme',
    shortLabel: 'Kapalı Yol',
    color: '#f97316',
    softBg: 'rgba(249, 115, 22, 0.14)',
    defaultRadiusM: 240,
    triageWeight: 32,
    preferredUnits: ['machinery', 'afad'],
    keywords: ['kapalı', 'kapali', 'çökme', 'cokme', 'köprü', 'viyadük', 'geçit yok', 'engel', 'bariyer', 'kaza']
  },
  medical: {
    id: 'medical',
    label: 'Acil Sağlık / Yaralı',
    shortLabel: 'Medikal',
    color: '#ec4899',
    softBg: 'rgba(236, 72, 153, 0.14)',
    defaultRadiusM: 180,
    triageWeight: 40,
    preferredUnits: ['medical', 'afad'],
    keywords: ['yaralı', 'yarali', 'ambulans', 'kanama', 'acil', 'sağlık', 'saglik', 'tıbbi', 'kalp', 'nefes']
  },
  fire_gas: {
    id: 'fire_gas',
    label: 'Yangın / Gaz Sızıntısı',
    shortLabel: 'Yangın/Gaz',
    color: '#eab308',
    softBg: 'rgba(234, 179, 8, 0.15)',
    defaultRadiusM: 340,
    triageWeight: 38,
    preferredUnits: ['fire', 'afad', 'medical'],
    keywords: ['yangın', 'yangin', 'alev', 'duman', 'gaz', 'doğalgaz', 'patlama', 'koku', 'trafo']
  },
  flood_landslide: {
    id: 'flood_landslide',
    label: 'Sel / Heyelan',
    shortLabel: 'Sel/Heyelan',
    color: '#06b6d4',
    softBg: 'rgba(6, 182, 212, 0.14)',
    defaultRadiusM: 300,
    triageWeight: 30,
    preferredUnits: ['machinery', 'afad', 'logistics'],
    keywords: ['sel', 'su baskını', 'heyelan', 'toprak kayması', 'taşkın', 'dere', 'balçık']
  },
  shelter_need: {
    id: 'shelter_need',
    label: 'Barınma / Erzak İhtiyacı',
    shortLabel: 'Barınma/Erzak',
    color: '#8b5cf6',
    softBg: 'rgba(139, 92, 246, 0.14)',
    defaultRadiusM: 220,
    triageWeight: 24,
    preferredUnits: ['logistics', 'medical'],
    keywords: ['çadır', 'cadir', 'su', 'gıda', 'erzak', 'battaniye', 'barınma', 'jeneratör', 'ilaç']
  }
};

export const SEVERITY_META: Record<CrisisSeverity, { label: string; rank: number; score: number }> = {
  low: { label: 'Düşük', rank: 1, score: 12 },
  medium: { label: 'Orta', rank: 2, score: 24 },
  high: { label: 'Kritik', rank: 3, score: 36 }
};

export const LIFECYCLE_META: Record<CrisisLifecycle, { label: string; color: string }> = {
  reported: { label: 'Bildirildi', color: '#94a3b8' },
  verified: { label: 'Doğrulandı', color: '#3b82f6' },
  dispatched: { label: 'Ekip Yolda', color: '#f59e0b' },
  in_progress: { label: 'Müdahalede', color: '#8b5cf6' },
  conflicted: { label: 'Bilgi Çelişkili', color: '#f43f5e' },
  resolved: { label: 'Çözüldü', color: '#10b981' }
};

export const UNIT_TYPE_META: Record<UnitType, { label: string; short: string; color: string }> = {
  afad: { label: 'Arama & Kurtarma', short: 'AKUT/AFAD', color: '#ef4444' },
  medical: { label: 'Acil Medikal (112)', short: 'Medikal', color: '#ec4899' },
  fire: { label: 'İtfaiye & Kimyasal', short: 'İtfaiye', color: '#f97316' },
  machinery: { label: 'İş Makinesi / Yol Açma', short: 'Yol Açma', color: '#eab308' },
  logistics: { label: 'Lojistik & Erzak', short: 'Lojistik', color: '#8b5cf6' }
};

export const SAFE_ZONES: SafeZone[] = [
  {
    id: 'sz-1',
    name: 'Maçka Demokrasi Parkı Toplanma Üssü',
    district: 'Şişli / Beşiktaş',
    lat: 41.0454,
    lng: 28.9946,
    capacity: 6500,
    occupancy: 1420,
    hasMedical: true,
    hasPower: true,
    hasWater: true
  },
  {
    id: 'sz-2',
    name: 'Yoğurtçu Parkı Kriz Merkezi',
    district: 'Kadıköy',
    lat: 40.9855,
    lng: 29.0322,
    capacity: 4800,
    occupancy: 980,
    hasMedical: true,
    hasPower: true,
    hasWater: true
  },
  {
    id: 'sz-3',
    name: 'Yenikapı Ana Lojistik & Tahliye Alanı',
    district: 'Fatih',
    lat: 41.0034,
    lng: 28.9532,
    capacity: 25000,
    occupancy: 3600,
    hasMedical: true,
    hasPower: true,
    hasWater: true
  },
  {
    id: 'sz-4',
    name: 'Üsküdar Sahil Acil Destek Alanı',
    district: 'Üsküdar',
    lat: 41.0265,
    lng: 29.0151,
    capacity: 4200,
    occupancy: 740,
    hasMedical: false,
    hasPower: true,
    hasWater: true
  },
  {
    id: 'sz-5',
    name: 'Abbasağa Parkı Güvenli Bölge',
    district: 'Beşiktaş',
    lat: 41.0488,
    lng: 29.0052,
    capacity: 3200,
    occupancy: 510,
    hasMedical: true,
    hasPower: false,
    hasWater: true
  }
];

export function createSeedIncidents(): CrisisIncident[] {
  const now = Date.now();
  return [
    {
      id: 'cr-101',
      category: 'collapse',
      severity: 'high',
      lifecycle: 'verified',
      title: 'Tarlabaşı Eski Bina Kısmi Çökme',
      description: '3 katlı boşaltılmamış binanın ön cephesi çöktü, 4 kişi mahsur olabilir ve ana cadde molozla kapandı.',
      road: 'Beyoğlu / Tarlabaşı Blv.',
      reporter: 'Saha Gözlem #14',
      lat: 41.0365,
      lng: 28.9781,
      hazardRadiusM: 280,
      affectedCount: 12,
      confirmations: 11,
      disputeVotes: 0,
      tags: ['#MahsurRiski', '#KoridorKapalı', '#Öncelik1'],
      createdAt: now - 8 * 60 * 1000,
      expiresAt: now + 110 * 60 * 1000,
      updates: [
        {
          id: 'u-1',
          author: 'Mahalle Gönüllüsü',
          text: 'Molozlar Taksim yönü iki şeridi tamamen kapattı, elektrik kesik.',
          createdAt: now - 4 * 60 * 1000
        }
      ]
    },
    {
      id: 'cr-102',
      category: 'fire_gas',
      severity: 'high',
      lifecycle: 'verified',
      title: 'Barbaros Alt Geçidi Doğalgaz Sızıntısı',
      description: 'Yol kenarı kazı hattında yüksek basınçlı gaz sızıntısı ve yoğun koku var, kıvılcım riski nedeniyle yaklaşmayın.',
      road: 'Beşiktaş / Barbaros Blv.',
      reporter: 'İGDAŞ İhbar Hattı',
      lat: 41.0492,
      lng: 29.0085,
      hazardRadiusM: 340,
      affectedCount: 25,
      confirmations: 9,
      disputeVotes: 1,
      tags: ['#GazTehlikesi', '#340mÇember', '#Tahliye'],
      createdAt: now - 14 * 60 * 1000,
      expiresAt: now + 95 * 60 * 1000,
      updates: []
    },
    {
      id: 'cr-103',
      category: 'road_blocked',
      severity: 'high',
      lifecycle: 'reported',
      title: '15 Temmuz Köprü Çıkışı Ağır Çökme',
      description: 'Viyadük bağlantı ayağında asfalt kırılması ve çoklu araç engeli, ambulans geçiş koridoru tıkalı.',
      road: '15 Temmuz Şehitler Köprüsü',
      reporter: 'Kurye Ağı #42',
      lat: 41.0451,
      lng: 29.0342,
      hazardRadiusM: 260,
      affectedCount: 8,
      confirmations: 7,
      disputeVotes: 0,
      tags: ['#KoridorKapalı', '#AlternatifRota'],
      createdAt: now - 19 * 60 * 1000,
      expiresAt: now + 85 * 60 * 1000,
      updates: []
    },
    {
      id: 'cr-104',
      category: 'medical',
      severity: 'high',
      lifecycle: 'reported',
      title: 'Karaköy İskele Çoklu Yaralanma',
      description: 'Sarsıntı paniğinde cam kırılması sonucu 5 yaralı var, acil travma ve ambulans desteği gerekiyor.',
      road: 'Beyoğlu / Karaköy Meydanı',
      reporter: 'Esnaf Dayanışma',
      lat: 41.0226,
      lng: 28.9762,
      hazardRadiusM: 180,
      affectedCount: 5,
      confirmations: 6,
      disputeVotes: 0,
      tags: ['#AcilMedikal', '#TravmaEkibi'],
      createdAt: now - 11 * 60 * 1000,
      expiresAt: now + 90 * 60 * 1000,
      updates: []
    },
    {
      id: 'cr-105',
      category: 'flood_landslide',
      severity: 'medium',
      lifecycle: 'conflicted',
      title: 'Mecidiyeköy Alt Geçit Su Baskını',
      description: 'Ana su borusu patlaması sonrası alt geçit suyla doldu; bazı kullanıcılar tahliyenin başladığını bildiriyor.',
      road: 'Şişli / E-5 Mecidiyeköy',
      reporter: 'Sürücü İhbarı',
      lat: 41.0668,
      lng: 28.9953,
      hazardRadiusM: 260,
      affectedCount: 4,
      confirmations: 4,
      disputeVotes: 3,
      tags: ['#BilgiÇelişkili', '#SuBaskını'],
      createdAt: now - 28 * 60 * 1000,
      expiresAt: now + 60 * 60 * 1000,
      updates: [
        {
          id: 'u-2',
          author: 'Taksi #812',
          text: 'Sağ şerit kısmen geçilebilir ama derin su var.',
          createdAt: now - 6 * 60 * 1000
        }
      ]
    },
    {
      id: 'cr-106',
      category: 'shelter_need',
      severity: 'medium',
      lifecycle: 'reported',
      title: 'Moda Sahil Çadır & Su İhtiyacı',
      description: 'Yaklaşık 60 kişilik grup açık alanda bekliyor; acil içme suyu, battaniye ve mobil şarj istasyonu gerekiyor.',
      road: 'Kadıköy / Moda Caddesi',
      reporter: 'Mahalle Muhtarlığı',
      lat: 40.9809,
      lng: 29.0268,
      hazardRadiusM: 200,
      affectedCount: 60,
      confirmations: 8,
      disputeVotes: 0,
      tags: ['#Lojistikİhtiyaç', '#60Kişi'],
      createdAt: now - 23 * 60 * 1000,
      expiresAt: now + 100 * 60 * 1000,
      updates: []
    }
  ];
}

export function createSeedUnits(): FieldUnit[] {
  return [
    {
      id: 'unit-afad-1',
      callSign: 'AKUT-01',
      name: 'Şişli Arama Kurtarma Timi',
      unitType: 'afad',
      status: 'available',
      lat: 41.0535,
      lng: 28.9838,
      baseLat: 41.0535,
      baseLng: 28.9838,
      capacityLabel: '8 Personel • Termal Kamera'
    },
    {
      id: 'unit-med-1',
      callSign: 'MED-112',
      name: 'Taksim İlk Yardım Ambulansı',
      unitType: 'medical',
      status: 'available',
      lat: 41.0332,
      lng: 28.9896,
      baseLat: 41.0332,
      baseLng: 28.9896,
      capacityLabel: '2 Travma Yatağı • Defibrilatör'
    },
    {
      id: 'unit-fire-1',
      callSign: 'ITF-04',
      name: 'Beşiktaş İtfaiye & KBRN',
      unitType: 'fire',
      status: 'available',
      lat: 41.0414,
      lng: 29.0021,
      baseLat: 41.0414,
      baseLng: 29.0021,
      capacityLabel: 'Gaz Dedektörü • Köpük Tankeri'
    },
    {
      id: 'unit-mach-1',
      callSign: 'YOL-07',
      name: 'Ortaköy Ağır İş Makinesi',
      unitType: 'machinery',
      status: 'available',
      lat: 41.0488,
      lng: 29.0261,
      baseLat: 41.0488,
      baseLng: 29.0261,
      capacityLabel: 'Ekskavatör & Moloz Kamyonu'
    },
    {
      id: 'unit-log-1',
      callSign: 'LOJ-09',
      name: 'Kadıköy İkmal & Erzak Aracı',
      unitType: 'logistics',
      status: 'available',
      lat: 40.9905,
      lng: 29.0298,
      baseLat: 40.9905,
      baseLng: 29.0298,
      capacityLabel: '300 Su Paketi • 80 Battaniye'
    },
    {
      id: 'unit-med-2',
      callSign: 'MED-204',
      name: 'Üsküdar Mobil Sağlık',
      unitType: 'medical',
      status: 'available',
      lat: 41.0241,
      lng: 29.0195,
      baseLat: 41.0241,
      baseLng: 29.0195,
      capacityLabel: 'Acil Müdahale Ekibi'
    }
  ];
}
