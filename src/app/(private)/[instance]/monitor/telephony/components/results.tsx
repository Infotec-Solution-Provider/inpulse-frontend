"use client";
import { monitorHighlight } from "../../(components)/monitor-highlight";
import RecordLink from "@/lib/components/record-link";

import { Checkbox, Tooltip } from "@mui/material";
import { CalendarClock, Headphones } from "lucide-react";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { MonitorSearchMatches } from "../../(components)/search-field-controls";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import type { TelephonyMonitorItem, TelephonyMonitorMode, TelephonyMonitorView } from "../types";
import type { IndividualSchedule } from "../schedule-batch";
import { displayDate, displayDuration, displayMonth, telephonyModes } from "./presentation";
import "./telephony-density.css";

interface TelephonyResultsProps {
  searchText: string;
  items: TelephonyMonitorItem[];
  mode: TelephonyMonitorMode;
  view: TelephonyMonitorView;
  referenceMonth: string;
  onPreview: (customerId: number) => void;
  onEditSchedule: (scheduleId: number) => void;
  onReschedule?: (schedule: IndividualSchedule) => void;
  onCreateSchedule: (customer: TelephonyMonitorItem["customer"]) => void;
  onCorrectResult: (scheduleId: number) => void;
  selection?: { maxItems?: number; itemId?: (item: TelephonyMonitorItem) => number | undefined; ids: ReadonlySet<number>; toggle: (id: number) => void; disabled: boolean };
  recordingHistoryIds?: ReadonlyMap<number, unknown>;
  onListen: (historyId: number) => void;
}

export function monitorCallHistoryId(item: TelephonyMonitorItem) {
  if (item.call?.source !== "historico_cli") return null;
  const match = /^history:([1-9]\d{0,9})$/.exec(item.call.id);
  return match ? Number(match[1]) : null;
}

function Activity({ item }: { item: TelephonyMonitorItem }) {
  return (
    <div className="ip-telephony-metadata space-y-0.5">
      <p className="tabular-nums">
        <strong className="font-medium">{item.metrics.monthCalls}</strong>{" "}
        {item.metrics.monthCalls === 1 ? "ligação" : "ligações"}
        <span className="ip-muted"> · </span>
        <strong className="font-medium">{item.metrics.monthContacts}</strong>{" "}
        {item.metrics.monthContacts === 1 ? "contato" : "contatos"}
      </p>
      {item.metrics.neverWorked && <p className="ip-muted">Nunca trabalhado</p>}
    </div>
  );
}

function EventInfo({ item, mode }: { item: TelephonyMonitorItem; mode: TelephonyMonitorMode }) {
  if (mode === "schedules") {
    const id = item.schedule?.operatorId;
    const name = item.schedule?.operatorName;
    const operator = [id != null ? `#${id}` : null, name].filter(Boolean).join(" · ") || "Sem operador";
    return (
      <div className="ip-telephony-event space-y-0.5">
        <p className="flex items-start gap-1.5 font-semibold tabular-nums">
          <UiIcon name="calendar" scale="metadata" className="ip-muted mt-0.5 shrink-0" />
          {displayDate(item.schedule?.at ?? null)}
        </p>
        <p
          className="ip-telephony-event-detail ip-telephony-metadata ip-muted"
          title={item.schedule?.campaignName || "Sem campanha"}
        >
          {item.schedule?.campaignName || "Sem campanha"}
        </p>
        <p
          className="ip-telephony-event-detail ip-telephony-metadata"
          title={`Operador da agenda: ${operator}`}
        >
          <span className="ip-muted">Operador da agenda: </span>
          {operator}
        </p>
      </div>
    );
  }
  if (mode === "calls")
    return (
      <div className="ip-telephony-event space-y-0.5">
        <p className="flex items-start gap-1.5 font-semibold tabular-nums">
          <UiIcon name="phone" scale="metadata" className="ip-muted mt-0.5 shrink-0" />
          {displayDate(item.call?.startedAt ?? item.call?.finishedAt ?? null)}
        </p>
        {!item.call?.startedAt && item.call?.finishedAt && (
          <p className="ip-muted ip-telephony-metadata">
            Data de finalização; início não informado.
          </p>
        )}
        <p className="ip-telephony-metadata">
          {item.call?.result || "Resultado não informado"}
          <span className="ip-muted"> · {displayDuration(item.call?.durationSeconds ?? null)}</span>
        </p>
        {item.call?.operatorName && (
          <p className="ip-telephony-metadata">
            <span className="ip-muted">Operador da ligação: </span>
            {item.call.operatorName}
          </p>
        )}
        {item.call?.phone && item.call.phone !== item.customer.phone && (
          <p className="ip-muted ip-telephony-metadata">Telefone utilizado: {item.call.phone}</p>
        )}
      </div>
    );
  return (
    <div className="ip-telephony-metadata space-y-1">
      <p>
        Último contato:{" "}
        <span className="tabular-nums">{displayDate(item.metrics.lastContactAt, false)}</span>
      </p>
      <p className="ip-muted">Última compra: {displayDate(item.metrics.lastPurchaseAt, false)}</p>
    </div>
  );
}

