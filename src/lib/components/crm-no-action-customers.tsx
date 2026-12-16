"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import {
  Alert, Button, Checkbox, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Typography,
} from "@mui/material";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  NoActionConfirmation, NoActionCustomer, NoActionFilters, NoActionPreview, NoActionReceipt,
} from "@/lib/sdk-local/crm-administration.client";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";

const maxCustomers = 100;
const defaultReason = "Cliente sem ação no último atendimento concluído (G24).";
const fieldLabels = {
  customerId: "Código do cliente",
  erp: "Código ERP",
  name: "Nome do cliente",
  from: "Agendamento de",
  to: "Agendamento até",
};
const fields = Object.keys(fieldLabels) as (keyof typeof fieldLabels)[];
const blockers = {
  IN_PROGRESS: "A seleção tem atendimento em andamento. Retire os clientes sinalizados e gere outra prévia.",
  SCHEMA: "A empresa ainda precisa preparar as tabelas transacionais da inativação.",
  TRIGGERS: "A inativação aguarda revisão dos efeitos dos gatilhos desta empresa.",
};

function crmDate(value: string | null) {
  if (!value || value.startsWith("0000-")) return "—";
  const [date, time] = value.split(" ");
  return [date.split("-").reverse().join("/"), time?.slice(0, 5)].filter(Boolean).join(" ");
}

function errorResponse(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return axios.isAxiosError(cause) ? cause.response : undefined;
}

function messageFor(error: unknown) {
  const message = errorResponse(error)?.data?.message;
  return typeof message === "string"
    ? message
    : "A solicitação não foi concluída. Tente novamente.";
}

