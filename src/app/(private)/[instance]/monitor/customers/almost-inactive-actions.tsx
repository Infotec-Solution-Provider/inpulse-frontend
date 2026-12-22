"use client";

import { Alert, Button, Checkbox } from "@mui/material";
import { CalendarClock, CalendarDays, Pencil } from "lucide-react";
import { useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { OperationalIconButton } from "@/lib/ui-system";
import { useWhatsappContext } from "../../whatsapp-context";
import ScheduleBatchDialog from "../telephony/components/schedule-batch-dialog";
import ScheduleCreateDialog from "../telephony/components/schedule-create-dialog";
import ScheduleEditDialog from "../telephony/components/schedule-edit-dialog";
import useScheduleBatchOptions from "../telephony/use-schedule-batch-options";
import { storeBatch, storedBatch, type BatchConfirmation, type IndividualSchedule } from "../telephony/schedule-batch";
import type { AlmostInactiveCustomer as Customer, AlmostInactiveSchedule as Schedule } from "./almost-inactive-data";
import {
  canCreate, checkSelectedCustomers, outsideDeadline, removeProcessed, selectionLimit, toggleTarget,
  type Selection, type SelectionMode, type Target,
} from "./almost-inactive-selection";
import { formatCrmDate } from "./filter-values";

type Dialog =
  | { type: "create"; customer: Customer }
  | { type: "edit"; customer: Customer; scheduleId: number }
  | { type: "batch"; selection: Selection; individual?: IndividualSchedule };

interface Props {
  instance: string;
  resetKey: string;
  onUpdated: () => void;
}

function deadlineHint(at: string, target: Target) {
  const date = formatCrmDate(target.inactivityDate);
  return outsideDeadline(at, target.inactivityDate)
    ? <Alert severity="warning">O retorno será no dia da inatividade ({date}) ou depois. Escolha uma data anterior para entrar no prazo.</Alert>
    : <p className="ip-muted text-sm">Para entrar no prazo, agende antes de {date}.</p>;
}

function initialActions(scope: string) {
  return { scope, dialog: null as Dialog | null, selection: null as Selection | null, notice: "" };
}

export function useAlmostInactiveActions({ instance, resetKey, onUpdated }: Props) {
  const { user, token, instance: activeInstance } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  const allowed = loaded && instance === activeInstance && !!token && user?.NIVEL === "ADMIN" &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring);
  const options = useScheduleBatchOptions(instance, allowed ? user.CODIGO : null);
  const canBatch = allowed && !!options?.enabled;
  const canReschedule = canBatch && !!options?.rescheduleAvailable;

  // A receipt survives a filter change or reload, but is never offered to a different actor or sector.
  const key = allowed ? `almost-inactive:batch:${encodeURIComponent(instance)}:${user.CODIGO}:${user.SETOR}` : "";
  const [saved, setSaved] = useState(() => ({ key, value: key ? storedBatch(key) : null }));
  if (saved.key !== key) setSaved({ key, value: key ? storedBatch(key) : null });
  const pending = saved.key === key ? saved.value : null;
  function savePending(value: BatchConfirmation | null) {
    if (key) storeBatch(key, value);
    setSaved({ key, value });
  }

  const scope = JSON.stringify([key, resetKey]);
  const [actions, setActions] = useState(() => initialActions(scope));
  if (actions.scope !== scope) setActions(initialActions(scope));
  const { dialog, selection, notice } = actions;
  const selectingCustomers = selection?.mode === "customers" && canBatch && !pending;
  const selectingSchedules = selection?.mode === "schedules" && canReschedule && !pending;
  const open = (dialog: Dialog) => setActions({ ...actions, dialog, notice: "" });
  const close = () => setActions({ ...actions, dialog: null });
  const finish = (mode: SelectionMode, ids: number[], message: string) => {
    setActions({ ...actions, dialog: null, notice: message, selection: removeProcessed(selection, mode, ids) });
    onUpdated();
  };
  function changeMode(mode: SelectionMode) {
    setActions({ ...initialActions(scope), selection: mode === selection?.mode ? null : { mode, targets: new Map() } });
  }

  function checkbox(id: number, customer: Customer, label: string) {
    if (!selection) return null;
    const checked = selection.targets.has(id);
    return (
      <Checkbox size="small" checked={checked} slotProps={{ input: { "aria-label": label } }}
        disabled={!checked && selection.targets.size >= selectionLimit(selection.mode)}
        onChange={() => setActions({ ...actions, selection: toggleTarget(selection, id, customer), notice: "" })} />
    );
  }

  function customerCheckbox(customer: Customer) {
    return selectingCustomers && canCreate(customer)
      ? checkbox(customer.customerId, customer, `Selecionar cliente ${customer.customerName} #${customer.customerId}`)
      : null;
  }
  function scheduleCheckbox(customer: Customer, schedule: Schedule) {
    return selectingSchedules
      ? checkbox(schedule.scheduleId, customer, `Selecionar ligação ${schedule.scheduleId} de ${customer.customerName}`)
      : null;
  }
  function customerActions(customer: Customer) {
    if (!allowed || !canCreate(customer)) return null;
    if (pending && "customerIds" in pending && pending.customerIds.includes(customer.customerId)) return null;
    return (
      <OperationalIconButton size="small" label={`Agendar ligação para ${customer.customerName} #${customer.customerId}`}
        tooltip="Agendar ligação" onClick={() => open({ type: "create", customer })}>
        <CalendarDays size={17} aria-hidden />
      </OperationalIconButton>
    );
  }
  function scheduleActions(customer: Customer, schedule: Schedule) {
    if (!allowed) return null;
    const { scheduleId } = schedule;
    if (pending && "scheduleIds" in pending && pending.scheduleIds.includes(scheduleId)) return null;
    const name = customer.customerName || `Cliente #${customer.customerId}`;
    return (
      <div className="inline-flex items-center">
        {canReschedule && !pending && (
          <OperationalIconButton size="small" label={`Reagendar ligação ${scheduleId} de ${name}`}
            tooltip="Reagendar e escolher prioridade" onClick={() => open({
              type: "batch",
              selection: { mode: "schedules", targets: new Map([[scheduleId, customer]]) },
              individual: { id: scheduleId, customer: name, at: schedule.scheduledAt,
                operator: schedule.operatorName || (schedule.operatorId === 0 ? "Agenda pública" : null) },
            })}>
            <CalendarClock size={17} aria-hidden />
          </OperationalIconButton>
        )}
        <OperationalIconButton size="small" label={`Editar agendamento ${scheduleId} de ${name}`}
          tooltip="Editar data, hora ou operador" onClick={() => open({ type: "edit", customer, scheduleId })}>
          <Pencil size={16} aria-hidden />
        </OperationalIconButton>
      </div>
    );
  }

  const toolbar = allowed && (canBatch || pending || notice) ? (
    <div className="ip-actions flex flex-wrap items-center gap-2">
      {notice && <Alert severity="success" onClose={() => setActions({ ...actions, notice: "" })}>{notice}</Alert>}
      {pending ? (
        <Button size="small" variant="outlined" onClick={() => open({ type: "batch", selection: {
          mode: "scheduleIds" in pending ? "schedules" : "customers", targets: new Map(),
        } })}>Consultar lote pendente</Button>
      ) : canBatch && (
        <>
          <Button size="small" variant={selectingCustomers ? "contained" : "outlined"}
            aria-pressed={selectingCustomers} onClick={() => changeMode("customers")}>Agendar em lote</Button>
          {canReschedule && <Button size="small" variant={selectingSchedules ? "contained" : "outlined"}
            aria-pressed={selectingSchedules} onClick={() => changeMode("schedules")}>Reagendar em lote</Button>}
          {selection && (
            <>
              <span role="status" className="ip-muted text-sm">
                {selection.targets.size
                  ? `${selection.targets.size} de ${selectionLimit(selection.mode)} selecionados`
                  : selectingCustomers ? "Marque clientes ativos sem agendamento." : "Expanda os clientes e marque as fichas."}
              </span>
              <Button size="small" variant="outlined" disabled={!selection.targets.size}
                onClick={() => open({ type: "batch", selection })}>Preparar lote</Button>
              <Button size="small" onClick={() => setActions(initialActions(scope))}>Cancelar seleção</Button>
            </>
          )}
        </>
      )}
    </div>
  ) : null;

  function renderDialog() {
    if (!allowed || !dialog) return null;
    if (dialog.type === "create") {
      const { customer } = dialog;
      return <ScheduleCreateDialog instance={instance} customer={{ id: customer.customerId, name: customer.customerName }}
        renderDateHint={at => deadlineHint(at, customer)} onClose={refresh => {
          if (refresh) finish("customers", [customer.customerId], "");
          else close();
        }}
        onSaved={() => finish("customers", [customer.customerId], "Agendamento criado.")} />;
    }
    if (dialog.type === "edit") {
      const { customer, scheduleId } = dialog;
      return <ScheduleEditDialog scheduleId={scheduleId} expectedCustomerId={customer.customerId}
        renderDateHint={at => (
          <>
            {deadlineHint(at, customer)}
            <p className="ip-muted mt-1 text-sm">Se a ficha for temporária, a edição encerra a devolução automática.
              Trocar o operador também encerra uma eventual cobertura por afastamento.</p>
          </>
        )}
        onClose={() => { close(); onUpdated(); }}
        onSaved={() => finish("schedules", [scheduleId], "Agendamento atualizado.")} />;
    }
    const batch = dialog.selection;
    const reschedule = batch.mode === "schedules";
    const individual = dialog.individual;
    if (!pending && !(reschedule ? canReschedule : canBatch)) return null;
    return <ScheduleBatchDialog instance={instance} flow={reschedule ? "reschedule" : undefined}
      individual={individual} initialCivilTime={individual?.at ?? undefined}
      ids={[...batch.targets.keys()]} publicAvailable={!!options?.publicAvailable}
      pending={pending} onPending={savePending} requireReceiptCheck
      validatePreview={preview => checkSelectedCustomers(batch, preview)}
      renderDateHint={at => {
        const targets = [...batch.targets.values()];
        const late = new Set(targets.filter(t => outsideDeadline(at, t.inactivityDate)).map(t => t.customerId));
        return <>
          {targets.length === 1 ? deadlineHint(at, targets[0]) : late.size > 0 && (
            <Alert severity="warning">O horário fica no dia da inatividade ou depois para {late.size} {late.size === 1 ? "cliente" : "clientes"}.</Alert>
          )}
          {reschedule && <p className="ip-muted mt-1 text-sm">Trocar o operador encerra uma eventual cobertura por afastamento.
            Escolher uma prioridade redefine a ordem na fila.</p>}
        </>;
      }}
      renderItemHint={(row, at) => {
        const target = batch.targets.get((reschedule ? row.scheduleId : row.customerId) ?? -1);
        return <>
          {row.scheduleId && <div className="ip-muted">Ficha #{row.scheduleId}</div>}
          {target && outsideDeadline(at, target.inactivityDate) && <div>Fora do prazo · Inatividade em {formatCrmDate(target.inactivityDate)}</div>}
        </>;
      }}
      onClose={close}
      onSaved={receipt => {
        savePending(null);
        const ids = receipt.items.map(item => reschedule ? item.scheduleId : item.customerId);
        const message = reschedule
          ? ids.length === 1 ? "Ligação reagendada." : `${ids.length} ligações reagendadas.`
          : ids.length === 1 ? "Agendamento criado." : `${ids.length} agendamentos criados.`;
        finish(batch.mode, ids, message);
      }} />;
  }

  return { toolbar, dialogs: renderDialog(), customerCheckbox, scheduleCheckbox, customerActions,
    scheduleActions, selectingCustomers, selectingSchedules };
}
