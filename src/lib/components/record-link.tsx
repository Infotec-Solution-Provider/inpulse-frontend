"use client";

import type { ReactNode } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { frontendAssetPath, frontendBasePath } from "@/lib/frontend-versions";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { recordPath, type RecordReference } from "@/lib/record-links";

export function canOpenRecord(kind: RecordReference["kind"], role: string | null | undefined, parameters: Record<string, string>): boolean {
  if (!role || isExternalOperator(role)) return false;
  if (kind === "user") return role === "ADMIN";
  if (kind === "whatsapp-contact") return parameters.disable_contacts_crud !== "true";
  return true;
}

export default function RecordLink({ reference, children, unavailable = false, adminOnly = false }: {
  reference: RecordReference;
  children: ReactNode;
  unavailable?: boolean;
  adminOnly?: boolean;
}) {
  const { instance, user, impersonating } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const role = user?.NIVEL;
  if (!parameters || impersonating || unavailable || (adminOnly && role !== "ADMIN") || !canOpenRecord(reference.kind, role, parameters)) return <>{children}</>;
  const fullCustomer = role === "ADMIN" && isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const path = recordPath(instance, reference, fullCustomer);
  if (!path) return <>{children}</>;
  const version = frontendBasePath === "/nova" ? "new" : "legacy";
  return (
    <a
      className="underline decoration-current underline-offset-2 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      href={frontendAssetPath(path) + "#frontend-choice=" + version}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => { if (event.key === "Enter") event.stopPropagation(); }}
    >
      {children}<span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}
