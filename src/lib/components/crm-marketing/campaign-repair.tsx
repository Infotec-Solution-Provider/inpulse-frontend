"use client";

import { useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { crmError } from "@/lib/crm-marketing-form";
import type { CampaignRepairPreview, CampaignRepairRoutine } from "@/lib/sdk-local/types/crm-marketing.types";
import { useCrmSession } from "./shared";

const issueMessages: Record<string, string> = {
  ALREADY_PENDING: "Este cliente já tem um agendamento pendente.",
  EXCLUDED_RESULT: "O histórico contém um resultado que exclui o cliente das campanhas.",
  NO_PHONE: "O cliente não tem telefone disponível para a agenda.",
  INVALID_PHONE: "Um dos telefones ultrapassa o tamanho aceito pela agenda.",
  MISSING_UNIT: "A unidade do cliente não está configurada para esta rotina.",
  MISSING_CAMPAIGN: "Não foi localizada a campanha de destino.",
  AMBIGUOUS_CAMPAIGN: "Há mais de uma campanha possível para o mesmo destino.",
  MISSING_CURRENT_CAMPAIGN: "Um agendamento está vinculado a uma campanha sem unidade válida.",
  INVALID_PERIODS: "Confira a data da última compra e os limites de inatividade.",
  TOO_MANY_SCHEDULES: "Este cliente tem mais de 25 agendamentos pendentes.",
  ACTIVE_CALL: "Encerre a chamada em andamento antes de atualizar a campanha.",
  UNREVIEWED_TRIGGERS: "A configuração do banco impede a gravação desta rotina.",
  INVALID_POLICY: "A configuração de carteira do CRM não pôde ser identificada.",
  FIXED_PORTFOLIO: "A reposição de fidelizações é desativada por carteira fixa.",
  INVALID_CRM_TIME_ZONE: "O fuso do CRM não pôde ser confirmado para comparar as transferências.",
  AMBIGUOUS_PORTFOLIO: "Os agendamentos têm responsáveis diferentes e a fidelização foi criada em outra unidade.",
  MISSING_LOST_RESULT: "O resultado de chamada perdida não está cadastrado no CRM.",
};

export default function CampaignRepair() {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="outlined" onClick={() => setOpen(true)}>Manutenção de campanhas</Button>
    {open && <RepairDialog onClose={() => setOpen(false)} />}
  </>;
}

function RepairDialog({ onClose }: { onClose: () => void }) {
  const { client } = useCrmSession();
  const [routine, setRoutine] = useState<CampaignRepairRoutine>("include");
  const [customer, setCustomer] = useState("");
  const [preview, setPreview] = useState<CampaignRepairPreview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(0);
  const customerId = Number(customer);
  const valid = /^[1-9]\d*$/.test(customer) && customerId <= 2147483647;

  function clear() {
    setPreview(undefined);
    setApplied(0);
    setError("");
  }

  async function run(revision?: string) {
    if (busy || !valid) return;
    clear();
    setBusy(true);
    try {
      const result = await client.repairCampaign(routine, customerId, revision);
      if (revision) setApplied(result.applied);
      else setPreview(result);
    } catch (failure) {
      setError(crmError(failure).message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
    <DialogTitle>Manutenção de campanhas</DialogTitle>
    <DialogContent>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <TextField select label="Rotina" value={routine} disabled={busy} onChange={event => {
          setRoutine(event.target.value as CampaignRepairRoutine);
          clear();
        }}>
          <MenuItem value="include">Incluir cliente sem campanha</MenuItem>
          <MenuItem value="update">Atualizar campanhas de agendamentos pendentes</MenuItem>
          <MenuItem value="refidelize">Reprocessar fidelizações</MenuItem>
        </TextField>
        <TextField label="Código do cliente" value={customer} disabled={busy} inputProps={{ inputMode: "numeric" }} onChange={event => {
          setCustomer(event.target.value);
          clear();
        }} />
        {error && <Alert severity="error">{error}</Alert>}
        {applied > 0 && <Alert severity="success">{applied} {applied === 1 ? "agendamento alterado" : "agendamentos alterados"}.</Alert>}
        {preview && <Stack spacing={1} aria-live="polite">
          <Typography fontWeight={600}>{preview.customer.name} · #{preview.customer.id}</Typography>
          {preview.issues.map(issue => <Alert key={issue} severity="warning">
            {issueMessages[issue] ?? "A rotina está indisponível para este cliente."}
          </Alert>)}
          {!preview.changes.length && !preview.fidelityChanges.length && !preview.issues.length && <Typography>Nenhum agendamento precisa de alteração.</Typography>}
          {preview.changes.map(change => <Typography key={change.scheduleId ?? "new"} variant="body2">
            {change.from ? `#${change.scheduleId} · ${change.from.name} → ${change.to.name}` : `Novo agendamento em ${change.to.name}`}
          </Typography>)}
          {preview.fidelityChanges.map(change => <Typography key={change.scheduleId} variant="body2">
            {change.kind === "lost"
              ? `#${change.scheduleId} · Registrar chamada perdida`
              : `#${change.scheduleId} · Operador ${change.fromOperator || "sem atribuição"} → ${change.toOperator || "sem atribuição"}${change.toFlag === "S" ? " · Fidelizado" : ""}`}
          </Typography>)}
        </Stack>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={busy}>Fechar</Button>
      <Button onClick={() => void run()} disabled={busy || !valid}>Consultar prévia</Button>
      {preview?.canApply && <Button variant="contained" onClick={() => void run(preview.revision)} disabled={busy}>Confirmar alteração</Button>}
    </DialogActions>
  </Dialog>;
}
