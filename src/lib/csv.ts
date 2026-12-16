import { z } from "zod";

export const csvStudentRowSchema = z.object({
  firstName: z.string().min(2, "Ad en az 2 karakter olmalıdır."),
  lastName: z.string().min(2, "Soyad en az 2 karakter olmalıdır."),
  email: z.string().email("Geçerli bir e-posta adresi giriniz."),
  mainStudentNo: z.string().min(5, "Ana dal öğrenci no en az 5 karakter olmalıdır."),
  programStudentNo: z.string().min(5, "Program öğrenci no en az 5 karakter olmalıdır."),
  advisorName: z.string().min(2, "Danışman adı zorunludur."),
  admissionSemester: z.coerce
    .number({ invalid_type_error: "Kabul yarıyılı sayı olmalıdır." })
    .int("Kabul yarıyılı tam sayı olmalıdır.")
    .min(1, "Kabul yarıyılı en az 1 olmalıdır.")
    .max(8, "Kabul yarıyılı en fazla 8 olabilir."),
  admissionGano: z.coerce
    .number({ invalid_type_error: "Kabul GANO sayı olmalıdır." })
    .min(0, "Kabul GANO en az 0.00 olmalıdır.")
    .max(4, "Kabul GANO en fazla 4.00 olabilir."),
  admissionType: z
    .enum(["ASIL", "YEDEK"], {
      errorMap: () => ({ message: "Kabul türü ASIL veya YEDEK olmalıdır." }),
    })
    .default("ASIL"),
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
 * Detects delimiter (';' vs ',') from the first CSV line outside double quotes.
 */
function detectDelimiter(headerLine: string): string {
  let inQuotes = false;
  let hasSemicolon = false;
  let hasComma = false;

  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ";") hasSemicolon = true;
      else if (ch === ",") hasComma = true;
      else if (ch === "\n" || ch === "\r") break;
    }
  }

  return hasSemicolon && !hasComma ? ";" : ",";
}

/**
 * RFC 4180 compliant CSV parser supporting quoted fields, embedded delimiters/newlines,
 * and escaped double-quotes ("").
 */
function parseCsvRecords(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      row.push(field.trim());
      field = "";
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return rows;
}

/**
 * Parses a UTF-8 CSV file containing student rows (supports RFC 4180 quoted fields,
 * comma or semicolon delimiters, and strips optional UTF-8 BOM).
 */
export function parseStudentsCsv(csvText: string): {
  validRows: CsvStudentRow[];
  errors: string[];
} {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return { validRows: [], errors: ["CSV dosyası boş."] };
  }

  const delimiter = detectDelimiter(cleaned);
  const records = parseCsvRecords(cleaned, delimiter);

  if (records.length < 2) {
    return {
      validRows: [],
      errors: ["CSV dosyası başlık satırı ve en az bir öğrenci satırı içermelidir."],
    };
  }

  const headers = records[0];
  const missingHeaders = EXPECTED_HEADERS.filter((h) => !headers.includes(h));
  if (missingHeaders.length > 0) {
    return {
      validRows: [],
      errors: [`Eksik CSV sütunları: ${missingHeaders.join(", ")}`],
    };
  }

  const validRows: CsvStudentRow[] = [];
  const errors: string[] = [];

  for (let i = 1; i < records.length; i++) {
    const rawCols = records[i];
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
