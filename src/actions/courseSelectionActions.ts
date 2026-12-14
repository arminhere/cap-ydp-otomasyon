"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole, getCurrentUser } from "@/lib/session";
import { generateForm01Docx } from "@/lib/docx";
import { logAudit } from "@/lib/audit";
import { formatSemester } from "@/lib/labels";

export async function submitCourseSelectionAction(
  enrollmentId: string,
  termId: string,
  selectedProtocolItemIds: string[],
  options?: {
    isDraft?: boolean;
    electiveCourseMap?: Record<string, string>;
  }
) {
  const user = await getCurrentUser();
  if (!user || user.role !== "STUDENT" || !user.studentId) {
    return { error: "Yetkisiz işlem: Yalnızca öğrenciler ders seçimi yapabilir." };
  }

  // Object-level check: Verify student owns this enrollment
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: { student: true },
  });

  if (!enrollment || enrollment.studentId !== user.studentId) {
    return { error: "Yetkisiz erişim: Başka bir öğrencinin kaydı üzerinde işlem yapamazsınız." };
  }

  const uniqueSelectedIds = Array.from(new Set(selectedProtocolItemIds));
  if (uniqueSelectedIds.length === 0) {
    return { error: "Lütfen en az bir ders seçiniz." };
  }

  // Fetch the selected protocol items
  const protocolItems = await db.protocolItem.findMany({
    where: {
      id: { in: uniqueSelectedIds },
      protocolId: enrollment.protocolId,
    },
    include: { course: true },
  });

  if (protocolItems.length !== uniqueSelectedIds.length) {
    return { error: "Seçilen bazı dersler protokolünüzde bulunamadı." };
  }

  const electiveCourseMap = options?.electiveCourseMap || {};
  const resolvedItems: Array<{ protocolItemId: string; courseId: string; akts: number }> = [];
  const chosenElectiveCourseIds: string[] = [];

  for (const item of protocolItems) {
    const resolvedCourseId = item.courseId || electiveCourseMap[item.id];
    if (!resolvedCourseId) {
      return {
        error: "Seçtiğiniz teknik seçmeli yuvası için katalogdan bir ders belirlemelisiniz.",
      };
    }
    if (!item.courseId) {
      chosenElectiveCourseIds.push(resolvedCourseId);
    }
    resolvedItems.push({
      protocolItemId: item.id,
      courseId: resolvedCourseId,
      akts: item.akts,
    });
  }

  // Prevent selecting the exact same course ID across multiple items
  const courseIdSet = new Set(resolvedItems.map((r) => r.courseId));
  if (courseIdSet.size !== resolvedItems.length) {
    return { error: "Aynı katalog dersi birden fazla seçmeli yuva veya zorunlu ders olarak seçilemez." };
  }

  // Verify chosen elective courses exist and are active in catalog
  if (chosenElectiveCourseIds.length > 0) {
    const validCatalogCourses = await db.course.findMany({
      where: {
        id: { in: chosenElectiveCourseIds },
        isActive: true,
      },
      select: { id: true },
    });
    if (validCatalogCourses.length !== new Set(chosenElectiveCourseIds).size) {
      return { error: "Seçilen seçmeli derslerden biri aktif ders kataloğunda bulunamadı." };
    }
  }

  const isDraft = Boolean(options?.isDraft);
  const nextStatus = isDraft ? "DRAFT" : "SUBMITTED";
  const totalAkts = resolvedItems.reduce((sum, item) => sum + item.akts, 0);

  const existing = await db.courseSelectionRequest.findUnique({
    where: {
      enrollmentId_termId: { enrollmentId, termId },
    },
  });

  if (existing && existing.status === "APPROVED") {
    return { error: "Onaylanmış bir ders seçimi değiştirilemez veya yeniden gönderilemez." };
  }

  // Upsert the course selection request
  const request = await db.$transaction(async (tx) => {
    if (existing) {
      await tx.courseSelectionItem.deleteMany({
        where: { requestId: existing.id },
      });
    }

    const req = await tx.courseSelectionRequest.upsert({
      where: {
        enrollmentId_termId: { enrollmentId, termId },
      },
      update: {
        status: nextStatus,
        totalAkts,
        submittedAt: isDraft ? null : new Date(),
        decisionNote: isDraft ? existing?.decisionNote ?? null : null,
      },
      create: {
        enrollmentId,
        termId,
        status: nextStatus,
        totalAkts,
        submittedAt: isDraft ? null : new Date(),
      },
    });

    for (const item of resolvedItems) {
      await tx.courseSelectionItem.create({
        data: {
          requestId: req.id,
          protocolItemId: item.protocolItemId,
          courseId: item.courseId,
        },
      });
    }

    return req;
  });

  await logAudit({
    actorId: user.id,
    action: isDraft ? "SAVE_COURSE_SELECTION_DRAFT" : "SUBMIT_COURSE_SELECTION",
    entityType: "CourseSelectionRequest",
    entityId: request.id,
    after: { status: nextStatus, totalAkts, courseCount: resolvedItems.length },
  });

  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/koordinator/onaylar");
  revalidatePath("/koordinator");
  return { success: true, status: nextStatus };
}

