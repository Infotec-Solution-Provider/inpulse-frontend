"use client";

import { useAuthContext } from "@/app/auth-context";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { canOpenRecord } from "@/lib/components/record-link";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { recordId } from "@/lib/record-links";
import type { UnifiedSchedule } from "@/lib/sdk-local";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Pagination,
  TextField,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import RefreshIcon from "@mui/icons-material/Refresh";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import {
  FilterChipBar,
  MonitorEmptyState,
  type AppliedFilterChip,
} from "@/lib/ui-system/components";
import { useCrmQueryState } from "@/lib/ui-system/query-state";
import { useWhatsappContext } from "../../../whatsapp-context";
import { ScheduleFilterFields, type CampaignOption } from "./schedule-filters";
import { ScheduleItem } from "./schedule-item";
import { ScheduleQueue } from "./schedule-queue";
import type { DialAgendaSchedule } from "./schedule-actions";
import { normalizeWhatsappPhone } from "../telephone-attendance-format";
import WhatsappRescheduleDialog from "./whatsapp-reschedule-dialog";
import {
  emptyScheduleFilters,
  initialScheduleQuery,
  periodOptions,
  scheduleQueryKey,
  customerBasicFields,
  validateScheduleFilters,
  type ScheduleFilters,
} from "./schedule-query";
import { useSchedulesQuery } from "./use-schedules-query";
import { CUSTOMER_FILTER_LABELS } from "@/lib/components/customer-basic-filters";
import { createEmptyCustomerBusinessFilters } from "@/lib/types/customer-business-filters";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import { ScheduleGoals } from "./schedule-goals";

const CustomerCrmDetailModal = lazy(() => import("../(start-chat-modal)/customer-crm-detail-modal"));
const ScheduleEditDialog = lazy(() => import("../../../monitor/telephony/components/schedule-edit-dialog"));

interface SchedulesModalProps {
  onClose: () => void;
  onDialSchedule?: DialAgendaSchedule;
}

interface WhatsappCandidate {
  id: number;
  name: string;
  phone: string;
}

export default function SchedulesModal({ onClose, onDialSchedule }: SchedulesModalProps) {
  const { instance, user } = useAuthContext();
  const environment = process.env.NEXT_PUBLIC_WHATSAPP_URL || "same-origin";
  const scope = `${environment}:${instance}:${user?.CODIGO ?? "anonymous"}`;
  return <SchedulesDialog key={scope} scope={scope} onClose={onClose} onDialSchedule={onDialSchedule} />;
}

