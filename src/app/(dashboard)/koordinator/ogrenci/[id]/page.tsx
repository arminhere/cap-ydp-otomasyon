import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import {
  BookOpen,
  FileText,
  MessageSquare,
  Award,
  Download,
  AlertTriangle,
  Lock,
  PlusCircle,
  Shield,
  ShieldCheck,
  ArrowLeft,
  History,
  Paperclip,
  Layers,
} from "lucide-react";
import { DeleteStudentButton } from "@/components/DeleteStudentButton";
import { DocumentUploadForm, GradeEntryRowForm, TermGanoForm } from "@/components/ActionFeedbackForms";
import {
  AdminDecisionForm,
  CoordinatorNoteForm,
  CreateDocumentRequestForm,
  DocumentReviewActions,
  MessageComposerForm,
  RefreshOnUnreadCleared,
  RetroactiveAttemptForm,
  StudentCourseOverrideForm,
  ToggleAnaDalGraduatedButton,
} from "@/components/InteractiveActionForms";
import {
  PROTOCOL_FOOTNOTES,
  RULE_KEY_LABELS,
  formatAdmissionType,
  formatEnrollmentStatus,
  formatSemester,
} from "@/lib/labels";
import { evaluateStudentRules, getProgramRules } from "@/lib/rules";
import { requireUserWithRole } from "@/lib/session";

