export const PROTOCOL_FOOTNOTES: Record<number, string> = {
  1: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302458 kodlu Veri Yapıları (4. Yarıyıl Teknik Seçmeli) dersini alırsa 3301354 kodlu Veri Yapıları ve Uygulamaları dersinden muaf sayılacaktır.",
  2: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302758 kodlu Sayısal Sinyal İşleme (7. Yarıyıl Teknik Seçmeli) dersini alırsa 3301561 kodlu Sinyal İşleme (5. Yarıyıl Teknik Seçmeli) dersinden muaf sayılacaktır.",
  3: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302459 kodlu Mühendislik Veri Madenciliği (4. Yarıyıl Teknik Seçmeli) dersini alırsa 3301568 kodlu Veri Madenciliği (5. Yarıyıl Teknik Seçmeli) dersinden muaf sayılacaktır.",
  4: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302561 kodlu Makine Öğrenmesi ve Yapay Zekâ (5. Yarıyıl Teknik Seçmeli) dersini alırsa 3301651 kodlu Yapay Zeka dersinden muaf sayılacaktır.",
  5: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302659 kodlu Görüntü İşleme (6. Yarıyıl Teknik Seçmeli) dersini alırsa 3301653 kodlu Görüntü İşleme dersinden muaf sayılacaktır.",
  6: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302656 kodlu Gömülü Sistemler (6. Yarıyıl Teknik Seçmeli) dersini alırsa 3301663 kodlu Gömülü Sistemler (6. Yarıyıl Teknik Seçmeli) dersinden muaf sayılacaktır.",
  7: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302563 kodlu Robotik Sistemlere Giriş (5. Yarıyıl Teknik Seçmeli) dersini alırsa 3301665 kodlu Robotik (6. Yarıyıl Teknik Seçmeli) dersinden muaf sayılacaktır.",
  8: "Öğrenci Elektrik-Elektronik Müh. bölümünden 3302556 kodlu Veri İletişim Teknikleri (5. Yarıyıl Teknik Seçmeli) dersini alırsa 3301770 kodlu Veri İletişim Teknikleri (7. Yarıyıl Teknik Seçmeli) dersinden muaf sayılacaktır.",
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  TRANSCRIPT: "ÇAP / YDP Transkripti",
  COURSE_FORM_SIGNED: "İmzalı Ders Kayıt Formu (FORM01)",
  PROTOCOL_SIGNED: "İmzalı Kabul ve Protokol Formu",
  STUDENT_CERTIFICATE: "Öğrenci Belgesi",
  MAIN_GANO_DOCUMENT: "Ana Dal GANO Belgesi",
  PETITION: "Dilekçe",
  EXEMPTION_FORM: "Özel Şartlı Muafiyet Formu",
  FREEZE_DECISION: "Kayıt Dondurma / İzin Kararı",
  OTHER: "Diğer Resmi Belge",
};

