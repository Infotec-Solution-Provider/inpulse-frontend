"use client";

import LinkOffIcon from "@mui/icons-material/LinkOff";
import { Button, IconButton, Tooltip } from "@mui/material";
import Link from "next/link";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";

export default function CustomerReleaseLink({ customerId, iconOnly }: { customerId: number; iconOnly?: boolean }) {
  const { user, instance, token } = useAuthContext();
  const { parameters } = useWhatsappContext();
  if (user?.NIVEL !== "ADMIN" || !instance || !token || !Number.isInteger(customerId) || customerId < 1) return null;

  const setting = parameters?.["feature_crm_administration_enabled"];
  const existingHomologAccess = process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS === "true" &&
    ["homolog", "suprimaxxi", "infotec"].includes(instance);
  if (setting !== "true" && (setting !== undefined || !existingHomologAccess)) return null;

  const label = "Revisar desfidelização";
  const href = `/${instance}/crm-administration?desfidelizar=${customerId}`;
  if (iconOnly) {
    return (
      <Tooltip title={label}>
        <IconButton component={Link} href={href} aria-label={label} size="small">
          <LinkOffIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    );
  }

  return (
    <Button component={Link} href={href} variant="outlined" size="small">
      {label}
    </Button>
  );
}
