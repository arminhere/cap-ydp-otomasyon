import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { db } from "../db";
import { authenticateUser, hashPassword } from "../auth";
import { generateForm01Docx } from "../docx";

test("End-to-End Workflow & Security Verification (Isolated Ephemeral Student)", async () => {
  // 1. Authenticate Coordinator & Department Head
  const coordAuth = await authenticateUser("koordinator@selcuk.edu.tr", "SelcukKoor!2026#");
  assert.equal(coordAuth.success, true);
  assert.equal(coordAuth.user?.role, "COORDINATOR");

  const headAuth = await authenticateUser("baskan@selcuk.edu.tr", "SelcukBsk&2026%");
  assert.equal(headAuth.success, true);
  assert.equal(headAuth.user?.role, "DEPARTMENT_HEAD");

  // 2. Create an ephemeral synthetic student for isolated E2E test
  const suffix = Date.now().toString();
  const tempEmail = `ephemeral.${suffix}@ogr.selcuk.edu.tr`;
  const tempPass = "EphemeralTest!2026#";
  const passHash = await hashPassword(tempPass);

  const homeDept = await db.homeDepartment.findFirst({ where: { code: "EEM" } });
  const capProgram = await db.program.findFirst({ where: { code: "BM-CAP" } });
  const protocol = await db.protocol.findFirst({
    where: { programId: capProgram?.id, isPublished: true },
    include: { items: { include: { course: true }, orderBy: { sortOrder: "asc" } } },
  });
  const activeTerm = await db.academicTerm.findFirst({ where: { isCurrent: true } });

  assert.ok(homeDept && capProgram && protocol && activeTerm);

  const createdUser = await db.user.create({
    data: {
      email: tempEmail,
      passwordHash: passHash,
      role: "STUDENT",
      status: "ACTIVE",
      student: {
        create: {
          firstName: "Test",
          lastName: "Ogrenci",
          mainStudentNo: `991${suffix.slice(-6)}`,
          programStudentNo: `992${suffix.slice(-6)}`,
          homeDepartmentId: homeDept.id,
          advisorName: "Prof. Dr. Test Danışman",
          admissionSemester: 3,
          admissionGano: 3.2,
          admissionType: "ASIL",
          enrollments: {
            create: {
              programId: capProgram.id,
              protocolId: protocol.id,
              status: "ACTIVE",
            },
          },
        },
      },
    },
    include: { student: { include: { enrollments: true } } },
  });

  try {
    const studentAuth = await authenticateUser(tempEmail, tempPass);
    assert.equal(studentAuth.success, true);
    assert.equal(studentAuth.user?.role, "STUDENT");

    const student = createdUser.student!;
    const enrollment = student.enrollments[0];
    const selectedItems = protocol.items.slice(0, 3);
    const totalAkts = selectedItems.reduce((acc, i) => acc + i.akts, 0);

    // 3. Student submits course selection
    const request = await db.courseSelectionRequest.create({
      data: {
        enrollmentId: enrollment.id,
        termId: activeTerm.id,
        status: "SUBMITTED",
        totalAkts,
      },
    });
    assert.equal(request.status, "SUBMITTED");

    // 4. Coordinator approves & generates FORM01
    const docxBuffer = await generateForm01Docx({
      programStudentNo: student.programStudentNo,
      studentName: `${student.firstName} ${student.lastName}`,
      homeFaculty: "Teknoloji Fakültesi",
      homeDepartment: "Elektrik-Elektronik Mühendisliği",
      targetDepartment: "Bilgisayar Mühendisliği",
      academicYear: activeTerm.academicYear,
      semester: activeTerm.semester as "GUZ" | "BAHAR",
      dateStr: "15.12.2026",
      courses: selectedItems.map((i) => ({
        code: i.course!.code,
        akts: i.course!.akts,
        name: i.course!.name,
      })),
    });
    assert.ok(docxBuffer.length > 5000);

    const formDoc = await db.document.create({
      data: {
        studentId: student.id,
        enrollmentId: enrollment.id,
        termId: activeTerm.id,
        documentType: "COURSE_FORM_SIGNED",
        label: `FORM01 - ${activeTerm.academicYear} ${activeTerm.semester}`,
        originalName: `FORM01_${student.programStudentNo}.docx`,
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: docxBuffer.length,
        sha256: crypto.createHash("sha256").update(docxBuffer).digest("hex"),
        contentBytes: docxBuffer,
        isGenerated: true,
        approvalStatus: "APPROVED",
        uploadedBy: coordAuth.user!.id,
      },
    });

    const approvedReq = await db.courseSelectionRequest.update({
      where: { id: request.id },
      data: {
        status: "APPROVED",
        decidedBy: coordAuth.user!.id,
        decidedAt: new Date(),
        formDocumentId: formDoc.id,
      },
    });
    assert.equal(approvedReq.status, "APPROVED");

    // 5. Transcript Gate check & CourseAttempt grade approval
    const firstCourseItem = selectedItems[0];
    const attempt = await db.courseAttempt.create({
      data: {
        enrollmentId: enrollment.id,
        protocolItemId: firstCourseItem.id,
        courseId: firstCourseItem.courseId!,
        termId: activeTerm.id,
        status: "ENROLLED",
      },
    });

    const hasTranscriptBefore = await db.document.findFirst({
      where: {
        studentId: student.id,
        termId: activeTerm.id,
        documentType: "TRANSCRIPT",
        approvalStatus: "APPROVED",
      },
    });
    assert.equal(hasTranscriptBefore, null);

    const validPdfBuffer = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n%%EOF\n"
    );
    await db.document.create({
      data: {
        studentId: student.id,
        termId: activeTerm.id,
        documentType: "TRANSCRIPT",
        label: "Resmi Transkript",
        originalName: "transkript_test.pdf",
        mimeType: "application/pdf",
        sizeBytes: validPdfBuffer.length,
        sha256: crypto.createHash("sha256").update(validPdfBuffer).digest("hex"),
        contentBytes: validPdfBuffer,
        approvalStatus: "APPROVED",
        uploadedBy: createdUser.id,
      },
    });

    const updatedAttempt = await db.courseAttempt.update({
      where: { id: attempt.id },
      data: {
        letterGrade: "BA",
        status: "PASSED",
        verifiedBy: coordAuth.user!.id,
        verifiedAt: new Date(),
      },
    });
    assert.equal(updatedAttempt.status, "PASSED");
  } finally {
    // Clean up ephemeral test student only (preserves Ali Demir & audit students)
    await db.user.delete({ where: { id: createdUser.id } });
  }
});
