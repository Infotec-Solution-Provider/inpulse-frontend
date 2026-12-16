import { useState } from "react";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import type {
  Detail,
  Draft,
  Issue,
  SimEvent,
  TriageApi,
  Turn,
} from "@/lib/services/triage.service";
import s from "./triage.module.css";

function initialTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function Preview({
  api,
  detail,
  draft,
  issues,
}: {
  api: TriageApi;
  detail: Detail;
  draft: Draft;
  issues: (v: Issue[]) => void;
}) {
  const [clock, setClock] = useState(initialTime);
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function play(next: SimEvent[]) {
    setBusy(true);
    setError("");
    try {
      const date = new Date(clock);
      if (!Number.isFinite(date.valueOf())) throw new Error("Escolha uma data e hora válidas.");
      const data = await api.simulate(detail.channelId, draft.definition, next, date.toISOString());
      issues(data.issues);
      if (data.issues.length) {
        setTurns([]);
        setError("Corrija as etapas indicadas para testar.");
        return;
      }
      setEvents(next);
      setTurns(data.turns);
      setReply("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const last = turns.at(-1);
  return (
    <section className={s.fields}>
      <h3>Testar conversa</h3>
      <label>
        Data e hora do teste ({Intl.DateTimeFormat().resolvedOptions().timeZone})
        <input
          type="datetime-local"
          value={clock}
          disabled={busy}
          onChange={(e) => {
            setClock(e.target.value);
            setTurns([]);
            setEvents([]);
          }}
        />
      </label>
      <button onClick={() => play([])} disabled={busy}>
        {turns.length ? "Reiniciar teste" : "Iniciar teste"}
      </button>
      {error && <p role="alert">{error}</p>}
      {turns.length > 0 && (
        <>
          <div className={s.transcript} role="log" aria-label="Conversa simulada">
            {turns.map((t, i) => {
              const event = events[i - 1];
              return (
                <div key={i}>
                  {event && (
                    <div className={s.client}>
                      {event.type === "reply" ? (
                        <WhatsAppMessageText text={event.text} />
                      ) : (
                        "Tempo de espera esgotado"
                      )}
                    </div>
                  )}
                  {t.messages.map((m, j) => (
                    <div key={j} className={s.bot}>
                      <WhatsAppMessageText text={m} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          {last && (last.handoff || last.aiHandoff) ? (
            <div className={s.summary}>
              <strong>
                Destino ·{" "}
                {last.aiHandoff
                  ? `Agente de IA · ${last.aiHandoff.agentName}`
                  : detail.sectors.find((x) => x.id === last.handoff?.sectorId)?.name ??
                    "Equipe de contingência"}
              </strong>
              <dl>
                {Object.entries(last.state.answers).map(([k, v]) => (
                  <div key={k}>
                    <dt>
                      {draft.definition.nodes.find((n) => (n.answerKey || n.id) === k)?.title ?? k}
                    </dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy && reply.trim()) void play([...events, { type: "reply", text: reply }]);
              }}
            >
              <label>
                Responder como cliente
                <input disabled={busy} value={reply} onChange={(e) => setReply(e.target.value)} />
              </label>
              <div className={s.actions}>
                <button disabled={busy || !reply.trim()}>Enviar resposta</button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => play([...events, { type: "timeout" }])}
                >
                  Simular silêncio
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
