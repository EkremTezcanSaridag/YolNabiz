import { createSeedIncidents, createSeedUnits } from '../data/seed';
import { computeTriageScore, isIncidentActive } from '../engine/triageEngine';
import type {
  AuditEvent,
  CrisisIncident,
  FieldUnit,
  IncidentUpdate,
  UserPrefs
} from '../types/crisis';

export const INCIDENTS_KEY = 'yolnabiz_v3_incidents';
export const UNITS_KEY = 'yolnabiz_v3_units';
export const PREFS_KEY = 'yolnabiz_v3_prefs';
export const AUDIT_KEY = 'yolnabiz_v3_audit';
const CHANNEL_NAME = 'yolnabiz_v3_sync';

export const syncChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

export function loadPrefs(): UserPrefs {
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<UserPrefs>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      mapLayer: parsed.mapLayer || (parsed.theme === 'light' ? 'voyager' : 'dark'),
      supabaseUrl: parsed.supabaseUrl || '',
      supabaseKey: parsed.supabaseKey || '',
      geminiKey: parsed.geminiKey || ''
    };
  } catch {
    return { theme: 'dark', mapLayer: 'dark' };
  }
}

export function savePrefs(patch: Partial<UserPrefs>): UserPrefs {
  const next = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadIncidents(): CrisisIncident[] {
  try {
    const raw = localStorage.getItem(INCIDENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedIncidents();
  saveIncidents(seeded, false);
  return seeded;
}

export function saveIncidents(list: CrisisIncident[], broadcast = true): void {
  try {
    localStorage.setItem(INCIDENTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
  if (broadcast && syncChannel) {
    syncChannel.postMessage({ type: 'SYNC_STATE', timestamp: Date.now() });
  }
}

export function loadUnits(): FieldUnit[] {
  try {
    const raw = localStorage.getItem(UNITS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedUnits();
  saveUnits(seeded, false);
  return seeded;
}

export function saveUnits(list: FieldUnit[], broadcast = true): void {
  try {
    localStorage.setItem(UNITS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
  if (broadcast && syncChannel) {
    syncChannel.postMessage({ type: 'SYNC_STATE', timestamp: Date.now() });
  }
}

export function loadAuditLog(): AuditEvent[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: 'aud-init',
      timestamp: Date.now() - 5 * 60 * 1000,
      kind: 'system',
      message: 'YolNabız CrisisOps v3.0 komuta merkezi başlatıldı.'
    }
  ];
}

export function saveAuditLog(log: AuditEvent[]): void {
  try {
    localStorage.setItem(AUDIT_KEY, JSON.stringify(log.slice(0, 60)));
  } catch {
    // ignore quota errors
  }
}

interface SupabaseRow {
  id: string;
  category: CrisisIncident['category'];
  severity: CrisisIncident['severity'];
  lifecycle: CrisisIncident['lifecycle'];
  title: string;
  description: string;
  road: string;
  reporter: string;
  lat: number;
  lng: number;
  hazard_radius_m: number;
  affected_count: number;
  confirmations: number;
  dispute_votes: number;
  assigned_unit_id?: string | null;
  tags: string[];
  created_at: string;
  expires_at: string;
  resolved_at?: string | null;
  crisis_updates?: Array<{
    id: string;
    author: string;
    text: string;
    created_at: string;
  }>;
}

function mapSupabaseRow(row: SupabaseRow): CrisisIncident {
  return {
    id: row.id,
    category: row.category,
    severity: row.severity,
    lifecycle: row.lifecycle,
    title: row.title,
    description: row.description,
    road: row.road,
    reporter: row.reporter,
    lat: row.lat,
    lng: row.lng,
    hazardRadiusM: row.hazard_radius_m || 220,
    affectedCount: row.affected_count || 1,
    confirmations: row.confirmations || 1,
    disputeVotes: row.dispute_votes || 0,
    assignedUnitId: row.assigned_unit_id || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdAt: new Date(row.created_at).getTime(),
    expiresAt: new Date(row.expires_at).getTime(),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).getTime() : undefined,
    updates: Array.isArray(row.crisis_updates)
      ? row.crisis_updates.map((u) => ({
          id: u.id,
          author: u.author,
          text: u.text,
          createdAt: new Date(u.created_at).getTime()
        }))
      : []
  };
}

export interface CloudAdapter {
  connected: boolean;
  insertIncident: (inc: CrisisIncident) => Promise<void>;
  updateIncident: (id: string, patch: Record<string, unknown>) => Promise<void>;
  insertUpdate: (incidentId: string, update: IncidentUpdate, expiresAt: number) => Promise<void>;
  disconnect: () => void;
}

export async function connectSupabaseCloud(
  prefs: UserPrefs,
  onSync: (remoteIncidents: CrisisIncident[]) => void
): Promise<CloudAdapter | null> {
  if (!prefs.supabaseUrl || !prefs.supabaseKey) return null;
  try {
    const supabaseModUrl = 'https://esm.sh/@supabase/supabase-js@2';
    const mod = (await import(/* @vite-ignore */ supabaseModUrl)) as {
      createClient: (url: string, key: string) => any;
    };
    const client = mod.createClient(prefs.supabaseUrl, prefs.supabaseKey);

    const refresh = async () => {
      const { data, error } = await client
        .from('crisis_incidents')
        .select('*, crisis_updates(*)')
        .order('created_at', { ascending: false })
        .limit(80);
      if (!error && Array.isArray(data)) {
        onSync(data.map(mapSupabaseRow));
      }
    };

    await refresh();

    const channel = client
      .channel('yolnabiz-crisis-rt')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crisis_incidents' },
        () => refresh()
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'crisis_updates' },
        () => refresh()
      )
      .subscribe();

    return {
      connected: true,
      async insertIncident(inc) {
        await client.from('crisis_incidents').insert({
          category: inc.category,
          severity: inc.severity,
          lifecycle: inc.lifecycle,
          title: inc.title,
          description: inc.description,
          road: inc.road,
          reporter: inc.reporter,
          lat: inc.lat,
          lng: inc.lng,
          hazard_radius_m: inc.hazardRadiusM,
          affected_count: inc.affectedCount,
          confirmations: inc.confirmations,
          dispute_votes: inc.disputeVotes,
          assigned_unit_id: inc.assignedUnitId ?? null,
          tags: inc.tags,
          expires_at: new Date(inc.expiresAt).toISOString()
        });
      },
      async updateIncident(id, patch) {
        if (!String(id).includes('-') || String(id).startsWith('cr-')) return;
        await client.from('crisis_incidents').update(patch).eq('id', id);
      },
      async insertUpdate(incidentId, update, expiresAt) {
        if (!String(incidentId).includes('-') || String(incidentId).startsWith('cr-')) return;
        await client.from('crisis_updates').insert({
          incident_id: incidentId,
          author: update.author,
          text: update.text
        });
        await client
          .from('crisis_incidents')
          .update({ expires_at: new Date(expiresAt).toISOString() })
          .eq('id', incidentId);
      },
      disconnect() {
        client.removeChannel(channel);
      }
    };
  } catch {
    return null;
  }
}

export async function fetchGeminiCrisisBriefing(
  apiKey: string,
  incidents: CrisisIncident[],
  units: FieldUnit[]
): Promise<string | null> {
  const active = incidents
    .filter((i) => isIncidentActive(i))
    .sort((a, b) => computeTriageScore(b) - computeTriageScore(a))
    .slice(0, 8);
  if (!apiKey || active.length === 0) return null;

  const lines = active
    .map(
      (i) =>
        `- [Skor ${computeTriageScore(i)} | ${i.category} | ${i.lifecycle}] ${i.road}: ${i.title} (${i.affectedCount} kişi)`
    )
    .join('\n');
  const available = units.filter((u) => u.status === 'available').map((u) => u.callSign).join(', ');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Sen afet ve kriz komuta merkezi yapay zekâ asistanısın. Aşağıdaki triyaj tablosuna ve hazır saha birimlerine (${available || 'yok'}) göre operatöre maksimum 2 cümlelik net Türkçe yönlendirme özeti ver:\n${lines}`
                }
              ]
            }
          ]
        })
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}
