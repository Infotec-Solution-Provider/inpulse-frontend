/** Positive, signed INT shared by the Delphi setting and the per-user fallback. */
export function parseWarningDays(text: string | null) {
  if (!text || !/^\d+$/.test(text.trim())) return null;
  const days = Number(text);
  return days > 0 && days <= 2147483647 ? days : null;
}