function CustomerInfo({ item, searchText }: { item: TelephonyMonitorItem; searchText: string }) {
  const highlight = monitorHighlight(searchText, item.searchMatches);
  const { customer } = item;
  const name = customer.name?.trim() || `Cliente #${customer.id}`;
  const tradeName = customer.tradeName?.trim();
  const distinctTradeName =
    tradeName && tradeName.toLocaleLowerCase("pt-BR") !== name.toLocaleLowerCase("pt-BR")
      ? tradeName
      : null;
  const location = [customer.city, customer.state].filter(Boolean).join(" · ");
  const identityContext = [distinctTradeName, location].filter(Boolean).join(" · ");
  const document = formatCpfCnpj(customer.document?.trim() || null);
  const phoneAndDocument = [customer.phone, document]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="ip-telephony-identity min-w-0 space-y-0.5">
      <p className="ip-telephony-customer-name font-semibold" title={name}>
        <RecordLink readOnly reference={{ kind: "customer", id: customer.id }}>{customer.name?.trim() ? highlight("legalName", name) : name}</RecordLink>
      </p>
      {identityContext && (
        <p
          className="ip-telephony-customer-context ip-telephony-metadata ip-muted"
          title={identityContext}
        >
          {distinctTradeName && highlight("tradeName", distinctTradeName)}
          {distinctTradeName && location && " · "}{location}
        </p>
      )}
      {item.searchMatches?.includes("customerCode") && (
        <p className="ip-muted text-xs">Código do cliente {highlight("customerCode", String(customer.id))}</p>
      )}
      <MonitorSearchMatches matches={item.searchMatches} />
      {phoneAndDocument && (
        <p
          className="ip-telephony-customer-context ip-telephony-metadata tabular-nums"
          title={phoneAndDocument}
        >
          {customer.phone && highlight("phone", customer.phone)}
          {customer.phone && document && " · "}{document && highlight("document", document)}
        </p>
      )}
    </div>
  );
}

