import test from "node:test";
import assert from "node:assert/strict";
import { parseStudentsCsv } from "../csv";

test("CSV parser handles UTF-8 BOM, comma and semicolon delimiters, and reports invalid rows", () => {
  const commaCsv =
    "\uFEFFfirstName,lastName,email,mainStudentNo,programStudentNo,advisorName,admissionSemester,admissionGano,admissionType\n" +
    "Zeynep,Kaya,zeynep.kaya@ogr.selcuk.edu.tr,211202010,231202110,Doç. Dr. Ahmet Yılmaz,3,3.25,ASIL\n" +
    "A,Yilmaz,bad-email,123,456,Danışman,9,4.50,ASIL\n";

  const commaRes = parseStudentsCsv(commaCsv);
  assert.equal(commaRes.validRows.length, 1);
  assert.equal(commaRes.validRows[0].firstName, "Zeynep");
  assert.equal(commaRes.validRows[0].admissionGano, 3.25);
  assert.equal(commaRes.errors.length, 1);
  assert.ok(commaRes.errors[0].includes("Satır 3"));

  const semicolonCsv =
    "firstName;lastName;email;mainStudentNo;programStudentNo;advisorName;admissionSemester;admissionGano;admissionType\n" +
    "Emre;Demir;emre@ogr.selcuk.edu.tr;211202011;231202111;Prof. Dr. Ali Veli;4;3,12;YEDEK\n";

  const semiRes = parseStudentsCsv(semicolonCsv);
  assert.equal(semiRes.validRows.length, 1);
  assert.equal(semiRes.validRows[0].admissionGano, 3.12);
  assert.equal(semiRes.validRows[0].admissionType, "YEDEK");
  assert.equal(semiRes.errors.length, 0);

  const missingHeaderCsv = "firstName,lastName\nAli,Veli\n";
  const missingRes = parseStudentsCsv(missingHeaderCsv);
  assert.equal(missingRes.validRows.length, 0);
  assert.ok(missingRes.errors[0].includes("Eksik CSV sütunları"));

  // RFC 4180 quoted fields with embedded commas and escaped double quotes
  const quotedCsv =
    "firstName,lastName,email,mainStudentNo,programStudentNo,advisorName,admissionSemester,admissionGano,admissionType\n" +
    'Mert,Kaya,mert.kaya@ogr.selcuk.edu.tr,211202012,231202112,"Prof. Dr. ""Can"", Veli",3,"3,45",ASIL\n';
  const quotedRes = parseStudentsCsv(quotedCsv);
  assert.equal(quotedRes.errors.length, 0);
  assert.equal(quotedRes.validRows.length, 1);
  assert.equal(quotedRes.validRows[0].advisorName, 'Prof. Dr. "Can", Veli');
  assert.equal(quotedRes.validRows[0].admissionGano, 3.45);
});
