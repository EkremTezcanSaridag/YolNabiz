import { useState } from 'react';
import { X } from 'lucide-react';
import type { UserPrefs } from '../types/crisis';

interface SettingsModalProps {
  open: boolean;
  prefs: UserPrefs;
  cloudConnected: boolean;
  onClose: () => void;
  onSave: (patch: Partial<UserPrefs>) => void;
  onResetCloud: () => void;
}

export function SettingsModal({
  open,
  prefs,
  cloudConnected,
  onClose,
  onSave,
  onResetCloud
}: SettingsModalProps) {
  const [supabaseUrl, setSupabaseUrl] = useState(prefs.supabaseUrl || '');
  const [supabaseKey, setSupabaseKey] = useState(prefs.supabaseKey || '');
  const [geminiKey, setGeminiKey] = useState(prefs.geminiKey || '');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      supabaseUrl: supabaseUrl.trim(),
      supabaseKey: supabaseKey.trim(),
      geminiKey: geminiKey.trim()
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2>Bulut Senkronizasyon &amp; AI Ayarları</h2>
            <p className="modal-sub">
              Durum:{' '}
              {cloudConnected
                ? 'Supabase Bulut Realtime (Çok Kullanıcılı Aktif)'
                : 'Yerel + Sekmeler Arası Canlı (BroadcastChannel)'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="sbUrl">Supabase Project URL</label>
            <input
              id="sbUrl"
              type="url"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
            />
          </div>
          <div className="form-group">
            <label htmlFor="sbKey">Supabase Anon / Publishable Key</label>
            <input
              id="sbKey"
              type="password"
              value={supabaseKey}
              onChange={(e) => setSupabaseKey(e.target.value)}
              placeholder="eyJ... veya sb_publishable_..."
            />
          </div>
          <div className="form-group">
            <label htmlFor="gmKey">Gemini API Key (Opsiyonel Canlı Brifing)</label>
            <input
              id="gmKey"
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIza..."
            />
          </div>
          <p className="settings-hint">
            Çok kullanıcılı senkronizasyon için repodaki <code>supabase/schema.sql</code> dosyasını
            Supabase SQL Editor içinde çalıştırın.
          </p>

          <div className="modal-footer">
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => {
                onResetCloud();
                onClose();
              }}
            >
              Yerel Moda Dön
            </button>
            <button type="submit" className="btn-primary">
              Kaydet &amp; Uygula
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
