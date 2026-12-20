# Teslim Formu Hazır Cevapları (ÇAP Otomasyonu)

> **Teslim Formu:** https://forms.gle/KEvw9fhYCySbw6v28  
> **Son Teslim Tarihi:** **20 Aralık 2026 Pazar, saat 23:59**  
> **Önemli:** Form bireysel doldurulur ve gönderildikten sonra **düzeltme yapılamaz**. Göndermeden önce tüm bağlantıları, Drive paylaşım izinlerini ve test hesaplarını kontrol ediniz.

---

## 1. Canlı Uygulama
```text
https://cap-ydp-otomasyon.vercel.app/
```

---

## 2. Test Hesapları (Yalnızca Sentetik Proje Hesapları)
```text
- Koordinatör (Yönetim):
  E-posta: koordinator@selcuk.edu.tr
  Şifre:   SelcukKoor!2026#
  Kapsam:  Öğrenci kaydı, CSV toplu aktarım, intibak özelleştirme, kural sürümleme, onay/not girişi, idari kararlar.

- Bölüm Başkanı (Salt-Okunur):
  E-posta: baskan@selcuk.edu.tr
  Şifre:   SelcukBsk&2026%
  Kapsam:  Salt-okunur genel bakış, öğrenci kütüğü ve değiştirilemez denetim günlüğü (AuditLog).

- Öğrenci 1 — Ali Demir (ÇAP · ACTIVE · Onay Bekleyen Seçim & Belge Talebi):
  E-posta: ogrenci@ogr.selcuk.edu.tr
  Şifre:   SelcukOgr@2026$
  Senaryo: Onay bekleyen (SUBMITTED) 2026-2027 Güz ders seçimi (13 AKTS), açık ek belge talebi, okunmamış mesaj, Dipnot #1 muafiyet.

- Öğrenci 2 — Zeynep Kaya (ÇAP · ACTIVE · FORM01 & Transkript Kapısı):
  E-posta: zeynep.cap@ogr.selcuk.edu.tr
  Şifre:   SelcukZyn!2026#
  Senaryo: Onaylı ders seçimi ve otomatik üretilmiş gerçek FORM01 (.docx), onay bekleyen transkript kapısı, öğrenci not beyanı (AA/BA), ek intibak dersi (3301663).

- Öğrenci 3 — Mert Arslan (YDP · ACTIVE · Ret & Revizyon):
  E-posta: mert.ydp@ogr.selcuk.edu.tr
  Şifre:   SelcukMrt@2026$
  Senaryo: Yan Dal ≥30 AKTS / ≥6 ders takibi, reddedilmiş ders seçimi (revize edip yeniden gönderme), reddedilmiş belge (sürümleme), yazışma geçmişi.

- Öğrenci 4 — Elif Yılmaz (ÇAP · ACTIVE · Risk / Kırmızı Uyarı):
  E-posta: elif.uyari@ogr.selcuk.edu.tr
  Şifre:   SelcukElf%2026&
  Senaryo: ÇAP m.9(e) Kırmızı uyarı (2. kez GANO < 2.72), ÇAP m.9(d) Sarı uyarı (1 boş dönem), dondurulmuş RuleEvaluationSnapshot tarihçesi.

- Öğrenci 5 — Can Öztürk (YDP · FROZEN · Kayıt Dondurulmuş):
  E-posta: can.dondurulmus@ogr.selcuk.edu.tr
  Şifre:   SelcukCan*2026!
  Senaryo: İzinli/dondurulmuş Yan Dal öğrencisi, onaylı FREEZE_DECISION PDF belgesi, kilitli ders seçimi ve yeniden aktifleştirme testi.
```

---

