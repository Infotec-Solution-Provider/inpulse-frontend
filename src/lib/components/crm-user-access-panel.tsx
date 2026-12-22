"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { operatorFormSx, operatorGrid, OperatorHeading } from "./crm-user-form-layout";
import {
  Alert,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { accessChange, accessStatus, crmToday } from "@/lib/crm-access";
import crmUserSettings, {
  type OperatorAccess,
  type OperatorAccessChange,
} from "@/lib/services/crm-user-settings.service";
import { useOperatorSettings, type OperatorSettingProps } from "./crm-user-settings-state";

const displayDate = (value: string) => value.split("-").reverse().join("/");

export default function CrmUserAccessPanel(props: OperatorSettingProps & { disabled?: boolean }) {
  const [snapshot, setSnapshot] = useState<OperatorAccess>();
  const [date, setDate] = useState("");
  const [confirmation, setConfirmation] = useState<OperatorAccessChange | null>(null);
  const accept = (value: OperatorAccess) => {
    setSnapshot(value);
    setDate(value.date ?? "");
    setConfirmation(null);
  };
  const settings = useOperatorSettings(props, crmUserSettings.getAccess, accept);
  const dirty = !!snapshot && date !== (snapshot.date ?? "");
  useEffect(() => {
    props.onDirtyChange?.(dirty);
  }, [dirty, props.onDirtyChange]);

  const disabled = !!props.disabled || settings.loading || settings.saving || settings.uncertain;
  const change = snapshot && accessChange(snapshot, date);
  const save = (input: OperatorAccessChange) => {
    if (disabled || input.version !== snapshot?.version) return;
    setConfirmation(null);
    void settings.save(
      (context) => crmUserSettings.saveAccess(props.userId, input, context),
      accept,
      input.action === "clear" ? "O acesso está sem prazo de vencimento." : "Validade atualizada.",
    );
  };

  return (
    <Stack gap={1.25} sx={operatorFormSx}>
      <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap">
        <OperatorHeading icon={CalendarDays}>Validade do acesso</OperatorHeading>
        {snapshot && snapshot.status !== "none" && (
          <Chip
            size="small"
            color={
              snapshot.status === "expired"
                ? "error"
                : snapshot.status === "pending"
                  ? "warning"
                  : "default"
            }
            label={
              accessStatus[snapshot.status] +
              (snapshot.status === "valid" && snapshot.date ? " " + displayDate(snapshot.date) : "")
            }
          />
        )}
      </Stack>
      {settings.loading && <LinearProgress aria-label="Carregando validade do acesso" />}
      {settings.error && (
        <Alert
          severity="error"
          action={
            <Button onClick={settings.reload} disabled={settings.saving || settings.loading}>
              Recarregar validade
            </Button>
          }
        >
          {settings.error}
        </Alert>
      )}
      {settings.success && !dirty && <Alert severity="success">{settings.success}</Alert>}
      {snapshot?.status === "exempt" && (
        <Typography variant="body2" color="text.secondary">
          O supervisor INFOTEC está isento do vencimento de acesso.
        </Typography>
      )}
      {snapshot && snapshot.status !== "exempt" && (
        <>
          {snapshot.status === "pending" && snapshot.date && (
            <Alert severity="warning">
              A data anterior de {displayDate(snapshot.date)} ainda não bloqueia o acesso. Confirme
              a validade, escolha uma nova data ou retire o prazo.
            </Alert>
          )}
          {snapshot.status === "expired" && (
            <Alert severity="warning">
              O acesso venceu{snapshot.date ? " em " + displayDate(snapshot.date) : ""}. Para
              liberar o próximo login, renove a validade ou retire o prazo.
            </Alert>
          )}
          <Box sx={operatorGrid}>
            <TextField
              size="small"
              label="Acesso válido até"
              type="date"
              value={date}
              disabled={disabled}
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: "1000-01-01", max: "9999-12-31" },
              }}
              onChange={(event) => setDate(event.target.value)}
              error={!!date && dirty && !change}
              helperText={date && dirty && !change ? "Informe uma data válida." : undefined}
            />
            <Box
              display="flex"
              flexWrap="wrap"
              alignItems="center"
              gap={1}
              sx={{
                "@media (min-width: 640px)": { pt: "23px" },
                "& .MuiButton-root": { minHeight: "var(--operator-control-height)" },
              }}
            >
              <Button
                type="button"
                variant="outlined"
                disabled={disabled || !change}
                onClick={() => {
                  if (!change) return;
                  if (date < crmToday()) setConfirmation(change);
                  else save(change);
                }}
              >
                {change?.action === "confirm"
                  ? "Confirmar validade"
                  : snapshot.status === "expired"
                    ? "Renovar validade"
                    : "Salvar validade"}
              </Button>
              {snapshot.date && (
                <Button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setConfirmation({ action: "clear", date: null, version: snapshot.version })
                  }
                >
                  Retirar prazo
                </Button>
              )}
              {dirty && (
                <Button type="button" disabled={disabled} onClick={() => accept(snapshot)}>
                  Desfazer
                </Button>
              )}
              {snapshot.status === "none" && !dirty && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: "auto" }}>
                  {accessStatus.none}
                </Typography>
              )}
            </Box>
          </Box>
          <Typography variant="caption" color="text.secondary">
            Salve a validade nesta seção. O acesso termina à meia-noite após a data escolhida, no
            horário de Brasília.
          </Typography>
        </>
      )}
      {confirmation && (
        <CrmDialog
          open
          onClose={() => setConfirmation(null)}
          aria-labelledby="confirm-operator-expiry"
          maxWidth="xs"
        >
          <DialogTitle id="confirm-operator-expiry">
            {confirmation.action === "clear"
              ? "Retirar prazo de acesso?"
              : "Bloquear o acesso agora?"}
          </DialogTitle>
          <DialogContent>
            {confirmation.date
              ? `A data de ${displayDate(confirmation.date)} já passou. Ao confirmar, todas as sessões deste usuário serão encerradas imediatamente.`
              : "Este usuário ficará sem vencimento de acesso. As demais restrições da conta continuam valendo."}
          </DialogContent>
          <DialogActions>
            <Button autoFocus onClick={() => setConfirmation(null)}>
              Cancelar
            </Button>
            <Button
              color={confirmation.date ? "error" : "primary"}
              disabled={disabled}
              onClick={() => save(confirmation)}
            >
              {confirmation.date ? "Bloquear agora" : "Confirmar retirada"}
            </Button>
          </DialogActions>
        </CrmDialog>
      )}
    </Stack>
  );
}
