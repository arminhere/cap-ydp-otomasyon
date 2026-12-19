import crypto from "crypto";
import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

type SeedProtocolItem = {
  id: string;
  courseId: string;
  akts: number;
  code: string;
  name: string;
};

function toPdfAscii(text: string): string {
  const map: Record<string, string> = {
    ğ: "g",
    Ğ: "G",
    ü: "u",
    Ü: "U",
    ş: "s",
    Ş: "S",
    ı: "i",
    İ: "I",
    ö: "o",
    Ö: "O",
    ç: "c",
    Ç: "C",
    "–": "-",
    "—": "-",
    "·": "-",
  };
  return text
    .split("")
    .map((ch) => map[ch] ?? (ch.charCodeAt(0) < 128 ? ch : "?"))
    .join("")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function createSamplePdfBuffer(title: string, lines: string[]): Buffer {
  const streamLines = [
    "BT",
    "/F1 14 Tf",
    "50 770 Td",
    `(${toPdfAscii(title)}) Tj`,
    "/F1 10 Tf",
    "0 -24 Td",
  ];
  for (const line of lines) {
    streamLines.push(`(${toPdfAscii(line)}) Tj`);
    streamLines.push("0 -16 Td");
  }
  streamLines.push("ET");
  const contentStream = streamLines.join("\n") + "\n";
  const contentLength = Buffer.byteLength(contentStream, "latin1");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${contentLength} >>\nstream\n${contentStream}endstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}

function escapeXml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function injectCellText(
  tcXml: string,
  text: string,
  bold: boolean = false,
  center: boolean = false
): string {
  const safeText = escapeXml(text);
  const boldTag = bold ? "<w:b/>" : "";
  const runXml = `<w:r><w:rPr>${boldTag}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${safeText}</w:t></w:r>`;

  const pSelfMatch = tcXml.match(/(<w:p\b[^>]*?)\/>/);
  if (pSelfMatch && pSelfMatch.index !== undefined) {
    const pTag = pSelfMatch[1];
    const jcXml = center ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : "";
    return (
      tcXml.slice(0, pSelfMatch.index) +
      `${pTag}>${jcXml}${runXml}</w:p>` +
      tcXml.slice(pSelfMatch.index + pSelfMatch[0].length)
    );
  }

  const closeIdx = tcXml.indexOf("</w:p>");
  if (closeIdx !== -1) {
    return tcXml.slice(0, closeIdx) + runXml + tcXml.slice(closeIdx);
  }

  return tcXml;
}

function populateCourseRow(
  rowXml: string,
  course: { code: string; akts: number; name: string }
): string {
  const cells = rowXml.match(/<w:tc[\s>][\s\S]*?<\/w:tc>/g);
  if (!cells || cells.length < 3) return rowXml;

  const c1 = injectCellText(cells[0], course.code, true);
  const c2 = injectCellText(cells[1], String(course.akts), false, true);
  const c3 = injectCellText(cells[2], course.name, false);

  return rowXml
    .replace(cells[0], () => c1)
    .replace(cells[1], () => c2)
    .replace(cells[2], () => c3);
}

function generateSeedForm01Docx(data: {
  programStudentNo: string;
  studentName: string;
  homeFaculty: string;
  homeDepartment: string;
  academicYear: string;
  semester: "GUZ" | "BAHAR";
  dateStr: string;
  courses: Array<{ code: string; akts: number; name: string }>;
}): Buffer {
  const templatePath = path.join(
    process.cwd(),
    "documents",
    "FORM01 - Ders Kayıt Formu_04062026120421.docx"
  );
  if (!fs.existsSync(templatePath)) {
    throw new Error(`FORM01 template not found at: ${templatePath}`);
  }

  const content = fs.readFileSync(templatePath, "binary");
  const zip = new PizZip(content);
  let docXml = zip.file("word/document.xml")?.asText();
  if (!docXml) {
    throw new Error("Invalid DOCX: word/document.xml missing");
  }

  const safeStudentNo = escapeXml(data.programStudentNo);
  const safeStudentName = escapeXml(data.studentName);
  const safeHomeFaculty = escapeXml(data.homeFaculty);
  const safeHomeDept = escapeXml(data.homeDepartment);
  const safeTargetDept = escapeXml("Bilgisayar Mühendisliği");
  const safeDateStr = escapeXml(data.dateStr);
  const safeAcademicYear = escapeXml(data.academicYear);

  docXml = docXml.replace(
    /(Öğrenci No[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeStudentNo}</w:t></w:r>`
  );
  docXml = docXml.replace(
    /(Adı Soyadı[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeStudentName}</w:t></w:r>`
  );
  docXml = docXml.replace(
    /(ANADAL[\s\S]*?Fakültesi:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeHomeFaculty}</w:t></w:r>`
  );

  let deptMatchCount = 0;
  docXml = docXml.replace(
    /(Bölümü\/Anabilim Dalı:<\/w:t><\/w:r>)/g,
    (_m, g1) => {
      deptMatchCount++;
      const val = deptMatchCount === 1 ? safeHomeDept : safeTargetDept;
      return `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${val}</w:t></w:r>`;
    }
  );

  docXml = docXml.replace(
    /(Tarih[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> ${safeDateStr}</w:t></w:r>`
  );
  docXml = docXml.replace(/20…-20…/g, () => safeAcademicYear);

  if (data.semester === "GUZ") {
    docXml = docXml.replace(
      /(<w:t>Güz<\/w:t>[\s\S]*?<w:sdt>[\s\S]*?<w14:checked w14:val=")0("[\s\S]*?<w:t>)☐(<\/w:t>)/,
      "$11$2☑$3"
    );
  } else {
    docXml = docXml.replace(
      /(<w:t[^>]*>\s*Bahar:\s*<\/w:t>[\s\S]*?<w:sdt>[\s\S]*?<w14:checked w14:val=")0("[\s\S]*?<w:t>)☐(<\/w:t>)/,
      "$11$2☑$3"
    );
  }

  const rowRegex = /<w:tr[\s>][\s\S]*?<\/w:tr>/g;
  const rows = docXml.match(rowRegex);
  if (rows && rows.length >= 20) {
    const slotCount = 14;
    const baseInsertLimit = Math.min(slotCount, data.courses.length);
    for (let i = 0; i < baseInsertLimit; i++) {
      const rowIndex = 5 + i;
      if (rowIndex < rows.length) {
        const oldRow = rows[rowIndex];
        const updatedRow = populateCourseRow(oldRow, data.courses[i]);
        docXml = docXml.replace(oldRow, () => updatedRow);
      }
    }
  }

  zip.file("word/document.xml", docXml);
  return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
}

function sha256Hex(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function getRequiredItem(
  map: Map<string, SeedProtocolItem>,
  code: string,
  label: string
): SeedProtocolItem {
  const item = map.get(code);
  if (!item) {
    throw new Error(`Missing protocol item ${code} in ${label}`);
  }
  return item;
}

async function ensureDocument(params: {
  studentId: string;
  enrollmentId?: string;
  termId?: string;
  documentType: string;
  label: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  isGenerated?: boolean;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  uploadedBy: string;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  reviewNote?: string | null;
}) {
  const existing = await prisma.document.findFirst({
    where: {
      studentId: params.studentId,
      termId: params.termId ?? null,
      documentType: params.documentType,
    },
  });
  if (existing) return existing;

  return prisma.document.create({
    data: {
      studentId: params.studentId,
      enrollmentId: params.enrollmentId ?? null,
      termId: params.termId ?? null,
      documentType: params.documentType,
      label: params.label,
      originalName: params.originalName,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256: sha256Hex(params.buffer),
      contentBytes: params.buffer,
      isGenerated: Boolean(params.isGenerated),
      approvalStatus: params.approvalStatus,
      uploadedBy: params.uploadedBy,
      reviewedBy: params.reviewedBy ?? null,
      reviewedAt: params.reviewedAt ?? null,
      reviewNote: params.reviewNote ?? null,
    },
  });
}

async function main() {
  console.log("Starting database seed with synthetic data...");

  const [
    coordPasswordHash,
    headPasswordHash,
    aliPasswordHash,
    zeynepPasswordHash,
    mertPasswordHash,
    elifPasswordHash,
    canPasswordHash,
  ] = await Promise.all([
    bcrypt.hash("SelcukKoor!2026#", 12),
    bcrypt.hash("SelcukBsk&2026%", 12),
    bcrypt.hash("SelcukOgr@2026$", 12),
    bcrypt.hash("SelcukZyn!2026#", 12),
    bcrypt.hash("SelcukMrt@2026$", 12),
    bcrypt.hash("SelcukElf%2026&", 12),
    bcrypt.hash("SelcukCan*2026!", 12),
  ]);

  // 1. Create Coordinator User
  const coordinator = await prisma.user.upsert({
    where: { email: "koordinator@selcuk.edu.tr" },
    update: {
      passwordHash: coordPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "koordinator@selcuk.edu.tr",
      passwordHash: coordPasswordHash,
      role: "COORDINATOR",
      status: "ACTIVE",
    },
  });
  console.log("Coordinator user ready:", coordinator.email);

  // 2. Create Department Head User
  const departmentHead = await prisma.user.upsert({
    where: { email: "baskan@selcuk.edu.tr" },
    update: {
      passwordHash: headPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "baskan@selcuk.edu.tr",
      passwordHash: headPasswordHash,
      role: "DEPARTMENT_HEAD",
      status: "ACTIVE",
    },
  });
  console.log("Department Head user ready:", departmentHead.email);

  // 3. Create Home Department (Elektrik-Elektronik Mühendisliği)
  const homeDept = await prisma.homeDepartment.upsert({
    where: { code: "EEM" },
    update: {},
    create: {
      code: "EEM",
      name: "Elektrik-Elektronik Mühendisliği",
      faculty: "Teknoloji Fakültesi",
      allowedFor: "BOTH",
    },
  });

  // 4. Create Programs (CAP and YANDAL)
  const capProgram = await prisma.program.upsert({
    where: { code: "BM-CAP" },
    update: {},
    create: {
      code: "BM-CAP",
      name: "Bilgisayar Mühendisliği Çift Ana Dal Programı",
      type: "CAP",
    },
  });

  const yandalProgram = await prisma.program.upsert({
    where: { code: "BM-YDP" },
    update: {},
    create: {
      code: "BM-YDP",
      name: "Bilgisayar Mühendisliği Yan Dal Programı",
      type: "YANDAL",
    },
  });

  // 5. Create Configurable Program Rules (from Yönerge)
  const ruleDefs = [
    // ÇAP Rules
    {
      programId: capProgram.id,
      ruleKey: "MIN_ENTRY_GANO",
      value: 2.75,
      description: "ÇAP Başvuru için asgari ana dal GANO şartı",
      sourceArticle: "ÇAP m.5(d)",
    },
    {
      programId: capProgram.id,
      ruleKey: "DISMISSAL_GANO_WARNING",
      value: 2.50,
      description: "Ana dal GANO bir defaya mahsus düşebilecek asgari sınır",
      sourceArticle: "ÇAP m.9(e)",
    },
    {
      programId: capProgram.id,
      ruleKey: "GRADUATION_MIN_GANO",
      value: 2.72,
      description: "Mezuniyet ve kalıcı ilişik kesme eşiği",
      sourceArticle: "ÇAP m.8(c) / m.9(e)",
    },
    {
      programId: capProgram.id,
      ruleKey: "MAX_EMPTY_TERMS_DISMISSAL",
      value: 2,
      description: "Üst üste ders alınmayan azami dönem sayısı (ilişik kesme)",
      sourceArticle: "ÇAP m.9(d)",
    },
    {
      programId: capProgram.id,
      ruleKey: "GANO_WARNING_MARGIN",
      value: 0.15,
      description: "Uyarı eşiğine yaklaşma bildirim payı",
      sourceArticle: "ÇAP m.9(e)",
    },
    {
      programId: capProgram.id,
      ruleKey: "CAP_REQUIRED_AKTS",
      value: 135,
      description: "ÇAP mezuniyeti için asgari toplam AKTS yükü",
      sourceArticle: "ÇAP Protokol",
    },
    {
      programId: capProgram.id,
      ruleKey: "CAP_MIN_ENTRY_SEMESTER",
      value: 3,
      description: "ÇAP başvurusu yapılabilecek en erken lisans yarıyılı",
      sourceArticle: "ÇAP m.5(1)(f)",
    },
    {
      programId: capProgram.id,
      ruleKey: "CAP_MAX_ENTRY_SEMESTER",
      value: 5,
      description: "ÇAP başvurusu yapılabilecek en geç lisans yarıyılı (4 yıllık)",
      sourceArticle: "ÇAP m.5(1)(f)",
    },
    {
      programId: capProgram.id,
      ruleKey: "CAP_MAX_DURATION_YEARS",
      value: 7,
      description: "ÇAP azami öğrenim süresi (yıl)",
      sourceArticle: "2547 m.44(c) / ÇAP m.8(1)(d)",
    },
    // YDP Rules
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MIN_ENTRY_GANO",
      value: 2.50,
      description: "Yan Dal başvurusu için asgari ana dal GANO şartı",
      sourceArticle: "YDP m.5(1)(d)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MIN_ENTRY_SEMESTER",
      value: 3,
      description: "Yan Dal başvurusu yapılabilecek en erken lisans yarıyılı",
      sourceArticle: "YDP m.5(1)(ç)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MAX_ENTRY_SEMESTER",
      value: 6,
      description: "Yan Dal başvurusu yapılabilecek en geç lisans yarıyılı",
      sourceArticle: "YDP m.5(1)(ç)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MAIN_GANO_DISMISSAL",
      value: 2.30,
      description: "Yan Dal ana dal GANO asgari devam şartı",
      sourceArticle: "YDP m.7(5)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_PROGRAM_GANO_DISMISSAL",
      value: 2.00,
      description: "Yan Dal programı asgari dönem GANO şartı",
      sourceArticle: "YDP m.7(6)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "MAX_EMPTY_TERMS_DISMISSAL",
      value: 2,
      description: "Yan Dal üst üste ders alınmayan azami dönem sayısı",
      sourceArticle: "YDP m.7(4)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_REQUIRED_AKTS",
      value: 30,
      description: "Yan Dal sertifikası için öğrencinin tamamlaması gereken asgari AKTS yükü (Bölüm havuzu ≥ 60 AKTS)",
      sourceArticle: "YDP m.5(1)(g)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MIN_COURSES",
      value: 6,
      description: "Yan Dal sertifikası için asgari ders sayısı",
      sourceArticle: "YDP m.5(1)(g)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_MAX_EXTRA_TERMS",
      value: 2,
      description: "Ana dal mezuniyeti sonrası Yan Dal tamamlama azami ek yarıyıl sayısı",
      sourceArticle: "YDP m.7(9)",
    },
    {
      programId: yandalProgram.id,
      ruleKey: "YANDAL_LOW_GANO_CONSECUTIVE_TERMS",
      value: 2,
      description: "Yan Dal program GANO'sunun alt sınırın altında kalabileceği ardışık dönem limiti",
      sourceArticle: "YDP m.7(6)",
    },
  ];

  for (const r of ruleDefs) {
    await prisma.programRule.upsert({
      where: { programId_ruleKey: { programId: r.programId, ruleKey: r.ruleKey } },
      update: { description: r.description, sourceArticle: r.sourceArticle },
      create: {
        programId: r.programId,
        ruleKey: r.ruleKey,
        value: r.value,
        version: 1,
        description: r.description,
        sourceArticle: r.sourceArticle,
      },
    });
    if (r.ruleKey === "YANDAL_REQUIRED_AKTS") {
      await prisma.programRule.updateMany({
        where: {
          programId: yandalProgram.id,
          ruleKey: "YANDAL_REQUIRED_AKTS",
          version: 1,
          value: 60,
        },
        data: { value: 30 },
      });
    }
  }

  // 6. Create Computer Engineering Courses
  const courseList = [
    { code: "3301156", name: "BİLGİSAYAR MÜHENDİSLİĞİNE GİRİŞ", akts: 4 },
    { code: "3301351", name: "NESNEYE YÖNELİK PROG. DİLİ", akts: 4 },
    { code: "3301352", name: "İŞLETİM SİSTEMLERİ", akts: 4 },
    { code: "3301354", name: "VERİ YAPILARI VE UYGULAMALARI", akts: 4 },
    { code: "3301452", name: "PROGRAMLAMA DİLİ-2", akts: 4 },
    { code: "3301454", name: "VERİ TABANI YÖNETİM SİSTEMLERİ", akts: 5 },
    { code: "3301455", name: "YAZILIM MÜHENDİSLİĞİ", akts: 4 },
    { code: "3301456", name: "MOBİL PROGRAMLAMA", akts: 4 },
    { code: "3301552", name: "PROGRAMLAMA DİLİ-3", akts: 5 },
    { code: "3301553", name: "VERİ HABERLEŞMESİ VE AĞLAR", akts: 5 },
    { code: "3301651", name: "YAPAY ZEKA", akts: 4 },
    { code: "3301652", name: "OTOMATA TEORİSİ VE BİÇİMSEL DİLLER", akts: 4 },
    { code: "3301653", name: "GÖRÜNTÜ İŞLEME", akts: 4 },
    { code: "3301654", name: "MÜHENDİSLİK TASARIMI", akts: 6 },
    { code: "3301751", name: "BİLGİSAYAR MÜHENDİSLİĞİ UYGULAMALARI", akts: 4 },
    { code: "3301752", name: "BİLGİSAYAR MİMARİSİ ve ORGANİZASYONU", akts: 4 },
    { code: "3301753", name: "VERİ BİLİMİ", akts: 4 },
    { code: "3301851", name: "İŞLETMEDE MESLEKİ EĞİTİM", akts: 20 },
    { code: "3301852", name: "STAJ 1", akts: 5 },
    { code: "3301853", name: "STAJ 2", akts: 5 },
    // Seçmeli yuvaları için temsil dersler
    { code: "3301561", name: "Sinyal İşleme", akts: 4 },
    { code: "3301568", name: "Veri Madenciliği", akts: 4 },
    { code: "3301663", name: "Gömülü Sistemler", akts: 4 },
    { code: "3301665", name: "Robotik", akts: 4 },
    { code: "3301770", name: "Veri İletişim Teknikleri", akts: 4 },
  ];

  const dbCourses: Record<string, any> = {};
  for (const c of courseList) {
    const created = await prisma.course.upsert({
      where: { code: c.code },
      update: { name: c.name, akts: c.akts },
      create: { code: c.code, name: c.name, akts: c.akts },
    });
    dbCourses[c.code] = created;
  }
  console.log("Computer Engineering course catalog seeded.");

  // 7. Create EEM -> BM Protocol (135 AKTS)
  const protocol = await prisma.protocol.upsert({
    where: {
      programId_homeDepartmentId_version: {
        programId: capProgram.id,
        homeDepartmentId: homeDept.id,
        version: 1,
      },
    },
    update: { isPublished: true, totalAkts: 135 },
    create: {
      programId: capProgram.id,
      homeDepartmentId: homeDept.id,
      name: "Elektrik-Elektronik Mühendisliği -> Bilgisayar Mühendisliği ÇAP Protokolü",
      validFromYear: 2024,
      version: 1,
      totalAkts: 135,
      isPublished: true,
      publishedAt: new Date(),
    },
  });

  // Only create protocol items if not already populated
  const existingItemsCount = await prisma.protocolItem.count({ where: { protocolId: protocol.id } });

  const protocolItemsData = [
    { code: "3301156", sem: 1, akts: 4, fn: null },
    { code: "3301351", sem: 3, akts: 4, fn: null },
    { code: "3301352", sem: 3, akts: 4, fn: null },
    { code: "3301354", sem: 3, akts: 4, fn: 1 },
    { code: "3301452", sem: 4, akts: 4, fn: null },
    { code: "3301454", sem: 4, akts: 5, fn: null },
    { code: "3301455", sem: 4, akts: 4, fn: null },
    { code: "3301456", sem: 4, akts: 4, fn: null },
    { code: "3301552", sem: 5, akts: 5, fn: null },
    { code: "3301553", sem: 5, akts: 5, fn: null },
    { slot: "5. YARIYIL TEKNİK SEÇMELİ DERS", sem: 5, akts: 4, fn: 2 },
    { slot: "5. YARIYIL TEKNİK SEÇMELİ DERS", sem: 5, akts: 4, fn: 3 },
    { slot: "5. YARIYIL TEKNİK SEÇMELİ DERS", sem: 5, akts: 4, fn: null },
    { code: "3301651", sem: 6, akts: 4, fn: 4 },
    { code: "3301652", sem: 6, akts: 4, fn: null },
    { code: "3301653", sem: 6, akts: 4, fn: 5 },
    { code: "3301654", sem: 6, akts: 6, fn: null },
    { slot: "6. YARIYIL TEKNİK SEÇMELİ DERS", sem: 6, akts: 4, fn: 6 },
    { slot: "6. YARIYIL TEKNİK SEÇMELİ DERS", sem: 6, akts: 4, fn: 7 },
    { slot: "6. YARIYIL TEKNİK SEÇMELİ DERS", sem: 6, akts: 4, fn: null },
    { code: "3301751", sem: 7, akts: 4, fn: null },
    { code: "3301752", sem: 7, akts: 4, fn: null },
    { code: "3301753", sem: 7, akts: 4, fn: null },
    { slot: "7. YARIYIL TEKNİK SEÇMELİ DERS", sem: 7, akts: 4, fn: 8 },
    { slot: "7. YARIYIL TEKNİK SEÇMELİ DERS", sem: 7, akts: 4, fn: null },
    { code: "3301851", sem: 8, akts: 20, fn: null },
    { code: "3301852", sem: 8, akts: 5, fn: null },
    { code: "3301853", sem: 8, akts: 5, fn: null },
  ];

  if (existingItemsCount === 0) {
    let sortIndex = 1;
    for (const item of protocolItemsData) {
      await prisma.protocolItem.create({
        data: {
          protocolId: protocol.id,
          itemType: item.code ? "COURSE" : "ELECTIVE_SLOT",
          courseId: item.code ? dbCourses[item.code]?.id : null,
          slotLabel: item.slot ?? null,
          akts: item.akts,
          recommendedSemester: item.sem,
          footnoteNo: item.fn,
          sortOrder: sortIndex++,
        },
      });
    }
    console.log("EEM -> BM Protocol created with 28 items (135 AKTS).");
  }

  // 7b. Create EEM -> BM Yan Dal (YDP) Protocol Pool (64 AKTS >= 60 AKTS pool per YDP m.5(1)(g))
  const ydpProtocol = await prisma.protocol.upsert({
    where: {
      programId_homeDepartmentId_version: {
        programId: yandalProgram.id,
        homeDepartmentId: homeDept.id,
        version: 1,
      },
    },
    update: { isPublished: true, totalAkts: 64 },
    create: {
      programId: yandalProgram.id,
      homeDepartmentId: homeDept.id,
      name: "Elektrik-Elektronik Mühendisliği -> Bilgisayar Mühendisliği Yan Dal Ders Havuzu (En az 30 AKTS & 6 Ders)",
      validFromYear: 2024,
      version: 1,
      totalAkts: 64,
      isPublished: true,
      publishedAt: new Date(),
    },
  });

  const existingYdpItemsCount = await prisma.protocolItem.count({ where: { protocolId: ydpProtocol.id } });
  const ydpItemsData = [
    { code: "3301156", sem: 3, akts: 4 },
    { code: "3301351", sem: 3, akts: 4 },
    { code: "3301352", sem: 3, akts: 4 },
    { code: "3301354", sem: 3, akts: 4 },
    { code: "3301452", sem: 4, akts: 4 },
    { code: "3301454", sem: 4, akts: 5 },
    { code: "3301455", sem: 4, akts: 4 },
    { code: "3301456", sem: 4, akts: 4 },
    { code: "3301552", sem: 5, akts: 5 },
    { code: "3301651", sem: 6, akts: 4 },
    { code: "3301652", sem: 6, akts: 4 },
    { code: "3301653", sem: 6, akts: 4 },
    { code: "3301654", sem: 6, akts: 6 },
    { code: "3301752", sem: 7, akts: 4 },
    { code: "3301753", sem: 7, akts: 4 },
  ];

  if (existingYdpItemsCount === 0) {
    let sortIndex = 1;
    for (const item of ydpItemsData) {
      await prisma.protocolItem.create({
        data: {
          protocolId: ydpProtocol.id,
          itemType: "COURSE",
          courseId: dbCourses[item.code]?.id,
          akts: item.akts,
          recommendedSemester: item.sem,
          sortOrder: sortIndex++,
        },
      });
    }
    console.log("EEM -> BM YDP Protocol pool created with 15 courses (64 AKTS).");
  }

  // Load protocol item maps for scenario seeding
  const [capProtocolItems, ydpProtocolItems] = await Promise.all([
    prisma.protocolItem.findMany({
      where: { protocolId: protocol.id, courseId: { not: null } },
      include: { course: true },
    }),
    prisma.protocolItem.findMany({
      where: { protocolId: ydpProtocol.id, courseId: { not: null } },
      include: { course: true },
    }),
  ]);

  const capItemByCode = new Map<string, SeedProtocolItem>();
  for (const item of capProtocolItems) {
    if (item.course && item.courseId) {
      capItemByCode.set(item.course.code, {
        id: item.id,
        courseId: item.courseId,
        akts: item.akts,
        code: item.course.code,
        name: item.course.name,
      });
    }
  }

  const ydpItemByCode = new Map<string, SeedProtocolItem>();
  for (const item of ydpProtocolItems) {
    if (item.course && item.courseId) {
      ydpItemByCode.set(item.course.code, {
        id: item.id,
        courseId: item.courseId,
        akts: item.akts,
        code: item.course.code,
        name: item.course.name,
      });
    }
  }

  // 8. Create Academic Terms (2025-2026 Bahar + 2026-2027 Güz)
  const prevTerm = await prisma.academicTerm.upsert({
    where: {
      academicYear_semester: {
        academicYear: "2025-2026",
        semester: "BAHAR",
      },
    },
    update: {
      isCurrent: false,
      startDate: new Date("2026-02-16"),
      selectionOpenAt: new Date("2026-02-16"),
      selectionCloseAt: new Date("2026-03-06"),
    },
    create: {
      academicYear: "2025-2026",
      semester: "BAHAR",
      startDate: new Date("2026-02-16"),
      selectionOpenAt: new Date("2026-02-16"),
      selectionCloseAt: new Date("2026-03-06"),
      isCurrent: false,
    },
  });

  const currentTerm = await prisma.academicTerm.upsert({
    where: {
      academicYear_semester: {
        academicYear: "2026-2027",
        semester: "GUZ",
      },
    },
    update: {
      isCurrent: true,
      startDate: new Date("2026-09-15"),
      selectionOpenAt: new Date("2026-09-15"),
      selectionCloseAt: new Date("2027-01-31"),
    },
    create: {
      academicYear: "2026-2027",
      semester: "GUZ",
      startDate: new Date("2026-09-15"),
      selectionOpenAt: new Date("2026-09-15"),
      selectionCloseAt: new Date("2027-01-31"),
      isCurrent: true,
    },
  });

  // Ensure any previous terms are not marked as current
  await prisma.academicTerm.updateMany({
    where: {
      id: { not: currentTerm.id },
    },
    data: { isCurrent: false },
  });

  const termStart2026Bahar = new Date("2026-02-16");

  // 9. Synthetic Student Scenario 1: Ali Demir (ÇAP - Pending Selection, Doc Request, Unread Msg, Exemption)
  const aliUser = await prisma.user.upsert({
    where: { email: "ogrenci@ogr.selcuk.edu.tr" },
    update: {
      passwordHash: aliPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "ogrenci@ogr.selcuk.edu.tr",
      passwordHash: aliPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  const aliStudent = await prisma.student.upsert({
    where: { userId: aliUser.id },
    update: {},
    create: {
      userId: aliUser.id,
      firstName: "Ali",
      lastName: "Demir (Sentetik)",
      mainStudentNo: "211202001",
      programStudentNo: "231202099",
      phone: "+90 555 123 4567",
      secondaryEmail: "alidemir.test@gmail.com",
      homeDepartmentId: homeDept.id,
      advisorName: "Prof. Dr. Ahmet Yılmaz",
      admissionSemester: 3,
      admissionGano: 3.42,
      admissionType: "ASIL",
    },
  });

  const aliEnrollment = await prisma.programEnrollment.upsert({
    where: {
      studentId_programId: {
        studentId: aliStudent.id,
        programId: capProgram.id,
      },
    },
    update: {},
    create: {
      studentId: aliStudent.id,
      programId: capProgram.id,
      protocolId: protocol.id,
      status: "ACTIVE",
      startedAt: termStart2026Bahar,
    },
  });

  const aliPrevTranscript = await ensureDocument({
    studentId: aliStudent.id,
    enrollmentId: aliEnrollment.id,
    termId: prevTerm.id,
    documentType: "TRANSCRIPT",
    label: "2025-2026 Bahar ÇAP Transkripti (Sentetik)",
    originalName: "Transkript_231202099_2025_2026_Bahar.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - CAP Transkripti (Sentetik)", [
      "Ogrenci: Ali Demir (Sentetik) - No: 231202099",
      "Donem: 2025-2026 Bahar",
      "Ana Dal GANO: 3.38 | CAP GANO: 3.75",
      "3301156 Bilgisayar Muh. Giris - 4 AKTS - AA",
      "3301351 Nesneye Yonelik Prog. Dili - 4 AKTS - BA",
      "3301354 Veri Yapilari ve Uygulamalari - 4 AKTS - MUAF (Dipnot #1)",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: aliUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-06-25T09:00:00Z"),
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: aliEnrollment.id, termId: prevTerm.id },
    },
    update: {},
    create: {
      enrollmentId: aliEnrollment.id,
      termId: prevTerm.id,
      mainGano: 3.38,
      programGano: 3.75,
      sourceNote: "2025-2026 Bahar onaylı resmi transkript (Sentetik)",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-06-25T09:15:00Z"),
    },
  });

  if ((await prisma.courseAttempt.count({ where: { enrollmentId: aliEnrollment.id } })) === 0) {
    const c1156 = getRequiredItem(capItemByCode, "3301156", "CAP");
    const c1351 = getRequiredItem(capItemByCode, "3301351", "CAP");
    const c1354 = getRequiredItem(capItemByCode, "3301354", "CAP");
    await prisma.courseAttempt.createMany({
      data: [
        {
          enrollmentId: aliEnrollment.id,
          protocolItemId: c1156.id,
          courseId: c1156.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "AA",
          numericGrade: 4.0,
          evidenceDocumentId: aliPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T09:30:00Z"),
        },
        {
          enrollmentId: aliEnrollment.id,
          protocolItemId: c1351.id,
          courseId: c1351.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "BA",
          numericGrade: 3.5,
          evidenceDocumentId: aliPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T09:30:00Z"),
        },
        {
          enrollmentId: aliEnrollment.id,
          protocolItemId: c1354.id,
          courseId: c1354.courseId,
          termId: prevTerm.id,
          status: "EXEMPT",
          evidenceDocumentId: aliPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T09:30:00Z"),
        },
      ],
    });
  }

  let aliPendingReq = await prisma.courseSelectionRequest.findFirst({
    where: { enrollmentId: aliEnrollment.id, termId: currentTerm.id },
  });
  if (!aliPendingReq) {
    const aliCourses = ["3301352", "3301452", "3301454"].map((code) =>
      getRequiredItem(capItemByCode, code, "CAP")
    );
    const totalAkts = aliCourses.reduce((sum, c) => sum + c.akts, 0);
    aliPendingReq = await prisma.courseSelectionRequest.create({
      data: {
        enrollmentId: aliEnrollment.id,
        termId: currentTerm.id,
        status: "SUBMITTED",
        totalAkts,
        submittedAt: new Date("2026-12-10T10:00:00Z"),
      },
    });
    await prisma.courseSelectionItem.createMany({
      data: aliCourses.map((c) => ({
        requestId: aliPendingReq!.id,
        protocolItemId: c.id,
        courseId: c.courseId,
      })),
    });
  }

  if ((await prisma.documentRequest.count({ where: { studentId: aliStudent.id } })) === 0) {
    await prisma.documentRequest.create({
      data: {
        studentId: aliStudent.id,
        documentType: "STUDENT_CERTIFICATE",
        title: "2026-2027 Güz Güncel Öğrenci Belgesi",
        note: "e-Devlet üzerinden barkodlu PDF olarak yükleyiniz.",
        dueDate: new Date("2027-01-15"),
        status: "REQUESTED",
        requestedBy: coordinator.id,
      },
    });
  }

  if ((await prisma.messageThread.count({ where: { studentId: aliStudent.id } })) === 0) {
    const aliThread = await prisma.messageThread.create({
      data: {
        studentId: aliStudent.id,
        subject: "2026-2027 Güz Ders Seçimi Onayı Hakkında",
        status: "OPEN",
      },
    });
    await prisma.message.create({
      data: {
        threadId: aliThread.id,
        senderId: aliUser.id,
        body: "Merhaba Hocam, 2026-2027 Güz dönemi için 3 dersi (13 AKTS) onaya gönderdim. Dipnot #1 kapsamında 3301354 muafiyetim de onaylı görünüyor. İnceleyebilir misiniz?",
        isRead: false,
      },
    });
  }

  // 10. Synthetic Student Scenario 2: Zeynep Kaya (ÇAP - Approved FORM01, Pending Transcript Gate, Grade Proposals, Course Override)
  const zeynepUser = await prisma.user.upsert({
    where: { email: "zeynep.cap@ogr.selcuk.edu.tr" },
    update: {
      passwordHash: zeynepPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "zeynep.cap@ogr.selcuk.edu.tr",
      passwordHash: zeynepPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  const zeynepStudent = await prisma.student.upsert({
    where: { userId: zeynepUser.id },
    update: {},
    create: {
      userId: zeynepUser.id,
      firstName: "Zeynep",
      lastName: "Kaya (Sentetik)",
      mainStudentNo: "211202002",
      programStudentNo: "231202102",
      phone: "+90 555 202 3002",
      secondaryEmail: "zeynepkaya.test@gmail.com",
      homeDepartmentId: homeDept.id,
      advisorName: "Doç. Dr. Elif Aydın",
      admissionSemester: 3,
      admissionGano: 3.18,
      admissionType: "ASIL",
    },
  });

  const zeynepEnrollment = await prisma.programEnrollment.upsert({
    where: {
      studentId_programId: {
        studentId: zeynepStudent.id,
        programId: capProgram.id,
      },
    },
    update: {},
    create: {
      studentId: zeynepStudent.id,
      programId: capProgram.id,
      protocolId: protocol.id,
      status: "ACTIVE",
      startedAt: termStart2026Bahar,
    },
  });

  const zeynepPrevTranscript = await ensureDocument({
    studentId: zeynepStudent.id,
    enrollmentId: zeynepEnrollment.id,
    termId: prevTerm.id,
    documentType: "TRANSCRIPT",
    label: "2025-2026 Bahar ÇAP Transkripti (Sentetik)",
    originalName: "Transkript_231202102_2025_2026_Bahar.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - CAP Transkripti (Sentetik)", [
      "Ogrenci: Zeynep Kaya (Sentetik) - No: 231202102",
      "Donem: 2025-2026 Bahar",
      "Ana Dal GANO: 3.15 | CAP GANO: 3.25",
      "3301156 Bilgisayar Muh. Giris - 4 AKTS - BA",
      "3301351 Nesneye Yonelik Prog. Dili - 4 AKTS - BB",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: zeynepUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-06-25T10:00:00Z"),
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: zeynepEnrollment.id, termId: prevTerm.id },
    },
    update: {},
    create: {
      enrollmentId: zeynepEnrollment.id,
      termId: prevTerm.id,
      mainGano: 3.15,
      programGano: 3.25,
      sourceNote: "2025-2026 Bahar onaylı resmi transkript (Sentetik)",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-06-25T10:15:00Z"),
    },
  });

  if (
    (await prisma.courseAttempt.count({
      where: { enrollmentId: zeynepEnrollment.id, termId: prevTerm.id },
    })) === 0
  ) {
    const c1156 = getRequiredItem(capItemByCode, "3301156", "CAP");
    const c1351 = getRequiredItem(capItemByCode, "3301351", "CAP");
    await prisma.courseAttempt.createMany({
      data: [
        {
          enrollmentId: zeynepEnrollment.id,
          protocolItemId: c1156.id,
          courseId: c1156.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "BA",
          numericGrade: 3.5,
          evidenceDocumentId: zeynepPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T10:30:00Z"),
        },
        {
          enrollmentId: zeynepEnrollment.id,
          protocolItemId: c1351.id,
          courseId: c1351.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "BB",
          numericGrade: 3.0,
          evidenceDocumentId: zeynepPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T10:30:00Z"),
        },
      ],
    });
  }

  let zeynepApprovedReq = await prisma.courseSelectionRequest.findFirst({
    where: { enrollmentId: zeynepEnrollment.id, termId: currentTerm.id },
  });
  if (!zeynepApprovedReq) {
    const zeynepCourses = ["3301352", "3301454", "3301455"].map((code) =>
      getRequiredItem(capItemByCode, code, "CAP")
    );
    const totalAkts = zeynepCourses.reduce((sum, c) => sum + c.akts, 0);
    const form01Buffer = generateSeedForm01Docx({
      programStudentNo: zeynepStudent.programStudentNo,
      studentName: `${zeynepStudent.firstName} ${zeynepStudent.lastName}`,
      homeFaculty: homeDept.faculty,
      homeDepartment: homeDept.name,
      academicYear: currentTerm.academicYear,
      semester: "GUZ",
      dateStr: "22.09.2026",
      courses: zeynepCourses.map((c) => ({
        code: c.code,
        akts: c.akts,
        name: c.name,
      })),
    });
    const formDoc = await ensureDocument({
      studentId: zeynepStudent.id,
      enrollmentId: zeynepEnrollment.id,
      termId: currentTerm.id,
      documentType: "COURSE_FORM_SIGNED",
      label: "FORM01 - 2026-2027 Güz",
      originalName: `FORM01_${zeynepStudent.programStudentNo}_2026-2027.docx`,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: form01Buffer,
      isGenerated: true,
      approvalStatus: "APPROVED",
      uploadedBy: coordinator.id,
      reviewedBy: coordinator.id,
      reviewedAt: new Date("2026-09-22T11:00:00Z"),
    });

    zeynepApprovedReq = await prisma.courseSelectionRequest.create({
      data: {
        enrollmentId: zeynepEnrollment.id,
        termId: currentTerm.id,
        status: "APPROVED",
        totalAkts,
        submittedAt: new Date("2026-09-20T09:00:00Z"),
        decidedBy: coordinator.id,
        decidedAt: new Date("2026-09-22T11:00:00Z"),
        formDocumentId: formDoc.id,
      },
    });
    await prisma.courseSelectionItem.createMany({
      data: zeynepCourses.map((c) => ({
        requestId: zeynepApprovedReq!.id,
        protocolItemId: c.id,
        courseId: c.courseId,
      })),
    });
    await prisma.courseAttempt.createMany({
      data: zeynepCourses.map((c) => ({
        enrollmentId: zeynepEnrollment.id,
        protocolItemId: c.id,
        courseId: c.courseId,
        termId: currentTerm.id,
        status: "ENROLLED",
        proposedLetterGrade:
          c.code === "3301352" ? "AA" : c.code === "3301454" ? "BA" : null,
        proposedAt:
          c.code === "3301352" || c.code === "3301454"
            ? new Date("2026-12-18T14:30:00Z")
            : null,
      })),
    });
  }

  await ensureDocument({
    studentId: zeynepStudent.id,
    enrollmentId: zeynepEnrollment.id,
    termId: currentTerm.id,
    documentType: "TRANSCRIPT",
    label: "2026-2027 Güz Dönem Sonu Transkripti (Onay Bekliyor)",
    originalName: "Transkript_231202102_2026_2027_Guz.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - CAP Transkripti (Onay Bekliyor)", [
      "Ogrenci: Zeynep Kaya (Sentetik) - No: 231202102",
      "Donem: 2026-2027 Guz",
      "3301352 Isletim Sistemleri - 4 AKTS - AA (Beyan)",
      "3301454 Veri Tabani Yonetim Sistemleri - 5 AKTS - BA (Beyan)",
      "3301455 Yazilim Muhendisligi - 4 AKTS - Sonuc Bekleniyor",
      "Not: Koordinator onayina kadar not kesinlestirme kapisi kilitlidir.",
    ]),
    approvalStatus: "PENDING",
    uploadedBy: zeynepUser.id,
  });

  if (
    (await prisma.studentCourseOverride.count({ where: { enrollmentId: zeynepEnrollment.id } })) === 0
  ) {
    const embeddedCourse = dbCourses["3301663"];
    if (embeddedCourse) {
      await prisma.studentCourseOverride.create({
        data: {
          enrollmentId: zeynepEnrollment.id,
          courseId: embeddedCourse.id,
          action: "ADD",
          reason: "Koordinatör intibak kararı ile gömülü sistemler dersi ek müfredata tanımlandı.",
          createdBy: coordinator.id,
        },
      });
    }
  }

  // 11. Synthetic Student Scenario 3: Mert Arslan (YDP - Rejected Selection for Revision, Rejected Doc for Versioning, Thread)
  const mertUser = await prisma.user.upsert({
    where: { email: "mert.ydp@ogr.selcuk.edu.tr" },
    update: {
      passwordHash: mertPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "mert.ydp@ogr.selcuk.edu.tr",
      passwordHash: mertPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  const mertStudent = await prisma.student.upsert({
    where: { userId: mertUser.id },
    update: {},
    create: {
      userId: mertUser.id,
      firstName: "Mert",
      lastName: "Arslan (Sentetik)",
      mainStudentNo: "211202003",
      programStudentNo: "231202103",
      phone: "+90 555 303 4003",
      secondaryEmail: "mertarslan.test@gmail.com",
      homeDepartmentId: homeDept.id,
      advisorName: "Prof. Dr. Ahmet Yılmaz",
      admissionSemester: 4,
      admissionGano: 2.95,
      admissionType: "ASIL",
    },
  });

  const mertEnrollment = await prisma.programEnrollment.upsert({
    where: {
      studentId_programId: {
        studentId: mertStudent.id,
        programId: yandalProgram.id,
      },
    },
    update: {},
    create: {
      studentId: mertStudent.id,
      programId: yandalProgram.id,
      protocolId: ydpProtocol.id,
      status: "ACTIVE",
      startedAt: termStart2026Bahar,
    },
  });

  const mertPrevTranscript = await ensureDocument({
    studentId: mertStudent.id,
    enrollmentId: mertEnrollment.id,
    termId: prevTerm.id,
    documentType: "TRANSCRIPT",
    label: "2025-2026 Bahar Yan Dal Transkripti (Sentetik)",
    originalName: "Transkript_YDP_231202103_2025_2026_Bahar.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - Yan Dal Transkripti (Sentetik)", [
      "Ogrenci: Mert Arslan (Sentetik) - No: 231202103",
      "Donem: 2025-2026 Bahar | Ana Dal GANO: 2.88 | YDP GANO: 3.12",
      "3301156 Bilgisayar Muh. Giris - 4 AKTS - AA",
      "3301351 Nesneye Yonelik Prog. Dili - 4 AKTS - BA",
      "3301352 Isletim Sistemleri - 4 AKTS - BB",
      "3301354 Veri Yapilari ve Uygulamalari - 4 AKTS - CB",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: mertUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-06-25T11:00:00Z"),
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: mertEnrollment.id, termId: prevTerm.id },
    },
    update: {},
    create: {
      enrollmentId: mertEnrollment.id,
      termId: prevTerm.id,
      mainGano: 2.88,
      programGano: 3.12,
      sourceNote: "2025-2026 Bahar onaylı resmi transkript (Sentetik)",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-06-25T11:15:00Z"),
    },
  });

  if ((await prisma.courseAttempt.count({ where: { enrollmentId: mertEnrollment.id } })) === 0) {
    const passedYdp: Array<{ code: string; letter: string; numeric: number }> = [
      { code: "3301156", letter: "AA", numeric: 4.0 },
      { code: "3301351", letter: "BA", numeric: 3.5 },
      { code: "3301352", letter: "BB", numeric: 3.0 },
      { code: "3301354", letter: "CB", numeric: 2.5 },
    ];
    await prisma.courseAttempt.createMany({
      data: passedYdp.map((p) => {
        const item = getRequiredItem(ydpItemByCode, p.code, "YDP");
        return {
          enrollmentId: mertEnrollment.id,
          protocolItemId: item.id,
          courseId: item.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: p.letter,
          numericGrade: p.numeric,
          evidenceDocumentId: mertPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-25T11:30:00Z"),
        };
      }),
    });
  }

  let mertRejectedReq = await prisma.courseSelectionRequest.findFirst({
    where: { enrollmentId: mertEnrollment.id, termId: currentTerm.id },
  });
  if (!mertRejectedReq) {
    const mertCourses = ["3301452", "3301454", "3301455", "3301456"].map((code) =>
      getRequiredItem(ydpItemByCode, code, "YDP")
    );
    const totalAkts = mertCourses.reduce((sum, c) => sum + c.akts, 0);
    mertRejectedReq = await prisma.courseSelectionRequest.create({
      data: {
        enrollmentId: mertEnrollment.id,
        termId: currentTerm.id,
        status: "REJECTED",
        totalAkts,
        submittedAt: new Date("2026-10-02T09:00:00Z"),
        decidedBy: coordinator.id,
        decidedAt: new Date("2026-10-04T15:00:00Z"),
        decisionNote:
          "Ders yükü dengesi nedeniyle bu dönem en fazla 3 ders seçerek yeniden onaya gönderiniz.",
      },
    });
    await prisma.courseSelectionItem.createMany({
      data: mertCourses.map((c) => ({
        requestId: mertRejectedReq!.id,
        protocolItemId: c.id,
        courseId: c.courseId,
      })),
    });
  }

  await ensureDocument({
    studentId: mertStudent.id,
    enrollmentId: mertEnrollment.id,
    termId: currentTerm.id,
    documentType: "STUDENT_CERTIFICATE",
    label: "Öğrenci Belgesi (Eski Tarihli - Revizyon Gerekli)",
    originalName: "OgrenciBelgesi_231202103_v1.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Ogrenci Belgesi (Eski Tarihli - Sentetik)", [
      "Ogrenci: Mert Arslan (Sentetik) - No: 231202103",
      "Belge Tarihi: 10.03.2026 (Eski)",
      "Durum: Koordinator tarafindan guncel surum yuklenmesi icin reddedildi.",
    ]),
    approvalStatus: "REJECTED",
    uploadedBy: mertUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-10-05T10:00:00Z"),
    reviewNote: "Belge tarihi eski olduğu için güncel tarihli yeni sürüm yükleyiniz.",
  });

  if ((await prisma.messageThread.count({ where: { studentId: mertStudent.id } })) === 0) {
    const mertThread = await prisma.messageThread.create({
      data: {
        studentId: mertStudent.id,
        subject: "Yan Dal Kalan AKTS ve Ders Sayısı",
        status: "OPEN",
      },
    });
    await prisma.message.createMany({
      data: [
        {
          threadId: mertThread.id,
          senderId: mertUser.id,
          body: "Hocam, 16 AKTS ve 4 dersi tamamladım. Sertifika için kaç AKTS ve ders daha almam gerekiyor?",
          isRead: true,
        },
        {
          threadId: mertThread.id,
          senderId: coordinator.id,
          body: "YDP m.5(1)(g) uyarınca en az 30 AKTS ve 6 ders tamamlamalısınız. Kalan 14 AKTS için en az 3 ders seçerek yeni talebinizi gönderebilirsiniz.",
          isRead: true,
        },
      ],
    });
  }

  // 12. Synthetic Student Scenario 4: Elif Yılmaz (ÇAP - Red Dismissal Alert m.9(e) + Yellow Empty Term m.9(d) + Snapshots)
  const elifUser = await prisma.user.upsert({
    where: { email: "elif.uyari@ogr.selcuk.edu.tr" },
    update: {
      passwordHash: elifPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "elif.uyari@ogr.selcuk.edu.tr",
      passwordHash: elifPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  const elifStudent = await prisma.student.upsert({
    where: { userId: elifUser.id },
    update: {},
    create: {
      userId: elifUser.id,
      firstName: "Elif",
      lastName: "Yılmaz (Sentetik)",
      mainStudentNo: "211202004",
      programStudentNo: "231202104",
      phone: "+90 555 404 5004",
      secondaryEmail: "elifyilmaz.test@gmail.com",
      homeDepartmentId: homeDept.id,
      advisorName: "Doç. Dr. Elif Aydın",
      admissionSemester: 3,
      admissionGano: 2.82,
      admissionType: "YEDEK",
    },
  });

  const elifEnrollment = await prisma.programEnrollment.upsert({
    where: {
      studentId_programId: {
        studentId: elifStudent.id,
        programId: capProgram.id,
      },
    },
    update: {},
    create: {
      studentId: elifStudent.id,
      programId: capProgram.id,
      protocolId: protocol.id,
      status: "ACTIVE",
      startedAt: termStart2026Bahar,
      emptyTermStreak: 1,
      mainGanoBreaches: 1,
    },
  });

  const elifPrevTranscript = await ensureDocument({
    studentId: elifStudent.id,
    enrollmentId: elifEnrollment.id,
    termId: prevTerm.id,
    documentType: "TRANSCRIPT",
    label: "2025-2026 Bahar ÇAP Transkripti (Sentetik)",
    originalName: "Transkript_231202104_2025_2026_Bahar.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - CAP Transkripti (Sentetik)", [
      "Ogrenci: Elif Yilmaz (Sentetik) - No: 231202104",
      "Donem: 2025-2026 Bahar | Ana Dal GANO: 2.64 | CAP GANO: 2.00",
      "3301156 Bilgisayar Muh. Giris - 4 AKTS - CC",
      "3301351 Nesneye Yonelik Prog. Dili - 4 AKTS - FF",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: elifUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-06-26T09:00:00Z"),
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: elifEnrollment.id, termId: prevTerm.id },
    },
    update: {},
    create: {
      enrollmentId: elifEnrollment.id,
      termId: prevTerm.id,
      mainGano: 2.64,
      programGano: 2.0,
      sourceNote: "2025-2026 Bahar onaylı resmi transkript (Sentetik)",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-06-26T09:15:00Z"),
    },
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: elifEnrollment.id, termId: currentTerm.id },
    },
    update: {},
    create: {
      enrollmentId: elifEnrollment.id,
      termId: currentTerm.id,
      mainGano: 2.61,
      programGano: 2.1,
      sourceNote: "2026-2027 Güz ara kontrol transkripti",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-12-08T14:00:00Z"),
    },
  });

  if ((await prisma.courseAttempt.count({ where: { enrollmentId: elifEnrollment.id } })) === 0) {
    const c1156 = getRequiredItem(capItemByCode, "3301156", "CAP");
    const c1351 = getRequiredItem(capItemByCode, "3301351", "CAP");
    await prisma.courseAttempt.createMany({
      data: [
        {
          enrollmentId: elifEnrollment.id,
          protocolItemId: c1156.id,
          courseId: c1156.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "CC",
          numericGrade: 2.0,
          evidenceDocumentId: elifPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-26T09:30:00Z"),
        },
        {
          enrollmentId: elifEnrollment.id,
          protocolItemId: c1351.id,
          courseId: c1351.courseId,
          termId: prevTerm.id,
          status: "FAILED",
          letterGrade: "FF",
          numericGrade: 0.0,
          evidenceDocumentId: elifPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-26T09:30:00Z"),
        },
      ],
    });
  }

  if (
    (await prisma.ruleEvaluationSnapshot.count({ where: { enrollmentId: elifEnrollment.id } })) === 0
  ) {
    const rulesSnapshotJson = JSON.stringify({
      GRADUATION_MIN_GANO: { value: 2.72, version: 1, sourceArticle: "ÇAP m.8(c) / m.9(e)" },
      DISMISSAL_GANO_WARNING: { value: 2.5, version: 1, sourceArticle: "ÇAP m.9(e)" },
      MAX_EMPTY_TERMS_DISMISSAL: { value: 2, version: 1, sourceArticle: "ÇAP m.9(d)" },
      GANO_WARNING_MARGIN: { value: 0.15, version: 1, sourceArticle: "ÇAP m.9(e)" },
    });
    await prisma.ruleEvaluationSnapshot.createMany({
      data: [
        {
          enrollmentId: elifEnrollment.id,
          termId: prevTerm.id,
          evaluatedBy: coordinator.id,
          evaluatedAt: new Date("2026-06-26T09:20:00Z"),
          rulesSnapshotJson,
          alertsJson: JSON.stringify([
            {
              level: "Sarı",
              text: "Ana dal GANO 2.72 devam/mezuniyet barajının altında (2.64). Tekrarı halinde kayıt silme koşulu oluşur.",
              sourceArticle: "ÇAP m.8(c) / m.9(e)",
            },
          ]),
          highestLevel: "SARI",
          mainGano: 2.64,
          programGano: 2.0,
          emptyTermStreak: 0,
        },
        {
          enrollmentId: elifEnrollment.id,
          termId: currentTerm.id,
          evaluatedBy: coordinator.id,
          evaluatedAt: new Date("2026-12-08T14:05:00Z"),
          rulesSnapshotJson,
          alertsJson: JSON.stringify([
            {
              level: "Kırmızı",
              text: "Ana dal GANO ikinci kez 2.72 barajının altında kaldı (2.61). Kayıt silme koşulu oluştu.",
              sourceArticle: "ÇAP m.9(e)",
            },
            {
              level: "Sarı",
              text: "1 dönem ders almadı (2. dönemde de ders alınmazsa kayıt silinir).",
              sourceArticle: "ÇAP m.9(d)",
            },
          ]),
          highestLevel: "KIRMIZI",
          mainGano: 2.61,
          programGano: 2.1,
          emptyTermStreak: 1,
        },
      ],
    });
  }

  // 13. Synthetic Student Scenario 5: Can Öztürk (YDP - Frozen / İzinli with Approved Freeze Decision PDF)
  const canUser = await prisma.user.upsert({
    where: { email: "can.dondurulmus@ogr.selcuk.edu.tr" },
    update: {
      passwordHash: canPasswordHash,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    },
    create: {
      email: "can.dondurulmus@ogr.selcuk.edu.tr",
      passwordHash: canPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  const canStudent = await prisma.student.upsert({
    where: { userId: canUser.id },
    update: {},
    create: {
      userId: canUser.id,
      firstName: "Can",
      lastName: "Öztürk (Sentetik)",
      mainStudentNo: "211202005",
      programStudentNo: "231202105",
      phone: "+90 555 505 6005",
      secondaryEmail: "canozturk.test@gmail.com",
      homeDepartmentId: homeDept.id,
      advisorName: "Prof. Dr. Ahmet Yılmaz",
      admissionSemester: 5,
      admissionGano: 2.78,
      admissionType: "ASIL",
    },
  });

  const canEnrollment = await prisma.programEnrollment.upsert({
    where: {
      studentId_programId: {
        studentId: canStudent.id,
        programId: yandalProgram.id,
      },
    },
    update: {},
    create: {
      studentId: canStudent.id,
      programId: yandalProgram.id,
      protocolId: ydpProtocol.id,
      status: "FROZEN",
      statusReason:
        "2026-2027 Güz döneminde ana dal sağlık raporu nedeniyle Fakülte Yönetim Kurulu kararıyla izinli sayıldı.",
      startedAt: termStart2026Bahar,
    },
  });

  const canPrevTranscript = await ensureDocument({
    studentId: canStudent.id,
    enrollmentId: canEnrollment.id,
    termId: prevTerm.id,
    documentType: "TRANSCRIPT",
    label: "2025-2026 Bahar Yan Dal Transkripti (Sentetik)",
    originalName: "Transkript_YDP_231202105_2025_2026_Bahar.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Selcuk Universitesi - Yan Dal Transkripti (Sentetik)", [
      "Ogrenci: Can Ozturk (Sentetik) - No: 231202105",
      "Donem: 2025-2026 Bahar | Ana Dal GANO: 2.74 | YDP GANO: 2.80",
      "3301156 Bilgisayar Muh. Giris - 4 AKTS - BB",
      "3301351 Nesneye Yonelik Prog. Dili - 4 AKTS - CB",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: canUser.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-06-27T09:00:00Z"),
  });

  await prisma.termAcademicStatus.upsert({
    where: {
      enrollmentId_termId: { enrollmentId: canEnrollment.id, termId: prevTerm.id },
    },
    update: {},
    create: {
      enrollmentId: canEnrollment.id,
      termId: prevTerm.id,
      mainGano: 2.74,
      programGano: 2.8,
      sourceNote: "2025-2026 Bahar onaylı resmi transkript (Sentetik)",
      verifiedBy: coordinator.id,
      verifiedAt: new Date("2026-06-27T09:15:00Z"),
    },
  });

  if ((await prisma.courseAttempt.count({ where: { enrollmentId: canEnrollment.id } })) === 0) {
    const c1156 = getRequiredItem(ydpItemByCode, "3301156", "YDP");
    const c1351 = getRequiredItem(ydpItemByCode, "3301351", "YDP");
    await prisma.courseAttempt.createMany({
      data: [
        {
          enrollmentId: canEnrollment.id,
          protocolItemId: c1156.id,
          courseId: c1156.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "BB",
          numericGrade: 3.0,
          evidenceDocumentId: canPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-27T09:30:00Z"),
        },
        {
          enrollmentId: canEnrollment.id,
          protocolItemId: c1351.id,
          courseId: c1351.courseId,
          termId: prevTerm.id,
          status: "PASSED",
          letterGrade: "CB",
          numericGrade: 2.5,
          evidenceDocumentId: canPrevTranscript.id,
          verifiedBy: coordinator.id,
          verifiedAt: new Date("2026-06-27T09:30:00Z"),
        },
      ],
    });
  }

  await ensureDocument({
    studentId: canStudent.id,
    enrollmentId: canEnrollment.id,
    termId: currentTerm.id,
    documentType: "FREEZE_DECISION",
    label: "2026-2027 Güz Kayıt Dondurma (İzin) Kararı",
    originalName: "KayitDondurmaKarari_231202105_2026-2027.pdf",
    mimeType: "application/pdf",
    buffer: createSamplePdfBuffer("Fakulte Yonetim Kurulu - Kayit Dondurma Karari (Sentetik)", [
      "Ogrenci: Can Ozturk (Sentetik) - No: 231202105",
      "Program: Bilgisayar Muhendisligi Yan Dal",
      "Donem: 2026-2027 Guz",
      "Gerekce: Ana dal saglik raporu nedeniyle izinli sayilma (m.9(c)).",
    ]),
    approvalStatus: "APPROVED",
    uploadedBy: coordinator.id,
    reviewedBy: coordinator.id,
    reviewedAt: new Date("2026-09-18T14:00:00Z"),
  });

  // 14. Seed initial AuditLog records only on an empty audit log table
  if ((await prisma.auditLog.count()) === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          actorId: coordinator.id,
          action: "CREATE_STUDENT",
          entityType: "Student",
          entityId: aliStudent.id,
          afterJson: JSON.stringify({
            email: "ogrenci@ogr.selcuk.edu.tr",
            role: "STUDENT",
            status: "ACTIVE",
          }),
          createdAt: new Date("2026-09-16T09:00:00Z"),
        },
        {
          actorId: coordinator.id,
          action: "APPROVE_COURSE_SELECTION",
          entityType: "CourseSelectionRequest",
          entityId: zeynepApprovedReq.id,
          beforeJson: JSON.stringify({ status: "SUBMITTED" }),
          afterJson: JSON.stringify({ status: "APPROVED", totalAkts: zeynepApprovedReq.totalAkts }),
          createdAt: new Date("2026-09-22T11:00:00Z"),
        },
        {
          actorId: coordinator.id,
          action: "REJECT_COURSE_SELECTION",
          entityType: "CourseSelectionRequest",
          entityId: mertRejectedReq.id,
          beforeJson: JSON.stringify({ status: "SUBMITTED" }),
          afterJson: JSON.stringify({
            status: "REJECTED",
            decisionNote:
              "Ders yükü dengesi nedeniyle bu dönem en fazla 3 ders seçerek yeniden onaya gönderiniz.",
          }),
          createdAt: new Date("2026-10-04T15:00:00Z"),
        },
        {
          actorId: coordinator.id,
          action: "RECORD_TERM_GANO",
          entityType: "TermAcademicStatus",
          entityId: elifEnrollment.id,
          beforeJson: JSON.stringify({ mainGano: 2.64, programGano: 2.0 }),
          afterJson: JSON.stringify({
            mainGano: 2.61,
            programGano: 2.1,
            sourceNote: "2026-2027 Güz ara kontrol transkripti",
          }),
          createdAt: new Date("2026-12-08T14:05:00Z"),
        },
        {
          actorId: coordinator.id,
          action: "EXECUTE_ADMIN_DECISION",
          entityType: "ProgramEnrollment",
          entityId: canEnrollment.id,
          beforeJson: JSON.stringify({ status: "ACTIVE" }),
          afterJson: JSON.stringify({
            status: "FROZEN",
            statusReason:
              "2026-2027 Güz döneminde ana dal sağlık raporu nedeniyle Fakülte Yönetim Kurulu kararıyla izinli sayıldı.",
          }),
          createdAt: new Date("2026-09-18T14:00:00Z"),
        },
      ],
    });
  }

  console.log(
    "Synthetic students seeded:",
    [aliStudent, zeynepStudent, mertStudent, elifStudent, canStudent]
      .map((s) => `${s.firstName} ${s.lastName}`)
      .join(", ")
  );
  console.log("Database seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
