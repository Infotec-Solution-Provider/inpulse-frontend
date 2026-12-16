import { dateLabel as formatDate } from "./channel-sessions";
export interface ChannelFunctionalHealth {
  completedAt: string;
  expiresAt: string;
  latencyMs: number | null;
  dispatchStatus: "PASSED" | "FAILED" | "SKIPPED";
  officialReceiveStatus?: "PASSED" | "FAILED" | "SKIPPED";
  responseDispatchStatus?: "PASSED" | "FAILED" | "SKIPPED";
  receiveStatus: "PASSED" | "FAILED" | "SKIPPED";
}

export interface ChannelMessageHealth {
  windowMinutes: number;
  observedAt: string;
  dataStatus: "COMPLETE" | "LIMITED" | "UNAVAILABLE";
  sendFailed: number;
  sendTechnicalFailed: number;
  sendMessageFailed: number;
  sendUnclassifiedFailed: number;
  sendUnknown: number;
  sendDelayed: number;
  receiveFailed: number;
  receiveDelayed: number;
  oldestSendPendingAt: string | null;
  oldestReceivePendingAt: string | null;
}

const labels = { PASSED: "Aprovado", FAILED: "Falhou", SKIPPED: "Não executado" };

export default function ChannelMessageSummary({
  functionalHealth,
  messageHealth,
}: {
  functionalHealth?: ChannelFunctionalHealth | null;
  messageHealth?: ChannelMessageHealth | null;
}) {
  const partial = messageHealth?.dataStatus === "LIMITED";
  const counts =
    messageHealth &&
    ([
      ["Falhas técnicas de envio", messageHealth.sendTechnicalFailed],
      ["Falhas de mensagem ou destinatário", messageHealth.sendMessageFailed],
      ["Falhas de envio sem causa identificada", messageHealth.sendUnclassifiedFailed],
      ["Envios sem confirmação", messageHealth.sendUnknown],
      ["Envios atrasados", messageHealth.sendDelayed],
      ["Falhas no recebimento", messageHealth.receiveFailed],
      ["Recebidas aguardando processamento", messageHealth.receiveDelayed],
    ] as const);
  return (
    <section className="wa-messages">
      <h3>Mensagens do canal</h3>
      <p className="wa-muted">
        Contagens de todas as sessões nos últimos {messageHealth?.windowMinutes ?? 15} minutos.
      </p>
      {messageHealth && counts && messageHealth.dataStatus !== "UNAVAILABLE" ? (
        <>
          {partial && <p>Contagens parciais. Os valores indicam o mínimo observado.</p>}
          <dl>
            {counts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {partial ? "≥ " : ""}
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {messageHealth.oldestSendPendingAt && (
            <p>Envio pendente mais antigo · {formatDate(messageHealth.oldestSendPendingAt)}</p>
          )}
          {messageHealth.oldestReceivePendingAt && (
            <p>
              Recebimento pendente mais antigo · {formatDate(messageHealth.oldestReceivePendingAt)}
            </p>
          )}
        </>
      ) : (
        <p>Dados de mensagens indisponíveis.</p>
      )}
      <details>
        <summary>Teste funcional do grupo</summary>
        {functionalHealth ? (
          <>
            <p>Último teste · {formatDate(functionalHealth.completedAt)}</p>
            <dl>
              {(
                [
                  ["Envio do grupo", functionalHealth.dispatchStatus],
                  ["Recebimento no WABA de teste", functionalHealth.officialReceiveStatus],
                  ["Resposta do WABA de teste", functionalHealth.responseDispatchStatus],
                ] as const
              ).map(([name, status]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{status ? labels[status] : "Sem registro"}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p>Sem teste registrado.</p>
        )}
      </details>
    </section>
  );
}
