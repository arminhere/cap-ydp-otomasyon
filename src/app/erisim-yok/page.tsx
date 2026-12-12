import Link from "next/link";
import { ShieldAlert, ArrowLeft, LogIn } from "lucide-react";
import { getCurrentUser } from "@/lib/session";

const ROLE_LABELS: Record<string, string> = {
  COORDINATOR: "Koordinatör",
  STUDENT: "Öğrenci",
  DEPARTMENT_HEAD: "Bölüm Başkanı (Salt Okunur)",
};

export default async function ForbiddenPage() {
  const user = await getCurrentUser();
  const roleLabel = user ? ROLE_LABELS[user.role] || "Yetkili Kullanıcı" : null;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 border-t-4 border-t-selcuk-gold shadow-lg p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">
            HTTP 403 · Erişim Yok
          </span>
          <h1 className="text-xl font-bold text-slate-900">
            Bu Sayfaya Erişim Yetkiniz Yok
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Görüntülemek istediğiniz bölüm, yalnızca yetkili kullanıcı rollerine açıktır. Güvenlik politikası gereği rolünüz dışındaki işlemlere erişim engellenmiştir.
          </p>
          {roleLabel && (
            <p className="text-xs text-slate-500 pt-1">
              Aktif oturum rolünüz: <strong className="text-slate-700">{roleLabel}</strong>
            </p>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-selcuk-blue hover:bg-[#13385f] text-white text-sm font-semibold transition shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Ana Panelime Dön
          </Link>
          {!user && (
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition"
            >
              <LogIn className="w-4 h-4" />
              Giriş Ekranı
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
