"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole, getCurrentUser } from "@/lib/session";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { generateStrongTempPassword } from "@/lib/security";
import { parseStudentsCsv } from "@/lib/csv";

const createStudentSchema = z.object({
  firstName: z.string().min(2, "Ad en az 2 karakter olmalıdır."),
  lastName: z.string().min(2, "Soyad en az 2 karakter olmalıdır."),
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
  mainStudentNo: z.string().min(5, "Ana dal öğrenci no zorunludur."),
  programStudentNo: z.string().min(5, "Program öğrenci no zorunludur."),
  homeDepartmentId: z.string().min(1, "Ana dal bölümü seçiniz."),
  programId: z.string().min(1, "Program seçiniz."),
  protocolId: z.string().min(1, "Protokol seçiniz."),
  advisorName: z.string().min(2, "Danışman adı zorunludur."),
  admissionSemester: z.coerce
    .number({ invalid_type_error: "Kabul yarıyılı sayı olmalıdır." })
    .min(1, "Kabul yarıyılı en az 1 olmalıdır.")
    .max(8, "Kabul yarıyılı en fazla 8 olabilir."),
  admissionGano: z.coerce
    .number({ invalid_type_error: "Kabul GANO sayı olmalıdır." })
    .min(0, "Kabul GANO en az 0.00 olmalıdır.")
    .max(4, "Kabul GANO en fazla 4.00 olabilir."),
  admissionType: z.enum(["ASIL", "YEDEK"], {
    errorMap: () => ({ message: "Kabul türü ASİL veya YEDEK olmalıdır." }),
  }),
});

export async function createStudentAction(formData: FormData) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsed = createStudentSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    email: formData.get("email"),
    mainStudentNo: formData.get("mainStudentNo"),
    programStudentNo: formData.get("programStudentNo"),
    homeDepartmentId: formData.get("homeDepartmentId"),
    programId: formData.get("programId"),
    protocolId: formData.get("protocolId"),
    advisorName: formData.get("advisorName"),
    admissionSemester: formData.get("admissionSemester"),
    admissionGano: formData.get("admissionGano"),
    admissionType: formData.get("admissionType"),
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message || "Lütfen tüm alanları doğru doldurunuz." };
  }

  const data = parsed.data;
  const cleanEmail = data.email.trim().toLowerCase();

  // Verify selected protocol belongs to selected program
  const protocol = await db.protocol.findUnique({
    where: { id: data.protocolId },
    select: { id: true, programId: true },
  });
  if (!protocol || protocol.programId !== data.programId) {
    return { error: "Seçilen intibak protokolü seçili programa (ÇAP/YDP) ait değildir." };
  }

  // Check unique constraints
  const existingUser = await db.user.findUnique({ where: { email: cleanEmail } });
  if (existingUser) {
    return { error: "Bu e-posta adresine sahip bir kullanıcı zaten mevcut." };
  }

  const existingMainNo = await db.student.findUnique({ where: { mainStudentNo: data.mainStudentNo } });
  if (existingMainNo) {
    return { error: "Bu Ana Dal Öğrenci Numarası sistemde zaten kayıtlı." };
  }

  const existingProgNo = await db.student.findUnique({ where: { programStudentNo: data.programStudentNo } });
  if (existingProgNo) {
    return { error: "Bu ÇAP/Yan Dal Öğrenci Numarası sistemde zaten kayıtlı." };
  }

  const tempPassword = generateStrongTempPassword();
  const defaultPassword = await hashPassword(tempPassword);

  const newStudent = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: cleanEmail,
        passwordHash: defaultPassword,
        role: "STUDENT",
        status: "ACTIVE",
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        firstName: data.firstName,
        lastName: data.lastName,
        mainStudentNo: data.mainStudentNo,
        programStudentNo: data.programStudentNo,
        homeDepartmentId: data.homeDepartmentId,
        advisorName: data.advisorName,
        admissionSemester: data.admissionSemester,
        admissionGano: data.admissionGano,
        admissionType: data.admissionType,
      },
    });

    await tx.programEnrollment.create({
      data: {
        studentId: student.id,
        programId: data.programId,
        protocolId: data.protocolId,
        status: "ACTIVE",
      },
    });

    return student;
  });

  await logAudit({
    actorId: actor.id,
    action: "CREATE_STUDENT",
    entityType: "Student",
    entityId: newStudent.id,
    after: { ...data, studentId: newStudent.id },
  });

  revalidatePath("/koordinator/ogrenciler");
  return { success: true, tempPassword };
}

const updateProfileSchema = z.object({
  phone: z.string().min(10, "Geçerli bir telefon numarası giriniz."),
  secondaryEmail: z.string().email("Geçerli bir ikinci e-posta giriniz."),
});

