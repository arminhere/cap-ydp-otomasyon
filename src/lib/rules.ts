import { db } from "./db";

export interface AcademicAlert {
  level: "Sarı" | "Kırmızı";
  text: string;
  sourceArticle: string;
}

export interface RuleMap {
  [key: string]: number;
}

export interface DetailedRule {
  value: number;
  version: number;
  sourceArticle: string;
}

export interface DetailedRuleMap {
  [key: string]: DetailedRule;
}

const DEFAULT_RULES_DETAILED: DetailedRuleMap = {
  MIN_ENTRY_GANO: { value: 2.75, version: 1, sourceArticle: "ÇAP m.5(d)" },
  DISMISSAL_GANO_WARNING: { value: 2.50, version: 1, sourceArticle: "ÇAP m.9(e)" },
  GRADUATION_MIN_GANO: { value: 2.72, version: 1, sourceArticle: "ÇAP m.8(c) / m.9(e)" },
  MAX_EMPTY_TERMS_DISMISSAL: { value: 2, version: 1, sourceArticle: "ÇAP m.9(d)" },
  GANO_WARNING_MARGIN: { value: 0.15, version: 1, sourceArticle: "ÇAP m.9(e)" },
  CAP_REQUIRED_AKTS: { value: 135, version: 1, sourceArticle: "ÇAP Protokol" },
  CAP_MIN_ENTRY_SEMESTER: { value: 3, version: 1, sourceArticle: "ÇAP m.5(1)(f)" },
  CAP_MAX_ENTRY_SEMESTER: { value: 5, version: 1, sourceArticle: "ÇAP m.5(1)(f)" },
  CAP_MAX_DURATION_YEARS: { value: 7, version: 1, sourceArticle: "2547 m.44(c) / ÇAP m.8(1)(d)" },
  YANDAL_MIN_ENTRY_GANO: { value: 2.50, version: 1, sourceArticle: "YDP m.5(1)(d)" },
  YANDAL_MIN_ENTRY_SEMESTER: { value: 3, version: 1, sourceArticle: "YDP m.5(1)(ç)" },
  YANDAL_MAX_ENTRY_SEMESTER: { value: 6, version: 1, sourceArticle: "YDP m.5(1)(ç)" },
  YANDAL_MAIN_GANO_DISMISSAL: { value: 2.30, version: 1, sourceArticle: "YDP m.7(5)" },
  YANDAL_PROGRAM_GANO_DISMISSAL: { value: 2.00, version: 1, sourceArticle: "YDP m.7(6)" },
  YANDAL_REQUIRED_AKTS: { value: 30, version: 1, sourceArticle: "YDP m.5(1)(g)" },
  YANDAL_MIN_COURSES: { value: 6, version: 1, sourceArticle: "YDP m.5(1)(g)" },
  YANDAL_MAX_EXTRA_TERMS: { value: 2, version: 1, sourceArticle: "YDP m.7(9)" },
  YANDAL_LOW_GANO_CONSECUTIVE_TERMS: { value: 2, version: 1, sourceArticle: "YDP m.7(6)" },
};

/**
 * Fetch active program rules from DB with version and regulation article metadata
 */
export async function getProgramRulesDetailed(
  programType: "CAP" | "YANDAL" = "CAP"
): Promise<DetailedRuleMap> {
  const rules = await db.programRule.findMany({
    where: {
      program: { type: programType },
    },
  });

  const detailed: DetailedRuleMap = {};
  for (const [k, v] of Object.entries(DEFAULT_RULES_DETAILED)) {
    detailed[k] = { ...v };
  }

  if (programType === "YANDAL") {
    detailed.MAX_EMPTY_TERMS_DISMISSAL = {
      value: 2,
      version: 1,
      sourceArticle: "YDP m.7(4)",
    };
  }

  for (const r of rules) {
    detailed[r.ruleKey] = {
      value: r.value,
      version: r.version,
      sourceArticle: r.sourceArticle,
    };
  }

  return detailed;
}

/**
 * Fetch active program rules from DB as a key-value dictionary
 */