export const RULE_KEY_LABELS: Record<string, string> = {
  MIN_ENTRY_GANO: "ÇAP Başvuru Asgari GANO",
  DISMISSAL_GANO_WARNING: "ÇAP Tek Seferlik GANO Alt Sınırı",
  GRADUATION_MIN_GANO: "ÇAP Mezuniyet ve İlişik Kesme Barajı",
  MAX_EMPTY_TERMS_DISMISSAL: "Üst Üste Ders Alınmayan Azami Dönem",
  GANO_WARNING_MARGIN: "GANO Uyarı Yaklaşma Payı",
  CAP_REQUIRED_AKTS: "ÇAP Asgari AKTS Yükü",
  CAP_MIN_ENTRY_SEMESTER: "ÇAP Başvuru En Erken Yarıyıl",
  CAP_MAX_ENTRY_SEMESTER: "ÇAP Başvuru En Geç Yarıyıl",
  CAP_MAX_DURATION_YEARS: "ÇAP Azami Öğrenim Süresi (Yıl)",
  YANDAL_MIN_ENTRY_GANO: "Yan Dal Başvuru Asgari GANO",
  YANDAL_MIN_ENTRY_SEMESTER: "Yan Dal Başvuru En Erken Yarıyıl",
  YANDAL_MAX_ENTRY_SEMESTER: "Yan Dal Başvuru En Geç Yarıyıl",
  YANDAL_MAIN_GANO_DISMISSAL: "Yan Dal Ana Dal Asgari GANO",
  YANDAL_PROGRAM_GANO_DISMISSAL: "Yan Dal Program Asgari GANO",
  YANDAL_REQUIRED_AKTS: "Yan Dal Sertifika Asgari AKTS",
  YANDAL_MIN_COURSES: "Yan Dal Asgari Ders Sayısı",
  YANDAL_MAX_EXTRA_TERMS: "Yan Dal Azami Ek Yarıyıl",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  USER_LOGIN: "Sisteme Giriş",
  CHANGE_PASSWORD: "Şifre Değişikliği",
  CREATE_STUDENT: "Yeni Öğrenci Kaydı",
  ARCHIVE_STUDENT: "Öğrenci Kaydı Arşivleme",
  BULK_IMPORT_STUDENTS: "Toplu Öğrenci Aktarımı (CSV)",
  UPDATE_PROFILE: "Öğrenci Profil Güncelleme",
  UPDATE_COORDINATOR_NOTE: "Koordinatör Özel Notu",
  EXECUTE_ADMIN_DECISION: "İdari Karar / Durum Değişikliği",
  SAVE_COURSE_SELECTION_DRAFT: "Ders Seçimi Taslağı Kaydetme",
  SUBMIT_COURSE_SELECTION: "Ders Seçimi Onaya Gönderme",
  APPROVE_COURSE_SELECTION: "Ders Seçimi Onayı (FORM01)",
  REJECT_COURSE_SELECTION: "Ders Seçimi Reddi",
  CANCEL_APPROVED_COURSE_SELECTION: "Onaylı Ders Seçimi Gerekçeli İptali",
  VERIFY_COURSE_GRADE: "Dönem Harf Notu Onayı",
  PROPOSE_COURSE_GRADE: "Öğrenci Dönem Notu Önerisi",
  RECORD_TERM_GANO: "Dönem GANO Kaydı ve Kural Kontrolü",
  RECORD_RETROACTIVE_COURSE_ATTEMPT: "Geriye Dönük Ders / Not İşleme",
  UPLOAD_DOCUMENT: "Belge Yükleme",
  APPROVE_DOCUMENT: "Belge Onayı",
  REJECT_DOCUMENT: "Belge Reddi",
  CREATE_DOCUMENT_REQUEST: "Ek Belge Talebi Oluşturma",
  SEND_MESSAGE: "Danışmanlık Mesajı Gönderimi",
  CREATE_CATALOG_COURSE: "Kataloğa Yeni Ders Ekleme",
  UPDATE_CATALOG_COURSE: "Katalog Dersi Güncelleme",
  ACTIVATE_COURSE: "Katalog Dersi Aktifleştirme",
  DEACTIVATE_COURSE: "Katalog Dersi Pasife Alma",
  STUDENT_COURSE_OVERRIDE: "Öğrenciye Özel İntibak Ders İşlemi",
  UPDATE_PROGRAM_RULE: "Yönerge Kural Eşiği Güncelleme",
  CREATE_ACADEMIC_TERM: "Yeni Akademik Dönem Oluşturma",
  UPDATE_ACADEMIC_TERM: "Akademik Dönem Takvimi Güncelleme",
  ACTIVATE_ACADEMIC_TERM: "Aktif Akademik Dönem Değişikliği",
  UPDATE_ANA_DAL_GRADUATION: "Ana Dal Mezuniyet Durumu Güncelleme",
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  User: "Kullanıcı Hesabı",
  Student: "Öğrenci Kaydı",
  ProgramEnrollment: "Program Kaydı",
  CourseSelectionRequest: "Ders Seçim Talebi",
  CourseAttempt: "Ders Denemesi",
  TermAcademicStatus: "Dönem Akademik Durumu",
  Document: "Resmi Belge",
  DocumentRequest: "Belge Talebi",
  Message: "Mesaj",
  Course: "Katalog Dersi",
  StudentCourseOverride: "Özel İntibak Dersi",
  ProgramRule: "Yönerge Kuralı",
};

export function formatSemester(semester?: string | null): string {
  if (semester === "GUZ") return "Güz";
  if (semester === "BAHAR") return "Bahar";
  return semester || "";
}

export function formatEnrollmentStatus(status?: string | null): string {
  switch (status) {
    case "ACTIVE":
      return "Aktif";
    case "FROZEN":
      return "Donduruldu";
    case "REMOVED":
      return "Kaydı Silindi";
    case "REMOVAL_PENDING":
      return "Silinme Bekliyor";
    case "COMPLETED":
      return "Mezun / Tamamlandı";
    case "WITHDRAWN":
      return "Ayrıldı";
    default:
      return status || "Aktif";
  }
}
