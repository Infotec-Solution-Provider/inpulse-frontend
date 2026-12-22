"use client";

import { TextField } from "@mui/material";
import {
  customerDocumentDigits,
  documentInputProps,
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
  const input = documentInputProps(
    value ?? "",
    (text) => customerDocumentDigits(text, limit),
    (digits) => formatCustomerDocument(digits, kind, person, state),
    onChange,
  );
  return (
    <TextField
      fullWidth
      label={label ?? (kind === "CPF_CNPJ" ? "CPF/CNPJ" : "RG / Inscrição estadual")}
      {...input}
      size={size}
      required={required}
      disabled={disabled}
      error={Boolean(error)}
      helperText={error}
      slotProps={{ input: { readOnly }, htmlInput: { inputMode: "numeric" } }}
    />
  );
}