export async function getProgramRules(
  programType: "CAP" | "YANDAL" = "CAP"
): Promise<RuleMap> {
  const detailed = await getProgramRulesDetailed(programType);
  const map: RuleMap = {};
  for (const [k, v] of Object.entries(detailed)) {
    map[k] = v.value;
  }
  return map;
}

function isValidGano(val: number | null | undefined): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 && val <= 4;
}

/**
 * Pure evaluation function for student academic status and alert levels
 * based strictly on official Selçuk University Senate By-laws.
 */
export function evaluateStudentRules(
  enrollment: {
    status: string;
    emptyTermStreak?: number;
    mainGanoBreaches?: number;
    startedAt?: Date | string | null;
    anaDalGraduated?: boolean;
    updatedAt?: Date | string | null;
    extraTermsAfterAnaDal?: number;
    program: { type: string };
    student?: {
      admissionGano?: number | null;
      admissionSemester?: number | null;
    } | null;
    termStatuses: Array<{
      mainGano?: number | null;
      programGano?: number | null;
      term?: { academicYear: string; semester: string; startDate?: Date | string | null } | null;
    }>;
  },
  rules: RuleMap
): AcademicAlert[] {
  const alerts: AcademicAlert[] = [];

  // If already removed or frozen, do not produce active breach warnings
  if (enrollment.status === "REMOVED") {
    alerts.push({
      level: "Kırmızı",
      text: "Öğrencinin ÇAP/YDP programından kaydı silinmiştir.",
      sourceArticle: "m.9",
    });
    return alerts;
  }

  if (enrollment.status === "FROZEN") {
    alerts.push({
      level: "Sarı",
      text: "Öğrencinin kaydı dondurulmuştur (İzinli).",
      sourceArticle: "m.9(ç)",
    });
    return alerts;
  }

  const isCap = enrollment.program.type === "CAP";

  // Advisory check on admission eligibility thresholds (m.5(d)/(f) for ÇAP, m.5(1)(ç)/(d) for YDP)
  if (enrollment.student) {
    const admGano = enrollment.student.admissionGano;
    const admSem = enrollment.student.admissionSemester;
    const minEntryGano = isCap
      ? (rules["MIN_ENTRY_GANO"] ?? 2.75)
      : (rules["YANDAL_MIN_ENTRY_GANO"] ?? 2.50);
    const minSem = isCap
      ? (rules["CAP_MIN_ENTRY_SEMESTER"] ?? 3)
      : (rules["YANDAL_MIN_ENTRY_SEMESTER"] ?? 3);
    const maxSem = isCap
      ? (rules["CAP_MAX_ENTRY_SEMESTER"] ?? 5)
      : (rules["YANDAL_MAX_ENTRY_SEMESTER"] ?? 6);

    if (isValidGano(admGano) && admGano < minEntryGano) {
      alerts.push({
        level: "Sarı",
        text: `Kabul GANO (${admGano.toFixed(2)}) yönerge başvuru barajının (${minEntryGano.toFixed(2)}) altındadır (Koordinatör kontrolü önerilir).`,
        sourceArticle: isCap ? "ÇAP m.5(d)" : "YDP m.5(1)(d)",
      });
    }
    if (typeof admSem === "number" && (admSem < minSem || admSem > maxSem)) {
      alerts.push({
        level: "Sarı",
        text: `Kabul yarıyılı (${admSem}. yarıyıl) standart başvuru aralığı (${minSem}–${maxSem}. yarıyıl) dışındadır.`,
        sourceArticle: isCap ? "ÇAP m.5(1)(f)" : "YDP m.5(1)(ç)",
      });
    }
  }

  // Max duration check for ÇAP (Law 2547 Art. 44(c), default 7 years)
  if (isCap && enrollment.startedAt) {
    const maxYears = rules["CAP_MAX_DURATION_YEARS"] ?? 7;
    const startMs = new Date(enrollment.startedAt).getTime();
    if (!Number.isNaN(startMs)) {
      const elapsedYears = (Date.now() - startMs) / (1000 * 60 * 60 * 24 * 365.25);
      if (elapsedYears > maxYears) {
        alerts.push({
          level: "Kırmızı",
          text: `Azami öğrenim süresi (${maxYears} yıl) aşılmıştır. İlişik kesme değerlendirmesi gerekir.`,
          sourceArticle: "2547 m.44(c) / ÇAP m.8(1)(d)",
        });
      }
    }
  }

  const streak = enrollment.emptyTermStreak || 0;
  const maxEmptyTerms = rules["MAX_EMPTY_TERMS_DISMISSAL"] ?? 2;

  // Rule: Consecutive semesters without enrolling in courses (m.9(d) for ÇAP, m.7(4) for YDP)
  if (streak >= maxEmptyTerms) {
    const countWord = streak === 2 ? "İki" : String(streak);
    alerts.push({
      level: "Kırmızı",
      text: `${countWord} dönem üst üste ders almadı (Azami sınır: ${maxEmptyTerms}; kayıt silme şartı oluştu, karar koordinatördedir).`,
      sourceArticle: isCap ? "ÇAP m.9(d)" : "YDP m.7(4)",
    });
  } else if (streak >= 1 && maxEmptyTerms > 1) {
    alerts.push({
      level: "Sarı",
      text: `${streak} dönem ders almadı (${maxEmptyTerms}. dönemde de ders alınmazsa kayıt silinir).`,
      sourceArticle: isCap ? "ÇAP m.9(d)" : "YDP m.7(4)",
    });
  }

  // Chronologically sort termStatuses if startDate is available (newest first)
  const orderedStatuses = [...(enrollment.termStatuses || [])].sort((a, b) => {
    const aTime = a.term?.startDate ? new Date(a.term.startDate).getTime() : 0;
    const bTime = b.term?.startDate ? new Date(b.term.startDate).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;
    return 0;
  });

  // Rule: YDP m.7(9) max extra semesters after Ana Dal graduation
  if (!isCap && enrollment.anaDalGraduated && enrollment.status === "ACTIVE") {
    const maxExtraTerms = Math.max(1, Math.round(rules["YANDAL_MAX_EXTRA_TERMS"] ?? 2));
    let extraTermsUsed = 0;
    if (typeof enrollment.extraTermsAfterAnaDal === "number") {
      extraTermsUsed = Math.max(0, enrollment.extraTermsAfterAnaDal);
    } else if (enrollment.updatedAt) {
      const gradMs = new Date(enrollment.updatedAt).getTime();
      if (!Number.isNaN(gradMs)) {
        extraTermsUsed = orderedStatuses.filter((st) => {
          const stMs = st.term?.startDate ? new Date(st.term.startDate).getTime() : 0;
          return stMs > gradMs;
        }).length;
      }
    }

    if (extraTermsUsed > maxExtraTerms) {
      alerts.push({
        level: "Kırmızı",
        text: `Ana dal mezuniyeti sonrası Yan Dal tamamlama ek süresi (${maxExtraTerms} yarıyıl) aşılmıştır (${extraTermsUsed} ek yarıyıl). İlişik kesme değerlendirmesi gerekir.`,
        sourceArticle: "YDP m.7(9)",
      });
    } else if (extraTermsUsed >= maxExtraTerms) {
      alerts.push({
        level: "Sarı",
        text: `Ana dal mezuniyeti sonrası Yan Dal tamamlama ek süresi sınırına (${extraTermsUsed}/${maxExtraTerms} yarıyıl) ulaşıldı.`,
        sourceArticle: "YDP m.7(9)",
      });
    } else {
      alerts.push({
        level: "Sarı",
        text: `Ana daldan mezun olan öğrencinin Yan Dal programını tamamlamak için en fazla ${maxExtraTerms} ek yarıyıl hakkı bulunmaktadır.`,
        sourceArticle: "YDP m.7(9)",
      });
    }
  }

  // GPA Evaluations using coordinator-verified academic term records
  const latestStatus = orderedStatuses[0];
  if (latestStatus) {
    const mainGano = latestStatus.mainGano;
    const programGano = latestStatus.programGano;

    if (isCap) {
      const warningThreshold = rules["DISMISSAL_GANO_WARNING"] ?? 2.50;
      const dismissalThreshold = rules["GRADUATION_MIN_GANO"] ?? 2.72;
      const warningMargin = rules["GANO_WARNING_MARGIN"] ?? 0.15;
      const priorBreaches = enrollment.mainGanoBreaches || 0;

      if (isValidGano(mainGano)) {
        if (priorBreaches > 0 && mainGano < dismissalThreshold) {
          alerts.push({
            level: "Kırmızı",
            text: `Ana dal GANO ikinci kez ${dismissalThreshold.toFixed(2)} barajının altında kaldı (${mainGano.toFixed(2)}). Kayıt silme koşulu oluştu.`,
            sourceArticle: "ÇAP m.9(e)",
          });
        } else if (mainGano < warningThreshold) {
          alerts.push({
            level: "Sarı",
            text: `Ana dal GANO ${warningThreshold.toFixed(2)} altına düştü (${mainGano.toFixed(2)}). Bir defalık uyarı hakkı.`,
            sourceArticle: "ÇAP m.9(e)",
          });
        } else if (mainGano < dismissalThreshold) {
          alerts.push({
            level: "Sarı",
            text: `Ana dal GANO ${dismissalThreshold.toFixed(2)} devam/mezuniyet barajının altında (${mainGano.toFixed(2)}). Tekrarı halinde kayıt silme koşulu oluşur.`,
            sourceArticle: "ÇAP m.8(c) / m.9(e)",
          });
        } else if (warningMargin > 0 && mainGano < dismissalThreshold + warningMargin) {
          alerts.push({
            level: "Sarı",
            text: `Ana dal GANO mezuniyet/devam eşiğine yakın (${mainGano.toFixed(2)} / ${dismissalThreshold.toFixed(2)}).`,
            sourceArticle: "ÇAP m.9(e)",
          });
        }
      }
    } else {
      // YDP Minor Rules
      const ydpMainDismissal = rules["YANDAL_MAIN_GANO_DISMISSAL"] ?? 2.30;
      const ydpProgDismissal = rules["YANDAL_PROGRAM_GANO_DISMISSAL"] ?? 2.00;

      if (isValidGano(mainGano) && mainGano < ydpMainDismissal) {
        alerts.push({
          level: "Kırmızı",
          text: `Ana dal GANO ${ydpMainDismissal.toFixed(2)} altına düştü (${mainGano.toFixed(2)}). Yan Dal ilişiği kesilme koşulu oluştu.`,
          sourceArticle: "YDP m.7(5)",
        });
      }

      if (isValidGano(programGano) && programGano < ydpProgDismissal) {
        const ydpConsecutiveLimit = Math.max(
          1,
          Math.round(rules["YANDAL_LOW_GANO_CONSECUTIVE_TERMS"] ?? 2)
        );
        let consecutiveLowProgTerms = 0;
        for (const st of orderedStatuses) {
          if (isValidGano(st.programGano) && st.programGano < ydpProgDismissal) {
            consecutiveLowProgTerms++;
          } else {
            break;
          }
        }

        if (consecutiveLowProgTerms >= ydpConsecutiveLimit) {
          const countLabel =
            consecutiveLowProgTerms === 2 ? "iki" : String(consecutiveLowProgTerms);
          alerts.push({
            level: "Kırmızı",
            text: `Yan dal GANO üst üste ${countLabel} dönem ${ydpProgDismissal.toFixed(2)} altına düştü (${programGano.toFixed(2)}). Kayıt silme koşulu oluştu.`,
            sourceArticle: "YDP m.7(6)",
          });
        } else {
          alerts.push({
            level: "Sarı",
            text: `Yan dal GANO ${ydpProgDismissal.toFixed(2)} altına düştü (${programGano.toFixed(2)}).`,
            sourceArticle: "YDP m.7(6)",
          });
        }
      }
    }
  }

  return alerts;
}

