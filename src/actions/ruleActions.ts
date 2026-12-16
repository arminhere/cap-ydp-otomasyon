"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUserWithRole } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { INTEGER_RULE_KEYS, RULE_KEY_LABELS } from "@/lib/labels";

export type ProgramRuleUpdateResult = {
  success?: boolean;
  error?: string;
  ruleLabel?: string;
  oldValue?: number;
  newValue?: number;
  version?: number;
  sourceArticle?: string;
  reason?: string;
};

export async function updateProgramRuleAction(
  formData: FormData
): Promise<ProgramRuleUpdateResult> {
  const actor = await requireUserWithRole(["COORDINATOR"]);
  const ruleId = ((formData.get("ruleId") as string | null) || "").trim();
  const val = parseFloat(formData.get("value") as string);
  const rawArticle = ((formData.get("sourceArticle") as string | null) || "").trim();
  const reason =
    ((formData.get("reason") as string | null) || "").trim() ||
    "Senato kararı güncellemesi";

  if (!ruleId || !Number.isFinite(val) || val <= 0) {
    return { error: "Lütfen 0'dan büyük geçerli bir sayısal değer giriniz." };
  }

  const before = await db.programRule.findUnique({ where: { id: ruleId } });
  if (!before) {
    return { error: "Güncellenecek kural kaydı bulunamadı." };
  }
  if (before.ruleKey.includes("GANO") && val > 4) {
    return { error: "GANO kuralları 4.00'ten büyük olamaz." };
  }
  if (INTEGER_RULE_KEYS.has(before.ruleKey) && !Number.isInteger(val)) {
    return { error: "Bu kural tam sayı olmalıdır; ondalık değer girilemez." };
  }
  if (rawArticle.length > 0 && rawArticle.length < 2) {
    return { error: "Yönerge maddesi en az 2 karakter olmalıdır." };
  }

  const nextArticle = rawArticle.length > 0 ? rawArticle : before.sourceArticle;
  const nextVersion = (before.version ?? 1) + 1;

  await db.programRule.update({
    where: { id: before.id },
    data: {
      value: val,
      sourceArticle: nextArticle,
      version: nextVersion,
      effectiveFrom: new Date(),
    },
  });

  await db.programRuleHistory.create({
    data: {
      ruleId: before.id,
      programId: before.programId,
      ruleKey: before.ruleKey,
      oldValue: before.value,
      newValue: val,
      version: nextVersion,
      sourceArticle: nextArticle,
      changedBy: actor.id,
      reason,
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "UPDATE_PROGRAM_RULE",
    entityType: "ProgramRule",
    entityId: before.id,
    before: {
      value: before.value,
      version: before.version,
      sourceArticle: before.sourceArticle,
    },
    after: {
      value: val,
      version: nextVersion,
      sourceArticle: nextArticle,
      reason,
    },
  });

  revalidatePath("/koordinator/ayarlar");
  revalidatePath("/koordinator");
  revalidatePath("/bolum-baskani/genel-bakis");
  revalidatePath("/ogrenci/ilerleme");
  revalidatePath("/yonergeler");

  return {
    success: true,
    ruleLabel: RULE_KEY_LABELS[before.ruleKey] || before.description,
    oldValue: before.value,
    newValue: val,
    version: nextVersion,
    sourceArticle: nextArticle,
    reason,
  };
}

export async function createProgramRuleAction(
  formData: FormData
): Promise<{ success?: boolean; error?: string }> {
  const actor = await requireUserWithRole(["COORDINATOR"]);
  const programId = ((formData.get("programId") as string | null) || "").trim();
  const ruleKey = ((formData.get("ruleKey") as string | null) || "")
    .trim()
    .toUpperCase();
  const val = parseFloat(formData.get("value") as string);
  const description = ((formData.get("description") as string | null) || "").trim();
  const sourceArticle = ((formData.get("sourceArticle") as string | null) || "").trim();
  const reason =
    ((formData.get("reason") as string | null) || "").trim() ||
    "Yeni yönerge kuralı tanımlandı";

  if (!programId) {
    return { error: "Lütfen kuralın geçerli olacağı programı seçiniz." };
  }
  if (!/^[A-Z][A-Z0-9_]{2,49}$/.test(ruleKey)) {
    return {
      error:
        "Kural anahtarı büyük harf ile başlamalı ve yalnızca A-Z, 0-9 ve alt çizgi içermelidir (3–50 karakter).",
    };
  }
  if (!Number.isFinite(val) || val <= 0) {
    return { error: "Lütfen 0'dan büyük geçerli bir sayısal eşik değeri giriniz." };
  }
  if (ruleKey.includes("GANO") && val > 4) {
    return { error: "GANO kuralları 4.00'ten büyük olamaz." };
  }
  if (INTEGER_RULE_KEYS.has(ruleKey) && !Number.isInteger(val)) {
    return { error: "Bu kural tam sayı olmalıdır; ondalık değer girilemez." };
  }
  if (description.length < 5) {
    return { error: "Kural açıklaması en az 5 karakter olmalıdır." };
  }
  if (sourceArticle.length < 2) {
    return { error: "Yönerge maddesi en az 2 karakter olmalıdır." };
  }

  const existing = await db.programRule.findUnique({
    where: { programId_ruleKey: { programId, ruleKey } },
  });
  if (existing) {
    return { error: `Bu program için '${ruleKey}' anahtarı zaten tanımlıdır.` };
  }

  const created = await db.programRule.create({
    data: {
      programId,
      ruleKey,
      value: val,
      version: 1,
      description,
      sourceArticle,
      effectiveFrom: new Date(),
    },
  });

  await db.programRuleHistory.create({
    data: {
      ruleId: created.id,
      programId,
      ruleKey,
      oldValue: val,
      newValue: val,
      version: 1,
      sourceArticle,
      changedBy: actor.id,
      reason,
    },
  });

  await logAudit({
    actorId: actor.id,
    action: "CREATE_PROGRAM_RULE",
    entityType: "ProgramRule",
    entityId: created.id,
    after: {
      ruleKey,
      value: val,
      version: 1,
      sourceArticle,
      reason,
    },
  });

  revalidatePath("/koordinator/ayarlar");
  revalidatePath("/koordinator");
  revalidatePath("/yonergeler");

  return { success: true };
}
