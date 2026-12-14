import { CRISIS_CATEGORIES, SEVERITY_META } from '../data/seed';
import type {
  CrisisCategory,
  CrisisIncident,
  CrisisSeverity,
  FieldUnit
} from '../types/crisis';

export function isIncidentActive(inc: CrisisIncident, now = Date.now()): boolean {
  if (inc.lifecycle === 'resolved') return false;
  if (inc.expiresAt && inc.expiresAt <= now) return false;
  return true;
}

export function computeBayesianConfidence(inc: CrisisIncident): number {
  const pos = Math.max(0, inc.confirmations || 0);
  const neg = Math.max(0, inc.disputeVotes || 0);
  // Beta prior alpha=2, beta=1
  const raw = ((pos + 2) / (pos + neg + 3)) * 100;
  return Math.max(15, Math.min(99, Math.round(raw)));
}

export function isIncidentConflicted(inc: CrisisIncident): boolean {
  const total = (inc.confirmations || 0) + (inc.disputeVotes || 0);
  if (total === 0) return false;
  return inc.disputeVotes >= 2 && inc.disputeVotes / total >= 0.28;
}

export function computeTriageScore(inc: CrisisIncident): number {
  if (inc.lifecycle === 'resolved') return 0;
  const catWeight = CRISIS_CATEGORIES[inc.category]?.triageWeight ?? 25;
  const sevScore = SEVERITY_META[inc.severity]?.score ?? 20;
  const peopleScore = Math.min(18, Math.round(Math.log2((inc.affectedCount || 1) + 1) * 3.4));
  const confidenceBoost = Math.round(computeBayesianConfidence(inc) * 0.06);
  const unassignedBoost =
    inc.lifecycle === 'reported' || inc.lifecycle === 'verified' ? 6 : 0;

  return Math.min(100, Math.max(10, catWeight + sevScore + peopleScore + confidenceBoost + unassignedBoost - 8));
}

export function getRemainingMinutes(inc: CrisisIncident, now = Date.now()): number {
  return Math.max(0, Math.ceil((inc.expiresAt - now) / 60000));
}

export interface NlpAnalysisResult {
  category: CrisisCategory | null;
  severity: CrisisSeverity | null;
  affectedCount: number;
  suggestedRadiusM: number;
  tags: string[];
}

const CRITICAL_KEYWORDS = [
  'mahsur',
  'enkaz',
  'çöktü',
  'coktu',
  'patlama',
  'yangın',
  'yangin',
  'yaralı',
  'yarali',
  'acil',
  'kanama',
  'kapalı',
  'kapali',
  'gaz',
  'tehlike',
  'ağır',
  'agir'
];

const TAG_RULES: Array<{ tag: string; words: string[] }> = [
  { tag: '#MahsurRiski', words: ['mahsur', 'enkaz', 'göçük', 'gocuk', 'çöktü', 'coktu'] },
  { tag: '#KoridorKapalı', words: ['kapalı', 'kapali', 'geçit yok', 'viyadük', 'moloz', 'çökme'] },
  { tag: '#GazTehlikesi', words: ['gaz', 'doğalgaz', 'koku', 'patlama', 'kıvılcım'] },
  { tag: '#AcilMedikal', words: ['yaralı', 'yarali', 'kanama', 'ambulans', 'travma'] },
  { tag: '#TahliyeÖncelik', words: ['tahliye', 'sel', 'heyelan', 'yangın', 'yangin'] },
  { tag: '#Lojistikİhtiyaç', words: ['su', 'çadır', 'cadir', 'battaniye', 'erzak', 'ilaç', 'jeneratör'] }
];

export function extractCrisisTags(text: string, severity: CrisisSeverity): string[] {
  const lower = text.toLowerCase();
  const tags: string[] = [];
  for (const rule of TAG_RULES) {
    if (rule.words.some((w) => lower.includes(w))) {
      tags.push(rule.tag);
    }
  }
  if (severity === 'high' && !tags.includes('#Öncelik1')) {
    tags.push('#Öncelik1');
  }
  return tags.slice(0, 3);
}

