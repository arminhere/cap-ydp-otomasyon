import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import Link from "next/link";
import { History, Info, AlertTriangle } from "lucide-react";
import { PROTOCOL_FOOTNOTES, formatEnrollmentStatus } from "@/lib/labels";
import { evaluateStudentRules, getProgramRules } from "@/lib/rules";
import { StudentGradeProposalForm } from "@/components/ActionFeedbackForms";

export default async function StudentProgressPage() {
  const user = await requireUserWithRole(["STUDENT"]);
  const student = await db.student.findUnique({
    where: { userId: user.id },
    include: {
      homeDepartment: true,
      enrollments: {
        include: {
          program: true,
          protocol: {
            include: {
              items: {
                include: { course: true },
                orderBy: { sortOrder: "asc" },
              },
            },
          },
          attempts: {
            include: { course: true, term: true },
            orderBy: { createdAt: "desc" },
          },
          termStatuses: {
            include: { term: true },
            orderBy: { term: { startDate: "desc" } },
          },
          courseOverrides: {
            include: { course: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  const enrollment = student?.enrollments[0];
  if (!enrollment) {
    return (
      <div className="py-8">
        <p className="text-slate-600">Aktif ÇAP veya Yan Dal kaydı bulunamadı.</p>
      </div>
    );
  }

  // Active term enrolled courses
  const activeTerm = await db.academicTerm.findFirst({
    where: { isCurrent: true },
  });

  const enrolledCourseCodes = new Set<string>();
  const enrolledProtocolItemIds = new Set<string>();
  let enrolledAkts = 0;

  if (activeTerm) {
    // Only count currently ENROLLED (not yet graded) attempts in the active term
    const activeEnrolledAttempts = enrollment.attempts.filter(
      (a) => a.termId === activeTerm.id && a.status === "ENROLLED"
    );
    for (const att of activeEnrolledAttempts) {
      if (att.protocolItemId) enrolledProtocolItemIds.add(att.protocolItemId);
      if (att.course?.code) enrolledCourseCodes.add(att.course.code);
      enrolledAkts += att.course?.akts || 0;
    }
  }

  // Latest coordinator override per course (chronological order)
  const latestOverrideByCourse = new Map<
    string,
    {
      action: string;
      reason: string;
      course: { id: string; code: string; name: string; akts: number };
    }
  >();
  for (const ov of enrollment.courseOverrides) {
    latestOverrideByCourse.set(ov.courseId, {
      action: ov.action,
      reason: ov.reason,
      course: ov.course,
    });
  }

  const protocolCourseIds = new Set(
    enrollment.protocol.items
      .map((i) => i.course?.id)
      .filter((id): id is string => Boolean(id))
  );

  const addedOverrides = Array.from(latestOverrideByCourse.entries())
    .filter(([courseId, ov]) => ov.action === "ADD" && !protocolCourseIds.has(courseId))
    .map(([, ov]) => ov);

  // Calculate Passed & Exempt Courses and AKTS
  const passedOrExemptAttempts = enrollment.attempts.filter(
    (a) => a.status === "PASSED" || a.status === "EXEMPT"
  );
  const completedCourseIds = new Set(passedOrExemptAttempts.map((a) => a.courseId));
  const completedProtocolItemIds = new Set(
    passedOrExemptAttempts
      .map((a) => a.protocolItemId)
      .filter((id): id is string => Boolean(id))
  );

  const isCompletedProtocolItem = (item: (typeof enrollment.protocol.items)[number]) =>
    Boolean((item.course && completedCourseIds.has(item.course.id)) || completedProtocolItemIds.has(item.id));

  const activeProtocolItems = enrollment.protocol.items.filter(
    (item) =>
      isCompletedProtocolItem(item) ||
      !(item.course && latestOverrideByCourse.get(item.course.id)?.action === "REMOVE")
  );

  const protocolPassedAkts = enrollment.protocol.items
    .filter((item) => isCompletedProtocolItem(item))
    .reduce((sum, item) => sum + item.akts, 0);

  const overridePassedAkts = addedOverrides
    .filter((ov) => completedCourseIds.has(ov.course.id))
    .reduce((sum, ov) => sum + ov.course.akts, 0);

  const addedOverrideCourseIds = new Set(addedOverrides.map((ov) => ov.course.id));
  const extraElectiveSeen = new Set<string>();
  let extraElectivePassedAkts = 0;
  for (const att of passedOrExemptAttempts) {
    if (
      !att.protocolItemId &&
      !protocolCourseIds.has(att.courseId) &&
      !addedOverrideCourseIds.has(att.courseId) &&
      !extraElectiveSeen.has(att.courseId)
    ) {
      extraElectiveSeen.add(att.courseId);
      extraElectivePassedAkts += att.course?.akts || 0;
    }
  }

  const passedAkts = protocolPassedAkts + overridePassedAkts + extraElectivePassedAkts;

  const isYandal = enrollment.program.type === "YANDAL";
  const rules = await getProgramRules(isYandal ? "YANDAL" : "CAP");
  const studentAlerts = evaluateStudentRules(
    {
      ...enrollment,
      student: {
        admissionGano: student?.admissionGano,
        admissionSemester: student?.admissionSemester,
      },
    },
    rules
  );

  const ydpRequiredAkts = rules.YANDAL_REQUIRED_AKTS ?? 30;
  const ydpMinCourses = rules.YANDAL_MIN_COURSES ?? 6;
  const completedDistinctCoursesCount = completedCourseIds.size;

  const activeProtocolAkts = activeProtocolItems.reduce((sum, item) => sum + item.akts, 0);
  const overrideAddedAkts = addedOverrides.reduce((sum, ov) => sum + ov.course.akts, 0);
  const capRequiredAkts = rules.CAP_REQUIRED_AKTS ?? enrollment.protocol.totalAkts;
  const overrideDelta =
    enrollment.courseOverrides.length > 0
      ? activeProtocolAkts + overrideAddedAkts - enrollment.protocol.totalAkts
      : 0;
  const poolTotalAkts =
    enrollment.courseOverrides.length > 0
      ? activeProtocolAkts + overrideAddedAkts
      : enrollment.protocol.totalAkts;
  const totalRequiredAkts = isYandal
    ? ydpRequiredAkts
    : Math.max(0, capRequiredAkts + overrideDelta);

  const remainingAkts = Math.max(0, totalRequiredAkts - passedAkts);

  // Check if student has FORM01 generated to link to
  const form01Doc = await db.document.findFirst({
    where: {
      studentId: student.id,
      documentType: "COURSE_FORM_SIGNED",
    },
    orderBy: { uploadedAt: "desc" },
  });

  const statusLabel = formatEnrollmentStatus(enrollment.status, enrollment.program.type);

  const protocolFootnotes = Array.from(
    new Set(
      enrollment.protocol.items
        .map((i) => i.footnoteNo)
        .filter((n): n is number => n !== null && n !== undefined)
    )
  ).sort((a, b) => a - b);

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Page Title & Subtitle */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">İlerleme</h1>
        <div className="flex items-center gap-2 mt-1.5 text-sm text-slate-600">
          <span>
            {enrollment.program.type === "CAP" ? "Çift Anadal" : "Yandal"} ·{" "}
            {student.homeDepartment?.name || "Teknoloji Fakültesi"} → Bilgisayar Mühendisliği · Durum:
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border border-slate-300 text-slate-700 bg-white">
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Academic Rule Warnings Banner (shown to both Coordinator & Student per Directive) */}
      {studentAlerts.length > 0 && (
        <div className="space-y-2">
          {studentAlerts.map((alert, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-lg border text-sm flex items-start gap-3 ${
                alert.level === "Kırmızı"
                  ? "bg-red-50 border-red-200 text-red-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  alert.level === "Kırmızı" ? "text-red-600" : "text-amber-600"
                }`}
              />
              <div>
                <div className="font-semibold">
                  {alert.level === "Kırmızı" ? "Kritik Mevzuat Uyarısı" : "Mevzuat Uyarısı"} [{alert.sourceArticle}]
                </div>
                <p className="text-xs mt-0.5">{alert.text}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {isYandal && (
        <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
          <strong>Yan Dal Tamamlama Şartı (YDP m.5(1)(g)):</strong> Bölümün{" "}
          <strong>{poolTotalAkts} AKTS</strong>&apos;lik ders havuzundan en az{" "}
          <strong>{ydpRequiredAkts} AKTS</strong> ve <strong>{ydpMinCourses} ders</strong>{" "}
          tamamlanmalıdır (Şu ana kadar tamamlanan: <strong>{completedDistinctCoursesCount}/{ydpMinCourses} ders</strong>,{" "}
          <strong>{passedAkts}/{ydpRequiredAkts} AKTS</strong>).
        </div>
      )}

      {/* 4 Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <span className="text-xs text-slate-500 block font-normal">Gerekli</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">
            {totalRequiredAkts} AKTS
          </span>
        </div>

        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <span className="text-xs text-slate-500 block font-normal">Geçilen / Muaf</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">
            {passedAkts} AKTS
          </span>
        </div>

        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <span className="text-xs text-slate-500 block font-normal">Bu dönem kayıtlı</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">
            {enrolledAkts > 0 ? `${enrolledAkts} AKTS` : "—"}
          </span>
        </div>

        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <span className="text-xs text-slate-500 block font-normal">Kalan</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">
            {remainingAkts} AKTS
          </span>
        </div>
      </div>

      {/* Protocol Curriculum Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="py-3 px-4 font-semibold text-slate-900 w-32">Ders kodu</th>
                <th className="py-3 px-4 font-semibold text-slate-900">Ders adı</th>
                <th className="py-3 px-4 font-semibold text-slate-900 w-24">AKTS</th>
                <th className="py-3 px-4 font-semibold text-slate-900 w-28">Harf notu</th>
                <th className="py-3 px-4 font-semibold text-slate-900 w-44">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrollment.protocol.items.map((item) => {
                const course = item.course;
                const courseCode = course?.code;
                const override = course ? latestOverrideByCourse.get(course.id) : undefined;
                const isRemovedByOverride = override?.action === "REMOVE";

                const courseAttempts = enrollment.attempts.filter(
                  (a) => a.protocolItemId === item.id || (courseCode ? a.course.code === courseCode : false)
                );
                const nonWithdrawnAttempts = courseAttempts.filter((a) => a.status !== "WITHDRAWN");
                const latestAttempt = nonWithdrawnAttempts[0];
                const isPassedOrExempt =
                  latestAttempt?.status === "PASSED" || latestAttempt?.status === "EXEMPT";
                const showAsRemoved = isRemovedByOverride && !isPassedOrExempt;

                let pillText = "Henüz alınmadı";
                let letterGradeText = "—";

                if (showAsRemoved) {
                  pillText = "Çıkarıldı (İntibak)";
                } else if (latestAttempt && latestAttempt.status !== "ENROLLED") {
                  letterGradeText = latestAttempt.letterGrade || "—";
                  if (latestAttempt.status === "PASSED") {
                    pillText = "Geçti";
                  } else if (latestAttempt.status === "EXEMPT") {
                    pillText = "Muaf";
                  } else if (latestAttempt.status === "FAILED") {
                    pillText = "Kaldı";
                  }
                } else if (
                  enrolledProtocolItemIds.has(item.id) ||
                  (courseCode && enrolledCourseCodes.has(courseCode)) ||
                  latestAttempt?.status === "ENROLLED"
                ) {
                  pillText = "Kayıtlı";
                }

                return (
                  <tr
                    key={item.id}
                    className={`transition ${showAsRemoved ? "bg-slate-50/70 opacity-60" : "hover:bg-slate-50/70"}`}
                  >
                    <td className="py-3 px-4 text-slate-800 font-mono text-xs">
                      {courseCode || latestAttempt?.course.code || "SEÇMELİ"}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{course ? course.name : item.slotLabel || "Teknik Seçmeli Ders Yuvası"}</span>
                        {item.footnoteNo && (
                          <span
                            title={PROTOCOL_FOOTNOTES[item.footnoteNo] || ""}
                            className="inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
                          >
                            Dipnot {item.footnoteNo}
                          </span>
                        )}
                      </div>
                      {!course && latestAttempt && (
                        <div className="text-[11px] text-blue-700 mt-0.5">
                          Seçilen ders: {latestAttempt.course.code} — {latestAttempt.course.name}
                        </div>
                      )}
                      {isRemovedByOverride && override?.reason && (
                        <div className="text-[11px] text-slate-500 mt-0.5 italic">
                          Gerekçe: {override.reason}
                        </div>
                      )}
                      {courseAttempts.length > 1 && (
                        <div className="mt-1 text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-600">Tekrar:</span>
                          {courseAttempts.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]"
                            >
                              {att.term.academicYear} {att.term.semester === "GUZ" ? "Güz" : "Bahar"}:{" "}
                              <strong>{att.letterGrade || "—"}</strong> (
                              {att.status === "PASSED"
                                ? "Geçti"
                                : att.status === "EXEMPT"
                                ? "Muaf"
                                : att.status === "FAILED"
                                ? "Kaldı"
                                : att.status === "WITHDRAWN"
                                ? "İptal"
                                : "Kayıtlı"}
                              )
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.akts}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{letterGradeText}</td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2.5 py-0.5 rounded text-xs text-slate-700 border border-slate-300 bg-white">
                        {pillText}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {/* Extra courses added individually by Coordinator */}
              {addedOverrides.map((ov) => {
                const attList = enrollment.attempts.filter(
                  (a) => a.courseId === ov.course.id && a.status !== "WITHDRAWN"
                );
                const latest = attList[0];
                const pill =
                  latest?.status === "PASSED"
                    ? "Geçti (Ek Ders)"
                    : latest?.status === "EXEMPT"
                    ? "Muaf (Ek Ders)"
                    : latest?.status === "FAILED"
                    ? "Kaldı (Ek Ders)"
                    : "Koordinatör Ekledi";

                return (
                  <tr key={`ov-${ov.course.id}`} className="bg-amber-50/40 hover:bg-amber-50/70 transition">
                    <td className="py-3 px-4 text-slate-800 font-mono text-xs">{ov.course.code}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">
                      <div>{ov.course.name}</div>
                      <div className="text-[11px] text-amber-800 mt-0.5">
                        Koordinatör İntibak Eklemesi · Gerekçe: {ov.reason}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{ov.course.akts}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">
                      {latest?.letterGrade || "—"}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2.5 py-0.5 rounded text-xs text-amber-900 border border-amber-300 bg-amber-50">
                        {pill}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Protocol Footnotes Exemption Card */}
      {protocolFootnotes.length > 0 && (
        <details className="bg-white rounded-lg border border-amber-200 p-5">
          <summary className="cursor-pointer text-sm font-bold text-slate-900 flex items-center gap-2 select-none">
            <Info className="w-4 h-4 text-amber-600" />
            Protokol Özel Şartlı Ders Muafiyeti Dipnotları ({protocolFootnotes.length} Kural)
          </summary>
          <p className="text-xs text-slate-500 mt-2 mb-3">
            Ana dal bölümünüzden aşağıdaki özel şartlı teknik seçmeli dersleri başarmanız halinde karşılık gelen Bilgisayar Mühendisliği derslerinden muaf sayılabilirsiniz.
          </p>
          <ol className="space-y-1.5 text-xs text-slate-700 bg-amber-50/50 p-3.5 rounded-lg border border-amber-100">
            {protocolFootnotes.map((fn) => (
              <li key={fn} className="leading-relaxed">
                <span className="font-mono font-bold text-amber-900 mr-1.5">[{fn}]</span>
                {PROTOCOL_FOOTNOTES[fn]}
              </li>
            ))}
          </ol>
        </details>
      )}

      {/* Repeated Attempts & Full Course History Card */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Dönemlik Ders Kayıt ve Deneme Geçmişi
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Toplam {enrollment.attempts.length} ders denemesi
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Bir ders birden fazla kez alındığında her deneme; alındığı akademik yıl, dönem, harf notu ve başarı durumuyla birlikte ayrı ayrı izlenir.
        </p>

        {enrollment.attempts.length === 0 ? (
          <p className="text-sm text-slate-400 py-3 text-center">Henüz onaylanmış bir ders denemeniz bulunmuyor.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3">Akademik Dönem</th>
                  <th className="py-2.5 px-3">Ders Kodu</th>
                  <th className="py-2.5 px-3">Ders Adı</th>
                  <th className="py-2.5 px-3">AKTS</th>
                  <th className="py-2.5 px-3">Harf Notu</th>
                  <th className="py-2.5 px-3">Durum</th>
                  <th className="py-2.5 px-3">Kayıt / Dönem Sonu Not Beyanı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {enrollment.attempts.map((att) => {
                  const isPassed = att.status === "PASSED";
                  const isFailed = att.status === "FAILED";
                  const isWithdrawn = att.status === "WITHDRAWN";
                  return (
                    <tr key={att.id} className="hover:bg-slate-50 transition">
                      <td className="py-2.5 px-3 text-slate-700 font-semibold">
                        {att.term.academicYear} {att.term.semester === "GUZ" ? "Güz" : "Bahar"}
                      </td>
                      <td className="py-2.5 px-3 text-blue-900 font-bold">{att.course.code}</td>
                      <td className="py-2.5 px-3 font-sans text-slate-800 font-medium">{att.course.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{att.course.akts}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{att.letterGrade || "—"}</td>
                      <td className="py-2.5 px-3 font-sans">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            isPassed
                              ? "bg-emerald-100 text-emerald-800"
                              : isFailed
                              ? "bg-red-100 text-red-800"
                              : att.status === "EXEMPT"
                              ? "bg-blue-100 text-blue-800"
                              : isWithdrawn
                              ? "bg-slate-200 text-slate-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isPassed
                            ? "Geçti"
                            : isFailed
                            ? "Kaldı"
                            : att.status === "EXEMPT"
                            ? "Muaf"
                            : isWithdrawn
                            ? "İptal Edildi"
                            : "Kayıtlı"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans text-slate-400 text-[11px]">
                        {att.status === "ENROLLED" ? (
                          <div className="space-y-1">
                            <StudentGradeProposalForm
                              attemptId={att.id}
                              defaultGrade={att.proposedLetterGrade}
                            />
                            {att.proposedLetterGrade && (
                              <span className="text-[10px] text-blue-700 font-medium block">
                                Beyan edilen: {att.proposedLetterGrade} (Koordinatör onayı bekliyor)
                              </span>
                            )}
                          </div>
                        ) : att.verifiedBy ? (
                          "Koordinatör Onaylı"
                        ) : (
                          "Kayıtlı"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Link */}
      <div className="pt-1 text-sm text-slate-500">
        <Link
          href={form01Doc ? `/api/documents/${form01Doc.id}/download` : "/ogrenci/ders-secimi"}
          className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
        >
          {isYandal ? "Yan Dal Ders Kayıt Formunu İndir" : "FORM01 indir"}
        </Link>
      </div>
    </div>
  );
}
