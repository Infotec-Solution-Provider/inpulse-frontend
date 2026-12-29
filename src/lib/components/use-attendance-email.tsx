"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { toast } from "react-toastify";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";

const AttendanceEmailWindow = dynamic(() => import("./attendance-email-window"));

interface Attendance {
  location: "CALL" | "WHATSAPP";
  id: number | null;
  customerId: number | null;
  title: string;
  observation?: string;
}

/** Keep the draft mounted while returning to the same attendance, never across chats or sessions. */
export function useAttendanceEmail({ location, id, customerId, title, observation }: Attendance) {
  const { instance, user, token } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const [draft, setDraft] = useState<{ key: string; open: boolean } | null>(null);
  const linkedId = customerId && customerId > 0 ? customerId : null;
  const enabled = Boolean(
    id &&
      id > 0 &&
      token &&
      user &&
      ["ADMIN", "ATIVO", "RECEP", "AMBOS"].includes(String(user.NIVEL)) &&
      isFeatureEnabled(parameters, FEATURE_FLAGS.crmEmail),
  );
  const key = enabled ? [instance, user?.CODIGO, location, id, linkedId].join(":") : "";
  useEffect(() => {
    setDraft((previous) => (previous?.key === key ? previous : null));
  }, [key]);

  return {
    enabled,
    open: () => {
      if (enabled) setDraft({ key, open: true });
    },
    dialog:
      token && enabled && draft?.key === key ? (
        <AttendanceEmailWindow
          key={key}
          open={draft.open}
          contextKey={key}
          instance={instance}
          token={token}
          location={location}
          customerId={linkedId}
          title={title}
          observation={observation}
          canSave={location === "WHATSAPP" && parameters["customer_detail_edit_enabled"] === "true"}
          onSent={() => {
            toast.success("E-mail colocado na fila de envio.");
            setDraft((previous) => (previous?.key === key ? null : previous));
          }}
          onClose={() =>
            setDraft((previous) => (previous?.key === key ? { key, open: false } : previous))
          }
        />
      ) : null,
  };
}
