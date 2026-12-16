import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import { FileCheck, UploadCloud, Download, AlertCircle, FileText, RefreshCw, ClipboardList } from "lucide-react";
import { DocumentUploadForm } from "@/components/ActionFeedbackForms";

export default async function StudentDocumentsPage() {
  const user = await requireUserWithRole(["STUDENT"]);
  const student = await db.student.findUnique({
    where: { userId: user.id },
    include: {
      documents: {
        orderBy: { uploadedAt: "desc" },
      },
      documentRequests: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const terms = await db.academicTerm.findMany({
    orderBy: { startDate: "desc" },
    select: { id: true, academicYear: true, semester: true },
  });

  const documents = student?.documents || [];
  const supersededIds = new Set(
    documents
      .map((d) => d.supersedesId)
      .filter((id): id is string => Boolean(id))
  );

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <FileCheck className="w-6 h-6 text-amber-500" /> Belge Arşivi ve Yükleme Merkezi
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          İmzalı ders kayıt formlarınızı, dönem sonu transkriptlerinizi ve diğer resmi evraklarınızı bu sayfadan yükleyebilir ve onay durumlarını takip edebilirsiniz.
        </p>
      </div>

      {/* Mandatory Transcript Notice */}
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
        <div>
          <strong className="font-semibold">Zorunlu Yönerge Kuralı:</strong> Her dönem sonunda bölümümüzden aldığınız derslerin güncel ÇAP/YDP transkript belgesini sisteme yüklemeniz zorunludur. Bu belge yüklenip onaylanmadan dönem sonu harf notlarınız kesinleşemez ve onaylanamaz.
        </div>
      </div>

      {/* Trackable Coordinator Document Requests */}
      {student?.documentRequests && student.documentRequests.length > 0 && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-amber-600" /> Koordinatör Belge Talepleri ({student.documentRequests.length})
          </h2>

          <div className="divide-y divide-slate-100 text-sm">
            {student.documentRequests.map((req) => {
              const reqBadge =
                req.status === "APPROVED"
                  ? "bg-emerald-100 text-emerald-800"
                  : req.status === "REJECTED"
                  ? "bg-red-100 text-red-800"
                  : req.status === "UPLOADED"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800";
              const reqLabel =
                req.status === "APPROVED"
                  ? "ONAYLANDI"
                  : req.status === "REJECTED"
                  ? "REDDEDİLDİ"
                  : req.status === "UPLOADED"
                  ? "YÜKLENDİ (İNCELEMEDE)"
                  : "İSTENDİ";

              return (
                <div key={req.id} className="py-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        {req.title}
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${reqBadge}`}>
                          {reqLabel}
                        </span>
                      </div>
                      {req.note && <p className="text-xs text-slate-500 mt-0.5">{req.note}</p>}
                      {req.dueDate && (
                        <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                          Son Teslim Tarihi: {new Date(req.dueDate).toLocaleDateString("tr-TR")}
                        </p>
                      )}
                    </div>
                  </div>

                  {(req.status === "REQUESTED" || req.status === "REJECTED") && (
                    <DocumentUploadForm
                      mode="request"
                      requestId={req.id}
                      documentType={req.documentType}
                      label={req.title}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Upload Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 mb-4">
          <UploadCloud className="w-5 h-5 text-blue-600" /> Yeni Belge Yükle
        </h2>

        <DocumentUploadForm mode="main" terms={terms} />
      </div>

      {/* Uploaded Documents List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-base font-semibold text-slate-800 mb-4">
          Yüklediğiniz Belgeler ({student?.documents.length ?? 0})
        </h2>

        {!student?.documents || student.documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
            <FileText className="w-8 h-8 text-slate-300 mb-1.5" />
            <p className="text-xs font-semibold text-slate-700">Yüklenmiş Belge Yok</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Henüz sisteme bir resmi evrak veya transkript belgesi yüklemediniz.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {student.documents.map((doc) => (
              <div key={doc.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" /> {doc.label}
                    {supersededIds.has(doc.id) ? (
                      <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-slate-200 text-slate-700">
                        Eski Sürüm (Arşiv)
                      </span>
                    ) : doc.supersedesId ? (
                      <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-blue-100 text-blue-800">
                        Güncel Sürüm
                      </span>
                    ) : null}
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                      doc.approvalStatus === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : doc.approvalStatus === "REJECTED"
                        ? "bg-red-100 text-red-800"
                        : "bg-amber-100 text-amber-800"
                    }`}>
                      {doc.approvalStatus === "APPROVED" ? "ONAYLANDI" : doc.approvalStatus === "REJECTED" ? "REDDEDİLDİ" : "ONAY BEKLİYOR"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {doc.originalName} ({Math.round(doc.sizeBytes / 1024)} KB) · {new Date(doc.uploadedAt).toLocaleString("tr-TR")}
                  </div>
                  {doc.reviewNote && (
                    <div className="text-xs text-red-600 mt-1 italic">
                      Koordinatör Notu: {doc.reviewNote}
                    </div>
                  )}
                  {!doc.isGenerated && (
                    <details className="pt-1">
                      <summary className="cursor-pointer text-[11px] font-medium text-blue-700 hover:underline inline-flex items-center gap-1 select-none">
                        <RefreshCw className="w-3 h-3" /> Yeni Sürüm Yükle (Eski sürüm arşivde korunur)
                      </summary>
                      <DocumentUploadForm
                        mode="version"
                        supersedesId={doc.id}
                        termId={doc.termId}
                        documentType={doc.documentType}
                        label={`${doc.label} (Yeni Sürüm)`}
                      />
                    </details>
                  )}
                </div>

                <a
                  href={`/api/documents/${doc.id}/download`}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold border border-slate-200 transition"
                >
                  <Download className="w-4 h-4" /> İndir
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
