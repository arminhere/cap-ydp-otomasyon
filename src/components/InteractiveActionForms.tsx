"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Paperclip,
  PlusCircle,
  Power,
  Save,
  Send,
  X,
} from "lucide-react";
import { formatSemester } from "@/lib/labels";
import { recordRetroactiveAttemptAction } from "@/actions/gradeActions";
import {
  addStudentCourseOverrideAction,
  createCourseAction,
  toggleCourseActiveAction,
  updateCourseAction,
} from "@/actions/courseActions";
import {
  createDocumentRequestAction,
  reviewDocumentAction,
} from "@/actions/documentActions";
import {
  approveCourseSelectionAction,
  rejectCourseSelectionAction,
} from "@/actions/courseSelectionActions";
import {
  executeAdminDecisionAction,
  toggleAnaDalGraduatedAction,
  updateCoordinatorNoteAction,
} from "@/actions/studentActions";
import { sendMessageWithAttachmentAction } from "@/actions/messageActions";
import {
  createAcademicTermAction,
  setActiveAcademicTermAction,
  updateAcademicTermWindowAction,
} from "@/actions/termActions";

interface SimpleCourseOption {
  id: string;
  code: string;
  name: string;
  akts: number;
}

interface SimpleTermOption {
  id: string;
  academicYear: string;
  semester: string;
}

function ActionFeedback({
  error,
  success,
  compact = false,
}: {
  error: string | null;
  success: string | null;
  compact?: boolean;
}) {
  if (!error && !success) return null;
  return (
    <div
      role="status"
      className={`${compact ? "px-2.5 py-1.5 text-[11px]" : "p-2.5 text-xs"} rounded-lg border flex items-start gap-1.5 ${
        error
          ? "bg-red-50 border-red-200 text-red-800"
          : "bg-emerald-50 border-emerald-200 text-emerald-800"
      }`}
    >
      {error ? (
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" />
      ) : (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
      )}
      <span>{error || success}</span>
    </div>
  );
}

