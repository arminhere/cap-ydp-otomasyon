"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { submitCourseSelectionAction } from "@/actions/courseSelectionActions";
import { sendMessageAction } from "@/actions/messageActions";
import { Search, Send, CheckCircle2, AlertCircle, Clock, FileEdit } from "lucide-react";

interface ProtocolItemData {
  id: string;
  code: string;
  name: string;
  akts: number;
  isElectiveSlot: boolean;
  isOverrideOnly?: boolean;
  recommendedSemester?: number | null;
}

interface CatalogCourseData {
  id: string;
  code: string;
  name: string;
  akts: number;
}

interface Props {
  studentId: string;
  enrollmentId: string;
  termId: string;
  activeSemester?: string;
  items: ProtocolItemData[];
  initialSelectedIds: string[];
  initialElectiveCourseMap?: Record<string, string>;
  excludedElectiveCourseIds?: string[];
  requestStatus?: string | null;
  decisionNote?: string | null;
  isApproved: boolean;
  canSubmit?: boolean;
  blockedReason?: string | null;
  form01DocId?: string | null;
  isYandal?: boolean;
  catalogCourses: CatalogCourseData[];
}

export function CourseSelectionClient({
  studentId,
  enrollmentId,
  termId,
  activeSemester = "GUZ",
  items,
  initialSelectedIds,
  initialElectiveCourseMap,
  excludedElectiveCourseIds,
  requestStatus,
  decisionNote,
  isApproved,
  canSubmit = true,
  blockedReason,
  form01DocId,
  isYandal = false,
  catalogCourses,
}: Props) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(initialSelectedIds));
  const [electiveCourseMap, setElectiveCourseMap] = useState<Record<string, string>>(
    initialElectiveCourseMap || {}
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isErrorMsg, setIsErrorMsg] = useState(false);

  const [catalogQuery, setCatalogQuery] = useState("");
  const [semesterFilter, setSemesterFilter] = useState<"ALL" | "ACTIVE">("ALL");
  const [requestStatusMsg, setRequestStatusMsg] = useState<string | null>(null);
  const [requestingCourseId, setRequestingCourseId] = useState<string | null>(null);

  const isMatchingActiveSemester = (sem?: number | null) => {
    if (!sem) return false;
    return activeSemester === "GUZ" ? sem % 2 === 1 : sem % 2 === 0;
  };

  const visibleItems =
    semesterFilter === "ALL"
      ? items
      : items.filter(
          (item) =>
            isMatchingActiveSemester(item.recommendedSemester) ||
            item.isOverrideOnly ||
            selectedIds.has(item.id)
        );

  const matchingCount = items.filter((item) =>
    isMatchingActiveSemester(item.recommendedSemester)
  ).length;

  const excludedSet = new Set(excludedElectiveCourseIds || []);
  const electiveOptions = catalogCourses.filter((c) => !excludedSet.has(c.id));
  const dropdownCourses = electiveOptions.length > 0 ? electiveOptions : catalogCourses;

  const toggleItem = (item: ProtocolItemData) => {
    if (isApproved || !canSubmit) return;
    const next = new Set(selectedIds);
    if (next.has(item.id)) {
      next.delete(item.id);
    } else {
      next.add(item.id);
    }
    setSelectedIds(next);
  };

  const handleElectiveSelect = (slotId: string, courseId: string) => {
    if (isApproved || !canSubmit) return;
    setElectiveCourseMap((prev) => ({
      ...prev,
      [slotId]: courseId,
    }));
    const next = new Set(selectedIds);
    if (courseId) {
      next.add(slotId);
    } else {
      next.delete(slotId);
    }
    setSelectedIds(next);
  };

  const totalSelectedAkts = items
    .filter((item) => selectedIds.has(item.id))
    .reduce((sum, item) => sum + item.akts, 0);

  const handleSubmit = async (isDraft = false) => {
    setIsSubmitting(true);
    setMessage(null);
    setIsErrorMsg(false);
    try {
      const res = await submitCourseSelectionAction(
        enrollmentId,
        termId,
        Array.from(selectedIds),
        {
          isDraft,
          electiveCourseMap,
        }
      );
      if (res?.success) {
        setMessage(
          isDraft
            ? "Ders seçimi taslağınız kaydedildi (henüz koordinatör onayına gönderilmedi)."
            : "Ders seçiminiz koordinatör onayına gönderildi."
        );
        router.refresh();
      } else {
        setIsErrorMsg(true);
        setMessage(res?.error || "İşlem sırasında bir hata oluştu.");
      }
    } catch {
      setIsErrorMsg(true);
      setMessage("Sunucu bağlantısı sırasında bir hata oluştu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestCatalogCourse = async (course: CatalogCourseData) => {
    setRequestingCourseId(course.id);
    setRequestStatusMsg(null);
    try {
      const res = await sendMessageAction(
        studentId,
        "Katalog Dışı / Seçmeli Ders Talebi",
        `Merhaba hocam, bölüm ders kataloğundaki ${course.code} - ${course.name} (${course.akts} AKTS) dersini dönemlik seçmeli / intibak kapsamında almak için onayınızı talep ediyorum.`
      );
      if (res?.success) {
        setRequestStatusMsg(`${course.code} - ${course.name} dersi için koordinatöre talep iletildi.`);
      } else {
        setRequestStatusMsg(res?.error || "Talep gönderilemedi.");
      }
    } catch {
      setRequestStatusMsg("Talep gönderilirken bağlantı hatası oluştu.");
    } finally {
      setRequestingCourseId(null);
    }
  };

  const normalizedQuery = catalogQuery.trim().toLowerCase();
  const filteredCatalog = normalizedQuery
    ? catalogCourses.filter(
        (c) =>
          c.code.toLowerCase().includes(normalizedQuery) ||
          c.name.toLowerCase().includes(normalizedQuery)
      )
    : catalogCourses.slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {message && (
          <div
            className={`p-3 border text-sm rounded-md flex items-center gap-2 ${
              isErrorMsg
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-blue-50 border-blue-200 text-blue-800"
            }`}
          >
            {isErrorMsg ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{message}</span>
          </div>
        )}

        {requestStatus === "DRAFT" && (
          <div className="p-3 bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-md flex items-center gap-2">
            <FileEdit className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Kaydedilmiş bir taslağınız bulunmaktadır. Düzenleyip &quot;Onaya gönder&quot; düğmesi ile iletebilirsiniz.</span>
          </div>
        )}

        {requestStatus === "SUBMITTED" && (
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-md flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Ders seçiminiz şu anda koordinatör onayını beklemektedir. Onaylanana kadar güncelleyebilirsiniz.</span>
          </div>
        )}

        {(requestStatus === "REJECTED" || requestStatus === "CANCELLED") && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded-md flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong>
                {requestStatus === "CANCELLED"
                  ? "Önceki onaylı ders seçiminiz gerekçeli olarak iptal edildi:"
                  : "Ders seçiminiz reddedildi:"}
              </strong>{" "}
              {decisionNote || "Koordinatör tarafından yeniden düzenlenmesi istendi."}
            </div>
          </div>
        )}

        {blockedReason && !isApproved && (
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{blockedReason}</span>
          </div>
        )}

        {isApproved && form01DocId && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-md flex items-center justify-between">
            <span>Ders seçiminiz koordinatör tarafından onaylanmıştır.</span>
            <a
              href={`/api/documents/${form01DocId}/download`}
              className="text-blue-700 underline font-medium hover:text-blue-900"
            >
              {isYandal ? "Yan Dal Ders Kayıt Formunu İndir (.docx)" : "FORM01 indir (.docx)"}
            </a>
          </div>
        )}

        {/* Semester Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
          <span className="text-slate-600 font-medium">
            Görünüm Filtresi:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSemesterFilter("ALL")}
              className={`px-3 py-1 rounded-md font-semibold transition border ${
                semesterFilter === "ALL"
                  ? "bg-selcuk-blue text-white border-selcuk-blue shadow-sm"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
              }`}
            >
              Tüm Kalan Dersler ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setSemesterFilter("ACTIVE")}
              className={`px-3 py-1 rounded-md font-semibold transition border ${
                semesterFilter === "ACTIVE"
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
              }`}
            >
              Sadece {activeSemester === "GUZ" ? "Güz (1, 3, 5, 7. YY)" : "Bahar (2, 4, 6, 8. YY)"} ({matchingCount})
            </button>
          </div>
        </div>

        {/* Main Protocol Selection Table */}
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-white">
                  <th className="py-3 px-4 w-12 text-center"></th>
                  <th className="py-3 px-4 font-semibold text-slate-900 w-36">Ders kodu</th>
                  <th className="py-3 px-4 font-semibold text-slate-900">Ders adı / Seçmeli Ders</th>
                  <th className="py-3 px-4 font-semibold text-slate-900 w-36">Önerilen Yarıyıl</th>
                  <th className="py-3 px-4 font-semibold text-slate-900 w-24">AKTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-4 text-center">
                      <div className="flex flex-col items-center justify-center py-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500/80 mb-1.5" />
                        <p className="text-xs font-semibold text-slate-700">
                          Bu görünümde seçilebilecek ders bulunmuyor
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Tüm kalan protokol derslerini görmek için yukarıdaki &quot;Tüm Kalan Dersler&quot; filtresini seçebilirsiniz.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleItems.map((item) => {
                  const checked = selectedIds.has(item.id);
                  const matchesActive = isMatchingActiveSemester(item.recommendedSemester);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => toggleItem(item)}
                      className={`transition ${
                        item.isOverrideOnly
                          ? "bg-amber-50/40"
                          : checked
                          ? "bg-slate-50/80 cursor-pointer"
                          : "hover:bg-slate-50/40 cursor-pointer"
                      }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(item)}
                          disabled={isApproved || !canSubmit}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                        />
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-mono text-xs">
                        {item.code}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium">
                        <div>{item.name}</div>
                        {item.isElectiveSlot && (
                          <div
                            className="mt-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              value={electiveCourseMap[item.id] || ""}
                              disabled={isApproved || !canSubmit}
                              onChange={(e) => handleElectiveSelect(item.id, e.target.value)}
                              className="w-full max-w-md px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-800 outline-none focus:ring-1 focus:ring-blue-600 disabled:opacity-50"
                            >
                              <option value="">-- Katalogdan teknik seçmeli ders seçiniz --</option>
                              {dropdownCourses.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.code} - {c.name} ({c.akts} AKTS)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {item.recommendedSemester ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-semibold border whitespace-nowrap ${
                              matchesActive
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {item.recommendedSemester}. Yarıyıl · {item.recommendedSemester % 2 === 1 ? "Güz" : "Bahar"}
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded font-semibold border whitespace-nowrap bg-amber-100 text-amber-800 border-amber-200">
                            Özel İntibak
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-normal">
                        {item.akts} AKTS
                      </td>
                    </tr>
                  );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Disclaimer Footnote & Course Request Link */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <p>
            Geçilen ve muaf dersler listelenmez. Çakışma kontrolü sizin beyanınız ve koordinatör denetimiyle yapılır.
          </p>
          <p>
            Özel talep için:{" "}
            <a
              href="/ogrenci/mesajlar"
              className="text-blue-600 font-semibold hover:underline"
            >
              Koordinatöre Yaz
            </a>
          </p>
        </div>

        {/* Bottom Bar: Total AKTS on Left, Buttons on Right */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
          <div className="text-base font-bold text-slate-900">
            Toplam: {totalSelectedAkts} AKTS
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isSubmitting || isApproved || !canSubmit}
              onClick={() => handleSubmit(true)}
              className={`px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-md text-sm font-medium transition ${
                isApproved || !canSubmit ? "opacity-50 cursor-not-allowed" : "hover:bg-slate-50 cursor-pointer"
              }`}
            >
              Taslağı kaydet
            </button>
            <button
              type="button"
              disabled={isSubmitting || isApproved || !canSubmit}
              onClick={() => handleSubmit(false)}
              className={`px-5 py-2 text-white rounded-md text-sm font-medium transition shadow-sm ${
                isApproved || !canSubmit
                  ? "bg-blue-400 cursor-not-allowed"
                  : "bg-blue-600 hover:bg-blue-700 cursor-pointer"
              }`}
            >
              {isSubmitting ? "Gönderiliyor..." : isApproved ? "Onaylandı" : "Onaya gönder"}
            </button>
          </div>
        </div>
      </div>

      {/* Course Catalog Search & Request Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bölüm Ders Kataloğunda Ara & Ders Talep Et
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seçmeli yuva veya protokol dışı ders talebi için ders kodu ya da adına göre arama yapabilirsiniz.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Ders kodu veya adı ara (ör. 3301)..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {requestStatusMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{requestStatusMsg}</span>
          </div>
        )}

        <div className="divide-y divide-slate-100 text-xs">
          {filteredCatalog.length === 0 ? (
            <p className="py-4 text-center text-slate-400">Aramanızla eşleşen ders bulunamadı.</p>
          ) : (
            filteredCatalog.map((c) => (
              <div key={c.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-blue-900 mr-2">{c.code}</span>
                  <span className="font-medium text-slate-800">{c.name}</span>
                  <span className="ml-2 text-slate-500">({c.akts} AKTS)</span>
                </div>
                <button
                  type="button"
                  disabled={requestingCourseId === c.id}
                  onClick={() => handleRequestCatalogCourse(c)}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 font-semibold border border-slate-200 transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {requestingCourseId === c.id ? "İletiliyor..." : "Koordinatörden Talep Et"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
