"use client";

import axios from "axios";
import {
  Alert, Box, Button, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { formatLogDay, type DateRange } from "./operational-log";

type Access = { available: boolean; canArchive: boolean; canRestore: boolean; oldestProtected: string | null };
type Preview = DateRange & { operationId: string; version: string; count: number };
type Receipt = { id: string; quantity: number; expiresAt: string; restoredAt: string | null };
type Movement = DateRange & {
  id: number; operationId: string | null; actor: number | null; login: string | null; at: string;
  ip: string; quantity: number | null; expiresAt: string | null; restoredAt: string | null; recoverable: number;
};
type HistoryPage = { data: Movement[]; next: number | null };
const endpoint = (process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002").replace(/\/+$/, "") +
  "/api/operational-log/retention";

function savedPreview(key: string): Preview | null {
  try {
    const value = window.sessionStorage.getItem(key);
    if (!value) return null;
    const result = JSON.parse(value) as Preview;
    return typeof result.operationId === "string" && typeof result.version === "string" &&
      typeof result.from === "string" && typeof result.to === "string" && Number.isSafeInteger(result.count) ? result : null;
  } catch {
    return null;
  }
}

function storePreview(key: string, value: Preview | null) {
  try {
    if (value) window.sessionStorage.setItem(key, JSON.stringify(value));
    else window.sessionStorage.removeItem(key);
  } catch {
    // The dialog still tracks the same command in memory.
  }
}

function errorMessage(error: unknown, fallback: string) {
  return axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message ?? fallback : fallback;
}

function formatInstant(value: string) {
  const parsed = new Date(value);
  return Number.isFinite(+parsed) ? parsed.toLocaleString("pt-BR") : value;
}

function rangeLabel({ from, to }: DateRange) {
  return formatLogDay(from) + " a " + formatLogDay(to);
}

export function LogRetention({ context, operator, onChanged }: {
  context: CrmRequestContext; operator: number; onChanged: () => void;
}) {
  const [access, setAccess] = useState<Access | null>(null);
  const [open, setOpen] = useState<"archive" | "history" | null>(null);
  const [period, setPeriod] = useState<DateRange>({ from: "", to: "" });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState<Preview | null>(null);
  const [report, setReport] = useState<Receipt | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [after, setAfter] = useState<number | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<Movement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const storageKey = "operational-log-archive:" + context.instance + ":" + operator;

  useEffect(() => {
    const controller = new AbortController();
    setPending(savedPreview(storageKey));
    void axios.get<Access>(endpoint + "/access", { ...crmMutationConfig(context), signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setAccess(data);
      }).catch(() => {});
    return () => controller.abort();
  }, [context, storageKey]);

  function keepPending(value: Preview | null) {
    setPending(value);
    storePreview(storageKey, value);
  }

  async function loadMovements(cursor?: number) {
    setError("");
    setBusy(true);
    try {
      const response = await axios.get<HistoryPage>(endpoint + "/history", {
        ...crmMutationConfig(context),
        params: cursor === undefined ? undefined : { before: cursor },
      });
      setMovements(previous => cursor === undefined ? response.data.data : [...previous, ...response.data.data]);
      setAfter(response.data.next);
    } catch (reason) {
      setError(errorMessage(reason, "Não foi possível consultar a trilha de exclusões."));
    } finally {
      setBusy(false);
    }
  }

  function showHistory() {
    setOpen("history");
    setReport(null);
    setRestoreTarget(null);
    setMovements([]);
    setAfter(null);
    void loadMovements();
  }

  async function loadPreview() {
    setError("");
    setBusy(true);
    try {
      const response = await axios.post<Omit<Preview, keyof DateRange>>(endpoint + "/preview", period, crmMutationConfig(context));
      setPreview({ ...period, ...response.data });
    } catch (reason) {
      setPreview(null);
      setError(errorMessage(reason, "Não foi possível gerar a prévia."));
    } finally {
      setBusy(false);
    }
  }

  function acceptReceipt(receipt: Receipt) {
    setReport(receipt);
    keepPending(null);
    setPreview(null);
    onChanged();
  }

  async function archive(value: Preview) {
    setError("");
    setBusy(true);
    keepPending(value);
    try {
      const { from, to, operationId, version } = value;
      const response = await axios.post<Receipt>(
        endpoint + "/confirm", { from, to, operationId, version }, crmMutationConfig(context),
      );
      acceptReceipt(response.data);
    } catch (reason) {
      const result = axios.isAxiosError<{ code?: string; outcome?: string }>(reason) ? reason.response?.data : null;
      if (result?.outcome === "NOT_COMMITTED" && result.code === "TENANT_OPERATIONAL_LOG_CHANGED") {
        keepPending(null);
        setPreview(null);
      }
      setError(errorMessage(reason, "Resultado sem confirmação. Consulte o comprovante ou retome a mesma operação."));
    } finally {
      setBusy(false);
    }
  }

  async function findReceipt(value: Preview) {
    setError("");
    setBusy(true);
    try {
      const response = await axios.get<Receipt>(
        endpoint + "/receipts/" + encodeURIComponent(value.operationId), crmMutationConfig(context),
      );
      acceptReceipt(response.data);
    } catch (reason) {
      const notFound = axios.isAxiosError(reason) && reason.response?.status === 404;
      setError(notFound ? "O comprovante ainda não está disponível. Consulte novamente ou retome a mesma operação."
        : errorMessage(reason, "Não foi possível consultar o comprovante."));
    } finally {
      setBusy(false);
    }
  }

  async function restore(target: Movement) {
    if (!target.operationId) return;
    setError("");
    setBusy(true);
    try {
      await axios.post<Receipt>(
        endpoint + "/receipts/" + encodeURIComponent(target.operationId) + "/restore", {}, crmMutationConfig(context),
      );
      setRestoreTarget(null);
      onChanged();
      await loadMovements();
    } catch (reason) {
      setError(errorMessage(reason, "Resultado sem confirmação. Consulte o movimento antes de tentar novamente."));
    } finally {
      setBusy(false);
    }
  }

  function showArchive() {
    setOpen("archive");
    setError("");
    setPreview(null);
    setReport(null);
  }

  if (access?.available !== true) return null;
  const canArchive = access.canArchive === true;
  const canRestore = access.canRestore === true;
  const selected = pending ?? preview;
  return <>
    <Button variant="outlined" size="small" onClick={showHistory}>Trilha de exclusões</Button>
    {canArchive && <Button variant="outlined" size="small" onClick={showArchive}>
      {pending ? "Consultar exclusão pendente" : "Arquivar e excluir"}
    </Button>}
    <CrmDialog open={canArchive && open === "archive"} onClose={busy ? undefined : () => setOpen(null)} maxWidth="sm" fullWidth>
      <DialogTitle>Arquivar e excluir por período</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography>A operação abrange todo o log da empresa no período, independentemente dos filtros da tela.</Typography>
          {access.oldestProtected && <Typography>Os registros a partir de {formatLogDay(access.oldestProtected)} estão protegidos. Use períodos de até 31 dias.</Typography>}
          {error && <Alert severity="error">{error}</Alert>}
          {report ? <Alert severity="success">
            {report.quantity} registros arquivados. Comprovante {report.id}. Recuperação disponível até {formatInstant(report.expiresAt)}.
          </Alert> : <>
            {!pending && <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="De" type="date" value={period.from} disabled={busy}
                slotProps={{ inputLabel: { shrink: true } }}
                onChange={event => { setPreview(null); setPeriod(previous => ({ ...previous, from: event.target.value })); }} />
              <TextField label="Até" type="date" value={period.to} disabled={busy}
                slotProps={{ inputLabel: { shrink: true } }}
                onChange={event => { setPreview(null); setPeriod(previous => ({ ...previous, to: event.target.value })); }} />
            </Stack>}
            {selected && <Alert severity={selected.count ? "warning" : "info"}>
              {rangeLabel(selected)}. {selected.count} registros elegíveis. Os registros arquivados podem ser recuperados por até 12 meses.
            </Alert>}
          </>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={() => setOpen(null)}>Fechar</Button>
        {canArchive && !pending && !report && <Button disabled={busy || !period.from || !period.to} onClick={() => void loadPreview()}>
          Gerar prévia
        </Button>}
        {pending && <Button disabled={busy} onClick={() => void findReceipt(pending)}>Consultar comprovante</Button>}
        {canArchive && !!selected?.count && <Button variant="contained" color="error" disabled={busy}
          onClick={() => void archive(selected)}>
          {pending ? "Retomar mesma operação" : "Confirmar arquivamento e exclusão"}
        </Button>}
      </DialogActions>
    </CrmDialog>
    <CrmDialog open={open === "history"} onClose={busy ? undefined : () => setOpen(null)} maxWidth="md" fullWidth>
      <DialogTitle>Trilha de exclusões</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {busy && <Typography role="status">Consultando a trilha…</Typography>}
        {!busy && !error && movements.length === 0 && <Typography>Nenhum movimento encontrado.</Typography>}
        {movements.length > 0 && <Stack component="ul" spacing={2} sx={{ pl: 2 }}>
          {movements.map(item => <Box component="li" key={item.id}>
            <Typography fontWeight={600}>{rangeLabel(item)} · {item.quantity ?? 0} registros</Typography>
            <Typography>{item.at} · {item.login ?? item.actor ?? "Operador indisponível"} · {item.ip}</Typography>
            {item.operationId && <Typography variant="body2">Comprovante {item.operationId}</Typography>}
            {item.restoredAt && <Typography variant="body2">Recuperado em {formatInstant(item.restoredAt)}</Typography>}
            {!item.restoredAt && item.expiresAt && <Typography variant="body2">
              {item.recoverable ? "Recuperação até " + formatInstant(item.expiresAt) : "Arquivo indisponível para recuperação"}
            </Typography>}
            {!!item.recoverable && canRestore && <Button size="small" disabled={busy} onClick={() => setRestoreTarget(item)}>Recuperar registros</Button>}
          </Box>)}
        </Stack>}
        {canRestore && restoreTarget && <Alert severity="warning" action={<Stack direction="row">
          <Button disabled={busy} onClick={() => setRestoreTarget(null)}>Cancelar</Button>
          <Button disabled={busy} onClick={() => void restore(restoreTarget)}>Confirmar</Button>
        </Stack>}>Recuperar {restoreTarget.quantity ?? 0} registros de {rangeLabel(restoreTarget)}?</Alert>}
        {after !== null && <Button disabled={busy} onClick={() => void loadMovements(after)}>Carregar mais movimentos</Button>}
      </DialogContent>
      <DialogActions><Button disabled={busy} onClick={() => setOpen(null)}>Fechar</Button></DialogActions>
    </CrmDialog>
  </>;
}
