export type CustomerDocumentKind = "CPF_CNPJ" | "IE_RG";

export function customerDocumentDigits(value: string, limit: number) {
  return value.replace(/\D/g, "").slice(0, limit);
}

function applyMask(digits: string, mask: string) {
  let result = "";
  let index = 0;
  for (const character of mask) {
    if (index === digits.length) break;
    result += character === "0" ? digits[index++] : character;
  }
  return result + digits.slice(index);
}

export function formatCustomerDocument(
  value: string,
  kind: CustomerDocumentKind,
  person?: string | null,
  state?: string | null,
) {
  const digits = value.replace(/\D/g, "");
  if (kind === "CPF_CNPJ") {
    return applyMask(digits, digits.length > 11 ? "00.000.000/0000-00" : "000.000.000-00");
  }
  if (person === "FIS" || (!person && digits.length === 9)) {
    if (digits.length <= 9) return applyMask(digits, "00.000.000-0");
    if (digits.length === 11) return applyMask(digits, "000.000.000-00");
  }
  if (person === "JUR" && state?.toUpperCase() === "RS" && digits.length <= 10) {
    return applyMask(digits, "000/0000000");
  }
  return applyMask(digits, Array.from({ length: Math.ceil(digits.length / 3) }, () => "000").join("."));
}