/** Retroactive course attempt entry form for existing students */
export function RetroactiveAttemptForm({
  enrollmentId,
  courses,
  terms,
  electiveSlots = [],
}: {
  enrollmentId: string;
  courses: SimpleCourseOption[];
  terms: SimpleTermOption[];
  electiveSlots?: Array<{
    id: string;
    label: string;
    akts: number;
    footnoteNo?: number | null;
  }>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const courseId = (formData.get("courseId") as string) || "";
      const termId = (formData.get("termId") as string) || "";
      const letterGrade = (formData.get("letterGrade") as string) || "";
      const status = (formData.get("status") as "PASSED" | "FAILED" | "EXEMPT") || "PASSED";
      const protocolItemId = ((formData.get("protocolItemId") as string) || "").trim() || null;
      const res = await recordRetroactiveAttemptAction(
        enrollmentId,
        courseId,
        termId,
        letterGrade,
        status,
        protocolItemId
      );
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Geriye dönük ders ve not kaydı işlendi.");
        router.refresh();
      }
    } catch {
      setError("Kayıt işlenirken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ActionFeedback error={error} success={success} />
      <form
        action={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs"
      >
        <div className="sm:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Ders</label>
          <select
            name="courseId"
            required
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          >
            {courses.map((c) => (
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
            {terms.map((t) => (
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
            <option value="FD">FD (0.50)</option>
            <option value="FF">FF (0.00)</option>
            <option value="MU">MU (Muaf / Harf Notsuz)</option>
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

        {electiveSlots.length > 0 && (
          <div className="sm:col-span-2">
            <label className="block text-slate-600 font-semibold mb-1">
              Protokol Seçmeli Yuvası (Seçmeli / Dipnot Muafiyeti)
            </label>
            <select
              name="protocolItemId"
              defaultValue=""
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
            >
              <option value="">Otomatik Eşleştir (Zorunlu Ders)</option>
              {electiveSlots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.label} ({slot.akts} AKTS{slot.footnoteNo ? ` · Dipnot ${slot.footnoteNo}` : ""})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={`${electiveSlots.length > 0 ? "sm:col-span-1" : "sm:col-span-3"} flex items-end`}>
          <button
            type="submit"
            disabled={pending}
            className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded transition flex items-center justify-center gap-1.5 shadow-sm"
          >
            {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
            Geriye Dönük Not Kaydını Sisteme İşle
          </button>
        </div>
      </form>
    </div>
  );
}

/** Per-student curriculum override form (ADD / REMOVE with mandatory reason) */
export function StudentCourseOverrideForm({
  enrollmentId,
  courses,
}: {
  enrollmentId: string;
  courses: SimpleCourseOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await addStudentCourseOverrideAction(enrollmentId, formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("İntibak ders değişikliği gerekçesiyle kaydedildi.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("İntibak işlemi kaydedilirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ActionFeedback error={error} success={success} />
      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs p-4 bg-slate-50 rounded-lg border border-slate-200"
      >
        <div className="sm:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Katalog Dersi</label>
          <select
            name="courseId"
            required
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          >
            {courses.map((c) => (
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
            minLength={3}
            placeholder="Örn: Fakülte İntibak Komisyonu kararı ile muaf / ek ders tanımlandı"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={pending}
            className="w-full py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold rounded transition shadow-sm"
          >
            {pending ? "Kaydediliyor..." : "Kaydet"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Additional document request creation form */
export function CreateDocumentRequestForm({ studentId }: { studentId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await createDocumentRequestAction(studentId, formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Ek belge talebi öğrenciye iletildi.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Belge talebi oluşturulurken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <ActionFeedback error={error} success={success} compact />
      <form
        ref={formRef}
        action={handleSubmit}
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
            minLength={3}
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
            disabled={pending}
            className="w-full py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold rounded transition shadow-sm"
          >
            {pending ? "İsteniyor..." : "Belge İste"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Approve / Justified Reject buttons for pending documents */
export function DocumentReviewActions({
  docId,
  compact = false,
}: {
  docId: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApprove = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await reviewDocumentAction(docId, "APPROVED");
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Belge onaylanırken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  const handleReject = async (formData: FormData) => {
    setPending(true);
    setError(null);
    try {
      const note = (formData.get("note") as string) || "";
      const res = await reviewDocumentAction(docId, "REJECTED", note);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Belge reddedilirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleApprove}
          disabled={pending}
          className={`${
            compact ? "px-2.5 py-1 text-xs rounded" : "px-3 py-1.5 text-xs rounded-lg"
          } bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold transition`}
        >
          Onayla
        </button>

        <form action={handleReject} className="flex items-center gap-1">
          <input
            type="text"
            name="note"
            required
            minLength={3}
            placeholder={compact ? "Ret gerekçesi..." : "Gerekçe (zorunlu)..."}
            className={`${
              compact ? "px-2 py-1 rounded text-xs" : "px-2 py-1.5 rounded-lg text-xs"
            } border border-slate-300 outline-none focus:ring-1 focus:ring-red-500`}
          />
          <button
            type="submit"
            disabled={pending}
            className={`${
              compact ? "px-2.5 py-1 text-xs rounded" : "px-3 py-1.5 text-xs rounded-lg"
            } bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold transition`}
          >
            Reddet
          </button>
        </form>
      </div>
      {error && <ActionFeedback error={error} success={null} compact />}
    </div>
  );
}

/** Approve (generates FORM01/YDP form) & Justified Reject actions for course selections */
export function CourseSelectionReviewActions({
  requestId,
  isYandal = false,
}: {
  requestId: string;
  isYandal?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApprove = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await approveCourseSelectionAction(requestId);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Ders seçimi onaylanırken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  const handleReject = async (formData: FormData) => {
    setPending(true);
    setError(null);
    try {
      const note = (formData.get("note") as string) || "";
      const res = await rejectCourseSelectionAction(requestId, note);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Ders seçimi reddedilirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2 self-end md:self-center">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleApprove}
          disabled={pending}
          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition"
        >
          {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4" />}
          {isYandal ? "Onayla ve YDP Formu Üret" : "Onayla ve FORM01 Üret"}
        </button>

        <form action={handleReject} className="flex items-center gap-1">
          <input
            type="text"
            name="note"
            required
            minLength={3}
            placeholder="Ret gerekçesi (zorunlu)..."
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-1 focus:ring-red-500"
          />
          <button
            type="submit"
            disabled={pending}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition"
          >
            <X className="w-4 h-4" /> Reddet
          </button>
        </form>
      </div>
      {error && <ActionFeedback error={error} success={null} compact />}
    </div>
  );
}

/** Toggle Ana Dal graduation verification button */
export function ToggleAnaDalGraduatedButton({
  enrollmentId,
  anaDalGraduated,
}: {
  enrollmentId: string;
  anaDalGraduated: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await toggleAnaDalGraduatedAction(enrollmentId, !anaDalGraduated);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Ana dal mezuniyet durumu güncellenemedi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleToggle}
        disabled={pending}
        className={`px-2.5 py-1 rounded font-semibold border transition shrink-0 disabled:opacity-50 ${
          anaDalGraduated
            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
        }`}
      >
        {pending ? "Güncelleniyor..." : anaDalGraduated ? "Mezun Onaylı ✓" : "Mezun Onayla"}
      </button>
      {error && <ActionFeedback error={error} success={null} compact />}
    </div>
  );
}

/** Coordinator administrative decision form (Graduation / Certificate / Freeze / Removal) */
export function AdminDecisionForm({
  enrollmentId,
  currentStatus,
  currentReason,
  isYandal = false,
}: {
  enrollmentId: string;
  currentStatus: string;
  currentReason: string | null;
  isYandal?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const newStatus = (formData.get("newStatus") as string) || "";
      const reasonNote = (formData.get("reasonNote") as string) || "";
      const res = await executeAdminDecisionAction(enrollmentId, newStatus, reasonNote);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("İdari karar kaydedildi ve denetim kütüğüne işlendi.");
        router.refresh();
      }
    } catch {
      setError("İdari karar kaydedilirken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ActionFeedback error={error} success={success} compact />
      <form action={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Öğrenci Kayıt Durumu</label>
          <select
            name="newStatus"
            defaultValue={currentStatus}
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="ACTIVE">Aktif (Öğrenim devam ediyor)</option>
            <option value="FROZEN">Donduruldu (Mazeret/Dönem İzni - m.9(ç))</option>
            <option value="REMOVAL_PENDING">Silinme Bekliyor (İnceleme / Uyarı Aşaması)</option>
            <option value="REMOVED">Kayıt Silindi (İlişik Kesildi - m.9(d)/(e))</option>
            <option value="COMPLETED">
              {isYandal
                ? "Yan Dal Sertifikası Hak Kazandı (YDP m.7(8))"
                : "ÇAP Mezuniyeti Onaylandı (ÇAP m.8)"}
            </option>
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
            defaultValue={currentReason || ""}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-lg transition shadow-sm"
        >
          {pending ? "Kaydediliyor..." : "İdari Kararı Kaydet ve Uygula"}
        </button>
      </form>
    </div>
  );
}

/** Private coordinator note form */
export function CoordinatorNoteForm({
  studentId,
  defaultNote,
}: {
  studentId: string;
  defaultNote: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const note = (formData.get("coordinatorNote") as string) || "";
      const res: { success?: boolean; error?: string } =
        await updateCoordinatorNoteAction(studentId, note);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Özel koordinatör notu güncellendi.");
        router.refresh();
      }
    } catch {
      setError("Not kaydedilirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2">
      <ActionFeedback error={error} success={success} compact />
      <form action={handleSubmit} className="space-y-2 text-xs">
        <textarea
          name="coordinatorNote"
          rows={3}
          defaultValue={defaultNote || ""}
          placeholder="Öğrenci hakkında özel danışmanlık notları..."
          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-amber-50/50 outline-none focus:ring-1 focus:ring-amber-500"
        />
        <button
          type="submit"
          disabled={pending}
          className="w-full py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-semibold rounded-lg transition flex items-center justify-center gap-1 shadow-sm"
        >
          <Save className="w-3.5 h-3.5" /> {pending ? "Kaydediliyor..." : "Özel Notu Kaydet"}
        </button>
      </form>
    </div>
  );
}

/** Persistent messaging form with attachment validation feedback */
export function MessageComposerForm({
  targetStudentId,
  subject,
  placeholder,
  variant = "student",
}: {
  targetStudentId: string;
  subject: string;
  placeholder: string;
  variant?: "student" | "coordinator";
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    try {
      const res = await sendMessageWithAttachmentAction(formData);
      if (res?.error) {
        setError(res.error);
      } else {
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Mesaj gönderilirken beklenmeyen bir bağlantı hatası oluştu.");
    } finally {
      setPending(false);
    }
  };

  if (variant === "coordinator") {
    return (
      <div className="mt-3 space-y-2">
        <ActionFeedback error={error} success={null} compact />
        <form ref={formRef} action={handleSubmit} className="space-y-2">
          <input type="hidden" name="targetStudentId" value={targetStudentId} />
          <input type="hidden" name="subject" value={subject} />
          <div className="flex gap-2">
            <input
              type="text"
              name="message"
              placeholder={placeholder}
              className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={pending}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
            >
              {pending ? "..." : "Gönder"}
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
    );
  }

  return (
    <div className="mt-4 space-y-2.5">
      <ActionFeedback error={error} success={null} />
      <form ref={formRef} action={handleSubmit} className="space-y-2.5">
        <input type="hidden" name="targetStudentId" value={targetStudentId} />
        <input type="hidden" name="subject" value={subject} />
        <div className="flex gap-2">
          <input
            type="text"
            name="message"
            placeholder={placeholder}
            className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={pending}
            className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition shadow-sm"
          >
            {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Gönder
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>İsteğe bağlı dosya eki (PDF / DOCX / Görsel, Maks. 10 MB):</span>
          <input
            type="file"
            name="attachment"
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="max-w-full min-w-0 text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
          />
        </div>
      </form>
    </div>
  );
}

/** Add new catalog course form */
export function CreateCatalogCourseForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await createCourseAction(formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Yeni ders bölüm kataloğuna eklendi.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Ders eklenirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ActionFeedback error={error} success={success} />
      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs"
      >
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Ders Kodu</label>
          <input
            type="text"
            name="code"
            required
            placeholder="Örn: 3301780"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono uppercase bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Ders Adı</label>
          <input
            type="text"
            name="name"
            required
            placeholder="Örn: Bulut Bilişim ve Dağıtık Sistemler"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">AKTS Kredisi</label>
          <input
            type="number"
            name="akts"
            required
            min={1}
            max={30}
            defaultValue={4}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-center font-bold outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={pending}
            className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded transition flex items-center justify-center gap-1 shadow-sm"
          >
            <PlusCircle className="w-3.5 h-3.5" /> {pending ? "Ekleniyor..." : "Ekle"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Toggle catalog course active/passive state */
export function ToggleCourseActiveButton({
  courseId,
  isActive,
}: {
  courseId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await toggleCourseActiveAction(courseId);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Ders durumu güncellenemedi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleToggle}
        disabled={pending}
        title={isActive ? "Dersi Pasife Al" : "Dersi Aktifleştir"}
        className={`p-1.5 rounded border transition disabled:opacity-50 ${
          isActive
            ? "text-slate-500 hover:text-red-600 hover:bg-red-50 border-slate-200"
            : "text-emerald-700 hover:bg-emerald-100 border-emerald-300 bg-emerald-50"
        }`}
      >
        <Power className="w-3.5 h-3.5" />
      </button>
      {error && <ActionFeedback error={error} success={null} compact />}
    </div>
  );
}

/** Update catalog course name/AKTS form */
export function UpdateCatalogCourseForm({
  courseId,
  defaultName,
  defaultAkts,
}: {
  courseId: string;
  defaultName: string;
  defaultAkts: number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await updateCourseAction(courseId, formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Güncellendi.");
        router.refresh();
      }
    } catch {
      setError("Ders güncellenirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mt-2 space-y-2">
      <ActionFeedback error={error} success={success} compact />
      <form action={handleSubmit} className="space-y-2">
        <input
          type="text"
          name="name"
          required
          defaultValue={defaultName}
          className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white outline-none focus:ring-1 focus:ring-blue-600"
        />
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-slate-500">AKTS:</label>
          <input
            type="number"
            name="akts"
            min={1}
            max={30}
            required
            defaultValue={defaultAkts}
            className="w-16 px-2 py-1 border border-slate-300 rounded text-xs text-center font-bold bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={pending}
            className="ml-auto px-2.5 py-1 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded text-[11px] font-semibold transition"
          >
            {pending ? "..." : "Kaydet"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Create new academic term form */
export function CreateAcademicTermForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await createAcademicTermAction(formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Akademik dönem oluşturuldu.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Akademik dönem oluşturulurken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <ActionFeedback error={error} success={success} />
      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end"
      >
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Akademik Yıl</label>
          <input
            type="text"
            name="academicYear"
            required
            placeholder="2026-2027"
            pattern="\d{4}-\d{4}"
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Yarıyıl</label>
          <select
            name="semester"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="GUZ">Güz</option>
            <option value="BAHAR">Bahar</option>
          </select>
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Dönem Başlangıcı</label>
          <input
            type="date"
            name="startDate"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Seçim Açılış</label>
          <input
            type="date"
            name="selectionOpenAt"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Seçim Kapanış</label>
          <input
            type="date"
            name="selectionCloseAt"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="flex flex-col gap-2">
          <label className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <input type="checkbox" name="isCurrent" className="rounded border-slate-300" />
            Aktif dönem yap
          </label>
          <button
            type="submit"
            disabled={pending}
            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-lg transition shadow-sm"
          >
            {pending ? "Ekleniyor..." : "Dönem Ekle"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Update academic term selection window dates form */
export function UpdateTermWindowForm({
  termId,
  defaultOpen,
  defaultClose,
}: {
  termId: string;
  defaultOpen: string;
  defaultClose: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await updateAcademicTermWindowAction(termId, formData);
      if (res?.error) {
        setError(res.error);
      } else {
        setSuccess("Kaydedildi.");
        router.refresh();
      }
    } catch {
      setError("Seçim penceresi güncellenemedi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <form action={handleSubmit} className="flex flex-wrap items-center gap-1.5">
        <input
          type="date"
          name="selectionOpenAt"
          defaultValue={defaultOpen}
          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
        />
        <span>–</span>
        <input
          type="date"
          name="selectionCloseAt"
          defaultValue={defaultClose}
          className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-[11px] font-semibold"
        >
          <Save className="w-3 h-3" /> {pending ? "..." : "Kaydet"}
        </button>
      </form>
      <ActionFeedback error={error} success={success} compact />
    </div>
  );
}

/** Set active academic term button */
export function ActivateTermButton({ termId }: { termId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleActivate = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await setActiveAcademicTermAction(termId);
      if (res?.error) {
        setError(res.error);
      } else {
        router.refresh();
      }
    } catch {
      setError("Aktif dönem değiştirilemedi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={handleActivate}
        disabled={pending}
        className="px-3 py-1 bg-slate-100 hover:bg-blue-50 disabled:opacity-50 text-blue-700 border border-slate-200 rounded-lg text-xs font-semibold transition"
      >
        {pending ? "Güncelleniyor..." : "Aktif Yap"}
      </button>
      {error && <ActionFeedback error={error} success={null} compact />}
    </div>
  );
}

/** Triggers a lightweight router refresh after unread messages are marked read on page render */
export function RefreshOnUnreadCleared({ hasCleared }: { hasCleared: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (hasCleared) {
      router.refresh();
    }
  }, [hasCleared, router]);
  return null;
}