export async function updateStudentProfileAction(
  prevState: any,
  formData: FormData
) {
  const user = await getCurrentUser();
  if (!user || user.role !== "STUDENT" || !user.studentId) {
    return { error: "Yetkisiz işlem: Yalnızca öğrenciler kendi profillerini güncelleyebilir." };
  }

  const parsed = updateProfileSchema.safeParse({
    phone: formData.get("phone"),
    secondaryEmail: formData.get("secondaryEmail"),
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message };
  }

  const before = await db.student.findUnique({ where: { id: user.studentId } });

  await db.student.update({
    where: { id: user.studentId },
    data: {
      phone: parsed.data.phone,
      secondaryEmail: parsed.data.secondaryEmail,
    },
  });

  await logAudit({
    actorId: user.id,
    action: "UPDATE_PROFILE",
    entityType: "Student",
    entityId: user.studentId,
    before: { phone: before?.phone, secondaryEmail: before?.secondaryEmail },
    after: parsed.data,
  });

  revalidatePath("/ogrenci/ders-secimi");
  return { success: true };
}

export async function updateCoordinatorNoteAction(studentId: string, note: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const before = await db.student.findUnique({
    where: { id: studentId },
    select: { coordinatorNote: true },
  });

  await db.student.update({
    where: { id: studentId },
    data: { coordinatorNote: note.trim() },
  });

  await logAudit({
    actorId: actor.id,
    action: "UPDATE_COORDINATOR_NOTE",
    entityType: "Student",
    entityId: studentId,
    before: { coordinatorNote: before?.coordinatorNote },
    after: { coordinatorNote: note.trim() },
  });

  revalidatePath(`/koordinator/ogrenci/${studentId}`);
  return { success: true };
}

const adminStatusSchema = z.enum([
  "ACTIVE",
  "FROZEN",
  "REMOVAL_PENDING",
  "REMOVED",
  "COMPLETED",
  "WITHDRAWN",
]);

export async function toggleAnaDalGraduatedAction(
  enrollmentId: string,
  graduated: boolean
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, studentId: true, anaDalGraduated: true },
  });
  if (!enrollment) {
    return { error: "Kayıt bulunamadı." };
  }

  await db.programEnrollment.update({
    where: { id: enrollmentId },
    data: { anaDalGraduated: graduated },
  });

  await logAudit({
    actorId: actor.id,
    action: "UPDATE_ANA_DAL_GRADUATION",
    entityType: "ProgramEnrollment",
    entityId: enrollmentId,
    before: { anaDalGraduated: enrollment.anaDalGraduated },
    after: { anaDalGraduated: graduated },
  });

  revalidatePath(`/koordinator/ogrenci/${enrollment.studentId}`);
  return { success: true };
}

export async function executeAdminDecisionAction(
  enrollmentId: string,
  newStatus: string,
  reasonNote: string
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const parsedStatus = adminStatusSchema.safeParse(newStatus);
  if (!parsedStatus.success) {
    return { error: "Geçersiz kayıt durumu seçildi." };
  }

  if (!reasonNote || reasonNote.trim().length === 0) {
    return { error: "İdari karar için gerekçe ve dayanak kararı belirtilmesi zorunludur." };
  }

  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      student: { include: { user: true } },
      program: true,
    },
  });

  if (!enrollment) {
    return { error: "Kayıt bulunamadı." };
  }

  if (parsedStatus.data === "COMPLETED" && !enrollment.anaDalGraduated) {
    return {
      error:
        "Yönerge Kuralı (ÇAP m.8(1)(ç) / YDP m.7(8)): Öğrencinin ana dal programından mezuniyeti onaylanmadan ÇAP diploması veya Yan Dal sertifikası kararı verilemez.",
    };
  }

  const beforeStatus = enrollment.status;
  const beforeUserStatus = enrollment.student.user.status;
  const shouldReactivateUser =
    (parsedStatus.data === "ACTIVE" || parsedStatus.data === "FROZEN") &&
    beforeUserStatus === "DISABLED";

  await db.$transaction(async (tx) => {
    await tx.programEnrollment.update({
      where: { id: enrollmentId },
      data: {
        status: parsedStatus.data,
        statusReason: reasonNote.trim(),
      },
    });

    if (shouldReactivateUser) {
      await tx.user.update({
        where: { id: enrollment.student.userId },
        data: { status: "ACTIVE" },
      });
    }
  });

  await logAudit({
    actorId: actor.id,
    action: "EXECUTE_ADMIN_DECISION",
    entityType: "ProgramEnrollment",
    entityId: enrollmentId,
    before: {
      status: beforeStatus,
      statusReason: enrollment.statusReason,
      userStatus: beforeUserStatus,
    },
    after: {
      status: parsedStatus.data,
      statusReason: reasonNote.trim(),
      userStatus: shouldReactivateUser ? "ACTIVE" : beforeUserStatus,
    },
  });

  revalidatePath(`/koordinator/ogrenci/${enrollment.studentId}`);
  revalidatePath("/koordinator/ogrenciler");
  revalidatePath("/koordinator");
  revalidatePath("/bolum-baskani/genel-bakis");
  revalidatePath("/bolum-baskani/ogrenciler");
  return { success: true };
}

