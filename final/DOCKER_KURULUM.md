# Docker ile Kurulum ve Çalıştırma Rehberi

> **Proje:** ÇAP ve Yan Dal Yönetim Sistemi (`bmu2-cap-yonetim` v1.0.1)  
> **Kurum:** Selçuk Üniversitesi Teknoloji Fakültesi — Bilgisayar Mühendisliği Bölümü  

Bu rehber, projenin temiz bir ortamda PostgreSQL veritabanı ve Next.js uygulaması ile birlikte tek komutla çalıştırılması için gerekli tüm adımları, Docker bilgilerini ve otomatik yüklenen sentetik test hesaplarını içerir.

---

## 1. Docker Bilgileri (Sürüm, Ortam ve Portlar)

| Özellik | Değer / Detay |
| :--- | :--- |
| **Konteyner İmajları** | `node:20-bookworm-slim` (3 aşamalı multi-stage: `deps` → `builder` → `runner`) ve `postgres:16-alpine` |
| **Uygulama & ORM Sürümleri** | Next.js `14.2`, Prisma `5.22`, PostgreSQL `16` |
| **Docker Gereksinimi** | Docker Engine `24+` ve Docker Compose v2 (`docker compose` CLI) |
| **Test Edilen Ortam** | Docker Compose v2 temiz ortam kurulumu (Windows / Linux Docker Desktop uyumlu). *(Teslim öncesi hedef Docker makinesindeki `docker --version` ve `docker compose version` çıktıları teslim formuna eklenmelidir.)* |
| **Port Eşlemeleri** | `3000:3000` (`app` servisi → `http://localhost:3000`, dışa açık web/API) · `5432` (`db` servisi → yalnızca Docker iç ağı `db:5432`, güvenlik gereği dışa kapalı) |
| **Kalıcı Depolama** | `pgdata` Docker hacmi (`/var/lib/postgresql/data`) |

---

## 2. Tek Komutla Kurulum ve Başlatma

### A) Google Drive ZIP Arşivinden Kurulum
1. İndirdiğiniz ZIP dosyasını bir klasöre çıkartın.
2. Terminal açarak `docker-compose.yml` dosyasının bulunduğu dizine girin ve çalıştırın:
   ```bash
   cd cap-ydp-otomasyon
   docker compose up --build
   ```

### B) Git Deposundan Kurulum
```bash
git clone https://github.com/arminhere/cap-ydp-otomasyon.git
cd cap-ydp-otomasyon
docker compose up --build
```

### Açılışta Otomatik Gerçekleşen Adımlar
1. `postgres:16-alpine` veritabanı servisi başlatılır ve sağlık kontrolü (`pg_isready`) beklenir.
2. Multi-stage `Dockerfile` ile Next.js üretim derlemesi yapılır (`prisma generate && npm run build`).
3. `app` konteyneri açılışında şema otomatik uygulanır (`npx prisma db push --skip-generate`), 7 sentetik test hesabı yüklenir (`npm run db:seed`) ve sunucu `3000` portunda başlatılır.

### Uygulamaya Erişim
* Tarayıcıdan **[http://localhost:3000](http://localhost:3000)** adresini açın.
* **Önemli (Çerez Notu):** `NODE_ENV=production` altında oturum çerezleri `Secure` bayrağıyla gönderildiği için mutlaka **`http://localhost:3000`** adresini kullanın (`127.0.0.1` veya LAN IP yerine `localhost`; tarayıcılar `localhost`u güvenli bağlam olarak kabul eder).

---

## 3. Yerel Kurulumda Kullanılacak Test Hesapları (Sentetik Veri)

`npm run db:seed` komutu ilk açılışta aşağıdaki **7 sentetik değerlendirme hesabını** otomatik olarak oluşturur (gerçek öğrenci verisi içermez). Giriş ekranındaki hızlı doldurma butonlarıyla da seçilebilirler:

| Rol / Öğrenci | Program / Durum | E-posta | Şifre | Test Edilebilecek Senaryo |
| :--- | :--- | :--- | :--- | :--- |
| **Koordinatör** | Yönetim | `koordinator@selcuk.edu.tr` | `SelcukKoor!2026#` | Öğrenci kaydı, CSV aktarım, intibak özelleştirme, kural sürümleme, onay/not girişi, idari kararlar. |
| **Bölüm Başkanı** | Salt-Okunur | `baskan@selcuk.edu.tr` | `SelcukBsk&2026%` | Salt-okunur genel bakış, öğrenci kütüğü ve değiştirilemez denetim günlüğü (`AuditLog`). |
| **Ali Demir** | ÇAP · `ACTIVE` | `ogrenci@ogr.selcuk.edu.tr` | `SelcukOgr@2026$` | Onay bekleyen (`SUBMITTED`) 2026-2027 Güz ders seçimi (13 AKTS), açık ek belge talebi, okunmamış mesaj, Dipnot #1 muafiyet. |
| **Zeynep Kaya** | ÇAP · `ACTIVE` | `zeynep.cap@ogr.selcuk.edu.tr` | `SelcukZyn!2026#` | Onaylı ders seçimi ve gerçek `FORM01` DOCX, onay bekleyen transkript kapısı (Transcript Gate), öğrenci not beyanı, `ADD` intibak dersi (`3301663`). |
| **Mert Arslan** | YDP · `ACTIVE` | `mert.ydp@ogr.selcuk.edu.tr` | `SelcukMrt@2026$` | Yan Dal ≥30 AKTS / ≥6 ders takibi, reddedilmiş ders seçimi (revizyon/yeniden gönderme), reddedilmiş belge (sürümleme), yazışma geçmişi. |
| **Elif Yılmaz** | ÇAP · `ACTIVE` (Risk) | `elif.uyari@ogr.selcuk.edu.tr` | `SelcukElf%2026&` | `ÇAP m.9(e)` **Kırmızı** uyarı (2. kez GANO < 2.72), `ÇAP m.9(d)` **Sarı** uyarı (1 boş dönem), `RuleEvaluationSnapshot` tarihçesi. |
| **Can Öztürk** | YDP · `FROZEN` | `can.dondurulmus@ogr.selcuk.edu.tr` | `SelcukCan*2026!` | Kaydı dondurulmuş (izinli) Yan Dal öğrencisi, onaylı `FREEZE_DECISION` PDF, kilitli ders seçimi ve yeniden aktifleştirme testi. |

---

## 4. Durum Kontrolü, Güncelleme ve Sıfırlama Komutları

```bash
# Servis durumunu ve sağlık kontrolünü görüntüleme
docker compose ps

# Uygulama loglarını canlı izleme
docker compose logs -f --tail=100 app

# Verileri (pgdata) koruyarak yalnızca app konteynerini güncelleme
docker compose up -d --build app

# Konteynerleri verileri koruyarak durdurma
docker compose down

# Tüm verileri ve pgdata hacmini silip sıfırdan temiz kurulum testi
docker compose down -v
docker compose up --build
```
