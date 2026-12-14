# YolNabız — Canlı Harita & Olay Bildirim Platformu (v1.0)

AI Destekli Yazılım Geliştirme dersi için geliştirilen, kullanıcıların harita üzerinde anlık olarak kaza, yoğun trafik, yol çalışması, tehlike/engel, polis kontrolü ve hava/buzlanma gibi olayları bildirip doğrulayabildiği dinamik web uygulaması.

**Canlı Demo (GitHub Pages):** `https://ekremtezcansaridag.github.io/YolNabiz/`

> **Not (v1.0):** Bu sürümde veriler tarayıcı `localStorage` üzerinde tutulur ve aynı tarayıcıdaki farklı sekmeler arasında `BroadcastChannel` ile anlık senkronize olur. Farklı cihazlar arası ortak akış v2'de Supabase Realtime ile eklenecektir.

## v1.0 Özellikleri

- **İnteraktif Harita (Leaflet + OpenStreetMap):** API anahtarı gerektirmeden çalışır.
- **Konum Arama & Konumuma Git:** Nominatim üzerinden semt/cadde arama ve tarayıcı geolocation desteği.
- **Haritadan Olay Bildirme:** "Olay Bildir" ile haritada herhangi bir noktaya tıklayıp açıklama, tür, şiddet ve bölge bilgisi girme.
- **AI Destekli Akıllı Öneri (Local Prototype):** Açıklama yazıldıkça metni analiz edip olay türünü ve şiddetini otomatik önerir.
- **Topluluk Doğrulama (Crowdsourcing):** "Hala var (+1)" ile olayları doğrulama ve "Çözüldü" ile haritadan kaldırma.
- **Canlı Akış & Filtreleme:** Kategoriye göre filtreleme, en yeni / kritik / en çok doğrulanan sırasına göre listeleme.
- **Sekmeler Arası Anlık Senkronizasyon:** `BroadcastChannel` + `localStorage` sayesinde iki farklı tarayıcı sekmesinde açıldığında yeni bildirimler ve güncellemeler anında yansır.
- **Mobil Uyumlu Arayüz:** Dar ekranlarda açılıp kapanabilen yan panel.

## Çalıştırma

Sıfır kurulum gerektirir. Proje klasöründe:

```bash
python3 -m http.server 8000
```

Ardından tarayıcıda `http://localhost:8000` adresini açın. (Canlı senkronizasyonu test etmek için aynı adresi ikinci bir sekmede açıp birinde olay bildirebilirsiniz.)

## Yol Haritası (v2+ Önerileri)

1. **Gerçek Çok Kullanıcılı Backend (Supabase / Firebase):** `localStorage` yerine Postgres + Realtime abonelikleriyle farklı cihazlardan anlık senkronizasyon.
2. **Gerçek AI Katmanı:**
   - Serbest metinden otomatik kategori, şiddet ve özet çıkarma (LLM).
   - Yüklenen olay fotoğrafından araç hasarı / yoğunluk analizi ve spam tespiti.
   - Aynı bölgedeki mükerrer bildirimleri kümeleme (deduplication).
3. **Kullanıcı Sistemi & Güvenilirlik Puanı:** Kimlik doğrulama, doğru bildirimlerle rozet/puan kazanma, kötüye kullanımı azaltma.
4. **Otomatik Süre Aşımı (TTL):** Uzun süre doğrulanmayan bildirimlerin otomatik pasife düşmesi.
5. **Rota & Bölge Uyarıları:** Kaydedilen güzergâhta (ev-okul) kritik olay olduğunda push/tarayıcı bildirimi.
6. **Isı Haritası (Heatmap):** Kaza ve yoğunlukların sık yaşandığı kara noktaları görselleştirme.
7. **Karanlık Mod & Marker Clustering:** Çok sayıda olay biriktiğinde haritayı temiz tutmak için kümeleme.
