"use client";

import { useAuthContext } from "@/app/auth-context";
import { CrmPage } from "@/lib/ui-system";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { parseRepurchaseError } from "@/lib/components/repurchase-dialog";
import {
  refreshRepurchase, repurchaseChanged, repurchasePageSize, repurchaseService,
  type Decision, type RepurchaseItem, type RepurchaseList, type RepurchaseMode, type RequestFilter,
} from "@/lib/services/repurchase.service";
import {
  Alert, Box, Button, Chip, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem,
  Pagination, Paper, Stack, Tab, Tabs, TextField, Typography,
} from "@mui/material";
import { CalendarClock, Check, Inbox, RefreshCw, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

const modes = {
  BLOCK: ["Bloquear", "O CRM impede o agendamento fora do período de recompra."],
  REQUEST: ["Solicitar", "O operador pede aprovação e pode informar o motivo. Supervisores confirmam os próprios agendamentos."],
  ALLOW: ["Permitir", "O CRM agenda sem validar o período de recompra. As demais regras da agenda continuam valendo."],
} as const;
const statuses = {
  PENDING: ["Pendente", "warning"], APPROVED: ["Aprovada", "success"],
  REJECTED: ["Recusada", "error"], EXPIRED: ["Expirada", "default"],
} as const;
const filters: Record<RequestFilter, string> = {
  PENDING: "Pendentes", APPROVED: "Aprovadas", REJECTED: "Recusadas", EXPIRED: "Expiradas", ALL: "Todas",
};
const source = {
  PHONE: "Finalização telefônica", EDIT: "Reagendamento", WHATSAPP: "Finalização do WhatsApp",
  CREATE: "Agendamento manual", BATCH: "Lote", CAMPAIGN: "Campanha",
};

function civil(value: string | null) {
  if (!value) return "—";
  const [day, time] = value.split(/[T ]/);
  return day.split("-").reverse().join("/") + (time ? ` às ${time.slice(0, 5)}` : "");
}

function CompanyRule({ instance, current, onSaved }: {
  instance: string; current: RepurchaseMode; onSaved: () => void;
}) {
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setSaving(true);
    setError("");
    try {
      await repurchaseService.setMode(instance, selected);
      toast.success("Regra de recompra salva para a empresa.");
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar a regra.");
    } finally { setSaving(false); }
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction={{ xs: "column", md: "row" }} gap={2} alignItems={{ md: "center" }}>
        <Box flex={1}>
          <Typography component="h2" fontWeight={600}>Agendamentos fora do período de recompra</Typography>
          <Typography variant="body2" color="text.secondary">{modes[selected][1]}</Typography>
          {selected !== "ALLOW" && (
            <Typography variant="body2" color="text.secondary">
              O CRM soma à última compra o intervalo médio entre os dias de compra. Com menos de dois dias
              de compras válidas, usa a última compra e o prazo do cadastro.
            </Typography>
          )}
        </Box>
        <TextField select size="small" label="Regra da empresa" sx={{ minWidth: 175 }}
          value={selected} disabled={saving} onChange={event => setSelected(event.target.value as RepurchaseMode)}>
          {Object.entries(modes).map(([key, [label]]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
        </TextField>
        <Button variant="contained" disabled={saving || current === selected} onClick={() => void save()}>
          {saving ? "Salvando…" : "Salvar regra"}
        </Button>
      </Stack>
      {error && <Alert sx={{ mt: 1 }} severity="error">{error}</Alert>}
    </Paper>
  );
}

function RequestRow({ item, manage, blocked, review }: {
  item: RepurchaseItem; manage: boolean; blocked: boolean; review: (decision: Decision) => void;
}) {
  const [label, color] = statuses[item.status];
  return (
    <Box component="article" sx={{ p: 2, overflowWrap: "anywhere", borderTop: 1, borderColor: "divider" }}>
      <Stack direction={{ xs: "column", md: "row" }} gap={2}>
        <Stack gap={0.75} flex={1} minWidth={0}>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Typography component="h3" fontWeight={600}>{item.customerName} · #{item.customerId}</Typography>
            <Chip size="small" label={label} color={color} />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Pedido #{item.id} de {item.requesterName} em {civil(item.requestedAt)} · {source[item.source]}
          </Typography>
          <Typography variant="body2"><strong>Operador</strong> {item.operatorName}</Typography>
          {item.reason && <Typography variant="body2" whiteSpace="pre-wrap"><strong>Motivo</strong> {item.reason}</Typography>}
        </Stack>
        <Stack gap={0.5} flex={1}>
          <Stack direction="row" alignItems="center" gap={1}>
            <CalendarClock size={17} aria-hidden />
            <Typography variant="body2" fontWeight={600}>Agendar em {civil(item.scheduledAt)}</Typography>
          </Stack>
          <Typography variant="body2">Limite de recompra em {civil(item.dueDate)}</Typography>
          <Typography variant="body2" color="text.secondary">
            Última compra em {civil(item.lastPurchase)} · Prazo de {item.periodDays} {item.periodDays === 1 ? "dia" : "dias"}
          </Typography>
        </Stack>
        {manage && item.status === "PENDING" && (
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
            <Button color="error" startIcon={<X size={16} />} onClick={() => review("REJECTED")}>Recusar</Button>
            <Button variant="contained" disabled={blocked} startIcon={<Check size={16} />} onClick={() => review("APPROVED")}>Aprovar</Button>
          </Stack>
        )}
      </Stack>
      {(item.deciderName || item.decisionReason || item.decidedAt) && (
        <Box sx={{ bgcolor: "var(--ip-surface-muted)", mt: 1.5, p: 1.25, borderRadius: 1 }}>
          <Typography variant="body2">
            {label}{item.deciderName && ` por ${item.deciderName}`}{item.decidedAt && ` em ${civil(item.decidedAt)}`}
          </Typography>
          {item.decisionReason && <Typography whiteSpace="pre-wrap" variant="body2">{item.decisionReason}</Typography>}
        </Box>
      )}
    </Box>
  );
}

function Requests({ instance, admin, initial }: { instance: string; admin: boolean; initial: RequestFilter }) {
  const [status, setStatus] = useState<RequestFilter>(initial);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RepurchaseList>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ item: RepurchaseItem; decision: Decision } | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const read = useRef<AbortController | null>(null);
  const active = useRef(true);
  const manage = admin && Boolean(data?.canManage);
  const approve = review?.decision === "APPROVED";
  const blocked = data?.mode === "BLOCK";
  const canDecide = manage && (!approve || !blocked) &&
    data?.items.some(item => item.id === review?.item.id && item.status === "PENDING");

  const load = useCallback(async () => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setReading(true);
    setError("");
    try {
      const result = await repurchaseService.list(instance, status, page, controller.signal);
      if (controller.signal.aborted) return;
      if (!result.items.length && page > 1) setPage(Math.max(1, Math.ceil(result.total / repurchasePageSize)));
      else setData(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Não foi possível carregar as solicitações.");
    } finally { if (!controller.signal.aborted) setReading(false); }
  }, [instance, status, page]);

  useEffect(() => {
    active.current = true;
    setData(undefined);
    void load();
    const sync = () => void load();
    window.addEventListener(repurchaseChanged, sync);
    return () => {
      active.current = false;
      read.current?.abort();
      window.removeEventListener(repurchaseChanged, sync);
    };
  }, [load]);
  const refresh = () => {
    void load();
    window.dispatchEvent(new Event(refreshRepurchase));
  };
  async function decide() {
    if (!review || saving || !canDecide) return;
    setSaving(true);
    try {
      await repurchaseService.decide(instance, review.item.id, review.decision, reason);
      if (active.current) toast.success(approve ? "Agendamento confirmado." : "Solicitação recusada.");
    } catch (failure) {
      if (active.current) toast.error(parseRepurchaseError(failure)?.message ??
        (failure instanceof Error ? failure.message : "Não foi possível confirmar a decisão."));
    } finally {
      if (active.current) {
        setSaving(false);
        setReview(null);
        refresh();
      }
    }
  }
  return (
    <CrmPage title="Solicitações de recompra"
      description={admin ? "Analise os pedidos de agendamento fora do período de recompra na agenda do CRM."
        : "Acompanhe seus pedidos de agendamento fora do período de recompra na agenda do CRM."}
      actions={<Button disabled={reading || saving} onClick={refresh} startIcon={<RefreshCw size={16} />}>Atualizar</Button>}>
      {error && <Alert severity="error">{error}</Alert>}
      {reading && !data && <LinearProgress aria-label="Carregando solicitações" />}
      {data && !data.enabled && <Alert severity="info">A regra de recompra ainda não está disponível para esta empresa.</Alert>}
      {data?.enabled && manage && <CompanyRule key={data.mode} instance={instance} current={data.mode} onSaved={refresh} />}
      {manage && blocked && data?.pendingCount ? (
        <Alert severity="info">A regra Bloquear impede aprovações. Você ainda pode recusar pedidos pendentes.</Alert>
      ) : null}
      {data?.enabled && (
        <Paper variant="outlined" sx={{ minWidth: 0 }}>
          <Tabs aria-label="Situação das solicitações" variant="scrollable" scrollButtons="auto" value={status}
            onChange={(_, next: RequestFilter) => { setStatus(next); setPage(1); }}>
            {Object.entries(filters).map(([key, label]) => (
              <Tab key={key} value={key} label={key === "PENDING" ? `${label} (${data.pendingCount})` : label} />
            ))}
          </Tabs>
          {reading && <LinearProgress aria-label="Atualizando solicitações" />}
          {!data.items.length && (
            <Stack role="status" alignItems="center" gap={1} sx={{ py: 6, px: 2, color: "text.secondary" }}>
              <Inbox size={26} aria-hidden />
              <Typography variant="body2">{status === "PENDING" ? "Nenhuma solicitação pendente." : "Nenhuma solicitação neste filtro."}</Typography>
            </Stack>
          )}
          {data.items.map(item => <RequestRow key={item.id} item={item} manage={manage} blocked={blocked}
            review={decision => { setReason(""); setReview({ item, decision }); }} />)}
          {data.total > repurchasePageSize && <Pagination sx={{ p: 2 }} count={Math.ceil(data.total / repurchasePageSize)}
            page={page} onChange={(_, value) => setPage(value)} />}
        </Paper>
      )}
      <CrmDialog open={Boolean(review)} aria-labelledby="repurchase-decision" maxWidth="sm" fullWidth
        onClose={saving ? undefined : () => setReview(null)}>
        <DialogTitle id="repurchase-decision">{approve ? "Aprovar e agendar?" : "Recusar solicitação?"}</DialogTitle>
        <DialogContent dividers>
          {review && (
            <Stack gap={2}>
              <Typography>
                {review.item.customerName} · {civil(review.item.scheduledAt)} · {review.item.operatorName}
              </Typography>
              {!canDecide ? <Alert severity="warning">A regra ou a solicitação mudou. Feche esta janela e confira a lista.</Alert> : <Typography variant="body2">
                {approve ? "A aprovação efetiva o agendamento na agenda do CRM." : "O agendamento solicitado não será realizado."}
              </Typography>}
              <TextField label="Observação para o solicitante (opcional)" multiline minRows={2} maxRows={6}
                fullWidth slotProps={{ htmlInput: { maxLength: 500 } }} helperText={`${reason.length}/500`}
                disabled={saving} value={reason} onChange={event => setReason(event.target.value)} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setReview(null)}>Cancelar</Button>
          <Button variant="contained" disabled={saving || !canDecide} color={approve ? "primary" : "error"}
            onClick={() => void decide()}>{approve ? "Aprovar e agendar" : "Confirmar recusa"}</Button>
        </DialogActions>
      </CrmDialog>
    </CrmPage>
  );
}

export default function RepurchaseRequestsPage() {
  const { instance, user } = useAuthContext();
  const status = useSearchParams()?.get("status");
  const initial = status === "APPROVED" || status === "REJECTED" ? status : "PENDING";
  if (!user?.NIVEL || user.NIVEL === "EXTERNO") return <Alert severity="warning">Perfil sem acesso à agenda.</Alert>;
  return <Requests key={`${instance}:${user.CODIGO}:${user.NIVEL}:${initial}`} instance={instance}
    admin={user.NIVEL === "ADMIN"} initial={initial} />;
}
