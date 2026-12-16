export type DeactivationCustomer = { id: number; name: string; erp: string | null; active: boolean | number };
export type DeactivationSchedule = { id: number; customerId: number; campaignId: number; campaign: string | null; scheduledAt: string | null };
export type DeactivationDecision = { scheduleId: number; destination: number };
export type DeactivationOption = { campaignId: number; id: number; name: string };
export type DeactivationPreview = {
  active: boolean;
  customers: DeactivationCustomer[];
  loyaltyCount: number;
  next: DeactivationSchedule[];
  review: DeactivationSchedule[];
  returning: number[];
  blocked: number[];
  activeCall: boolean;
  options: DeactivationOption[];
  version: string;
};
export type DeactivationReceipt = {
  operationId: string;
  operatorId: number;
  loyaltyCount: number;
  decisions: DeactivationDecision[];
  pendingReview: number;
  erpCustomers: DeactivationCustomer[];
};
export type DeactivationReview = {
  receipt: DeactivationReceipt;
  options: DeactivationOption[];
  items: (DeactivationSchedule & {
    resolved: boolean;
    alreadyResolved: boolean;
    blocked: boolean;
    version: string;
  })[];
  cases: { operationId: string; createdAt: string }[]; erpConfirmed: boolean;
};
