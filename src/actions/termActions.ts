"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { computeAndSyncEmptyTermStreak } from "@/lib/rules";

const createTermSchema = z.object({
  academicYear: z
    .string()
    .regex(/^\d{4}-\d{4}$/, "Akademik yıl '2026-2027' biçiminde olmalıdır."),
  semester: z.enum(["GUZ", "BAHAR"], {
    errorMap: () => ({ message: "Yarıyıl Güz veya Bahar olmalıdır." }),
  }),
  startDate: z.string().min(1, "Dönem başlangıç tarihi zorunludur."),
  selectionOpenAt: z.string().min(1, "Ders seçim açılış tarihi zorunludur."),
  selectionCloseAt: z.string().min(1, "Ders seçim kapanış tarihi zorunludur."),
  isCurrent: z.boolean().optional(),
});

export async function createAcademicTermAction(formData: FormData) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = createTermSchema.safeParse({
    academicYear: ((formData.get("academicYear") as string | null) || "").trim(),
    semester: formData.get("semester"),
    startDate: formData.get("startDate"),
    selectionOpenAt: formData.get("selectionOpenAt"),
    selectionCloseAt: formData.get("selectionCloseAt"),
    isCurrent: formData.get("isCurrent") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Geçersiz dönem bilgileri." };
  }

  const startDate = new Date(parsed.data.startDate);
  const selectionOpenAt = new Date(parsed.data.selectionOpenAt);
  const selectionCloseAt = new Date(parsed.data.selectionCloseAt);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(selectionOpenAt.getTime()) ||
    Number.isNaN(selectionCloseAt.getTime())
  ) {
    return { error: "Geçersiz tarih değeri girdiniz." };
  }

  if (selectionCloseAt < selectionOpenAt) {
    return { error: "Ders seçim kapanış tarihi açılış tarihinden önce olamaz." };
  }

  const existing = await db.academicTerm.findUnique({
    where: {
      academicYear_semester: {
        academicYear: parsed.data.academicYear,
        semester: parsed.data.semester,
      },
    },
  });

  if (existing) {
    return { error: "Bu akademik yıl ve dönem sistemde zaten tanımlıdır." };
  }

  const created = await db.$transaction(async (tx) => {
    if (parsed.data.isCurrent) {
      await tx.academicTerm.updateMany({ data: { isCurrent: false } });
    }
    return tx.academicTerm.create({
      data: {
        academicYear: parsed.data.academicYear,
        semester: parsed.data.semester,
        startDate,
        selectionOpenAt,
        selectionCloseAt,
        isCurrent: Boolean(parsed.data.isCurrent),
      },
    });
  });

  // Re-evaluate empty term streaks for active enrollments when a started term is created
  const activeEnrollments = await db.programEnrollment.findMany({
    where: { status: "ACTIVE" },
    select: { id: true },
  });
  for (const enr of activeEnrollments) {
    await computeAndSyncEmptyTermStreak(enr.id);
  }

  await logAudit({
    actorId: actor.id,
    action: "CREATE_ACADEMIC_TERM",
    entityType: "AcademicTerm",
    entityId: created.id,
    after: {
      academicYear: created.academicYear,
      semester: created.semester,
      isCurrent: created.isCurrent,
      selectionOpenAt: created.selectionOpenAt.toISOString(),
      selectionCloseAt: created.selectionCloseAt.toISOString(),
    },
  });

  revalidatePath("/koordinator/donemler");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/koordinator");
  return { success: true };
}

export async function updateAcademicTermWindowAction(
  termId: string,
  formData: FormData
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const rawOpen = (formData.get("selectionOpenAt") as string | null) || "";
  const rawClose = (formData.get("selectionCloseAt") as string | null) || "";

  const openAt = new Date(rawOpen);
  const closeAt = new Date(rawClose);
  if (Number.isNaN(openAt.getTime()) || Number.isNaN(closeAt.getTime())) {
    return { error: "Geçerli açılış ve kapanış tarihleri giriniz." };
  }
  if (closeAt < openAt) {
    return { error: "Kapanış tarihi açılış tarihinden önce olamaz." };
  }

  const before = await db.academicTerm.findUnique({ where: { id: termId } });
  if (!before) {
    return { error: "Akademik dönem bulunamadı." };
  }

  const updated = await db.academicTerm.update({
    where: { id: termId },
    data: {
      selectionOpenAt: openAt,
      selectionCloseAt: closeAt,
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "UPDATE_ACADEMIC_TERM",
    entityType: "AcademicTerm",
    entityId: termId,
    before: {
      selectionOpenAt: before.selectionOpenAt.toISOString(),
      selectionCloseAt: before.selectionCloseAt.toISOString(),
    },
    after: {
      selectionOpenAt: updated.selectionOpenAt.toISOString(),
      selectionCloseAt: updated.selectionCloseAt.toISOString(),
    },
  });

  revalidatePath("/koordinator/donemler");
  revalidatePath("/ogrenci/ders-secimi");
  return { success: true };
}

export async function setActiveAcademicTermAction(termId: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const target = await db.academicTerm.findUnique({ where: { id: termId } });
  if (!target) {
    return { error: "Akademik dönem bulunamadı." };
  }

  const prevCurrent = await db.academicTerm.findFirst({ where: { isCurrent: true } });

  await db.$transaction(async (tx) => {
    await tx.academicTerm.updateMany({ data: { isCurrent: false } });
    await tx.academicTerm.update({
      where: { id: termId },
      data: { isCurrent: true },
    });
  });

  await logAudit({
    actorId: actor.id,
    action: "ACTIVATE_ACADEMIC_TERM",
    entityType: "AcademicTerm",
    entityId: termId,
    before: { previousCurrentTermId: prevCurrent?.id || null },
    after: { isCurrent: true, academicYear: target.academicYear, semester: target.semester },
  });

  revalidatePath("/koordinator/donemler");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/ogrenci/ilerleme");
  return { success: true };
}
