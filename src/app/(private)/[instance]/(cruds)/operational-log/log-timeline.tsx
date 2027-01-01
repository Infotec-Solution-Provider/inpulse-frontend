import RecordLink from "@/lib/components/record-link";
import {
  Alert, Button, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
} from "@mui/material";
import { ChevronRight } from "lucide-react";
import { useId } from "react";
import { UiIcon, type UiIconName } from "@/lib/ui-system";
import {
  eventOperator, eventSubject, formatLogDay, formatLogTime, operationLabel, sourceLabel,
  type LogEvent, type LogMode, type LogOperation,
} from "./operational-log";

const operationIcons: Record<LogOperation, UiIconName> = { INSERT: "add", UPDATE: "edit", DELETE: "delete" };

export function OperationBadge({ operation }: { operation: string }) {
  const known = Object.hasOwn(operationIcons, operation) ? operation as LogOperation : null;
  return (
    <span className="ip-log-badge" data-operation={known ?? undefined}>
      <UiIcon name={known ? operationIcons[known] : "info"} scale="metadata" />
      {operationLabel(operation)}
    </span>
  );
}

function EventTime({ event }: { event: LogEvent }) {
  return (
    <time dateTime={event.DATA_HORA.replace(" ", "T")} className="ip-log-event-time">
      {formatLogTime(event.DATA_HORA)}
    </time>
  );
}

function DayLabel({ day }: { day: string }) {
  return (
    <time dateTime={day} className="ip-log-day-label">
      <UiIcon name="calendar" scale="metadata" />
      {formatLogDay(day)}
    </time>
  );
}

function groupEventsByDay(events: LogEvent[]) {
  const groups = new Map<string, LogEvent[]>();
  for (const event of events) {
    const day = event.DATA_HORA.slice(0, 10);
    const group = groups.get(day);
    if (group) group.push(event);
    else groups.set(day, [event]);
  }
  return Array.from(groups);
}

function EventOperation({ event }: { event: LogEvent }) {
  return (
    <span className="ip-log-cell-lines">
      <OperationBadge operation={event.OPERACAO} />
      <span>{sourceLabel(event.TABELA)}</span>
    </span>
  );
}

function EventSubject({ event, mode }: { event: LogEvent; mode: LogMode }) {
  const hasNamedCustomer = mode === "customer" && event.CLIENTE_NOME?.trim() && event.CLIENTE_CODIGO;
  return (
    <span className="ip-log-cell-lines">
      <strong><RecordLink readOnly reference={{ kind: "customer", id: mode === "customer" ? event.CLIENTE_CODIGO : null }}>{eventSubject(event, mode)}</RecordLink></strong>
      {hasNamedCustomer && <span>Código {event.CLIENTE_CODIGO}</span>}
    </span>
  );
}

function EventOperator({ event }: { event: LogEvent }) {
  const name = eventOperator(event);
  const login = event.LOGIN?.trim();
  return (
    <span className="ip-log-cell-lines">
      <strong><RecordLink reference={{ kind: "user", id: event.OPERADOR }}>{name}</RecordLink></strong>
      {login && login !== name && <span>{login}</span>}
    </span>
  );
}

function DetailsButton({ event, onSelect }: { event: LogEvent; onSelect: (event: LogEvent) => void }) {
  return (
    <Button
      size="small"
      onClick={() => onSelect(event)}
      aria-label={"Ver detalhes do evento #" + event.CODIGOLOG}
      endIcon={<UiIcon icon={ChevronRight} scale="metadata" />}
    >
      Ver detalhes
    </Button>
  );
}

export function LogTimeline({ events, mode, onSelect, showSubject = true }: {
  events: LogEvent[];
  mode: LogMode;
  onSelect: (event: LogEvent) => void;
  showSubject?: boolean;
}) {
  const mobileDayId = useId();
  const groups = groupEventsByDay(events);
  return (
    <>
      <TableContainer className="ip-crud-table ip-log-desktop-table">
        <Table size="small" aria-label="Histórico de alterações">
          <TableHead>
            <TableRow>
              <TableCell>Hora</TableCell>
              <TableCell>Alteração</TableCell>
              {showSubject && <TableCell>{mode === "customer" ? "Cliente" : "Registro"}</TableCell>}
              <TableCell>Operador</TableCell>
              <TableCell align="right">Detalhes</TableCell>
            </TableRow>
          </TableHead>
          {groups.map(([day, dayEvents]) => (
            <TableBody key={day}>
              <TableRow className="ip-log-day-row">
                <TableCell component="th" scope="rowgroup" colSpan={showSubject ? 5 : 4}><DayLabel day={day} /></TableCell>
              </TableRow>
              {dayEvents.map((event) => (
                <TableRow key={event.CODIGOLOG} hover>
                  <TableCell><EventTime event={event} /></TableCell>
                  <TableCell><EventOperation event={event} /></TableCell>
                  {showSubject && <TableCell><EventSubject event={event} mode={mode} /></TableCell>}
                  <TableCell><EventOperator event={event} /></TableCell>
                  <TableCell align="right"><DetailsButton event={event} onSelect={onSelect} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </TableContainer>
      <div className="ip-log-mobile-list" aria-label="Histórico de alterações">
        {groups.map(([day, dayEvents]) => (
          <section key={day} className="ip-log-mobile-day" aria-labelledby={mobileDayId + day}>
            <h3 id={mobileDayId + day}><DayLabel day={day} /></h3>
            <ul className="ip-crud-record-list">
              {dayEvents.map((event) => (
                <li key={event.CODIGOLOG} className="ip-crud-record ip-log-mobile-record">
                  <div className="ip-log-mobile-heading">
                    <EventOperation event={event} />
                    <EventTime event={event} />
                  </div>
                  {showSubject && <EventSubject event={event} mode={mode} />}
                  <div className="ip-log-mobile-footer">
                    <div className="ip-log-operator">
                      <UiIcon name="operator" scale="metadata" />
                      <EventOperator event={event} />
                    </div>
                    <DetailsButton event={event} onSelect={onSelect} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function LogLoadingState({ label }: { label: string }) {
  return (
    <div className="ip-log-loading" role="status">
      <span>{label}</span>
      {[1, 2, 3].map((row) => <Skeleton key={row} height={38} aria-hidden="true" />)}
    </div>
  );
}

export function LogLoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <Alert
      severity="error"
      action={<Button color="inherit" size="small" onClick={retry}>Tentar novamente</Button>}
    >
      {message}
    </Alert>
  );
}
