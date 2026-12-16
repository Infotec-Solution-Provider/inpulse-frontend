"use client";

import { useState } from "react";
import { Activity, Clock, X } from "lucide-react";
import { Tab, Tabs } from "@mui/material";
import { OperationalIconButton } from "@/lib/ui-system";
import ChannelMessageSummary from "./channel-health-summary";
import {
  dateLabel,
  duration,
  healthLabels,
  memberHealth,
  roleLabel,
  type Channel,
  type ChannelMember,
} from "./channel-sessions";
import { libraryLabels } from "./session-topology";

const states: Record<string, string> = {
  STARTING: "Iniciando",
  CONNECTING: "Conectando",
  RECONNECTING: "Reconectando",
  DISCONNECTED: "Desconectada",
  LOGGED_OUT: "Sessão encerrada",
  CONNECTED: "Conectada",
  ERROR: "Erro",
  QR_PENDING: "Aguardando QR",
};
const receiveLabels = { PASSED: "Aprovado", FAILED: "Falhou", SKIPPED: "Não executado" };

export default function SessionHealthDetail({
  channel,
  member,
  loading,
  error,
  now,
  onClose,
}: {
  channel: Channel;
  member?: ChannelMember;
  loading: boolean;
  error: string | null;
  now: number;
  onClose?: () => void;
}) {
  const [tab, setTab] = useState(0);
  const health = member?.health;
  const verdict = member && memberHealth(member);
  const check = health?.receiveCheck;
  const expired = check && Date.parse(check.expiresAt) < now;
  const views = ["Resumo", "Mensagens", "Histórico"];
  return (
    <section className="wa-detail" aria-label={member ? "Saúde da sessão" : "Dados do canal"}>
      <header>
        <div className="wa-detail-title">
          <p className="wa-overline">{member ? "Saúde da sessão" : "Dados do canal"}</p>
          {onClose && (
            <OperationalIconButton label="Fechar detalhes" onClick={onClose} tone="info">
              <X />
            </OperationalIconButton>
          )}
        </div>
        <h2>{member ? libraryLabels[member.library] + " · " + roleLabel(member) : channel.name}</h2>
        <p className="wa-muted">
          Canal {channel.name}
          {channel.phone && " · " + channel.phone}
        </p>
        {member && (
          <p className="wa-observed">
            <Clock size={14} />
            {health?.lastObservedAt
              ? "Última observação " + dateLabel(health.lastObservedAt)
              : "Sem observação registrada"}
          </p>
        )}
      </header>
      <Tabs aria-label="Diagnóstico" value={tab} onChange={(_, value: number) => setTab(value)}>
        {views.map((label, index) => (
          <Tab
            key={label}
            label={label}
            id={"wa-tab-" + index}
            aria-controls="wa-diagnostic-content"
          />
        ))}
      </Tabs>
      <div
        id="wa-diagnostic-content"
        role="tabpanel"
        aria-labelledby={"wa-tab-" + tab}
        className="wa-detail-body"
      >
        {error && (
          <p role="alert" className="wa-warning">
            {error}
          </p>
        )}
        {tab === 0 &&
          (member && verdict ? (
            <>
              <div className="wa-explanation" data-health={verdict.state}>
                <Activity size={18} />
                <div>
                  <strong>{healthLabels[verdict.state]}</strong>
                  <p>{verdict.reason}</p>
                </div>
              </div>
              <dl className="wa-metrics">
                <div>
                  <dt>Duração da conexão</dt>
                  <dd>
                    {member.enabled &&
                    member.available &&
                    member.connectionState === "CONNECTED" &&
                    health?.connectionState === "CONNECTED"
                      ? duration(health.connectedSince, now)
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>Quedas em 24h</dt>
                  <dd>{health?.disconnections24h ?? "—"}</dd>
                </div>
              </dl>
              <section className="wa-receive">
                <div>
                  <h3>Recebimento do teste nesta sessão</h3>
                  <strong
                    data-health={
                      expired
                        ? "ATTENTION"
                        : check?.status === "FAILED"
                          ? "UNSTABLE"
                          : check?.status === "PASSED"
                            ? "STABLE"
                            : "NO_DATA"
                    }
                    className="wa-badge"
                  >
                    {check ? receiveLabels[check.status] : "Sem teste"}
                  </strong>
                </div>
                {check && (
                  <p>
                    {expired ? "Teste vencido" : "Teste"} · {dateLabel(check.completedAt)}
                    {check.latencyMs != null &&
                      " · " + check.latencyMs.toLocaleString("pt-BR") + " ms"}
                  </p>
                )}
              </section>
            </>
          ) : (
            <p className="wa-muted">
              {loading ? "Carregando sessões…" : "Informações das sessões indisponíveis."}
            </p>
          ))}
        {tab === 1 && (
          <ChannelMessageSummary
            functionalHealth={channel.functionalHealth}
            messageHealth={channel.messageHealth}
          />
        )}
        {tab === 2 &&
          (health?.events?.length ? (
            <ol className="wa-history">
              {health.events.map((event, i) => (
                <li key={event.occurredAt + ":" + i}>
                  <strong>{states[event.state] || event.state}</strong>
                  <time>{dateLabel(event.occurredAt)}</time>
                  {event.reason && <p>{event.reason}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="wa-muted">
              {loading
                ? "Carregando histórico…"
                : health?.events && !error
                  ? "Nenhuma transição desta sessão nas últimas 24 horas."
                  : "Histórico da sessão indisponível."}
            </p>
          ))}
      </div>
    </section>
  );
}
