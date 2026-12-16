import { getCurrentUser } from "@/lib/session";
import { getProgramRules } from "@/lib/rules";
import { redirect } from "next/navigation";
import { BookOpen, FileText, CheckCircle2, AlertTriangle, ShieldCheck, Download } from "lucide-react";

export default async function RegulationsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [capRules, ydpRules] = await Promise.all([
    getProgramRules("CAP"),
    getProgramRules("YANDAL"),
  ]);

  const capRequiredAkts = capRules.CAP_REQUIRED_AKTS ?? 135;
  const capMinEntryGano = (capRules.MIN_ENTRY_GANO ?? 2.75).toFixed(2);
  const capDismissalWarn = (capRules.DISMISSAL_GANO_WARNING ?? 2.5).toFixed(2);
  const capGradMinGano = (capRules.GRADUATION_MIN_GANO ?? 2.72).toFixed(2);
  const capMaxEmptyTerms = capRules.MAX_EMPTY_TERMS_DISMISSAL ?? 2;

  const ydpRequiredAkts = ydpRules.YANDAL_REQUIRED_AKTS ?? 30;
  const ydpMinCourses = ydpRules.YANDAL_MIN_COURSES ?? 6;
  const ydpMinEntryGano = (ydpRules.YANDAL_MIN_ENTRY_GANO ?? 2.5).toFixed(2);
  const ydpMainDismissal = (ydpRules.YANDAL_MAIN_GANO_DISMISSAL ?? 2.3).toFixed(2);
  const ydpProgMin = (ydpRules.YANDAL_PROGRAM_GANO_DISMISSAL ?? 2.0).toFixed(2);
  const ydpMaxEmptyTerms = ydpRules.MAX_EMPTY_TERMS_DISMISSAL ?? 2;
  const ydpConsecutiveLowTerms = ydpRules.YANDAL_LOW_GANO_CONSECUTIVE_TERMS ?? 2;

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Yönergeler ve Mevzuat</h1>
        <p className="text-sm text-slate-500 mt-1">
          Selçuk Üniversitesi Senatosu tarafından onaylanan resmi ÇAP ve Yan Dal mevzuat kuralları (Güncel ayar değerleriyle dinamik olarak listelenir).
        </p>
      </div>

      {/* Grid of Governing Regulations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ÇAP Yönergesi Card */}
        <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Çift Ana Dal Programı (ÇAP) Yönergesi
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Selçuk Üniversitesi Senatosu Kararı (20.05.2026 / 2026-20). Teknoloji Fakültesi bölümleri arasındaki ikinci lisans diploması şartlarını kapsar.
          </p>

          <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50 p-3 rounded border border-slate-200">
            <div className="font-semibold text-slate-900 mb-1">Temel Başarı ve Mezuniyet Şartları:</div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <span>
                <strong>{capRequiredAkts} AKTS Protokol Yükü:</strong> EEM → Bilgisayar Mühendisliği protokolündeki 20 zorunlu ders ve 8 teknik seçmeli ders başarıyla tamamlanmalıdır (ortak dersler dahil lisans toplamı 240 AKTS, m.7(2)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
              <span>
                <strong>Başvuru ve Mezuniyet GANO:</strong> Başvuruda asgari ana dal GANO <strong>{capMinEntryGano}</strong> (m.5(d)); mezuniyet için ana daldan en az <strong>{capGradMinGano}</strong> GANO ve protokol derslerinin tamamlanması şarttır (m.8(c)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
              <span>
                <strong>{capDismissalWarn} GANO Tek Seferlik Muafiyet:</strong> Öğrencinin ana dal GANO&apos;su bir defaya mahsus <strong>{capDismissalWarn}</strong> altına düşebilir (m.9(e)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
              <span>
                <strong>{capGradMinGano} İlişik Kesme &amp; Boş Dönem:</strong> Ana dal GANO&apos;su ikinci kez <strong>{capGradMinGano}</strong> altına düşerse (m.9(e)) veya mazeretsiz üst üste <strong>{capMaxEmptyTerms}</strong> dönem ders alınmazsa (m.9(d)) ÇAP kaydı silinir.
              </span>
            </div>
          </div>
        </div>

        {/* Yan Dal Yönergesi Card */}
        <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600" />
            <h2 className="text-base font-bold text-slate-900">
              Yan Dal Programı (YDP) Yönergesi
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Selçuk Üniversitesi Yan Dal Yönergesi (Senato 26.10.2023 / 2023-131). Öğrencinin ilgi duyduğu alanda yan dal sertifikası almasını düzenler.
          </p>

          <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50 p-3 rounded border border-slate-200">
            <div className="font-semibold text-slate-900 mb-1">Temel Kurallar:</div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <span>
                <strong>Asgari Kredi ve Ders:</strong> Bölüm en az 60 AKTS ders havuzu ilan eder; öğrenci bu havuzdan en az <strong>{ydpRequiredAkts} AKTS</strong> ve <strong>{ydpMinCourses} ders</strong> tamamlayıp en az <strong>{ydpProgMin}</strong> yan dal GANO ile Yan Dal Sertifikası alır (m.5(1)(g), m.7(8)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
              <span>
                <strong>Başvuru Şartı:</strong> Başvuru sırasında ana dal GANO en az <strong>{ydpMinEntryGano}</strong> olmalıdır (m.5(1)(d)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
              <span>
                <strong>Ana Dal GANO Şartı:</strong> Yarıyıl sonu itibarıyla ana dal GANO&apos;su <strong>{ydpMainDismissal}</strong> altına düşen öğrencinin yan dal programından kaydı silinir (m.7(5)).
              </span>
            </div>
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
              <span>
                <strong>Yan Dal GANO &amp; İki Dönem Kuralı:</strong> Yan dal GANO&apos;su üst üste <strong>{ydpConsecutiveLowTerms}</strong> dönem <strong>{ydpProgMin}</strong> altına düşerse (m.7(6)) veya izinsiz üst üste <strong>{ydpMaxEmptyTerms}</strong> dönem ders alınmazsa (m.7(4)) kayıt silinir.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Official Documents in Repository */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Arşiv Belgeleri ve Şablonlar</h2>
        <div className="divide-y divide-slate-100 text-xs">
          {[
            {
              slug: "cap-yonergesi",
              title: "Selçuk Üniversitesi Çift Ana Dal Yönergesi (20.05.2026 / 2026-20)",
              meta: "Senato Onaylı Resmi Mevzuat (.pdf)",
              color: "text-blue-700",
            },
            {
              slug: "ydp-yonergesi",
              title: "Selçuk Üniversitesi Yan Dal Yönergesi (26.10.2023 / 2023-131)",
              meta: "Senato Onaylı Resmi Mevzuat (.pdf)",
              color: "text-purple-700",
            },
            {
              slug: "form01-sablon",
              title: "FORM01 - Ders Kayıt Formu Şablonu (.docx)",
              meta: "Resmi Fakülte Şablonu",
              color: "text-blue-600",
            },
            {
              slug: "ydp-formlari",
              title: "Yan Dal (YDP) Kabul, Protokol ve Ders Kayıt Formları (.pdf)",
              meta: "Resmi Fakülte Şablonu",
              color: "text-indigo-600",
            },
            {
              slug: "protokol-eem-bm",
              title: `Protokol - Elektrik-Elektronikten Bilgisayara (${capRequiredAkts} AKTS)`,
              meta: "Bölüm Kurulu Onaylı",
              color: "text-emerald-600",
            },
            {
              slug: "cap-rehberi",
              title: "Çift Anadal Rehberi (Teknoloji Fakültesi, Şubat 2025)",
              meta: "Öğrenci Kılavuzu",
              color: "text-purple-600",
            },
          ].map((doc) => (
            <div key={doc.slug} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className={`w-4 h-4 ${doc.color} shrink-0`} />
                <div>
                  <span className="font-medium text-slate-800 block">{doc.title}</span>
                  <span className="text-[11px] text-slate-400">{doc.meta}</span>
                </div>
              </div>
              <a
                href={`/api/regulations/${doc.slug}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 font-semibold transition shrink-0"
              >
                <Download className="w-3.5 h-3.5" /> İndir
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
