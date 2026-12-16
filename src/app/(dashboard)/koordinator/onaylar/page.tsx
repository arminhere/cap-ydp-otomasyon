import { db } from "@/lib/db";
import { CheckSquare, FileText, Download, CheckCircle2, Lock } from "lucide-react";
import { CancelApprovedSelectionForm } from "@/components/ActionFeedbackForms";
import {
  CourseSelectionReviewActions,
  DocumentReviewActions,
} from "@/components/InteractiveActionForms";
import { DOC_TYPE_LABELS } from "@/lib/labels";

export default async function CoordinatorApprovalsPage() {
  const pendingRequests = await db.courseSelectionRequest.findMany({
    where: { status: "SUBMITTED" },
    include: {
      enrollment: {
        include: {
          student: { include: { homeDepartment: true } },
          protocol: true,
          program: true,
        },
      },
      term: true,
      items: {
        include: { course: true },
      },
    },
    orderBy: { submittedAt: "desc" },
  });

  const pendingDocuments = await db.document.findMany({
    where: {
      approvalStatus: "PENDING",
      documentType: { not: "MESSAGE_ATTACHMENT" },
      NOT: { label: { startsWith: "Mesaj Eki:" } },
    },
    include: { student: true },
    orderBy: { uploadedAt: "desc" },
  });

  const approvedRequests = await db.courseSelectionRequest.findMany({
    where: { status: "APPROVED" },
    include: {
      enrollment: {
        include: {
          program: true,
          student: { include: { homeDepartment: true } },
        },
      },
      term: true,
      items: {
        include: { course: true },
      },
    },
    orderBy: { decidedAt: "desc" },
    take: 20,
  });

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <CheckSquare className="w-6 h-6 text-amber-500" /> Onay ve İnceleme Merkezi
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Öğrencilerin dönemlik ders seçim taleplerini inceleyin, FORM01 belgesini üreterek onaylayın veya belgeleri doğrulayın.
        </p>
      </div>

      {/* 1. Pending Course Selection Requests */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="w-5 h-5 text-blue-600" /> Bekleyen Dönemlik Ders Seçim Talepleri ({pendingRequests.length})
        </h2>

        {pendingRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500/80 mb-1.5" />
            <p className="text-xs font-semibold text-slate-700">Bekleyen Ders Seçim Talebi Yok</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Öğrencilerden gelen tüm dönemlik ders kayıtları incelenip onaylanmıştır.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 space-y-4">
            {pendingRequests.map((req) => (
              <div key={req.id} className="pt-4 first:pt-0 flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-slate-900">
                    {req.enrollment.student.firstName} {req.enrollment.student.lastName} ({req.enrollment.student.programStudentNo})
                  </div>
                  <div className="text-xs text-slate-500">
                    Bölüm: {req.enrollment.student.homeDepartment.name} | Dönem: {req.term.academicYear} {req.term.semester === "GUZ" ? "Güz" : "Bahar"} | Toplam AKTS: <strong className="text-blue-700">{req.totalAkts} AKTS</strong>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {req.items.map((i) => (
                      <span
                        key={i.id}
                        className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded border border-slate-200"
                      >
                        {i.course.code} - {i.course.name} ({i.course.akts} AKTS)
                      </span>
                    ))}
                  </div>
                </div>

                <CourseSelectionReviewActions
                  requestId={req.id}
                  isYandal={req.enrollment.program.type === "YANDAL"}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Pending Documents */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <FileText className="w-5 h-5 text-amber-600" /> Bekleyen Öğrenci Belgeleri ({pendingDocuments.length})
        </h2>

        {pendingDocuments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500/80 mb-1.5" />
            <p className="text-xs font-semibold text-slate-700">Bekleyen Belge Bulunmuyor</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Öğrenciler tarafından yüklenen tüm transkript ve resmi evraklar onaylanmıştır.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {pendingDocuments.map((doc) => (
              <div key={doc.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800">
                    {doc.student.firstName} {doc.student.lastName} · <span className="text-slate-500 font-normal">{doc.label}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Tür: {DOC_TYPE_LABELS[doc.documentType] || "Resmi Belge"} · Dosya: {doc.originalName} ({Math.round(doc.sizeBytes / 1024)} KB) · Tarih: {new Date(doc.uploadedAt).toLocaleString("tr-TR")}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`/api/documents/${doc.id}/download`}
                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-200 transition"
                    title="İndir ve İncele"
                  >
                    <Download className="w-4 h-4" />
                  </a>

                  <DocumentReviewActions docId={doc.id} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Approved (Locked) Course Selections - Justified Cancellation / Revision */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <Lock className="w-5 h-5 text-emerald-600" /> Onaylanmış (Kilitli) Ders Seçimleri — Gerekçeli İptal / Düzeltme ({approvedRequests.length})
        </h2>
        <p className="text-xs text-slate-500">
          Onaylanan ders seçimleri öğrenci düzenlemesine kilitlidir. Mazeret veya resmi intibak değişikliği gerektiğinde koordinatör gerekçeli olarak iptal edip öğrenciye yeniden seçme hakkı açabilir (tüm kayıtlar denetim günlüğünde korunur).
        </p>

        {approvedRequests.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Henüz onaylanmış dönemlik ders seçimi bulunmamaktadır.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 space-y-4">
            {approvedRequests.map((req) => (
              <div key={req.id} className="pt-4 first:pt-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                    <span>
                      {req.enrollment.student.firstName} {req.enrollment.student.lastName} ({req.enrollment.student.programStudentNo})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      ONAYLANDI · KİLİTLİ
                    </span>
                    {req.formDocumentId && (
                      <a
                        href={`/api/documents/${req.formDocumentId}/download`}
                        className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline font-medium"
                      >
                        <Download className="w-3.5 h-3.5" />{" "}
                        {req.enrollment.program.type === "YANDAL" ? "YDP Formunu İndir" : "FORM01 İndir"}
                      </a>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    Bölüm: {req.enrollment.student.homeDepartment.name} | Dönem: {req.term.academicYear} {req.term.semester === "GUZ" ? "Güz" : "Bahar"} | Toplam: <strong className="text-blue-700">{req.totalAkts} AKTS</strong>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {req.items.map((i) => (
                      <span
                        key={i.id}
                        className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded border border-slate-200"
                      >
                        {i.course.code} - {i.course.name} ({i.course.akts} AKTS)
                      </span>
                    ))}
                  </div>
                </div>

                <CancelApprovedSelectionForm requestId={req.id} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
