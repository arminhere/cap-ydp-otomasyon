"use client";

import { useFormState, useFormStatus } from "react-dom";
import { useState } from "react";
import { loginAction } from "@/actions/authActions";
import { GraduationCap, ShieldCheck, UserCheck, BookOpen, Lock, Mail, AlertCircle, Loader2 } from "lucide-react";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-selcuk-blue hover:bg-[#13385f] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-selcuk-blue disabled:opacity-50 transition"
    >
      {pending && <Loader2 className="w-4 h-4 animate-spin text-white" />}
      <span>{pending ? "Giriş yapılıyor..." : "Giriş Yap"}</span>
    </button>
  );
}

export default function LoginPage() {
  const [state, formAction] = useFormState(loginAction, undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const fillCredentials = (userEmail: string, userPassword: string) => {
    setEmail(userEmail);
    setPassword(userPassword);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#06182c] via-selcuk-blue to-[#06182c] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center items-center gap-3">
          <div className="p-3 bg-selcuk-gold rounded-xl shadow-lg text-selcuk-blue">
            <GraduationCap className="w-8 h-8" />
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold tracking-tight text-white">
          Selçuk Üniversitesi
        </h2>
        <p className="mt-1 text-center text-sm text-slate-300">
          Bilgisayar Mühendisliği · ÇAP ve Yan Dal Yönetim Sistemi
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-100 border-t-4 border-t-selcuk-gold">
          <form action={formAction} className="space-y-5">
            {state?.error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-500" />
                <span>{state.error}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Kurumsal E-posta
              </label>
              <div className="relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  name="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@selcuk.edu.tr"
                  className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Şifre
              </label>
              <div className="relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type="password"
                  name="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <SubmitButton />
          </form>

          {/* Quick Credential Selector for Synthetic Evaluation Roles */}
          <div className="mt-6 pt-6 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider text-center mb-3">
              Değerlendirme Rolleri (Hızlı Doldur)
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillCredentials("koordinator@selcuk.edu.tr", "SelcukKoor!2026#")}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition"
              >
                <span className="flex items-center gap-1.5 font-semibold text-blue-900">
                  <ShieldCheck className="w-4 h-4 text-blue-600" /> Koordinatör
                </span>
                <span className="text-slate-500">koordinator@selcuk.edu.tr</span>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials("baskan@selcuk.edu.tr", "SelcukBsk&2026%")}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition"
              >
                <span className="flex items-center gap-1.5 font-semibold text-purple-900">
                  <BookOpen className="w-4 h-4 text-purple-600" /> Bölüm Başkanı
                </span>
                <span className="text-slate-500">baskan@selcuk.edu.tr</span>
              </button>
            </div>

            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider text-center mt-4 mb-2">
              Öğrenci Senaryoları (ÇAP &amp; YDP)
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => fillCredentials("ogrenci@ogr.selcuk.edu.tr", "SelcukOgr@2026$")}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-emerald-50/50 hover:bg-emerald-50 rounded-lg border border-emerald-200/70 transition text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-emerald-900 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span className="truncate">Ali Demir · ÇAP Onay Bekleyen</span>
                </span>
                <span className="text-[10px] text-slate-500 flex-shrink-0">ogrenci@...</span>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials("zeynep.cap@ogr.selcuk.edu.tr", "SelcukZyn!2026#")}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-emerald-50/50 hover:bg-emerald-50 rounded-lg border border-emerald-200/70 transition text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-emerald-900 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span className="truncate">Zeynep Kaya · ÇAP FORM01 &amp; Not Beyanı</span>
                </span>
                <span className="text-[10px] text-slate-500 flex-shrink-0">zeynep.cap@...</span>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials("mert.ydp@ogr.selcuk.edu.tr", "SelcukMrt@2026$")}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-amber-50/50 hover:bg-amber-50 rounded-lg border border-amber-200/70 transition text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-amber-900 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  <span className="truncate">Mert Arslan · YDP Ret/Revizyon</span>
                </span>
                <span className="text-[10px] text-slate-500 flex-shrink-0">mert.ydp@...</span>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials("elif.uyari@ogr.selcuk.edu.tr", "SelcukElf%2026&")}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-red-50/50 hover:bg-red-50 rounded-lg border border-red-200/70 transition text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-red-900 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
                  <span className="truncate">Elif Yılmaz · ÇAP Kırmızı Uyarı</span>
                </span>
                <span className="text-[10px] text-slate-500 flex-shrink-0">elif.uyari@...</span>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials("can.dondurulmus@ogr.selcuk.edu.tr", "SelcukCan*2026!")}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition text-left"
              >
                <span className="flex items-center gap-1.5 font-semibold text-slate-800 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <span className="truncate">Can Öztürk · YDP Kayıt Dondurulmuş</span>
                </span>
                <span className="text-[10px] text-slate-500 flex-shrink-0">can.dondurulmus@...</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 text-center mt-2">
              Sentetik değerlendirme hesaplarını hızlıca doldurmak için rol veya senaryo seçiniz.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
