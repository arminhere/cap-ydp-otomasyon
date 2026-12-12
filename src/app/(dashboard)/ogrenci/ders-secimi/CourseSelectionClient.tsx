"use client";

import { useState } from "react";
import { submitCourseSelectionAction } from "@/actions/courseSelectionActions";
import { sendMessageAction } from "@/actions/messageActions";
import { Search, Send, CheckCircle2 } from "lucide-react";

interface ProtocolItemData {
  id: string;
  code: string;
  name: string;
  akts: number;
  isElectiveSlot: boolean;
  isOverrideOnly?: boolean;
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
  items: ProtocolItemData[];
  initialSelectedIds: string[];
  isApproved: boolean;
  form01DocId?: string | null;
  catalogCourses: CatalogCourseData[];
}

export function CourseSelectionClient({
  studentId,
  enrollmentId,
  termId,
  items,
  initialSelectedIds,
  isApproved,
  form01DocId,
  catalogCourses,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(initialSelectedIds));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [catalogQuery, setCatalogQuery] = useState("");
  const [requestStatusMsg, setRequestStatusMsg] = useState<string | null>(null);
  const [requestingCourseId, setRequestingCourseId] = useState<string | null>(null);

  const toggleItem = (item: ProtocolItemData) => {
    if (isApproved || item.isOverrideOnly) return;
    const next = new Set(selectedIds);
    if (next.has(item.id)) {
      next.delete(item.id);
    } else {
      next.add(item.id);
    }
    setSelectedIds(next);
  };

  const totalSelectedAkts = items
    .filter((item) => selectedIds.has(item.id))
    .reduce((sum, item) => sum + item.akts, 0);

  const handleSubmit = async (isDraft = false) => {
    setIsSubmitting(true);
    setMessage(null);
    try {
      const res = await submitCourseSelectionAction(
        enrollmentId,
        termId,
        Array.from(selectedIds)
      );
      if (res?.success) {
        setMessage(isDraft ? "Taslak kaydedildi." : "Ders seçiminiz onaya gönderildi.");
      } else {
        setMessage(res?.error || "İşlem sırasında bir hata oluştu.");
      }
    } catch {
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
          <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-md">
            {message}
          </div>
        )}

        {isApproved && form01DocId && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-md flex items-center justify-between">
            <span>Ders seçiminiz koordinatör tarafından onaylanmıştır.</span>
            <a
              href={`/api/documents/${form01DocId}/download`}
              className="text-blue-700 underline font-medium hover:text-blue-900"
            >
              FORM01 indir (.docx)
            </a>
          </div>
        )}

        {/* Main Protocol Selection Table */}
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="py-3 px-4 w-12 text-center"></th>
                <th className="py-3 px-4 font-semibold text-slate-900 w-36">Ders kodu</th>
                <th className="py-3 px-4 font-semibold text-slate-900">Ders adı</th>
                <th className="py-3 px-4 font-semibold text-slate-900 w-24">AKTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const checked = selectedIds.has(item.id);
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
                        disabled={isApproved || item.isOverrideOnly}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-xs">
                      {item.code}
                    </td>
                    <td className="py-3 px-4 text-slate-900 font-medium">
                      {item.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-normal">
                      {item.akts} AKTS
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
              disabled={isSubmitting || isApproved}
              onClick={() => handleSubmit(true)}
              className={`px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-md text-sm font-medium transition ${
                isApproved ? "opacity-50 cursor-not-allowed" : "hover:bg-slate-50 cursor-pointer"
              }`}
            >
              Taslağı kaydet
            </button>
            <button
              type="button"
              disabled={isSubmitting || isApproved}
              onClick={() => handleSubmit(false)}
              className={`px-5 py-2 text-white rounded-md text-sm font-medium transition shadow-sm ${
                isApproved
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
