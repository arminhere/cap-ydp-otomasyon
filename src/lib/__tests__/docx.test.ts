import test from "node:test";
import assert from "node:assert/strict";
import PizZip from "pizzip";
import { generateForm01Docx } from "../docx";

test("FORM01 docx generation produces valid, openable Word document", async () => {
  const testData = {
    programStudentNo: "231202099",
    studentName: "Ali Demir",
    homeFaculty: "Teknoloji Fakültesi",
    homeDepartment: "Elektrik-Elektronik Mühendisliği",
    academicYear: "2026-2027",
    semester: "GUZ" as const,
    dateStr: "25.10.2026",
    courses: [
      { code: "3301156", akts: 4, name: "BİLGİSAYAR MÜHENDİSLİĞİNE GİRİŞ" },
      { code: "3301351", akts: 4, name: "NESNEYE YÖNELİK PROG. DİLİ" },
      { code: "3301352", akts: 4, name: "İŞLETİM SİSTEMLERİ" },
      { code: "3301354", akts: 4, name: "VERİ YAPILARI VE UYGULAMALARI" },
    ],
  };

  const buffer = await generateForm01Docx(testData);
  assert.ok(buffer);
  assert.ok(buffer.length > 5000, "Generated file size must be reasonable for docx");

  // Verify internal XML contents
  const zip = new PizZip(buffer);
  const docXml = zip.file("word/document.xml")?.asText();
  assert.ok(docXml);
  assert.ok(docXml.includes("231202099"), "Must include student number");
  assert.ok(docXml.includes("Ali Demir"), "Must include student name");
  assert.ok(docXml.includes("2026-2027"), "Must include academic year");
  assert.ok(docXml.includes("3301156"), "Must include course code");
  assert.ok(docXml.includes("☑"), "Must check the Güz/Bahar checkbox");
  assert.ok(docXml.includes("Bilgisayar Mühendisliği"), "Must fill target department");

  // Verify XML escaping and > 14 course rows
  const courses16 = Array.from({ length: 16 }, (_, i) => ({
    code: `33019${String(i + 1).padStart(2, "0")}`,
    akts: 4,
    name: `Course & Test <${i + 1}>`,
  }));
  const multiBuf = await generateForm01Docx({
    ...testData,
    studentName: "Ali & Veli <Test>",
    courses: courses16,
  });
  const multiXml = new PizZip(multiBuf).file("word/document.xml")?.asText() || "";
  assert.ok(multiXml.includes("Ali &amp; Veli &lt;Test&gt;"), "Must XML-escape special chars");
  assert.ok(multiXml.includes("3301915"), "Must include 15th course");
  assert.ok(multiXml.includes("3301916"), "Must include 16th course");

  // Also verify Yan Dal form output
  const ydpBuffer = await generateForm01Docx({
    ...testData,
    programType: "YANDAL",
  });
  const ydpZip = new PizZip(ydpBuffer);
  const ydpXml = ydpZip.file("word/document.xml")?.asText();
  assert.ok(ydpXml);
  assert.ok(ydpXml.includes("YAN DAL DERS KAYIT FORMU"), "Must convert title for YDP");
  assert.ok(ydpXml.includes("Yan Dal"), "Must convert labels to Yan Dal");
  assert.ok(!ydpXml.includes("ÇİFT ANADAL"), "Must not retain uppercase ÇİFT ANADAL");
});