export function analyzeCrisisText(text: string): NlpAnalysisResult | null {
  const trimmed = text.trim();
  if (trimmed.length < 4) return null;
  const lower = trimmed.toLowerCase();

  let bestCategory: CrisisCategory | null = null;
  let bestScore = 0;

  for (const cat of Object.values(CRISIS_CATEGORIES)) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat.id;
    }
  }

  let severity: CrisisSeverity | null = null;
  if (CRITICAL_KEYWORDS.some((w) => lower.includes(w))) {
    severity = 'high';
  } else if (lower.includes('hafif') || lower.includes('küçük') || lower.includes('kısmi')) {
    severity = 'low';
  }

  // Extract approximate affected people count if numbers appear near person words
  const countMatch = lower.match(/(\d+)\s*(kişi|kisi|yaralı|yarali|aile|mahsur)/);
  const affectedCount = countMatch ? Math.min(500, Math.max(1, parseInt(countMatch[1], 10))) : 4;

  const suggestedRadiusM = bestCategory
    ? CRISIS_CATEGORIES[bestCategory].defaultRadiusM
    : 220;

  const tags = extractCrisisTags(trimmed, severity ?? 'medium');
  if (!bestCategory && !severity && tags.length === 0) return null;

  return {
    category: bestCategory,
    severity,
    affectedCount,
    suggestedRadiusM,
    tags
  };
}

export interface CrisisAiBriefing {
  riskLabel: string;
  riskLevel: 'low' | 'medium' | 'high';
  headline: string;
  recommendation: string;
}

export function buildCrisisAiBriefing(
  incidents: CrisisIncident[],
  units: FieldUnit[]
): CrisisAiBriefing {
  const active = incidents.filter((i) => isIncidentActive(i));
  if (active.length === 0) {
    return {
      riskLabel: 'Stabil',
      riskLevel: 'low',
      headline: 'Aktif kritik kriz kaydı yok; tüm müdahale birimleri hazır durumda.',
      recommendation: 'Rutin gözetim devam ediyor.'
    };
  }

  const sorted = [...active].sort((a, b) => computeTriageScore(b) - computeTriageScore(a));
  const top = sorted[0];
  const criticalCount = active.filter((i) => i.severity === 'high').length;
  const unassignedCritical = active.filter(
    (i) => i.severity === 'high' && !i.assignedUnitId
  );
  const availableUnits = units.filter((u) => u.status === 'available').length;
  const conflictedCount = active.filter((i) => i.lifecycle === 'conflicted' || isIncidentConflicted(i)).length;

  const topScore = computeTriageScore(top);
  const riskLevel = criticalCount >= 2 || unassignedCritical.length >= 2 ? 'high' : criticalCount === 1 ? 'medium' : 'low';
  const riskLabel =
    riskLevel === 'high' ? 'Kırmızı Alarm' : riskLevel === 'medium' ? 'Yüksek Dikkat' : 'Kontrollü';

  const headline = `${active.length} aktif kriz (${criticalCount} kritik, ${unassignedCritical.length} ekip bekliyor). En yüksek triyaj skoru: ${topScore}/100 — ${top.title}.`;

  let recommendation = `${availableUnits} saha birimi göreve hazır.`;
  if (unassignedCritical.length > 0 && availableUnits > 0) {
    recommendation = `Öneri: "${top.road}" noktasına acil birim yönlendirin; ${conflictedCount > 0 ? `${conflictedCount} çelişkili ihbar saha doğrulaması bekliyor.` : 'risk-skorlu rota ile kapalı koridorları baypas edin.'}`;
  } else if (conflictedCount > 0) {
    recommendation = `${conflictedCount} olayda çelişkili bildirim mevcut; saha teyidi önceliklendirilmeli.`;
  }

  return {
    riskLabel,
    riskLevel,
    headline,
    recommendation
  };
}
