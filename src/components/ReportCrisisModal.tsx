import { useEffect, useState } from 'react';
import { Mic, Sparkles, X } from 'lucide-react';
import { CRISIS_CATEGORIES } from '../data/seed';
import { distanceMeters } from '../engine/geo';
import {
  analyzeCrisisText,
  extractCrisisTags,
  isIncidentActive,
  type NlpAnalysisResult
} from '../engine/triageEngine';
import type {
  CrisisCategory,
  CrisisIncident,
  CrisisSeverity,
  LatLng
} from '../types/crisis';

export interface NewCrisisPayload {
  category: CrisisCategory;
  severity: CrisisSeverity;
  title: string;
  description: string;
  road: string;
  reporter: string;
  hazardRadiusM: number;
  affectedCount: number;
  tags: string[];
  coord: LatLng;
}

interface ReportCrisisModalProps {
  coord: LatLng | null;
  incidents: CrisisIncident[];
  onClose: () => void;
  onSubmit: (payload: NewCrisisPayload) => void;
  onConfirmExisting: (incidentId: string) => void;
}

export function ReportCrisisModal({
  coord,
  incidents,
  onClose,
  onSubmit,
  onConfirmExisting
}: ReportCrisisModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CrisisCategory>('collapse');
  const [severity, setSeverity] = useState<CrisisSeverity>('high');
  const [hazardRadiusM, setHazardRadiusM] = useState(260);
  const [affectedCount, setAffectedCount] = useState(4);
  const [road, setRoad] = useState('');
  const [reporter, setReporter] = useState('');
  const [aiHint, setAiHint] = useState<NlpAnalysisResult | null>(null);
  const [listening, setListening] = useState(false);

  const nearbyDuplicate = coord
    ? incidents
        .filter((i) => isIncidentActive(i))
        .map((i) => ({ inc: i, dist: Math.round(distanceMeters(coord, { lat: i.lat, lng: i.lng })) }))
        .filter((x) => x.dist <= 350)
        .sort((a, b) => a.dist - b.dist)[0] || null
    : null;

  useEffect(() => {
    if (!coord) return;
    setTitle('');
    setDescription('');
    setCategory('collapse');
    setSeverity('high');
    setHazardRadiusM(260);
    setAffectedCount(4);
    setRoad('');
    setAiHint(null);

    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coord.lat}&lon=${coord.lng}&zoom=16&accept-language=tr`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { address?: Record<string, string> } | null) => {
        if (!data?.address) return;
        const label = [
          data.address.road || data.address.neighbourhood || data.address.suburb,
          data.address.city_district || data.address.town
        ]
          .filter(Boolean)
          .join(' / ');
        if (label) setRoad(label);
      })
      .catch(() => {});
  }, [coord]);

  useEffect(() => {
    setAiHint(analyzeCrisisText(`${title} ${description}`));
  }, [title, description]);

  if (!coord) return null;

  const applyAiHint = () => {
    if (!aiHint) return;
    if (aiHint.category) setCategory(aiHint.category);
    if (aiHint.severity) setSeverity(aiHint.severity);
    setHazardRadiusM(aiHint.suggestedRadiusM);
    setAffectedCount(aiHint.affectedCount);
    setAiHint(null);
  };

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'tr-TR';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e: any) => {
      const text = e?.results?.[0]?.[0]?.transcript || '';
      if (text) setDescription((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = description.trim();
    const cleanTitle = title.trim() || `${CRISIS_CATEGORIES[category].shortLabel}: ${road || 'Saha Bildirimi'}`;
    onSubmit({
      category,
      severity,
      title: cleanTitle,
      description: cleanDesc,
      road: road.trim() || 'Seçilen Konum',
      reporter: reporter.trim() || 'Saha Operatörü',
      hazardRadiusM,
      affectedCount,
      tags: extractCrisisTags(cleanDesc, severity),
      coord
    });
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2>Yeni Kriz / Tehlike Bildir</h2>
            <p className="modal-sub">
              Koordinat: {coord.lat.toFixed(5)}, {coord.lng.toFixed(5)}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        {nearbyDuplicate && (
          <div className="dup-box">
            <div>
              <strong>⚠️ {nearbyDuplicate.dist}m yakında aktif kriz var</strong>
              <p>{nearbyDuplicate.inc.title}</p>
            </div>
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => onConfirmExisting(nearbyDuplicate.inc.id)}
            >
              Mevcut Olayı Doğrula (+1)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="crisisTitle">Kısa Başlık</label>
            <input
              id="crisisTitle"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Barbaros Alt Geçidi Gaz Sızıntısı"
              maxLength={90}
              required
            />
          </div>

          <div className="form-group">
            <div className="label-split">
              <label htmlFor="crisisDesc">Durum Detayı &amp; Tehlike Bilgisi</label>
              <button
                type="button"
                className={`link-btn ${listening ? 'recording' : ''}`}
                onClick={handleVoice}
              >
                <Mic size={13} /> {listening ? 'Dinleniyor...' : 'Sesle Yazdır'}
              </button>
            </div>
            <textarea
              id="crisisDesc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Örn: Bina ön cephesi çöktü, 5 kişi mahsur olabilir, cadde tamamen kapalı..."
              maxLength={280}
              required
            />
            {aiHint && (
              <div className="ai-nlp-banner">
                <Sparkles size={14} />
                <span>
                  AI Triyaj:{' '}
                  {aiHint.category ? CRISIS_CATEGORIES[aiHint.category].shortLabel : 'Genel'} •{' '}
                  {aiHint.severity === 'high' ? 'Kritik' : aiHint.severity === 'low' ? 'Düşük' : 'Orta'} •{' '}
                  ~{aiHint.affectedCount} kişi • {aiHint.suggestedRadiusM}m çember
                </span>
                <button type="button" className="link-btn" onClick={applyAiHint}>
                  Uygula
                </button>
              </div>
            )}
          </div>

          <div className="form-group">
            <label>Kriz Kategorisi</label>
            <div className="cat-grid">
              {Object.values(CRISIS_CATEGORIES).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`cat-opt ${category === c.id ? 'active' : ''}`}
                  style={category === c.id ? { borderColor: c.color, color: c.color } : undefined}
                  onClick={() => {
                    setCategory(c.id);
                    setHazardRadiusM(c.defaultRadiusM);
                  }}
                >
                  {c.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="form-row-3">
            <div className="form-group">
              <label>Şiddet</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as CrisisSeverity)}
              >
                <option value="low">Düşük</option>
                <option value="medium">Orta</option>
                <option value="high">Kritik</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="affectedCount">Etkilenen Kişi</label>
              <input
                id="affectedCount"
                type="number"
                min={0}
                max={1000}
                value={affectedCount}
                onChange={(e) => setAffectedCount(Math.max(0, Number(e.target.value)))}
              />
            </div>
            <div className="form-group">
              <label htmlFor="radiusInput">Etki Çemberi ({hazardRadiusM} m)</label>
              <input
                id="radiusInput"
                type="range"
                min={100}
                max={600}
                step={20}
                value={hazardRadiusM}
                onChange={(e) => setHazardRadiusM(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label htmlFor="roadInput">Bölge / Cadde</label>
              <input
                id="roadInput"
                type="text"
                value={road}
                onChange={(e) => setRoad(e.target.value)}
                placeholder="Otomatik veya elle yaz"
              />
            </div>
            <div className="form-group">
              <label htmlFor="reporterInput">Bildiren / Birim</label>
              <input
                id="reporterInput"
                type="text"
                value={reporter}
                onChange={(e) => setReporter(e.target.value)}
                placeholder="Saha Gönüllüsü"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-outline-sm" onClick={onClose}>
              Vazgeç
            </button>
            <button type="submit" className="btn-primary">
              Komuta Haritasında Yayınla
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