## 3. Kaynak Kod (ZIP Google Drive Bağlantısı)
```text
[BURAYA GOOGLE DRIVE PAYLAŞIM BAĞLANTISINI YAPIŞTIRIN]
```
**ZIP Yükleme Kontrol Listesi:**
- [ ] ZIP içeriğine `src/`, `prisma/`, `documents/`, `final/`, `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `next.config.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`, `.env.example`, `README.md` dahil edilmelidir.
- [ ] `node_modules/`, `.next/`, `.git/`, `.env` ve `prof_12_18.txt` **KESİNLİKLE HARİÇ** tutulmalıdır.
- [ ] Google Drive paylaşım ayarı: **"Bağlantıya sahip olan herkes — Görüntüleyen (indirmeye izin ver)"** açık olmalıdır.

---

## 4. Docker ile Kurulum
```text
Kurulum (ZIP veya Git):
1. Arşivi çıkartın (veya: git clone https://github.com/arminhere/cap-ydp-otomasyon.git)
2. docker-compose.yml bulunan dizinde çalıştırın: docker compose up --build
3. Konteyner açılışında şema (npx prisma db push --skip-generate) ve 7 sentetik test hesabı (npm run db:seed) otomatik yüklenir.
4. Tarayıcıdan http://localhost:3000 adresini açın (Secure çerez nedeniyle localhost kullanınız).

Docker Bilgileri:
- İmajlar: node:20-bookworm-slim (3 aşamalı multi-stage) ve postgres:16-alpine
- Yığın: Next.js 14.2, Prisma 5.22, PostgreSQL 16
- Portlar: 3000:3000 (app — dışa açık web/API), 5432 (db — yalnızca Docker iç ağı db:5432)
- Kalıcı Hacim: pgdata (/var/lib/postgresql/data)
- Gereksinim / Test Edilen Ortam: Docker Engine 24+ / Docker Compose v2 [BURAYA HEDEF MAKİNEDEKİ `docker --version` VE `docker compose version` ÇIKTISINI EKLEYİN]

Detaylı rehber: final/DOCKER_KURULUM.md ve README.md
Yerel test hesapları: Yukarıdaki 2. maddede listelenen 7 sentetik hesap otomatik oluşturulur.
```

---

## 5. Tasarım Açıklaması Özeti
Ayrıntılı mimari, ER ve akış diyagramları, 23 tabloluk veri modeli, güvenlik önlemleri, test sonuçları ve 22 maddelik gereksinim izlenebilirlik tablosu **`final/TASARIM_ACIKLAMASI.md`** dosyasında (ZIP arşivi içinde) sunulmuştur.

```text
Sistem Mimarisi: Next.js 14.2 App Router (20 sayfa, 2 API uç noktası, 9 Server Action modülü) + Prisma ORM 5.22 + PostgreSQL 16 (canlı: Neon Serverless, yerel: Docker postgres:16-alpine).
Veri Modeli: 23 ilişkisel tablo (Kimlik, Akademik Yapı, Öğrenci/İntibak, bytea Belge/Sürümleme & Mesajlaşma, Sürümlü ProgramRule/ProgramRuleHistory/RuleEvaluationSnapshot ve değiştirilemez AuditLog).
Teknolojiler: Next.js 14.2, React 18.3, TypeScript 5.6 (strict), Prisma 5.22, PostgreSQL 16, Tailwind CSS 3.4, Zod 3.23, bcryptjs 2.4 (cost 12), PizZip/Docxtemplater, Node.js Test Runner + tsx, Docker multi-stage.
Güvenlik: Sunucu taraflı RBAC + HTTP 403 /erisim-yok, IDOR korumalı indirme, bcrypt cost 12 + zamanlama koruması + 5 hatalı girişte 15 dk kilit, HMAC SHA-256 HttpOnly/SameSite=Lax/Secure çerez + canlı tokenVersion iptali, güçlü parola politikası, magic-byte & zararlı PDF/makro DOCX taraması, CSP/HSTS/X-Frame-Options başlıkları, hata maskeleme ve append-only AuditLog.
Testler ve Sonuçlar: npm test 12/12 başarılı (academic_rules, auth, change_password, docx, e2e_workflows, p1_features, security — fail 0, 5.28s); npx tsc --noEmit 0 hata; npm run build 23/23 rota başarılı; db:seed 2x idempotent doğrulandı.
Ayrıntılı tasarım açıklaması ve 22 maddelik gereksinim izlenebilirlik tablosu: final/TASARIM_ACIKLAMASI.md
```
