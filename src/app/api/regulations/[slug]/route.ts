import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const REGULATION_FILES: Record<
  string,
  { relPath: string; downloadName: string; mimeType: string }
> = {
  "cap-yonergesi": {
    relPath: "Cift Ana Dal Yonergesi_09062026155724.pdf",
    downloadName: "Selcuk_Universitesi_Cift_Ana_Dal_Yonergesi.pdf",
    mimeType: "application/pdf",
  },
  "ydp-yonergesi": {
    relPath: path.join("Yandal", "Yandal_yönergesi_14.11.2023_638355676883393438.pdf"),
    downloadName: "Selcuk_Universitesi_Yan_Dal_Yonergesi.pdf",
    mimeType: "application/pdf",
  },
  "cap-rehberi": {
    relPath: "03 - Rehber_04062026120421.pdf",
    downloadName: "Cift_Anadal_Rehberi_Subat_2025.pdf",
    mimeType: "application/pdf",
  },
  "protokol-eem-bm": {
    relPath: "Protokol - Elektrik-Elektronikten Bilgisayara_04062026120421.pdf",
    downloadName: "Protokol_EEM_Bilgisayar_135AKTS.pdf",
    mimeType: "application/pdf",
  },
  "form01-sablon": {
    relPath: "FORM01 - Ders Kayıt Formu_04062026120421.docx",
    downloadName: "FORM01_Ders_Kayit_Formu.docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  "ydp-formlari": {
    relPath: path.join("Yandal", "Yan Dal (YDP)_formları.pdf"),
    downloadName: "Yan_Dal_YDP_Formlari.pdf",
    mimeType: "application/pdf",
  },
};

export async function GET(
  _request: NextRequest,
  { params }: { params: { slug: string } }
) {
  const user = await getCurrentUser();
  if (!user) {
    return new NextResponse("Yetkisiz Erişim (Oturum Gerekli)", { status: 401 });
  }

  const entry = REGULATION_FILES[params.slug];
  if (!entry) {
    return new NextResponse("Resmi belge bulunamadı.", { status: 404 });
  }

  const fullPath = path.join(process.cwd(), "documents", entry.relPath);
  if (!fs.existsSync(fullPath)) {
    return new NextResponse("Belge dosyası sunucuda bulunamadı.", { status: 404 });
  }

  const buffer = fs.readFileSync(fullPath);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": entry.mimeType,
      "Content-Disposition": `attachment; filename="${entry.downloadName}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, no-cache, no-store, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
    },
  });
}
