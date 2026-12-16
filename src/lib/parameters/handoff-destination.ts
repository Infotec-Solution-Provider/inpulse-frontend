type HandoffDraft =
  | { type: "supervision" }
  | { type: "wallet"; walletId?: number }
  | { type: "user"; userId?: number };

function positiveId(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function parseHandoffDraft(value: string | null): HandoffDraft | null {
  if (value === null) return null;

  try {
    const destination = JSON.parse(value);
    switch (destination?.type) {
      case "supervision":
        return { type: "supervision" };
      case "wallet":
        return { type: "wallet", walletId: positiveId(destination.walletId) };
      case "user":
        return { type: "user", userId: positiveId(destination.userId) };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function sameHandoffDestination(value: string | null, savedValue: string | null) {
  if (value === savedValue) return true;
  const draft = parseHandoffDraft(value);
  const saved = parseHandoffDraft(savedValue);
  return draft !== null && saved !== null && JSON.stringify(draft) === JSON.stringify(saved);
}

export function handoffDestinationError(value: string): string | undefined {
  const destination = parseHandoffDraft(value);
  if (destination === null) return "Escolha um destino válido.";
  if (destination.type === "wallet" && !destination.walletId) return "Selecione uma carteira.";
  if (destination.type === "user" && !destination.userId) return "Selecione um usuário.";
}
