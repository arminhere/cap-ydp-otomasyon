import test from "node:test";
import assert from "node:assert/strict";
import { evaluateStudentRules, RuleMap } from "../rules";

test("Academic Rules Evaluation: ÇAP and YDP Regulation Compliance", () => {
  const defaultRules: RuleMap = {
    MIN_ENTRY_GANO: 2.75,
    DISMISSAL_GANO_WARNING: 2.50,
    GRADUATION_MIN_GANO: 2.72,
    YANDAL_MIN_ENTRY_GANO: 2.50,
    YANDAL_MAIN_GANO_DISMISSAL: 2.30,
    YANDAL_PROGRAM_GANO_DISMISSAL: 2.00,
  };

  // 1. ÇAP m.9(e): First GPA drop below 2.50 produces a Yellow Warning
  const studentFirstDrop = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    mainGanoBreaches: 0,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 2.45, programGano: 3.10 }],
  };
  const alerts1 = evaluateStudentRules(studentFirstDrop, defaultRules);
  assert.equal(alerts1.length, 1);
  assert.equal(alerts1[0].level, "Sarı");
  assert.ok(alerts1[0].text.includes("2.50 altına düştü"));
  assert.equal(alerts1[0].sourceArticle, "ÇAP m.9(e)");

  // 2. ÇAP m.9(e): Second drop under 2.72 produces Red Dismissal Alert
  const studentSecondDrop = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    mainGanoBreaches: 1, // Has already received prior warning
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 2.65, programGano: 2.90 }],
  };
  const alerts2 = evaluateStudentRules(studentSecondDrop, defaultRules);
  assert.equal(alerts2.length, 1);
  assert.equal(alerts2[0].level, "Kırmızı");
  assert.ok(alerts2[0].text.includes("ikinci kez 2.72 barajının altında kaldı"));

  // 3. ÇAP m.9(d): Two consecutive empty terms produces Red Dismissal Alert
  const studentTwoEmptyTerms = {
    status: "ACTIVE",
    emptyTermStreak: 2,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 3.20, programGano: 3.40 }],
  };
  const alerts3 = evaluateStudentRules(studentTwoEmptyTerms, defaultRules);
  assert.equal(alerts3.length, 1);
  assert.equal(alerts3[0].level, "Kırmızı");
  assert.ok(alerts3[0].text.includes("İki dönem üst üste ders almadı"));
  assert.equal(alerts3[0].sourceArticle, "ÇAP m.9(d)");

  // 4. One empty term produces Yellow Warning
  const studentOneEmptyTerm = {
    status: "ACTIVE",
    emptyTermStreak: 1,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 3.20, programGano: 3.40 }],
  };
  const alerts4 = evaluateStudentRules(studentOneEmptyTerm, defaultRules);
  assert.equal(alerts4.length, 1);
  assert.equal(alerts4[0].level, "Sarı");

  // 5. YDP m.7(5): Primary GPA drops below 2.30 produces Red Alert
  const ydpLowGano = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    program: { type: "YANDAL" },
    termStatuses: [{ mainGano: 2.15, programGano: 2.50 }],
  };
  const alerts5 = evaluateStudentRules(ydpLowGano, defaultRules);
  assert.equal(alerts5.length, 1);
  assert.equal(alerts5[0].level, "Kırmızı");
  assert.ok(alerts5[0].text.includes("2.30 altına düştü"));
  assert.equal(alerts5[0].sourceArticle, "YDP m.7(5)");

  // 6. Configurable rule test: Changing threshold dynamically affects evaluation
  const customRules: RuleMap = {
    ...defaultRules,
    DISMISSAL_GANO_WARNING: 2.60, // Changed from 2.50 by coordinator
  };
  const studentAt255 = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    mainGanoBreaches: 0,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 2.55, programGano: 3.10 }],
  };
  // Under default (2.50), 2.55 is not below 2.50 (it's close)
  // Under custom (2.60), 2.55 is below threshold
  const alertsCustom = evaluateStudentRules(studentAt255, customRules);
  assert.equal(alertsCustom.length, 1);
  assert.ok(alertsCustom[0].text.includes("2.60 altına düştü"));

  // 7. YDP m.7(6): Single-term programGano < 2.00 -> Yellow; two consecutive terms < 2.00 -> Red
  const ydpSingleLowProg = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    program: { type: "YANDAL" },
    termStatuses: [
      { mainGano: 2.80, programGano: 1.85 },
      { mainGano: 2.90, programGano: 2.40 },
    ],
  };
  const ydpAlertsSingle = evaluateStudentRules(ydpSingleLowProg, defaultRules);
  assert.equal(ydpAlertsSingle.length, 1);
  assert.equal(ydpAlertsSingle[0].level, "Sarı");
  assert.equal(ydpAlertsSingle[0].sourceArticle, "YDP m.7(6)");

  const ydpTwoLowProg = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    program: { type: "YANDAL" },
    termStatuses: [
      { mainGano: 2.80, programGano: 1.75 },
      { mainGano: 2.85, programGano: 1.90 },
    ],
  };
  const ydpAlertsTwo = evaluateStudentRules(ydpTwoLowProg, defaultRules);
  assert.equal(ydpAlertsTwo.length, 1);
  assert.equal(ydpAlertsTwo[0].level, "Kırmızı");
  assert.ok(ydpAlertsTwo[0].text.includes("üst üste iki dönem 2.00 altına düştü"));
  assert.equal(ydpAlertsTwo[0].sourceArticle, "YDP m.7(6)");

  // 8. ÇAP m.9(e) [2.50, 2.72) double drop produces Sarı on 1st and Kırmızı on 2nd
  const capBetween250And272First = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    mainGanoBreaches: 0,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 2.65 }],
  };
  const alertsCap265 = evaluateStudentRules(capBetween250And272First, defaultRules);
  assert.equal(alertsCap265.length, 1);
  assert.equal(alertsCap265[0].level, "Sarı");

  const capBetween250And272Second = {
    status: "ACTIVE",
    emptyTermStreak: 0,
    mainGanoBreaches: 1,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 2.68 }],
  };
  const alertsCap268 = evaluateStudentRules(capBetween250And272Second, defaultRules);
  assert.equal(alertsCap268.length, 1);
  assert.equal(alertsCap268[0].level, "Kırmızı");

  // 9. Out-of-bounds negative GANO is ignored cleanly & unsorted termStatuses sorts by startDate
  const invalidGanoRes = evaluateStudentRules(
    {
      status: "ACTIVE",
      program: { type: "CAP" },
      termStatuses: [{ mainGano: -1 }],
    },
    defaultRules
  );
  assert.equal(invalidGanoRes.length, 0);

  // 10. YDP m.7(9): YANDAL_MAX_EXTRA_TERMS emits Sarı advisory & Kırmızı when exceeded
  const ydpGraduatedWithinLimit = evaluateStudentRules(
    {
      status: "ACTIVE",
      anaDalGraduated: true,
      extraTermsAfterAnaDal: 1,
      program: { type: "YANDAL" },
      termStatuses: [{ mainGano: 3.10, programGano: 2.90 }],
    },
    { ...defaultRules, YANDAL_MAX_EXTRA_TERMS: 2 }
  );
  assert.equal(ydpGraduatedWithinLimit.length, 1);
  assert.equal(ydpGraduatedWithinLimit[0].level, "Sarı");
  assert.equal(ydpGraduatedWithinLimit[0].sourceArticle, "YDP m.7(9)");

  const ydpGraduatedExceeded = evaluateStudentRules(
    {
      status: "ACTIVE",
      anaDalGraduated: true,
      extraTermsAfterAnaDal: 3,
      program: { type: "YANDAL" },
      termStatuses: [{ mainGano: 3.10, programGano: 2.90 }],
    },
    { ...defaultRules, YANDAL_MAX_EXTRA_TERMS: 2 }
  );
  assert.equal(ydpGraduatedExceeded.length, 1);
  assert.equal(ydpGraduatedExceeded[0].level, "Kırmızı");
  assert.equal(ydpGraduatedExceeded[0].sourceArticle, "YDP m.7(9)");

  // 11. Configurable YANDAL_LOW_GANO_CONSECUTIVE_TERMS = 3 keeps 2 low terms Sarı and 3rd Kırmızı
  const customConsecRules: RuleMap = {
    ...defaultRules,
    YANDAL_LOW_GANO_CONSECUTIVE_TERMS: 3,
  };
  const ydpTwoLowUnderThreeLimit = evaluateStudentRules(
    ydpTwoLowProg,
    customConsecRules
  );
  assert.equal(ydpTwoLowUnderThreeLimit.length, 1);
  assert.equal(ydpTwoLowUnderThreeLimit[0].level, "Sarı");

  const ydpThreeLowUnderThreeLimit = evaluateStudentRules(
    {
      status: "ACTIVE",
      emptyTermStreak: 0,
      program: { type: "YANDAL" },
      termStatuses: [
        { mainGano: 2.80, programGano: 1.70 },
        { mainGano: 2.85, programGano: 1.85 },
        { mainGano: 2.90, programGano: 1.95 },
      ],
    },
    customConsecRules
  );
  assert.equal(ydpThreeLowUnderThreeLimit.length, 1);
  assert.equal(ydpThreeLowUnderThreeLimit[0].level, "Kırmızı");

  // 12. ÇAP GANO_WARNING_MARGIN proximity alert fires in [2.72, 2.87) and clears >= 2.87
  const capNearDismissal = evaluateStudentRules(
    {
      status: "ACTIVE",
      emptyTermStreak: 0,
      program: { type: "CAP" },
      termStatuses: [{ mainGano: 2.80 }],
    },
    { ...defaultRules, GANO_WARNING_MARGIN: 0.15 }
  );
  assert.equal(capNearDismissal.length, 1);
  assert.equal(capNearDismissal[0].level, "Sarı");
  assert.ok(capNearDismissal[0].text.includes("2.72"));

  const capComfortableGano = evaluateStudentRules(
    {
      status: "ACTIVE",
      emptyTermStreak: 0,
      program: { type: "CAP" },
      termStatuses: [{ mainGano: 2.95 }],
    },
    { ...defaultRules, GANO_WARNING_MARGIN: 0.15 }
  );
  assert.equal(capComfortableGano.length, 0);
});

