# YolNabız CrisisOps (v3.0) — Afet Koordinasyon, Riskli Rota & Dispatch Merkezi

AI Destekli Yazılım Geliştirme dersi için **React + Vite + TypeScript** ile geliştirilmiş; standart harita uygulamalarından farklı olarak **kriz triyajı, risk-skorlu tahliye/müdahale rotalama, Bayesyen doğrulama ve canlı saha ekibi yönlendirme (Dispatch)** sunan komuta platformu.

**Canlı Demo (GitHub Pages):** `https://ekremtezcansaridag.github.io/YolNabiz/`

---

## Google Maps'ten Temel Farklarımız

| Özellik | Standart Haritalar | YolNabız CrisisOps v3.0 |
|---|---|---|
| **Rota Hesaplama** | Sadece en kısa süre / mesafe | **Risk-Skorlu Koridor Motoru:** OSRM alternatif rotaları + tehlike çemberi kesişim analizi + kaçış koridoru üretimi |
| **Olay Önceliklendirme** | Kronolojik / düz trafik rengi | **AI Triyaj Skoru (0–100):** Kategori ağırlığı, şiddet, etkilenen kişi sayısı ve ekip atanma durumu |
| **Doğrulama & Güven** | Tek yönlü kapalı kutu | **Bayesyen Güven % + Çelişki Tespiti:** Onay/itiraz oranıyla *Bilgi Çelişkili* durum yönetimi |
| **Ekip Yönetimi** | Yok | **AI Dispatch & Canlı Hareket:** Uzmanlık uyumu + tehlikesiz ETA sıralaması ve OSRM rotası boyunca canlı birim hareketi |
| **Dikey Odak** | Genel araç navigasyonu | Afet anında etki yarıçapı çemberleri, toplanma üsleri ve komuta denetim kaydı (Audit Log) |

---

## Mimari & Modüller

- `src/engine/geo.ts` — Haversine mesafe, nokta-doğru parçası minimum mesafe hesabı ve rota üzeri animasyon interpolasyonu.
- `src/engine/triageEngine.ts` — 0–100 Triyaj Skoru, Bayesyen güven formülü, çelişki tespiti, Türkçe Kriz NLP çıkarımı ve AI komuta brifingi.
- `src/engine/routingEngine.ts` — OSRM çoklu rota çekme + tehlike çemberinden kaçınan alternatif koridor üretimi ve risk ceza puanlaması.
- `src/engine/dispatchEngine.ts` — Saha birimlerini (AFAD/AKUT, 112 Medikal, İtfaiye, İş Makinesi, Lojistik) uzmanlık ve tehlike-ayarlı ETA ile sıralama.
- `src/services/syncService.ts` — `localStorage` + `BroadcastChannel` canlı sekme senkronizasyonu ve opsiyonel **Supabase Realtime** + **Gemini 2.5 Flash** entegrasyonu.
- `src/components/` — `CommandHeader`, `TriageSidebar`, `CrisisMap`, `IncidentInspector`, `RouteRiskPanel`, `AnalyticsDashboard`, `ReportCrisisModal`, `SettingsModal`.

---

## Kurulum, Test & Çalıştırma

```bash
npm install
npm test        # Vitest ile geo, triage, routing ve dispatch algoritma testleri
npm run dev     # Geliştirme sunucusu
npm run build   # TypeScript kontrolü + Vite üretim derlemesi (dist/)
```

## GitHub Pages Yayın Ayarı

Derlenmiş üretim çıktısı (`dist/`) **`gh-pages`** dalına yayınlanır:

1. GitHub repoda **Settings → Pages** sayfasına girin.
2. **Build and deployment → Source** seçeneğini **Deploy from a branch** yapın.
3. Branch olarak **`gh-pages`** ve klasör olarak **`/ (root)`** seçip **Save** butonuna basın.
