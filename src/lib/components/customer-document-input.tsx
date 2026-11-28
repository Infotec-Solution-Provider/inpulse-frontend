"use client";

import { TextField } from "@mui/material";
import {
  customerDocumentDigits,
  formatCustomerDocument,
  type CustomerDocumentKind,
} from "@/lib/customer-document";

export default function CustomerDocumentInput({
  kind,
  value,
  onChange,
  person,
  state,
  maxLength,
  label,
  required,
  readOnly,
  disabled,
  error,
  size = "small",
}: {
  kind: CustomerDocumentKind;
  value?: string | null;
  onChange: (digits: string) => void;
  person?: string | null;
  state?: string | null;
  maxLength?: number;
  label?: string;
  required?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  error?: string;
  size?: "small" | "medium";
}) {
  const limit = Math.min(maxLength ?? 20, kind === "CPF_CNPJ" ? 14 : 20);
  const displayed = formatCustomerDocument(value ?? "", kind, person, state);
  return (
    <TextField
      fullWidth
      label={label ?? (kind === "CPF_CNPJ" ? "CPF/CNPJ" : "RG / Inscrição estadual")}
      value={displayed}
      size={size}
      required={required}
      disabled={disabled}
      error={Boolean(error)}
      helperText={error}
      slotProps={{ input: { readOnly }, htmlInput: { inputMode: "numeric" } }}
      onChange={(event) => {
        const input = event.target as HTMLInputElement;
        const position = input.selectionStart ?? input.value.length;
        let count = customerDocumentDigits(input.value.slice(0, position), limit).length;
        let digits = customerDocumentDigits(input.value, limit);
        const inputType = (event.nativeEvent as InputEvent).inputType;
        if (digits === displayed.replace(/\D/g, "") && input.value.length < displayed.length) {
          const removed = inputType === "deleteContentBackward" ? count - 1
            : inputType === "deleteContentForward" ? count : -1;
          if (removed >= 0) {
            digits = digits.slice(0, removed) + digits.slice(removed + 1);
            count = removed;
          }
        }
        onChange(digits);
        if (position === input.value.length) return;
        const formatted = formatCustomerDocument(digits, kind, person, state);
        let caret = 0;
        for (let seen = 0; caret < formatted.length && seen < count; caret++) {
          if (/\d/.test(formatted[caret])) seen++;
        }
        requestAnimationFrame(() => {
          if (document.activeElement === input && input.value === formatted) input.setSelectionRange(caret, caret);
        });
      }}
    />
  );
}
