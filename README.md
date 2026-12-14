# YolNabız — Canlı Harita & Olay Bildirim Platformu (v2.0)

AI Destekli Yazılım Geliştirme dersi için geliştirilen, kullanıcıların harita üzerinde anlık olarak kaza, yoğun trafik, yol çalışması, tehlike/engel, polis kontrolü ve hava/buzlanma gibi olayları bildirip doğrulayabildiği dinamik topluluk haritası.

**Canlı Demo (GitHub Pages):** `https://ekremtezcansaridag.github.io/YolNabiz/`

---

## v2.0 Özellikleri

- **İnteraktif Harita & Katmanlar:** Leaflet + OpenStreetMap / CartoDB Voyager / Gece harita katmanları ve **Koyu / Açık Tema** desteği.
- **Pin Kümeleme & Isı Haritası:** `Leaflet.markercluster` ile yoğun noktalarda otomatik kümeleme ve şiddet/doğrulama ağırlıklı **Isı Haritası** katmanı.
- **Canlı AI Trafik Brifingi & Akıllı Etiketleme:**
  - Aktif olayları analiz edip şehir risk seviyesi ve öneri üreten canlı brifing kartı (opsiyonel **Gemini 2.5 Flash** API anahtarı desteğiyle).
  - Yazılan açıklamadan olay türü, şiddet ve `#ŞeritKapalı`, `#YüksekGecikme` gibi yapısal etiketleri otomatik çıkarma.
  - **Sesle Olay Bildir:** Türkçe (`tr-TR`) Web Speech API dikte desteği.
- **Olay Detay Paneli, Canlı Yorumlar & TTL Tazelik Süresi:**
  - Her olayın otomatik yaşam süresi (TTL) vardır; **"👍 Hala var"** doğrulaması `+20 dk`, durum yorumu `+10 dk` ömrünü uzatır.
  - Yakın konumda (350m içinde) mevcut bildirim varsa **Mükerrer Bildirim Uyarısı** ile tek tıkla doğrulama.
- **Canlı Simülasyon & 3 km Bölge Takibi:**
  - Sunum/demo için **⚡ Canlı Simülasyon** modu ile otomatik akan olaylar ve topluluk doğrulamaları.
  - **🔔 Bölge Takibi:** Harita merkezinin 3 km çevresinde kritik olay oluştuğunda anlık uyarı ve tarayıcı bildirimi.
- **Topluluk Güven Puanı:** Bildirim (+15), doğrulama (+5), yorum (+5) ve çözüm (+10) ile rütbe ilerlemesi (`Gözlemci` → `Şehir Muhafızı`).
- **Çift Senkronizasyon Modu:**
  1. **Yerel + Sekmeler Arası Canlı (Varsayılan):** `localStorage` + `BroadcastChannel` ile sıfır kurulum.
  2. **Supabase Bulut Realtime (Opsiyonel):** Sağ üstteki `⚙️` ayarlar penceresinden Supabase URL & Anon Key girildiğinde tüm cihazlar arasında gerçek zamanlı Postgres senkronizasyonu.

---

## Yerel Çalıştırma

```bash
python3 -m http.server 8000
```

Tarayıcıda `http://localhost:8000` adresini açın.

## Çok Kullanıcılı Bulut Modu (Supabase Kurulumu)

1. Ücretsiz bir [Supabase](https://supabase.com) projesi oluşturun.
2. **SQL Editor** içinde [`supabase/schema.sql`](supabase/schema.sql) dosyasını çalıştırın (`incidents`, `incident_updates`, RLS politikaları ve Realtime yayını kurulur).
3. Uygulamada sağ üstteki **⚙️ Ayarlar** ikonuna tıklayıp **Project URL** ve **Anon / Publishable Key** bilgilerini girin.
4. Artık GitHub Pages linkini açan her kullanıcı aynı canlı harita akışını paylaşır.
