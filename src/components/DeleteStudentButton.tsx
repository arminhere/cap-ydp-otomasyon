"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2 } from "lucide-react";
import { deleteStudentAction } from "@/actions/studentActions";

interface Props {
  studentId: string;
  studentName: string;
  redirectTo?: string;
  variant?: "card" | "table";
}

export function DeleteStudentButton({
  studentId,
  studentName,
  redirectTo,
  variant = "card",
}: Props) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleArchive = async () => {
    const reason = window.prompt(
      `"${studentName}" isimli öğrenci kaydını arşive kaldırmak (pasife almak) üzeresiniz.\n\nYönerge gereği hiçbir akademik kayıt fiziksel olarak silinmez; öğrenci hesabı pasife alınır ve tüm geçmiş denetim günlüğünde korunur.\n\nArşivleme gerekçesini giriniz:`,
      "Koordinatör kararı ile pasife alındı"
    );

    if (reason === null) return;

    startTransition(async () => {
      const res = await deleteStudentAction(studentId, reason);
      if (res?.error) {
        alert(res.error);
      } else {
        if (redirectTo) {
          router.push(redirectTo);
        } else {
          router.refresh();
        }
      }
    });
  };

  if (variant === "table") {
    return (
      <button
        type="button"
        disabled={isPending}
        onClick={handleArchive}
        title="Arşive Kaldır (Pasife Al)"
        className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition disabled:opacity-50"
      >
        {isPending ? (
          <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
        ) : (
          <Archive className="w-4 h-4" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={handleArchive}
      className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold rounded-lg border border-amber-200 transition text-xs disabled:opacity-50"
    >
      {isPending ? (
        <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
      ) : (
        <Archive className="w-4 h-4 text-amber-700" />
      )}
      <span>{isPending ? "Arşivleniyor..." : "Öğrenciyi Arşive Kaldır (Pasife Al)"}</span>
    </button>
  );
}
