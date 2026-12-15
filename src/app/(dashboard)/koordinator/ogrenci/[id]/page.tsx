import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import {
  User,
  BookOpen,
  FileText,
  MessageSquare,
  Award,
  CheckCircle,
  XCircle,
  Clock,
  Download,
  AlertTriangle,
  Lock,
  Save,
  PlusCircle,
  Shield,
  FileSignature,
  ArrowLeft,
  History,
  Paperclip,
} from "lucide-react";
import {
  recordRetroactiveAttemptAction,
} from "@/actions/gradeActions";
import { DeleteStudentButton } from "@/components/DeleteStudentButton";
import { DocumentUploadForm, GradeEntryRowForm, TermGanoForm } from "@/components/ActionFeedbackForms";
import { formatSemester, RULE_KEY_LABELS } from "@/lib/labels";
import {
  reviewDocumentAction,
  createDocumentRequestAction,
} from "@/actions/documentActions";
import { sendMessageWithAttachmentAction } from "@/actions/messageActions";
import { addStudentCourseOverrideAction } from "@/actions/courseActions";
import { requireUserWithRole } from "@/lib/session";
import {
  updateCoordinatorNoteAction,
  executeAdminDecisionAction,
  toggleAnaDalGraduatedAction,
} from "@/actions/studentActions";

