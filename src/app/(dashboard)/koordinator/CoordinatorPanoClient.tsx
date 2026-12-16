"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldCheck, Users } from "lucide-react";

export interface StudentRow {
  id: string;
  name: string;
  programType: string;
  homeDepartment: string;
  status: string;
  warning: "—" | "Sarı" | "Kırmızı";
  warningText?: string;
}

export interface PendingApproval {
  id: string;
  studentName: string;
  type: string;
  dateStr: string;
  link: string;
}

export interface WarningItem {
  id: string;
  studentName: string;
  level: "Kırmızı" | "Sarı";
  text: string;
}

interface Props {
  pendingApprovals: PendingApproval[];
  warnings: WarningItem[];
  students: StudentRow[];
}

export function CoordinatorPanoClient({ pendingApprovals, warnings, students }: Props) {
  const [selectedProgram, setSelectedProgram] = useState<string>("Tümü");
  const [selectedStatus, setSelectedStatus] = useState<string>("Tümü");

  const filteredStudents = students.filter((s) => {
    if (selectedProgram !== "Tümü" && s.programType !== selectedProgram) return false;
    if (selectedStatus !== "Tümü" && s.status !== selectedStatus) return false;
    return true;
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pano</h1>

      {/* Top 2 Columns: Bekleyen onaylar & Uyarılar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Bekleyen onaylar (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Bekleyen onaylar</h2>
          {pendingApprovals.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
              <CheckCircle2 className="w-7 h-7 text-emerald-500/80 mb-1.5" />
              <p className="text-xs font-semibold text-slate-700">Tüm Onaylar Güncel</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Bekleyen yeni ders seçimi veya belge talebi bulunmamaktadır.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-slate-100">
                  {pendingApprovals.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 pr-3 text-slate-900 font-medium whitespace-nowrap">{item.studentName}</td>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{item.type}</td>
                      <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">{item.dateStr}</td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <Link
                          href={item.link}
                          className="text-blue-600 hover:text-blue-800 font-medium hover:underline"
                        >
                          İncele
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Uyarılar (1 Col) */}
        <div className="bg-white rounded-lg border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Uyarılar</h2>
          {warnings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center bg-slate-50/60 rounded-lg border border-dashed border-slate-200">
              <ShieldCheck className="w-7 h-7 text-blue-500/80 mb-1.5" />
              <p className="text-xs font-semibold text-slate-700">Mevzuat Uyarısı Yok</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Tüm öğrencilerin GANO ve dönem şartları yönetmeliğe uygundur.</p>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {warnings.map((w) => (
                <div key={w.id} className="flex items-start gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${
                      w.level === "Kırmızı"
                        ? "bg-red-50 text-red-700 border-red-300"
                        : "bg-amber-50 text-amber-700 border-amber-300"
                    }`}
                  >
                    {w.level}
                  </span>
                  <span className="text-slate-800 font-normal leading-relaxed">
                    <strong>{w.studentName}</strong> — {w.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Section: Öğrenciler Table */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Öğrenciler</h2>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Program</span>
              <select
                value={selectedProgram}
                onChange={(e) => setSelectedProgram(e.target.value)}
                className="bg-white border border-slate-300 rounded px-2 py-1 text-slate-800"
              >
                <option value="Tümü">Tümü</option>
                <option value="ÇAP">ÇAP</option>
                <option value="Yan Dal">Yan Dal</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">Durum</span>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="bg-white border border-slate-300 rounded px-2 py-1 text-slate-800"
              >
                <option value="Tümü">Tümü</option>
                <option value="Aktif">Aktif</option>
                <option value="Donduruldu">Donduruldu</option>
                <option value="Silinme Bekliyor">Silinme Bekliyor</option>
                <option value="Kaydı Silindi">Kaydı Silindi</option>
                <option value="Mezun / Tamamlandı">Mezun / Tamamlandı</option>
                <option value="Sertifika Hak Kazandı">Sertifika Hak Kazandı</option>
                <option value="Ayrıldı">Ayrıldı</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-900">
                <th className="py-2.5 px-3">Ad Soyad</th>
                <th className="py-2.5 px-3">Program</th>
                <th className="py-2.5 px-3">Geldiği bölüm</th>
                <th className="py-2.5 px-3">Durum</th>
                <th className="py-2.5 px-3">Uyarı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-3 text-center">
                    <div className="flex flex-col items-center justify-center py-4 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                      <Users className="w-7 h-7 text-slate-300 mb-1.5" />
                      <p className="text-xs font-semibold text-slate-700">
                        Seçilen filtrelere uygun öğrenci bulunamadı
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Program veya durum filtresini &quot;Tümü&quot; olarak değiştirerek tüm öğrencileri görüntüleyebilirsiniz.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-3">
                    <Link
                      href={`/koordinator/ogrenci/${s.id}`}
                      className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td className="py-3 px-3 text-slate-800 font-medium">{s.programType}</td>
                  <td className="py-3 px-3 text-slate-600">{s.homeDepartment}</td>
                  <td className="py-3 px-3">
                    <span className="inline-block px-2 py-0.5 rounded text-[11px] border border-slate-300 text-slate-700 bg-white">
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    {s.warning === "—" ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          s.warning === "Kırmızı"
                            ? "bg-red-50 text-red-700 border-red-300"
                            : "bg-amber-50 text-amber-700 border-amber-300"
                        }`}
                      >
                        {s.warning}
                      </span>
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
