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
  YANDAL_MIN_ENTRY_GANO: { value: 2.50, version: 1, sourceArticle: "YDP m.5(1)(d)" },
  YANDAL_MAIN_GANO_DISMISSAL: { value: 2.30, version: 1, sourceArticle: "YDP m.7(5)" },
  YANDAL_PROGRAM_GANO_DISMISSAL: { value: 2.00, version: 1, sourceArticle: "YDP m.7(6)" },
  YANDAL_REQUIRED_AKTS: { value: 30, version: 1, sourceArticle: "YDP m.5(1)(g)" },
  YANDAL_MIN_COURSES: { value: 6, version: 1, sourceArticle: "YDP m.5(1)(g)" },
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

/**
 * Pure evaluation function for student academic status and alert levels
 * based strictly on official Selçuk University Senate By-laws.
 */
export function evaluateStudentRules(
  enrollment: {
    status: string;
    emptyTermStreak?: number;
    mainGanoBreaches?: number;
    program: { type: string };
    termStatuses: Array<{
      mainGano?: number | null;
      programGano?: number | null;
      term?: { academicYear: string; semester: string } | null;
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

  // GPA Evaluations using coordinator-verified academic term records
  const latestStatus = enrollment.termStatuses?.[0];
  if (latestStatus) {
    const mainGano = latestStatus.mainGano;
    const programGano = latestStatus.programGano;

    if (isCap) {
      const warningThreshold = rules["DISMISSAL_GANO_WARNING"] ?? 2.50;
      const dismissalThreshold = rules["GRADUATION_MIN_GANO"] ?? 2.72;
      const warningMargin = rules["GANO_WARNING_MARGIN"] ?? 0.15;
      const priorBreaches = enrollment.mainGanoBreaches || 0;

      if (mainGano !== null && mainGano !== undefined) {
        if (mainGano < warningThreshold && priorBreaches === 0) {
          alerts.push({
            level: "Sarı",
            text: `Ana dal GANO ${warningThreshold.toFixed(2)} altına düştü (${mainGano.toFixed(2)}). Bir defalık uyarı hakkı.`,
            sourceArticle: "ÇAP m.9(e)",
          });
        } else if (priorBreaches > 0 && mainGano < dismissalThreshold) {
          alerts.push({
            level: "Kırmızı",
            text: `Ana dal GANO ikinci kez ${dismissalThreshold.toFixed(2)} barajının altında kaldı (${mainGano.toFixed(2)}). Kayıt silme koşulu oluştu.`,
            sourceArticle: "ÇAP m.9(e)",
          });
        } else if (mainGano >= warningThreshold && mainGano < warningThreshold + warningMargin) {
          alerts.push({
            level: "Sarı",
            text: `Ana dal GANO uyarı eşiğine yakın (${mainGano.toFixed(2)} / ${warningThreshold.toFixed(2)}).`,
            sourceArticle: "ÇAP m.9(e)",
          });
        }
      }
    } else {
      // YDP Minor Rules
      const ydpMainDismissal = rules["YANDAL_MAIN_GANO_DISMISSAL"] ?? 2.30;
      const ydpProgDismissal = rules["YANDAL_PROGRAM_GANO_DISMISSAL"] ?? 2.00;

      if (mainGano !== null && mainGano !== undefined && mainGano < ydpMainDismissal) {
        alerts.push({
          level: "Kırmızı",
          text: `Ana dal GANO ${ydpMainDismissal.toFixed(2)} altına düştü (${mainGano.toFixed(2)}). Yan Dal ilişiği kesilme koşulu oluştu.`,
          sourceArticle: "YDP m.7(5)",
        });
      }

      if (programGano !== null && programGano !== undefined && programGano < ydpProgDismissal) {
        const prevStatus = enrollment.termStatuses?.[1];
        if (
          prevStatus?.programGano !== null &&
          prevStatus?.programGano !== undefined &&
          prevStatus.programGano < ydpProgDismissal
        ) {
          alerts.push({
            level: "Kırmızı",
            text: `Yan dal GANO üst üste iki dönem ${ydpProgDismissal.toFixed(2)} altına düştü (${programGano.toFixed(2)}). Kayıt silme koşulu oluştu.`,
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
      termStatuses: {
        orderBy: { createdAt: "desc" },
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
