"use client";

import ResultCorrectionDialog from "@/lib/components/result-correction-dialog";
import { useAuthContext } from "@/app/auth-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { CallRecordingAction, HistoryRecordingPlayer, useHistoryRecordings, useRecordingAdminSession } from "@/lib/telephony/call-recordings";
import type { CallRecording } from "@/lib/telephony/call-recording-api";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import { supervisorAssistantHref } from "@/lib/utils/supervisor-actions";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Skeleton, Tooltip } from "@mui/material";
import { CalendarClock, CalendarDays, ClipboardCheck, Download, History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CustomerCrmDetailModal from "../../../(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import { useWhatsappContext } from "../../../whatsapp-context";
import useTelephonyMonitor from "../use-telephony-monitor";
import { telephonyViewStorageKey } from "../filter-state";
import type {
  TelephonyLookupKind,
  TelephonyLookupOption,
  TelephonyMonitorItem,
  TelephonyMonitorMode,
  TelephonyMonitorView,
} from "../types";
import TelephonyFilters from "./filters";
import TelephonyLookupDialog, { type LookupPageRequest } from "./lookup-dialog";
import {
  applyLookupSelection,
  fallbackLookupOption,
  lookupFields,
  selectedLookupIds,
} from "./lookup-fields";
import TelephonyPagination from "./pagination";
import TelephonyResults, { monitorCallHistoryId } from "./results";
import TelephonyToolbar, { type TelephonyMonitorSelection } from "./toolbar";
import DialerMonitor from "./dialer-monitor";
import { telephonyModes } from "./presentation";
import TelephonyAppliedFilters from "./applied-filters";
import ScheduleEditDialog from "./schedule-edit-dialog";
import ScheduleCreateDialog from "./schedule-create-dialog";
import QueueConsultationsDialog from "./queue-consultations-dialog";
import TemporaryScheduleReview from "./temporary-schedule-review";
import ScheduleBatchDialog from "./schedule-batch-dialog";
import useScheduleBatchOptions from "../use-schedule-batch-options";
import { batchLimit, storeBatch, storedBatch, type BatchConfirmation, type BatchReceipt, type IndividualSchedule } from "../schedule-batch";
import { exportSelectedTelephonyCsv } from "../selection-csv";
import { MonitorEmptyState, OperationalIconButton, OperationalPanel, UiIcon } from "@/lib/ui-system";
import "./customer-detail-panel.css";

type ScheduleRequest =
  | { flow: "reschedule"; individual?: IndividualSchedule }
  | { flow: "temporary" }
  | { flow: "review"; id: number };

function ScopedTelephonyMonitor() {
  const { instance, user, token } = useAuthContext();
  const { parameters } = useWhatsappContext();
  const canOpenAssistant = Boolean(instance && token && user?.NIVEL === "ADMIN") &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.ai) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisor) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisorActions);
  const recordingSession = useRecordingAdminSession();
  const viewKey = instance && user ? telephonyViewStorageKey(instance, user.CODIGO) : null;
  const [mode, setMode] = useState<TelephonyMonitorMode>("schedules");
  const [showDialer, setShowDialer] = useState(false);
  const [listeningTracks, setListeningTracks] = useState<CallRecording[] | null>(null);
  // The table stays the default; storage is optional (private mode, quota).
  const [view, setView] = useState<TelephonyMonitorView>(() => {
    try {
      return viewKey && localStorage.getItem(viewKey) === "cards" ? "cards" : "compact";
    } catch {
      return "compact";
    }
  });
  useEffect(() => {
    if (!viewKey) return;
    try {
      localStorage.setItem(viewKey, view);
    } catch {
      /* The choice just is not remembered. */
    }
  }, [viewKey, view]);
  const [activeLookup, setActiveLookup] = useState<TelephonyLookupKind | null>(null);
  const [previewCustomerId, setPreviewCustomerId] = useState<number | null>(null);
  const [correctResultId, setCorrectResultId] = useState<number | null>(null);
  const [editScheduleId, setEditScheduleId] = useState<number | null>(null);
  const [scheduleCustomer, setScheduleCustomer] = useState<TelephonyMonitorItem["customer"] | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [queueHistoryOpen, setQueueHistoryOpen] = useState(false);
  const canViewQueueHistory = Boolean(instance && token && user?.NIVEL === "ADMIN");
  const [knownOptions, setKnownOptions] = useState<
    Partial<Record<TelephonyLookupKind, TelephonyLookupOption[]>>
  >({});
  const [now, setNow] = useState(Date.now);
  const batchKey = `telephony:batch:${instance}:${user?.CODIGO}`;
  const admin = user?.NIVEL === "ADMIN";
  const batchOptions = useScheduleBatchOptions(instance, admin ? user?.CODIGO : null);
  const [pendingBatch, setPendingBatch] = useState<BatchConfirmation | null>(() => storedBatch(batchKey));
  const [batchReceipt, setBatchReceipt] = useState<Extract<BatchReceipt, { status: "applied" }> | null>(null);
  const [rescheduled, setRescheduled] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [scheduleRequest, setScheduleRequest] = useState<ScheduleRequest>();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selection, setSelection] = useState<{ scope: string; ids: Set<number>; items: Map<number, TelephonyMonitorItem> }>();
  const [exportError, setExportError] = useState<string | null>(null);
  const state = useTelephonyMonitor(mode, {
    enabled: !showDialer,
    modalOpen:
      filtersOpen || activeLookup !== null || previewCustomerId !== null || editScheduleId !== null ||
      scheduleCustomer !== null || correctResultId !== null || listeningTracks !== null ||
      batchOpen || reviewOpen || (queueHistoryOpen && canViewQueueHistory),
  });
  const historyRecordings = useHistoryRecordings(!showDialer && mode === "calls" ? recordingSession : null,
    state.items.flatMap(item => {
      const id = monitorCallHistoryId(item);
      return id === null ? [] : [id];
    }));
  function openRecording(historyId: number) {
    const tracks = historyRecordings?.byHistoryId.get(historyId);
    if (tracks?.length) setListeningTracks(tracks);
  }
  const selectionScope = JSON.stringify([instance, mode, state.appliedFilters]);
  const selectedIds = selection?.scope === selectionScope ? selection.ids : new Set<number>();
  const scheduled = mode === "schedules";
  const canReschedule = scheduled && batchOptions?.enabled && batchOptions.rescheduleAvailable;
  const canTemporary = scheduled && batchOptions?.temporaryEnabled;
  const canBatch = admin && (scheduled ? canReschedule || canTemporary : mode === "unscheduled" && batchOptions?.enabled);
  const canReview = scheduled && admin && batchOptions?.temporaryReview;
  const pendingSchedule = pendingBatch && "scheduleIds" in pendingBatch ? pendingBatch : null;
  const currentPending = scheduled ? pendingSchedule : mode === "unscheduled" && !pendingSchedule ? pendingBatch : null;
  const individual = scheduleRequest?.flow === "reschedule" ? scheduleRequest.individual : undefined;
  const targetId = scheduleRequest?.flow === "review" ? scheduleRequest.id : individual?.id;
  const batchFlow = scheduled && pendingSchedule
    ? ("resolveReview" in pendingSchedule ? "review" : "temporary" in pendingSchedule ? "temporary" : "reschedule")
    : scheduled ? scheduleRequest?.flow : undefined;
  const maxItems = scheduled ? (batchOptions?.rescheduleAvailable ? batchLimit : undefined) : 50;
  const scheduleItemId = (item: TelephonyMonitorItem) => item.schedule?.concluded ? undefined : item.schedule?.id;
  const pageIds = [...new Set(state.items.flatMap(item => {
    const id = scheduled ? scheduleItemId(item) : item.customer.id;
    return id === undefined ? [] : [id];
  }))];
  const selectedOnPage = pageIds.filter(id => selectedIds.has(id)).length;
  const pageChecked = pageIds.length > 0 && selectedOnPage === pageIds.length;
  const pageExceedsLimit = maxItems !== undefined && selectedIds.size + pageIds.length - selectedOnPage > maxItems;
  useEffect(() => { setSelection(undefined); }, [selectionScope]);
  useEffect(() => {
    setSelection(current => {
      if (!current || current.scope !== selectionScope) return current;
      let items: Map<number, TelephonyMonitorItem> | undefined;
      for (const item of state.items) {
        const id = scheduled ? (item.schedule?.concluded ? undefined : item.schedule?.id) : item.customer.id;
        if (id !== undefined && current.ids.has(id) && current.items.get(id) !== item) {
          items ??= new Map(current.items);
          items.set(id, item);
        }
      }
      return items ? { ...current, items } : current;
    });
  }, [selectionScope, scheduled, state.items]);
  const savePending = (value: BatchConfirmation | null) => {
    storeBatch(batchKey, value);
    setPendingBatch(value);
  };
  const toggleSelection = (targets: number[]) => {
    setSelection(current => {
      const ids = new Set(current?.scope === selectionScope ? current.ids : []);
      const items = new Map(current?.scope === selectionScope ? current.items : []);
      if (targets.every(id => ids.has(id))) targets.forEach(id => { ids.delete(id); items.delete(id); });
      else targets.forEach(id => {
        const item = state.items.find(row => (scheduled ? scheduleItemId(row) : row.customer.id) === id);
        if (item) { ids.add(id); items.set(id, item); }
      });
      if (maxItems !== undefined && ids.size > maxItems) return current;
      return { scope: selectionScope, ids, items };
    });
  };
  const removeFromBatch = (id: number) => {
    setSelection(current => {
      if (!current?.ids.has(id)) return current;
      const ids = new Set(current.ids);
      ids.delete(id);
      const items = new Map(current.items);
      items.delete(id);
      return { ...current, ids, items };
    });
  };
  const statesKey = JSON.stringify(state.filters.states);
  const citiesKey = JSON.stringify(state.filters.cities);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  const getSelection = (kind: TelephonyLookupKind) =>
    selectedLookupIds(state.filters, kind).map(
      (id) =>
        knownOptions[kind]?.find((option) => option.id === id) ?? fallbackLookupOption(kind, id),
    );
  const loadLookupPage = useCallback(
    ({ search, searchColumn, page, pageSize, signal }: LookupPageRequest) => {
      if (!activeLookup) throw new Error("Selecione um filtro para pesquisar.");
      return telephonyMonitorService.options(
        {
          kind: activeLookup,
          search,
          ...(activeLookup === "customers" ? { searchColumn } : {}),
          page,
          pageSize,
          ...(activeLookup === "cities" || activeLookup === "neighborhoods"
            ? { states: JSON.parse(statesKey) as string[] }
            : {}),
          ...(activeLookup === "neighborhoods"
            ? { cities: JSON.parse(citiesKey) as string[] }
            : {}),
        },
        signal,
      );
    },
    [activeLookup, statesKey, citiesKey],
  );
  const closeLookup = () => {
    const kind = activeLookup;
    setActiveLookup(null);
    if (kind)
      window.requestAnimationFrame(() =>
        document.getElementById(`telephony-lookup-${kind}`)?.focus(),
      );
  };
  const confirmLookup = (options: TelephonyLookupOption[]) => {
    if (!activeLookup) return;
    setKnownOptions((current) => ({
      ...current,
      [activeLookup]: Array.from(
        new Map(
          [...(current[activeLookup] ?? []), ...options].map((option) => [option.id, option]),
        ).values(),
      ),
    }));
    state.setFilters((current) => applyLookupSelection(current, activeLookup, options));
    closeLookup();
  };
  const cooldown = state.retryAfterUntil
    ? Math.max(0, Math.ceil((state.retryAfterUntil - now) / 1_000))
    : 0;
  const busy = state.isLoading || state.isRefreshing;

  function openSchedule(request?: ScheduleRequest) {
    setScheduleRequest(request);
    setBatchOpen(true);
  }

  function changeMode(next: TelephonyMonitorSelection) {
    setEditScheduleId(null);
    setListeningTracks(null);
    setQueueHistoryOpen(false);
    setScheduleCustomer(null);
    setSavedNotice(null);
    setSelection(undefined);
    setBatchOpen(false);
    setShowDialer(next === "dialer");
    if (next !== "dialer") setMode(next);
  }

  if (showDialer && instance && token) {
    return <DialerMonitor instance={instance} token={token} onModeChange={changeMode} now={now} />;
  }

  return (
    <section
      className="ip-page flex min-h-0 w-full min-w-0 flex-col gap-4 lg:h-full lg:overflow-hidden"
      aria-label="Agenda telefônica"
    >
      <TelephonyToolbar
        mode={mode}
        onModeChange={changeMode}
        view={view}
        onViewChange={setView}
        overdueFilter={{
          active: state.appliedFilters.overdueOnly,
          onToggle: state.toggleOverdueOnly,
        }}
        onOpenQueueConsultations={canViewQueueHistory ? () => setQueueHistoryOpen(true) : undefined}
        recordingAction={recordingSession ? <CallRecordingAction kind="unlinked" session={recordingSession} iconOnly /> : undefined}
        state={state}
        now={now}
      />
      {savedNotice && (
        <Alert severity="success" onClose={() => setSavedNotice(null)}>
          {savedNotice}
        </Alert>
      )}
      {batchReceipt && (
        <Alert severity="success" onClose={() => setBatchReceipt(null)}>
          {batchReceipt.items.length} {rescheduled
            ? batchReceipt.items.length === 1 ? "ligação reagendada" : "ligações reagendadas"
            : batchReceipt.items.length === 1 ? "ligação agendada" : "ligações agendadas"}.
          Confira em Agendamentos. Comprovante {batchReceipt.operationId}.
          {batchReceipt.validity?.some(item => item.reason === "SCHEDULE_CHANGED" || item.status === "review") && (
            <div>
              {batchReceipt.validity.filter(item => item.reason === "SCHEDULE_CHANGED" || item.status === "review")
                .map(item => <p key={item.scheduleId}>Ligação #{item.scheduleId}. {item.status === "review"
                  ? "O destino original está indisponível. Confira em Revisão de validades."
                  : "Uma alteração posterior foi preservada."}</p>)}
            </div>
          )}
        </Alert>
      )}
      <TelephonyFilters
        state={state}
        onLookup={setActiveLookup}
        getSelection={getSelection}
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        onLookupBack={closeLookup}
        lookupTitle={activeLookup ? lookupFields[activeLookup].label : undefined}
        lookupContent={
          activeLookup ? (
            <TelephonyLookupDialog
              embedded
              key={activeLookup}
              title={lookupFields[activeLookup].label}
              multiple={lookupFields[activeLookup].multiple}
              searchCustomerFields={activeLookup === "customers"}
              description={
                activeLookup === "cities"
                    ? "As cidades pertencem aos estados selecionados."
                    : activeLookup === "neighborhoods"
                      ? "Os bairros pertencem às cidades selecionadas. Cidade e estado identificam cada bairro."
                      : activeLookup === "operators"
                        ? "Filtra pelo operador vinculado ao cliente."
                        : undefined
              }
              initialSelection={getSelection(activeLookup)}
              loadPage={loadLookupPage}
              onConfirm={confirmLookup}
              onClose={closeLookup}
            />
          ) : undefined
        }
      >
        <TelephonyAppliedFilters
          state={state}
          knownOptions={knownOptions}
          onShowAll={() => setFiltersOpen(true)}
        />
      </TelephonyFilters>
      {state.error && (
        <Alert
          severity="error"
          className="shrink-0"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={state.refetch}
              disabled={busy || cooldown > 0}
            >
              {cooldown > 0 ? `Aguarde ${cooldown}s` : "Tentar novamente"}
            </Button>
          }
        >
          {state.error}
          {state.items.length > 0 && " Os dados exibidos são da última atualização bem-sucedida."}
        </Alert>
      )}
      {exportError && <Alert severity="error" onClose={() => setExportError(null)}>{exportError}</Alert>}
      {instance && admin && (canBatch || canReview || currentPending) && (
        <div className="ip-result-card flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1" role="group" aria-label="Ações em lote">
          {currentPending ? (
            <OperationalIconButton label="Consultar comprovante do lote" onClick={() => setBatchOpen(true)}><ClipboardCheck size={20} /></OperationalIconButton>
          ) : canBatch && !pendingBatch ? (
            <>
              <Tooltip title={pageExceedsLimit && !pageChecked ? `O limite é de ${maxItems} registros. Reduza a seleção para incluir esta página.` : "Selecionar todos da página"}>
                <span>
                  <FormControlLabel
                    label="Selecionar todos da página"
                    control={<Checkbox checked={pageChecked} indeterminate={selectedOnPage > 0 && !pageChecked}
                      disabled={!pageIds.length || busy || Boolean(state.error) || (!pageChecked && pageExceedsLimit)}
                      onChange={() => toggleSelection(pageIds)} />}
                  />
                </span>
              </Tooltip>
              <span role="status">{selectedIds.size}{maxItems === undefined ? "" : ` de ${maxItems}`} selecionados</span>
              {pageExceedsLimit && !pageChecked && (
                <span className="ip-muted text-sm" role="status">Limite de {maxItems} registros. Reduza a seleção para incluir esta página.</span>
              )}
              <OperationalIconButton
                label="Exportar seleção CSV"
                tooltip="Exportar seleção CSV — dados da seleção ou da última visualização"
                disabled={!selectedIds.size || busy || Boolean(state.error)}
                onClick={() => {
                  try {
                    if (!selection || selection.scope !== selectionScope) throw new Error("A seleção não está mais disponível.");
                    exportSelectedTelephonyCsv(selection.ids, selection.items, mode);
                    setExportError(null);
                  } catch (error) {
                    setExportError(error instanceof Error ? error.message : "Não foi possível exportar a seleção.");
                  }
                }}
              ><Download size={20} /></OperationalIconButton>
              {(!scheduled || canReschedule) && (
                <OperationalIconButton label={scheduled ? "Reagendar em lote" : "Agendar em lote"}
                  disabled={!selectedIds.size || busy || Boolean(state.error)}
                  onClick={() => openSchedule(scheduled ? { flow: "reschedule" } : undefined)}>
                  <CalendarDays size={20} />
                </OperationalIconButton>
              )}
              {canTemporary && (
                <OperationalIconButton label="Reagendar temporariamente" disabled={!selectedIds.size || busy || Boolean(state.error)}
                  onClick={() => openSchedule({ flow: "temporary" })}><CalendarClock size={20} /></OperationalIconButton>
              )}
              <OperationalIconButton label="Limpar seleção" disabled={!selectedIds.size} onClick={() => setSelection(undefined)}>
                <UiIcon name="clear" scale="toolbar" />
              </OperationalIconButton>
            </>
          ) : null}
          {canReview && !pendingBatch && <OperationalIconButton label="Revisão de validades" onClick={() => setReviewOpen(true)}><History size={20} /></OperationalIconButton>}
        </div>
      )}
      <div
        className="min-h-0 min-w-0 flex-1 lg:min-h-32 lg:overflow-y-auto"
        aria-label="Resultados da telefonia"
        aria-busy={busy}
      >
        {state.isLoading && state.items.length === 0 ? (
          <div role="status" aria-label="Carregando telefonia" className="space-y-2">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <Skeleton key={key} variant="rounded" height={64} />
            ))}
          </div>
        ) : state.items.length > 0 ? (
          <TelephonyResults
            items={state.items}
            searchText={state.appliedFilters.searchText}
            mode={mode}
            view={view}
            referenceMonth={state.appliedFilters.referenceMonth}
            onPreview={setPreviewCustomerId}
            onCorrectResult={setCorrectResultId}
            recordingHistoryIds={historyRecordings?.byHistoryId}
            onListen={openRecording}
            onReschedule={admin && canReschedule && !pendingBatch
              ? target => openSchedule({ flow: "reschedule", individual: target }) : undefined}
            selection={canBatch && !pendingBatch ? {
              ids: selectedIds, toggle: id => toggleSelection([id]), disabled: busy || Boolean(state.error),
              itemId: scheduled ? scheduleItemId : undefined, maxItems,
            } : undefined}
            onEditSchedule={(id) => {
              setSavedNotice(null);
              setEditScheduleId(id);
            }}
            onCreateSchedule={(customer) => {
              setSavedNotice(null);
              setScheduleCustomer(customer);
            }}
          />
        ) : !state.error ? (
          <MonitorEmptyState
            title={`Nenhum resultado em ${telephonyModes[mode].label.toLowerCase()}`}
            description="Ajuste os filtros aplicados ou atualize a lista."
            onRefresh={state.refetch}
            busy={busy || cooldown > 0}
          />
        ) : null}
      </div>
      <TelephonyPagination state={state} />
      {mode === "schedules" && queueHistoryOpen && canViewQueueHistory && instance && (
        <QueueConsultationsDialog instance={instance} onClose={() => setQueueHistoryOpen(false)} />
      )}
      {listeningTracks && user?.NIVEL === "ADMIN" && instance && token && (
        <Dialog open fullWidth maxWidth="xs" onClose={() => setListeningTracks(null)} aria-labelledby="monitor-recording-title">
          <DialogTitle id="monitor-recording-title">Gravação da ligação</DialogTitle>
          <DialogContent dividers>
            <HistoryRecordingPlayer session={{ instance, token }} recordings={listeningTracks} />
          </DialogContent>
          <DialogActions><Button onClick={() => setListeningTracks(null)}>Fechar</Button></DialogActions>
        </Dialog>
      )}
      {instance && canReview && reviewOpen && (
        <TemporaryScheduleReview instance={instance} onClose={() => setReviewOpen(false)}
          onResolve={id => { setReviewOpen(false); openSchedule({ flow: "review", id }); }} />
      )}
      {instance && admin && batchOpen && (canBatch || currentPending || (canReview && scheduleRequest?.flow === "review")) && (
        <ScheduleBatchDialog instance={instance} flow={batchFlow}
          individual={individual}
          ids={targetId === undefined ? [...selectedIds] : [targetId]}
          publicAvailable={batchOptions?.publicAvailable ?? false}
          pending={currentPending} onPending={savePending}
          onClose={() => {
            setBatchOpen(false);
            if (!currentPending) setScheduleRequest(undefined);
          }}
          onSaved={receipt => {
            savePending(null);
            setBatchReceipt(receipt);
            setRescheduled(batchFlow === "reschedule");
            setScheduleRequest(undefined);
            setBatchOpen(false);
            if (individual) removeFromBatch(individual.id);
            else setSelection(undefined);
            state.refetch();
          }} />
      )}
      {correctResultId !== null && <ResultCorrectionDialog scheduleId={correctResultId} onClose={() => setCorrectResultId(null)} onSaved={() => { setCorrectResultId(null); state.refetch(); }} />}
      {mode === "schedules" && editScheduleId !== null && (
        <ScheduleEditDialog
          key={editScheduleId}
          scheduleId={editScheduleId}
          onClose={() => setEditScheduleId(null)}
          onSaved={repurchaseRequestId => {
            setEditScheduleId(null);
            setSavedNotice(repurchaseRequestId
              ? `Solicitação #${repurchaseRequestId} enviada. O agendamento anterior permanece até a aprovação.`
              : "Agendamento atualizado.");
            state.refetch();
          }}
        />
      )}
      {mode === "unscheduled" && instance && scheduleCustomer && (
        <ScheduleCreateDialog
          key={scheduleCustomer.id}
          instance={instance}
          customer={scheduleCustomer}
          onClose={(refresh) => {
            setScheduleCustomer(null);
            if (refresh) {
              removeFromBatch(scheduleCustomer.id);
              state.refetch();
            }
          }}
          onSaved={() => {
            setScheduleCustomer(null);
            removeFromBatch(scheduleCustomer.id);
            setSavedNotice("Agendamento criado.");
            state.refetch();
          }}
        />
      )}
      {previewCustomerId !== null && (
        <OperationalPanel
          open
          title="Detalhes do cliente"
          description={`Cliente #${previewCustomerId} · Somente leitura`}
          width={720}
          onClose={() => setPreviewCustomerId(null)}
          footer={canOpenAssistant && Number.isSafeInteger(previewCustomerId) && previewCustomerId > 0 ? (
            <Button component={Link} href={supervisorAssistantHref(instance, { customerId: previewCustomerId })} prefetch={false}>
              Abrir no Assistente
            </Button>
          ) : undefined}
        >
          <CustomerCrmDetailModal
            customerId={previewCustomerId}
            canEdit={false}
            canEditRegistration={false}
            presentation="panel"
            onClose={() => setPreviewCustomerId(null)}
          />
        </OperationalPanel>
      )}
    </section>
  );
}

export default function TelephonyMonitor() {
  const { instance, user, token } = useAuthContext();
  return (
    <ScopedTelephonyMonitor
      key={JSON.stringify([instance, user?.CODIGO ?? null, Boolean(token)])}
    />
  );
}