/**
 * Computes consecutive empty semesters (without approved course selections or non-withdrawn attempts)
 * and persists emptyTermStreak on ProgramEnrollment.
 */
export async function computeAndSyncEmptyTermStreak(enrollmentId: string): Promise<number> {
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      attempts: {
        where: { status: { not: "WITHDRAWN" } },
        select: { termId: true, term: { select: { startDate: true } } },
      },
      selectionRequests: {
        where: { status: "APPROVED" },
        select: { termId: true, term: { select: { startDate: true } } },
      },
      termStatuses: {
        select: { termId: true, term: { select: { startDate: true } } },
      },
    },
  });

  if (!enrollment) return 0;
  if (enrollment.status === "FROZEN" || enrollment.status === "COMPLETED") {
    return enrollment.emptyTermStreak;
  }

  const activeTerms = await db.academicTerm.findMany({
    where: { startDate: { lte: new Date() } },
    orderBy: { startDate: "desc" },
  });

  if (activeTerms.length === 0) return 0;

  const enrolledTermIds = new Set<string>([
    ...enrollment.attempts.map((a) => a.termId),
    ...enrollment.selectionRequests.map((r) => r.termId),
  ]);
  const statusTermIds = new Set<string>(enrollment.termStatuses.map((s) => s.termId));

  // Earliest term relevant to this student: enrollment start date or earliest recorded term activity
  let earliestMs = enrollment.startedAt ? new Date(enrollment.startedAt).getTime() : Number.MAX_SAFE_INTEGER;
  for (const d of [
    ...enrollment.attempts.map((a) => a.term.startDate),
    ...enrollment.selectionRequests.map((r) => r.term.startDate),
    ...enrollment.termStatuses.map((s) => s.term.startDate),
  ]) {
    const ms = new Date(d).getTime();
    if (!Number.isNaN(ms) && ms < earliestMs) {
      earliestMs = ms;
    }
  }

  const relevantTerms = activeTerms.filter((t) => {
    if (enrolledTermIds.has(t.id) || statusTermIds.has(t.id)) return true;
    if (t.isCurrent) return true;
    if (earliestMs === Number.MAX_SAFE_INTEGER) return true;
    return (
      new Date(t.startDate).getTime() >= earliestMs ||
      new Date(t.selectionCloseAt).getTime() >= earliestMs
    );
  });

  let streak = 0;
  for (const term of relevantTerms) {
    if (enrolledTermIds.has(term.id)) {
      break;
    }
    streak++;
  }

  await db.programEnrollment.update({
    where: { id: enrollmentId },
    data: { emptyTermStreak: streak },
  });

  return streak;
}