export default async function CoordinatorStudentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const actor = await requireUserWithRole(["COORDINATOR"]);
  const student = await db.student.findUnique({
    where: { id: params.id },
    include: {
      user: true,
      homeDepartment: true,
      enrollments: {
        include: {
          program: true,
          protocol: {
            include: {
              items: { include: { course: true } },
            },
          },
          attempts: {
            include: { course: true, term: true },
            orderBy: { createdAt: "desc" },
          },
          termStatuses: {
            include: { term: true },
            orderBy: { term: { startDate: "desc" } },
          },
          ruleEvaluations: {
            include: { term: true },
            orderBy: { evaluatedAt: "desc" },
            take: 10,
          },
          courseOverrides: {
            include: { course: true },
            orderBy: { createdAt: "desc" },
          },
        },
      },
      documents: {
        orderBy: { uploadedAt: "desc" },
      },
      documentRequests: {
        orderBy: { createdAt: "desc" },
      },
      messageThreads: {
        include: {
          messages: {
            include: { sender: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!student) {
    notFound();
  }

  const enrollment = student.enrollments[0];
  const activeTerm = await db.academicTerm.findFirst({ where: { isCurrent: true } });
  const allTerms = await db.academicTerm.findMany({ orderBy: { startDate: "desc" } });
  const allCourses = await db.course.findMany({ where: { isActive: true }, orderBy: { code: "asc" } });
  const thread = student.messageThreads[0];
  const supersededDocIds = new Set(
    student.documents
      .map((d) => d.supersedesId)
      .filter((id): id is string => Boolean(id))
  );

  if (thread) {
    await db.message.updateMany({
      where: {
        threadId: thread.id,
        senderId: { not: actor.id },
        isRead: false,
      },
      data: { isRead: true },
    });
  }

  const statusBadge =
    enrollment?.status === "ACTIVE"
      ? { label: "Aktif", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" }
      : enrollment?.status === "FROZEN"
      ? { label: "Donduruldu (İzinli)", bg: "bg-blue-50 text-blue-700 border-blue-200" }
      : enrollment?.status === "REMOVED"
      ? { label: "Kaydı Silindi", bg: "bg-red-50 text-red-700 border-red-200" }
      : enrollment?.status === "COMPLETED"
      ? { label: "Mezun / Tamamlandı", bg: "bg-purple-50 text-purple-700 border-purple-200" }
      : { label: enrollment?.status || "Aktif", bg: "bg-slate-100 text-slate-700 border-slate-300" };

  return (
    <div className="space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link
          href="/koordinator/ogrenciler"
          className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-blue-600 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Öğrenci Kütüğüne Dön
        </Link>
        <span className="text-slate-300">/</span>
        <span className="text-slate-500 font-medium">
          {student.firstName} {student.lastName} ({student.programStudentNo})
        </span>
      </div>

      {/* Student Profile Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold text-xl">
            {student.firstName[0]}{student.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {student.firstName} {student.lastName}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusBadge.bg}`}>
                {statusBadge.label}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              ÇAP No: <span className="font-mono font-medium text-slate-800">{student.programStudentNo}</span> | Ana Dal No: <span className="font-mono font-medium text-slate-800">{student.mainStudentNo}</span>
            </p>
            {enrollment?.statusReason && (
              <p className="text-xs text-slate-600 mt-1 italic">
                İdari Karar Dayanağı: {enrollment.statusReason}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-200 font-medium">
            Bölüm: {student.homeDepartment.name}
          </span>
          <span className="px-3 py-1 bg-purple-50 text-purple-700 rounded-lg border border-purple-200 font-medium">
            Danışman: {student.advisorName}
          </span>
          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 font-medium">
            Kabul GANO: {student.admissionGano.toFixed(2)} ({student.admissionType})
          </span>
        </div>
      </div>

      {/* Tabs Container */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Course Attempts & Grade Verification */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 mb-4">
              <BookOpen className="w-5 h-5 text-blue-600" /> Ders Kayıt ve Deneme Geçmişi (Not Girişi)
            </h2>

            {enrollment?.attempts.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Öğrencinin henüz onaylanmış bir ders kaydı bulunmamaktadır.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 space-y-4">
                {enrollment?.attempts.map((att) => (
                  <div key={att.id} className="pt-4 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-800">
                        {att.course.code} - {att.course.name} ({att.course.akts} AKTS)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Dönem: {att.term.academicYear} {formatSemester(att.term.semester)} | Durum:{" "}
                        <span className={`font-semibold ${
                          att.status === "PASSED"
                            ? "text-emerald-600"
                            : att.status === "FAILED"
                            ? "text-red-600"
                            : att.status === "WITHDRAWN"
                            ? "text-slate-500"
                            : "text-amber-600"
                        }`}>
                          {att.status === "PASSED"
                            ? "GEÇTİ"
                            : att.status === "FAILED"
                            ? "KALDI"
                            : att.status === "EXEMPT"
                            ? "MUAF"
                            : att.status === "WITHDRAWN"
                            ? "İPTAL EDİLDİ"
                            : "KAYITLI"}
                        </span>
                        {att.letterGrade && ` (Harf Notu: ${att.letterGrade})`}
                        {att.proposedLetterGrade && att.status === "ENROLLED" && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                            Öğrenci Beyanı: {att.proposedLetterGrade}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Grade Update Form */}
                    {att.status !== "WITHDRAWN" && (
                      <GradeEntryRowForm
                        attemptId={att.id}
                        defaultGrade={att.letterGrade || att.proposedLetterGrade || "AA"}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Retroactive Course Attempt Entry Form */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-emerald-600" /> Geriye Dönük Ders / Not Kaydı Ekle (Mevcut Öğrenci İntibakı)
            </h2>
            <p className="text-xs text-slate-500">
              Daha önce bölüme kabul edilmiş öğrencilerin geçmiş dönemlerde aldığı dersler ve notlar onay kilidine takılmadan koordinatör tarafından geriye dönük işlenebilir.
            </p>

            <form
              action={async (formData) => {
                "use server";
                if (!enrollment) return;
                const courseId = formData.get("courseId") as string;
                const termId = formData.get("termId") as string;
                const letterGrade = formData.get("letterGrade") as string;
                const status = formData.get("status") as "PASSED" | "FAILED" | "EXEMPT";
                await recordRetroactiveAttemptAction(enrollment.id, courseId, termId, letterGrade, status);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs"
            >
              <div className="sm:col-span-2">
                <label className="block text-slate-600 font-semibold mb-1">Ders</label>
                <select
                  name="courseId"
                  required
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                >
                  {allCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name} ({c.akts} AKTS)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Alındığı Akademik Dönem</label>
                <select
                  name="termId"
                  required
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                >
                  {allTerms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.academicYear} {formatSemester(t.semester)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Harf Notu</label>
                <select
                  name="letterGrade"
                  required
                  defaultValue="AA"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-bold text-center outline-none focus:ring-1 focus:ring-blue-600"
                >
                  <option value="AA">AA (4.00)</option>
                  <option value="BA">BA (3.50)</option>
                  <option value="BB">BB (3.00)</option>
                  <option value="CB">CB (2.50)</option>
                  <option value="CC">CC (2.00)</option>
                  <option value="DC">DC (1.50)</option>
                  <option value="DD">DD (1.00)</option>
                  <option value="FF">FF (0.00)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Başarı Durumu</label>
                <select
                  name="status"
                  required
                  defaultValue="PASSED"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                >
                  <option value="PASSED">GEÇTİ (Başarılı)</option>
                  <option value="FAILED">KALDI (Başarısız)</option>
                  <option value="EXEMPT">MUAF (Özel Şartlı)</option>
                </select>
              </div>

              <div className="sm:col-span-3 flex items-end">
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded transition flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <PlusCircle className="w-4 h-4" /> Geriye Dönük Not Kaydını Sisteme İşle
                </button>
              </div>
            </form>
          </div>

          {/* Coordinator Course Customization Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-700" /> Öğrenciye Özel Ders Ekle / Çıkar (İntibak Özelleştirme)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Öğrencinin protokol müfredatına ek ders tanımlayın veya intibak nedeniyle gerekçeli olarak ders çıkarın.
                </p>
              </div>

              <form
                action={async (formData) => {
                  "use server";
                  await addStudentCourseOverrideAction(enrollment.id, formData);
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs p-4 bg-slate-50 rounded-lg border border-slate-200"
              >
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 font-semibold mb-1">Katalog Dersi</label>
                  <select
                    name="courseId"
                    required
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    {allCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name} ({c.akts} AKTS)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">İşlem</label>
                  <select
                    name="action"
                    required
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="ADD">Müfredata Ekle</option>
                    <option value="REMOVE">Müfredattan Çıkar</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Geçerlilik Tarihi</label>
                  <input
                    type="date"
                    name="effectiveAt"
                    defaultValue={new Date().toISOString().split("T")[0]}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-slate-600 font-semibold mb-1">Gerekçe (Zorunlu)</label>
                  <input
                    type="text"
                    name="reason"
                    required
                    placeholder="Örn: Fakülte İntibak Komisyonu kararı ile muaf / ek ders tanımlandı"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded transition shadow-sm"
                  >
                    Kaydet
                  </button>
                </div>
              </form>

              {enrollment.courseOverrides.length > 0 && (
                <div className="divide-y divide-slate-100 text-xs">
                  {enrollment.courseOverrides.map((ov) => (
                    <div key={ov.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-800">{ov.course.code}</span>{" "}
                        <span className="font-medium text-slate-700">{ov.course.name}</span>
                        <div className="text-slate-500 mt-0.5">
                          Gerekçe: {ov.reason} · Tarih: {new Date(ov.effectiveAt).toLocaleDateString("tr-TR")}
                        </div>
                      </div>
                      <span
                        className={`self-start sm:self-center px-2 py-0.5 rounded font-bold text-[10px] ${
                          ov.action === "ADD"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {ov.action === "ADD" ? "EKLENDİ" : "ÇIKARILDI"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Documents & Trackable Document Requests Section */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-600" /> Öğrenci Belge Arşivi ve Belge Talepleri
            </h2>

            {/* Coordinator Direct Document Upload */}
            <div className="p-4 bg-blue-50/40 rounded-lg border border-blue-200/80 space-y-3">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Koordinatör Doğrudan Belge Yükle (Resmi Yazı / Karar / Transkript)
              </h3>
              <DocumentUploadForm
                mode="main"
                studentId={student.id}
                terms={allTerms.map((t) => ({
                  id: t.id,
                  academicYear: t.academicYear,
                  semester: t.semester,
                }))}
              />
            </div>

            {/* Trackable Document Request Creation Form */}
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Ek Belge Talebi Oluştur
              </h3>
              <form
                action={async (formData) => {
                  "use server";
                  await createDocumentRequestAction(student.id, formData);
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs"
              >
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Belge Türü</label>
                  <select
                    name="documentType"
                    required
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="TRANSCRIPT">ÇAP / YDP Transkripti</option>
                    <option value="MAIN_GANO_DOCUMENT">Ana Dal GANO Belgesi</option>
                    <option value="STUDENT_CERTIFICATE">Öğrenci Belgesi</option>
                    <option value="EXEMPTION_FORM">Muafiyet Dilekçesi</option>
                    <option value="OTHER">Diğer Resmi Belge</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 font-semibold mb-1">Talep Başlığı</label>
                  <input
                    type="text"
                    name="title"
                    required
                    placeholder="Örn: 2026-2027 Güz Sonu Resmi Transkript"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Son Tarih (İsteğe Bağlı)</label>
                  <input
                    type="date"
                    name="dueDate"
                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    name="note"
                    placeholder="Öğrenciye açıklama / yönlendirme notu..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded transition shadow-sm"
                  >
                    Belge İste
                  </button>
                </div>
              </form>

              {student.documentRequests.length > 0 && (
                <div className="divide-y divide-slate-200 pt-2 text-xs">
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
                        ? "YÜKLENDİ"
                        : "İSTENDİ";
                    return (
                      <div key={req.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-800">{req.title}</span>
                          {req.dueDate && (
                            <span className="text-slate-400 ml-2">
                              (Son Tarih: {new Date(req.dueDate).toLocaleDateString("tr-TR")})
                            </span>
                          )}
                          {req.note && <p className="text-slate-500 text-[11px]">{req.note}</p>}
                        </div>
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 ${reqBadge}`}>
                          {reqLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {student.documents.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">Henüz yüklenmiş bir belge yok.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {student.documents.map((doc) => (
                  <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-800 flex flex-wrap items-center gap-2">
                        {doc.label}
                        {supersededDocIds.has(doc.id) ? (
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
                          {doc.approvalStatus === "APPROVED" ? "ONAYLANDI" : doc.approvalStatus === "REJECTED" ? "REDDEDİLDİ" : "BEKLİYOR"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {doc.originalName} ({Math.round(doc.sizeBytes / 1024)} KB) · {new Date(doc.uploadedAt).toLocaleDateString("tr-TR")}
                      </div>
                      {doc.reviewNote && (
                        <div className="text-xs text-red-600 mt-1 italic">
                          Ret Gerekçesi: {doc.reviewNote}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-200 transition"
                        title="İndir"
                      >
                        <Download className="w-4 h-4" />
                      </a>

                      {doc.approvalStatus === "PENDING" && (
                        <>
                          <form
                            action={async () => {
                              "use server";
                              await reviewDocumentAction(doc.id, "APPROVED");
                            }}
                          >
                            <button
                              type="submit"
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-medium"
                            >
                              Onayla
                            </button>
                          </form>

                          <form
                            action={async (formData) => {
                              "use server";
                              const note = (formData.get("note") as string) || "";
                              await reviewDocumentAction(doc.id, "REJECTED", note);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              name="note"
                              required
                              minLength={3}
                              placeholder="Ret gerekçesi..."
                              className="px-2 py-1 border border-slate-300 rounded text-xs outline-none"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-medium"
                            >
                              Reddet
                            </button>
                          </form>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Term GANO Entry & Regulation Check Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <Award className="w-5 h-5 text-selcuk-blue" /> Dönemlik GANO Girişi ve Mevzuat Kontrolü
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Öğrencinin onaylı resmi transkriptindeki dönem sonu ana dal ve ÇAP/YDP GANO değerlerini girin. Sistem o an geçerli yönerge kurallarına göre otomatik uyarı ve tarihsel değerlendirme kaydı üretir.
                </p>
              </div>
              <TermGanoForm
                enrollmentId={enrollment.id}
                terms={allTerms.map((t) => ({
                  id: t.id,
                  academicYear: t.academicYear,
                  semester: t.semester,
                }))}
              />
            </div>
          )}

          {/* Historical Immutable Rule Evaluation Snapshots */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <History className="w-5 h-5 text-purple-600" /> Tarihsel Mevzuat Değerlendirme Kütüğü
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Her GANO kaydında o tarihte geçerli olan yönerge eşikleri, sürümleri ve madde numaraları dondurularak saklanır. Sonradan yapılan kural değişiklikleri geçmiş değerlendirmeleri etkilemez.
                </p>
              </div>

              {enrollment.ruleEvaluations.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Henüz kaydedilmiş bir tarihsel mevzuat değerlendirmesi bulunmamaktadır.
                </p>
              ) : (
                <div className="space-y-3">
                  {enrollment.ruleEvaluations.map((snap) => {
                    let parsedAlerts: Array<{ level: string; text: string; sourceArticle: string }> = [];
                    let parsedRules: Record<string, { value: number; version: number; sourceArticle: string }> = {};
                    try {
                      parsedAlerts = JSON.parse(snap.alertsJson);
                    } catch {
                      parsedAlerts = [];
                    }
                    try {
                      parsedRules = JSON.parse(snap.rulesSnapshotJson);
                    } catch {
                      parsedRules = {};
                    }

                    const levelClass =
                      snap.highestLevel === "KIRMIZI"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : snap.highestLevel === "SARI"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200";

                    const levelText =
                      snap.highestLevel === "KIRMIZI"
                        ? "Kırmızı Uyarı"
                        : snap.highestLevel === "SARI"
                        ? "Sarı Uyarı"
                        : "Uygun";

                    return (
                      <div key={snap.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-slate-800">
                            {snap.term ? `${snap.term.academicYear} ${formatSemester(snap.term.semester)}` : "Genel Değerlendirme"}
                            <span className="text-slate-400 font-normal ml-2">
                              · {new Date(snap.evaluatedAt).toLocaleString("tr-TR")}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded font-bold border ${levelClass}`}>
                            {levelText}
                          </span>
                        </div>

                        <div className="text-slate-600 flex flex-wrap gap-3">
                          <span>Ana Dal GANO: <strong className="text-slate-900">{snap.mainGano !== null ? snap.mainGano.toFixed(2) : "—"}</strong></span>
                          <span>ÇAP/YDP GANO: <strong className="text-slate-900">{snap.programGano !== null ? snap.programGano.toFixed(2) : "—"}</strong></span>
                          <span>Boş Dönem Serisi: <strong className="text-slate-900">{snap.emptyTermStreak}</strong></span>
                        </div>

                        {parsedAlerts.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {parsedAlerts.map((a, idx) => (
                              <li key={idx} className="text-slate-700">
                                • <strong>[{a.sourceArticle}]</strong> {a.text}
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="pt-1.5 border-t border-slate-200/80 text-[11px] text-slate-500 flex flex-wrap gap-2">
                          <span className="font-semibold text-slate-600">Kullanılan Kural Sürümleri:</span>
                          {Object.entries(parsedRules)
                            .filter(([key]) =>
                              enrollment.program.type === "CAP"
                                ? !key.startsWith("YANDAL_")
                                : key.startsWith("YANDAL_") || key === "MAX_EMPTY_TERMS_DISMISSAL"
                            )
                            .map(([key, meta]) => (
                              <span key={key} className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-sans text-[11px]">
                                <strong>{RULE_KEY_LABELS[key] || key}:</strong> {meta.value} (v{meta.version}, {meta.sourceArticle})
                              </span>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Administrative Decisions, Private Notes & Messages */}
        <div className="space-y-6">
          {/* Administrative Decision Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" /> İdari Karar ve Durum Yönetimi
              </h2>
              <p className="text-xs text-slate-500">
                Sistem mevzuat eşiklerine göre uyarı üretir; mezuniyet, sertifika, kayıt dondurma veya ilişik kesme kararlarını gerekçesiyle koordinatör onaylar.
              </p>

              {/* Ana Dal Graduation Verification Toggle (ÇAP m.8(1)(ç) / YDP m.7(8)) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 block">
                    Ana Dal Mezuniyet Şartı
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {enrollment.anaDalGraduated
                      ? "Ana daldan mezuniyeti doğrulanmıştır (Mezuniyet/Sertifika kararı verilebilir)."
                      : "Ana daldan mezuniyet henüz doğrulanmadı (ÇAP m.8(1)(ç) / YDP m.7(8))."}
                  </span>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await toggleAnaDalGraduatedAction(enrollment.id, !enrollment.anaDalGraduated);
                  }}
                >
                  <button
                    type="submit"
                    className={`px-2.5 py-1 rounded font-semibold border transition shrink-0 ${
                      enrollment.anaDalGraduated
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {enrollment.anaDalGraduated ? "Mezun Onaylı ✓" : "Mezun Onayla"}
                  </button>
                </form>
              </div>

              <form
                action={async (formData) => {
                  "use server";
                  const newStatus = formData.get("newStatus") as string;
                  const reasonNote = formData.get("reasonNote") as string;
                  await executeAdminDecisionAction(enrollment.id, newStatus, reasonNote);
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Öğrenci Kayıt Durumu</label>
                  <select
                    name="newStatus"
                    defaultValue={enrollment.status}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="ACTIVE">Aktif (Öğrenim devam ediyor)</option>
                    <option value="FROZEN">Donduruldu (Mazeret/Dönem İzni - m.9(ç))</option>
                    <option value="REMOVED">Kayıt Silindi (İlişik Kesildi - m.9(d)/(e))</option>
                    <option value="COMPLETED">Mezun / Sertifika Hak Kazandı (ÇAP m.8 / YDP m.7(8))</option>
                    <option value="WITHDRAWN">Kendi İsteğiyle Ayrıldı (m.9(a))</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Dayanak ve Gerekçe Notu</label>
                  <textarea
                    name="reasonNote"
                    rows={2}
                    required
                    placeholder="Örn: 2026/14 sayılı Fakülte Yönetim Kurulu kararı uyarınca..."
                    defaultValue={enrollment.statusReason || ""}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition shadow-sm"
                >
                  İdari Kararı Kaydet ve Uygula
                </button>
              </form>
            </div>
          )}

          {/* Private Coordinator Note (Email L25: "Öğrenci görmez") */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> Koordinatör Özel Notu
            </h2>
            <p className="text-xs text-slate-500">
              Bu not yalnızca koordinatör tarafından görülebilir; öğrenci paneline hiçbir şekilde yansımaz.
            </p>

            <form
              action={async (formData) => {
                "use server";
                const note = formData.get("coordinatorNote") as string;
                await updateCoordinatorNoteAction(student.id, note);
              }}
              className="space-y-2 text-xs"
            >
              <textarea
                name="coordinatorNote"
                rows={3}
                defaultValue={student.coordinatorNote || ""}
                placeholder="Öğrenci hakkında özel danışmanlık notları..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-amber-50/50 outline-none focus:ring-1 focus:ring-amber-500"
              />
              <button
                type="submit"
                className="w-full py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg transition flex items-center justify-center gap-1 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" /> Özel Notu Kaydet
              </button>
            </form>
          </div>

          {/* Messages Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col h-[400px]">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 mb-3">
              <MessageSquare className="w-5 h-5 text-purple-600" /> Öğrenci ile Yazışma
            </h2>

            <div className="flex-1 overflow-y-auto space-y-3 p-2 bg-slate-50 rounded-lg border border-slate-100 text-xs">
              {!thread || thread.messages.length === 0 ? (
                <p className="text-slate-400 text-center py-6">Henüz bir mesaj bulunmuyor.</p>
              ) : (
                thread.messages.map((m) => {
                  const isCoord = m.sender.role === "COORDINATOR";
                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg max-w-[85%] ${
                        isCoord
                          ? "ml-auto bg-blue-600 text-white"
                          : "mr-auto bg-white border border-slate-200 text-slate-800"
                      }`}
                    >
                      <p>{m.body}</p>
                      {m.attachmentDocumentId && (
                        <a
                          href={`/api/documents/${m.attachmentDocumentId}/download`}
                          className={`mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold underline ${
                            isCoord
                              ? "bg-blue-700 text-blue-100 hover:text-white"
                              : "bg-slate-100 text-blue-700 hover:text-blue-900"
                          }`}
                        >
                          <Paperclip className="w-3 h-3" /> Ekli Dosyayı İndir
                        </a>
                      )}
                      <span className={`block text-[9px] mt-1 ${isCoord ? "text-blue-200" : "text-slate-400"}`}>
                        {new Date(m.createdAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <form
              action={async (formData) => {
                "use server";
                await sendMessageWithAttachmentAction(formData);
              }}
              className="mt-3 space-y-2"
            >
              <input type="hidden" name="targetStudentId" value={student.id} />
              <input type="hidden" name="subject" value="Danışmanlık Yazışması" />
              <div className="flex gap-2">
                <input
                  type="text"
                  name="message"
                  placeholder="Öğrenciye mesaj yazın..."
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold"
                >
                  Gönder
                </button>
              </div>
              <input
                type="file"
                name="attachment"
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-[10px] file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
              />
            </form>
          </div>

          {/* Archival: Soft-delete only (no records ever physically deleted) */}
          <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Kayıt Arşivleme (Pasife Alma)
            </h2>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Yönerge gereği hiçbir akademik kayıt fiziksel olarak silinmez. Bu işlem öğrenci hesabını pasife alır, program kaydını sonlandırır ve tüm geçmişi denetim günlüğünde korur.
            </p>
            <div className="pt-1">
              <DeleteStudentButton
                studentId={student.id}
                studentName={`${student.firstName} ${student.lastName}`}
                redirectTo="/koordinator/ogrenciler"
                variant="card"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
