import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePasswordStrength,
  generateStrongTempPassword,
  validateUploadedFile,
} from "../security";
import { evaluateStudentRules, RuleMap } from "../rules";
import { signSession } from "../auth";

test("Password strength enforcement & strong temporary password generation", () => {
  assert.equal(validatePasswordStrength("Test1234!").valid, false); // < 10 chars
  assert.equal(validatePasswordStrength("alllowercase123!").valid, false); // no uppercase
  assert.equal(validatePasswordStrength("ALLUPPERCASE123!").valid, false); // no lowercase
  assert.equal(validatePasswordStrength("NoDigitsHere!").valid, false); // no digit
  assert.equal(validatePasswordStrength("NoSpecial1234").valid, false); // no symbol
  assert.equal(validatePasswordStrength("Password123!").valid, false); // common pattern

  assert.equal(validatePasswordStrength("SelcukKoor!2026#").valid, true);
  assert.equal(validatePasswordStrength("SelcukOgr@2026$").valid, true);
  assert.equal(validatePasswordStrength("SelcukBsk&2026%").valid, true);

  const generated = generateStrongTempPassword();
  assert.ok(generated.length >= 14);
  assert.equal(validatePasswordStrength(generated).valid, true);
});

test("Uploaded file magic-byte, extension, and malicious content validation", () => {
  const validPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
  assert.equal(validateUploadedFile(validPdf, "application/pdf", "transkript.pdf").valid, true);

  // Spoofed PDF (plain text / HTML renamed to .pdf)
  const spoofedPdf = Buffer.from("<html><script>alert(1)</script></html>");
  assert.equal(validateUploadedFile(spoofedPdf, "application/pdf", "fake.pdf").valid, false);

  // PDF with embedded JavaScript marker (including no-space /JS( and /OpenAction)
  const jsPdf = Buffer.from("%PDF-1.4\n/JavaScript (app.alert(1))\n%%EOF");
  assert.equal(validateUploadedFile(jsPdf, "application/pdf", "malicious.pdf").valid, false);
  const jsParenPdf = Buffer.from("%PDF-1.4\n/OpenAction << /S /JS(app.alert(1)) >>\n%%EOF");
  assert.equal(validateUploadedFile(jsParenPdf, "application/pdf", "malicious2.pdf").valid, false);

  // Dangerous executable / script / HTML extensions
  assert.equal(validateUploadedFile(validPdf, "application/pdf", "payload.exe").valid, false);
  assert.equal(validateUploadedFile(validPdf, "application/pdf", "shell.html.pdf").valid, false);

  // Valid PNG magic bytes
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.equal(validateUploadedFile(validPng, "image/png", "belge.png").valid, true);

  // Valid JPEG magic bytes
  const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.equal(validateUploadedFile(validJpg, "image/jpeg", "kimlik.jpg").valid, true);

  // Spoofed PNG
  assert.equal(validateUploadedFile(validJpg, "image/png", "wrong.png").valid, false);
});

test("Configurable MAX_EMPTY_TERMS_DISMISSAL drives empty-term alerts without hardcoding", () => {
  const customRules: RuleMap = {
    DISMISSAL_GANO_WARNING: 2.50,
    GRADUATION_MIN_GANO: 2.72,
    MAX_EMPTY_TERMS_DISMISSAL: 3, // Custom override from 2 to 3
    GANO_WARNING_MARGIN: 0.15,
  };

  const studentTwoEmpty = {
    status: "ACTIVE",
    emptyTermStreak: 2,
    mainGanoBreaches: 0,
    program: { type: "CAP" },
    termStatuses: [{ mainGano: 3.30, programGano: 3.40 }],
  };

  const alerts = evaluateStudentRules(studentTwoEmpty, customRules);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].level, "Sarı"); // Under max=3, 2 empty terms is Yellow instead of Red
  assert.ok(alerts[0].text.includes("3. dönemde de ders alınmazsa"));
});

test("Production environment enforces non-empty strong AUTH_SECRET", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.AUTH_SECRET;
  const mutableEnv = process.env as Record<string, string | undefined>;
  try {
    mutableEnv.NODE_ENV = "production";
    delete mutableEnv.AUTH_SECRET;

    assert.throws(
      () =>
        signSession({
          id: "u1",
          email: "koordinator@selcuk.edu.tr",
          role: "COORDINATOR",
        }),
      /AUTH_SECRET/
    );
  } finally {
    if (prevEnv === undefined) delete mutableEnv.NODE_ENV;
    else mutableEnv.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete mutableEnv.AUTH_SECRET;
    else mutableEnv.AUTH_SECRET = prevSecret;
  }
});
