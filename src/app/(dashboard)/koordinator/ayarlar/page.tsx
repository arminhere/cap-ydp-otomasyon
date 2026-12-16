import { db } from "@/lib/db";
import { Settings, Shield, History, PlusCircle } from "lucide-react";
import { INTEGER_RULE_KEYS, RULE_KEY_LABELS } from "@/lib/labels";
import { CreateProgramRuleForm, ProgramRuleUpdateForm } from "@/components/ActionFeedbackForms";
import { updateProgramRuleAction } from "@/actions/ruleActions";

export default async function CoordinatorSettingsPage() {
  const [rules, ruleHistories, programs] = await Promise.all([
    db.programRule.findMany({
      include: { program: true },
      orderBy: { ruleKey: "asc" },
    }),
    db.programRuleHistory.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.program.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-slate-700" /> Yönerge Kural ve Sayısal Parametre Ayarları
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Yönergelerdeki sayısal eşikler (GANO sınırları, kural uyarıları ve kredi barajları) buradan dinamik olarak güncellenebilir. Her kural değişikliğinde eski sürüm, değer ve ilgili yönerge maddesi tarihsel kütükte kalıcı olarak saklanır.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <Shield className="w-5 h-5 text-blue-600" /> Aktif Yönerge Eşikleri
        </h2>

        <div className="divide-y divide-slate-100 text-sm">
          {rules.map((rule) => (
            <div key={rule.id} className="py-4 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-2">
                  <span>{RULE_KEY_LABELS[rule.ruleKey] || rule.description}</span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-xs">
                    Sürüm v{rule.version}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-bold text-xs">
                    Madde: {rule.sourceArticle}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {rule.description}
                </div>
                <div className="text-xs text-slate-400">
                  Program: {rule.program.name} · Yürürlük Tarihi: {new Date(rule.effectiveFrom).toLocaleDateString("tr-TR")}
                </div>
              </div>

              <ProgramRuleUpdateForm
                ruleId={rule.id}
                ruleKey={rule.ruleKey}
                defaultValue={Number(rule.value.toFixed(2))}
                defaultSourceArticle={rule.sourceArticle}
                isIntegerRule={INTEGER_RULE_KEYS.has(rule.ruleKey)}
                onUpdate={updateProgramRuleAction}
              />
            </div>
          ))}
        </div>

        <details className="pt-4 border-t border-slate-100">
          <summary className="cursor-pointer text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1.5 select-none">
            <PlusCircle className="w-4 h-4" /> Yeni Yönerge Kuralı Tanımla
          </summary>
          <div className="mt-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
            <CreateProgramRuleForm
              programs={programs.map((p) => ({ id: p.id, name: p.name }))}
            />
          </div>
        </details>
      </div>

      {/* Historical Rule Version Archive */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <History className="w-5 h-5 text-purple-600" /> Tarihsel Kural Sürüm Arşivi (Mevzuat Değişiklik Kütüğü)
        </h2>
        <p className="text-xs text-slate-500">
          Geçmiş dönemlerde yürürlükte olan eşik değerleri ve yapılan mevzuat güncellemelerinin değiştirilemez kayıtları.
        </p>

        {ruleHistories.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">Henüz bir kural güncelleme geçmişi bulunmuyor.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs font-mono">
              <thead className="bg-slate-50 text-slate-600 font-semibold text-left">
                <tr>
                  <th className="px-4 py-2.5">Tarih</th>
                  <th className="px-4 py-2.5">Kural / Parametre</th>
                  <th className="px-4 py-2.5">Sürüm</th>
                  <th className="px-4 py-2.5">Yönerge Maddesi</th>
                  <th className="px-4 py-2.5">Eski Eşik</th>
                  <th className="px-4 py-2.5">Yeni Eşik</th>
                  <th className="px-4 py-2.5">Gerekçe / Karar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ruleHistories.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                      {new Date(h.createdAt).toLocaleString("tr-TR")}
                    </td>
                    <td className="px-4 py-2 font-sans font-semibold text-blue-900">
                      {RULE_KEY_LABELS[h.ruleKey] || h.ruleKey}
                    </td>
                    <td className="px-4 py-2 text-blue-700 font-semibold">v{h.version ?? 1}</td>
                    <td className="px-4 py-2 text-purple-700 font-sans">{h.sourceArticle || "-"}</td>
                    <td className="px-4 py-2 text-slate-500 line-through">{h.oldValue.toFixed(2)}</td>
                    <td className="px-4 py-2 text-emerald-700 font-bold">{h.newValue.toFixed(2)}</td>
                    <td className="px-4 py-2 text-slate-600 font-sans">{h.reason || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
