"use client";

import { OperationalPanel } from "@/lib/ui-system";
import CustomerCrmDetailModal from "../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import "../telephony/components/customer-detail-panel.css";

export default function ReadonlyCustomerPanel({ id, onClose }: { id: number; onClose: () => void }) {
  return (
    <OperationalPanel
      open
      title="Detalhes do cliente"
      description={`Cliente #${id} · Somente leitura`}
      width={720}
      onClose={onClose}
    >
      <CustomerCrmDetailModal
        customerId={id}
        canEdit={false}
        canEditRegistration={false}
        presentation="panel"
        onClose={onClose}
      />
    </OperationalPanel>
  );
}
