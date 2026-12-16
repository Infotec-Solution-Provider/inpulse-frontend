"use client";

import { useParams } from "next/navigation";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "../../../whatsapp-context";
import CustomerCrmDetailModal from "../../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import { canOpenRecord } from "@/lib/components/record-link";
import { RecordPage, RecordStatus } from "@/lib/components/record-page";
import { recordId } from "@/lib/record-links";

export default function CustomerRecordPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const { instance, user } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const id = recordId(customerId);
  const allowed = canOpenRecord("customer", user?.NIVEL, parameters);
  return (
    <RecordPage title="Cadastro do cliente" back={`/${instance}/customers`}>
      {allowed && id !== null ? (
        <CustomerCrmDetailModal
          key={`${instance}:${user?.CODIGO}:${id}`}
          customerId={id}
          presentation="panel"
          onClose={() => {}}
          canEdit={false}
          canManageWhatsappContacts
        />
      ) : <RecordStatus allowed={allowed} valid={id !== null} />}
    </RecordPage>
  );
}
