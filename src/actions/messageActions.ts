"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { validateUploadedFile } from "@/lib/security";

export async function sendMessageAction(
  targetStudentId: string,
  subject: string,
  body: string
) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Oturum açmanız gerekmektedir." };
  }

  if (user.role === "DEPARTMENT_HEAD") {
    return { error: "Bölüm Başkanı hesabı salt okunurdur; mesaj gönderme yetkisi yoktur." };
  }

  // Student can only message in their own thread
  if (user.role === "STUDENT" && user.studentId !== targetStudentId) {
    return { error: "Başka bir öğrenci adına mesaj gönderemezsiniz." };
  }

  if (!body || body.trim().length === 0) {
    return { error: "Mesaj içeriği boş bırakılamaz." };
  }

  // Find or create thread
  let thread = await db.messageThread.findFirst({
    where: { studentId: targetStudentId },
  });

  if (!thread) {
    thread = await db.messageThread.create({
      data: {
        studentId: targetStudentId,
        subject: subject || "Genel Bilgilendirme ve Danışmanlık",
        status: "OPEN",
      },
    });
  }

  const message = await db.message.create({
    data: {
      threadId: thread.id,
      senderId: user.id,
      body: body.trim(),
    },
  });

  await logAudit({
    actorId: user.id,
    action: "SEND_MESSAGE",
    entityType: "Message",
    entityId: message.id,
    after: { threadId: thread.id, length: body.length },
  });

  revalidatePath("/ogrenci/mesajlar");
  revalidatePath(`/koordinator/ogrenci/${targetStudentId}`);
  return { success: true };
}

export async function sendMessageWithAttachmentAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Oturum açmanız gerekmektedir." };
  }

  if (user.role === "DEPARTMENT_HEAD") {
    return { error: "Bölüm Başkanı hesabı salt okunurdur; mesaj gönderme yetkisi yoktur." };
  }

  let targetStudentId = (formData.get("targetStudentId") as string | null) || "";
  if (user.role === "STUDENT") {
    if (targetStudentId && targetStudentId !== user.studentId) {
      return { error: "Başka bir öğrenci adına mesaj gönderemezsiniz." };
    }
    targetStudentId = user.studentId || "";
  }

  if (!targetStudentId) {
    return { error: "Öğrenci bilgisi belirlenemedi." };
  }

  const subject =
    ((formData.get("subject") as string | null) || "").trim() ||
    "Danışmanlık Yazışması";
  const rawBody = ((formData.get("message") as string | null) || "").trim();
  const attachment = formData.get("attachment") as File | null;

  const hasAttachment = Boolean(attachment && attachment.size > 0);
  if (!rawBody && !hasAttachment) {
    return { error: "Mesaj metni veya ek dosya giriniz." };
  }

  let attachmentDocumentId: string | null = null;
  if (attachment && attachment.size > 0) {
    const buffer = Buffer.from(await attachment.arrayBuffer());
    const fileCheck = validateUploadedFile(buffer, attachment.type, attachment.name);
    if (!fileCheck.valid) {
      return { error: fileCheck.error };
    }

    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    const doc = await db.document.create({
      data: {
        studentId: targetStudentId,
        documentType: "OTHER",
        label: `Mesaj Eki: ${attachment.name}`,
        originalName: attachment.name,
        mimeType: attachment.type,
        sizeBytes: attachment.size,
        sha256,
        contentBytes: buffer,
        approvalStatus: user.role === "COORDINATOR" ? "APPROVED" : "PENDING",
        uploadedBy: user.id,
      },
    });
    attachmentDocumentId = doc.id;
  }

  let thread = await db.messageThread.findFirst({
    where: { studentId: targetStudentId },
  });

  if (!thread) {
    thread = await db.messageThread.create({
      data: {
        studentId: targetStudentId,
        subject,
        status: "OPEN",
      },
    });
  }

  const finalBody = rawBody || "Ekli belge gönderildi.";
  const message = await db.message.create({
    data: {
      threadId: thread.id,
      senderId: user.id,
      body: finalBody,
      attachmentDocumentId,
    },
  });

  await logAudit({
    actorId: user.id,
    action: "SEND_MESSAGE",
    entityType: "Message",
    entityId: message.id,
    after: {
      threadId: thread.id,
      length: finalBody.length,
      attachmentDocumentId,
    },
  });

  revalidatePath("/ogrenci/mesajlar");
  revalidatePath(`/koordinator/ogrenci/${targetStudentId}`);
  return { success: true };
}
