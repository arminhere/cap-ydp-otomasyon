"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createStudentAction, importStudentsCsvAction } from "@/actions/studentActions";
import { uploadDocumentAction } from "@/actions/documentActions";
import { recordGradeAction, recordTermGanoFormAction } from "@/actions/gradeActions";
import { cancelApprovedSelectionAction } from "@/actions/courseSelectionActions";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  UploadCloud,
  RotateCcw,
} from "lucide-react";

interface DepartmentOption {
  id: string;
  name: string;
}

interface ProgramOption {
  id: string;
  name: string;
}

interface ProtocolOption {
  id: string;
  name: string;
  version: number;
  totalAkts: number;
}

interface TermOption {
  id: string;
  academicYear: string;
  semester: string;
}

export function CreateStudentForm({
  homeDepartments,
  programs,
  protocols,
}: {
  homeDepartments: DepartmentOption[];
  programs: ProgramOption[];
  protocols: ProtocolOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setTempPassword(null);
    try {
      const res = await createStudentAction(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setTempPassword(res.tempPassword || null);
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Öğrenci oluşturulurken beklenmeyen bir bağlantı hatası oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {tempPassword && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Öğrenci sisteme başarıyla eklendi ve protokolü ilişkilendirildi.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 bg-white px-3 py-2 rounded border border-emerald-200">
            <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
            <span className="text-slate-600">Oluşturulan Geçici Şifre (öğrenciye iletiniz):</span>
            <code className="font-mono font-bold text-sm text-selcuk-blue select-all">
              {tempPassword}
            </code>
          </div>
        </div>
      )}

      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Adı</label>
          <input
            type="text"
            name="firstName"
            required
            placeholder="Örn: Mehmet"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Soyadı</label>
          <input
            type="text"
            name="lastName"
            required
            placeholder="Örn: Kaya"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Kurumsal E-posta</label>
          <input
            type="email"
            name="email"
            required
            placeholder="mehmet.kaya@ogr.selcuk.edu.tr"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Ana Dal Öğrenci No</label>
          <input
            type="text"
            name="mainStudentNo"
            required
            placeholder="211202050"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">ÇAP / YDP Öğrenci No</label>
          <input
            type="text"
            name="programStudentNo"
            required
            placeholder="231202150"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Ana Dal Bölümü</label>
          <select
            name="homeDepartmentId"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          >
            {homeDepartments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Program</label>
          <select
            name="programId"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">İntibak Protokolü</label>
          <select
            name="protocolId"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          >
            {protocols.map((pr) => (
              <option key={pr.id} value={pr.id}>{pr.name} (v{pr.version} - {pr.totalAkts} AKTS)</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Ana Dal Danışmanı</label>
          <input
            type="text"
            name="advisorName"
            required
            placeholder="Doç. Dr. Ali Veli"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Kabul Yarıyılı (Dönem)</label>
          <input
            type="number"
            name="admissionSemester"
            defaultValue={3}
            min={1}
            max={8}
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Kabul GANO&apos;su</label>
          <input
            type="number"
            step="0.01"
            name="admissionGano"
            defaultValue={3.15}
            min={0}
            max={4}
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Kabul Türü</label>
          <select
            name="admissionType"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          >
            <option value="ASIL">ASİL</option>
            <option value="YEDEK">YEDEK</option>
          </select>
        </div>

        <div className="md:col-span-3 flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg font-medium text-sm transition shadow-sm"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            {pending ? "Ekleniyor..." : "Öğrenciyi Sisteme Ekle ve Protokolü İlişkilendir"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CsvImportForm({
  homeDepartments,
  programs,
  protocols,
}: {
  homeDepartments: DepartmentOption[];
  programs: ProgramOption[];
  protocols: ProtocolOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    skippedCount: number;
    errors: string[];
  } | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const res = await importStudentsCsvAction(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setResult({
          importedCount: res.importedCount ?? 0,
          skippedCount: res.skippedCount ?? 0,
          errors: res.errors ?? [],
        });
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("CSV aktarımı sırasında beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Aktarım tamamlandı: {result.importedCount} öğrenci eklendi, {result.skippedCount} satır atlandı.
            </span>
          </div>
          {result.errors.length > 0 && (
            <ul className="list-disc pl-5 text-amber-800 space-y-0.5">
              {result.errors.slice(0, 8).map((errText, idx) => (
                <li key={idx}>{errText}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Ana Dal Bölümü</label>
          <select
            name="homeDepartmentId"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          >
            {homeDepartments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Program</label>
          <select
            name="programId"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">İntibak Protokolü</label>
          <select
            name="protocolId"
            required
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          >
            {protocols.map((pr) => (
              <option key={pr.id} value={pr.id}>{pr.name} (v{pr.version})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">CSV Dosyası (Max 2MB)</label>
          <input
            type="file"
            name="csvFile"
            required
            accept=".csv,text/csv"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
          />
        </div>
        <div className="md:col-span-4 flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg font-semibold transition shadow-sm"
          >
            {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
            {pending ? "Aktarılıyor..." : "CSV ile Toplu Aktarımı Başlat"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function DocumentUploadForm({
  mode,
  requestId,
  supersedesId,
  documentType,
  label,
}: {
  mode: "main" | "request" | "version";
  requestId?: string;
  supersedesId?: string;
  documentType?: string;
  label?: string;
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
      const res = await uploadDocumentAction(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess("Belge güvenlik taramasından geçti ve başarıyla sisteme yüklendi.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Belge yüklenirken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  const feedbackBanner = (
    <>
      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}
    </>
  );

  if (mode === "request") {
    return (
      <div className="space-y-2">
        {feedbackBanner}
        <form
          ref={formRef}
          action={handleSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 bg-amber-50/50 rounded-lg border border-amber-200/80"
        >
          {requestId && <input type="hidden" name="requestId" value={requestId} />}
          {documentType && <input type="hidden" name="documentType" value={documentType} />}
          {label && <input type="hidden" name="label" value={label} />}
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="flex-1 text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition"
          >
            {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {pending ? "Yükleniyor..." : "Talep Edilen Belgeyi Yükle"}
          </button>
        </form>
      </div>
    );
  }

  if (mode === "version") {
    return (
      <div className="mt-2 space-y-2">
        {feedbackBanner}
        <form
          ref={formRef}
          action={handleSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200"
        >
          {supersedesId && <input type="hidden" name="supersedesId" value={supersedesId} />}
          {documentType && <input type="hidden" name="documentType" value={documentType} />}
          {label && <input type="hidden" name="label" value={label} />}
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="flex-1 text-xs"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded text-xs font-semibold"
          >
            {pending && <Loader2 className="w-3 h-3 animate-spin" />}
            {pending ? "Yükleniyor..." : "Yükle"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {feedbackBanner}
      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Belge Türü</label>
          <select
            name="documentType"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="TRANSCRIPT">ÇAP / YDP Transkripti (Not Belgesi)</option>
            <option value="COURSE_FORM_SIGNED">İmzalı FORM01 Ders Kayıt Formu</option>
            <option value="STUDENT_CERTIFICATE">Öğrenci Belgesi (e-Devlet)</option>
            <option value="MAIN_GANO_DOCUMENT">Ana Dal GANO Belgesi</option>
            <option value="PETITION">Dilekçe</option>
            <option value="OTHER">Diğer Resmi Belge</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Belge Başlığı / Açıklaması</label>
          <input
            type="text"
            name="label"
            required
            placeholder="Örn: 2026-2027 Güz İmzalı Ders Kayıt Formu"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Dosya Seç (PDF / DOCX / Görsel, Max 10MB)
          </label>
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-sm outline-none file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
          />
        </div>

        <div className="md:col-span-3 flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg font-semibold text-sm transition shadow-sm"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            {pending ? "Yükleniyor..." : "Belgeyi Sisteme Yükle ve Onaya Gönder"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function GradeEntryRowForm({
  attemptId,
  defaultGrade,
}: {
  attemptId: string;
  defaultGrade: string;
}) {
  const router = useRouter();
  const [grade, setGrade] = useState(defaultGrade || "AA");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await recordGradeAction(attemptId, grade);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess("Not onaylandı.");
        router.refresh();
      }
    } catch {
      setError("Not kaydedilirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <select
          name="letterGrade"
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
          className="px-2 py-1 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-600 outline-none"
        >
          <option value="AA">AA (4.00)</option>
          <option value="BA">BA (3.50)</option>
          <option value="BB">BB (3.00)</option>
          <option value="CB">CB (2.50)</option>
          <option value="CC">CC (2.00)</option>
          <option value="DC">DC (1.50 - Şartlı/Kaldı)</option>
          <option value="DD">DD (1.00 - Kaldı)</option>
          <option value="FF">FF (0.00 - Kaldı)</option>
        </select>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-xs font-medium transition"
        >
          {pending && <Loader2 className="w-3 h-3 animate-spin" />}
          {pending ? "Kaydediliyor..." : "Notu Onayla"}
        </button>
      </form>
      {error && (
        <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1 max-w-sm text-right">
          {error}
        </p>
      )}
      {success && (
        <p className="text-[11px] text-emerald-700 font-medium">{success}</p>
      )}
    </div>
  );
}

export function TermGanoForm({
  enrollmentId,
  terms,
}: {
  enrollmentId: string;
  terms: TermOption[];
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
      const res = await recordTermGanoFormAction(enrollmentId, formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess(
          "Dönem GANO kaydedildi ve o anki yönerge eşikleriyle tarihsel mevzuat değerlendirmesi oluşturuldu."
        );
        router.refresh();
      }
    } catch {
      setError("Dönem GANO kaydedilirken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      <form action={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Akademik Dönem</label>
          <select
            name="termId"
            required
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.academicYear} {t.semester === "GUZ" ? "Güz" : "Bahar"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-slate-600 font-semibold mb-1">Ana Dal GANO (0.00 - 4.00)</label>
          <input
            type="number"
            name="mainGano"
            step="0.01"
            min={0}
            max={4}
            required
            placeholder="Örn: 2.45"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-bold outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-slate-600 font-semibold mb-1">ÇAP / YDP GANO (İsteğe Bağlı)</label>
          <input
            type="number"
            name="programGano"
            step="0.01"
            min={0}
            max={4}
            placeholder="Örn: 3.10"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-slate-600 font-semibold mb-1">Dayanak Belge Notu</label>
          <input
            type="text"
            name="sourceNote"
            defaultValue="Öğrenci işleri onaylı resmi transkript belgesi"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-selcuk-blue hover:bg-[#13385f] disabled:opacity-50 text-white font-semibold rounded-lg transition shadow-sm"
          >
            {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {pending ? "Değerlendiriliyor..." : "Dönem GANO Kaydet ve Mevzuat Kontrolü Yap"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CancelApprovedSelectionForm({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [reasonNote, setReasonNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await cancelApprovedSelectionAction(requestId, reasonNote);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess("Onaylı seçim gerekçeli olarak iptal edildi; öğrenci yeniden seçim yapabilir.");
        setReasonNote("");
        router.refresh();
      }
    } catch {
      setError("İptal işlemi sırasında beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
          required
          minLength={5}
          placeholder="İptal / düzeltme gerekçesi (en az 5 karakter)..."
          className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-1 focus:ring-amber-600 min-w-[230px]"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition"
        >
          {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
          {pending ? "İptal ediliyor..." : "Gerekçeli İptal / Düzeltmeye Aç"}
        </button>
      </form>
      {error && <p className="text-[11px] text-red-700 font-medium">{error}</p>}
      {success && <p className="text-[11px] text-emerald-700 font-medium">{success}</p>}
    </div>
  );
}
