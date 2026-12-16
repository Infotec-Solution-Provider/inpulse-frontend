"use client";

import { useContext } from "react";
import { useParams } from "next/navigation";
import { Alert } from "@mui/material";
import { AuthContext } from "@/app/auth-context";
import { OperatorConnectionsReport } from "@/components/reports/OperatorConnectionsReport";
import { UserRole } from "@/lib/sdk-local";

export default function OperatorConnectionsPage() {
  const { instance, user, token } = useContext(AuthContext);
  const params = useParams<{ instance: string }>();
  if (!token || !user || params.instance !== instance)
    return <p className="p-6">Carregando sessão…</p>;
  if (user.NIVEL !== UserRole.ADMIN)
    return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  const scope = `${instance}:${user.CODIGO}:operator-connections`;
  return <OperatorConnectionsReport key={scope} instance={instance} token={token} scope={scope} />;
}
