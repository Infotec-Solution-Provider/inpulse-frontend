"use client";

import { Alert, Button, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { crmError } from "@/lib/crm-marketing-form";
import { parseWarningDays } from "@/lib/inactivity-warning";
import type { CrmInactivityWarning } from "@/lib/sdk-local/types/crm-units.types";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useCrmMutation, useCrmSession } from "./shared";

export default function InactivityWarning({ unitId, period }: { unitId: number; period: number | null }) {
  const { client } = useCrmSession();
  const mutation = useCrmMutation();
  const [saved, setSaved] = useState<CrmInactivityWarning>();
  const [draft, setDraft] = useState("");
  const [readError, setReadError] = useState("");
  const [revision, setRevision] = useState(0);
  const days = parseWarningDays(draft);
  const dirty = !!saved && String(saved.days ?? "") !== draft;
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);

  useEffect(() => {
    const controller = new AbortController();
    setSaved(undefined);
    setReadError("");
    void client.inactivityWarning(unitId, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      if (data.unitId !== unitId) throw new Error("Unidade inválida.");
      setSaved(data);
      setDraft(String(data.days ?? ""));
    }).catch((failure) => {
      if (!controller.signal.aborted) setReadError(crmError(failure).message);
    });
    return () => controller.abort();
  }, [client, unitId, revision]);

  function reload() {
    mutation.reconcile();
    mutation.setSuccess("");
    setRevision((value) => value + 1);
  }
  async function save() {
    if (!days || !saved?.canEdit || days === saved.days) return;
    const result = await mutation.write(() => client.saveInactivityWarning(unitId, days, saved.days));
    if (result) {
      setSaved(result.value);
      setDraft(String(result.value.days));
      mutation.setSuccess("Aviso da unidade salvo. Atualize a Monitoria para conferir o novo período.");
    }
  }

  return (
    <Stack component="section" aria-label="Aviso de clientes quase inativos" gap={1.5}
      sx={{ borderBlock: "1px solid var(--ip-border)", py: 2 }}>
      <Typography fontWeight={600}>Aviso de clientes quase inativos</Typography>
      {readError ? (
        <Alert severity="warning" action={<Button color="inherit" onClick={reload}>Tentar novamente</Button>}>
          {readError}
        </Alert>
      ) : !saved ? (
        <CircularProgress size={20} aria-label="Carregando aviso da unidade" />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">
            {saved.days === null && "Sem aviso configurado. A Monitoria usa a preferência de cada administrador. "}
            O aviso é compartilhado com o Delphi. A antecedência preserva a data de inatividade do cliente.
          </Typography>
          {saved.canEdit ? (
            <Stack component="form" direction={{ xs: "column", sm: "row" }} gap={1.5} alignItems="start"
              onSubmit={(event) => { event.preventDefault(); void save(); }}>
              <TextField label="Dias antes da inatividade" size="small" value={draft}
                disabled={mutation.busy || mutation.gate}
                slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 10 } }}
                error={!days && (dirty || saved.days !== null)}
                helperText={!days && (dirty || saved.days !== null) ? "Informe dias inteiros positivos."
                  : days && period && days >= period ? "O aviso cobre todo o ciclo de compra." : ""}
                onChange={(event) => {
                  setDraft(event.target.value);
                  mutation.setError("");
                  mutation.setSuccess("");
                }}
              />
              <Button type="submit" variant="contained" disabled={!days || days === saved.days || mutation.busy || mutation.gate}>
                {mutation.busy ? "Salvando…" : "Salvar aviso"}
              </Button>
              {dirty && !mutation.gate && <Button disabled={mutation.busy} onClick={() => {
                setDraft(String(saved.days ?? ""));
                mutation.setError("");
              }}>Cancelar</Button>}
            </Stack>
          ) : <Alert severity="info">
            {saved.days !== null && `Antecedência de ${saved.days} dias. `}
            A edição do aviso está indisponível nesta unidade.
          </Alert>}
          {mutation.error && <Alert severity="error" action={mutation.gate
            ? <Button color="inherit" onClick={reload}>Recarregar aviso</Button> : undefined}>{mutation.error}</Alert>}
          {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
        </>
      )}
    </Stack>
  );
}