export async function deleteStudentAction(studentId: string, reason?: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const student = await db.student.findUnique({
    where: { id: studentId },
    include: {
      user: true,
      enrollments: true,
    },
  });

  if (!student) {
    return { error: "Öğrenci bulunamadı." };
  }

  const archivalReason =
    reason?.trim() || "Koordinatör tarafından arşive kaldırıldı";
  const previousStatuses = student.enrollments.map((e) => ({
    id: e.id,
    status: e.status,
  }));

  await db.$transaction(async (tx) => {
    // Soft-delete only: disable user login, invalidate active tokens, and mark enrollments as REMOVED
    await tx.user.update({
      where: { id: student.userId },
      data: {
        status: "DISABLED",
        tokenVersion: { increment: 1 },
      },
    });

    await tx.programEnrollment.updateMany({
      where: { studentId: student.id },
      data: {
        status: "REMOVED",
        statusReason: archivalReason,
      },
    });
  });

  // Append-only audit log recording archival (nothing is physically deleted)
  await logAudit({
    actorId: actor.id,
    action: "ARCHIVE_STUDENT",
    entityType: "Student",
    entityId: studentId,
    before: {
      userStatus: student.user.status,
      enrollments: previousStatuses,
    },
    after: {
      userStatus: "DISABLED",
      enrollmentStatus: "REMOVED",
      statusReason: archivalReason,
    },
  });

  revalidatePath(`/koordinator/ogrenci/${studentId}`);
  revalidatePath("/koordinator/ogrenciler");
  revalidatePath("/koordinator");
  revalidatePath("/bolum-baskani/ogrenciler");
  revalidatePath("/bolum-baskani/genel-bakis");

  return { success: true };
}

export async function importStudentsCsvAction(formData: FormData) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const csvFile = formData.get("csvFile") as File | null;
  const homeDepartmentId = (formData.get("homeDepartmentId") as string | null) || "";
  const programId = (formData.get("programId") as string | null) || "";
  const protocolId = (formData.get("protocolId") as string | null) || "";

  if (!homeDepartmentId || !programId || !protocolId) {
    return { error: "Ana dal bölümü, program ve protokol seçimi zorunludur." };
  }

  const protocol = await db.protocol.findUnique({
    where: { id: protocolId },
    select: { id: true, programId: true },
  });
  if (!protocol || protocol.programId !== programId) {
    return { error: "Seçilen intibak protokolü seçili programa (ÇAP/YDP) ait değildir." };
  }

  if (!csvFile || csvFile.size === 0) {
    return { error: "Lütfen yüklenecek bir CSV dosyası seçiniz." };
  }

  if (csvFile.size > 2 * 1024 * 1024) {
    return { error: "CSV dosyası 2MB sınırını aşamaz." };
  }

  const text = await csvFile.text();
  const { validRows, errors } = parseStudentsCsv(text);

  let importedCount = 0;
  let skippedCount = 0;
  const rowErrors = [...errors];
  const createdStudentIds: string[] = [];
  const createdCredentials: Array<{
    name: string;
    email: string;
    programStudentNo: string;
    tempPassword: string;
  }> = [];

  for (const row of validRows) {
    const cleanEmail = row.email.trim().toLowerCase();
    const existing = await db.user.findUnique({ where: { email: cleanEmail } });
    const existingNo = await db.student.findFirst({
      where: {
        OR: [
          { mainStudentNo: row.mainStudentNo },
          { programStudentNo: row.programStudentNo },
        ],
      },
    });

    if (existing || existingNo) {
      skippedCount++;
      rowErrors.push(`Atlandı (${cleanEmail} / ${row.programStudentNo}): Sistemde zaten kayıtlı.`);
      continue;
    }

    const tempPassword = generateStrongTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    const createdStudent = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: cleanEmail,
          passwordHash,
          role: "STUDENT",
          status: "ACTIVE",
        },
      });

      const student = await tx.student.create({
        data: {
          userId: user.id,
          firstName: row.firstName.trim(),
          lastName: row.lastName.trim(),
          mainStudentNo: row.mainStudentNo.trim(),
          programStudentNo: row.programStudentNo.trim(),
          homeDepartmentId,
          advisorName: row.advisorName.trim(),
          admissionSemester: row.admissionSemester,
          admissionGano: row.admissionGano,
          admissionType: row.admissionType,
        },
      });

      await tx.programEnrollment.create({
        data: {
          studentId: student.id,
          programId,
          protocolId,
          status: "ACTIVE",
        },
      });

      return student;
    });

    createdStudentIds.push(createdStudent.id);

    createdCredentials.push({
      name: `${row.firstName.trim()} ${row.lastName.trim()}`,
      email: cleanEmail,
      programStudentNo: row.programStudentNo.trim(),
      tempPassword,
    });
    importedCount++;
  }

  await logAudit({
    actorId: actor.id,
    action: "BULK_IMPORT_STUDENTS",
    entityType: "Student",
    entityId: actor.id,
    after: {
      importedCount,
      skippedCount,
      errorCount: rowErrors.length,
      homeDepartmentId,
      programId,
      protocolId,
      createdStudentIds,
    },
  });

  revalidatePath("/koordinator/ogrenciler");
  revalidatePath("/koordinator");
  return {
    success: true,
    importedCount,
    skippedCount,
    errors: rowErrors,
    createdCredentials,
  };
}
