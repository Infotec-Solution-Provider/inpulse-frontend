const plainDecimal = /^\d+(?:\.\d{1,2})?$/;
const localizedDecimal = /^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/;

/** Empty input clears a goal. Undefined represents an invalid value. */
export function parseGoalValue(input: string, integer = false): number | null | undefined {
  const value = input.trim();
  if (!value) return null;
  if (integer && !/^\d+$/.test(value)) return undefined;

  const normalized = plainDecimal.test(value)
    ? value
    : localizedDecimal.test(value)
      ? value.replace(/\./g, "").replace(",", ".")
      : "";

  if (!normalized) return undefined;
  const parsed = Number(normalized);
  const max = integer ? 2_147_483_647 : Number.MAX_SAFE_INTEGER / 100;
  return parsed <= max ? parsed : undefined;
}

export const goalAmountHint = "Use até duas casas decimais. Exemplo: 1.234,56";
export const goalCountHint = "Informe uma quantidade inteira maior ou igual a zero.";
