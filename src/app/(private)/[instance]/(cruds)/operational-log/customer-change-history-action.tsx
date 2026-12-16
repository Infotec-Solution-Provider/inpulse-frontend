"use client";

import { useId, useState } from "react";
import { Button, DialogContent, IconButton, Stack, Typography } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { LogView } from "./log-view";

type Customer = { customerId: number; customerName?: string | null };
type HistoryActionProps = Customer & { iconOnly?: boolean; accessibleLabel?: string };
const actionLabel = "Ver registro de alterações";

export default function CustomerChangeHistoryAction(props: HistoryActionProps) {
  const { customerId } = props;
  const { user, instance, token } = useAuthContext();
  if (user?.NIVEL !== "ADMIN" || !instance || !token || !Number.isInteger(customerId) || customerId < 1) return null;

  return (
    <HistoryAction
      key={`${instance}:${user.CODIGO}:${token}:${customerId}`}
      {...props}
      instance={instance}
      token={token}
    />
  );
}

function HistoryAction({
  instance, token, customerId, customerName, iconOnly, accessibleLabel = actionLabel,
}: HistoryActionProps & { instance: string; token: string }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const description = [customerName?.trim(), `Cliente #${customerId}`].filter(Boolean).join(" · ");
  const openHistory = () => setOpen(true);
  const close = () => setOpen(false);

  return (
    <>
      {iconOnly ? (
        <OperationalIconButton label={accessibleLabel} tooltip={actionLabel} aria-haspopup="dialog" onClick={openHistory}>
          <UiIcon name="clock" scale="row" />
        </OperationalIconButton>
      ) : (
        <Button size="small" variant="outlined" startIcon={<UiIcon name="clock" scale="metadata" />}
          aria-label={accessibleLabel} aria-haspopup="dialog" onClick={openHistory}>
          {actionLabel}
        </Button>
      )}
      {open && (
        <CrmDialog
          open
          onClose={close}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          fullWidth
          maxWidth="md"
          slotProps={{ paper: { sx: {
            m: { xs: 1.5, sm: 4 },
            width: { xs: "calc(100% - 24px)", sm: "calc(100% - 64px)" },
          } } }}
        >
          <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}
            sx={{ px: { xs: 2, sm: 3 }, pt: 2, pb: 1.5 }}>
            <div className="min-w-0">
              <Typography id={titleId} component="h2" variant="h6">Registro de alterações</Typography>
              <Typography id={descriptionId} variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                {description}
              </Typography>
            </div>
            <IconButton autoFocus onClick={close} aria-label="Fechar registro de alterações" size="small">
              <UiIcon name="close" />
            </IconButton>
          </Stack>
          <DialogContent sx={{ px: { xs: 2, sm: 3 } }}>
            <LogView instance={instance} token={token} registrationCustomer={{ id: customerId, label: description }} />
          </DialogContent>
        </CrmDialog>
      )}
    </>
  );
}
