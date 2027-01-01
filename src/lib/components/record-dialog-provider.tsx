"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CircularProgress, Dialog, Modal } from "@mui/material";
import { usePathname } from "next/navigation";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { OpenRecordContext, type RecordTarget } from "./record-link";

const UsersProvider = lazy(() => import("@/app/(private)/[instance]/(cruds)/users/users-context"));
const CustomerCrmDetailModal = lazy(() => import("@/app/(private)/[instance]/(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal"));
const ContactEditor = lazy(async () => ({
  default: (await import("@/app/(private)/[instance]/(main)/(chat)/(actions)/edit-contact-modal")).ContactEditor,
}));

function RecordDialog({ target, onClose }: { target: RecordTarget; onClose: () => void }) {
  const { parameters, updateChatContact, currentChat } = useWhatsappContext();
  const customerHost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The parent modal can reclaim focus while the loading dialog unmounts.
    const host = customerHost.current;
    if (!host) return;
    const frame = requestAnimationFrame(() => {
      if (!host.contains(document.activeElement) && !host.closest('[aria-hidden="true"]')) {
        host.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (target.kind === "user") {
    return <UsersProvider standalone={{ userId: target.id, onClose }} />;
  }
  if (target.kind === "whatsapp-contact") {
    return (
      <ContactEditor
        dialog
        contactId={target.id}
        customer={currentChat?.chatType === "wpp" && currentChat.contact?.id === target.id ? currentChat.customer : null}
        readOnly={target.readOnly}
        onClose={onClose}
        onSaved={(updated, customer) => {
          updateChatContact(updated.id, updated.name, customer);
          onClose();
        }}
      />
    );
  }
  const contact = target.kind === "customer-contact" ? target : null;
  return (
    <Modal open className="flex items-center justify-center" onClose={(_, reason) => {
      if (reason === "escapeKeyDown") onClose();
    }}>
      <div ref={customerHost} tabIndex={-1} className="ip-crud-modal-host">
        <CustomerCrmDetailModal
          customerId={contact?.customerId ?? target.id}
          focusedContactId={contact?.id}
          onCustomerChange={contact?.onCustomerChange}
          initialTab={contact ? "contacts" : "main"}
          canEdit={!target.readOnly && parameters.customer_detail_edit_enabled === "true"}
          readOnly={target.readOnly}
          onClose={onClose}
        />
      </div>
    </Modal>
  );
}

export default function RecordDialogProvider({ children }: { children: ReactNode }) {
  const { instance, user, token, impersonating } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const pathname = usePathname();
  const scope = JSON.stringify([instance, user?.CODIGO, user?.NIVEL, !!token, impersonating, pathname, parameters?.disable_contacts_crud]);
  const [stack, setStack] = useState<{ scope: string; dialogs: { target: RecordTarget; trigger: Element | null }[] }>({ scope, dialogs: [] });
  if (stack.scope !== scope) setStack({ scope, dialogs: [] });

  // Keep the originating form mounted, including its filters, scroll and unsaved fields.
  const openRecord = useCallback((target: RecordTarget) => {
    const trigger = document.activeElement;
    setStack((previous) => ({ ...previous, dialogs: [...previous.dialogs, { target, trigger }] }));
  }, []);
  const closeRecord = useCallback((target: RecordTarget, trigger: Element | null) => {
    setStack((previous) => previous.dialogs.at(-1)?.target === target
      ? { ...previous, dialogs: previous.dialogs.slice(0, -1) }
      : previous);
    requestAnimationFrame(() => {
      if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.closest('[aria-hidden="true"]')) {
        trigger.focus({ preventScroll: true });
      }
    });
  }, []);
  return (
    <OpenRecordContext.Provider value={openRecord}>
      {children}
      {stack.scope === scope && stack.dialogs.map(({ target, trigger }, index) => (
        <Suspense key={index} fallback={
          <Dialog open aria-label="Carregando cadastro" onClose={() => closeRecord(target, trigger)}>
            <CircularProgress className="m-4" />
          </Dialog>
        }>
          <RecordDialog target={target} onClose={() => closeRecord(target, trigger)} />
        </Suspense>
      ))}
    </OpenRecordContext.Provider>
  );
}