function SchedulesDialog({ scope, onClose, onDialSchedule }: SchedulesModalProps & { scope: string }) {
  const { wppApi, chats, parameters, whatsappSectorId, openChat, startChatByContactId } = useWhatsappContext();
  const { instance, user, token, impersonating } = useAuthContext();
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [editing, setEditing] = useState<UnifiedSchedule | null>(null);
  const [whatsappChoices, setWhatsappChoices] = useState<WhatsappCandidate[] | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const action = useRef<AbortController | null>(null);
  const currentChats = useRef(chats);
  currentChats.current = chats;
  const disabledReason = !user || !token || impersonating || isExternalOperator(user.NIVEL)
    ? "Esta sessão permite somente a consulta dos agendamentos." : undefined;

  useEffect(() => () => action.current?.abort(), []);

  function close() {
    if (!action.current) onClose();
  }

  async function runAction(execute: (signal: AbortSignal) => Promise<void>) {
    if (action.current || disabledReason) return;
    const controller = new AbortController();
    action.current = controller;
    setActionPending(true);
    setActionError(null);
    setNotice(null);
    try {
      await execute(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) setActionError(sanitizeErrorMessage(failure));
    } finally {
      action.current = null;
      if (!controller.signal.aborted) setActionPending(false);
    }
  }

  async function answerWhatsapp(contactId: number, signal: AbortSignal) {
    if (signal.aborted) return;
    const existing = currentChats.current?.find((chat) => chat.contactId === contactId &&
      chat.instance === instance && !chat.isFinished && (
        chat.userId === user?.CODIGO ||
        (user?.NIVEL === "ADMIN" && parameters?.["start_chats_as_admin"] === "true" &&
          chat.userId === -1 && whatsappSectorId != null && chat.sectorId === whatsappSectorId)
      ));
    if (existing) openChat(existing);
    else await startChatByContactId(contactId);
    if (!signal.aborted) onClose();
  }

  async function findWhatsappContact(schedule: UnifiedSchedule, signal: AbortSignal) {
    const linked = recordId(schedule.meta.wppContactId);
    if (linked !== null) {
      await answerWhatsapp(linked, signal);
      return;
    }
    const crmCustomer = recordId(schedule.customerId);
    const phone = normalizeWhatsappPhone(schedule.contactPhone);
    if (!token || (crmCustomer === null && !phone))
      throw new Error("Este agendamento não tem um contato de WhatsApp identificado.");

    const api = wppApi.current;
    api.setAuth(token);
    const contacts = crmCustomer !== null
      ? await api.getCustomerContacts(crmCustomer, signal)
      : (await api.getContactsWithCustomer({ phone, page: 1, perPage: 50 }, signal)).data;
    if (signal.aborted) return;
    const eligible = contacts.filter((contact) =>
      recordId(contact.id) !== null && contact.instance === instance && !contact.isBlocked &&
      (user?.NIVEL === "ADMIN" || !contact.isOnlyAdmin) &&
      (crmCustomer === null ? normalizeWhatsappPhone(contact.phone) === phone : contact.customerId === crmCustomer),
    );
    if (!eligible.length) throw new Error("Nenhum contato de WhatsApp disponível para este agendamento.");

    const exact = phone ? eligible.filter((contact) => normalizeWhatsappPhone(contact.phone) === phone) : [];
    if (exact.length === 1) await answerWhatsapp(exact[0].id, signal);
    else setWhatsappChoices(exact.length > 1 ? exact : eligible);
  }
  const [query, setQuery] = useCrmQueryState(scheduleQueryKey(scope), initialScheduleQuery);
  const [draft, setDraft] = useState(query.filters);
  const [validation, setValidation] = useState<string | null>(null);
  const validationElement = useRef<HTMLDivElement>(null);
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [capabilities, setCapabilities] = useState({
    channels: ["WHATSAPP", "TELEFONIA"],
    commercial: false,
  });
  const result = useSchedulesQuery({ client: wppApi, token, scope, query });
  const data = result.data;
  const scheduleSaved = (repurchaseRequestId?: number) => {
    setEditing(null);
    setNotice(repurchaseRequestId
      ? `Solicitação #${repurchaseRequestId} enviada. O agendamento anterior permanece até a aprovação.`
      : "Agendamento atualizado.");
    result.refetch();
  };
  useEffect(() => {
    if (!data) return;
    if (data.capabilities) setCapabilities(data.capabilities);
    setCampaigns((known) => {
      const merged = new Map(known.map((option) => [option.id, option]));
      for (const option of data.filters.customerCampaigns) merged.set(option.id, option);
      return [...merged.values()].sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
    });
  }, [data]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const error = validateScheduleFilters(draft);
    setValidation(error);
    if (error) {
      requestAnimationFrame(() => validationElement.current?.scrollIntoView({ block: "nearest" }));
      return;
    }
    const next = { ...draft, search: draft.search.trim() };
    setDraft(next);
    const nextQuery = { ...query, filters: next, page: 1 };
    if (JSON.stringify(nextQuery) === JSON.stringify(query)) result.refetch();
    else setQuery(nextQuery);
  };
  const clearAll = () => {
    const next = emptyScheduleFilters();
    setDraft(next);
    setValidation(null);
    const nextQuery = { ...query, filters: next, page: 1 };
    if (JSON.stringify(nextQuery) === JSON.stringify(query)) result.refetch();
    else setQuery(nextQuery);
  };
  const changePeriod = (period: ScheduleFilters["period"]) => {
    const withPeriod = (filters: ScheduleFilters) => ({ ...filters, period, dateFrom: "", dateTo: "" });
    // O atalho só altera o período. As demais edições aguardam Aplicar filtros.
    setDraft(withPeriod);
    setValidation(null);
    setQuery((current) => ({ ...current, filters: withPeriod(current.filters), page: 1 }));
  };
  const removeChip = (clear: (filters: ScheduleFilters) => ScheduleFilters) => {
    setQuery((current) => ({ ...current, filters: clear(current.filters), page: 1 }));
    setDraft((current) => clear(current));
    setValidation(null);
  };
  const chips: AppliedFilterChip[] = [];
  const f = query.filters;
  const chip = (key: string, label: string, clear: (filters: ScheduleFilters) => ScheduleFilters) =>
    chips.push({ key, label, onDelete: () => removeChip(clear) });
  if (f.search) chip("search", `Busca: ${f.search}`, (next) => ({ ...next, search: "" }));
  if (f.period !== "all")
    chip(
      "period",
      f.period === "custom"
        ? `Período: ${f.dateFrom.split("-").reverse().join("/")} a ${f.dateTo.split("-").reverse().join("/")}`
        : periodOptions.find((option) => option.value === f.period)!.label,
      (next) => ({ ...next, period: "all", dateFrom: "", dateTo: "" }),
    );
  if (f.channels)
    chip("channels", f.channels === "WHATSAPP" ? "WhatsApp" : "Telefonia", (next) => ({
      ...next,
      channels: "",
    }));
  if (f.sortOrder !== "asc")
    chip("sortOrder", "Data decrescente", (next) => ({ ...next, sortOrder: "asc" }));
  for (const id of f.customerCampaignIds)
    chip(
      `campaign-${id}`,
      campaigns.find((option) => option.id === id)?.label || `Campanha #${id}`,
      (next) => ({
        ...next,
        customerCampaignIds: next.customerCampaignIds.filter((value) => value !== id),
      }),
    );
  for (const field of customerBasicFields) {
    if (f.customer[field])
      chip(
        `customer-${field}`,
        `${CUSTOMER_FILTER_LABELS[field]}: ${f.customer[field]}`,
        (next) => ({ ...next, customer: { ...next.customer, [field]: "" } }),
      );
  }
  for (const field of Object.keys(createEmptyCustomerBusinessFilters()) as Array<
    keyof ScheduleFilters["business"]
  >) {
    if (
      field === "campaignIds" ||
      (f.business.purchaseStatus === "without_purchases" &&
        ["purchaseFrom", "purchaseTo"].includes(field))
    )
      continue;
    const value = f.business[field];
    if (!value.length) continue;
    const label =
      field === "purchaseStatus"
        ? value === "with_purchases"
          ? "Com compras"
          : "Sem compras"
        : Array.isArray(value)
          ? value.map((item) => (field === "states" ? item : `#${item}`)).join(", ")
          : /(?:From|To)$/.test(field)
            ? value.split("-").reverse().join("/")
            : value;
    chip(
      `business-${field}`,
      `${field === "phone" ? "Telefone do cliente" : CUSTOMER_FILTER_LABELS[field]}: ${label}`,
      (next) => ({
        ...next,
        business: { ...next.business, [field]: Array.isArray(value) ? [] : "" },
      }),
    );
  }

  const hasFilters = chips.length > 0;
  const page = data?.pagination.current ?? query.page;
  const pages = data?.pagination.totalPages ?? Math.max(1, query.page);
  return (
    <CrmDialog
      open
      onClose={(_, reason) => {
        if (reason !== "backdropClick") close();
      }}
      fullWidth
      maxWidth="md"
      stableHeight={740}
      aria-labelledby="operator-schedules-title"
      aria-describedby="operator-schedules-description"
      slotProps={{
        paper: {
          sx: {
            m: 1.5,
            width: "calc(100% - 24px)",
            maxHeight: "calc(100dvh - 24px)",
            border: "1px solid",
            borderColor: "divider",
          },
        },
      }}
    >
      <DialogTitle
        id="operator-schedules-header"
        sx={{ display: "flex", alignItems: "center", gap: { xs: 0.25, sm: 1 }, py: 1.25, px: { xs: 1.25, sm: 2.5 } }}
      >
        <Box sx={{ display: { xs: "none", sm: "grid" }, placeItems: "center", height: 40, width: 40,
          bgcolor: "action.selected", borderRadius: 2, mr: 0.5 }}>
          <EventAvailableIcon color="primary" />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id="operator-schedules-title" component="span" fontWeight={600}>
            Meus Agendamentos
          </Typography>
          <Typography
            id="operator-schedules-description"
            variant="caption"
            component="p"
            color="text.secondary"
            sx={{ m: 0 }}
          >
            Horário de Brasília
          </Typography>
        </Box>
        {user && token && !impersonating && userGoalsEnabled(instance) && (
          <ScheduleGoals token={token} instance={instance} onOpenGoals={close} />
        )}
        <IconButton
          aria-label="Atualizar agendamentos"
          onClick={result.refetch}
          disabled={result.loading}
        >
          <RefreshIcon />
        </IconButton>
        <IconButton aria-label="Fechar agendamentos" onClick={close} disabled={actionPending}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ minHeight: 0, display: "flex", flexDirection: "column", p: 0,
        "& > *": { flexShrink: 0 }, "& > .MuiAlert-root": { mx: 1.5 } }}>
        <Box
          component="form"
          id="operator-schedules-filters"
          onSubmit={apply}
          aria-label="Filtros de agendamentos"
          sx={{ px: { xs: 1.25, sm: 2.5 }, py: 1.5 }}
        >
          <ScheduleFilterFields
            draft={draft}
            setDraft={setDraft}
            activePeriod={query.filters.period}
            onPeriod={changePeriod}
            total={data?.pagination.totalRows}
            campaigns={campaigns}
            channels={capabilities.channels}
            commercial={capabilities.commercial}
          />
          {validation && (
            <Alert ref={validationElement} severity="error" sx={{ mt: 1 }}>
              {validation}
            </Alert>
          )}
        </Box>
        {hasFilters && <Box sx={{ px: 1.5, pb: 1 }}>
          <FilterChipBar items={chips} maxVisible={chips.length} onShowAll={() => {}} />
        </Box>}
        {notice && <Alert severity="success" sx={{ my: 1 }}>{notice}</Alert>}
        {actionError && !whatsappChoices && <Alert severity="error" sx={{ my: 1 }}>{actionError}</Alert>}
        {actionPending && !whatsappChoices && <Typography role="status" variant="body2">
          Abrindo atendimento…
        </Typography>}
        {result.error && (
          <Alert
            severity="error"
            sx={{ my: 1.5 }}
            action={
              <Button
                size="small"
                color="inherit"
                onClick={result.refetch}
                disabled={result.loading}
              >
                Tentar novamente
              </Button>
            }
          >
            {data
              ? "Não foi possível atualizar. A lista abaixo é o último resultado desta mesma consulta. "
              : "Não foi possível carregar os agendamentos. "}
            {result.error}
          </Alert>
        )}
        {data?.warnings?.map((warning) => (
          <Alert key={warning.code} severity="warning" sx={{ my: 1 }}>
            {warning.message}
          </Alert>
        ))}
        <Box aria-busy={result.loading} aria-label="Resultados dos agendamentos"
          sx={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0,
            minHeight: "min-content", borderTop: 1, borderColor: "divider",
            "@media (min-width: 720px)": { minHeight: data?.data.length ? 290 : "min-content" },
            "@media (max-width: 719px)": { flexBasis: "auto" } }}>
          {result.loading && !data ? (
            <Box role="status" sx={{ textAlign: "center", py: 4 }}>
              <CircularProgress size={24} />
              <Typography variant="body2" sx={{ mt: 1 }}>
                Carregando agendamentos…
              </Typography>
            </Box>
          ) : data?.data.length ? (
            <>
              {result.loading && <Typography variant="caption" role="status" sx={{ px: 2 }}>Atualizando…</Typography>}
              <ScheduleQueue rows={data.data} referenceAt={data.referenceAt}>
                {(schedule) => {
                  const linkedCustomer = recordId(schedule.customerId);
                  const canReadHistory = !disabledReason && linkedCustomer !== null &&
                    Boolean(schedule.customerName || schedule.customerFantasyName) &&
                    canOpenRecord("customer", user?.NIVEL, parameters ?? {});
                  return <ScheduleItem
                    key={schedule.id}
                    schedule={schedule}
                    referenceAt={data.referenceAt}
                    busy={actionPending || result.loading}
                    disabledReason={disabledReason}
                    onCustomer={canReadHistory ? () => setCustomerId(linkedCustomer) : undefined}
                    onDial={onDialSchedule ? () => void runAction(async (signal) => {
                      await onDialSchedule(schedule);
                      if (!signal.aborted) onClose();
                    }) : undefined}
                    onWhatsapp={() => void runAction((signal) => findWhatsappContact(schedule, signal))}
                    onReschedule={() => { setActionError(null); setNotice(null); setEditing(schedule); }}
                  />;
                }}
              </ScheduleQueue>
            </>
          ) : !result.error && data ? (
            <MonitorEmptyState
              title={
                hasFilters ? "Nenhum resultado para estes filtros" : "Sem agendamentos pendentes"
              }
              description={
                hasFilters
                  ? "A busca considera toda a sua agenda. Ajuste os filtros ou limpe a consulta."
                  : "Os retornos atribuídos a você aparecerão aqui."
              }
              onReset={hasFilters ? clearAll : undefined}
              onRefresh={result.refetch}
              busy={result.loading}
            />
          ) : null}
        </Box>
      </DialogContent>
      <DialogActions
        sx={{
          flexWrap: "wrap",
          gap: 1,
          justifyContent: "space-between",
          px: { xs: 1.25, sm: 2.5 },
          py: 1,
          "& > :not(style) ~ :not(style)": { ml: 0 },
        }}
      >
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", flexGrow: 1 }}>
          <Button type="submit" form="operator-schedules-filters" variant="contained" size="small">
            Aplicar filtros
          </Button>
          <Button type="button" onClick={clearAll} size="small" color="inherit">
            Limpar tudo
          </Button>
        </Box>
        <TextField
          label="Itens por página"
          select
          size="small"
          value={query.perPage}
          onChange={(event) =>
            setQuery((current) => ({ ...current, perPage: Number(event.target.value), page: 1 }))
          }
          sx={{ minWidth: 122 }}
        >
          {[10, 25, 50].map((size) => (
            <MenuItem key={size} value={size}>
              {size}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            {data ? `${data.pagination.totalRows} no total · ` : ""}Página {page} de {pages}
          </Typography>
          <Pagination
            page={page}
            count={pages}
            siblingCount={0}
            size="small"
            disabled={result.loading || !data}
            onChange={(_, nextPage) => setQuery((current) => ({ ...current, page: nextPage }))}
          />
        </Box>
      </DialogActions>
      {customerId !== null && <CrmDialog
        open fullWidth maxWidth="lg" aria-labelledby="agenda-customer-title" onClose={() => setCustomerId(null)}
      >
        <DialogTitle id="agenda-customer-heading" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span id="agenda-customer-title">Histórico do cliente</span>
          <IconButton aria-label="Fechar histórico do cliente" onClick={() => setCustomerId(null)}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Suspense fallback={<Typography role="status">Carregando ficha do cliente…</Typography>}>
            <CustomerCrmDetailModal customerId={customerId} presentation="panel" initialTab="observations"
              canEdit={false} onClose={() => setCustomerId(null)} />
          </Suspense>
        </DialogContent>
      </CrmDialog>}
      {editing?.channel === "TELEFONIA" && <Suspense fallback={null}>
        <ScheduleEditDialog key={editing.id} scheduleId={editing.scheduleId} scope="personal"
          onClose={() => setEditing(null)} onSaved={scheduleSaved} />
      </Suspense>}
      {editing?.channel === "WHATSAPP" && <WhatsappRescheduleDialog key={editing.id} schedule={editing}
        onClose={() => setEditing(null)} onSaved={scheduleSaved}
        onRefresh={() => { setEditing(null); result.refetch(); }} />}
      {whatsappChoices && <CrmDialog open fullWidth maxWidth="xs" aria-labelledby="agenda-whatsapp-contacts"
        onClose={() => { if (!action.current) setWhatsappChoices(null); }}>
        <DialogTitle id="agenda-whatsapp-contacts">Escolha o contato de WhatsApp</DialogTitle>
        <DialogContent dividers>
          {actionError && <Alert severity="error" sx={{ mb: 1 }}>{actionError}</Alert>}
          <Box sx={{ display: "grid", gap: 1 }}>
            {whatsappChoices.map((contact) => <Button key={contact.id} variant="outlined" disabled={actionPending}
              onClick={() => void runAction((signal) => answerWhatsapp(contact.id, signal))}>
              {contact.name} · {contact.phone}
            </Button>)}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={actionPending} onClick={() => { setWhatsappChoices(null); setActionError(null); }}>Voltar</Button>
        </DialogActions>
      </CrmDialog>}
    </CrmDialog>
  );
}
