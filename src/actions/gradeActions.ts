"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole, getCurrentUser } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import {
  computeAndSyncEmptyTermStreak,
  createRuleEvaluationSnapshot,
  getProgramRules,
} from "@/lib/rules";

const VALID_LETTER_GRADES = new Set([
  "AA",
  "BA",
  "BB",
  "CB",
  "CC",
  "DC",
  "DD",
  "FD",
  "FF",
]);

const PASSING_LETTER_GRADES = new Set(["AA", "BA", "BB", "CB", "CC"]);

export async function recordGradeAction(
  attemptId: string,
  letterGrade: string,
  numericGrade?: number
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const cleanGrade = letterGrade.trim().toUpperCase();
  if (!VALID_LETTER_GRADES.has(cleanGrade)) {
    return { error: "Geçersiz harf notu seçildi (AA–FF aralığında olmalıdır)." };
  }

  const attempt = await db.courseAttempt.findUnique({
    where: { id: attemptId },
    include: {
      term: true,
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

  // Term-scoped Transcript Gate: requires an approved departmental transcript for this term
  // (or an approved transcript uploaded on/after the attempt's term start date when termId was omitted)
  const approvedTranscripts = attempt.enrollment.student.documents;
  const termMatchingTranscript = approvedTranscripts.find(
    (doc) =>
      doc.termId === attempt.termId ||
      (!doc.termId && doc.uploadedAt >= attempt.term.startDate)
  );

  if (!termMatchingTranscript) {
    return {
      error: `Yönerge Kuralı: ${attempt.term.academicYear} ${
        attempt.term.semester === "GUZ" ? "Güz" : "Bahar"
      } döneminin notlarını onaylamadan önce bu döneme ait ÇAP/YDP transkript belgesinin sisteme yüklenmiş ve onaylanmış olması zorunludur.`,
    };
  }

  const isPassed = PASSING_LETTER_GRADES.has(cleanGrade);
  const status = isPassed ? "PASSED" : "FAILED";

  await db.courseAttempt.update({
    where: { id: attemptId },
    data: {
      letterGrade: cleanGrade,
      numericGrade: numericGrade ?? null,
      status,
      evidenceDocumentId: termMatchingTranscript.id,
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
    after: {
      letterGrade: cleanGrade,
      status,
      evidenceDocumentId: termMatchingTranscript.id,
      verifiedBy: actor.id,
    },
  });

  revalidatePath(`/koordinator/ogrenci/${attempt.enrollment.studentId}`);
  revalidatePath("/ogrenci/ilerleme");
  return { success: true };
}

/**
 * Allows students to propose end-of-term grades ONLY after uploading a transcript for that term;
 * proposals remain advisory until verified and approved by the Coordinator.
 */
export async function submitStudentGradeProposalAction(
  attemptId: string,
  letterGrade: string
) {
  const user = await getCurrentUser();
  if (!user || user.role !== "STUDENT" || !user.studentId) {
    return { error: "Yetkisiz işlem: Yalnızca öğrenciler kendi ders notlarını önerebilir." };
  }

  const cleanGrade = letterGrade.trim().toUpperCase();
  if (!VALID_LETTER_GRADES.has(cleanGrade)) {
    return { error: "Geçersiz harf notu seçildi." };
  }

  const attempt = await db.courseAttempt.findUnique({
    where: { id: attemptId },
    include: {
      term: true,
      enrollment: {
        include: {
          student: {
            include: {
              documents: {
                where: {
                  documentType: "TRANSCRIPT",
                  approvalStatus: { in: ["PENDING", "APPROVED"] },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attempt || attempt.enrollment.studentId !== user.studentId) {
    return { error: "Yetkisiz erişim: Başka bir öğrencinin ders kaydına not giremezsiniz." };
  }

  if (attempt.status !== "ENROLLED") {
    return { error: "Yalnızca kesinleşmemiş (Kayıtlı) dersler için dönem sonu not beyanı gönderilebilir." };
  }

  const hasTranscriptForTerm = attempt.enrollment.student.documents.some(
    (doc) =>
      doc.termId === attempt.termId ||
      (!doc.termId && doc.uploadedAt >= attempt.term.startDate)
  );

  if (!hasTranscriptForTerm) {
    return {
      error:
        "Zorunlu Kural: Dönem sonu notunuzu onaya göndermeden önce Belgelerim sayfasından ÇAP/YDP transkriptinizi yüklemeniz gerekmektedir.",
    };
  }

  await db.courseAttempt.update({
    where: { id: attemptId },
    data: {
      proposedLetterGrade: cleanGrade,
      proposedAt: new Date(),
    },
  });

  await logAudit({
    actorId: user.id,
    action: "PROPOSE_COURSE_GRADE",
    entityType: "CourseAttempt",
    entityId: attemptId,
    before: { proposedLetterGrade: attempt.proposedLetterGrade },
    after: { proposedLetterGrade: cleanGrade },
  });

  revalidatePath("/ogrenci/ilerleme");
  revalidatePath(`/koordinator/ogrenci/${user.studentId}`);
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

  const existingBefore = await db.termAcademicStatus.findUnique({
    where: { enrollmentId_termId: { enrollmentId, termId } },
  });

  const cleanSourceNote =
    sourceNote?.trim() || "Öğrenci işleri onaylı resmi transkript belgesi";

  const termStatus = await db.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId, termId },
    },
    update: {
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: cleanSourceNote,
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
    create: {
      enrollmentId,
      termId,
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: cleanSourceNote,
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
  });

  // Track cumulative prior ÇAP GANO breaches chronologically by AcademicTerm.startDate (m.9(e))
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      program: true,
      termStatuses: {
        orderBy: { term: { startDate: "asc" } },
        include: { term: true },
      },
      ruleEvaluations: {
        orderBy: { evaluatedAt: "desc" },
      },
    },
  });

  if (enrollment?.program.type === "CAP") {
    const capRules = await getProgramRules("CAP");
    const dismissalThreshold = capRules.GRADUATION_MIN_GANO ?? 2.72;

    // Count all prior semesters (all except chronological latest) below the threshold
    // that was active in that term's frozen RuleEvaluationSnapshot (never retroactively reclassify).
    let priorBreaches = 0;
    for (const ts of enrollment.termStatuses.slice(0, -1)) {
      if (ts.mainGano === null || ts.mainGano === undefined) continue;
      let termThreshold = dismissalThreshold;
      const snap = enrollment.ruleEvaluations.find((ev) => ev.termId === ts.termId);
      if (snap) {
        try {
          const parsedSnap = JSON.parse(snap.rulesSnapshotJson) as Record<
            string,
            { value?: number }
          >;
          const frozenVal = parsedSnap?.GRADUATION_MIN_GANO?.value;
          if (typeof frozenVal === "number" && Number.isFinite(frozenVal)) {
            termThreshold = frozenVal;
          }
        } catch {
          // Keep current threshold if historical snapshot JSON is unreadable
        }
      }
      if (ts.mainGano < termThreshold) {
        priorBreaches += 1;
      }
    }

    await db.programEnrollment.update({
      where: { id: enrollmentId },
      data: { mainGanoBreaches: priorBreaches },
    });
  }

  await computeAndSyncEmptyTermStreak(enrollmentId);

  await logAudit({
    actorId: actor.id,
    action: "RECORD_TERM_GANO",
    entityType: "TermAcademicStatus",
    entityId: termStatus.id,
    before: existingBefore
      ? {
          mainGano: existingBefore.mainGano,
          programGano: existingBefore.programGano,
          sourceNote: existingBefore.sourceNote,
        }
      : null,
    after: {
      mainGano,
      programGano: normalizedProgGano,
      sourceNote: cleanSourceNote,
      verifiedBy: actor.id,
    },
  });

  const snapResult = await createRuleEvaluationSnapshot(enrollmentId, termId, actor.id);
  if (snapResult?.studentId) {
    revalidatePath(`/koordinator/ogrenci/${snapResult.studentId}`);
  }
  revalidatePath("/koordinator");
  revalidatePath("/ogrenci/ilerleme");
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
  status: "PASSED" | "FAILED" | "EXEMPT",
  targetProtocolItemId?: string | null
) {
  const actor = await requireUserWithRole(["COORDINATOR"]);

  const rawGrade = (letterGrade || "").trim().toUpperCase();
  const isExemptNoLetter = status === "EXEMPT" && (rawGrade === "" || rawGrade === "MU");
  const cleanGrade = isExemptNoLetter ? "MU" : rawGrade;

  if (!isExemptNoLetter && !VALID_LETTER_GRADES.has(cleanGrade)) {
    return { error: "Geçersiz harf notu seçildi." };
  }

  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      protocol: {
        include: { items: true },
      },
    },
  });

  if (!enrollment) {
    return { error: "Öğrenci kaydı bulunamadı." };
  }

  const requestedSlotId = (targetProtocolItemId || "").trim();
  let protocolItemId: string | null = null;
  if (requestedSlotId) {
    const matchedSlot = enrollment.protocol.items.find((i) => i.id === requestedSlotId);
    if (!matchedSlot) {
      return { error: "Seçilen protokol yuvası öğrencinin protokolüne ait değil." };
    }
    protocolItemId = matchedSlot.id;
  } else {
    // Match exact fixed course in protocol; never silently fall back to unrelated items[0]
    const protocolItem = enrollment.protocol.items.find((i) => i.courseId === courseId);
    protocolItemId = protocolItem ? protocolItem.id : null;
  }

  const attempt = await db.courseAttempt.create({
    data: {
      enrollmentId,
      protocolItemId,
      courseId,
      termId,
      letterGrade: cleanGrade,
      status,
      verifiedBy: actor.id,
      verifiedAt: new Date(),
    },
  });

  await computeAndSyncEmptyTermStreak(enrollmentId);

  await logAudit({
    actorId: actor.id,
    action: "RECORD_RETROACTIVE_COURSE_ATTEMPT",
    entityType: "CourseAttempt",
    entityId: attempt.id,
    after: {
      courseId,
      termId,
      protocolItemId: attempt.protocolItemId,
      letterGrade: cleanGrade,
      status,
      verifiedBy: actor.id,
    },
  });

  revalidatePath(`/koordinator/ogrenci/${enrollment.studentId}`);
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/ogrenci/ders-secimi");
  return { success: true };
}