export default function NoActionCustomers({ api, storageKey }: { api: Client; storageKey: string }) {
  const [draft, setDraft] = useState({ customerId: "", erp: "", name: "", from: "", to: "" });
  const [search, setSearch] = useState<NoActionFilters | null>(null);
  const [customers, setCustomers] = useState<NoActionCustomer[]>([]);
  const [cursors, setCursors] = useState([0]);
  const [nextAfter, setNextAfter] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [preview, setPreview] = useState<NoActionPreview | null>(null);
  const [reason, setReason] = useState(defaultReason);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState<NoActionConfirmation | null>(null);
  const [receipt, setReceipt] = useState<Extract<NoActionReceipt, { status: "applied" }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const active = useRef(false);
  const locked = busy || Boolean(pending);
  useCrmLeaveGuard(selected.length > 0, busy, Boolean(pending));

  useEffect(() => {
    active.current = true;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) setPending(JSON.parse(saved) as NoActionConfirmation);
    } catch {}
    return () => { active.current = false; };
  }, [storageKey]);

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      if (active.current) setError(messageFor(error));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }

  function resetSearch() {
    setSearch(null);
    setCustomers([]);
    setSelected([]);
    setPreview(null);
    setCursors([0]);
    setNextAfter(null);
  }

  function update(field: keyof typeof fieldLabels, value: string) {
    setDraft({ ...draft, [field]: value });
    resetSearch();
    setError("");
  }

  async function loadPage(filters: NoActionFilters, pages: number[]) {
    const result = await api.noActionSearch(filters, pages.at(-1) ?? 0);
    if (!active.current) return;
    setSearch(filters);
    setCursors(pages);
    setCustomers(result.items);
    setNextAfter(result.nextAfter);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    const code = draft.customerId.trim();
    if (code && (!/^\d+$/.test(code) || Number(code) < 1 || Number(code) > 2147483647)) {
      setError("Informe um código de cliente válido.");
      return;
    }
    if (draft.from && draft.to && draft.from > draft.to) {
      setError("A data inicial deve ser anterior ou igual à data final.");
      return;
    }
    const { customerId: _, ...filters } = draft;
    resetSearch();
    setReceipt(null);
    void run(() => loadPage({ ...filters, ...(code ? { customerId: Number(code) } : {}) }, [0]));
  }

  function choose(ids: number[], checked: boolean) {
    setSelected(checked ? [...new Set([...selected, ...ids])] : selected.filter(id => !ids.includes(id)));
    setPreview(null);
  }

  function remember(request: NoActionConfirmation | null) {
    if (active.current) setPending(request);
    try {
      if (request) sessionStorage.setItem(storageKey, JSON.stringify(request));
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }

  function complete(result: NoActionReceipt) {
    if (result.status !== "applied") {
      if (active.current) setError("O comprovante ainda não foi localizado. Consulte novamente ou repita a mesma confirmação.");
      return;
    }
    remember(null);
    if (active.current) {
      resetSearch();
      setReceipt(result);
    }
  }

  async function apply(request: NoActionConfirmation, retry: boolean) {
    setConfirm(false);
    await run(async () => {
      remember(request);
      try {
        complete(await api.noActionConfirm(request));
      } catch (error) {
        const response = errorResponse(error);
        const rejected = response?.data?.outcome === "NOT_COMMITTED" ||
          (response && response.status >= 400 && response.status < 500 && response.data?.outcome !== "UNKNOWN");
        if (rejected && !retry) {
          remember(null);
          if (active.current) resetSearch();
        }
        throw error;
      }
    });
  }

  const visibleIds = customers.map(customer => customer.id);
  const visibleSelected = visibleIds.filter(id => selected.includes(id)).length;
  const allVisible = visibleIds.length > 0 && visibleSelected === visibleIds.length;
  const canConfirm = Boolean(preview?.version && reason.trim() && !locked);

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {busy && <LinearProgress aria-label="Carregando clientes sem ação" />}
      {pending && (
        <Alert severity="warning">
          <Stack spacing={1} alignItems="flex-start">
            <Typography>Confira o comprovante da operação {pending.operationId}.</Typography>
            <Stack direction="row" flexWrap="wrap">
              <Button disabled={busy} onClick={() => void run(async () => complete(await api.noActionReceipt(pending.operationId)))}>
                Consultar comprovante
              </Button>
              <Button disabled={busy} onClick={() => void apply(pending, true)}>Repetir mesma confirmação</Button>
            </Stack>
          </Stack>
        </Alert>
      )}
      {receipt && (
        <Alert severity="success">
          {receipt.customerIds.length === 1 ? "1 cliente inativado." : receipt.customerIds.length + " clientes inativados."}{" "}
          Operação {receipt.operationId}.
        </Alert>
      )}
      <Stack component="form" spacing={2} onSubmit={submitSearch}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} flexWrap="wrap" useFlexGap>
          {fields.map(field => {
            const isDate = field === "from" || field === "to";
            return (
              <TextField
                key={field}
                label={fieldLabels[field]}
                size="small"
                type={isDate ? "date" : "text"}
                value={draft[field]}
                onChange={event => update(field, event.target.value)}
                disabled={locked}
                slotProps={{
                  ...(isDate ? { inputLabel: { shrink: true } } : {}),
                  htmlInput: { maxLength: field === "name" ? 255 : field === "erp" ? 100 : 10 },
                }}
              />
            );
          })}
        </Stack>
        <Button variant="outlined" type="submit" disabled={locked} sx={{ alignSelf: "flex-start" }}>
          Consultar
        </Button>
      </Stack>
      {search && (
        <>
          {customers.length ? (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small" aria-label="Clientes sem ação">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={allVisible}
                        indeterminate={!allVisible && visibleSelected > 0}
                        disabled={locked || (!allVisible && selected.length + visibleIds.length - visibleSelected > maxCustomers)}
                        slotProps={{ input: { "aria-label": "Selecionar clientes desta página" } }}
                        onChange={event => choose(visibleIds, event.target.checked)}
                      />
                    </TableCell>
                    <TableCell>Cliente</TableCell>
                    <TableCell>ERP</TableCell>
                    <TableCell>Operador</TableCell>
                    <TableCell>Resultado</TableCell>
                    <TableCell>Agendamento</TableCell>
                    <TableCell>Data do resultado</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {customers.map(customer => (
                    <TableRow key={customer.id} selected={selected.includes(customer.id)}>
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selected.includes(customer.id)}
                          disabled={locked || (selected.length >= maxCustomers && !selected.includes(customer.id))}
                          slotProps={{ input: { "aria-label": "Selecionar " + customer.name + " #" + customer.id } }}
                          onChange={event => choose([customer.id], event.target.checked)}
                        />
                      </TableCell>
                      <TableCell component="th" scope="row">#{customer.id} {customer.name}</TableCell>
                      <TableCell>{customer.erp || "—"}</TableCell>
                      <TableCell>{customer.operatorName}</TableCell>
                      <TableCell>{customer.resultName}</TableCell>
                      <TableCell>{crmDate(customer.scheduledAt)}</TableCell>
                      <TableCell>{crmDate(customer.resultAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : <Alert severity="info">Nenhum cliente atende aos filtros desta página.</Alert>}
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Button disabled={locked || cursors.length === 1} onClick={() => void run(() => loadPage(search, cursors.slice(0, -1)))}>
              Anterior
            </Button>
            <Typography variant="body2">Página {cursors.length}</Typography>
            <Button disabled={locked || nextAfter === null} onClick={() => nextAfter !== null && void run(() => loadPage(search, [...cursors, nextAfter]))}>
              Próxima
            </Button>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
            <Typography variant="body2" aria-live="polite">{selected.length} de até {maxCustomers} selecionados</Typography>
            {selected.length > 0 && (
              <Button disabled={locked} onClick={() => choose(selected, false)}>Limpar seleção</Button>
            )}
            <Button
              variant="contained"
              disabled={locked || !selected.length}
              onClick={() => void run(async () => {
                setPreview(null);
                const result = await api.noActionPreview(search, selected);
                if (active.current) setPreview(result);
              })}
            >
              Revisar seleção
            </Button>
          </Stack>
        </>
      )}
      {preview && (
        <Stack spacing={2} component={Paper} variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6">Prévia da inativação</Typography>
          {preview.blocker && <Alert severity="warning">{blockers[preview.blocker]}</Alert>}
          <TableContainer>
            <Table size="small" aria-label="Impacto da inativação">
              <TableHead>
                <TableRow>
                  <TableCell>Cliente</TableCell>
                  <TableCell>Último resultado</TableCell>
                  <TableCell>Campanha do cadastro</TableCell>
                  <TableCell>Agendas pendentes</TableCell>
                  <TableCell>Situação</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {preview.items.map(item => (
                  <TableRow key={item.id}>
                    <TableCell component="th" scope="row">#{item.id} {item.name}</TableCell>
                    <TableCell>{item.resultName} · {crmDate(item.resultAt)}</TableCell>
                    <TableCell>{item.campaignId ? "#" + item.campaignId : "—"}</TableCell>
                    <TableCell>{item.pendingCount}</TableCell>
                    <TableCell>{item.inProgress ? "Em atendimento" : "Elegível"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="body2">
            Os clientes saem da fila operacional de telefonia. Agendas, vínculos de campanha e histórico ficam disponíveis no cadastro.
            Disparos e agendas do WhatsApp seguem suas próprias regras.
          </Typography>
          <TextField
            label="Motivo da inativação"
            required
            value={reason}
            onChange={event => setReason(event.target.value)}
            disabled={locked || !preview.version}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
          <Button color="error" variant="contained" disabled={!canConfirm} onClick={() => setConfirm(true)} sx={{ alignSelf: "flex-start" }}>
            Inativar selecionados
          </Button>
        </Stack>
      )}
      <CrmDialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Inativar {selected.length} {selected.length === 1 ? "cliente" : "clientes"}?</DialogTitle>
        <DialogContent>
          <Typography>O cadastro de cada cliente selecionado passará para inativo.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar à prévia</Button>
          <Button
            color="error"
            variant="contained"
            disabled={!canConfirm}
            onClick={() => {
              if (!preview?.version) return;
              void apply({
                operationId: crypto.randomUUID(),
                version: preview.version,
                customerIds: selected,
                reason: reason.trim(),
              }, false);
            }}
          >
            Confirmar inativação
          </Button>
        </DialogActions>
      </CrmDialog>
    </Stack>
  );
}
