import { db } from "@/lib/db";
import { BookOpen, Layers, CheckCircle, PlusCircle } from "lucide-react";
import {
  CreateCatalogCourseForm,
  ToggleCourseActiveButton,
  UpdateCatalogCourseForm,
} from "@/components/InteractiveActionForms";
import { PROTOCOL_FOOTNOTES } from "@/lib/labels";

export default async function CoordinatorProtocolsPage() {
  const protocols = await db.protocol.findMany({
    include: {
      program: true,
      homeDepartment: true,
      items: {
        include: { course: true },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  const courses = await db.course.findMany({
    orderBy: { code: "asc" },
  });

  return (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-emerald-600" /> Sürümlü İntibak Protokolleri ve Ders Kataloğu
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Bölümümüze kabul edilen ÇAP ve Yan Dal öğrencilerine uygulanan onaylı ve sürümlü protokoller ile Bilgisayar Mühendisliği ders kataloğu. Bölüm ders kataloğu dinamik olarak düzenlenebilir ve gerektiğinde dersler pasife alınabilir.
        </p>
      </div>

      {/* Published Protocols */}
      <div className="space-y-6">
        {protocols.map((proto) => (
          <div key={proto.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-blue-600" /> {proto.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kaynak Bölüm: <strong>{proto.homeDepartment?.name}</strong> | Geçerlilik: <strong>{proto.validFromYear} ve sonrası</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded font-bold text-xs">
                  Sürüm {proto.version}.0 (Değişmez)
                </span>
                <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded font-bold text-xs flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> Yayımlandı ({proto.totalAkts} AKTS)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold text-left">
                  <tr>
                    <th className="px-4 py-2.5">Sıra</th>
                    <th className="px-4 py-2.5">Ders Kodu</th>
                    <th className="px-4 py-2.5">Ders Adı / Seçmeli Yuvası</th>
                    <th className="px-4 py-2.5">Önerilen Dönem</th>
                    <th className="px-4 py-2.5">AKTS</th>
                    <th className="px-4 py-2.5">Özel Şart Dipnotu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {proto.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 text-slate-400 font-mono">{item.sortOrder}</td>
                      <td className="px-4 py-2 font-mono font-semibold text-slate-800">
                        {item.course?.code || "-"}
                      </td>
                      <td className="px-4 py-2 text-slate-800 font-medium">
                        {item.course?.name || item.slotLabel}
                      </td>
                      <td className="px-4 py-2 text-slate-600">{item.recommendedSemester}. Yarıyıl</td>
                      <td className="px-4 py-2 font-bold text-blue-700">{item.akts}</td>
                      <td className="px-4 py-2 text-slate-500">
                        {item.footnoteNo ? (
                          <span
                            title={PROTOCOL_FOOTNOTES[item.footnoteNo] || ""}
                            className="inline-block px-2 py-0.5 bg-amber-50 text-amber-800 rounded border border-amber-200 font-medium"
                          >
                            Dipnot {item.footnoteNo} Şartlı Muafiyet
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(() => {
              const fnNumbers = Array.from(
                new Set(
                  proto.items
                    .map((i) => i.footnoteNo)
                    .filter((n): n is number => n !== null && n !== undefined)
                )
              ).sort((a, b) => a - b);

              if (fnNumbers.length === 0) return null;

              return (
                <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2">
                  <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                    Protokol Özel Şartlar ve Dipnot Muafiyetleri
                  </h3>
                  <ol className="space-y-1.5 text-xs text-slate-700">
                    {fnNumbers.map((fn) => (
                      <li key={fn} className="leading-relaxed">
                        <span className="inline-block font-mono font-bold text-amber-900 mr-1.5">
                          [{fn}]
                        </span>
                        {PROTOCOL_FOOTNOTES[fn] || "Özel şartlı ders muafiyeti protokol metninde yer almaktadır."}
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })()}
          </div>
        ))}
      </div>

      {/* Course Catalog Management Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" /> Bilgisayar Mühendisliği Bölüm Ders Kataloğu
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Toplam {courses.length} ders ({courses.filter((c) => c.isActive).length} aktif, {courses.filter((c) => !c.isActive).length} pasif). Kataloğa yeni ders ekleyebilir veya derslerin durumunu değiştirebilirsiniz.
            </p>
          </div>
        </div>

        {/* Add Course Form */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
          <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5 uppercase tracking-wider">
            <PlusCircle className="w-4 h-4 text-emerald-600" /> Kataloğa Yeni Ders Ekle
          </h3>
          <CreateCatalogCourseForm />
        </div>

        {/* Course Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {courses.map((c) => (
            <div
              key={c.id}
              className={`p-3 rounded-lg border space-y-2 transition ${
                c.isActive
                  ? "bg-white border-slate-200 shadow-sm"
                  : "bg-slate-100 border-slate-300 opacity-60"
              }`}
            >
              <div className="flex justify-between items-center gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-blue-900 block">{c.code}</span>
                    {!c.isActive && (
                      <span className="px-1.5 py-0.2 rounded bg-slate-300 text-slate-700 font-bold text-[10px]">
                        PASİF
                      </span>
                    )}
                  </div>
                  <span className="text-slate-700 font-medium block mt-0.5">{c.name}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded font-bold text-slate-700">
                    {c.akts} AKTS
                  </span>
                  <ToggleCourseActiveButton courseId={c.id} isActive={c.isActive} />
                </div>
              </div>

              <details className="pt-1 border-t border-slate-100">
                <summary className="cursor-pointer text-[11px] font-semibold text-blue-700 hover:underline select-none">
                  Düzenle
                </summary>
                <UpdateCatalogCourseForm
                  courseId={c.id}
                  defaultName={c.name}
                  defaultAkts={c.akts}
                />
              </details>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