export default function TelephonyResults({
  items,
  searchText,
  mode,
  view,
  referenceMonth,
  onPreview,
  onEditSchedule,
  onReschedule,
  onCreateSchedule,
  onCorrectResult,
  recordingHistoryIds,
  onListen,
  selection,
}: TelephonyResultsProps) {
  const select = (item: TelephonyMonitorItem) => {
    if (!selection) return null;
    const id = selection.itemId ? selection.itemId(item) : item.customer.id;
    if (id === undefined) return null;
    const customer = item.customer.name || item.customer.id;
    const label = selection.itemId ? `Selecionar ligação ${id} de ${customer}` : `Selecionar cliente ${customer}`;
    return (
      <Checkbox size="small"
        checked={selection.ids.has(id)}
        disabled={selection.disabled || (selection.maxItems !== undefined && selection.ids.size >= selection.maxItems && !selection.ids.has(id))}
        onChange={() => selection.toggle(id)}
        slotProps={{ input: { "aria-label": label } }} />
    );
  };
  const eventLabel =
    mode === "schedules" ? "Agendamento" : mode === "calls" ? "Ligação" : "Atividade recente";
  const actions = (item: TelephonyMonitorItem) => {
    const historyId = mode === "calls" ? monitorCallHistoryId(item) : null;
    const schedule = item.schedule;
    return (
    <div
      className="ip-telephony-actions flex shrink-0 items-center gap-0.5"
      role="group"
      aria-label={`Ações de ${item.customer.name || `cliente ${item.customer.id}`}`}
    >
      <OperationalIconButton
        size="small"
        label={`Ver cliente ${item.customer.name || item.customer.id}`}
        tooltip="Ver cliente"
        onClick={() => onPreview(item.customer.id)}
      >
        <UiIcon name="view" scale="row" />
      </OperationalIconButton>
      {mode === "unscheduled" && (
        <OperationalIconButton
          size="small"
          label={`Agendar ligação para ${item.customer.name || `cliente ${item.customer.id}`}`}
          tooltip="Agendar"
          onClick={() => onCreateSchedule(item.customer)}
        >
          <UiIcon name="calendar" scale="row" />
        </OperationalIconButton>
      )}
      {historyId && recordingHistoryIds?.has(historyId) && (
        <OperationalIconButton size="small" label="Escutar ligação" tooltip="Escutar ligação" onClick={() => onListen(historyId)}>
          <Headphones size={16} aria-hidden />
        </OperationalIconButton>
      )}
      {mode === "calls" && item.schedule?.concluded && item.call?.finishedAt && <OperationalIconButton label="Alterar resultado da ficha" tooltip="Alterar resultado da ficha" onClick={() => onCorrectResult(item.schedule!.id)}><UiIcon name="edit" scale="row" /></OperationalIconButton>}
      {mode === "schedules" && schedule && !schedule.concluded && onReschedule && (
        <OperationalIconButton
          size="small"
          label={`Reagendar ligação ${schedule.id} de ${item.customer.name || item.customer.id}`}
          tooltip="Reagendar"
          disabled={selection?.disabled}
          onClick={() => onReschedule({
            id: schedule.id, at: schedule.at, customer: item.customer.name || `Cliente #${item.customer.id}`,
            operator: schedule.operatorName || (schedule.operatorId === 0 ? "Agenda pública" : null),
          })}
        >
          <CalendarClock size={16} aria-hidden />
        </OperationalIconButton>
      )}
      {mode === "schedules" && schedule && (
        <OperationalIconButton
          size="small"
          onClick={() => onEditSchedule(schedule.id)}
          label={`Editar agendamento ${schedule.id} de ${item.customer.name || item.customer.id}`}
          tooltip="Editar agendamento"
        >
          <UiIcon name="edit" scale="row" />
        </OperationalIconButton>
      )}
    </div>
    );
  };
  return (
    <>
      {view === "compact" && (
        <div className="ip-results hidden lg:block" style={{ overflowX: "auto" }}>
          <table className="ip-table ip-telephony-table w-full text-left text-sm" data-reschedule={onReschedule ? "true" : undefined}>
            <caption className="sr-only">{telephonyModes[mode].description}</caption>
            <thead>
              <tr>
                {selection && <th scope="col" className="ip-telephony-selection-column"><span className="sr-only">Selecionar</span></th>}
                <th scope="col" className="ip-telephony-customer-column">Cliente</th>
                <th scope="col" className="ip-telephony-event-column">{eventLabel}</th>
                <th scope="col" className="ip-telephony-operator-column">Operador do cliente</th>
                <th scope="col" className="ip-telephony-activity-column">
                  <Tooltip
                    describeChild
                    title="Contatos telefônicos efetivos e registros de ligações no mês de referência."
                  >
                    <span tabIndex={0}>Atividade em {displayMonth(referenceMonth)}</span>
                  </Tooltip>
                </th>
                <th scope="col" className="ip-telephony-repurchase-column">Previsão de recompra</th>
                <th scope="col" className="ip-telephony-actions-column">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {selection && <td className="ip-telephony-selection-column">{select(item)}</td>}
                  <td className="ip-telephony-customer-cell">
                    <CustomerInfo item={item} searchText={searchText} />
                  </td>
                  <td className="ip-telephony-event-cell">
                    <EventInfo item={item} mode={mode} />
                  </td>
                  <td className="ip-telephony-metadata">
                    <RecordLink reference={{ kind: "user", id: item.customer.operatorId }}>{item.customer.operatorName || "Sem operador"}</RecordLink>
                  </td>
                  <td>
                    <Activity item={item} />
                  </td>
                  <td className="ip-telephony-metadata tabular-nums">
                    {displayDate(item.metrics.nextRepurchaseAt, false)}
                  </td>
                  <td>{actions(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul
        aria-label={telephonyModes[mode].label}
        className={
          view === "cards"
            ? "grid min-w-0 gap-3 xl:grid-cols-2 2xl:grid-cols-3"
            : "min-w-0 space-y-3 lg:hidden"
        }
      >
        {items.map((item) => (
          <li
            key={item.id}
            className="ip-result-card ip-telephony-card flex min-w-0 flex-col gap-3 p-3 text-sm"
          >
            <div className={onReschedule ? "grid grid-cols-[auto_1fr] items-start gap-2 sm:flex sm:justify-between" : "flex items-start justify-between gap-2"}>
              {select(item)}
              <CustomerInfo item={item} searchText={searchText} />
              {actions(item)}
            </div>
            <div>
              <p className="sr-only">{eventLabel}</p>
              <EventInfo item={item} mode={mode} />
            </div>
            <dl className="ip-telephony-metadata grid grid-cols-2 gap-3">
              <div>
                <dt className="ip-muted">Operador do cliente</dt>
                <dd className="mt-1 break-words"><RecordLink reference={{ kind: "user", id: item.customer.operatorId }}>{item.customer.operatorName || "Sem operador"}</RecordLink></dd>
              </div>
              <div>
                <dt className="ip-muted">Previsão de recompra</dt>
                <dd className="mt-1 tabular-nums">
                  {displayDate(item.metrics.nextRepurchaseAt, false)}
                </dd>
              </div>
            </dl>
            <div className="ip-telephony-metadata flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="ip-muted">Atividade em {displayMonth(referenceMonth)}</p>
              <Activity item={item} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
