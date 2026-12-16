"use client";

import { useContext } from "react";
import { useParams } from "next/navigation";
import { Alert } from "@mui/material";
import { AuthContext } from "@/app/auth-context";
import { OperatorLoginsReport } from "@/components/reports/OperatorLoginsReport";
import { useDelphiOperatorHistoryEnabled } from "@/lib/reports/operator-history-access";
import { UserRole } from "@/lib/sdk-local";

export default function OperatorLoginsPage() {
  const { instance, user, token } = useContext(AuthContext);
  const params = useParams<{ instance: string }>();
  const delphiHistoryEnabled = useDelphiOperatorHistoryEnabled();
  if (!token || !user || params.instance !== instance)
    return <p className="p-6">Carregando sessão…</p>;
  if (user.NIVEL !== UserRole.ADMIN)
    return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  if (!delphiHistoryEnabled)
    return <Alert severity="info">Relatório disponível no ambiente de homologação.</Alert>;
  const scope = `${instance}:${user.CODIGO}:operator-logins`;
  return <OperatorLoginsReport key={scope} scope={scope} instance={instance} token={token} />;
}
