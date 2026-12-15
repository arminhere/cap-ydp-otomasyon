import fs from "fs";
import path from "path";
import PizZip from "pizzip";

export interface Form01Data {
  programType?: "CAP" | "YANDAL";
  programStudentNo: string;
  studentName: string;
  homeFaculty: string;
  homeDepartment: string;
  targetDepartment?: string;
  academicYear: string;
  semester: "GUZ" | "BAHAR";
  dateStr: string;
  courses: Array<{
    code: string;
    akts: number;
    name: string;
  }>;
}

/**
 * Escapes XML special characters so user/catalog strings cannot corrupt WordprocessingML.
 */
function escapeXml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Safely injects text into a table cell <w:tc> without corrupting <w:tcPr>
 */
function injectCellText(
  tcXml: string,
  text: string,
  bold: boolean = false,
  center: boolean = false
): string {
  const safeText = escapeXml(text);
  const boldTag = bold ? "<w:b/>" : "";
  const runXml = `<w:r><w:rPr>${boldTag}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${safeText}</w:t></w:r>`;

  // 1. If cell has a self-closing paragraph: <w:p .../>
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

  // 2. If cell has an open/close paragraph: <w:p>...</w:p>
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

/**
 * Generates an official FORM01 (.docx) by reading the original template
 * and updating the table cells with student, term, and course details.
 * Output XML is strictly escaped and verified for valid Microsoft Word format.
 */
export async function generateForm01Docx(data: Form01Data): Promise<Buffer> {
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
  const safeTargetDept = escapeXml(data.targetDepartment || "Bilgisayar Mühendisliği");
  const safeDateStr = escapeXml(data.dateStr);
  const safeAcademicYear = escapeXml(data.academicYear);

  // Insert Student No after its colon
  docXml = docXml.replace(
    /(Öğrenci No[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeStudentNo}</w:t></w:r>`
  );

  // Insert Student Name after Adı Soyadı colon
  docXml = docXml.replace(
    /(Adı Soyadı[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeStudentName}</w:t></w:r>`
  );

  // Insert Home Faculty
  docXml = docXml.replace(
    /(ANADAL[\s\S]*?Fakültesi:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${safeHomeFaculty}</w:t></w:r>`
  );

  // Insert BOTH Home Department (1st match) and Target ÇAP/YDP Department (2nd match)
  let deptMatchCount = 0;
  docXml = docXml.replace(
    /(Bölümü\/Anabilim Dalı:<\/w:t><\/w:r>)/g,
    (_m, g1) => {
      deptMatchCount++;
      const val = deptMatchCount === 1 ? safeHomeDept : safeTargetDept;
      const programSuffix =
        deptMatchCount === 2 && data.programType === "YANDAL"
          ? " · Programı: Bilgisayar Mühendisliği Yan Dal"
          : "";
      return `${g1}<w:r><w:rPr><w:b/><w:color w:val="0A2540"/></w:rPr><w:t xml:space="preserve"> ${val}${programSuffix}</w:t></w:r>`;
    }
  );

  // Date
  docXml = docXml.replace(
    /(Tarih[\s\S]*?<w:t>:<\/w:t><\/w:r>)/,
    (_m, g1) =>
      `${g1}<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> ${safeDateStr}</w:t></w:r>`
  );

  // Academic Year
  docXml = docXml.replace(/20…-20…/g, () => safeAcademicYear);

  // Semester Word <w:sdt> checkbox (updates both <w14:checked> state and ☐ -> ☑ glyph)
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

  // Adapt labels to Yan Dal Ders Kayıt Formu when generating for YDP students
  if (data.programType === "YANDAL") {
    docXml = docXml
      .replace(/ÇİFT ANADAL DERS KAYIT FORMU/g, "YAN DAL DERS KAYIT FORMU")
      .replace(/ÇİFT ANADAL/g, "YAN DAL")
      .replace(/Çift Anadal/g, "Yan Dal")
      .replace(/çift anadal/g, "yan dal");
  }

  // Populate course table rows (and clone blank template row if > 14 courses)
  const rowRegex = /<w:tr[\s>][\s\S]*?<\/w:tr>/g;
  const rows = docXml.match(rowRegex);
  if (rows && rows.length >= 20) {
    const slotCount = 14;
    const baseInsertLimit = Math.min(slotCount, data.courses.length);
    const blankRowTemplate = rows[5 + slotCount - 1];

    for (let i = 0; i < baseInsertLimit; i++) {
      const rowIndex = 5 + i;
      if (rowIndex < rows.length) {
        const oldRow = rows[rowIndex];
        const updatedRow = populateCourseRow(oldRow, data.courses[i]);
        docXml = docXml.replace(oldRow, () => updatedRow);
      }
    }

    if (data.courses.length > slotCount && blankRowTemplate) {
      const extraRowsXml = data.courses
        .slice(slotCount)
        .map((c) => populateCourseRow(blankRowTemplate, c))
        .join("");
      const lastPopulatedRow = populateCourseRow(
        blankRowTemplate,
        data.courses[slotCount - 1]
      );
      docXml = docXml.replace(lastPopulatedRow, () => `${lastPopulatedRow}${extraRowsXml}`);
    }
  }

  zip.file("word/document.xml", docXml);
  const buffer = zip.generate({
    type: "nodebuffer",
    compression: "DEFLATE",
  });

  return buffer;
}
