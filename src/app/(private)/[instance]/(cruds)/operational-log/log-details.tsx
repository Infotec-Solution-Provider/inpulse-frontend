import { useCallback, useRef } from "react";
import { Button } from "@mui/material";
import { UiIcon, OperationalPanel } from "@/lib/ui-system";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import {
  eventOperator, eventSubject, fetchLogDetails, fieldLabel, formatLogDay, formatLogTime, sourceLabel,
  type LogEvent, type LogMode,
} from "./operational-log";
import { LogLoadError, LogLoadingState, OperationBadge } from "./log-timeline";
import { useLogPages } from "./use-log-pages";

function DetailValue({ label, value, side }: { label: string; value: string | null; side: "before" | "after" }) {
  const isEmpty = value === null || value === "";
  return (
    <dl className="ip-log-detail-value" data-side={side}>
      <dt>{label}</dt>
      <dd className={isEmpty ? "ip-log-empty-value" : undefined}>
        {value === null ? "Sem valor" : value === "" ? "Vazio" : value}
      </dd>
    </dl>
  );
}

export function LogDetailsPanel({ context, event, mode, onClose }: {
  context: CrmRequestContext;
  event: LogEvent;
  mode: LogMode;
  onClose: () => void;
}) {
  const request = useCallback(
    (signal: AbortSignal, cursor: number | null) => fetchLogDetails(context, event.CODIGOLOG, signal, cursor),
    [context, event.CODIGOLOG],
  );
  const { data, next, status, reload, loadMore } = useLogPages(request);
  const comparisonTitle = useRef<HTMLHeadingElement>(null);
  const subject = eventSubject(event, mode);
  const operator = eventOperator(event);
  const login = event.LOGIN?.trim();

  function updateValues(action: () => void) {
    // A página final ou um erro pode remover o botão que detém o foco.
    comparisonTitle.current?.focus({ preventScroll: true });
    action();
  }

  return (
    <OperationalPanel
      open
      title="Detalhes da alteração"
      description={"Evento #" + event.CODIGOLOG}
      closeLabel="Fechar detalhes da alteração"
      width={680}
      onClose={onClose}
    >
      <div className="ip-log-detail-panel">
        <div className="ip-log-detail-summary">
          <div className="ip-log-detail-identity">
            <OperationBadge operation={event.OPERACAO} />
            <h3>{subject}</h3>
            <p>{sourceLabel(event.TABELA)}</p>
          </div>
          <dl className="ip-log-detail-meta">
            <div>
              <dt>Data e hora</dt>
              <dd>
                <time dateTime={event.DATA_HORA.replace(" ", "T")}>
                  {formatLogDay(event.DATA_HORA)} às {formatLogTime(event.DATA_HORA)}
                </time>
              </dd>
            </div>
            <div>
              <dt>Operador</dt>
              <dd>{operator}{login && login !== operator && <small>{login}</small>}</dd>
            </div>
            {mode === "customer" && event.CLIENTE_CODIGO !== null && (
              <div><dt>Código do cliente</dt><dd>{event.CLIENTE_CODIGO}</dd></div>
            )}
            {event.CODIGO_PK !== null && event.TABELA !== "CLIENTES" && (
              <div><dt>Código do registro</dt><dd>{event.CODIGO_PK}</dd></div>
            )}
          </dl>
        </div>

        <section className="ip-log-comparison" aria-label="Campos alterados">
          <h3 ref={comparisonTitle} tabIndex={-1}>Campos alterados</h3>
          {status === "loading" && <LogLoadingState label="Carregando valores…" />}
          {status === "error" && <LogLoadError message="Não foi possível carregar os valores." retry={() => updateValues(reload)} />}
          {status === "ready" && data.length === 0 && <p className="ip-muted" role="status">Nenhum valor alterado registrado neste evento.</p>}
          {data.length > 0 && (
            <ul className="ip-log-detail-list">
              {data.map((detail) => (
                <li key={detail.CODIGO} className="ip-log-detail-item">
                  <h4 title={detail.CAMPO}>{fieldLabel(detail.CAMPO)}</h4>
                  <div className="ip-log-detail-grid">
                    <DetailValue label="Antes" value={detail.OLD_VALOR} side="before" />
                    <UiIcon name="transfer" scale="metadata" className="ip-log-detail-arrow" />
                    <DetailValue label="Depois" value={detail.NEW_VALOR} side="after" />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {status === "error-more" && <LogLoadError message="Não foi possível carregar mais valores." retry={() => updateValues(loadMore)} />}
          {next !== null && status !== "error-more" && (
            <Button variant="outlined" onClick={() => updateValues(loadMore)} disabled={status === "loading-more"}>
              {status === "loading-more" ? "Carregando valores…" : "Carregar mais valores"}
            </Button>
          )}
        </section>
      </div>
    </OperationalPanel>
  );
}
