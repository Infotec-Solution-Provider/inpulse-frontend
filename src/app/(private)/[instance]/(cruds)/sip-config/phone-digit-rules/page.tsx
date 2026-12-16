"use client";

import { Alert } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { UserRole } from "@/lib/sdk-local";
import { PhoneDigitRulesSettings } from "@/lib/telephony/phone-digit-rules-settings";

export default function PhoneDigitRulesPage() {
  const { instance, user, token } = useAuthContext();

  if (user?.NIVEL !== UserRole.ADMIN) {
    return <Alert severity="warning" sx={{ m: 3 }}>Acesso restrito a administradores.</Alert>;
  }
  if (!token) {
    return <Alert severity="info" sx={{ m: 3 }}>Carregando sua sessão…</Alert>;
  }

  return (
    <PhoneDigitRulesSettings
      key={`${instance}:${user.CODIGO}`}
      instance={instance}
      token={token}
    />
  );
}
