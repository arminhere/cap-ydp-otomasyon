import { db } from "@/lib/db";
import { Calendar, CheckCircle2, PlusCircle, Save } from "lucide-react";
import {
  createAcademicTermAction,
  setActiveAcademicTermAction,
  updateAcademicTermWindowAction,
} from "@/actions/termActions";

function toDateInput(d: Date): string {
  return new Date(d).toISOString().split("T")[0];
}

export default async function CoordinatorTermsPage() {
  const terms = await db.academicTerm.findMany({
    orderBy: { startDate: "desc" },
    include: {
      _count: {
        select: {
          selectionRequests: true,
          courseAttempts: true,
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="w-6 h-6 text-purple-600" /> Akademik Dönem Yönetimi
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Yeni akademik dönem tanımlayabilir, ders seçimi açılış–kapanış tarihlerini güncelleyebilir ve aktif kayıt dönemini belirleyebilirsiniz.
        </p>
      </div>

      {/* Create New Academic Term */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <PlusCircle className="w-5 h-5 text-emerald-600" /> Yeni Akademik Dönem Oluştur
        </h2>
        <form
          action={async (formData) => {
            "use server";
            await createAcademicTermAction(formData);
          }}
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
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition shadow-sm"
            >
              Dönem Ekle
            </button>
          </div>
        </form>
      </div>

      {/* Terms Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-600 font-semibold text-left">
              <tr>
                <th className="px-6 py-3">Akademik Yıl ve Dönem</th>
                <th className="px-6 py-3">Dönem Başlangıcı</th>
                <th className="px-6 py-3">Ders Seçim Penceresi (Düzenle)</th>
                <th className="px-6 py-3">Kayıt Talepleri</th>
                <th className="px-6 py-3">Durum & İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {terms.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 font-bold text-slate-800">
                    {t.academicYear} {t.semester === "GUZ" ? "Güz" : "Bahar"} Yarıyılı
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {new Date(t.startDate).toLocaleDateString("tr-TR")}
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-500">
                    <form
                      action={async (formData) => {
                        "use server";
                        await updateAcademicTermWindowAction(t.id, formData);
                      }}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <input
                        type="date"
                        name="selectionOpenAt"
                        defaultValue={toDateInput(t.selectionOpenAt)}
                        className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                      />
                      <span>–</span>
                      <input
                        type="date"
                        name="selectionCloseAt"
                        defaultValue={toDateInput(t.selectionCloseAt)}
                        className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold"
                      >
                        <Save className="w-3 h-3" /> Kaydet
                      </button>
                    </form>
                  </td>
                  <td className="px-6 py-4 text-xs font-semibold text-blue-700">
                    {t._count.selectionRequests} Talep · {t._count.courseAttempts} Ders Kaydı
                  </td>
                  <td className="px-6 py-4">
                    {t.isCurrent ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif Dönem
                      </span>
                    ) : (
                      <form
                        action={async () => {
                          "use server";
                          await setActiveAcademicTermAction(t.id);
                        }}
                      >
                        <button
                          type="submit"
                          className="px-3 py-1 bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 rounded-lg text-xs font-semibold transition"
                        >
                          Aktif Yap
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
