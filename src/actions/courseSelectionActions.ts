"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole, getCurrentUser } from "@/lib/session";
import { generateForm01Docx } from "@/lib/docx";
import { logAudit } from "@/lib/audit";
import { formatSemester } from "@/lib/labels";
import { computeAndSyncEmptyTermStreak } from "@/lib/rules";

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
    include: {
      student: true,
      attempts: {
        where: { status: { in: ["PASSED", "EXEMPT"] } },
        select: { courseId: true, protocolItemId: true },
      },
      courseOverrides: {
        include: { course: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!enrollment || enrollment.studentId !== user.studentId) {
    return { error: "Yetkisiz erişim: Başka bir öğrencinin kaydı üzerinde işlem yapamazsınız." };
  }

  if (enrollment.status !== "ACTIVE") {
    return {
      error: "Yalnızca aktif program kaydına sahip öğrenciler dönemlik ders seçimi yapabilir.",
    };
  }

  // Verify term is active and within registration window
  const term = await db.academicTerm.findUnique({ where: { id: termId } });
  if (!term || !term.isCurrent) {
    return { error: "Seçilen akademik dönem aktif değildir." };
  }
  const now = new Date();
  if (now < term.selectionOpenAt || now > term.selectionCloseAt) {
    return {
      error: `Ders seçimi penceresi (${new Date(term.selectionOpenAt).toLocaleDateString("tr-TR")} – ${new Date(term.selectionCloseAt).toLocaleDateString("tr-TR")}) dışındasınız.`,
    };
  }

  const uniqueSelectedIds = Array.from(new Set(selectedProtocolItemIds));
  if (uniqueSelectedIds.length === 0) {
    return { error: "Lütfen en az bir ders seçiniz." };
  }

  // Latest overrides per course
  const latestOverrideByCourse = new Map<
    string,
    { action: string; course: { id: string; code: string; akts: number; isActive: boolean } }
  >();
  for (const ov of enrollment.courseOverrides) {
    latestOverrideByCourse.set(ov.courseId, {
      action: ov.action,
      course: ov.course,
    });
  }

  const completedCourseIds = new Set(enrollment.attempts.map((a) => a.courseId));
  const completedProtocolItemIds = new Set(
    enrollment.attempts
      .map((a) => a.protocolItemId)
      .filter((id): id is string => Boolean(id))
  );

  const overrideSelectedCourseIds = uniqueSelectedIds
    .filter((id) => id.startsWith("override-"))
    .map((id) => id.slice("override-".length));
  const protocolSelectedIds = uniqueSelectedIds.filter(
    (id) => !id.startsWith("override-")
  );

  // Fetch the selected protocol items
  const protocolItems = protocolSelectedIds.length
    ? await db.protocolItem.findMany({
        where: {
          id: { in: protocolSelectedIds },
          protocolId: enrollment.protocolId,
        },
        include: { course: true },
      })
    : [];

  if (protocolItems.length !== protocolSelectedIds.length) {
    return { error: "Seçilen bazı dersler protokolünüzde bulunamadı." };
  }

  const electiveCourseMap = options?.electiveCourseMap || {};
  const resolvedItems: Array<{
    protocolItemId: string | null;
    courseId: string;
    courseCode: string | null;
    akts: number;
  }> = [];
  const chosenElectiveCourseIds: string[] = [];

  for (const item of protocolItems) {
    const resolvedCourseId = item.courseId || electiveCourseMap[item.id];
    if (!resolvedCourseId) {
      return {
        error: "Seçtiğiniz teknik seçmeli yuvası için katalogdan bir ders belirlemelisiniz.",
      };
    }
    if (item.course && latestOverrideByCourse.get(item.course.id)?.action === "REMOVE") {
      return { error: "Koordinatör tarafından müfredatınızdan çıkarılan ders seçilemez." };
    }
    if (completedProtocolItemIds.has(item.id)) {
      return { error: "Daha önce tamamlanan veya muaf olunan bir seçmeli ders yuvası tekrar seçilemez." };
    }
    if (completedCourseIds.has(resolvedCourseId)) {
      return { error: "Daha önce geçilen veya muaf olunan bir ders tekrar seçilemez." };
    }
    if (!item.courseId) {
      chosenElectiveCourseIds.push(resolvedCourseId);
    }
    resolvedItems.push({
      protocolItemId: item.id,
      courseId: resolvedCourseId,
      courseCode: item.course?.code || null,
      akts: item.akts,
    });
  }

  for (const ovCourseId of overrideSelectedCourseIds) {
    const ov = latestOverrideByCourse.get(ovCourseId);
    if (!ov || ov.action !== "ADD") {
      return { error: "Seçilen ek ders koordinatör intibak listenizde bulunamadı." };
    }
    if (completedCourseIds.has(ovCourseId)) {
      return { error: "Daha önce geçilen veya muaf olunan bir ders tekrar seçilemez." };
    }
    resolvedItems.push({
      protocolItemId: null,
      courseId: ovCourseId,
      courseCode: ov.course.code,
      akts: ov.course.akts,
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
      select: { id: true, code: true },
    });
    if (validCatalogCourses.length !== new Set(chosenElectiveCourseIds).size) {
      return { error: "Seçilen seçmeli derslerden biri aktif ders kataloğunda bulunamadı." };
    }
    const catalogCodeById = new Map(validCatalogCourses.map((c) => [c.id, c.code]));
    for (const item of resolvedItems) {
      if (!item.courseCode) {
        item.courseCode = catalogCodeById.get(item.courseId) || item.courseId;
      }
    }
  }

  const isDraft = Boolean(options?.isDraft);
  const nextStatus = isDraft ? "DRAFT" : "SUBMITTED";
  const totalAkts = resolvedItems.reduce((sum, item) => sum + item.akts, 0);

  // Inspect latest request for this enrollment & term
  const latestRequest = await db.courseSelectionRequest.findFirst({
    where: { enrollmentId, termId },
    orderBy: { createdAt: "desc" },
    include: {
      items: {
        include: {
          course: { select: { code: true } },
        },
      },
    },
  });

  if (latestRequest && latestRequest.status === "APPROVED") {
    return { error: "Onaylanmış bir ders seçimi değiştirilemez veya yeniden gönderilemez." };
  }

  // Soft-delete / immutability rule: Never physically delete CourseSelectionItem rows;
  // retire any prior DRAFT/SUBMITTED revision as CANCELLED and create a new revision row.
  const canSupersedeInFlight =
    latestRequest &&
    (latestRequest.status === "DRAFT" || latestRequest.status === "SUBMITTED");

  const request = await db.$transaction(async (tx) => {
    if (canSupersedeInFlight && latestRequest) {
      await tx.courseSelectionRequest.update({
        where: { id: latestRequest.id },
        data: {
          status: "CANCELLED",
          decisionNote: "Öğrenci tarafından yeni ders seçimi revizyonu ile güncellendi.",
        },
      });
    }

    const req = await tx.courseSelectionRequest.create({
      data: {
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
    before: latestRequest
      ? {
          previousRequestId: latestRequest.id,
          status: latestRequest.status,
          totalAkts: latestRequest.totalAkts,
          courses: latestRequest.items.map((i) => i.course.code),
        }
      : null,
    after: {
      status: nextStatus,
      totalAkts,
      courseCount: resolvedItems.length,
      courses: resolvedItems.map((r) => r.courseCode || r.courseId),
    },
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
    return { error: "Ders seçim talebi bulunamadı." };
  }

  if (request.status !== "SUBMITTED") {
    return { error: "Yalnızca onay bekleyen ders seçimleri onaylanabilir." };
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
    targetDepartment: "Bilgisayar Mühendisliği",
    academicYear: request.term.academicYear,
    semester: request.term.semester as "GUZ" | "BAHAR",
    dateStr: new Date().toLocaleDateString("tr-TR"),
    courses: coursesForDoc,
  });

  const realSha256 = crypto.createHash("sha256").update(docxBuffer).digest("hex");

  const generatedDocId = await db.$transaction(async (tx) => {
    // 1. Save generated document in DB with real SHA-256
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
        sha256: realSha256,
        contentBytes: docxBuffer,
        isGenerated: true,
        approvalStatus: "APPROVED",
        uploadedBy: actor.id,
      },
    });

    // 2. Update request (guarded inside tx on SUBMITTED)
    const updatedReq = await tx.courseSelectionRequest.updateMany({
      where: { id: requestId, status: "SUBMITTED" },
      data: {
        status: "APPROVED",
        decidedBy: actor.id,
        decidedAt: new Date(),
        formDocumentId: doc.id,
      },
    });
    if (updatedReq.count === 0) {
      throw new Error("Talep durumu değiştiği için onaylanamadı.");
    }

    // 3. Reset emptyTermStreak since student enrolled in this term
    await tx.programEnrollment.update({
      where: { id: request.enrollmentId },
      data: { emptyTermStreak: 0 },
    });

    // 4. Register active course attempts for the term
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

    return doc.id;
  });

  await logAudit({
    actorId: actor.id,
    action: "APPROVE_COURSE_SELECTION",
    entityType: "CourseSelectionRequest",
    entityId: requestId,
    before: { status: request.status },
    after: {
      status: "APPROVED",
      decidedBy: actor.id,
      docId: generatedDocId,
      sha256: realSha256,
    },
  });

  revalidatePath("/koordinator/onaylar");
  revalidatePath("/ogrenci/ders-secimi");
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/koordinator");
  return { success: true };
}

export async function rejectCourseSelectionAction(requestId: string, reasonNote: string) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  if (!reasonNote || reasonNote.trim().length < 3) {
    return { error: "Lütfen en az 3 karakterlik bir ret gerekçesi giriniz." };
  }

  const existing = await db.courseSelectionRequest.findUnique({ where: { id: requestId } });
  if (!existing) {
    return { error: "Ders seçim talebi bulunamadı." };
  }
  if (existing.status !== "SUBMITTED") {
    return { error: "Yalnızca onay bekleyen ders seçimleri reddedilebilir." };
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
    before: { status: existing.status },
    after: { status: "REJECTED", decisionNote: reasonNote.trim() },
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

  await computeAndSyncEmptyTermStreak(request.enrollmentId);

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
