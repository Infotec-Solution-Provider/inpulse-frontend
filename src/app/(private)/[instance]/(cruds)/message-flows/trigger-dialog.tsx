import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
} from "@mui/material";
import type {
  BotTrigger,
  BotTriggers,
  CatalogBot,
  StudioApi,
  TriggerScenario,
} from "@/lib/services/message-flow-studio.service";
import { Field } from "./step-form";
import { errorMessage, errorResponse } from "./validation-message";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";

const events: Record<BotTrigger["type"], { title: string; description: string }> = {
  keyword: {
    title: "Palavra-chave",
    description:
      "Na primeira mensagem ou em conversa disponível, quando o cliente enviar uma das mensagens configuradas.",
  },
  manual: {
    title: "Início manual",
    description: "Mostrar a ação Iniciar bot em conversas elegíveis para pessoas autorizadas.",
  },
  transfer: {
    title: "Transferência",
    description: "Ao receber neste setor uma transferência sem operador, IA ou bot responsável.",
  },
  closed: {
    title: "Encerramento",
    description:
      "Após encerrar, abrir acompanhamento no mesmo número se não houver outro atendimento. Em canais oficiais, o cliente precisa ter enviado mensagem nas últimas 24 horas.",
  },
};
const kinds = Object.keys(events) as BotTrigger["type"][];
export const botLabel = (bot: CatalogBot) =>
  bot.name + " · " + bot.channelName + " · v" + bot.version;

