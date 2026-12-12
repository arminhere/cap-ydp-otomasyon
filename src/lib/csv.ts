import { z } from "zod";

export const csvStudentRowSchema = z.object({
  firstName: z.string().min(2, "Ad en az 2 karakter olmalıdır."),
  lastName: z.string().min(2, "Soyad en az 2 karakter olmalıdır."),
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
  mainStudentNo: z.string().min(5, "Ana dal öğrenci no en az 5 karakter olmalıdır."),
  programStudentNo: z.string().min(5, "Program öğrenci no en az 5 karakter olmalıdır."),
  advisorName: z.string().min(2, "Danışman adı zorunludur."),
  admissionSemester: z.coerce.number().int().min(1).max(8),
  admissionGano: z.coerce.number().min(0).max(4),
  admissionType: z.enum(["ASIL", "YEDEK"]).default("ASIL"),
});

export type CsvStudentRow = z.infer<typeof csvStudentRowSchema>;

const EXPECTED_HEADERS = [
  "firstName",
  "lastName",
  "email",
  "mainStudentNo",
  "programStudentNo",
  "advisorName",
  "admissionSemester",
  "admissionGano",
  "admissionType",
] as const;

/**
 * Parses a UTF-8 CSV file containing student rows (supports comma or semicolon delimiters
 * and strips optional UTF-8 BOM).
 */
export function parseStudentsCsv(csvText: string): {
  validRows: CsvStudentRow[];
  errors: string[];
} {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return { validRows: [], errors: ["CSV dosyası boş."] };
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      validRows: [],
      errors: ["CSV dosyası başlık satırı ve en az bir öğrenci satırı içermelidir."],
    };
  }

  const headerLine = lines[0];
  const delimiter =
    headerLine.includes(";") && !headerLine.includes(",") ? ";" : ",";

  const headers = headerLine.split(delimiter).map((h) => h.trim());
  const missingHeaders = EXPECTED_HEADERS.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      validRows: [],
      errors: [`Eksik CSV sütunları: ${missingHeaders.join(", ")}`],
    };
  }

  const validRows: CsvStudentRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawCols = lines[i].split(delimiter).map((c) => c.trim());
    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = rawCols[idx] ?? "";
    });

    const parsed = csvStudentRowSchema.safeParse({
      firstName: rowObj.firstName,
      lastName: rowObj.lastName,
      email: rowObj.email,
      mainStudentNo: rowObj.mainStudentNo,
      programStudentNo: rowObj.programStudentNo,
      advisorName: rowObj.advisorName,
      admissionSemester: rowObj.admissionSemester,
      admissionGano: (rowObj.admissionGano || "").replace(",", "."),
      admissionType: (rowObj.admissionType || "ASIL").toUpperCase(),
    });

    if (!parsed.success) {
      errors.push(
        `Satır ${i + 1}: ${parsed.error.errors[0]?.message || "Geçersiz veri"}`
      );
    } else {
      validRows.push(parsed.data);
    }
  }

  return { validRows, errors };
}
