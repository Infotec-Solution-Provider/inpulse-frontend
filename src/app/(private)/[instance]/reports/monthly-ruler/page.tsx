"use client";

import { useContext } from "react";
import { Alert } from "@mui/material";
import { useParams } from "next/navigation";
import { AuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { MonthlyRulerReport } from "@/components/reports/MonthlyRulerReport";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { canAccessMonthlyRuler } from "@/lib/reports/monthly-ruler";
import { UserRole } from "@/lib/sdk-local";

export default function MonthlyRulerPage() {
  const { instance, user, token } = useContext(AuthContext);
  const { loaded, parameters } = useWhatsappContext();
  const params = useParams<{ instance: string }>();
  if (!token || !user || !loaded || params.instance !== instance) return <p className="p-6">Carregando sessão…</p>;
  if (user.NIVEL !== UserRole.ADMIN) return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  if (!canAccessMonthlyRuler(instance) || !isFeatureEnabled(parameters, FEATURE_FLAGS.reportsAdvanced))
    return <Alert severity="warning">Régua mensal e diária indisponível nesta empresa.</Alert>;
  const scope = instance + ":" + user.CODIGO + ":monthly-ruler";
  return <MonthlyRulerReport key={scope} scope={scope} instance={instance} token={token} />;
}
