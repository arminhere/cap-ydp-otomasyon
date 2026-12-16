"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  createStudentAction,
  importStudentsCsvAction,
  updateStudentProfileAction,
} from "@/actions/studentActions";
import { uploadDocumentAction } from "@/actions/documentActions";
import {
  recordGradeAction,
  recordTermGanoFormAction,
  submitStudentGradeProposalAction,
} from "@/actions/gradeActions";
import { cancelApprovedSelectionAction } from "@/actions/courseSelectionActions";
import { createProgramRuleAction } from "@/actions/ruleActions";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  UploadCloud,
  RotateCcw,
  Save,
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
  programId: string;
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
  const [selectedProgramId, setSelectedProgramId] = useState(programs[0]?.id || "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const matchingProtocols = protocols.filter(
    (pr) => !selectedProgramId || pr.programId === selectedProgramId
  );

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
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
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
            key={selectedProgramId}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          >
            {matchingProtocols.map((pr) => (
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
  const [selectedProgramId, setSelectedProgramId] = useState(programs[0]?.id || "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    skippedCount: number;
    errors: string[];
    createdCredentials: Array<{
      name: string;
      email: string;
      programStudentNo: string;
      tempPassword: string;
    }>;
  } | null>(null);

  const matchingProtocols = protocols.filter(
    (pr) => !selectedProgramId || pr.programId === selectedProgramId
  );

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
          createdCredentials: res.createdCredentials ?? [],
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
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Aktarım tamamlandı: {result.importedCount} öğrenci eklendi, {result.skippedCount} satır atlandı.
            </span>
          </div>
          {result.createdCredentials.length > 0 && (
            <div className="bg-white p-2.5 rounded border border-emerald-200 overflow-x-auto">
              <p className="font-semibold text-slate-700 mb-1.5">
                Oluşturulan Geçici Giriş Şifreleri (yalnızca bir kez gösterilir; öğrencilere güvenli yolla iletiniz):
              </p>
              <table className="min-w-full text-left font-mono text-[11px]">
                <thead className="text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="py-1 pr-3">Öğrenci No</th>
                    <th className="py-1 pr-3">Ad Soyad</th>
                    <th className="py-1 pr-3">E-posta</th>
                    <th className="py-1">Geçici Şifre</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.createdCredentials.map((c) => (
                    <tr key={c.email}>
                      <td className="py-1 pr-3">{c.programStudentNo}</td>
                      <td className="py-1 pr-3 font-sans">{c.name}</td>
                      <td className="py-1 pr-3">{c.email}</td>
                      <td className="py-1 font-bold text-selcuk-blue select-all">{c.tempPassword}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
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
            key={selectedProgramId}
            className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
          >
            {matchingProtocols.map((pr) => (
              <option key={pr.id} value={pr.id}>{pr.name} (v{pr.version})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">CSV Dosyası (Maks. 2 MB)</label>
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
  studentId,
  requestId,
  supersedesId,
  termId,
  documentType,
  label,
  terms,
}: {
  mode: "main" | "request" | "version";
  studentId?: string;
  requestId?: string;
  supersedesId?: string;
  termId?: string | null;
  documentType?: string;
  label?: string;
  terms?: TermOption[];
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
          {studentId && <input type="hidden" name="studentId" value={studentId} />}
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
          {studentId && <input type="hidden" name="studentId" value={studentId} />}
          {supersedesId && <input type="hidden" name="supersedesId" value={supersedesId} />}
          {termId && <input type="hidden" name="termId" value={termId} />}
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
        {studentId && <input type="hidden" name="studentId" value={studentId} />}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Belge Türü</label>
          <select
            name="documentType"
            required
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="TRANSCRIPT">ÇAP / YDP Transkripti (Not Belgesi)</option>
            <option value="COURSE_FORM_SIGNED">İmzalı Ders Kayıt Formu (FORM01)</option>
            <option value="PROTOCOL_SIGNED">İmzalı Kabul ve Ders Protokol Formu</option>
            <option value="EXEMPTION_FORM">Özel Şartlı Ders Muafiyeti Formu</option>
            <option value="STUDENT_CERTIFICATE">Öğrenci Belgesi (e-Devlet)</option>
            <option value="MAIN_GANO_DOCUMENT">Ana Dal GANO Belgesi</option>
            <option value="PETITION">Dilekçe</option>
            {studentId && <option value="FREEZE_DECISION">Kayıt Dondurma / Yönetim Kurulu Kararı</option>}
            <option value="OTHER">Diğer Resmi Belge</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Belge Başlığı / Açıklaması</label>
          <input
            type="text"
            name="label"
            required
            placeholder="Örn: 2026-2027 Güz Resmi Transkript / İmzalı Form"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Dosya Seç (PDF / DOCX / Görsel, Maks. 10 MB)
          </label>
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.docx,.png,.jpg,.jpeg"
            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-sm outline-none file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
          />
        </div>

        {terms && terms.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              İlgili Akademik Dönem (Transkriptler İçin)
            </label>
            <select
              name="termId"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600 bg-white"
            >
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.academicYear} {t.semester === "GUZ" ? "Güz" : "Bahar"}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={`${terms && terms.length > 0 ? "md:col-span-2" : "md:col-span-3"} flex items-end justify-end`}>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg font-semibold text-sm transition shadow-sm"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            {pending
              ? "Yükleniyor..."
              : studentId
              ? "Belgeyi Öğrenci Kartına Yükle"
              : "Belgeyi Sisteme Yükle ve Onaya Gönder"}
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

export function StudentGradeProposalForm({
  attemptId,
  defaultGrade,
}: {
  attemptId: string;
  defaultGrade?: string | null;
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
      const res = await submitStudentGradeProposalAction(attemptId, grade);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess("Not beyanınız koordinatör onayına iletildi.");
        router.refresh();
      }
    } catch {
      setError("Not beyanı gönderilirken hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-1">
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <select
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
          className="px-1.5 py-1 border border-slate-300 rounded text-[11px] bg-white"
        >
          {["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF"].map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending}
          className="px-2 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-[11px] font-semibold"
        >
          {pending ? "..." : defaultGrade ? "Güncelle" : "Not Beyan Et"}
        </button>
      </form>
      {error && <p className="text-[10px] text-red-700">{error}</p>}
      {success && <p className="text-[10px] text-emerald-700">{success}</p>}
    </div>
  );
}

export function StudentProfileForm({
  defaultPhone,
  defaultSecondaryEmail,
}: {
  defaultPhone?: string | null;
  defaultSecondaryEmail?: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    setSuccess(false);
    try {
      const res = await updateStudentProfileAction(null, formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess(true);
        router.refresh();
      }
    } catch {
      setError("Profil güncellenirken bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <form action={handleSubmit} className="space-y-4 text-sm">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>İletişim bilgileriniz başarıyla güncellendi.</span>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Telefon Numarası
          </label>
          <input
            type="text"
            name="phone"
            required
            defaultValue={defaultPhone || ""}
            placeholder="+90 5XX XXX XX XX"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            İkinci E-posta Adresi
          </label>
          <input
            type="email"
            name="secondaryEmail"
            required
            defaultValue={defaultSecondaryEmail || ""}
            placeholder="ornek@gmail.com"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 px-5 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition shadow-sm"
        >
          {pending && <Loader2 className="w-4 h-4 animate-spin" />}
          {pending ? "Kaydediliyor..." : "İletişim Bilgilerini Kaydet"}
        </button>
      </div>
    </form>
  );
}

interface RuleConfirmationSummary {
  ruleLabel: string;
  oldValue: number;
  newValue: number;
  version: number;
  sourceArticle: string;
  reason: string;
}

export function ProgramRuleUpdateForm({
  ruleId,
  ruleKey,
  defaultValue,
  defaultSourceArticle,
  isIntegerRule = false,
  onUpdate,
}: {
  ruleId: string;
  ruleKey: string;
  defaultValue: number;
  defaultSourceArticle: string;
  isIntegerRule?: boolean;
  onUpdate: (formData: FormData) => Promise<{
    success?: boolean;
    error?: string;
    ruleLabel?: string;
    oldValue?: number;
    newValue?: number;
    version?: number;
    sourceArticle?: string;
    reason?: string;
  }>;
}) {
  const router = useRouter();
  const reasonRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<RuleConfirmationSummary | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setPending(true);
    setError(null);
    try {
      const res = await onUpdate(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        if (reasonRef.current) reasonRef.current.value = "";
        setConfirmed({
          ruleLabel: res.ruleLabel || ruleKey,
          oldValue: res.oldValue ?? defaultValue,
          newValue: res.newValue ?? defaultValue,
          version: res.version ?? 1,
          sourceArticle: res.sourceArticle || "-",
          reason: res.reason || "Senato kararı güncellemesi",
        });
        router.refresh();
      }
    } catch {
      setError("Kural güncellenirken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2 self-end md:self-center">
      <form
        action={handleSubmit}
        className="flex flex-col sm:flex-row items-end sm:items-center gap-2"
      >
        <input type="hidden" name="ruleId" value={ruleId} />
        <input
          type="text"
          name="sourceArticle"
          aria-label="Yönerge maddesi"
          defaultValue={defaultSourceArticle}
          placeholder="Madde (ör. ÇAP m.9(e))"
          className="w-36 px-2.5 py-1.5 border border-slate-300 rounded text-xs outline-none focus:ring-1 focus:ring-purple-600"
        />
        <input
          ref={reasonRef}
          type="text"
          name="reason"
          aria-label="Değişiklik gerekçesi"
          placeholder="Değişiklik gerekçesi..."
          className="w-44 px-2.5 py-1.5 border border-slate-300 rounded text-xs outline-none focus:ring-1 focus:ring-blue-600"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            step={isIntegerRule ? "1" : "0.01"}
            min={isIntegerRule ? "1" : "0.01"}
            max={ruleKey.includes("GANO") ? 4 : 300}
            name="value"
            aria-label="Kural eşik değeri"
            defaultValue={defaultValue}
            required
            className="w-20 px-2.5 py-1.5 border border-slate-300 rounded text-sm text-center font-bold text-blue-900 outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={pending}
            className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded text-xs font-semibold flex items-center gap-1 transition"
          >
            {pending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {pending ? "Kaydediliyor..." : "Güncelle"}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {confirmed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`rule-confirm-title-${ruleId}`}
          onClick={() => setConfirmed(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200 border-t-4 border-t-emerald-500 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-emerald-100 text-emerald-700 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3
                  id={`rule-confirm-title-${ruleId}`}
                  className="text-base font-bold text-slate-900"
                >
                  Yönerge Kuralı Güncellendi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Değişiklik tarihsel sürüm arşivine ve denetim kütüğüne kaydedildi.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg border border-slate-200 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-medium">Kural:</span>
                <span className="font-semibold text-slate-900 text-right">
                  {confirmed.ruleLabel}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-medium">Değişiklik:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {confirmed.oldValue.toFixed(2)} → {confirmed.newValue.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-medium">Yeni Sürüm:</span>
                <span className="font-bold text-blue-800">
                  Sürüm v{confirmed.version}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-medium">Madde:</span>
                <span className="font-semibold text-purple-700">
                  {confirmed.sourceArticle}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-medium">Gerekçe:</span>
                <span className="text-slate-800 text-right">{confirmed.reason}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmed(null)}
                className="px-5 py-2 bg-selcuk-blue hover:bg-[#13385f] text-white rounded-lg text-xs font-semibold transition shadow-sm"
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CreateProgramRuleForm({
  programs,
}: {
  programs: { id: string; name: string }[];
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
      const res = await createProgramRuleAction(formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.success) {
        setSuccess("Yeni yönerge kuralı başarıyla tanımlandı ve sürüm v1 olarak arşive işlendi.");
        formRef.current?.reset();
        router.refresh();
      }
    } catch {
      setError("Yeni kural oluşturulurken beklenmeyen bir hata oluştu.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}
      <form
        ref={formRef}
        action={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end"
      >
        <div className="sm:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Program</label>
          <select
            name="programId"
            required
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Kural Anahtarı</label>
          <input
            type="text"
            name="ruleKey"
            required
            placeholder="Örn: CAP_MIN_GPA_TEST"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono uppercase bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <label className="block text-slate-600 font-semibold mb-1">Eşik Değeri</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            name="value"
            required
            placeholder="2.50"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-center font-bold outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Yönerge Maddesi</label>
          <input
            type="text"
            name="sourceArticle"
            required
            placeholder="Örn: ÇAP m.10(2)"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-slate-600 font-semibold mb-1">Açıklama</label>
          <input
            type="text"
            name="description"
            required
            placeholder="Örn: Senato kararı ile eklenen yeni asgari eşik"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-slate-600 font-semibold mb-1">Tanımlama Gerekçesi</label>
          <input
            type="text"
            name="reason"
            placeholder="Örn: 2026 Senato kararı"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div>
          <button
            type="submit"
            disabled={pending}
            className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded transition"
          >
            {pending ? "Ekleniyor..." : "Kural Ekle"}
          </button>
        </div>
      </form>
    </div>
  );
}
