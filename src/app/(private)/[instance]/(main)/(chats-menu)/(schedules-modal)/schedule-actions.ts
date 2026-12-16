import type { UnifiedSchedule } from "@/lib/sdk-local";

export type DialAgendaSchedule = (schedule: Pick<
  UnifiedSchedule, "scheduleId" | "channel" | "customerId" | "contactPhone"
>) => Promise<void>;
