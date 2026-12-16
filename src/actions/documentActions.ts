"use server";

import crypto from "crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole, getCurrentUser } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { validateUploadedFile } from "@/lib/security";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const ALLOWED_DOCUMENT_TYPES = new Set([
  "TRANSCRIPT",
  "STUDENT_CERTIFICATE",
  "MAIN_GANO_DOCUMENT",
  "PETITION",
  "PROTOCOL_SIGNED",
  "COURSE_FORM_SIGNED",
  "EXEMPTION_FORM",
  "FREEZE_DECISION",
  "OTHER",
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export async function uploadDocumentAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Oturum açmanız gerekmektedir." };
  }

  if (user.role === "DEPARTMENT_HEAD") {
    return { error: "Bölüm Başkanı hesabı salt okunurdur; belge yükleme yetkisi yoktur." };
  }

  const file = formData.get("file") as File | null;
  const rawDocumentType = ((formData.get("documentType") as string | null) || "OTHER").trim();
  const documentType = ALLOWED_DOCUMENT_TYPES.has(rawDocumentType)
    ? rawDocumentType
    : "OTHER";
  const label = ((formData.get("label") as string | null) || "").trim();
  const requestId = (formData.get("requestId") as string | null) || null;
  const supersedesId = (formData.get("supersedesId") as string | null) || null;
  let termId = ((formData.get("termId") as string | null) || "").trim() || null;
  let targetStudentId = formData.get("studentId") as string | null;

  if (user.role === "STUDENT") {
    targetStudentId = user.studentId ?? null;
  }

  if (!targetStudentId) {
    return { error: "Öğrenci kimliği belirlenemedi." };
  }

  if (supersedesId) {
    const parentDoc = await db.document.findFirst({
      where: { id: supersedesId, studentId: targetStudentId },
      select: { id: true, termId: true },
    });
    if (!parentDoc) {
      return { error: "Güncellenecek belge kaydı bu öğrenciye ait değil veya bulunamadı." };
    }
    if (!termId && parentDoc.termId) {
      termId = parentDoc.termId;
    }
  }

  if (!file || file.size === 0) {
    return { error: "Lütfen yüklenecek bir dosya seçiniz." };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { error: "Dosya boyutu 10MB sınırını aşamaz." };
  }

  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return { error: "Yalnızca PDF, DOCX ve resim (PNG, JPEG) dosyalarına izin verilmektedir." };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const fileCheck = validateUploadedFile(buffer, file.type, file.name);
  if (!fileCheck.valid) {
    return { error: fileCheck.error };
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const newDoc = await db.document.create({
    data: {
      studentId: targetStudentId,
      termId,
      documentType,
      label: label || file.name,
      originalName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      sha256,
      contentBytes: buffer,
      supersedesId: supersedesId || null,
      approvalStatus: user.role === "COORDINATOR" ? "APPROVED" : "PENDING",
      uploadedBy: user.id,
    },
  });

  if (requestId) {
    await db.documentRequest.updateMany({
      where: {
        id: requestId,
        studentId: targetStudentId,
        status: { in: ["REQUESTED", "REJECTED"] },
      },
      data: {
        status: user.role === "COORDINATOR" ? "APPROVED" : "UPLOADED",
        fulfilledDocumentId: newDoc.id,
      },
    });
  }

  await logAudit({
    actorId: user.id,
    action: "UPLOAD_DOCUMENT",
    entityType: "Document",
    entityId: newDoc.id,
    after: {
      documentType,
      termId: termId || null,
      originalName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      requestId,
      supersedesId,
    },
  });

  revalidatePath("/ogrenci/belgelerim");
  revalidatePath("/koordinator/onaylar");
  revalidatePath(`/koordinator/ogrenci/${targetStudentId}`);
  return { success: true };
}

export async function reviewDocumentAction(documentId: string, status: "APPROVED" | "REJECTED", note?: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  if (status === "REJECTED" && (!note || note.trim().length < 3)) {
    return { error: "Reddedilen belgeler için en az 3 karakterlik gerekçe belirtilmesi zorunludur." };
  }

  const doc = await db.document.findUnique({ where: { id: documentId } });
  if (!doc) {
    return { error: "Belge bulunamadı." };
  }
  if (doc.approvalStatus !== "PENDING") {
    return { error: "Yalnızca onay bekleyen belgeler incelenebilir." };
  }

  await db.$transaction(async (tx) => {
    await tx.document.update({
      where: { id: documentId },
      data: {
        approvalStatus: status,
        reviewedBy: actor.id,
        reviewedAt: new Date(),
        reviewNote: note?.trim() || null,
      },
    });

    // When a newer document version is approved, retire any superseded PENDING ancestor
    if (status === "APPROVED" && doc.supersedesId) {
      await tx.document.updateMany({
        where: {
          id: doc.supersedesId,
          studentId: doc.studentId,
          approvalStatus: "PENDING",
        },
        data: {
          approvalStatus: "REJECTED",
          reviewedBy: actor.id,
          reviewedAt: new Date(),
          reviewNote: "Yeni sürüm onaylandığı için arşive alındı.",
        },
      });
    }

    await tx.documentRequest.updateMany({
      where: { fulfilledDocumentId: documentId },
      data: { status },
    });
  });

  await logAudit({
    actorId: actor.id,
    action: status === "APPROVED" ? "APPROVE_DOCUMENT" : "REJECT_DOCUMENT",
    entityType: "Document",
    entityId: documentId,
    before: { approvalStatus: doc.approvalStatus },
    after: { approvalStatus: status, reviewNote: note },
  });

  revalidatePath("/koordinator/onaylar");
  revalidatePath("/ogrenci/belgelerim");
  revalidatePath(`/koordinator/ogrenci/${doc.studentId}`);
  return { success: true };
}

const createDocumentRequestSchema = z.object({
  documentType: z.string().min(1, "Belge türü seçiniz."),
  title: z.string().min(3, "Talep başlığı en az 3 karakter olmalıdır."),
  note: z.string().optional(),
  dueDate: z.string().optional(),
});

export async function createDocumentRequestAction(
  studentId: string,
  formData: FormData
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = createDocumentRequestSchema.safeParse({
    documentType: formData.get("documentType"),
    title: formData.get("title"),
    note: formData.get("note") || undefined,
    dueDate: formData.get("dueDate") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Lütfen talep bilgilerini doldurunuz." };
  }

  const parsedDue = parsed.data.dueDate ? new Date(parsed.data.dueDate) : null;
  const dueDate = parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue : null;

  const reqRecord = await db.documentRequest.create({
    data: {
      studentId,
      documentType: parsed.data.documentType,
      title: parsed.data.title.trim(),
      note: parsed.data.note?.trim() || null,
      dueDate,
      status: "REQUESTED",
      requestedBy: actor.id,
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "CREATE_DOCUMENT_REQUEST",
    entityType: "DocumentRequest",
    entityId: reqRecord.id,
    after: {
      studentId,
      documentType: reqRecord.documentType,
      title: reqRecord.title,
      status: "REQUESTED",
    },
  });

  revalidatePath(`/koordinator/ogrenci/${studentId}`);
  revalidatePath("/ogrenci/belgelerim");
  return { success: true };
}
