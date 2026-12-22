import type {
  CrmUserRegistrationField,
  CrmUserRegistrationDetail,
} from "./sdk-local/types/crm-users.types";
export type RegistrationDraft = Record<string, string>;
// Read the effective permissions without converting an unrelated edit into a
// migration of the legacy nulls. The baseline and the draft use the same values.
const permissionDefaults: Record<string, string> = {
  CADASTRO: "TOTAL",
  EDITA_CONTATOS: "SIM",
  EXCLUI_CONTATOS: "NAO",
  ALTERA_SENHA: "NAO",
};
export function userRegistrationDraft(
  fields: CrmUserRegistrationField[],
  detail?: CrmUserRegistrationDetail,
): RegistrationDraft {
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      field.type === "password"
        ? ""
        : field.type === "date"
          ? String(detail?.record[field.name] ?? "").slice(0, 10)
          : String(detail?.record[field.name] ?? permissionDefaults[field.name] ?? ""),
    ]),
  );
}
export function validateUserRegistration(
  fields: CrmUserRegistrationField[],
  draft: RegistrationDraft,
  original?: CrmUserRegistrationDetail,
) {
  const errors: Record<string, string> = {},
    changes: Record<string, string | number | null> = {};
  const before = userRegistrationDraft(fields, original);
  for (const field of fields) {
    // Validity has a separate version and must always be explicitly confirmed.
    if (field.name === "EXPIRA_EM") continue;
    const raw = draft[field.name] ?? "";
    if (field.type === "password" && original && raw === "") continue;
    if (original && raw === before[field.name]) continue;
    const value = field.type === "password" ? raw : raw.trim();
    if (!original && !value && !field.requiredOnCreate) continue;
    if (!value) {
      if (field.requiredOnCreate || !field.nullable || field.type === "password")
        errors[field.name] = "Preencha este campo.";
      else changes[field.name] = null;
      continue;
    }
    if (field.type === "number") {
      const number = Number(value);
      if (
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(number) ||
        (field.name === "DESATIVAR_EXIBICAO_WHATS" && number > 1) ||
        number > 2147483647
      )
        errors[field.name] =
          number > 2147483647
            ? "Esse valor é alto demais para o cadastro."
            : "Use um número inteiro igual ou maior que zero.";
      else changes[field.name] = number;
    } else {
      if (
        field.name === "WHATSAPP" &&
        (!/^\+?[\d\s().-]+$/.test(value) || !/^\d{8,15}$/.test(value.replace(/\D/g, "")))
      )
        errors[field.name] = "Confira o número com o código do país e o DDD.";
      if (field.type !== "date" && /[^\u0020-\u007e\u00a0-\u00ff]/.test(value))
        errors[field.name] = "Use caracteres compatíveis com o cadastro do CRM.";
      if (field.maxLength && [...value].length > field.maxLength)
        errors[field.name] = `Use no máximo ${field.maxLength} caracteres.`;
      if (field.name === "EMAIL" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
        errors[field.name] = "Informe um e-mail válido.";
      if (field.type === "select" && !field.options?.includes(value))
        errors[field.name] = "Selecione uma opção válida.";
      if (field.type === "date") {
        const parsed = new Date(`${value}T00:00:00Z`);
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          value < "1000-01-01" ||
          Number.isNaN(parsed.getTime()) ||
          parsed.toISOString().slice(0, 10) !== value
        )
          errors[field.name] = "Informe uma data válida.";
      }
      changes[field.name] = value;
    }
  }
  return {
    errors,
    changes,
    valid: Object.keys(errors).length === 0,
    hasChanges: Object.keys(changes).length > 0,
  };
}
