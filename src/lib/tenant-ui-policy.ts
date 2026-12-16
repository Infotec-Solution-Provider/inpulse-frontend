import type { User } from "@/lib/sdk-local";

/** Optional session capabilities. The backend remains the authority for every operation. */
export interface TenantUiPolicy {
  revision: string;
  sharedUserIds: number[];
  canTransferAttendance: boolean;
  canUseAdminTransferTarget: boolean;
  excludedOperatorIds: number[];
  crmSectorId?: number;
  whatsappSectorId?: number;
  crmSectorByWhatsappSector?: Record<string, number>;
}

export function canTransferTo(policy: TenantUiPolicy | null | undefined, targetUserId: number): boolean {
  if (!policy) return true;
  if (!policy.canTransferAttendance || policy.excludedOperatorIds.includes(targetUserId)) return false;
  return targetUserId !== -1 || policy.canUseAdminTransferTarget;
}
export function canTransferToOperator(
  policy: TenantUiPolicy | null | undefined,
  user: Pick<User, "CODIGO" | "ATIVO"> & { DESATIVAR_EXIBICAO_WHATS?: boolean | number | string | null },
): boolean {
  const hidden = user.DESATIVAR_EXIBICAO_WHATS;
  const numeric = Number(hidden ?? 0);
  const isHidden = hidden === true || hidden === "true" || (!Number.isNaN(numeric) && numeric !== 0);
  return user.ATIVO !== "NAO" && !isHidden && canTransferTo(policy, user.CODIGO);
}
