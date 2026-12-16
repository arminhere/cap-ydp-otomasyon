"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole } from "@/lib/session";
import { logAudit } from "@/lib/audit";

const createCourseSchema = z.object({
  code: z.string().min(3, "Ders kodu en az 3 karakter olmalıdır."),
  name: z.string().min(3, "Ders adı en az 3 karakter olmalıdır."),
  akts: z.coerce
    .number({ invalid_type_error: "AKTS değeri sayı olmalıdır." })
    .min(1, "AKTS en az 1 olmalıdır.")
    .max(30, "AKTS en fazla 30 olabilir."),
  theoryHours: z.coerce
    .number({ invalid_type_error: "Teori saati sayı olmalıdır." })
    .min(0, "Teori saati negatif olamaz.")
    .default(3),
  practiceHours: z.coerce
    .number({ invalid_type_error: "Uygulama saati sayı olmalıdır." })
    .min(0, "Uygulama saati negatif olamaz.")
    .default(0),
});

export async function createCourseAction(formData: FormData) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = createCourseSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    akts: formData.get("akts"),
    theoryHours: formData.get("theoryHours"),
    practiceHours: formData.get("practiceHours"),
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Geçersiz ders bilgileri." };
  }

  const data = parsed.data;
  const cleanCode = data.code.trim().toUpperCase();

  const existing = await db.course.findUnique({
    where: { code: cleanCode },
  });

  if (existing) {
    return { error: `Bu ders koduna (${cleanCode}) sahip bir ders zaten katalogda kayıtlı.` };
  }

  const course = await db.course.create({
    data: {
      code: cleanCode,
      name: data.name.trim(),
      akts: data.akts,
      theoryHours: data.theoryHours,
      practiceHours: data.practiceHours,
      isActive: true,
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "CREATE_CATALOG_COURSE",
    entityType: "Course",
    entityId: course.id,
    after: { code: course.code, name: course.name, akts: course.akts },
  });

  revalidatePath("/koordinator/protokoller");
  return { success: true };
}

export async function toggleCourseActiveAction(courseId: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) {
    return { error: "Ders bulunamadı." };
  }

  const updated = await db.course.update({
    where: { id: courseId },
    data: { isActive: !course.isActive },
  });

  await logAudit({
    actorId: actor.id,
    action: updated.isActive ? "ACTIVATE_COURSE" : "DEACTIVATE_COURSE",
    entityType: "Course",
    entityId: courseId,
    before: { isActive: course.isActive },
    after: { isActive: updated.isActive },
  });

  revalidatePath("/koordinator/protokoller");
  return { success: true };
}

const updateCourseSchema = z.object({
  name: z.string().min(3, "Ders adı en az 3 karakter olmalıdır."),
  akts: z.coerce
    .number({ invalid_type_error: "AKTS değeri sayı olmalıdır." })
    .min(1, "AKTS en az 1 olmalıdır.")
    .max(30, "AKTS en fazla 30 olabilir."),
  theoryHours: z.coerce
    .number({ invalid_type_error: "Teori saati sayı olmalıdır." })
    .min(0, "Teori saati negatif olamaz.")
    .max(20, "Teori saati en fazla 20 olabilir.")
    .optional(),
  practiceHours: z.coerce
    .number({ invalid_type_error: "Uygulama saati sayı olmalıdır." })
    .min(0, "Uygulama saati negatif olamaz.")
    .max(20, "Uygulama saati en fazla 20 olabilir.")
    .optional(),
});

export async function updateCourseAction(courseId: string, formData: FormData) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = updateCourseSchema.safeParse({
    name: formData.get("name"),
    akts: formData.get("akts"),
    theoryHours: formData.get("theoryHours") ?? undefined,
    practiceHours: formData.get("practiceHours") ?? undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Geçersiz ders bilgileri." };
  }

  const before = await db.course.findUnique({ where: { id: courseId } });
  if (!before) {
    return { error: "Ders bulunamadı." };
  }

  const updated = await db.course.update({
    where: { id: courseId },
    data: {
      name: parsed.data.name.trim(),
      akts: parsed.data.akts,
      ...(parsed.data.theoryHours !== undefined ? { theoryHours: parsed.data.theoryHours } : {}),
      ...(parsed.data.practiceHours !== undefined ? { practiceHours: parsed.data.practiceHours } : {}),
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "UPDATE_CATALOG_COURSE",
    entityType: "Course",
    entityId: courseId,
    before: {
      name: before.name,
      akts: before.akts,
      theoryHours: before.theoryHours,
      practiceHours: before.practiceHours,
    },
    after: {
      name: updated.name,
      akts: updated.akts,
      theoryHours: updated.theoryHours,
      practiceHours: updated.practiceHours,
    },
  });

  revalidatePath("/koordinator/protokoller");
  return { success: true };
}

const overrideSchema = z.object({
  courseId: z.string().min(1, "Ders seçiniz."),
  action: z.enum(["ADD", "REMOVE"], {
    errorMap: () => ({ message: "Geçerli bir intibak işlemi (Ekle/Çıkar) seçiniz." }),
  }),
  reason: z.string().min(3, "Gerekçe en az 3 karakter olmalıdır."),
  effectiveAt: z.string().optional(),
});

export async function addStudentCourseOverrideAction(
  enrollmentId: string,
  formData: FormData
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = overrideSchema.safeParse({
    courseId: formData.get("courseId"),
    action: formData.get("action"),
    reason: formData.get("reason"),
    effectiveAt: formData.get("effectiveAt") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Lütfen tüm alanları doldurunuz." };
  }

  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: { student: true },
  });
  if (!enrollment) {
    return { error: "Program kaydı bulunamadı." };
  }

  if (parsed.data.action === "REMOVE") {
    const completedAttempt = await db.courseAttempt.findFirst({
      where: {
        enrollmentId,
        courseId: parsed.data.courseId,
        status: { in: ["PASSED", "EXEMPT"] },
      },
    });
    if (completedAttempt) {
      return {
        error:
          "Daha önce geçilmiş veya muaf olunmuş bir ders müfredattan çıkarılamaz; geçmiş başarılar ve AKTS korunur.",
      };
    }
  }

  const effectiveDate = parsed.data.effectiveAt
    ? new Date(parsed.data.effectiveAt)
    : new Date();

  const override = await db.studentCourseOverride.create({
    data: {
      enrollmentId,
      courseId: parsed.data.courseId,
      action: parsed.data.action,
      reason: parsed.data.reason.trim(),
      effectiveAt: Number.isNaN(effectiveDate.getTime()) ? new Date() : effectiveDate,
      createdBy: actor.id,
    },
    include: { course: true },
  });

  await logAudit({
    actorId: actor.id,
    action: "STUDENT_COURSE_OVERRIDE",
    entityType: "StudentCourseOverride",
    entityId: override.id,
    after: {
      enrollmentId,
      courseCode: override.course.code,
      action: override.action,
      reason: override.reason,
      effectiveAt: override.effectiveAt.toISOString(),
    },
  });

  revalidatePath(`/koordinator/ogrenci/${enrollment.studentId}`);
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/ogrenci/ders-secimi");
  return { success: true };
}

