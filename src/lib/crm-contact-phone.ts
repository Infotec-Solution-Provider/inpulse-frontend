import type { CustomerCrmField, CustomerCrmRecord } from "./sdk-local/types/customer-crm.types";

const contactPhoneSlots = [
  ["AREA_CEL", "CELULAR"],
  ["AREA_DIRETO", "FONE_DIRETO"],
  ["AREA_RESI", "FONE_RESIDENCIAL"],
] as const;

// Códigos nacionais em uso, publicados pelo Ministério das Comunicações.
export const brazilianAreaCode = /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])$/;

export type ContactPhoneField = {
  area: CustomerCrmField;
  number: CustomerCrmField;
};

export type ContactPhoneDraft = Record<string, string | undefined>;

export function contactPhoneFields(fields: CustomerCrmField[]): ContactPhoneField[] {
  return contactPhoneSlots.flatMap(([areaName, numberName]) => {
    const area = fields.find((field) => field.name === areaName && field.type === "text");
    const number = fields.find((field) => field.name === numberName && field.type === "text");
    return area && number ? [{ area, number }] : [];
  });
}

function nationalDigits(input: string) {
  const text = input.trim();
  if (!/^\+?[\d\s().-]*$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) return digits.startsWith("55") ? digits.slice(2) : null;
  return /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
}

function formatNationalPhone(digits: string) {
  if (digits.length < 3) return digits;
  const split = digits.length === 11 ? 7 : 6;
  const suffix = digits.slice(split);
  return `(${digits.slice(0, 2)}) ${digits.slice(2, split)}${suffix ? `-${suffix}` : ""}`;
}

export function formatContactPhoneInput(input: string) {
  const digits = nationalDigits(input);
  if (digits === null || digits.length > 11 || (!digits && input.trim())) return input;
  if (input.trimStart().startsWith("+") && digits.length < 10) return input;
  return formatNationalPhone(digits);
}

export function parseCustomerPrimaryPhone(input: string) {
  const digits = nationalDigits(input);
  if (!digits || !/^[1-9]\d{9,10}$/.test(digits)) return null;
  return { AREA1: Number(digits.slice(0, 2)), FONE1: digits.slice(2) };
}

export function storedContactPhone(draft: CustomerCrmRecord | undefined, { area, number }: ContactPhoneField) {
  const areaCode = String(draft?.[area.name] ?? "");
  const digits = String(draft?.[number.name] ?? "");
  return /^\d{2}$/.test(areaCode) && /^\d{8,9}$/.test(digits)
    ? formatNationalPhone(areaCode + digits)
    : [areaCode, digits].filter(Boolean).join(" ");
}

export function parseContactPhone(input: string, { area, number }: ContactPhoneField) {
  if (!input.trim()) {
    if (area.required || number.required) return { error: "Informe um telefone completo com DDD." };
    return { areaCode: area.nullable ? null : "", localNumber: number.nullable ? null : "" };
  }
  const digits = nationalDigits(input);
  if (digits === null) {
    return { error: input.trimStart().startsWith("+") && !input.trimStart().startsWith("+55")
      ? "Use um telefone do Brasil (+55)."
      : "Use apenas números, espaços, parênteses e hífen." };
  }
  if (digits.length < 10) return { error: "Informe o DDD junto com o número completo." };
  const areaCode = digits.slice(0, 2);
  const localNumber = digits.slice(2);
  if (!brazilianAreaCode.test(areaCode)) return { error: "Confira o DDD informado." };
  const isMobile = /^9\d{8}$/.test(localNumber);
  if (number.name === "CELULAR" && !isMobile) {
    return { error: "Informe um celular com 9 dígitos, começando por 9." };
  }
  if (!isMobile && !/^\d{8}$/.test(localNumber)) {
    return { error: "Informe um telefone fixo de 8 dígitos ou um celular de 9 dígitos." };
  }
  if (areaCode.length > (area.maxLength ?? Infinity) || localNumber.length > (number.maxLength ?? Infinity)) {
    return { error: "O número completo não cabe no campo deste cadastro." };
  }
  return { areaCode, localNumber };
}

export function contactPhonePayload(fields: CustomerCrmField[], draft: ContactPhoneDraft, original?: CustomerCrmRecord) {
  const values: CustomerCrmRecord = {};
  const errors: Record<string, string> = {};
  for (const slot of contactPhoneFields(fields)) {
    const input = draft[slot.number.name];
    if (input === undefined) {
      if (!original && (slot.area.required || slot.number.required)) {
        errors[slot.number.name] = "Informe um telefone completo com DDD.";
      }
      continue;
    }
    const originalValue = storedContactPhone(original, slot);
    if (input === originalValue && (original || (!slot.area.required && !slot.number.required))) continue;
    const parsed = parseContactPhone(input, slot);
    if (parsed.error !== undefined) {
      errors[slot.number.name] = parsed.error;
      continue;
    }
    values[slot.area.name] = parsed.areaCode;
    values[slot.number.name] = parsed.localNumber;
  }
  return { values, errors };
}
