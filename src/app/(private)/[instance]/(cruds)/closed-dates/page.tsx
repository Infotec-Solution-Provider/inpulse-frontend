"use client";

import { useAuthContext } from "@/app/auth-context";
import { WhatsappClosedDates } from "@/lib/parameters/whatsapp-closed-dates";
import { UserRole } from "@/lib/sdk-local";
import { Alert } from "@mui/material";

export default function ClosedDatesPage() {
  const { instance, user } = useAuthContext();
  if (user?.NIVEL !== UserRole.ADMIN) {
    return <Alert severity="warning" sx={{ m: 3 }}>Acesso restrito a administradores.</Alert>;
  }
  return <main className="mx-auto max-w-3xl p-4">
    <WhatsappClosedDates key={`${instance}:${user.CODIGO}`} />
  </main>;
}
