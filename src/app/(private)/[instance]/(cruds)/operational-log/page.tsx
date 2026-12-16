"use client";

import { Alert } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { CrmPage } from "@/lib/ui-system";
import { LogView } from "./log-view";

export default function OperationalLogPage() {
  const { user, instance, token, status } = useAuthContext();
  return (
    <CrmPage
      title="Histórico de alterações"
      description="Veja quem fez cada alteração e compare os valores gravados antes e depois."
    >
      {status === "loading" && <p role="status">Carregando sessão…</p>}
      {status === "authenticated" && user?.NIVEL !== "ADMIN" && <Alert severity="error">Acesso não autorizado.</Alert>}
      {status === "authenticated" && user?.NIVEL === "ADMIN" && token && instance && (
        <LogView key={instance + ":" + user.CODIGO + ":" + token} instance={instance} token={token} operator={Number(user.CODIGO)} />
      )}
    </CrmPage>
  );
}
