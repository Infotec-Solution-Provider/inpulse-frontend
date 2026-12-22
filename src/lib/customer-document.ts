import type { ChangeEvent } from "react";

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
  return applyMask(
    digits,
    Array.from({ length: Math.ceil(digits.length / 3) }, () => "000").join("."),
  );
}

/** Preserve the logical cursor position when editing a separator or switching masks. */
export function documentInputProps(
  value: string,
  normalize: (input: string) => string,
  format: (raw: string) => string,
  onChange: (raw: string) => void,
) {
  const displayed = format(value);
  return {
    value: displayed,
    onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
      const input = event.target;
      const position = input.selectionStart ?? input.value.length;
      let count = normalize(input.value.slice(0, position)).length;
      let raw = normalize(input.value);
      const inputType = (event.nativeEvent as InputEvent).inputType;
      if (input.value.length < displayed.length && raw === normalize(displayed)) {
        const removed =
          inputType === "deleteContentBackward"
            ? count - 1
            : inputType === "deleteContentForward"
              ? count
              : -1;
        if (removed >= 0) {
          raw = raw.slice(0, removed) + raw.slice(removed + 1);
          count = removed;
        }
      }
      onChange(raw);
      if (position === input.value.length) return;
      const formatted = format(raw);
      let caret = 0;
      for (let seen = 0; caret < formatted.length && seen < count; caret++) {
        if (/[a-z0-9]/i.test(formatted[caret])) seen++;
      }
      requestAnimationFrame(() => {
        if (document.activeElement === input && input.value === formatted)
          input.setSelectionRange(caret, caret);
      });
    },
  };
}