/**
 * Persists an immutable point-in-time snapshot of a student's rule evaluation,
 * freezing the exact numeric thresholds, versions, and regulation articles active at the time.
 */
export async function createRuleEvaluationSnapshot(
  enrollmentId: string,
  termId: string | null,
  evaluatedBy: string
) {
  const enrollment = await db.programEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      program: true,
      student: {
        select: { admissionGano: true, admissionSemester: true },
      },
      termStatuses: {
        orderBy: { term: { startDate: "desc" } },
        include: { term: true },
      },
    },
  });

  if (!enrollment) {
    return null;
  }

  const programType = enrollment.program.type === "YANDAL" ? "YANDAL" : "CAP";
  const detailedRules = await getProgramRulesDetailed(programType);

  const flatRules: RuleMap = {};
  for (const [k, v] of Object.entries(detailedRules)) {
    flatRules[k] = v.value;
  }

  const alerts = evaluateStudentRules(enrollment, flatRules);
  const highestLevel = alerts.some((a) => a.level === "Kırmızı")
    ? "KIRMIZI"
    : alerts.some((a) => a.level === "Sarı")
    ? "SARI"
    : "NONE";

  const targetStatus = termId
    ? enrollment.termStatuses.find((ts) => ts.termId === termId) || enrollment.termStatuses[0]
    : enrollment.termStatuses[0];

  const snapshot = await db.ruleEvaluationSnapshot.create({
    data: {
      enrollmentId: enrollment.id,
      termId,
      evaluatedBy,
      rulesSnapshotJson: JSON.stringify(detailedRules),
      alertsJson: JSON.stringify(alerts),
      highestLevel,
      mainGano: targetStatus?.mainGano ?? null,
      programGano: targetStatus?.programGano ?? null,
      emptyTermStreak: enrollment.emptyTermStreak,
    },
  });

  return { snapshot, studentId: enrollment.studentId };
}
