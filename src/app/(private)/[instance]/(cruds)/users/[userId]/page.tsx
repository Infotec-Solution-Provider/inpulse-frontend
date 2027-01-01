"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { recordId } from "@/lib/record-links";
import { RecordFields, RecordPage, RecordStatus } from "@/lib/components/record-page";
import { useUserRecord } from "../use-user-record";
import { useUsersContext } from "../users-context";

export default function UserRecordPage() {
  const { userId } = useParams<{ userId: string }>();
  const { instance } = useAuthContext();
  const { modal, openUserModal } = useUsersContext();
  const [editing, setEditing] = useState(false);
  const id = recordId(userId);
  const { result, reload, allowed } = useUserRecord(id);
  useEffect(() => {
    if (editing && !modal) {
      setEditing(false);
      reload();
    }
  }, [editing, modal, reload]);

  const record = result?.data;
  return (
    <RecordPage title="Cadastro do usuário" back={`/${instance}/users`}>
      {record ? (
        <>
          <RecordFields values={[
            ["Nome", record.NOME], ["Código", record.CODIGO], ["Login", record.LOGIN],
            ["Perfil", record.NIVEL], ["E-mail", record.EMAIL], ["WhatsApp", record.WHATSAPP],
            ["Ativo", record.ATIVO],
          ]} />
          <div><Button variant="contained" onClick={() => { openUserModal(record); setEditing(true); }}>Editar usuário</Button></div>
          {modal}
        </>
      ) : <RecordStatus allowed={allowed} valid={id !== null} error={result?.error} onRetry={reload} />}
    </RecordPage>
  );
}
