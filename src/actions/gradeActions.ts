"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { createRuleEvaluationSnapshot, getProgramRules } from "@/lib/rules";

export async function recordGradeAction(
  attemptId: string,
  letterGrade: string,
  numericGrade?: number
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const attempt = await db.courseAttempt.findUnique({
    where: { id: attemptId },
    include: {
      enrollment: {
        include: {
          student: {
            include: {
              documents: {
                where: { documentType: "TRANSCRIPT", approvalStatus: "APPROVED" },
              },
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    return { error: "Ders deneme kaydı bulunamadı." };
  }

  // Critical Regulation Rule: Department transcript must be uploaded and approved
  const approvedTranscripts = attempt.enrollment.student.documents;
  if (approvedTranscripts.length === 0) {
    return {
      error:
        "Yönerge Kuralı: Dönem notlarını onaylamadan önce öğrencinin bölümümüzden aldığı derslerin ÇAP/YDP transkript belgesinin sisteme yüklenmiş ve onaylanmış olması zorunludur.",
    };
  }

  const cleanGrade = letterGrade.trim().toUpperCase();
  const passingGrades = ["AA", "BA", "BB", "CB", "CC"];
  const isPassed = passingGrades.includes(cleanGrade);
  const status = isPassed ? "PASSED" : "FAILED";

  await db.courseAttempt.update({
    where: { id: attemptId },
    data: {
      letterGrade: cleanGrade,
      numericGrade: numericGrade || null,
      status,
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "VERIFY_COURSE_GRADE",
    entityType: "CourseAttempt",
    entityId: attemptId,
    before: { letterGrade: attempt.letterGrade, status: attempt.status },
    after: { letterGrade: cleanGrade, status, verifiedBy: actor.id },
  });

  revalidatePath(`/koordinator/ogrenci/${attempt.enrollment.studentId}`);
  revalidatePath("/ogrenci/ilerleme");
  return { success: true };
}

export async function recordTermGanoAction(
  enrollmentId: string,
  termId: string,
  mainGano: number,
  programGano?: number,
  sourceNote?: string
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  if (!Number.isFinite(mainGano) || mainGano < 0 || mainGano > 4) {
    return { error: "Ana dal GANO 0.00 ile 4.00 arasında geçerli bir değer olmalıdır." };
  }

  if (
    programGano !== undefined &&
    programGano !== null &&
    (!Number.isFinite(programGano) || programGano < 0 || programGano > 4)
  ) {
    return { error: "ÇAP/YDP GANO 0.00 ile 4.00 arasında geçerli bir değer olmalıdır." };
  }

  if (!termId) {
    return { error: "Lütfen akademik dönem seçiniz." };
  }

  const normalizedProgGano =
    programGano !== undefined && programGano !== null ? programGano : null;

  const termStatus = await db.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId, termId },
    },
    update: {
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: sourceNote?.trim() || "Öğrenci işleri onaylı resmi transkript belgesi",
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
    create: {
      enrollmentId,
      termId,
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: sourceNote?.trim() || "Öğrenci işleri onaylı resmi transkript belgesi",
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
  });

  // Track cumulative prior ÇAP GANO breaches idempotently (m.9(e))
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      program: true,
      termStatuses: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (enrollment?.program.type === "CAP") {
    const capRules = await getProgramRules("CAP");
    const warningThreshold = capRules.DISMISSAL_GANO_WARNING ?? 2.5;
    const dismissalThreshold = capRules.GRADUATION_MIN_GANO ?? 2.72;

    let priorBreaches = 0;
    for (const ts of enrollment.termStatuses.slice(0, -1)) {
      if (ts.mainGano === null || ts.mainGano === undefined) continue;
      if (priorBreaches === 0 && ts.mainGano < warningThreshold) {
        priorBreaches = 1;
      } else if (priorBreaches > 0 && ts.mainGano < dismissalThreshold) {
        priorBreaches += 1;
      }
    }

    await db.programEnrollment.update({
      where: { id: enrollmentId },
      data: { mainGanoBreaches: priorBreaches },
    });
  }

  await logAudit({
    actorId: actor.id,
    action: "RECORD_TERM_GANO",
    entityType: "TermAcademicStatus",
    entityId: termStatus.id,
    after: {
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: sourceNote?.trim() || "Öğrenci işleri onaylı resmi transkript belgesi",
      verifiedBy: actor.id,
    },
  });

  const snapResult = await createRuleEvaluationSnapshot(enrollmentId, termId, actor.id);
  if (snapResult?.studentId) {
    revalidatePath(`/koordinator/ogrenci/${snapResult.studentId}`);
  }
  revalidatePath("/koordinator");
  revalidatePath("/bolum-baskani/genel-bakis");
  revalidatePath("/bolum-baskani/ogrenciler");

  return { success: true };
}

export async function recordTermGanoFormAction(
  enrollmentId: string,
  formData: FormData
) {
  const termId = ((formData.get("termId") as string | null) || "").trim();
  const rawMain = ((formData.get("mainGano") as string | null) || "").trim();
  const rawProg = ((formData.get("programGano") as string | null) || "").trim();
  const sourceNote = ((formData.get("sourceNote") as string | null) || "").trim();

  const mainGano = Number.parseFloat(rawMain);
  const programGano = rawProg.length > 0 ? Number.parseFloat(rawProg) : undefined;

  return recordTermGanoAction(enrollmentId, termId, mainGano, programGano, sourceNote);
}

export async function recordRetroactiveAttemptAction(
  enrollmentId: string,
  courseId: string,
  termId: string,
  letterGrade: string,
  status: "PASSED" | "FAILED" | "EXEMPT"
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      protocol: {
        include: { items: true },
      },
    },
  });

  if (!enrollment) {
    throw new Error("Öğrenci kaydı bulunamadı.");
  }

  // Find corresponding protocol item or match by courseId
  let protocolItem = enrollment.protocol.items.find((i) => i.courseId === courseId);
  if (!protocolItem) {
    // If elective slot or not directly matched, pick the first applicable item
    protocolItem = enrollment.protocol.items[0];
  }

  const cleanGrade = letterGrade.trim().toUpperCase();

  const attempt = await db.courseAttempt.create({
    data: {
      enrollmentId,
      protocolItemId: protocolItem ? protocolItem.id : enrollment.protocol.items[0].id,
      courseId,
      termId,
      letterGrade: cleanGrade,
      status,
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "RECORD_RETROACTIVE_COURSE_ATTEMPT",
    entityType: "CourseAttempt",
    entityId: attempt.id,
    after: {
      courseId,
      termId,
      letterGrade: cleanGrade,
      status,
      verifiedBy: actor.id,
    },
  });

  revalidatePath(`/koordinator/ogrenci/${enrollment.studentId}`);
  revalidatePath("/ogrenci/ilerleme");
  return { success: true };
}
