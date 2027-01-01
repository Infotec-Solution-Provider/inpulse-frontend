"use client";

import { lazy, Suspense, useCallback, useState, type ReactNode } from "react";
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
      <div className="ip-crud-modal-host">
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
  const [stack, setStack] = useState<{ scope: string; dialogs: RecordTarget[] }>({ scope, dialogs: [] });
  if (stack.scope !== scope) setStack({ scope, dialogs: [] });

  // Keep the originating form mounted, including its filters, scroll and unsaved fields.
  const openRecord = useCallback((target: RecordTarget) => {
    setStack((previous) => ({ ...previous, dialogs: [...previous.dialogs, target] }));
  }, []);
  const closeRecord = useCallback((target: RecordTarget) => {
    setStack((previous) => previous.dialogs.at(-1) === target
      ? { ...previous, dialogs: previous.dialogs.slice(0, -1) }
      : previous);
  }, []);
  return (
    <OpenRecordContext.Provider value={openRecord}>
      {children}
      {stack.scope === scope && stack.dialogs.map((target, index) => (
        <Suspense key={index} fallback={
          <Dialog open aria-label="Carregando cadastro" onClose={() => closeRecord(target)}>
            <CircularProgress className="m-4" />
          </Dialog>
        }>
          <RecordDialog target={target} onClose={() => closeRecord(target)} />
        </Suspense>
      ))}
    </OpenRecordContext.Provider>
  );
}
