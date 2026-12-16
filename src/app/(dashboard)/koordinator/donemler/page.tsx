import { db } from "@/lib/db";
import { Calendar, CheckCircle2, PlusCircle } from "lucide-react";
import {
  ActivateTermButton,
  CreateAcademicTermForm,
  UpdateTermWindowForm,
} from "@/components/InteractiveActionForms";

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
        <CreateAcademicTermForm />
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
              {terms.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center">
                    <div className="flex flex-col items-center justify-center py-5 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                      <Calendar className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="text-sm font-semibold text-slate-700">
                        Henüz tanımlanmış akademik dönem bulunmuyor
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Yukarıdaki formdan yeni bir akademik yıl ve yarıyıl tanımlayabilirsiniz.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                terms.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 font-bold text-slate-800">
                    {t.academicYear} {t.semester === "GUZ" ? "Güz" : "Bahar"} Yarıyılı
                  </td>
                  <td className="px-6 py-4 text-slate-600">
                    {new Date(t.startDate).toLocaleDateString("tr-TR")}
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-500">
                    <UpdateTermWindowForm
                      termId={t.id}
                      defaultOpen={toDateInput(t.selectionOpenAt)}
                      defaultClose={toDateInput(t.selectionCloseAt)}
                    />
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
                      <ActivateTermButton termId={t.id} />
                    )}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
