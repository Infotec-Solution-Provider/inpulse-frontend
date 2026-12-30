"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Button, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { isAxiosError } from "axios";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import type {
  DeactivationDecision, DeactivationOption, DeactivationPreview, DeactivationReceipt, DeactivationReview, DeactivationSchedule,
} from "@/lib/sdk-local/types/user-deactivation.types";
import api from "@/lib/services/crm-users.service";
import { formatDeactivationDate } from "./crm-user-deactivation-date";

const pageSize = 30;
type Confirmation = { operationId: string; version: string; decisions: DeactivationDecision[] };
function exportErp(receipt: DeactivationReceipt) {
  const csv = (value: unknown) => {
    const raw = String(value ?? "");
    const text = /^[\s]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const lines = receipt.erpCustomers.map(customer => [customer.id, customer.erp, customer.name].map(csv).join(";"));
  const url = URL.createObjectURL(new Blob(["\uFEFFCódigo CRM;Código ERP;Razão social\r\n", lines.join("\r\n")],
    { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `ajuste-erp-operador-${receipt.operatorId}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ScheduleLabel({ schedule }: { schedule: DeactivationSchedule }) {
  return <Typography variant="body2">
    #{schedule.id} · Cliente #{schedule.customerId} · {schedule.campaign || `Campanha #${schedule.campaignId}`}
    {schedule.scheduledAt ? ` · ${schedule.scheduledAt}` : ""}
  </Typography>;
}

function Destination({ schedule, options, value, disabled, onChange }: {
  schedule: DeactivationSchedule; options: DeactivationOption[]; value?: number; disabled: boolean;
  onChange: (value: number) => void;
}) {
  return <TextField select size="small" label={`Destino da agenda #${schedule.id}`}
    value={value ?? ""} disabled={disabled} onChange={event => onChange(Number(event.target.value))}>
    <MenuItem value={0}>Agenda pública</MenuItem>
    {options.map(option => <MenuItem key={option.id} value={option.id}>{option.name}</MenuItem>)}
  </TextField>;
}

function PageControl({ count, page, onChange }: { count: number; page: number; onChange: (page: number) => void }) {
  const pages = Math.ceil(count / pageSize);
  if (pages < 2) return null;
  return <Stack direction="row" alignItems="center" spacing={2}>
    <Button onClick={() => onChange(page - 1)} disabled={page === 0}>Anterior</Button>
    <Typography variant="body2">Página {page + 1} de {pages}</Typography>
    <Button onClick={() => onChange(page + 1)} disabled={page + 1 >= pages}>Próxima</Button>
  </Stack>;
}

export default function CrmUserDeactivationDialog({ userId, name, reviewing, context, onClose, onDeactivated }: {
  userId: number; name: string; reviewing: boolean; context: CrmRequestContext;
  onClose: () => void; onDeactivated: () => void;
}) {
  const { token, instance } = context;
  const [preview, setPreview] = useState<DeactivationPreview>();
  const [review, setReview] = useState<DeactivationReview | null>();
  const [receipt, setReceipt] = useState<DeactivationReceipt>();
  const [reviewMode, setReviewMode] = useState(reviewing);
  const [choices, setChoices] = useState<Record<number, number>>({});
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const confirmation = useRef<Confirmation | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);
  const [caseId, setCaseId] = useState<string>();

  const load = useCallback(async (showReview: boolean, selectedCase?: string) => {
    const request = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const scope = { token, instance };
      if (showReview) {
        const value = await api.deactivationReview(userId, scope, selectedCase);
        if (generation.current !== request) return;
        setReview(value);
      } else {
        const value = await api.previewDeactivation(userId, scope);
        if (generation.current !== request) return;
        setPreview(value);
        setChoices({});
        setUncertain(false);
        confirmation.current = null;
      }
    } catch (failure) {
      if (generation.current === request)
        setError(isAxiosError(failure) && typeof failure.response?.data?.message === "string"
          ? failure.response.data.message : "Não foi possível carregar a desativação.");
    } finally {
      if (generation.current === request) setBusy(false);
    }
  }, [instance, token, userId]);

  useEffect(() => {
    void load(reviewMode, caseId);
    return () => { generation.current++; };
  }, [load, reviewMode, caseId]);

  const reportFailure = (failure: unknown, action: "apply" | "review") => {
    const data = isAxiosError(failure) ? failure.response?.data : undefined;
    const unknown = data?.outcome === "UNKNOWN" || !data;
    if (action === "apply") {
      setUncertain(unknown);
      if (!unknown) confirmation.current = null;
    }
    setError(typeof data?.message === "string" ? data.message :
      action === "apply" && unknown ? "A baixa pode ter sido concluída. Repita a mesma confirmação para consultar o comprovante."
        : "Não foi possível confirmar a operação. Atualize os dados e tente novamente.");
  };
  const confirm = async () => {
    if (!preview || pending.current) return;
    pending.current = true;
    const request = generation.current;
    const input = confirmation.current ?? {
      operationId: crypto.randomUUID(), version: preview.version,
      decisions: preview.next.map(row => ({ scheduleId: row.id, destination: choices[row.id]! })),
    };
    confirmation.current = input;
    setBusy(true);
    setError("");
    try {
      const result = await api.deactivate(userId, input, { token, instance });
      if (generation.current !== request) return;
      setReceipt(result);
      setUncertain(false);
      setChoices({});
      setPage(0);
      setCaseId(result.operationId);
      setReviewMode(true);
      onDeactivated();
    } catch (failure) {
      if (generation.current === request) reportFailure(failure, "apply");
    } finally {
      pending.current = false;
      if (generation.current === request) setBusy(false);
    }
  };

  const updateReview = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    const request = generation.current;
    setBusy(true);
    setError("");
    try {
      await action();
      if (generation.current === request) await load(true, caseId);
    } catch (failure) {
      if (generation.current === request) {
        reportFailure(failure, "review");
        setBusy(false);
      }
    } finally {
      pending.current = false;
    }
  };

  const destinations = useMemo(() => {
    const grouped = new Map<number, DeactivationOption[]>();
    for (const option of (reviewMode ? review?.options : preview?.options) ?? []) {
      const list = grouped.get(option.campaignId);
      if (list) list.push(option);
      else grouped.set(option.campaignId, [option]);
    }
    return grouped;
  }, [preview, review, reviewMode]);

  const currentReceipt = review?.receipt ?? receipt;
  const createdAt = review?.cases.find(item => item.operationId === currentReceipt?.operationId)?.createdAt;
  const visiblePreview = useMemo(() => {
    const next = new Map((preview?.next ?? []).map(schedule => [schedule.customerId, schedule]));
    const others = new Map<number, DeactivationSchedule[]>();
    for (const schedule of preview?.review ?? []) {
      const list = others.get(schedule.customerId);
      if (list) list.push(schedule);
      else others.set(schedule.customerId, [schedule]);
    }
    return preview?.customers.slice(page * pageSize, (page + 1) * pageSize).map(customer => ({
      customer, schedule: next.get(customer.id), remaining: others.get(customer.id) ?? [],
    })) ?? [];
  }, [preview, page]);
  const change = (id: number, value: number) => setChoices(previous => ({ ...previous, [id]: value }));
  const blocked = Boolean(preview?.activeCall || preview?.blocked.length);
  return <Dialog open onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
    <DialogTitle>{reviewMode ? "Revisar desativação" : "Desativar usuário"} · {name}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        {busy && <LinearProgress />}
        {error && <Alert severity="error">{error}</Alert>}
        {reviewMode ? <>
          {review && review.cases.length > 1 && <TextField select size="small" label="Desativação"
            value={review.receipt.operationId} disabled={busy} onChange={event => {
              setPage(0); setChoices({}); setCaseId(event.target.value);
            }}>
            {review.cases.map(item => <MenuItem key={item.operationId} value={item.operationId}>
              {formatDeactivationDate(item.createdAt)} · {item.operationId.slice(0, 8)}
            </MenuItem>)}
          </TextField>}
          {review === null && !receipt && <Alert severity="info">Nenhuma desativação registrada para este usuário.</Alert>}
          {currentReceipt && <>
            <Alert severity="success">
              Usuário desativado. {currentReceipt.loyaltyCount} fidelizações removidas. Comprovante {currentReceipt.operationId}.
              {createdAt && <div>Data da desativação: {formatDeactivationDate(createdAt)} (horário de Brasília).</div>}
            </Alert>
            {currentReceipt.erpCustomers.length > 0 && <Stack direction="row" spacing={1} flexWrap="wrap">
              <Button onClick={() => exportErp(currentReceipt)}>Baixar lista para ajuste no ERP</Button>
              <Button disabled={busy || !review || review.erpConfirmed} onClick={() => void updateReview(
                () => api.confirmDeactivationErp(userId, currentReceipt.operationId, { token, instance }))}>
                {review?.erpConfirmed ? "Ajuste no ERP confirmado" : "Confirmar ajuste no ERP"}
              </Button>
            </Stack>}
          </>}
          {review && <Typography variant="subtitle2">Pendências para revisão ({review.items.filter(item => !item.resolved).length})</Typography>}
          {review?.items.slice(page * pageSize, (page + 1) * pageSize).map(item => <Box key={item.id} sx={{ borderBottom: 1, borderColor: "divider", pb: 2 }}>
            <Stack spacing={1}>
              <ScheduleLabel schedule={item} />
              {item.resolved ? <Typography variant="body2">Revisada</Typography> :
                item.blocked ? <Alert severity="warning">Resolva a tentativa em andamento ou sem resultado para revisar esta agenda.</Alert> :
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  {!item.alreadyResolved && <Destination schedule={item} options={destinations.get(item.campaignId) ?? []}
                    value={choices[item.id]} disabled={busy} onChange={value => change(item.id, value)} />}
                  <Button disabled={busy || !item.alreadyResolved && choices[item.id] === undefined} onClick={() =>
                    void updateReview(() => api.resolveDeactivationSchedule(userId, { operationId: review.receipt.operationId,
                      version: item.version, decision: { scheduleId: item.id, destination: choices[item.id] ?? 0 } }, { token, instance }))}>
                    {item.alreadyResolved ? "Marcar como revisada" : "Confirmar destino"}
                  </Button>
                </Stack>}
            </Stack>
          </Box>)}
          <PageControl count={review?.items.length ?? 0} page={page} onChange={setPage} />
        </> : preview && <>
          <Typography>{preview.loyaltyCount} fidelizações serão removidas. {preview.next.length} agendas precisam de destino e {preview.review.length} vão para revisão.</Typography>
          {blocked && <Alert severity="warning">Resolva a ligação em curso ou sem resultado antes da baixa.
            {preview.blocked.length > 0 && ` Agendas ${preview.blocked.map(id => "#" + id).join(", ")}.`}
          </Alert>}
          {preview.returning.length > 0 && <Alert severity="info">
            {preview.returning.length} reservas da agenda pública ou de outro operador voltarão ao vínculo original.
          </Alert>}
          {visiblePreview.map(({ customer, schedule, remaining }) => <Box key={customer.id} sx={{ borderBottom: 1, borderColor: "divider", pb: 2 }}>
            <Stack spacing={1}>
              <Typography variant="subtitle2">{customer.name} · CRM #{customer.id}{customer.erp ? ` · ERP ${customer.erp}` : ""}</Typography>
              {schedule && <><ScheduleLabel schedule={schedule} />
                <Destination schedule={schedule} options={destinations.get(schedule.campaignId) ?? []}
                  value={choices[schedule.id]} disabled={busy || uncertain} onChange={value => change(schedule.id, value)} />
              </>}
              {remaining.map(item => <Stack key={item.id} direction="row" spacing={1}><ScheduleLabel schedule={item} />
                <Typography variant="body2" color="text.secondary">Em revisão</Typography></Stack>)}
              {!schedule && !remaining.length && <Typography variant="body2">Sem agenda a transferir</Typography>}
            </Stack>
          </Box>)}
          <PageControl count={preview.customers.length} page={page} onChange={setPage} />
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button disabled={busy} onClick={onClose}>Fechar</Button>
      <Button disabled={busy || uncertain} onClick={() => { setPage(0); void load(reviewMode, caseId); }}>Atualizar</Button>
      {!reviewMode && <Button color="error" variant="contained" onClick={() => void confirm()}
        disabled={busy || !preview?.active || blocked || preview?.next.some(item => choices[item.id] === undefined)}>
        {uncertain ? "Consultar confirmação" : "Confirmar desativação"}
      </Button>}
    </DialogActions>
  </Dialog>;
}
