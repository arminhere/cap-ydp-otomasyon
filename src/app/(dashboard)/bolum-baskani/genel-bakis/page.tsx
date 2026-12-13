import { requireUserWithRole } from "@/lib/session";
import { db } from "@/lib/db";
import { evaluateStudentRules, getProgramRules } from "@/lib/rules";
import {
  DepartmentHeadPanoClient,
  DocumentRow,
  RiskStudent,
} from "./DepartmentHeadPanoClient";

export default async function DepartmentHeadOverviewPage() {
  await requireUserWithRole(["DEPARTMENT_HEAD"]);

  const activeCapCount = await db.programEnrollment.count({
    where: {
      status: "ACTIVE",
      program: { type: "CAP" },
    },
  });

  const activeYdpCount = await db.programEnrollment.count({
    where: {
      status: "ACTIVE",
      program: { type: "YANDAL" },
    },
  });

  const pendingDocCount = await db.document.count({
    where: { approvalStatus: "PENDING" },
  });

  const pendingSelCount = await db.courseSelectionRequest.count({
    where: { status: "SUBMITTED" },
  });

  const pendingCount = pendingDocCount + pendingSelCount;

  // Rules from database
  const [capRules, ydpRules] = await Promise.all([
    getProgramRules("CAP"),
    getProgramRules("YANDAL"),
  ]);

  // Fetch risky students using official rule evaluation
  const students = await db.student.findMany({
    include: {
      enrollments: {
        include: {
          program: true,
          termStatuses: {
            orderBy: { createdAt: "desc" },
            take: 2,
            include: { term: true },
          },
        },
      },
    },
  });

  const riskStudents: RiskStudent[] = [];
  for (const s of students) {
    const enrollment = s.enrollments[0];
    if (!enrollment) continue;

    const progType = enrollment.program.type === "CAP" ? "ÇAP" : "Yan Dal";
    const statusLabel =
      enrollment.status === "ACTIVE"
        ? "Aktif"
        : enrollment.status === "REMOVED"
        ? "Silinme bekliyor"
        : enrollment.status === "FROZEN"
        ? "Donduruldu"
        : "Aktif";

    const applicableRules = enrollment.program.type === "YANDAL" ? ydpRules : capRules;
    const studentAlerts = evaluateStudentRules(enrollment, applicableRules);

    if (studentAlerts.length > 0) {
      const primaryAlert =
        studentAlerts.find((a) => a.level === "Kırmızı") || studentAlerts[0];

      riskStudents.push({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        programType: progType,
        status: statusLabel as "Silinme bekliyor" | "Aktif",
        warning: primaryAlert.level,
        reason: `${primaryAlert.text} (${primaryAlert.sourceArticle})`,
      });
    }
  }

  const riskyCount = riskStudents.length;

  // Documents & Approval status
  const recentDocs = await db.document.findMany({
    take: 10,
    orderBy: { uploadedAt: "desc" },
    include: { student: true },
  });

  const documents: DocumentRow[] = recentDocs.map((d) => ({
    id: d.id,
    studentName: `${d.student.firstName} ${d.student.lastName}`,
    docType:
      d.documentType === "TRANSCRIPT"
        ? "Transkript"
        : d.documentType === "COURSE_FORM_SIGNED"
        ? "İmzalı FORM01"
        : "İmzalı protokol",
    dateStr: new Date(d.uploadedAt).toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "short",
    }),
    status:
      d.approvalStatus === "APPROVED"
        ? "Onaylandı"
        : d.approvalStatus === "REJECTED"
        ? "Reddedildi"
        : "Beklemede",
    downloadUrl: `/api/documents/${d.id}/download`,
  }));

  return (
    <DepartmentHeadPanoClient
      activeCapCount={activeCapCount}
      activeYdpCount={activeYdpCount}
      riskyCount={riskyCount}
      pendingCount={pendingCount}
      riskStudents={riskStudents}
      documents={documents}
    />
  );
}
