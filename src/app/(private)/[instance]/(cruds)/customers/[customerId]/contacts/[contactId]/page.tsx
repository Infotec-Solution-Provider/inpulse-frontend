"use client";

import { useParams } from "next/navigation";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../../../../../whatsapp-context";
import CustomerCrmDetailModal from "../../../../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import { canOpenRecord } from "@/lib/components/record-link";
import { RecordPage, RecordStatus } from "@/lib/components/record-page";
import { recordId } from "@/lib/record-links";

export default function CustomerContactRecordPage() {
  const params = useParams<{ customerId: string; contactId: string }>();
  const { instance, user } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const customer = recordId(params.customerId);
  const contact = recordId(params.contactId);
  const allowed = canOpenRecord("customer-contact", user?.NIVEL, parameters);
  return (
    <RecordPage title="Cadastro do contato" back={customer === null ? `/${instance}/customers` : `/${instance}/customers/${customer}`}>
      {allowed && customer !== null && contact !== null ? (
        <CustomerCrmDetailModal key={`${instance}:${user?.CODIGO}:${customer}:${contact}`} customerId={customer} focusedContactId={contact} initialTab="contacts" presentation="panel" onClose={() => {}} canEdit={false} />
      ) : <RecordStatus allowed={allowed} valid={customer !== null && contact !== null} />}
    </RecordPage>
  );
}
