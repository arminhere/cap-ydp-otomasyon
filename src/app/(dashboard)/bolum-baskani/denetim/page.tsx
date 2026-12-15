import Link from "next/link";
import { db } from "@/lib/db";
import { requireUserWithRole } from "@/lib/session";
import { ShieldAlert, ChevronLeft, ChevronRight } from "lucide-react";
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from "@/lib/labels";

function formatAuditJson(raw: string | null): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.entries(parsed)
        .map(([k, v]) => {
          const val =
            typeof v === "object" && v !== null ? JSON.stringify(v) : String(v);
          return `${k}: ${val}`;
        })
        .join(" · ");
    }
    return JSON.stringify(parsed);
  } catch {
    return raw;
  }
}

export default async function DepartmentHeadAuditPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  await requireUserWithRole(["DEPARTMENT_HEAD"]);

  const pageSize = 50;
  const currentPage = Math.max(1, Number.parseInt(searchParams?.page || "1", 10) || 1);

  const [totalCount, auditLogs] = await Promise.all([
    db.auditLog.count(),
    db.auditLog.findMany({
      include: { actor: true },
      orderBy: { createdAt: "desc" },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-red-600" /> Sistem Değişmez Denetim Kütüğü
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Sistemde gerçekleştirilen tüm idari, akademik ve belge onay işlemleri aktör, zaman damgası, IP adresi ve önceki/yeni değer farklarıyla değiştirilemez olarak kayıt altına alınır.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold text-left">
              <tr>
                <th className="px-5 py-3">Zaman</th>
                <th className="px-5 py-3">Aktör (Kullanıcı)</th>
                <th className="px-5 py-3">İşlem / Eylem</th>
                <th className="px-5 py-3">Hedef Kayıt</th>
                <th className="px-5 py-3">IP Adresi</th>
                <th className="px-5 py-3">Önceki / Yeni Değer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    Henüz kaydedilmiş bir denetim kaydı bulunmamaktadır.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => {
                  const actionLabel = AUDIT_ACTION_LABELS[log.action] || log.action;
                  const entityLabel = AUDIT_ENTITY_LABELS[log.entityType] || log.entityType;
                  const beforeText = formatAuditJson(log.beforeJson);
                  const afterText = formatAuditJson(log.afterJson);
                  const isLong = beforeText.length > 90 || afterText.length > 90;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50 transition align-top">
                      <td className="px-5 py-3 text-slate-500 whitespace-nowrap font-mono">
                        {new Date(log.createdAt).toLocaleString("tr-TR")}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800 whitespace-nowrap">
                        {log.actor?.email || "Sistem / Oturum Öncesi"}
                      </td>
                      <td className="px-5 py-3">
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-semibold border border-blue-200">
                          {actionLabel}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                        {entityLabel}{" "}
                        <span className="font-mono text-[11px] text-slate-400">
                          ({log.entityId.slice(0, 8)}…)
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-400 whitespace-nowrap font-mono">
                        {log.ipAddress || "127.0.0.1"}
                      </td>
                      <td className="px-5 py-3 text-[11px] max-w-md space-y-1">
                        {!beforeText && !afterText ? (
                          <span className="text-slate-400">—</span>
                        ) : isLong ? (
                          <details>
                            <summary className="cursor-pointer text-blue-700 font-medium hover:underline select-none">
                              Değişiklik detaylarını göster
                            </summary>
                            <div className="mt-1.5 space-y-1">
                              {beforeText && (
                                <div className="p-1.5 rounded bg-amber-50 border border-amber-200 text-amber-900 break-words">
                                  <strong>Önce:</strong> {beforeText}
                                </div>
                              )}
                              {afterText && (
                                <div className="p-1.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 break-words">
                                  <strong>Sonra:</strong> {afterText}
                                </div>
                              )}
                            </div>
                          </details>
                        ) : (
                          <div className="space-y-1">
                            {beforeText && (
                              <div className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900 break-words">
                                <strong>Önce:</strong> {beforeText}
                              </div>
                            )}
                            {afterText && (
                              <div className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 break-words">
                                <strong>Sonra:</strong> {afterText}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      <div className="flex items-center justify-between bg-white px-5 py-3 rounded-xl border border-slate-200 shadow-sm text-xs text-slate-600">
        <span>
          Toplam <strong>{totalCount}</strong> denetim kaydı · Sayfa{" "}
          <strong>{currentPage}</strong> / {totalPages}
        </span>
        <div className="flex items-center gap-2">
          {currentPage > 1 ? (
            <Link
              href={`/bolum-baskani/denetim?page=${currentPage - 1}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Önceki
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
              <ChevronLeft className="w-3.5 h-3.5" /> Önceki
            </span>
          )}
          {currentPage < totalPages ? (
            <Link
              href={`/bolum-baskani/denetim?page=${currentPage + 1}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700"
            >
              Sonraki <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
              Sonraki <ChevronRight className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
