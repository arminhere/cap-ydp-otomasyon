import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import { formatEnrollmentStatus } from "@/lib/labels";
import { CourseSelectionClient } from "./CourseSelectionClient";

export default async function StudentCourseSelectionPage() {
  const user = await requireUserWithRole(["STUDENT"]);
  const student = await db.student.findUnique({
    where: { userId: user.id },
    include: {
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
            where: { status: { in: ["PASSED", "EXEMPT"] } },
          },
          courseOverrides: {
            include: { course: true },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  const activeTerm = await db.academicTerm.findFirst({
    where: { isCurrent: true },
  });

  const enrollment = student?.enrollments[0];
  if (!enrollment || !activeTerm || !student) {
    return (
      <div className="py-8">
        <p className="text-slate-600">Aktif dönem veya öğrenci kaydı bulunamadı.</p>
      </div>
    );
  }

  // Already passed/exempt course IDs and protocol item IDs (including fulfilled elective slots)
  const passedCourseIds = new Set(enrollment.attempts.map((a) => a.courseId));
  const completedProtocolItemIds = new Set(
    enrollment.attempts
      .map((a) => a.protocolItemId)
      .filter((id): id is string => Boolean(id))
  );

  // Resolve latest coordinator override per course (chronological order)
  const latestOverrideByCourse = new Map<
    string,
    { action: string; course: { id: string; code: string; name: string; akts: number } }
  >();
  for (const ov of enrollment.courseOverrides) {
    latestOverrideByCourse.set(ov.courseId, {
      action: ov.action,
      course: ov.course,
    });
  }

  // Filter protocol items: passed/exempt courses, fulfilled elective slots, and coordinator-removed courses are hidden
  const availableItems = enrollment.protocol.items
    .filter((item) => {
      if (completedProtocolItemIds.has(item.id)) return false;
      if (item.course && passedCourseIds.has(item.course.id)) return false;
      if (item.course) {
        const ov = latestOverrideByCourse.get(item.course.id);
        if (ov?.action === "REMOVE") return false;
      }
      return true;
    })
    .map((item) => ({
      id: item.id,
      code: item.course?.code || "SEÇMELİ",
      name: item.course
        ? item.course.name
        : item.slotLabel || "Teknik Seçmeli Ders Yuvası",
      akts: item.akts,
      isElectiveSlot: !item.course,
      isOverrideOnly: false,
      recommendedSemester: item.recommendedSemester as number | null,
    }));

  // Append coordinator ADD overrides not already passed or in protocol
  const listedCourseIds = new Set(
    enrollment.protocol.items
      .map((i) => i.course?.id)
      .filter((id): id is string => Boolean(id))
  );

  Array.from(latestOverrideByCourse.entries()).forEach(([courseId, ov]) => {
    if (
      ov.action === "ADD" &&
      !passedCourseIds.has(courseId) &&
      !listedCourseIds.has(courseId)
    ) {
      availableItems.push({
        id: `override-${courseId}`,
        code: ov.course.code,
        name: `${ov.course.name} (Koordinatör Ekledi)`,
        akts: ov.course.akts,
        isElectiveSlot: false,
        isOverrideOnly: true,
        recommendedSemester: null,
      });
    }
  });

  const catalogCourses = await db.course.findMany({
    where: { isActive: true },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      akts: true,
    },
  });

  const currentRequest = await db.courseSelectionRequest.findFirst({
    where: {
      enrollmentId: enrollment.id,
      termId: activeTerm.id,
    },
    orderBy: { createdAt: "desc" },
    include: {
      items: true,
    },
  });

  const initialSelectedIds = currentRequest
    ? currentRequest.items.map((i) =>
        i.protocolItemId ? i.protocolItemId : `override-${i.courseId}`
      )
    : [];

  const electiveSlotIdSet = new Set(
    enrollment.protocol.items.filter((item) => !item.course).map((item) => item.id)
  );
  const initialElectiveCourseMap: Record<string, string> = {};
  if (currentRequest) {
    for (const reqItem of currentRequest.items) {
      if (reqItem.protocolItemId && electiveSlotIdSet.has(reqItem.protocolItemId)) {
        initialElectiveCourseMap[reqItem.protocolItemId] = reqItem.courseId;
      }
    }
  }

  const now = new Date();
  const isWindowOpen =
    now >= activeTerm.selectionOpenAt && now <= activeTerm.selectionCloseAt;
  const canSubmit = enrollment.status === "ACTIVE" && isWindowOpen;
  let blockedReason: string | null = null;
  if (enrollment.status !== "ACTIVE") {
    blockedReason =
      "Program kaydınız aktif olmadığı için ders seçimi gönderilemez (durum: " +
      formatEnrollmentStatus(enrollment.status) +
      ").";
  } else if (!isWindowOpen) {
    blockedReason = `Ders seçimi penceresi (${new Date(activeTerm.selectionOpenAt).toLocaleDateString("tr-TR")} – ${new Date(activeTerm.selectionCloseAt).toLocaleDateString("tr-TR")}) dışındasınız.`;
  }

  const excludedElectiveCourseIds = Array.from(
    new Set([...Array.from(listedCourseIds), ...Array.from(passedCourseIds)])
  );

  const semesterName = activeTerm.semester === "GUZ" ? "Güz" : "Bahar";

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Title & Subtitle */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Ders Seç</h1>
        <p className="text-sm text-slate-500 mt-1">
          Dönem: {activeTerm.academicYear} · {semesterName} · Seçim son tarihi:{" "}
          {new Date(activeTerm.selectionCloseAt).toLocaleDateString("tr-TR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>

      {/* Main Table, Actions & Catalog Search */}
      <CourseSelectionClient
        studentId={student.id}
        enrollmentId={enrollment.id}
        termId={activeTerm.id}
        activeSemester={activeTerm.semester}
        items={availableItems}
        initialSelectedIds={initialSelectedIds}
        initialElectiveCourseMap={initialElectiveCourseMap}
        excludedElectiveCourseIds={excludedElectiveCourseIds}
        requestStatus={currentRequest?.status || null}
        decisionNote={currentRequest?.decisionNote || null}
        isApproved={currentRequest?.status === "APPROVED"}
        canSubmit={canSubmit}
        blockedReason={blockedReason}
        form01DocId={currentRequest?.formDocumentId}
        isYandal={enrollment.program.type === "YANDAL"}
        catalogCourses={catalogCourses}
      />
    </div>
  );
}
