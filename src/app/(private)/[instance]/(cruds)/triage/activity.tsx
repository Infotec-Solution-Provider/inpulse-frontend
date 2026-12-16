import { useCallback, useEffect, useState } from "react";
import type { Activity, TriageApi } from "@/lib/services/triage.service";
import s from "./triage.module.css";
const reasons: Record<string, string> = {
  requested: "Atendente solicitado",
  configured: "Destino do fluxo",
  timeout: "Inatividade",
  invalid: "Tentativas esgotadas",
};
export function ActivityPanel({ api, id }: { api: TriageApi; id: number }) {
  const [data, setData] = useState<Activity | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setData(await api.activity(id));
    setError("");
  }, [api, id]);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  async function take(chat: number) {
    setBusy(true);
    try {
      await api.takeover(id, chat);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.fields}>
      <div className={s.sectionTitle}>
        <h3>Atividade do canal</h3>
        <button onClick={() => load().catch((e) => setError(e.message))}>Atualizar</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <div className={s.summary}>
            <strong>Últimas 24 horas</strong>
            <p>
              {data.started} iniciadas · {data.handedOff} encaminhadas · {data.failed ?? 0} falhas
            </p>
            <p>
              Tempo médio até a transferência ·{" "}
              {data.averageSeconds === null
                ? "Sem encaminhamentos"
                : `${Math.round(data.averageSeconds)} s`}
            </p>
            {data.byReason.map((v) => (
              <p key={v.label}>
                {reasons[v.label] ?? v.label} · {v.count}
              </p>
            ))}
            {data.bySector.map((v) => (
              <p key={v.label}>
                {v.label} · {v.count}
              </p>
            ))}
          </div>
          <h3>Em triagem</h3>
          <p>{data.pendingIntervention} aguardando intervenção</p>
          <div className={s.list}>
            {data.chats.map((c) => (
              <div key={c.chatId}>
                <span>
                  Atendimento #{c.chatId} ·{" "}
                  {c.status === "waiting"
                    ? "Aguardando resposta"
                    : c.status === "handoff"
                      ? "Em transferência"
                      : "Verificar atendimento"}
                </span>
                <button disabled={busy} onClick={() => take(c.chatId)}>
                  Assumir atendimento
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
