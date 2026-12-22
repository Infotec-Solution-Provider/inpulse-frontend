"use client";

import {
  customerDocumentDigits,
  documentInputProps,
  formatCustomerDocument,
} from "@/lib/customer-document";
import type { CustomerFilters, FieldName } from "./model";

type DocumentField = "document" | "stateRegistration";

function normalize(name: DocumentField, value: string) {
  if (name === "document") return customerDocumentDigits(value, 14);
  return value
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase()
    .slice(0, 20);
}

export function formatFilterDocument(name: DocumentField, values: CustomerFilters) {
  const raw = normalize(name, values[name] ?? "");
  if (name === "document") return formatCustomerDocument(raw, "CPF_CNPJ");
  const person = values.personType === "F" ? "FIS" : values.personType === "J" ? "JUR" : undefined;
  if (person !== "JUR" && /^\d{8}X$/.test(raw))
    return formatCustomerDocument(raw.slice(0, 8), "IE_RG", "FIS") + "-X";
  // Legacy registrations can contain letters, including the literal ISENTO.
  if (/[A-Z]/.test(raw)) return raw;
  return formatCustomerDocument(
    raw,
    "IE_RG",
    person,
    typeof values.state === "string" ? values.state : undefined,
  );
}

export function DocumentFilter({
  name,
  values,
  onChange,
  label,
}: {
  name: DocumentField;
  values: CustomerFilters;
  onChange: (key: FieldName, value: string) => void;
  label: string;
}) {
  const input = documentInputProps(
    values[name] ?? "",
    (text) => normalize(name, text),
    (raw) => formatFilterDocument(name, { ...values, [name]: raw }),
    (raw) => onChange(name, raw),
  );

  return (
    <label>
      {label}
      <input
        type="text"
        autoComplete="off"
        inputMode={name === "document" ? "numeric" : "text"}
        {...input}
      />
    </label>
  );
}
