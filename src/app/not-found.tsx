import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 border-t-4 border-t-selcuk-gold shadow-lg p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
          <FileQuestion className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
            404 · Sayfa Bulunamadı
          </span>
          <h1 className="text-xl font-bold text-slate-900">
            Aradığınız Sayfa Bulunamadı
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Erişmeye çalıştığınız adres sistemde kayıtlı değil veya taşınmış olabilir.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-selcuk-blue hover:bg-[#13385f] text-white text-sm font-semibold transition shadow-sm"
          >
            <Home className="w-4 h-4" />
            Ana Sayfaya Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
