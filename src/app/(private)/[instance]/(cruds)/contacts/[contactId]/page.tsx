"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { useAppContext } from "../../../app-context";
import { useWhatsappContext } from "../../../whatsapp-context";
import { useContactsContext } from "../contacts-context";
import type { WppContact } from "@/lib/sdk-local";
import { recordId } from "@/lib/record-links";
import RecordLink, { canOpenRecord } from "@/lib/components/record-link";
import { RecordFields, RecordPage, RecordStatus, useRecord } from "@/lib/components/record-page";

export default function WhatsappContactRecordPage() {
  const { contactId } = useParams<{ contactId: string }>();
  const { instance, user, token } = useAuthContext();
  const { modal } = useAppContext();
  const { wppApi, parameters, sectors } = useWhatsappContext();
  const { openContactModal } = useContactsContext();
  const [editing, setEditing] = useState(false);
  const id = recordId(contactId);
  const role = user?.NIVEL;
  const allowed = canOpenRecord("whatsapp-contact", role, parameters);
  const load = useCallback(async (auth: string, signal: AbortSignal) => {
    const { data } = await wppApi.current.ax.get<{ data: WppContact }>("/api/whatsapp/contacts/" + id, {
      headers: { Authorization: `Bearer ${auth}` },
      signal,
    });
    const contact = data.data;
    if (contact?.id === id && contact.instance === instance) return contact;
  }, [id, instance, wppApi]);
  const { result, reload } = useRecord(`${instance}:${user?.CODIGO}:${id}`, token, allowed && id !== null, load);
  useEffect(() => {
    if (editing && !modal) {
      setEditing(false);
      reload();
    }
  }, [editing, modal, reload]);

  const contact = result?.data;
  return (
    <RecordPage title="Cadastro do contato" back={`/${instance}/contacts`}>
      {contact ? (
        <>
          <RecordFields values={[
            ["Nome", contact.name], ["Código", contact.id], ["Telefone", contact.phone],
            ["Cliente", contact.customerId ? <RecordLink reference={{ kind: "customer", id: contact.customerId }}>Cliente #{contact.customerId}</RecordLink> : null],
            ["Setores", (contact.sectors ?? []).map(({ sectorId }) => sectors?.find((sector) => sector.id === sectorId)?.name ?? sectorId).join(", ") || null],
          ]} />
          <div><Button variant="contained" onClick={() => {
            openContactModal(contact);
            setEditing(true);
          }}>Editar contato</Button></div>
        </>
      ) : <RecordStatus allowed={allowed} valid={id !== null} error={result?.error} onRetry={reload} />}
    </RecordPage>
  );
}