export default function TriggerDialog({
  initial,
  sectorName,
  api,
  onSaved,
  onClose,
}: {
  initial: BotTriggers;
  sectorName: string;
  api: StudioApi;
  onSaved: (data: BotTriggers) => void;
  onClose: () => void;
}) {
  const [base, setBase] = useState(initial);
  const [rules, setRules] = useState(initial.rules);
  const [botId, selectBot] = useState<number | null>(
    initial.bots[0]?.botId ?? initial.rules[0]?.botId ?? null,
  );
  const [event, setEvent] = useState<TriggerScenario["type"]>("keyword");
  const [sample, setSample] = useState("");
  const [outcome, setOutcome] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const dirty = JSON.stringify(rules) !== JSON.stringify(base.rules);
  useCrmLeaveGuard(dirty, busy);
  useEffect(() => () => controller.current?.abort(), []);
  const bot = base.bots.find((b) => b.botId === botId);
  const options = [
    ...base.bots.map((b) => ({ id: b.botId, name: botLabel(b) })),
    ...Array.from(new Set(base.rules.map((r) => r.botId)))
      .filter((id) => !base.bots.some((b) => b.botId === id))
      .map((id) => ({ id, name: "Bot #" + id + " · indisponível" })),
  ];
  const keywordRule = rules.find((r) => r.botId === botId && r.type === "keyword");
  const cleanRules: BotTrigger[] = rules.map((r) =>
    r.type === "keyword" ? { ...r, keywords: r.keywords.map((s) => s.trim()).filter(Boolean) } : r,
  );
  const emptyKeywords = cleanRules.some((r) => r.type === "keyword" && r.keywords.length === 0);
  function update(type: BotTrigger["type"], enabled: boolean, keywords: string[] = []) {
    if (botId == null) return;
    setOutcome("");
    setError("");
    setRules((previous) => {
      const rest = previous.filter((r) => r.botId !== botId || r.type !== type);
      if (!enabled) return rest;
      return [...rest, type === "keyword" ? { botId, type, keywords } : { botId, type }];
    });
  }
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setError("");
    setOutcome("");
    try {
      await work(ctl.signal);
    } catch (e) {
      if (!ctl.signal.aborted) {
        setConflict(errorResponse(e)?.status === 409);
        setError(errorMessage(e));
      }
    } finally {
      if (!ctl.signal.aborted) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  function close() {
    if (!busy && (!dirty || window.confirm("Descartar as alterações nos gatilhos?"))) onClose();
  }
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close} aria-labelledby="fs-triggers-title">
      <DialogTitle id="fs-triggers-title">Gatilhos de bot · {sectorName}</DialogTitle>
      <DialogContent dividers>
        <fieldset className="fs-editor-body" disabled={busy}>
          <Field label="Bot e canal">
            <select
              value={botId ?? ""}
              onChange={(e) => {
                selectBot(Number(e.target.value));
                setOutcome("");
              }}
            >
              {!options.length && <option value="">Nenhum bot disponível</option>}
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          {botId == null ? (
            <Alert severity="info">
              Publique um bot para um canal que receba atendimentos deste setor.
            </Alert>
          ) : (
            <>
              {!bot && (
                <Alert severity="warning">
                  Este bot está indisponível. Você pode remover seus gatilhos.
                </Alert>
              )}
              <div className="fs-trigger-options">
                {kinds.map((type) => {
                  const enabled = rules.some((r) => r.botId === botId && r.type === type);
                  const other =
                    bot &&
                    (type === "transfer" || type === "closed") &&
                    base.bots.find(
                      (b) =>
                        b.channelId === bot.channelId &&
                        b.botId !== botId &&
                        rules.some((r) => r.botId === b.botId && r.type === type),
                    );
                  return (
                    <div key={type} className="fs-trigger-option">
                      <label>
                        <input
                          type="checkbox"
                          checked={enabled}
                          disabled={!enabled && (!bot || !!other)}
                          onChange={(e) => update(type, e.target.checked)}
                        />
                        <span>
                          <strong>{events[type].title}</strong>
                          <small>
                            {other
                              ? "Este gatilho já está atribuído a " +
                                other.name +
                                " neste canal. Desative-o nesse bot para trocar o destino."
                              : events[type].description}
                          </small>
                        </span>
                      </label>
                      {type === "keyword" && keywordRule?.type === "keyword" && (
                        <div className="fs-trigger-keywords">
                          <Field label="Mensagens que iniciam o bot (uma por linha)">
                            <textarea
                              rows={3}
                              value={keywordRule.keywords.join("\n")}
                              onChange={(e) => update("keyword", true, e.target.value.split("\n"))}
                            />
                          </Field>
                          <small>
                            A mensagem inteira deve corresponder. Maiúsculas, espaços repetidos e
                            acentos são equivalentes.
                          </small>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {bot && (
                <details className="fs-details fs-trigger-simulator">
                  <summary>Simular um gatilho</summary>
                  <div className="fs-controls">
                    <p>
                      Teste as opções deste formulário no canal {bot.channelName}, sem enviar
                      mensagens.
                    </p>
                    <Field label="Evento para simular">
                      <select
                        value={event}
                        onChange={(e) => {
                          setEvent(e.target.value as TriggerScenario["type"]);
                          setOutcome("");
                        }}
                      >
                        {kinds.map((k) => (
                          <option key={k} value={k}>
                            {events[k].title}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {event === "keyword" && (
                      <Field label="Mensagem de exemplo">
                        <input
                          value={sample}
                          onChange={(e) => {
                            setSample(e.target.value);
                            setOutcome("");
                          }}
                        />
                      </Field>
                    )}
                    <Button
                      variant="outlined"
                      disabled={emptyKeywords || (event === "keyword" && !sample.trim())}
                      onClick={() =>
                        void run(async (signal) => {
                          const result = await api.simulateBotTriggers(
                            cleanRules,
                            {
                              type: event,
                              channelId: bot.channelId,
                              ...(event === "manual" ? { botId: bot.botId } : {}),
                              ...(event === "keyword" ? { text: sample } : {}),
                            },
                            signal,
                          );
                          if (!signal.aborted)
                            setOutcome(
                              result.matched && result.bot
                                ? "Iniciaria " + botLabel(result.bot) + "."
                                : "Nenhum bot seria iniciado por este evento.",
                            );
                        })
                      }
                    >
                      Testar gatilho
                    </Button>
                    {outcome && (
                      <Alert severity="info" role="status">
                        {outcome}
                      </Alert>
                    )}
                  </div>
                </details>
              )}
            </>
          )}
          {emptyKeywords && (
            <Alert severity="warning">
              Informe pelo menos uma mensagem para cada gatilho de palavra-chave habilitado.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {conflict && (
            <Button
              onClick={() => {
                if (!window.confirm("Descartar suas alterações e carregar os gatilhos atuais?"))
                  return;
                void run(async (signal) => {
                  const data = await api.botTriggers(signal);
                  if (!signal.aborted) {
                    setBase(data);
                    setRules(data.rules);
                    selectBot(data.bots[0]?.botId ?? data.rules[0]?.botId ?? null);
                    setConflict(false);
                    onSaved(data);
                  }
                });
              }}
            >
              Carregar revisão atual
            </Button>
          )}
          {busy && <LinearProgress aria-label="Processando gatilhos" />}
        </fieldset>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={close}>
          Fechar
        </Button>
        <Button
          variant="contained"
          disabled={busy || !dirty || emptyKeywords || conflict}
          onClick={() =>
            void run(async (signal) => {
              const data = await api.saveBotTriggers(base.revision, cleanRules, signal);
              if (!signal.aborted) {
                onSaved(data);
                onClose();
              }
            })
          }
        >
          Salvar e aplicar gatilhos
        </Button>
      </DialogActions>
    </Dialog>
  );
}
