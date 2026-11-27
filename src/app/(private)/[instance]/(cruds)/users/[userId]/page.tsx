"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { UsersClient, type User } from "@/lib/sdk-local";
import { recordId } from "@/lib/record-links";
import { RecordFields, RecordPage, RecordStatus, useRecord } from "@/lib/components/record-page";
import { useUsersContext } from "../users-context";

const USERS_URL = process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001";

export default function UserRecordPage() {
  const { userId } = useParams<{ userId: string }>();
  const { instance, user, token } = useAuthContext();
  const { modal, openUserModal } = useUsersContext();
  const [editing, setEditing] = useState(false);
  const allowed = user?.NIVEL === "ADMIN";
  const id = recordId(userId);
  const load = useCallback(async (auth: string, signal: AbortSignal) => {
    const api = new UsersClient(USERS_URL);
    const { data } = await api.ax.get<{ data: User }>(`/api/users/${id}`, {
      headers: { Authorization: `Bearer ${auth}` }, signal,
    });
    if (data.data?.CODIGO === id) return data.data;
  }, [id]);
  const { result, reload } = useRecord(`${instance}:${user?.CODIGO}:${id}`, token, allowed && id !== null, load);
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
