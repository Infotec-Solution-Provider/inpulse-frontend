"use client";

import { useAuthContext } from "@/app/auth-context";
import {
  loadAttendanceActions,
  type AttendanceAction,
  type AttendanceActionScope,
  type AttendanceActionType,
} from "@/lib/services/attendance-actions.service";
import { UiIcon } from "@/lib/ui-system/icons";
import { Button } from "@mui/material";
import { isAxiosError } from "axios";
import { ArrowRight, ArrowRightLeft, CircleCheck, Flag, History, MessageCircle, UserCheck, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import "./attendance-action-timeline.css";

const actionTypes: Record<AttendanceActionType, { label: string; icon: LucideIcon }> = {
  OPENED: { label: "Atendimento iniciado", icon: MessageCircle },
  ASSIGNED: { label: "Responsável atribuído", icon: UserCheck },
  TRANSFERRED: { label: "Atendimento transferido", icon: ArrowRightLeft },
  PRIORITY_CHANGED: { label: "Urgência alterada", icon: Flag },
  FINISHED: { label: "Atendimento finalizado", icon: CircleCheck },
};

const priorities: Record<string, string> = {
  LOW: "Baixa",
  NORMAL: "Normal",
  HIGH: "Alta",
  VERY_HIGH: "Muito alta",
  URGENCY: "Urgente",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const dayFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });

interface Props {
  chatId: number;
  scope: AttendanceActionScope;
  className?: string;
  refreshKey?: string;
}

type ActionFilter = AttendanceActionType | "";

function describePriority(priority: string | null | undefined) {
  return priority && (priorities[priority] ?? priority);
}

function describeAssignee(user: string | null | undefined, sector: string | null | undefined) {
  return [user, sector].filter(Boolean).join(" · ");
}

function describeActor(event: AttendanceAction) {
  if (event.actorName) return event.actorName;
  switch (event.source) {
    case "client": return "Cliente";
    case "system": return "Sistema";
    case "ai-agent": return "Agente virtual";
    default: return null;
  }
}

function ActionCard({ event, when, day }: { event: AttendanceAction; when: Date | null; day: string | null }) {
  const { label, icon } = actionTypes[event.type] ?? { label: "Ação registrada", icon: History };
  const actor = describeActor(event);
  const from = describeAssignee(event.fromUserName, event.fromSectorName);
  const to = describeAssignee(event.toUserName, event.toSectorName);
  const previousPriority = describePriority(event.previousPriority);
  const priority = describePriority(event.priority);
  const isTransfer = event.type === "TRANSFERRED";

  return (
    <li>
      {day && <h3 className="ip-attendance-action-day">{day}</h3>}
      <div className="ip-attendance-action" data-action={event.type}>
        <div className="ip-attendance-action-heading">
          <span className="ip-attendance-action-icon"><UiIcon icon={icon} scale="metadata" /></span>
          <strong>{label}</strong>
          {when && <time dateTime={event.occurredAt} aria-label={dateTime.format(when)}>{timeFormat.format(when)}</time>}
        </div>
        <dl className="ip-attendance-action-meta">
          <div>
            <dt className={actor ? undefined : "sr-only"}>{actor ? "Por" : "Autor"}</dt>
            <dd>{actor ?? "Autor não identificado"}</dd>
          </div>
          {!isTransfer && from && <div><dt>Origem</dt><dd>{from}</dd></div>}
          {!isTransfer && to && (
            <div><dt>{event.type === "ASSIGNED" ? "Responsável" : "Destino"}</dt><dd>{to}</dd></div>
          )}
          {priority && (
            <div><dt>Urgência</dt><dd>{previousPriority ? `${previousPriority} → ${priority}` : priority}</dd></div>
          )}
          {event.result && <div><dt>Resultado</dt><dd>{event.result}</dd></div>}
          {!isTransfer && event.reason && <div><dt>Motivo</dt><dd>{event.reason}</dd></div>}
        </dl>
        {isTransfer && (from || to) && (
          <dl className="ip-attendance-action-route">
            {from && (
              <div>
                <dt>Origem</dt>
                <dd>
                  {event.fromUserName && <b>{event.fromUserName}</b>}
                  {event.fromSectorName && <span>{event.fromSectorName}</span>}
                </dd>
              </div>
            )}
            {to && (
              <div>
                <dt>
                  {from && <UiIcon icon={ArrowRight} scale="metadata" className="ip-attendance-action-route-arrow" />}
                  Destino
                </dt>
                <dd>
                  {event.toUserName && <b>{event.toUserName}</b>}
                  {event.toSectorName && <span>{event.toSectorName}</span>}
                </dd>
              </div>
            )}
          </dl>
        )}
        {isTransfer && event.reason && (
          <details className="ip-attendance-transfer-details">
            <summary>Ver motivo</summary>
            <p>{event.reason}</p>
          </details>
        )}
        {event.legacyText && <p className="ip-attendance-action-legacy">{event.legacyText}</p>}
      </div>
    </li>
  );
}

