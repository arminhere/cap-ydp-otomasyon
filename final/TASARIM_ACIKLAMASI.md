# ÇAP ve Yan Dal Yönetim Sistemi — Tasarım Açıklaması

> **Kurum:** Selçuk Üniversitesi Teknoloji Fakültesi — Bilgisayar Mühendisliği Bölümü  
> **Proje:** Çift Ana Dal (ÇAP) ve Yan Dal (YDP) Öğrenci Takip Otomasyonu (`bmu2-cap-yonetim` v1.0.1)  
> **Canlı Uygulama:** [https://cap-ydp-otomasyon.vercel.app/](https://cap-ydp-otomasyon.vercel.app/)  
> **Tarih:** 20 Aralık 2026  

---

## 1. Proje Özeti ve Tasarım İlkeleri

**ÇAP ve Yan Dal Yönetim Sistemi**, diğer mühendislik bölümlerinden Bilgisayar Mühendisliği Çift Ana Dal (ÇAP) veya Yan Dal (YDP) programlarına kabul edilmiş öğrencilerin; intibak protokollerini, dönemlik ders seçimlerini, resmi **FORM01** / **Yan Dal Ders Kayıt Formu** üretimini, belge/transkript onay süreçlerini, danışmanlık yazışmalarını ve Senato yönergesi uyum kontrollerini tek bir merkezi web platformu üzerinden yürütmek üzere geliştirilmiştir. Başvuru ve kabul seçimi fakülte tarafından sistem dışında yürütülür; sistem kabul sonrası akademik yaşam döngüsünü izler.

### Temel Tasarım İlkeleri
* **Manuel-Öncelikli, OBİS Bağımsız Takip:** Canlı OBİS entegrasyonu gerektirmez; tüm akademik kayıtlar benzersiz öğrenci anahtarları (`mainStudentNo`, `programStudentNo`) üzerinden kontrollü biçimde yönetilir.
* **Karar Yetkisi Koordinatördedir:** Sistem, Selçuk Üniversitesi ÇAP/YDP yönergelerine göre **Sarı** (uyarı) ve **Kırmızı** (ilişik kesme/süre aşımı koşulu) bildirimleri üretir; ancak hiçbir öğrenciyi otomatik olarak mezun etmez veya programdan çıkarmaz. Tüm idari kararlar gerekçe notuyla Koordinatör tarafından yürütülür.
* **Soft-Delete ve Değiştirilemezlik:** Akademik geçmişin bütünlüğü için hiçbir operasyonel kayıt fiziksel olarak silinmez. Ders seçimi revizyonları `CANCELLED`/`REJECTED` durumlarıyla korunur, öğrenci hesapları `tokenVersion` artırımıyla pasife alınır (`DISABLED`) ve her işlem ekleme-salt-okunur (`append-only`) `AuditLog` tablosuna kaydedilir.
* **Belge/Transkript Kapılı Kesinleştirme:** Koordinatör, ilgili döneme ait onaylı ÇAP/YDP transkripti sistemde bulunmadan ders harf notlarını kesinleştiremez. Öğrenciler ise dönem transkriptini yükledikten sonra yalnızca danışma amaçlı not beyanında bulunabilir.
* **Sürümlü Yönerge Motoru:** Sayısal eşikler kaynak koduna gömülmez; `ProgramRule` tablosunda tutulur, değiştikçe `ProgramRuleHistory` ile sürümlenir ve yapılan her GANO değerlendirmesi `RuleEvaluationSnapshot` içinde dondurulur.

---

## 2. Sistem Mimarisi

### 2.1 Katmanlı Mimari Diyagramı

```mermaid
flowchart TB
    U["Tarayıcı İstemcisi (Koordinatör / Öğrenci / Bölüm Başkanı)"]
    EDGE["HTTPS + Güvenlik Başlıkları (CSP, HSTS, X-Frame-Options) + HMAC Çerez"]
    subgraph NEXT["Next.js 14.2 App Router"]
        PAGES["React Server Component Sayfaları (20 sayfa)"]
        ACTIONS["Server Actions (9 modül)"]
        API["API Route Handlers (/api/documents, /api/regulations)"]
    end
    subgraph LIB["İş Mantığı ve Güvenlik Servisleri (src/lib/)"]
        AUTH["auth.ts / session.ts (bcrypt cost 12, HMAC, live tokenVersion)"]
        RULES["rules.ts (Dinamik Kural Motoru + Snapshot)"]
        DOCX["docx.ts (PizZip, XML kaçış, SDT onay kutusu, FORM01)"]
        SEC["security.ts (Magic-byte, aktif PDF/DOCX tarama, parola politikası)"]
        AUDIT["audit.ts / csv.ts / labels.ts"]
    end
    PRISMA["Prisma ORM 5.22"]
    DB["PostgreSQL 16 (Neon Serverless Cloud / Docker postgres:16-alpine)"]

    U --> EDGE
    EDGE --> PAGES
    EDGE --> ACTIONS
    EDGE --> API
    PAGES --> AUTH
    PAGES --> RULES
    ACTIONS --> AUTH
    ACTIONS --> RULES
    ACTIONS --> DOCX
    ACTIONS --> SEC
    ACTIONS --> AUDIT
    API --> AUTH
    AUTH --> PRISMA
    RULES --> PRISMA
    AUDIT --> PRISMA
    ACTIONS --> PRISMA
    API --> PRISMA
    PRISMA --> DB
```

### 2.2 Uygulama Rota Haritası

Uygulama toplam **20 sayfa (`page.tsx`)** ve **2 API uç noktası (`route.ts`)** içerir (`next build` çıktısında `/_not-found` ve `/icon.svg` dahil 23 rota üretilir):

| Rol / Kapsam | Rota | Erişim & Açıklama |
| :--- | :--- | :--- |
| **Genel / Giriş** | `/` | Oturum rolüne göre ilgili panoya yönlendiren kök yönlendirici. |
| **Genel / Giriş** | `/login` | Kaba kuvvet korumalı giriş ekranı ve 7 sentetik değerlendirme hesabı için hızlı doldurma kısayolları. |
| **Genel / Giriş** | `/erisim-yok` | Yetkisiz rol yönlendirmelerinde gösterilen HTTP 403 erişim engeli sayfası. |
| **Ortak (Oturumlu)** | `/sifre-degistir` | Mevcut şifre doğrulamalı ve `tokenVersion` yenilemeli şifre değiştirme ekranı. |
| **Ortak (Oturumlu)** | `/yonergeler` | Resmi ÇAP/YDP yönergeleri, protokol ve form indirme ekranı. |
| **Koordinatör** | `/koordinator` | Özet pano (bekleyen onaylar, riskli öğrenciler, aktif dönem). |
| **Koordinatör** | `/koordinator/ogrenciler` | Öğrenci listesi, yeni kayıt, CSV toplu aktarım, okunmamış mesaj rozetleri. |
| **Koordinatör** | `/koordinator/ogrenci/[id]` | Detaylı öğrenci dosyası: canlı yönerge uyarıları, AKTS/protokol özeti, not/GANO onayı, intibak `StudentCourseOverride`, Ana Dal mezuniyet anahtarı, ek belge talebi, mesajlaşma ve idari kararlar. |
| **Koordinatör** | `/koordinator/onaylar` | Bekleyen ders seçimi ve belge onay kuyruğu. |
| **Koordinatör** | `/koordinator/protokoller` | ÇAP/YDP protokolleri, dipnot muafiyetleri ve ders kataloğu yönetimi. |
| **Koordinatör** | `/koordinator/donemler` | Akademik dönem CRUD ve ders seçimi açılış/kapanış takvimi. |
| **Koordinatör** | `/koordinator/ayarlar` | Sürümlü `ProgramRule` yönetimi, `sourceArticle` düzenleme ve değişiklik geçmişi. |
| **Öğrenci** | `/ogrenci/ilerleme` | Program ilerleme, AKTS takibi, yönerge uyarıları ve transkript şartlı not beyanı. |
| **Öğrenci** | `/ogrenci/ders-secimi` | Dönem takvimi ve muafiyet/intibak kontrollü ders seçimi ve revizyon gönderimi. |
| **Öğrenci** | `/ogrenci/belgelerim` | Belge yükleme, sürüm güncelleme (`supersedesId`), ek belge taleplerini yanıtlama ve `FORM01` indirme. |
| **Öğrenci** | `/ogrenci/mesajlar` | Koordinatör ile dosya ekli yazışma ekranı. |
| **Öğrenci** | `/ogrenci/profil` | Telefon ve ikincil e-posta güncelleme ekranı. |
| **Bölüm Başkanı** | `/bolum-baskani/genel-bakis` | Salt-okunur istatistikler ve risk/onay özeti. |
| **Bölüm Başkanı** | `/bolum-baskani/ogrenciler` | Salt-okunur öğrenci kütüğü. |
| **Bölüm Başkanı** | `/bolum-baskani/denetim` | Sayfalanmış, Türkçeleştirilmiş değiştirilemez `AuditLog` izleme ekranı. |
| **API** | `/api/documents/[id]/download` | Oturum ve IDOR korumalı, `RFC 6266 / 5987` uyumlu `bytea` belge indirme uç noktası. |
| **API** | `/api/regulations/[slug]` | İzin listeli (`slug` allowlist) resmi mevzuat dosyası indirme uç noktası. |

### 2.3 Server Action Modülleri (`src/actions/`)

| Modül | Sorumluluk Alanı |
| :--- | :--- |
| `authActions.ts` | Giriş, çıkış, şifre değiştirme ve denetim günlüğü kaydı. |
| `studentActions.ts` | Öğrenci kaydı, CSV toplu aktarım, profil güncelleme, koordinatör notu, idari durum kararları, hesap arşivleme/yeniden aktifleştirme ve Ana Dal mezuniyet durumu. |
| `courseActions.ts` | Ders kataloğu CRUD, aktif/pasif yönetimi ve öğrenciye özel intibak (`StudentCourseOverride`). |
| `courseSelectionActions.ts` | Taslak/gönderim revizyonu, koordinatör onayı + otomatik `FORM01` üretimi, ret ve onaylı seçim iptali. |
| `gradeActions.ts` | Transkript kapılı harf notu onayı, öğrenci not beyanı, dönem GANO kaydı, `emptyTermStreak` ve `RuleEvaluationSnapshot` üretimi, geriye dönük not işleme. |
| `documentActions.ts` | Güvenli dosya yükleme (`bytea` + `sha256` + sürümleme), belge onay/ret ve ek belge talebi (`DocumentRequest`). |
| `messageActions.ts` | Koordinatör–öğrenci mesajlaşma ve güvenli ekli mesaj gönderimi. |
| `termActions.ts` | Akademik dönem oluşturma, seçim takvimi güncelleme ve aktif dönem değiştirme. |
| `ruleActions.ts` | `ProgramRule` eşik güncelleme, yeni kural tanımlama ve `ProgramRuleHistory` sürüm kaydı. |

### 2.4 Temel İş Akışı Diyagramları

#### A. Ders Seçimi Onayı ve Otomatik Resmi FORM01 (.docx) Üretimi

```mermaid
sequenceDiagram
    actor O as Öğrenci
    participant CS as courseSelectionActions.ts
    participant DX as docx.ts (PizZip)
    participant DB as PostgreSQL (Prisma)
    actor K as Koordinatör

    O->>CS: submitCourseSelectionAction(enrollmentId, termId, items)
    CS->>DB: Dönem penceresi, override, muafiyet ve tekrar kontrolü
    CS->>DB: Önceki DRAFT/SUBMITTED talebi CANCELLED yap + yeni SUBMITTED oluştur
    CS->>DB: AuditLog kaydı (SUBMIT_COURSE_SELECTION)
    K->>CS: approveCourseSelectionAction(requestId)
    CS->>DX: generateForm01Docx(data) (XML kaçış, SDT onay kutusu, >14 satır klonlama)
    DX-->>CS: Geçerli .docx Buffer + gerçek SHA-256
    CS->>DB: Transaction: Document (bytea) + APPROVED + emptyTermStreak=0 + CourseAttempt (ENROLLED)
    CS->>DB: AuditLog kaydı (APPROVE_COURSE_SELECTION)
```

#### B. Transkript Kapılı Not Beyanı, Koordinatör Onayı ve Snapshot Dondurma

```mermaid
sequenceDiagram
    actor O as Öğrenci
    participant D as documentActions.ts
    participant G as gradeActions.ts
    participant R as rules.ts
    participant DB as PostgreSQL (Prisma)
    actor K as Koordinatör

    O->>D: uploadDocumentAction(TRANSCRIPT, termId, PDF)
    D->>DB: Document (PENDING, bytea, sha256)
    O->>G: submitStudentGradeProposalAction(attemptId, letterGrade)
    G->>DB: Dönem transkripti var mı? (PENDING/APPROVED) -> proposedLetterGrade kaydet
    K->>G: recordGradeAction(attemptId, letterGrade) (Transkript henüz PENDING ise)
    G-->>K: Hata: Önce dönem transkripti onaylanmalıdır
    K->>D: reviewDocumentAction(transcriptId, APPROVED)
    K->>G: recordGradeAction(attemptId, letterGrade)
    G->>DB: CourseAttempt PASSED/FAILED + verifiedBy + evidenceDocumentId
    K->>G: recordTermGanoAction(enrollmentId, termId, mainGano, programGano)
    G->>R: createRuleEvaluationSnapshot(enrollmentId, termId, actorId)
    R->>DB: O anki kural eşiği, sürümü ve madde no ile dondurulmuş snapshot kaydet
```

---

## 3. Veri Tabanı Tasarımı ve Veri Modeli

### 3.1 Varlık-İlişki Diyagramı (ER Diagram)

```mermaid
erDiagram
    User ||--o| Student : "sahiptir"
    User ||--o{ AuthToken : "üretir"
    User ||--o{ Message : "gönderir"
    User ||--o{ AuditLog : "yürütür"
    HomeDepartment ||--o{ Student : "bağlıdır"
    HomeDepartment ||--o{ Protocol : "tanımlar"
    Program ||--o{ Protocol : "içerir"
    Program ||--o{ ProgramRule : "kurallandırır"
    Program ||--o{ ProgramEnrollment : "kayıtlar"
    Protocol ||--o{ ProtocolItem : "maddeler"
    Course ||--o{ ProtocolItem : "eşleşir"
    Student ||--o{ ProgramEnrollment : "kayıtlıdır"
    Student ||--o{ Document : "belgeleri"
    Student ||--o{ DocumentRequest : "talepleri"
    Student ||--o{ MessageThread : "yazışmaları"
    MessageThread ||--o{ Message : "mesajları"
    ProgramEnrollment ||--o{ CourseSelectionRequest : "seçimleri"
    CourseSelectionRequest ||--o{ CourseSelectionItem : "kalemleri"
    ProgramEnrollment ||--o{ CourseAttempt : "denemeleri"
    ProgramEnrollment ||--o{ TermAcademicStatus : "GANO kayıtları"
    ProgramEnrollment ||--o{ StudentCourseOverride : "intibakları"
    ProgramEnrollment ||--o{ RuleEvaluationSnapshot : "anlık görüntüler"
    AcademicTerm ||--o{ CourseSelectionRequest : "dönemi"
    AcademicTerm ||--o{ CourseAttempt : "dönemi"
    AcademicTerm ||--o{ TermAcademicStatus : "dönemi"
    AcademicTerm ||--o{ Document : "dönemi"
```

### 3.2 Veri Modeli Tabloları (23 İlişkisel Model)

| Grup | Tablo Adı | Temel Kısıtlar / İndeksler | Amaç ve Kritik Alanlar |
| :--- | :--- | :--- | :--- |
| **Kimlik & Yetki** | `User` | `@unique(email)` | Hesap, rol (`COORDINATOR` / `STUDENT` / `DEPARTMENT_HEAD`), `status`, `failedLoginCount`, `lockedUntil`, `tokenVersion`. |
| **Kimlik & Yetki** | `AuthToken` | `@unique(tokenHash)`, `@@index([tokenHash])` | Tek kullanımlık davet/sıfırlama belirteçleri (`INVITE` / `RESET`). |
| **Akademik Yapı** | `HomeDepartment` | `@unique(code)` | Ana dal bölümü ve izin verilen program türü (`CAP` / `YANDAL` / `BOTH`). |
| **Akademik Yapı** | `Program` | `@unique(code)` | `BM-CAP` (`CAP`) ve `BM-YDP` (`YANDAL`) program tanımları. |
| **Akademik Yapı** | `Protocol` | `@@unique([programId, homeDepartmentId, version])` | Sürümlü intibak protokolleri (135 AKTS ÇAP, 64 AKTS YDP havuzu). |
| **Akademik Yapı** | `ProtocolItem` | `@@index([protocolId])` | Zorunlu ders (`COURSE`) veya seçmeli yuva (`ELECTIVE_SLOT`), `akts`, `footnoteNo`. |
| **Akademik Yapı** | `Course` | `@unique(code)` | Bilgisayar Mühendisliği ders kataloğu, `akts`, teori/uygulama saati, `isActive`. |
| **Akademik Yapı** | `AcademicTerm` | `@@unique([academicYear, semester])` | Dönem tarihleri, `selectionOpenAt`, `selectionCloseAt`, `isCurrent`. |
| **Öğrenci & İntibak** | `Student` | `@unique(userId, mainStudentNo, programStudentNo)` | Öğrenci kimlik, iletişim, danışman, kabul yarıyılı/GANO/türü ve gizli `coordinatorNote`. |
| **Öğrenci & İntibak** | `ProgramEnrollment` | `@@unique([studentId, programId])` | Program kayıt durumu (`ACTIVE`/`FROZEN`/`REMOVAL_PENDING`/`REMOVED`/`COMPLETED`/`WITHDRAWN`), `emptyTermStreak`, `mainGanoBreaches`, `anaDalGraduated`. |
| **Öğrenci & İntibak** | `StudentCourseOverride` | `@@index([enrollmentId, courseId])` | Koordinatör gerekçeli öğrenciye özel ders ekleme/çıkarma (`ADD`/`REMOVE`). |
| **Öğrenci & İntibak** | `CourseSelectionRequest` | `@@index([enrollmentId, termId])` | Dönemlik seçim talebi (`DRAFT`/`SUBMITTED`/`APPROVED`/`REJECTED`/`CANCELLED`), `formDocumentId`, karar gerekçesi. |
| **Öğrenci & İntibak** | `CourseSelectionItem` | `@@index([requestId, courseId])` | Seçim talebindeki ders ve protokol yuvası ilişkisi. |
| **Öğrenci & İntibak** | `CourseAttempt` | `@@index([enrollmentId, courseId/termId])` | Ders alımı (`ENROLLED`/`PASSED`/`FAILED`/`EXEMPT`/`WITHDRAWN`), `letterGrade`, `proposedLetterGrade`, `evidenceDocumentId`. |
| **Öğrenci & İntibak** | `TermAcademicStatus` | `@@unique([enrollmentId, termId])` | Koordinatör onaylı `mainGano`, `programGano`, `sourceNote` ve doğrulama bilgisi. |
| **Belge & İletişim** | `Document` | `@@index([studentId, documentType])` | `contentBytes` (`bytea`), `sha256`, `isGenerated`, `approvalStatus`, `supersedesId` sürümleme. |
| **Belge & İletişim** | `DocumentRequest` | `@@index([studentId, status])` | Son tarihli ek belge talebi (`REQUESTED`/`UPLOADED`/`APPROVED`/`REJECTED`). |
| **Belge & İletişim** | `MessageThread` | — | Öğrenci bazlı danışmanlık yazışma başlığı (`OPEN`/`CLOSED`). |
| **Belge & İletişim** | `Message` | `@@index([threadId])` | Mesaj içeriği, `attachmentDocumentId` ve `isRead` durumu. |
| **Yönetişim & Mevzuat** | `ProgramRule` | `@@unique([programId, ruleKey])` | Dinamik sayısal yönerge eşikleri (`value`, `version`, `sourceArticle`). |
| **Yönetişim & Mevzuat** | `ProgramRuleHistory` | `@@index([ruleId])`, `@@index([programId, ruleKey])` | Kural değişiklik geçmişi (eski/yeni değer, sürüm, aktör, gerekçe). |
| **Yönetişim & Mevzuat** | `RuleEvaluationSnapshot` | `@@index([enrollmentId, evaluatedAt])` | Değerlendirme anındaki kuralların ve üretilen uyarıların dondurulmuş JSON görüntüsü. |
| **Yönetişim & Mevzuat** | `AuditLog` | `@@index([entityType, entityId])`, `@@index([actorId])` | Değiştirilemez denetim günlüğü (`beforeJson`, `afterJson`, `ipAddress`, `userAgent`). |

### 3.3 Öne Çıkan Veri Tasarım Kararları
* **Sunucusuz (Serverless) Kalıcılık için `bytea`:** Yüklenen PDF/PNG/JPEG/DOCX dosyaları ve üretilen `FORM01` belgeleri geçici dosya sistemi yerine doğrudan `Document.contentBytes` (`bytea`) alanında gerçek `SHA-256` özetiyle saklanır; böylece Vercel ve Docker hacimlerinde veri kaybı yaşanmaz.
* **Tarihsel Bütünlük (`RuleEvaluationSnapshot`):** `recordTermGanoAction`, önceki dönem ihlallerini bugünkü eşikle değil, o dönem kaydedilmiş dondurulmuş anlık görüntüdeki eşikle (`rulesSnapshotJson`) değerlendirir; ileride yapılan yönerge değişiklikleri geçmiş öğrencileri geriye dönük cezalandırmaz.

---

## 4. Kullanılan Teknolojiler

| Teknoloji / Paket | Sürüm | Kullanım Amacı ve Seçim Gerekçesi |
| :--- | :--- | :--- |
| **Next.js (App Router)** | `14.2` | Sunucu taraflı bileşenler (RSC), yerleşik Server Actions, API rotaları ve güvenli `outputFileTracingIncludes` ile `documents/` şablon paketleme. |
| **React** | `18.3` | İnteraktif istemci geri bildirim formları ve sunucu/istemci bileşen ayrımı. |
| **TypeScript** | `5.6` | `strict: true` ile uçtan uca tip güvenliği (`prisma/seed.ts` dahil). |
| **Prisma ORM** | `5.22` | Şema tabanlı PostgreSQL modellemesi, ilişkisel sorgular ve transaction bütünlüğü. |
| **PostgreSQL** | `16` | Neon Serverless (canlı bulut) ve `postgres:16-alpine` (Docker yerel) ile tam ilişkisel + `bytea` desteği. |
| **Tailwind CSS & Lucide React** | `3.4` / `0.453` | Selçuk Üniversitesi kurumsal lacivert-altın teması ve mobil uyumlu (`375x812`+) arayüz. |
| **Zod** | `3.23` | Server Action giriş doğrulaması ve anlamlı Türkçe hata mesajları. |
| **bcryptjs** | `2.4` | Maliyet faktörü `12` (`cost 12`) ile parola özetleme ve sabit zamanlı doğrulama. |
| **PizZip & Docxtemplater** | `3.1` / `3.50` | Resmi `FORM01` Word şablonunun `<w:sdt>` onay kutuları, XML kaçış ve dinamik satır klonlama ile doldurulması. |
| **Node.js Test Runner & tsx** | `Node 20+` / `4.23` | Harici test çerçevesi yükü olmadan TypeScript birim ve uçtan uca test yürütümü. |
| **Docker & Compose v2** | Multi-stage | `node:20-bookworm-slim` + `postgres:16-alpine` ile tek komutla tekrarlanabilir temiz ortam kurulumu. |

---

## 5. Güvenlik Önlemleri

1. **Sunucu Taraflı Rol Tabanlı Yetkilendirme (RBAC):** Tüm özel sayfalar ve Server Action'lar `requireUserWithRole(...)` veya `getCurrentUser()` üzerinden oturum ve rol doğrulaması yapar. Yetkisiz rol erişimleri `HTTP 403 /erisim-yok` sayfasına düşer. Bölüm Başkanı (`DEPARTMENT_HEAD`) tüm yazma işlemlerinden sunucu tarafında engellenir.
2. **Nesne Düzeyi Yetkilendirme (IDOR Koruması):** `/api/documents/[id]/download` uç noktası ve tüm öğrenci aksiyonları (ders seçimi, not beyanı, mesajlaşma, belge sürümleme), öğrencinin yalnızca kendi `studentId` kaydına erişmesine izin verir. `/api/regulations/[slug]` yalnızca izin verilen resmi belge anahtarlarını sunar.
3. **Kimlik Doğrulama & Oturum Güvenliği:**
   * `bcrypt` (cost `12`) ile parola özetleme ve olmayan kullanıcılar için sahte hash karşılaştırması (zamanlama saldırısı önlemi).
   * Tüm giriş hatalarında kullanıcı varlığını sızdırmayan tek tip hata mesajı (`"Geçersiz e-posta adresi veya şifre."`).
   * Ardışık **5 hatalı girişte 15 dakikalık hesap kilidi** (`failedLoginCount`, `lockedUntil`).
   * `HMAC SHA-256` (`crypto.timingSafeEqual`) ile imzalanmış `HttpOnly; SameSite=Lax; Secure` (üretimde) oturum çerezi (`bmu2_session`, 7 gün geçerli).
   * Her istekte canlı veritabanı `User.status`, `lockedUntil` ve `tokenVersion` kontrolü (anlık oturum iptali).
   * Üretim ortamında en az 16 karakterli `AUTH_SECRET` zorunluluğu.
   * Güçlü parola politikası (`validatePasswordStrength`): en az 10 karakter, büyük harf, küçük harf, rakam, özel karakter ve yaygın parola engeli; toplu aktarımda kriptografik `generateStrongTempPassword()`.
4. **Dosya Yükleme Güvenliği (`validateUploadedFile`):**
   * `10 MB` boyut limiti; çalıştırılabilir/tehlikeli uzantı (`.exe`, `.bat`, `.sh`, `.js`, `.php`, `.html`, `.svg`, `.ps1`, `.vbs`, `.dll` vb.) ve çift uzantı (ör. `shell.html.pdf`) engeli.
   * Yalnızca MIME tipine değil, gerçek **sihirli baytlara (magic bytes)** göre doğrulama: PDF (`%PDF-`), PNG, JPEG ve DOCX (ZIP yapısı + `[Content_Types].xml` + `word/document.xml`).
   * Aktif zararlı içerik taraması: PDF içinde `/JavaScript`, `/JS`, `/Launch`, `/OpenAction`, `/AA`, `/SubmitForm`, `<script`; DOCX içinde makro (`word/vbaProject.bin`) engeli.
5. **HTTP Güvenlik Başlıkları (`next.config.mjs`):** `poweredByHeader: false`, `Content-Security-Policy`, `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
6. **Hata Maskeleme ve Değiştirilemez Denetim:** Özel `error.tsx` ve `sanitizeErrorMessage` ile yığın izleri ve SQL/Prisma ayrıntıları gizlenir. Tüm mutasyonlar `AuditLog` tablosuna aktör, zaman, IP, `User-Agent` ve öncesi/sonrası JSON farkıyla yazılır.

---

## 6. Testler ve Sonuçları

### 6.1 Otomatik Test Paketi (`npm test`)

Son doğrulama tarihi: **20 Aralık 2026** (Node.js v26.15.1, Neon PostgreSQL): **12 / 12 test başarılı** (`fail 0`, `duration_ms: 5275.43`).

| Test Dosyası | Test Sayısı | Doğrulanan Senaryo / Kapsam | Sonuç |
| :--- | :-: | :--- | :---: |
| `academic_rules.test.ts` | 1 | ÇAP m.9(e) tek/çift düşüş (`<2.50` ve `[2.50, 2.72)`), ÇAP m.9(d) 1/2 boş dönem, `GANO_WARNING_MARGIN`, YDP m.7(5) `<2.30`, YDP m.7(6) ardışık `<2.00` (yapılandırılabilir dönem limiti), YDP m.7(9) ek yarıyıl limiti, geçersiz GANO sınır koruması ve dinamik eşik değişimi. | ✅ Geçti |
| `auth.test.ts` | 3 | `bcrypt >= 12` round hash/doğrulama; HMAC oturum çerezi oluşturma, doğrulama ve payload kurcalama reddi (`COORDINATOR → DEPARTMENT_HEAD`); geçerli girişler ve tek tip hata mesajı. | ✅ Geçti |
| `change_password.test.ts` | 1 | Şifre değiştirme akışı (yanlış mevcut şifre reddi, doğru mevcut şifre doğrulaması). | ✅ Geçti |
| `docx.test.ts` | 1 | `FORM01` `.docx` üretimi (öğrenci no, ad, akademik yıl, hedef bölüm, `☑` onay kutusu, XML karakter kaçışı `& < >`, `>14` ders satır klonlama) ve Yan Dal form uyarlaması (`YAN DAL DERS KAYIT FORMU`). | ✅ Geçti |
| `e2e_workflows.test.ts` | 1 | İzole geçici öğrenciyle uçtan uca akış: giriş → ders seçimi (`SUBMITTED`) → onay + gerçek `FORM01` üretimi (`bytea`, `sha256`) → transkript kapısı doğrulaması → onaylı transkript sonrası `PASSED/BA` not kaydı → temizlik (`finally`). | ✅ Geçti |
| `p1_features.test.ts` | 1 | CSV ayrıştırıcı (`parseStudentsCsv`): UTF-8 BOM, virgül ve noktalı virgül ayraçları, RFC 4180 tırnaklı alanlar, hatalı satır raporlama ve eksik sütun engeli. | ✅ Geçti |
| `security.test.ts` | 4 | Güçlü parola politikası ve kriptografik geçici şifre; magic-byte, çift uzantı ve zararlı PDF/PNG/JPEG doğrulaması; yapılandırılabilir `MAX_EMPTY_TERMS_DISMISSAL`; üretim ortamında `AUTH_SECRET` zorunluluğu. | ✅ Geçti |

### 6.2 Statik Kontrol, Derleme ve Veritabanı Doğrulamaları
* **TypeScript Katı Tip Kontrolü (`npx tsc --noEmit`):** `0` hata (`prisma/seed.ts` dahil).
* **Üretim Derlemesi (`npm run build`):** `23 / 23` rota başarıyla derlendi (Next.js 14.2.35, Prisma Client 5.22.0).
* **Seed İdempotens Doğrulaması:** `npm run db:seed` art arda 2 kez çalıştırıldı; **7 sentetik hesap** (Koordinatör, Bölüm Başkanı ve 5 farklı ÇAP/YDP öğrenci senaryosu) sıfır kopya kayıtla doğrulandı.
* **Manuel Güvenlik ve Arayüz Regresyonu:** Çoklu rol erişim sınırları (`403 /erisim-yok`), IDOR belge indirme engeli, Chrome masaüstü ve `375x812` mobil görünüm kontrolleri doğrulandı.

---

## 7. Gereksinim İzlenebilirlik Tablosu

| Kod | Gereksinim Tanımı | Dayanak / Yönerge | Uygulama (Dosya / Model) | Doğrulama / Test | Durum |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **G-01** | Sunucu taraflı rol ayrımı (Koordinatör, Öğrenci, Salt-Okunur Bölüm Başkanı) ve 403 sayfası | Sistem Güvenlik Gereksinimi | `src/lib/session.ts`, `src/app/erisim-yok/page.tsx`, tüm `layout.tsx` ve `src/actions/*.ts` | `auth.test.ts` + manuel RBAC kontrolü | ✅ Karşılandı |
| **G-02** | Nesne düzeyi yetkilendirme (IDOR korumalı belge indirme ve öğrenci verisi izolasyonu) | Sistem Güvenlik Gereksinimi | `src/app/api/documents/[id]/download/route.ts`, `studentActions.ts`, `documentActions.ts`, `messageActions.ts` | Manuel IDOR kontrolü + kod incelemesi | ✅ Karşılandı |
| **G-03** | Kaba kuvvet kilidi, zamanlama saldırısı koruması, güçlü parola ve canlı oturum iptali | Sistem Güvenlik Gereksinimi | `src/lib/auth.ts`, `src/lib/session.ts`, `src/lib/security.ts` (`User.tokenVersion`) | `auth.test.ts`, `security.test.ts` | ✅ Karşılandı |
| **G-04** | Yüklenen dosya magic-byte, uzantı ve aktif PDF/makro DOCX zararlı içerik taraması | Sistem Güvenlik Gereksinimi | `src/lib/security.ts` (`validateUploadedFile`), `documentActions.ts`, `messageActions.ts` | `security.test.ts` | ✅ Karşılandı |
| **G-05** | ÇAP başvuru asgari GANO (`2.75`) ve yarıyıl aralığı (`3–5`) kontrol uyarıları | ÇAP m.5(d), m.5(1)(f) | `src/lib/rules.ts` (`MIN_ENTRY_GANO`, `CAP_MIN/MAX_ENTRY_SEMESTER`) | `academic_rules.test.ts` | ✅ Karşılandı |
| **G-06** | ÇAP mezuniyet (`2.72`) ve tek/iki kez düşük GANO uyarı/ilişik kesme koşulu (`2.50` / `2.72`) | ÇAP m.8(c), m.9(e) | `src/lib/rules.ts`, `gradeActions.ts` (`mainGanoBreaches`, kronolojik sıralama) | `academic_rules.test.ts` + `Elif Yılmaz` senaryosu | ✅ Karşılandı |
| **G-07** | ÇAP azami öğrenim süresi (`7 yıl`) ve Ana Dal mezuniyet doğrulaması | 2547 m.44(c), ÇAP m.8(1)(d) | `src/lib/rules.ts` (`CAP_MAX_DURATION_YEARS`), `studentActions.ts` (`anaDalGraduated`) | Kod & şema doğrulaması | ✅ Karşılandı |
| **G-08** | Üst üste ders alınmayan dönem takibi (varsayılan `2` dönem) ve dondurma/izin istisnası | ÇAP m.9(ç)/(d), YDP m.7(4) | `src/lib/rules.ts` (`computeAndSyncEmptyTermStreak`), `ProgramEnrollment.status` | `security.test.ts`, `academic_rules.test.ts` + `Can Öztürk` senaryosu | ✅ Karşılandı |
| **G-09** | 135 AKTS EEM → Bilgisayar Mühendisliği ÇAP protokolü (20 zorunlu, 8 seçmeli yuva, 8 dipnot muafiyeti) | Resmi EEM→BM Protokolü | `prisma/seed.ts`, `src/lib/labels.ts` (`PROTOCOL_FOOTNOTES`), `Protocol` / `ProtocolItem` | Seed doğrulaması + `Ali Demir` Dipnot #1 muafiyet | ✅ Karşılandı |
| **G-10** | YDP başvuru barajları (`2.50`, `3–6` yarıyıl) ve `64 AKTS` havuzda `≥30 AKTS` & `≥6 ders` takibi | YDP m.5(1)(ç)/(d)/(g) | `prisma/seed.ts`, `src/lib/rules.ts`, `/ogrenci/ilerleme`, `/koordinator/ogrenci/[id]` | Seed doğrulaması + `Mert Arslan` senaryosu | ✅ Karşılandı |
| **G-11** | YDP ana dal (`<2.30`) ve ardışık YDP program GANO (`<2.00`) ile mezuniyet sonrası `2` ek yarıyıl takibi | YDP m.7(5)/(6)/(9) | `src/lib/rules.ts` (`YANDAL_MAIN_GANO_DISMISSAL`, `YANDAL_LOW_GANO_CONSECUTIVE_TERMS`, `YANDAL_MAX_EXTRA_TERMS`) | `academic_rules.test.ts` | ✅ Karşılandı |
| **G-12** | Yapılandırılabilir, sürümlü yönerge kuralları ve tarihsel anlık görüntü (Snapshot) | Yönetişim & İzlenebilirlik | `ProgramRule`, `ProgramRuleHistory`, `RuleEvaluationSnapshot`, `ruleActions.ts`, `/koordinator/ayarlar` | `academic_rules.test.ts`, `security.test.ts` + `Elif Yılmaz` senaryosu | ✅ Karşılandı |
| **G-13** | Öğrenciye özel gerekçeli/tarihli intibak dersi ekleme-çıkarma ve katalog yönetimi | Koordinatör İntibak İşleyişi | `StudentCourseOverride`, `courseActions.ts`, `/koordinator/protokoller` | `Zeynep Kaya` (`ADD 3301663`) senaryosu | ✅ Karşılandı |
| **G-14** | Akademik dönem yönetimi ve seçim takvimi penceresi zorunluluğu | Dönemlik İşleyiş | `AcademicTerm`, `termActions.ts`, `courseSelectionActions.ts`, `/koordinator/donemler` | `tsc`, `build` + kod doğrulaması | ✅ Karşılandı |
| **G-15** | Otomatik resmi `FORM01` / `Yan Dal Ders Kayıt Formu` (`.docx`) üretimi ve gerçek SHA-256 saklama | Resmi `FORM01` Şablonu | `src/lib/docx.ts`, `courseSelectionActions.ts`, `Document.contentBytes` | `docx.test.ts`, `e2e_workflows.test.ts` + `Zeynep Kaya` senaryosu | ✅ Karşılandı |
| **G-16** | Dönemlik transkript onay kapısı ve transkript şartlı öğrenci not beyanı | Bölüm İşleyişi | `src/actions/gradeActions.ts`, `CourseAttempt.proposedLetterGrade` | `e2e_workflows.test.ts` + `Zeynep Kaya` senaryosu | ✅ Karşılandı |
| **G-17** | Onay kilidi ve revizyon koruması (reddedilen/iptal edilen seçimlerin arşivlenmesi) | Veri Bütünlüğü | `courseSelectionActions.ts`, `CourseSelectionRequest.status` | `Mert Arslan` (`REJECTED`) senaryosu | ✅ Karşılandı |
| **G-18** | Son tarihli ek belge talebi (`DocumentRequest`) ve belge sürümleme (`supersedesId`) | Belge Yönetimi | `documentActions.ts`, `/ogrenci/belgelerim`, `/koordinator/ogrenci/[id]` | `Ali Demir` & `Mert Arslan` senaryoları | ✅ Karşılandı |
| **G-19** | Koordinatör–öğrenci dosya ekli mesajlaşma ve okunmamış bildirim rozeti | Danışmanlık İletişimi | `messageActions.ts`, `MessageThread`, `Message` | `Ali Demir` (okunmamış) & `Mert Arslan` senaryoları | ✅ Karşılandı |
| **G-20** | CSV toplu öğrenci aktarımı (geçici güçlü şifre ile) ve geriye dönük ders/not işleme | Operasyonel Verimlilik | `src/lib/csv.ts`, `studentActions.ts`, `gradeActions.ts` | `p1_features.test.ts` | ✅ Karşılandı |
| **G-21** | Soft-delete ve değiştirilemez `AuditLog` (Bölüm Başkanı salt-okunur denetim ekranı) | Denetlenebilirlik | `src/lib/audit.ts`, `AuditLog`, `/bolum-baskani/denetim` | Seed & manuel doğrulama | ✅ Karşılandı |
| **G-22** | Tek komutla temiz Docker kurulumu ve erişilebilir canlı bulut dağıtımı | Teslim Gereksinimi | `Dockerfile`, `docker-compose.yml`, `.dockerignore`, Vercel + Neon PostgreSQL | Canlı HTTP 200 + `final/DOCKER_KURULUM.md` | ✅ Karşılandı |

---

## 8. Mevzuat Karşılaştırma Notu

`documents/` dizinindeki resmi kaynaklar incelendiğinde iki belge arasında tarihsel bir fark tespit edilmiştir:
* `03 - Rehber` (Şubat 2025) belgesi 100'lük not sistemi eşiklerini (`70 / 65`) ve eski madde numaralarını (`m.4 / m.8`) referans almaktadır.
* `Cift Ana Dal Yonergesi_09062026155724.pdf` (2026) belgesi ise 4.00'lük sistemi (`2.72 / 2.50`) ve güncel madde numaralarını (`m.5 / m.9`) esas almaktadır.

Sistem, güncel **2026 ÇAP Yönergesi** varsayılanlarıyla (`2.72 / 2.50`, `m.5 / m.9`) yapılandırılmış; ancak olası senato/fakülte güncellemelerine karşı tüm sayısal eşikler ve `sourceArticle` referansları `/koordinator/ayarlar` ekranından sürümlü olarak düzenlenebilir tasarlanmıştır.
