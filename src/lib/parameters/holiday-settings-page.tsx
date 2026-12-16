"use client";

import { Alert, Typography } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { UserRole } from "@/lib/sdk-local";
import { WhatsappClosedDates } from "./whatsapp-closed-dates";

export default function HolidaySettingsPage() {
  const { instance, user } = useAuthContext();
  if (user?.NIVEL !== UserRole.ADMIN)
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Acesso restrito a administradores.
      </Alert>
    );
  return (
    <main className="mx-auto h-full max-w-3xl space-y-4 overflow-auto p-4 sm:p-6">
      <Typography component="h1" variant="h4">
        Feriados
      </Typography>
      <WhatsappClosedDates key={`${instance}:${user.CODIGO}`} standalone />
    </main>
  );
}