export default async function CoordinatorStudentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const actor = await requireUserWithRole(["COORDINATOR"]);
  const student = await db.student.findUnique({
    where: { id: params.id },
    include: {
      user: true,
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
          ruleEvaluations: {
            include: { term: true },
            orderBy: { evaluatedAt: "desc" },
            take: 10,
          },
          courseOverrides: {
            include: { course: true },
            orderBy: { createdAt: "desc" },
          },
        },
      },
      documents: {
        orderBy: { uploadedAt: "desc" },
      },
      documentRequests: {
        orderBy: { createdAt: "desc" },
      },
      messageThreads: {
        include: {
          messages: {
            include: { sender: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!student) {
    notFound();
  }

  const enrollment = student.enrollments[0];
  const activeTerm = await db.academicTerm.findFirst({ where: { isCurrent: true } });
  const allTerms = await db.academicTerm.findMany({ orderBy: { startDate: "desc" } });
  const allCourses = await db.course.findMany({ where: { isActive: true }, orderBy: { code: "asc" } });
  const thread = student.messageThreads[0];
  const supersededDocIds = new Set(
    student.documents
      .map((d) => d.supersedesId)
      .filter((id): id is string => Boolean(id))
  );

  let clearedUnreadCount = 0;
  if (thread) {
    const cleared = await db.message.updateMany({
      where: {
        threadId: thread.id,
        senderId: { not: actor.id },
        isRead: false,
      },
      data: { isRead: true },
    });
    clearedUnreadCount = cleared.count;
  }

  const isYandal = enrollment?.program.type === "YANDAL";
  const rules = enrollment
    ? await getProgramRules(isYandal ? "YANDAL" : "CAP")
    : null;
  const liveAlerts =
    enrollment && rules
      ? evaluateStudentRules(
          {
            ...enrollment,
            student: {
              admissionGano: student.admissionGano,
              admissionSemester: student.admissionSemester,
            },
          },
          rules
        )
      : [];

  // Protocol Curriculum & AKTS Summary computation
  const latestOverrideByCourse = new Map<
    string,
    {
      action: string;
      reason: string;
      course: { id: string; code: string; name: string; akts: number };
    }
  >();
  if (enrollment) {
    // courseOverrides are ordered desc; iterate oldest-to-newest to find latest state
    for (const ov of [...enrollment.courseOverrides].reverse()) {
      latestOverrideByCourse.set(ov.courseId, {
        action: ov.action,
        reason: ov.reason,
        course: ov.course,
      });
    }
  }

  const protocolCourseIds = new Set(
    enrollment?.protocol.items
      .map((i) => i.course?.id)
      .filter((id): id is string => Boolean(id)) ?? []
  );

  const addedOverrides = Array.from(latestOverrideByCourse.entries())
    .filter(([courseId, ov]) => ov.action === "ADD" && !protocolCourseIds.has(courseId))
    .map(([, ov]) => ov);

  const passedOrExemptAttempts =
    enrollment?.attempts.filter((a) => a.status === "PASSED" || a.status === "EXEMPT") ?? [];
  const completedCourseIds = new Set(passedOrExemptAttempts.map((a) => a.courseId));
  const completedProtocolItemIds = new Set(
    passedOrExemptAttempts.map((a) => a.protocolItemId).filter((id): id is string => Boolean(id))
  );

  const activeProtocolItems =
    enrollment?.protocol.items.filter(
      (item) =>
        Boolean(
          (item.course && completedCourseIds.has(item.course.id)) ||
            completedProtocolItemIds.has(item.id)
        ) ||
        !(item.course && latestOverrideByCourse.get(item.course.id)?.action === "REMOVE")
    ) ?? [];

  const protocolPassedAkts =
    enrollment?.protocol.items
      .filter(
        (item) =>
          (item.course && completedCourseIds.has(item.course.id)) ||
          completedProtocolItemIds.has(item.id)
      )
      .reduce((sum, item) => sum + item.akts, 0) ?? 0;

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

  const enrolledCourseCodes = new Set<string>();
  const enrolledProtocolItemIds = new Set<string>();
  let enrolledAkts = 0;
  if (enrollment && activeTerm) {
    for (const att of enrollment.attempts) {
      if (att.termId === activeTerm.id && att.status === "ENROLLED") {
        if (att.protocolItemId) enrolledProtocolItemIds.add(att.protocolItemId);
        if (att.course?.code) enrolledCourseCodes.add(att.course.code);
        enrolledAkts += att.course?.akts || 0;
      }
    }
  }

  const ydpRequiredAkts = rules?.YANDAL_REQUIRED_AKTS ?? 30;
  const ydpMinCourses = rules?.YANDAL_MIN_COURSES ?? 6;
  const completedDistinctCoursesCount = completedCourseIds.size;

  const activeProtocolAkts = activeProtocolItems.reduce((sum, item) => sum + item.akts, 0);
  const overrideAddedAkts = addedOverrides.reduce((sum, ov) => sum + ov.course.akts, 0);
  const capRequiredAkts = rules?.CAP_REQUIRED_AKTS ?? enrollment?.protocol.totalAkts ?? 135;
  const overrideDelta =
    enrollment && enrollment.courseOverrides.length > 0
      ? activeProtocolAkts + overrideAddedAkts - enrollment.protocol.totalAkts
      : 0;
  const poolTotalAkts = enrollment
    ? enrollment.courseOverrides.length > 0
      ? activeProtocolAkts + overrideAddedAkts
      : enrollment.protocol.totalAkts
    : 0;
  const totalRequiredAkts = isYandal
    ? ydpRequiredAkts
    : Math.max(0, capRequiredAkts + overrideDelta);
  const remainingAkts = Math.max(0, totalRequiredAkts - passedAkts);

  const protocolFootnotes = enrollment
    ? Array.from(
        new Set(
          enrollment.protocol.items
            .map((i) => i.footnoteNo)
            .filter((n): n is number => n !== null && n !== undefined)
        )
      ).sort((a, b) => a - b)
    : [];

  const statusBadge =
    enrollment?.status === "ACTIVE"
      ? { label: "Aktif", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" }
      : enrollment?.status === "FROZEN"
      ? { label: "Donduruldu (İzinli)", bg: "bg-blue-50 text-blue-700 border-blue-200" }
      : enrollment?.status === "REMOVAL_PENDING"
      ? { label: "Silinme Bekliyor", bg: "bg-amber-50 text-amber-800 border-amber-200" }
      : enrollment?.status === "REMOVED"
      ? { label: "Kaydı Silindi", bg: "bg-red-50 text-red-700 border-red-200" }
      : enrollment?.status === "COMPLETED"
      ? {
          label: isYandal ? "Sertifika Hak Kazandı" : "Mezun / Tamamlandı",
          bg: "bg-purple-50 text-purple-700 border-purple-200",
        }
      : enrollment?.status === "WITHDRAWN"
      ? { label: "Ayrıldı", bg: "bg-slate-100 text-slate-700 border-slate-300" }
      : {
          label: formatEnrollmentStatus(enrollment?.status),
          bg: "bg-slate-100 text-slate-700 border-slate-300",
        };

  return (
    <div className="space-y-6">
      <RefreshOnUnreadCleared hasCleared={clearedUnreadCount > 0} />
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link
          href="/koordinator/ogrenciler"
          className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-blue-600 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Öğrenci Kütüğüne Dön
        </Link>
        <span className="text-slate-300">/</span>
        <span className="text-slate-500 font-medium">
          {student.firstName} {student.lastName} ({student.programStudentNo})
        </span>
      </div>

      {/* Student Profile Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold text-xl">
            {student.firstName[0]}{student.lastName[0]}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {student.firstName} {student.lastName}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusBadge.bg}`}>
                {statusBadge.label}
              </span>
              {student.user.status === "DISABLED" && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border bg-slate-200 text-slate-700 border-slate-300">
                  Hesap Pasif (Giriş Kapalı)
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {isYandal ? "Yan Dal No:" : "ÇAP No:"}{" "}
              <span className="font-mono font-medium text-slate-800">{student.programStudentNo}</span> | Ana Dal No:{" "}
              <span className="font-mono font-medium text-slate-800">{student.mainStudentNo}</span>
            </p>
            {enrollment?.statusReason && (
              <p className="text-xs text-slate-600 mt-1 italic">
                İdari Karar Dayanağı: {enrollment.statusReason}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-200 font-medium">
            Bölüm: {student.homeDepartment.name}
          </span>
          <span className="px-3 py-1 bg-purple-50 text-purple-700 rounded-lg border border-purple-200 font-medium">
            Danışman: {student.advisorName}
          </span>
          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 font-medium">
            Kabul GANO: {student.admissionGano.toFixed(2)} ({formatAdmissionType(student.admissionType)})
          </span>
        </div>
      </div>

      {/* Live Regulation Warnings Banner */}
      {enrollment && (
        liveAlerts.length > 0 ? (
          <div
            className={`rounded-xl border p-4 space-y-2.5 shadow-sm ${
              liveAlerts.some((a) => a.level === "Kırmızı")
                ? "bg-red-50/90 border-red-200"
                : "bg-amber-50/90 border-amber-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    liveAlerts.some((a) => a.level === "Kırmızı")
                      ? "text-red-600"
                      : "text-amber-600"
                  }`}
                />
                Canlı Mevzuat ve Yönerge Uyarıları ({liveAlerts.length})
              </h2>
              <span className="text-[11px] font-medium text-slate-600">
                Sistem uyarır; idari karar koordinatör yetkisindedir.
              </span>
            </div>
            <div className="space-y-2 text-xs">
              {liveAlerts.map((alert, idx) => (
                <div
                  key={`${alert.sourceArticle}-${idx}`}
                  className="flex flex-wrap items-start gap-2 bg-white/80 rounded-lg px-3 py-2 border border-slate-200/80"
                >
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] border shrink-0 ${
                      alert.level === "Kırmızı"
                        ? "bg-red-100 text-red-800 border-red-300"
                        : "bg-amber-100 text-amber-800 border-amber-300"
                    }`}
                  >
                    {alert.level === "Kırmızı" ? "Kırmızı Uyarı" : "Sarı Uyarı"}
                  </span>
                  <span className="font-semibold text-slate-800">[{alert.sourceArticle}]</span>
                  <span className="text-slate-700 leading-relaxed">{alert.text}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
            <span className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Canlı Mevzuat Durumu: Öğrenci mevcut aktif yönerge kurallarına uygundur (açık uyarı yok).
            </span>
            <span className="text-[11px] text-emerald-700">
              Boş dönem serisi: {enrollment.emptyTermStreak}
            </span>
          </div>
        )
      )}

      {/* Tabs Container */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Protocol Summary, Course Attempts & Grade Verification */}
        <div className="lg:col-span-2 space-y-6">
          {/* Protocol Curriculum Checklist & Completed / Remaining AKTS Summary */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-selcuk-blue" /> Protokol Müfredatı ve AKTS Özeti
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {enrollment.protocol.name} (Sürüm {enrollment.protocol.version}.0)
                  </p>
                </div>
                {isYandal && (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-800">
                    Yan Dal Şartı: {completedDistinctCoursesCount}/{ydpMinCourses} ders · {passedAkts}/{ydpRequiredAkts} AKTS (Havuz: {poolTotalAkts} AKTS)
                  </span>
                )}
              </div>

              {/* 4 Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Gerekli Yük</span>
                  <span className="text-lg font-bold text-slate-900 mt-0.5 block">
                    {totalRequiredAkts} AKTS
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                  <span className="text-emerald-700 block">Geçilen / Muaf</span>
                  <span className="text-lg font-bold text-emerald-900 mt-0.5 block">
                    {passedAkts} AKTS
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
                  <span className="text-amber-800 block">Bu Dönem Kayıtlı</span>
                  <span className="text-lg font-bold text-amber-900 mt-0.5 block">
                    {enrolledAkts > 0 ? `${enrolledAkts} AKTS` : "—"}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200">
                  <span className="text-blue-800 block">Kalan Yük</span>
                  <span className="text-lg font-bold text-blue-900 mt-0.5 block">
                    {remainingAkts} AKTS
                  </span>
                </div>
              </div>

              <details className="rounded-lg border border-slate-200 bg-slate-50/50">
                <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-blue-700 hover:underline select-none">
                  Protokol Ders Listesi, Seçmeli Yuvalar ve Muafiyet Durumunu Göster ({enrollment.protocol.items.length + addedOverrides.length} Kalem)
                </summary>
                <div className="overflow-x-auto bg-white border-t border-slate-200">
                  <table className="min-w-full text-left text-xs divide-y divide-slate-100">
                    <thead className="bg-slate-50 text-slate-600 font-semibold">
                      <tr>
                        <th className="px-3 py-2">Sıra</th>
                        <th className="px-3 py-2">Kod</th>
                        <th className="px-3 py-2">Ders Adı / Seçmeli Yuvası</th>
                        <th className="px-3 py-2">AKTS</th>
                        <th className="px-3 py-2">Not</th>
                        <th className="px-3 py-2">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {enrollment.protocol.items.map((item) => {
                        const course = item.course;
                        const override = course ? latestOverrideByCourse.get(course.id) : undefined;
                        const isRemoved = override?.action === "REMOVE";
                        const matchingAttempts = enrollment.attempts.filter(
                          (a) => a.protocolItemId === item.id || (course ? a.courseId === course.id : false)
                        );
                        const latestAtt = matchingAttempts.find((a) => a.status !== "WITHDRAWN");
                        const isPassedOrExempt =
                          latestAtt?.status === "PASSED" || latestAtt?.status === "EXEMPT";
                        const showAsRemoved = isRemoved && !isPassedOrExempt;

                        let statusText = "Henüz alınmadı";
                        let gradeText = "—";
                        let badgeCls = "bg-slate-100 text-slate-600";

                        if (showAsRemoved) {
                          statusText = "Çıkarıldı (İntibak)";
                          badgeCls = "bg-slate-200 text-slate-600";
                        } else if (latestAtt && latestAtt.status !== "ENROLLED") {
                          gradeText = latestAtt.letterGrade || "—";
                          if (latestAtt.status === "PASSED") {
                            statusText = "Geçti";
                            badgeCls = "bg-emerald-100 text-emerald-800";
                          } else if (latestAtt.status === "EXEMPT") {
                            statusText = "Muaf";
                            badgeCls = "bg-blue-100 text-blue-800";
                          } else if (latestAtt.status === "FAILED") {
                            statusText = "Kaldı";
                            badgeCls = "bg-red-100 text-red-800";
                          }
                        } else if (
                          enrolledProtocolItemIds.has(item.id) ||
                          (course && enrolledCourseCodes.has(course.code)) ||
                          latestAtt?.status === "ENROLLED"
                        ) {
                          statusText = "Kayıtlı";
                          badgeCls = "bg-amber-100 text-amber-800";
                        }

                        return (
                          <tr key={item.id} className={showAsRemoved ? "opacity-60 bg-slate-50" : ""}>
                            <td className="px-3 py-2 font-mono text-slate-400">{item.sortOrder}</td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                              {course?.code || latestAtt?.course.code || "SEÇMELİ"}
                            </td>
                            <td className="px-3 py-2 text-slate-800">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium">
                                  {course ? course.name : item.slotLabel || "Teknik Seçmeli Ders Yuvası"}
                                </span>
                                {item.footnoteNo && (
                                  <span
                                    title={PROTOCOL_FOOTNOTES[item.footnoteNo] || ""}
                                    className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
                                  >
                                    Dipnot {item.footnoteNo}
                                  </span>
                                )}
                              </div>
                              {!course && latestAtt && (
                                <div className="text-[11px] text-blue-700">
                                  Seçilen: {latestAtt.course.code} — {latestAtt.course.name}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 font-bold text-blue-700">{item.akts}</td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">{gradeText}</td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls}`}>
                                {statusText}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {addedOverrides.map((ov) => {
                        const att = enrollment.attempts.find(
                          (a) => a.courseId === ov.course.id && a.status !== "WITHDRAWN"
                        );
                        return (
                          <tr key={`add-${ov.course.id}`} className="bg-blue-50/30">
                            <td className="px-3 py-2 font-mono text-blue-600">+</td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">{ov.course.code}</td>
                            <td className="px-3 py-2 text-slate-800">
                              {ov.course.name}{" "}
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
                                Ek İntibak
                              </span>
                            </td>
                            <td className="px-3 py-2 font-bold text-blue-700">{ov.course.akts}</td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                              {att?.letterGrade || "—"}
                            </td>
                            <td className="px-3 py-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                                {att?.status === "PASSED"
                                  ? "Geçti"
                                  : att?.status === "EXEMPT"
                                  ? "Muaf"
                                  : att?.status === "FAILED"
                                  ? "Kaldı"
                                  : att?.status === "ENROLLED"
                                  ? "Kayıtlı"
                                  : "Eklendi"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {protocolFootnotes.length > 0 && (
                    <div className="p-3 bg-amber-50/60 border-t border-amber-200 text-[11px] text-slate-700 space-y-1">
                      <div className="font-bold text-amber-900">Dipnot Muafiyet Kuralları:</div>
                      {protocolFootnotes.map((fn) => (
                        <div key={fn}>
                          <strong className="font-mono text-amber-900">[{fn}]</strong>{" "}
                          {PROTOCOL_FOOTNOTES[fn]}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 mb-4">
              <BookOpen className="w-5 h-5 text-blue-600" /> Ders Kayıt ve Deneme Geçmişi (Not Girişi)
            </h2>

            {enrollment?.attempts.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Öğrencinin henüz onaylanmış bir ders kaydı bulunmamaktadır.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 space-y-4">
                {enrollment?.attempts.map((att) => (
                  <div key={att.id} className="pt-4 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-800">
                        {att.course.code} - {att.course.name} ({att.course.akts} AKTS)
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Dönem: {att.term.academicYear} {formatSemester(att.term.semester)} | Durum:{" "}
                        <span className={`font-semibold ${
                          att.status === "PASSED"
                            ? "text-emerald-600"
                            : att.status === "FAILED"
                            ? "text-red-600"
                            : att.status === "WITHDRAWN"
                            ? "text-slate-500"
                            : "text-amber-600"
                        }`}>
                          {att.status === "PASSED"
                            ? "GEÇTİ"
                            : att.status === "FAILED"
                            ? "KALDI"
                            : att.status === "EXEMPT"
                            ? "MUAF"
                            : att.status === "WITHDRAWN"
                            ? "İPTAL EDİLDİ"
                            : "KAYITLI"}
                        </span>
                        {att.letterGrade && ` (Harf Notu: ${att.letterGrade})`}
                        {att.proposedLetterGrade && att.status === "ENROLLED" && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                            Öğrenci Beyanı: {att.proposedLetterGrade}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Grade Update Form */}
                    {att.status !== "WITHDRAWN" && (
                      <GradeEntryRowForm
                        attemptId={att.id}
                        defaultGrade={att.letterGrade || att.proposedLetterGrade || "AA"}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Retroactive Course Attempt Entry Form */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-emerald-600" /> Geriye Dönük Ders / Not Kaydı Ekle (Mevcut Öğrenci İntibakı)
            </h2>
            <p className="text-xs text-slate-500">
              Daha önce bölüme kabul edilmiş öğrencilerin geçmiş dönemlerde aldığı dersler ve notlar onay kilidine takılmadan koordinatör tarafından geriye dönük işlenebilir.
            </p>

            {enrollment && (
              <RetroactiveAttemptForm
                enrollmentId={enrollment.id}
                courses={allCourses.map((c) => ({
                  id: c.id,
                  code: c.code,
                  name: c.name,
                  akts: c.akts,
                }))}
                terms={allTerms.map((t) => ({
                  id: t.id,
                  academicYear: t.academicYear,
                  semester: t.semester,
                }))}
                electiveSlots={enrollment.protocol.items
                  .filter((i) => !i.course)
                  .map((i) => ({
                    id: i.id,
                    label: i.slotLabel || "Teknik Seçmeli Ders Yuvası",
                    akts: i.akts,
                    footnoteNo: i.footnoteNo,
                  }))}
              />
            )}
          </div>

          {/* Coordinator Course Customization Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-700" /> Öğrenciye Özel Ders Ekle / Çıkar (İntibak Özelleştirme)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Öğrencinin protokol müfredatına ek ders tanımlayın veya intibak nedeniyle gerekçeli olarak ders çıkarın.
                </p>
              </div>

              <StudentCourseOverrideForm
                enrollmentId={enrollment.id}
                courses={allCourses.map((c) => ({
                  id: c.id,
                  code: c.code,
                  name: c.name,
                  akts: c.akts,
                }))}
              />

              {enrollment.courseOverrides.length > 0 && (
                <div className="divide-y divide-slate-100 text-xs">
                  {enrollment.courseOverrides.map((ov) => (
                    <div key={ov.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-800">{ov.course.code}</span>{" "}
                        <span className="font-medium text-slate-700">{ov.course.name}</span>
                        <div className="text-slate-500 mt-0.5">
                          Gerekçe: {ov.reason} · Tarih: {new Date(ov.effectiveAt).toLocaleDateString("tr-TR")}
                        </div>
                      </div>
                      <span
                        className={`self-start sm:self-center px-2 py-0.5 rounded font-bold text-[10px] ${
                          ov.action === "ADD"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {ov.action === "ADD" ? "EKLENDİ" : "ÇIKARILDI"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Documents & Trackable Document Requests Section */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-600" /> Öğrenci Belge Arşivi ve Belge Talepleri
            </h2>

            {/* Coordinator Direct Document Upload */}
            <div className="p-4 bg-blue-50/40 rounded-lg border border-blue-200/80 space-y-3">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Koordinatör Doğrudan Belge Yükle (Resmi Yazı / Karar / Transkript)
              </h3>
              <DocumentUploadForm
                mode="main"
                studentId={student.id}
                terms={allTerms.map((t) => ({
                  id: t.id,
                  academicYear: t.academicYear,
                  semester: t.semester,
                }))}
              />
            </div>

            {/* Trackable Document Request Creation Form */}
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Ek Belge Talebi Oluştur
              </h3>
              <CreateDocumentRequestForm studentId={student.id} />

              {student.documentRequests.length > 0 && (
                <div className="divide-y divide-slate-200 pt-2 text-xs">
                  {student.documentRequests.map((req) => {
                    const reqBadge =
                      req.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : req.status === "REJECTED"
                        ? "bg-red-100 text-red-800"
                        : req.status === "UPLOADED"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-amber-100 text-amber-800";
                    const reqLabel =
                      req.status === "APPROVED"
                        ? "ONAYLANDI"
                        : req.status === "REJECTED"
                        ? "REDDEDİLDİ"
                        : req.status === "UPLOADED"
                        ? "YÜKLENDİ"
                        : "İSTENDİ";
                    return (
                      <div key={req.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-800">{req.title}</span>
                          {req.dueDate && (
                            <span className="text-slate-400 ml-2">
                              (Son Tarih: {new Date(req.dueDate).toLocaleDateString("tr-TR")})
                            </span>
                          )}
                          {req.note && <p className="text-slate-500 text-[11px]">{req.note}</p>}
                        </div>
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 ${reqBadge}`}>
                          {reqLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {student.documents.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">Henüz yüklenmiş bir belge yok.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {student.documents.map((doc) => (
                  <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-800 flex flex-wrap items-center gap-2">
                        {doc.label}
                        {supersededDocIds.has(doc.id) ? (
                          <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-slate-200 text-slate-700">
                            Eski Sürüm (Arşiv)
                          </span>
                        ) : doc.supersedesId ? (
                          <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-blue-100 text-blue-800">
                            Güncel Sürüm
                          </span>
                        ) : null}
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                          doc.approvalStatus === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : doc.approvalStatus === "REJECTED"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-800"
                        }`}>
                          {doc.approvalStatus === "APPROVED" ? "ONAYLANDI" : doc.approvalStatus === "REJECTED" ? "REDDEDİLDİ" : "BEKLİYOR"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {doc.originalName} ({Math.round(doc.sizeBytes / 1024)} KB) · {new Date(doc.uploadedAt).toLocaleDateString("tr-TR")}
                      </div>
                      {doc.reviewNote && (
                        <div className="text-xs text-red-600 mt-1 italic">
                          Ret Gerekçesi: {doc.reviewNote}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded border border-blue-200 transition"
                        title="İndir"
                      >
                        <Download className="w-4 h-4" />
                      </a>

                      {doc.approvalStatus === "PENDING" && (
                        <DocumentReviewActions docId={doc.id} compact />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Term GANO Entry & Regulation Check Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <Award className="w-5 h-5 text-selcuk-blue" /> Dönemlik GANO Girişi ve Mevzuat Kontrolü
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Öğrencinin onaylı resmi transkriptindeki dönem sonu ana dal ve ÇAP/YDP GANO değerlerini girin. Sistem o an geçerli yönerge kurallarına göre otomatik uyarı ve tarihsel değerlendirme kaydı üretir.
                </p>
              </div>
              <TermGanoForm
                enrollmentId={enrollment.id}
                terms={allTerms.map((t) => ({
                  id: t.id,
                  academicYear: t.academicYear,
                  semester: t.semester,
                }))}
              />
            </div>
          )}

          {/* Historical Immutable Rule Evaluation Snapshots */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                  <History className="w-5 h-5 text-purple-600" /> Tarihsel Mevzuat Değerlendirme Kütüğü
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Her GANO kaydında o tarihte geçerli olan yönerge eşikleri, sürümleri ve madde numaraları dondurularak saklanır. Sonradan yapılan kural değişiklikleri geçmiş değerlendirmeleri etkilemez.
                </p>
              </div>

              {enrollment.ruleEvaluations.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Henüz kaydedilmiş bir tarihsel mevzuat değerlendirmesi bulunmamaktadır.
                </p>
              ) : (
                <div className="space-y-3">
                  {enrollment.ruleEvaluations.map((snap) => {
                    let parsedAlerts: Array<{ level: string; text: string; sourceArticle: string }> = [];
                    let parsedRules: Record<string, { value: number; version: number; sourceArticle: string }> = {};
                    try {
                      parsedAlerts = JSON.parse(snap.alertsJson);
                    } catch {
                      parsedAlerts = [];
                    }
                    try {
                      parsedRules = JSON.parse(snap.rulesSnapshotJson);
                    } catch {
                      parsedRules = {};
                    }

                    const levelClass =
                      snap.highestLevel === "KIRMIZI"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : snap.highestLevel === "SARI"
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200";

                    const levelText =
                      snap.highestLevel === "KIRMIZI"
                        ? "Kırmızı Uyarı"
                        : snap.highestLevel === "SARI"
                        ? "Sarı Uyarı"
                        : "Uygun";

                    return (
                      <div key={snap.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-slate-800">
                            {snap.term ? `${snap.term.academicYear} ${formatSemester(snap.term.semester)}` : "Genel Değerlendirme"}
                            <span className="text-slate-400 font-normal ml-2">
                              · {new Date(snap.evaluatedAt).toLocaleString("tr-TR")}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded font-bold border ${levelClass}`}>
                            {levelText}
                          </span>
                        </div>

                        <div className="text-slate-600 flex flex-wrap gap-3">
                          <span>Ana Dal GANO: <strong className="text-slate-900">{snap.mainGano !== null ? snap.mainGano.toFixed(2) : "—"}</strong></span>
                          <span>ÇAP/YDP GANO: <strong className="text-slate-900">{snap.programGano !== null ? snap.programGano.toFixed(2) : "—"}</strong></span>
                          <span>Boş Dönem Serisi: <strong className="text-slate-900">{snap.emptyTermStreak}</strong></span>
                        </div>

                        {parsedAlerts.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {parsedAlerts.map((a, idx) => (
                              <li key={idx} className="text-slate-700">
                                • <strong>[{a.sourceArticle}]</strong> {a.text}
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="pt-1.5 border-t border-slate-200/80 text-[11px] text-slate-500 flex flex-wrap gap-2">
                          <span className="font-semibold text-slate-600">Kullanılan Kural Sürümleri:</span>
                          {Object.entries(parsedRules)
                            .filter(([key]) =>
                              enrollment.program.type === "CAP"
                                ? !key.startsWith("YANDAL_")
                                : key.startsWith("YANDAL_") || key === "MAX_EMPTY_TERMS_DISMISSAL"
                            )
                            .map(([key, meta]) => (
                              <span key={key} className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-sans text-[11px]">
                                <strong>{RULE_KEY_LABELS[key] || key}:</strong> {meta.value} (v{meta.version}, {meta.sourceArticle})
                              </span>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Administrative Decisions, Private Notes & Messages */}
        <div className="space-y-6">
          {/* Administrative Decision Card */}
          {enrollment && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" /> İdari Karar ve Durum Yönetimi
              </h2>
              <p className="text-xs text-slate-500">
                Sistem mevzuat eşiklerine göre uyarı üretir; mezuniyet, sertifika, kayıt dondurma veya ilişik kesme kararlarını gerekçesiyle koordinatör onaylar.
              </p>

              {/* Ana Dal Graduation Verification Toggle (ÇAP m.8(1)(ç) / YDP m.7(8)) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 block">
                    Ana Dal Mezuniyet Şartı
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {enrollment.anaDalGraduated
                      ? "Ana daldan mezuniyeti doğrulanmıştır (Mezuniyet/Sertifika kararı verilebilir)."
                      : "Ana daldan mezuniyet henüz doğrulanmadı (ÇAP m.8(1)(ç) / YDP m.7(8))."}
                  </span>
                </div>
                <ToggleAnaDalGraduatedButton
                  enrollmentId={enrollment.id}
                  anaDalGraduated={enrollment.anaDalGraduated}
                />
              </div>

              <AdminDecisionForm
                enrollmentId={enrollment.id}
                currentStatus={enrollment.status}
                currentReason={enrollment.statusReason}
                isYandal={isYandal}
              />
            </div>
          )}

          {/* Private Coordinator Note (Email L25: "Öğrenci görmez") */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" /> Koordinatör Özel Notu
            </h2>
            <p className="text-xs text-slate-500">
              Bu not yalnızca koordinatör tarafından görülebilir; öğrenci paneline hiçbir şekilde yansımaz.
            </p>

            <CoordinatorNoteForm
              studentId={student.id}
              defaultNote={student.coordinatorNote}
            />
          </div>

          {/* Messages Card */}
          <div id="mesajlar" className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 flex flex-col h-[400px]">
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 mb-3">
              <MessageSquare className="w-5 h-5 text-purple-600" /> Öğrenci ile Yazışma
            </h2>

            <div className="flex-1 overflow-y-auto space-y-3 p-2 bg-slate-50 rounded-lg border border-slate-100 text-xs">
              {!thread || thread.messages.length === 0 ? (
                <p className="text-slate-400 text-center py-6">Henüz bir mesaj bulunmuyor.</p>
              ) : (
                thread.messages.map((m) => {
                  const isCoord = m.sender.role === "COORDINATOR";
                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg max-w-[85%] ${
                        isCoord
                          ? "ml-auto bg-blue-600 text-white"
                          : "mr-auto bg-white border border-slate-200 text-slate-800"
                      }`}
                    >
                      <p>{m.body}</p>
                      {m.attachmentDocumentId && (
                        <a
                          href={`/api/documents/${m.attachmentDocumentId}/download`}
                          className={`mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold underline ${
                            isCoord
                              ? "bg-blue-700 text-blue-100 hover:text-white"
                              : "bg-slate-100 text-blue-700 hover:text-blue-900"
                          }`}
                        >
                          <Paperclip className="w-3 h-3" /> Ekli Dosyayı İndir
                        </a>
                      )}
                      <span className={`block text-[9px] mt-1 ${isCoord ? "text-blue-200" : "text-slate-400"}`}>
                        {new Date(m.createdAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <MessageComposerForm
              targetStudentId={student.id}
              subject="Danışmanlık Yazışması"
              placeholder="Öğrenciye mesaj yazın..."
              variant="coordinator"
            />
          </div>

          {/* Archival: Soft-delete only (no records ever physically deleted) */}
          <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Kayıt Arşivleme (Pasife Alma)
            </h2>
            {student.user.status === "DISABLED" ? (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                Bu öğrencinin hesabı şu anda <strong>pasif (arşivde)</strong> durumdadır ve sisteme girişi kapalıdır. Hatalı işlem veya kurul kararı ile geri almak için yukarıdaki <strong>İdari Karar ve Durum Yönetimi</strong> kartından durumu gerekçesiyle <strong>Aktif</strong> (veya <strong>Donduruldu</strong>) olarak güncelleyebilirsiniz.
              </div>
            ) : (
              <>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Yönerge gereği hiçbir akademik kayıt fiziksel olarak silinmez. Bu işlem öğrenci hesabını pasife alır, program kaydını sonlandırır ve tüm geçmişi denetim günlüğünde korur.
                </p>
                <div className="pt-1">
                  <DeleteStudentButton
                    studentId={student.id}
                    studentName={`${student.firstName} ${student.lastName}`}
                    redirectTo="/koordinator/ogrenciler"
                    variant="card"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
