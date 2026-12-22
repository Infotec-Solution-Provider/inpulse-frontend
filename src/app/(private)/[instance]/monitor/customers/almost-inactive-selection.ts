import { batchLimit, type BatchPreview } from "../telephony/schedule-batch";
import type { AlmostInactiveCustomer } from "./almost-inactive-data";

export type SelectionMode = "customers" | "schedules";
export type Target = Pick<AlmostInactiveCustomer, "customerId" | "inactivityDate">;
export type Selection = {
  mode: SelectionMode;
  // Keyed by customer for creation, by schedule for rescheduling. No full rows or personal data in storage.
  targets: Map<number, Target>;
};

export const selectionLimit = (mode: SelectionMode) => mode === "customers" ? 50 : batchLimit;

export function canCreate(item: Pick<AlmostInactiveCustomer, "registration" | "schedules">) {
  return item.registration === "active" && item.schedules.length === 0;
}

export function toggleTarget(selection: Selection, id: number, { customerId, inactivityDate }: Target): Selection {
  const targets = new Map(selection.targets);
  if (targets.has(id)) targets.delete(id);
  else if (targets.size < selectionLimit(selection.mode)) targets.set(id, { customerId, inactivityDate });
  return { ...selection, targets };
}

export function removeProcessed(
  selection: Selection | null, mode: SelectionMode, ids: number[],
): Selection | null {
  if (!selection || selection.mode !== mode) return selection;
  const targets = new Map(selection.targets);
  for (const id of ids) targets.delete(id);
  return targets.size ? { mode, targets } : null;
}

export function checkSelectedCustomers(selection: Selection, preview: BatchPreview) {
  for (const row of preview.items) {
    if (row.reason !== null) continue;
    const id = selection.mode === "customers" ? row.customerId : row.scheduleId;
    if (!id || selection.targets.get(id)?.customerId !== row.customerId)
      throw new Error("O cliente da ficha mudou. Atualize a lista e confira sua seleção.");
  }
}

// Both values are civil dates in the CRM, independent of the browser's time zone.
export function outsideDeadline(scheduledAt: string, inactivityDate: string) {
  return scheduledAt.slice(0, 10) >= inactivityDate;
}
