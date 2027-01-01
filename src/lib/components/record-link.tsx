"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { recordId, type RecordReference } from "@/lib/record-links";

export type RecordTarget = {
  id: number;
  readOnly: boolean;
} & (
  | { kind: "user" | "customer" | "whatsapp-contact" }
  | { kind: "customer-contact"; customerId: number; onCustomerChange?: () => void }
);

export const OpenRecordContext = createContext<((target: RecordTarget) => void) | null>(null);

export function canOpenRecord(kind: RecordReference["kind"], role: string | null | undefined, parameters: Record<string, string>): boolean {
  if (!role || isExternalOperator(role)) return false;
  if (kind === "user") return role === "ADMIN";
  if (kind === "whatsapp-contact") return parameters.disable_contacts_crud !== "true";
  return true;
}

export default function RecordLink({ reference, children, unavailable, adminOnly, readOnly = false, onOpen, onCustomerChange }: {
  reference: RecordReference;
  children: ReactNode;
  unavailable?: boolean;
  adminOnly?: boolean;
  readOnly?: boolean;
  onOpen?: () => void;
  onCustomerChange?: () => void;
}) {
  const { instance, user, impersonating } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const openRecord = useContext(OpenRecordContext);
  const role = user?.NIVEL;
  const id = recordId(reference.id);
  if (!instance || !parameters || impersonating || unavailable || id === null ||
      (adminOnly && role !== "ADMIN") || !canOpenRecord(reference.kind, role, parameters)) {
    return <>{children}</>;
  }
  let target: RecordTarget;
  if (reference.kind === "customer-contact") {
    const customerId = recordId(reference.customerId);
    if (customerId === null) return <>{children}</>;
    target = { kind: reference.kind, id, customerId, readOnly, onCustomerChange };
  } else {
    target = { kind: reference.kind, id, readOnly };
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className="ip-record-link cursor-pointer underline decoration-current underline-offset-2 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        event.currentTarget.focus({ preventScroll: true });
        if (onOpen) onOpen();
        else openRecord?.(target);
      }}
    >
      {children}
    </button>
  );
}