export async function approveCourseSelectionAction(requestId: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const request = await db.courseSelectionRequest.findUnique({
    where: { id: requestId },
    include: {
      enrollment: {
        include: {
          program: true,
          student: { include: { homeDepartment: true } },
          protocol: true,
        },
      },
      term: true,
      items: {
        include: { course: true },
      },
    },
  });

  if (!request) {
    throw new Error("Ders seçim talebi bulunamadı.");
  }

  const student = request.enrollment.student;
  const coursesForDoc = request.items.map((i) => ({
    code: i.course.code,
    akts: i.course.akts,
    name: i.course.name,
  }));

  const isYdp = request.enrollment.program.type === "YANDAL";
  const semLabel = formatSemester(request.term.semester);

  // Generate FORM01 (ÇAP) or Yan Dal Ders Kayıt Formu (YDP) (.docx)
  const docxBuffer = await generateForm01Docx({
    programType: isYdp ? "YANDAL" : "CAP",
    programStudentNo: student.programStudentNo,
    studentName: `${student.firstName} ${student.lastName}`,
    homeFaculty: student.homeDepartment.faculty,
    homeDepartment: student.homeDepartment.name,
    academicYear: request.term.academicYear,
    semester: request.term.semester as "GUZ" | "BAHAR",
    dateStr: new Date().toLocaleDateString("tr-TR"),
    courses: coursesForDoc,
  });

  await db.$transaction(async (tx) => {
    // 1. Save generated document in DB
    const doc = await tx.document.create({
      data: {
        studentId: student.id,
        enrollmentId: request.enrollmentId,
        termId: request.termId,
        documentType: "COURSE_FORM_SIGNED",
        label: isYdp
          ? `Yan Dal Ders Kayıt Formu - ${request.term.academicYear} ${semLabel}`
          : `FORM01 - ${request.term.academicYear} ${semLabel}`,
        originalName: isYdp
          ? `YDP_DersKayit_${student.programStudentNo}_${request.term.academicYear}.docx`
          : `FORM01_${student.programStudentNo}_${request.term.academicYear}.docx`,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: docxBuffer.length,
        sha256: "generated_sha256",
        contentBytes: docxBuffer,
        isGenerated: true,
        approvalStatus: "APPROVED",
        uploadedBy: actor.id,
      },
    });

    // 2. Update request
    await tx.courseSelectionRequest.update({
      where: { id: requestId },
      data: {
        status: "APPROVED",
        decidedBy: actor.id,
        decidedAt: new Date(),
        formDocumentId: doc.id,
      },
    });

    // 3. Register active course attempts for the term
    for (const item of request.items) {
      await tx.courseAttempt.create({
        data: {
          enrollmentId: request.enrollmentId,
          protocolItemId: item.protocolItemId,
          courseId: item.courseId,
          termId: request.termId,
          status: "ENROLLED",
        },
      });
    }
  });

  await logAudit({
    actorId: actor.id,
    action: "APPROVE_COURSE_SELECTION",
    entityType: "CourseSelectionRequest",
    entityId: requestId,
    after: { status: "APPROVED", decidedBy: actor.id },
  });

  revalidatePath("/koordinator/onaylar");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/koordinator");
  return { success: true };
}

export async function rejectCourseSelectionAction(requestId: string, reasonNote: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  if (!reasonNote || reasonNote.trim().length === 0) {
    return { error: "Lütfen bir ret gerekçesi giriniz." };
  }

  await db.courseSelectionRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      decidedBy: actor.id,
      decidedAt: new Date(),
      decisionNote: reasonNote.trim(),
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "REJECT_COURSE_SELECTION",
    entityType: "CourseSelectionRequest",
    entityId: requestId,
    after: { status: "REJECTED", decisionNote: reasonNote },
  });

  revalidatePath("/koordinator/onaylar");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/koordinator");
  return { success: true };
}

export async function cancelApprovedSelectionAction(requestId: string, reasonNote: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  if (!reasonNote || reasonNote.trim().length < 5) {
    return { error: "Onaylanmış ders seçimi iptali için en az 5 karakterlik gerekçe belirtilmelidir." };
  }

  const request = await db.courseSelectionRequest.findUnique({
    where: { id: requestId },
    include: { enrollment: true },
  });

  if (!request) {
    return { error: "Ders seçim kaydı bulunamadı." };
  }

  if (request.status !== "APPROVED") {
    return { error: "Yalnızca onaylanmış ders seçimleri gerekçeli olarak iptal edilebilir." };
  }

  const trimmedReason = reasonNote.trim();

  await db.$transaction(async (tx) => {
    await tx.courseSelectionRequest.update({
      where: { id: requestId },
      data: {
        status: "CANCELLED",
        decisionNote: trimmedReason,
        decidedBy: actor.id,
        decidedAt: new Date(),
      },
    });

    // Soft-delete only: mark active enrolled attempts from this term as WITHDRAWN
    await tx.courseAttempt.updateMany({
      where: {
        enrollmentId: request.enrollmentId,
        termId: request.termId,
        status: "ENROLLED",
      },
      data: {
        status: "WITHDRAWN",
      },
    });
  });

  await logAudit({
    actorId: actor.id,
    action: "CANCEL_APPROVED_COURSE_SELECTION",
    entityType: "CourseSelectionRequest",
    entityId: requestId,
    before: { status: "APPROVED" },
    after: { status: "CANCELLED", decisionNote: trimmedReason },
  });

  revalidatePath("/koordinator/onaylar");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath(`/koordinator/ogrenci/${request.enrollment.studentId}`);
  revalidatePath("/koordinator");
  return { success: true };
}
