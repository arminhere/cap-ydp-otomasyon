import crypto from "crypto";
import PizZip from "pizzip";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const DANGEROUS_EXTENSION_RE =
  /\.(exe|bat|cmd|sh|js|mjs|cjs|php|html|htm|svg|ps1|vbs|dll)$/i;

const ALLOWED_EXTENSION_BY_MIME: Record<string, RegExp> = {
  "application/pdf": /\.pdf$/i,
  "image/png": /\.png$/i,
  "image/jpeg": /\.(jpe?g)$/i,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": /\.docx$/i,
};

const PDF_ACTIVE_PATTERN =
  /\/(JavaScript|JS|Launch|OpenAction|AA|SubmitForm)\b|\/JS\s*\(|<script/i;

const COMMON_WEAK_PASSWORDS = new Set([
  "password123!",
  "1234567890a!",
  "qwerty12345!",
  "selcuk12345!",
  "admin123456!",
  "password1234!",
  "p@ssword1234",
]);

/**
 * Enforces strong password policy:
 * length >= 10, uppercase, lowercase, digit, special character, and not a common pattern.
 */
export function validatePasswordStrength(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!password || password.length < 10) {
    return {
      valid: false,
      error: "Şifre en az 10 karakter uzunluğunda olmalıdır.",
    };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return {
      valid: false,
      error: "Çok yaygın veya tahmin edilebilir bir şifre kullanılamaz.",
    };
  }
  if (!/[A-Z]/.test(password)) {
    return {
      valid: false,
      error: "Şifre en az bir büyük harf (A-Z) içermelidir.",
    };
  }
  if (!/[a-z]/.test(password)) {
    return {
      valid: false,
      error: "Şifre en az bir küçük harf (a-z) içermelidir.",
    };
  }
  if (!/[0-9]/.test(password)) {
    return {
      valid: false,
      error: "Şifre en az bir rakam (0-9) içermelidir.",
    };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return {
      valid: false,
      error: "Şifre en az bir özel karakter (!@#$%^&* vb.) içermelidir.",
    };
  }
  return { valid: true };
}

/**
 * Generates a cryptographically random 14-character password guaranteed
 * to satisfy validatePasswordStrength.
 */
export function generateStrongTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const specials = "!@#$%&*?";
  const all = upper + lower + digits + specials;

  const chars: string[] = [
    upper[crypto.randomInt(0, upper.length)],
    lower[crypto.randomInt(0, lower.length)],
    digits[crypto.randomInt(0, digits.length)],
    specials[crypto.randomInt(0, specials.length)],
  ];

  for (let i = chars.length; i < 14; i++) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

/**
 * Validates uploaded files by size, filename extension, magic bytes,
 * and active/malicious payload markers.
 */
export function validateUploadedFile(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): { valid: boolean; error?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Yüklenen dosya boş olamaz." };
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: "Dosya boyutu 10MB sınırını aşamaz." };
  }

  const cleanName = (fileName || "").trim();
  if (!cleanName || DANGEROUS_EXTENSION_RE.test(cleanName)) {
    return {
      valid: false,
      error: "Güvenlik nedeniyle bu dosya uzantısı kabul edilmemektedir.",
    };
  }

  // Also guard against double extensions where an inner segment is dangerous
  const nameParts = cleanName.split(".");
  if (nameParts.length > 2) {
    for (let i = 1; i < nameParts.length - 1; i++) {
      if (DANGEROUS_EXTENSION_RE.test(`.${nameParts[i]}`)) {
        return {
          valid: false,
          error: "Güvenlik nedeniyle çift uzantılı şüpheli dosya adları kabul edilmemektedir.",
        };
      }
    }
  }

  const expectedExtRe = ALLOWED_EXTENSION_BY_MIME[mimeType];
  if (!expectedExtRe) {
    return {
      valid: false,
      error: "Yalnızca PDF, DOCX, PNG ve JPEG dosyalarına izin verilmektedir.",
    };
  }

  if (!expectedExtRe.test(cleanName)) {
    return {
      valid: false,
      error: "Dosya uzantısı ile dosya türü birbiriyle uyuşmamaktadır.",
    };
  }

  if (mimeType === "application/pdf") {
    const isPdfMagic =
      buffer.length >= 5 &&
      buffer[0] === 0x25 && // %
      buffer[1] === 0x50 && // P
      buffer[2] === 0x44 && // D
      buffer[3] === 0x46 && // F
      buffer[4] === 0x2d; // -
    if (!isPdfMagic) {
      return {
        valid: false,
        error: "Dosya içeriği geçerli bir PDF belgesi ile uyuşmuyor.",
      };
    }
    const contentLatin1 = buffer.toString("latin1");
    if (PDF_ACTIVE_PATTERN.test(contentLatin1)) {
      return {
        valid: false,
        error: "Güvenlik taraması: PDF içinde etkin betik veya çalıştırılabilir içerik tespit edildi.",
      };
    }
    return { valid: true };
  }

  if (mimeType === "image/png") {
    const isPngMagic =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    if (!isPngMagic) {
      return {
        valid: false,
        error: "Dosya içeriği geçerli bir PNG görseli ile uyuşmuyor.",
      };
    }
    return { valid: true };
  }

  if (mimeType === "image/jpeg") {
    const isJpegMagic =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (!isJpegMagic) {
      return {
        valid: false,
        error: "Dosya içeriği geçerli bir JPEG görseli ile uyuşmuyor.",
      };
    }
    return { valid: true };
  }

  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const isZipMagic =
      buffer.length >= 4 &&
      buffer[0] === 0x50 && // P
      buffer[1] === 0x4b && // K
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;
    if (!isZipMagic) {
      return {
        valid: false,
        error: "Dosya içeriği geçerli bir Word (DOCX) belgesi ile uyuşmuyor.",
      };
    }
    try {
      const zip = new PizZip(buffer);
      if (!zip.file("[Content_Types].xml") || !zip.file("word/document.xml")) {
        return {
          valid: false,
          error: "Word (DOCX) belgesi eksik veya bozuk yapı içeriyor.",
        };
      }
      if (zip.file("word/vbaProject.bin")) {
        return {
          valid: false,
          error: "Güvenlik taraması: Makro içeren Word belgeleri kabul edilmemektedir.",
        };
      }
    } catch {
      return {
        valid: false,
        error: "Word (DOCX) dosyası doğrulanamadı veya bozuk.",
      };
    }
    return { valid: true };
  }

  return { valid: false, error: "Desteklenmeyen dosya türü." };
}

/**
 * Ensures internal stack traces, SQL errors, or Prisma details are never exposed.
 */
export function sanitizeErrorMessage(
  _err: unknown,
  fallback = "İşlem sırasında beklenmeyen bir hata oluştu. Lütfen tekrar deneyiniz."
): string {
  return fallback;
}