interface TimelineState {
  events: AttendanceAction[];
  nextCursor: string | null;
  loading: boolean;
  error: boolean;
}

function ActionList({ chatId, scope, type }: Pick<Props, "chatId" | "scope"> & { type: ActionFilter }) {
  const request = useRef<AbortController | null>(null);
  const [state, setState] = useState<TimelineState>({ events: [], nextCursor: null, loading: true, error: false });

  const load = useCallback(async (cursor: string | null) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState((previous) => ({ ...previous, loading: true, error: false }));
    try {
      let pageCursor = cursor;
      const page = await loadAttendanceActions(scope, chatId, type, cursor, controller.signal).catch((error: unknown) => {
        const cause = error instanceof Error && error.cause ? error.cause : error;
        if (!cursor || controller.signal.aborted || !isAxiosError(cause) || cause.response?.status !== 400) throw error;
        pageCursor = null;
        return loadAttendanceActions(scope, chatId, type, null, controller.signal);
      });
      if (controller.signal.aborted) return;
      setState((previous) => {
        const events = pageCursor ? [...previous.events, ...page.events] : page.events;
        return {
          events: [...new Map(events.map((event) => [event.id, event])).values()],
          nextCursor: page.nextCursor === pageCursor ? null : page.nextCursor,
          loading: false,
          error: false,
        };
      });
    } catch {
      if (!controller.signal.aborted) {
        setState((previous) => ({ ...previous, loading: false, error: true }));
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [chatId, scope, type]);

  useEffect(() => {
    void load(null);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  const datedEvents = state.events.map((event) => {
    const when = new Date(event.occurredAt);
    return Number.isFinite(when.getTime())
      ? { event, when, day: dayFormat.format(when) }
      : { event, when: null, day: null };
  });

  return (
    <div className="ip-attendance-action-results">
      {datedEvents.length > 0 && (
        <ol aria-label="Linha do tempo de ações">
          {datedEvents.map(({ event, when, day }, index) => (
            <ActionCard key={event.id} event={event} when={when} day={day !== datedEvents[index - 1]?.day ? day : null} />
          ))}
        </ol>
      )}
      {state.loading && <p role="status">Carregando ações…</p>}
      {state.error && <p role="alert">Não foi possível carregar o histórico de ações.</p>}
      {!state.loading && !state.error && state.events.length === 0 && (
        <p role="status">{type ? "Nenhuma ação deste tipo neste atendimento." : "Nenhuma ação registrada neste atendimento."}</p>
      )}
      {state.error && (
        <Button size="small" variant="outlined" onClick={() => void load(state.nextCursor)}>Tentar novamente</Button>
      )}
      {!state.error && state.nextCursor != null && (
        <Button size="small" variant="outlined" disabled={state.loading} onClick={() => void load(state.nextCursor)}>
          Carregar ações mais recentes
        </Button>
      )}
    </div>
  );
}

export function AttendanceActionTimeline({ chatId, scope, className, refreshKey }: Props) {
  const { instance, token, user, impersonating } = useAuthContext();
  const [type, setType] = useState<ActionFilter>("");
  const filterId = useId();
  const requestScope = JSON.stringify([
    instance, user?.CODIGO, user?.NIVEL, user?.SETOR, user?.ATIVO, impersonating, scope, chatId, type, refreshKey,
  ]);

  return (
    <section className={["ip-attendance-action-timeline", className].filter(Boolean).join(" ")} aria-label="Histórico de ações">
      <div className="ip-attendance-action-filter">
        <label htmlFor={filterId}>Tipo de ação</label>
        <select id={filterId} value={type} onChange={(event) => setType(event.target.value as ActionFilter)}>
          <option value="">Todas as ações</option>
          {Object.entries(actionTypes).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {token && instance && (
        <ActionList key={requestScope} chatId={chatId} scope={scope} type={type} />
      )}
    </section>
  );
}
