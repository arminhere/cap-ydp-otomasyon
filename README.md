# ÇAP ve Yan Dal Yönetim Sistemi (Student Tracking & Management System)

> **Selçuk Üniversitesi Teknoloji Fakültesi — Bilgisayar Mühendisliği Bölümü**  
> *Çift Ana Dal (ÇAP) ve Yan Dal (YDP) Öğrenci Takip Otomasyonu*  
> **Live Deployment:** [https://cap-ydp-otomasyon.vercel.app/](https://cap-ydp-otomasyon.vercel.app/)

[![Tests](https://img.shields.io/badge/tests-12%2F12%20passing-brightgreen.svg)]()
[![Node](https://img.shields.io/badge/node-%3E%3D20.0.0-blue.svg)]()
[![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)]()
[![Prisma](https://img.shields.io/badge/Prisma-5-teal.svg)]()
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED.svg)]()

---

## 📌 Proje Özeti ve Kapsam (Project Overview)

Bu platform, Selçuk Üniversitesi Bilgisayar Mühendisliği Bölümü tarafından diğer mühendislik bölümlerinden kabul edilmiş **Çift Ana Dal (ÇAP)** ve **Yan Dal (YDP)** öğrencilerinin akademik süreçlerini resmi yönergelere uygun biçimde izlemek amacıyla geliştirilmiştir. (Başvuru ve öğrenci seçimi sistem dışında fakülte tarafından yapılır; sistem kabul edilmiş öğrencilerin intibak, ders takibi, belge ve mezuniyet/ilişik kesme süreçlerini yönetir.)

### Temel Yetenekler
* **Sunucu Taraflı Rol Ayrımı (RBAC):** **Koordinatör**, **Öğrenci** ve **Bölüm Başkanı (Salt-Okunur)** rolleri her Next.js Server Component ve Server Action içinde zorunlu kılınmıştır. Yetkisiz erişimlerde özel `HTTP 403 /erisim-yok` sayfası gösterilir.
* **Sürümlü Yönerge Motoru & Tarihsel Anlık Görüntü (Snapshot):** Tüm sayısal eşikler (ÇAP ve YDP GANO sınırları, boş dönem limitleri, kredi barajları) veritabanında `ProgramRule` tablosunda tutulur ve güncellendikçe `ProgramRuleHistory` ile sürümlenir. Öğrenci GANO kontrolleri `RuleEvaluationSnapshot` tablosunda o günkü kural sürümü ve yönerge maddesiyle dondurulur; sonraki kural değişiklikleri geçmiş değerlendirmeleri bozmaz.
* **135 AKTS ÇAP & 64 AKTS YDP İntibak Protokolleri ve Özelleştirme:** Elektrik-Elektronik → Bilgisayar Mühendisliği ÇAP protokolü (20 zorunlu ders, 8 seçmeli yuva, 8 dipnot muafiyeti) ve 64 AKTS Yan Dal ders havuzu (`>= 30 AKTS` ve `>= 6 ders` takibi), katalog yönetimi, koordinatörün gerekçeli ve tarihli tekil ders ekleme/çıkarma (`StudentCourseOverride`) işlemleri.
* **Otomatik Resmi FORM01 (.docx) Üretimi:** Koordinatör onayında fakültenin resmi Word şablonu (`documents/FORM01...docx`) XML-kaçışlı ve gerçek `SHA-256` özetiyle doldurulup veritabanında saklanır.
* **Onay Kilidi, Soft-Delete, Öğrenci Not Beyanı & Toplu Aktarım:** Onaylanan seçimler kilitlenir; hiçbir akademik kayıt fiziksel olarak silinmez (reddedilen/iptal edilen talepler arşivlenir; öğrenci hesapları `tokenVersion` artırımıyla pasife alınır). Mevcut öğrenciler için geriye dönük not girişi, transkript şartlı öğrenci not beyanı ve tek kullanımlık geçici şifre çıktılı CSV toplu aktarım (`parseStudentsCsv`) desteklenir.
* **Akademik Dönem, Profil & İndirilebilir Mevzuat:** Koordinatör yeni akademik dönem tanımlayıp seçim takvimini yönetebilir (`/koordinator/donemler`), öğrenciler profil iletişim bilgilerini güncelleyebilir (`/ogrenci/profil`) ve yetkili kullanıcılar resmi yönerge/formları indirebilir (`/yonergeler`).
* **İzlenebilir Belge Talepleri, Sürümleme & Mesajlaşma:** Koordinatör öğrenciden son tarihli ek belge talep edebilir (`REQUESTED → UPLOADED → APPROVED/REJECTED`), belgeler eski sürümü koruyarak sürümleyebilir, yazışmalara dosya eki eklenebilir ve okunmamış mesaj bildirimleri izlenir.

---

## 🐳 Docker ile Çalıştırma ve Temiz Ortam Kurulumu

Proje, temiz bir ortamda veritabanı ve uygulama ile birlikte tek komutla ayağa kalkacak şekilde Dockerize edilmiştir (`Dockerfile` + `docker-compose.yml`).

### Docker Bilgileri (Sürüm, Ortam ve Portlar)

| Özellik | Değer / Detay |
| :--- | :--- |
| **Konteyner İmajları** | `node:20-bookworm-slim` (3 aşamalı multi-stage: `deps` → `builder` → `runner`) ve `postgres:16-alpine` |
| **Uygulama & ORM Sürümleri** | Next.js `14.2`, Prisma `5.22`, PostgreSQL `16` |
| **Docker Gereksinimi** | Docker Engine `24+` ve Docker Compose v2 (`docker compose` CLI) |
| **Test Edilen Ortam** | Docker Compose v2 temiz ortam kurulumu (Windows / Linux Docker Desktop uyumlu; son teslim öncesi hedef makinedeki `docker --version` ve `docker compose version` çıktıları teslim formuna eklenmelidir) |
| **Port Eşlemeleri** | `3000:3000` (`app` servisi → `http://localhost:3000`, dışa açık web/API) · `5432` (`db` servisi → yalnızca Docker iç ağı `db:5432`, güvenlik gereği dışa kapalı) |
| **Kalıcı Depolama** | `pgdata` Docker hacmi (`/var/lib/postgresql/data`) |

### 1. Tek Komutla Başlatma (ZIP veya Git Deposundan)

**A) Google Drive ZIP Arşivinden Kurulum:**
1. İndirdiğiniz ZIP arşivini bir klasöre çıkartın ve terminalden `docker-compose.yml` dosyasının bulunduğu dizine girin:
   ```bash
   cd cap-ydp-otomasyon
   docker compose up --build
   ```

**B) Git Deposundan Kurulum:**
```bash
git clone https://github.com/arminhere/cap-ydp-otomasyon.git
cd cap-ydp-otomasyon
docker compose up --build
```

Bu komut:
1. `postgres:16-alpine` veritabanı servisini başlatır ve sağlık kontrolünü (`pg_isready`) bekler.
2. Multi-stage `Dockerfile` ile uygulamayı derler.
3. Konteyner açılışında şemayı otomatik uygular (`npx prisma db push`), başlangıç verilerini yükler (`npm run db:seed`) ve uygulamayı `3000` portunda başlatır.

Uygulamaya tarayıcıdan **[http://localhost:3000](http://localhost:3000)** adresinden erişebilirsiniz.

* **Erişim & Çerez Notu:** `NODE_ENV=production` altında oturum çerezleri `Secure` bayrağıyla gönderildiği için tarayıcıdan mutlaka **`http://localhost:3000`** üzerinden erişilmelidir (`127.0.0.1` veya LAN IP yerine `localhost` kullanınız; tarayıcılar `localhost`u güvenli bağlam olarak kabul eder).
* **Yerel Kurulum Test Hesapları:** Konteyner ilk açılışta `npm run db:seed` ile **7 sentetik test hesabını** (Koordinatör, Bölüm Başkanı ve 5 farklı ÇAP/YDP öğrenci senaryosu) otomatik oluşturur. Tüm kullanıcı adı, şifre ve senaryo detayları için aşağıdaki [Değerlendirme ve Test Hesapları](#-değerlendirme-ve-test-hesapları-sentetik-veri) tablosuna bakınız.
* **Durdurma ve Durum Kontrolü:**
  ```bash
  docker compose ps            # Çalışan servis durumunu ve sağlık kontrolünü gösterir
  docker compose logs -f app   # Uygulama loglarını canlı izler
  docker compose down          # Konteynerleri verileri (pgdata) koruyarak durdurur
  docker compose down -v       # Konteynerleri ve veritabanı hacmini tamamen sıfırlar
  ```

### 2. Çalışan Docker Kurulumunu Güncelleme (Verileri Koruyarak)
Bu kurulumda tüm PostgreSQL kayıtları ve yüklenen dosyalar (`Document.contentBytes`) kalıcı `pgdata` Docker hacminde tutulur; yalnızca `app` konteyneri durumsuz (stateless) olarak yeniden derlenir.

1. **Veritabanı yedeği alın** (önerilir):
   ```bash
   # Linux / macOS
   docker compose exec db pg_dump -U postgres cap_ydp > backup.sql

   # Windows PowerShell
   docker compose exec -T db pg_dump -U postgres cap_ydp | Out-File -Encoding utf8 backup.sql
   ```
2. **Güncel kodu çekin** *(konteyner içinde değil, ana bilgisayarda `docker-compose.yml` dosyasının bulunduğu klasörde)*:
   ```bash
   git pull origin main
   ```
3. **Yalnızca `app` konteynerini yeniden derleyip başlatın** (`db` ve `pgdata` korunur):
   ```bash
   docker compose up -d --build app
   ```
   * `package.json` veya `prisma/schema.prisma` değiştiyse ve önbellek yenilenmesi gerekiyorsa:
     ```bash
     docker compose build --no-cache app
     docker compose up -d app
     ```
   * Konteynerin sorunsuz açıldığını doğrulamak için:
     ```bash
     docker compose logs -f --tail=100 app
     ```

**Güncelleme Notları (Önemli):**
* Normal bir güncellemede **kesinlikle `docker compose down -v` kullanmayın** (`-v` bayrağı `pgdata` veritabanı hacmini siler).
* `Dockerfile` başlangıç komutu her açılışta `npx prisma db push --skip-generate && npm run db:seed && npm start` çalıştırır. Mevcut öğrenci/belge kayıtları ve özel kural değerleri (`ProgramRule.value`) korunur; ancak `db:seed` 7 sentetik test hesabının şifrelerini, `2026-2027 GUZ` aktif dönem bayrağını ve tohum kural açıklamalarını varsayılana sıfırlar. Uzun ömürlü üretim ortamında ilk kurulumdan sonra `npm run db:seed` adımını başlangıç komutundan çıkarın; yıkıcı şema değişikliklerinde ise `prisma db push` yerine `prisma migrate deploy` kullanın.
* Aktif kullanıcı oturumlarının düşmemesi için `AUTH_SECRET` değerini güncellemeler arasında sabit tutun (üretim ortamında varsayılan değeri değiştirin).

**`fatal: not a git repository` Hatası Alınıyorsa:**
* Komutun konteyner kabuğu içinde değil, ana makinede `docker-compose.yml` dosyasının bulunduğu dizinde çalıştırıldığından emin olun.
* Proje ZIP olarak indirilip `.git` klasörü olmadan kurulduysa, mevcut `pgdata` hacmini kaybetmeden aynı klasörü Git deposuna bağlayabilirsiniz *(önce yukarıdaki DB yedeğini alın ve varsa `docker-compose.yml` içindeki özel ayarları not edin; `.env` dosyası korunur)*:
  ```bash
  git init
  git remote add origin https://github.com/arminhere/cap-ydp-otomasyon.git
  git fetch origin
  git checkout -B main origin/main --force
  docker compose up -d --build app
  ```
* Farklı isimde yeni bir klasöre klonlanacaksa, Docker Compose hacim adını klasör adından türettiği için (`<klasor>_pgdata`) mevcut veritabanına bağlanmak adına eski proje adıyla çalıştırın (`docker volume ls` ile mevcut hacim adını görebilirsiniz):
  ```bash
  docker compose -p <eski-klasor-adi> up -d --build app
  ```

### 3. Sıfırdan Temiz Ortam Testi (Volume Sıfırlama)
Yalnızca geliştirme/demo ortamında önceden kalan tüm verileri silip sıfırdan kurulumu doğrulamak için:
```bash
docker compose down -v
docker compose up --build
```

---

## 🚀 Yerel Geliştirme Ortamı Kurulumu (Local Setup)

### Gereksinimler
* **Node.js** (v20+)
* **PostgreSQL** (Neon Cloud veya yerel PostgreSQL)

### Adımlar
1. **Depoyu klonlayın ve bağımlılıkları kurun:**
   ```bash
   git clone https://github.com/arminhere/cap-ydp-otomasyon.git
   cd cap-ydp-otomasyon
   npm install
   ```
2. **Ortam değişkenlerini ayarlayın:**
   ```bash
   cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
   ```
   `.env` dosyasında `DATABASE_URL` ve güçlü bir `AUTH_SECRET` değerinin tanımlı olduğundan emin olun.
3. **Veritabanı şemasını uygulayın ve sentetik verileri yükleyin:**
   ```bash
   npm run db:push
   npm run db:generate
   npm run db:seed
   ```
4. **Uygulamayı başlatın:**
   ```bash
   npm run dev
   ```

---

## 🔑 Değerlendirme ve Test Hesapları (Sentetik Veri)

Canlı ve Docker ortamlarında gerçek kişilere ait veri bulunmaz. Her rol için birbirinden farklı güçlü şifreler tanımlanmıştır (giriş ekranındaki değerlendirme rolü kısayolları yalnızca sentetik test hesaplarının e-posta ve şifre alanlarını hızlıca doldurur):

| Rol / Öğrenci | Program / Durum | E-posta | Şifre | Test Edilebilecek Senaryo |
| :--- | :--- | :--- | :--- | :--- |
| **Koordinatör** | Yönetim | `koordinator@selcuk.edu.tr` | `SelcukKoor!2026#` | Öğrenci kaydı, CSV aktarım, intibak özelleştirme, kural sürümleme, onay/not girişi, idari kararlar. |
| **Bölüm Başkanı** | Salt-Okunur | `baskan@selcuk.edu.tr` | `SelcukBsk&2026%` | Salt-okunur genel bakış, öğrenci kütüğü ve değiştirilemez denetim günlüğü (`AuditLog`) izleme. |
| **Ali Demir (Öğrenci)** | ÇAP · `ACTIVE` | `ogrenci@ogr.selcuk.edu.tr` | `SelcukOgr@2026$` | Onay bekleyen (`SUBMITTED`) 2026-2027 Güz ders seçimi, açık ek belge talebi, okunmamış mesaj, Dipnot #1 muafiyet. |
| **Zeynep Kaya (Öğrenci)** | ÇAP · `ACTIVE` | `zeynep.cap@ogr.selcuk.edu.tr` | `SelcukZyn!2026#` | Onaylı ders seçimi ve gerçek `FORM01` DOCX, onay bekleyen transkript kapısı (Transcript Gate), öğrenci not beyanı, `ADD` intibak dersi (`3301663`). |
| **Mert Arslan (Öğrenci)** | YDP · `ACTIVE` | `mert.ydp@ogr.selcuk.edu.tr` | `SelcukMrt@2026$` | Yan Dal ≥30 AKTS / ≥6 ders takibi, reddedilmiş ders seçimi (revizyon/yeniden gönderme), reddedilmiş belge (sürümleme), yazışma geçmişi. |
| **Elif Yılmaz (Öğrenci)** | ÇAP · `ACTIVE` (Risk) | `elif.uyari@ogr.selcuk.edu.tr` | `SelcukElf%2026&` | `ÇAP m.9(e)` **Kırmızı** uyarı (2. kez GANO < 2.72), `ÇAP m.9(d)` **Sarı** uyarı (1 boş dönem), `RuleEvaluationSnapshot` tarihçesi. |
| **Can Öztürk (Öğrenci)** | YDP · `FROZEN` | `can.dondurulmus@ogr.selcuk.edu.tr` | `SelcukCan*2026!` | Kaydı dondurulmuş (izinli) Yan Dal öğrencisi, onaylı `FREEZE_DECISION` PDF, kilitli ders seçimi ve yeniden aktifleştirme testi. |

---

## 🏗️ Mimari ve Veri Modeli (Architecture & Data Model)

* **Sunucu Mimarisi:** Next.js 14 App Router + React Server Components + Next.js Server Actions + Prisma ORM 5 + PostgreSQL.
* **Veri Modeli (23 İlişkisel Tablo):**
  * *Kimlik & Yetki:* `User`, `AuthToken`
  * *Akademik Yapı:* `HomeDepartment`, `Program`, `Protocol`, `ProtocolItem`, `Course`, `AcademicTerm`
  * *Öğrenci & İntibak:* `Student`, `ProgramEnrollment`, `StudentCourseOverride`, `CourseSelectionRequest`, `CourseSelectionItem`, `CourseAttempt`, `TermAcademicStatus`
  * *Belge & İletişim:* `Document` (`bytea` içerik + `supersedesId` sürümleme), `DocumentRequest`, `MessageThread`, `Message`
  * *Yönetişim & Mevzuat:* `ProgramRule`, `ProgramRuleHistory`, `RuleEvaluationSnapshot`, `AuditLog`

---

## 🔒 Güvenlik Önlemleri ve Kendi Test Ortamımızda Yapılan Sızma Testleri

### Alınan Güvenlik Önlemleri
1. **Sunucu Tarafı RBAC ve `/erisim-yok` (HTTP 403):** Tüm sayfalar ve Server Action'lar sunucu tarafında oturum ve rol doğrulaması yapar. Yetkisiz rol yönlendirmeleri `403 Erişim Yok` sayfasına düşer; Bölüm Başkanı tüm yazma işlemlerinden sunucu tarafında engellenir.
2. **Nesne Düzeyi Yetkilendirme (IDOR Koruması):** `/api/documents/[id]/download` uç noktası ve tüm öğrenci işlemleri, öğrencinin yalnızca kendi `studentId` kaydına erişmesine izin verir.
3. **Kimlik Doğrulama & Kaba Kuvvet Koruması:** `bcrypt` (cost 12) parola özeti, zamanlama saldırısı önlemi (olmayan kullanıcıda sahte bcrypt karşılaştırması), 5 hatalı denemede 15 dakikalık hesap kilidi, `HMAC SHA-256` imzalı `HttpOnly; SameSite=Lax` çerezler, her istekte canlı `User.status` ve `tokenVersion` oturum iptali denetimi ile en az 10 karakterli (yaygın şifre engelli) karmaşık parola politikası (`validatePasswordStrength`).
4. **Yüklenen Dosya İçerik & Sihirli Bayt (Magic-Byte) Doğrulaması:** `validateUploadedFile` yalnızca MIME tipine güvenmez; PDF (`%PDF-`), PNG, JPEG ve DOCX (ZIP yapısı + `[Content_Types].xml`) sihirli baytlarını denetler, çift uzantılı/çalıştırılabilir dosyaları (`.exe`, `.html`, `.svg`, vb.), PDF içi `/JavaScript` / `/JS` / `/OpenAction` / `/Launch` betiklerini ve makro içeren DOCX (`word/vbaProject.bin`) dosyalarını engeller.
5. **HTTP Güvenlik Başlıkları & Hata Maskeleme:** `next.config.mjs` (`poweredByHeader: false`) ve indirme uç noktasında `CSP`, `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` başlıkları uygulanır; özel `error.tsx` ve güvenli sunucu hata yakalama ile yığın izleri ve veritabanı hataları dışarı sızdırılmaz.
6. **Soft-Delete & Değiştirilemez Denetim Günlüğü:** Hiçbir kayıt fiziksel olarak silinmez (`ARCHIVE_STUDENT` ile hesap pasife alınır ve tüm geçmiş korunur); her işlem aktör, zaman damgası, IP ve önceki/sonraki JSON farkıyla `AuditLog` tablosuna yazılır.

### Kendi Test Ortamımızda Yapılan Sızma ve Doğrulama Testleri
* **Yetki Sınır Testleri (RBAC & IDOR):** Öğrenci oturumu ile koordinatör/bölüm başkanı rotalarına erişim ve başka öğrenci ID'si ile belge indirme denemelerinin sunucu tarafından `403` / `/erisim-yok` ile reddedildiği doğrulanmıştır.
* **Oturum Çerezi Bütünlük Testi (`auth.test.ts`):** İmzalanmış oturum çerezinin payload kısmındaki rol alanı (`COORDINATOR` → `DEPARTMENT_HEAD`) değiştirildiğinde `verifySession` tarafından `null` dönerek reddedildiği test edilmiştir.
* **Dosya Sahteciliği (File Spoofing) & Zararlı İçerik Testi (`security.test.ts`):** `.pdf` uzantılı sahte HTML/JS dosyası, `/JavaScript` gömülü PDF ve çift uzantılı (`shell.html.pdf`) yüklemelerin `validateUploadedFile` tarafından engellendiği doğrulanmıştır.
* **Zayıf Parola & Kaba Kuvvet Testleri (`security.test.ts`, `auth.test.ts`):** Ortak/zayıf şifrelerin reddedildiği ve hatalı girişlerde kullanıcı varlığını sızdırmayan tek tip hata mesajı döndüğü doğrulanmıştır.

---

## 🧪 Otomatik Testler

```bash
npm test
```
* **12/12 test geçmektedir** (`academic_rules.test.ts`, `auth.test.ts`, `change_password.test.ts`, `docx.test.ts`, `e2e_workflows.test.ts`, `security.test.ts`, `p1_features.test.ts`).

---

## 📄 Lisans ve Akademik Bilgi
Selçuk Üniversitesi Teknoloji Fakültesi Bilgisayar Mühendisliği Bölümü **BMU-2 Bitirme/Uygulama Projesi** kapsamında geliştirilmiştir. Tüm resmi form şablonları Selçuk Üniversitesi'ne aittir.
