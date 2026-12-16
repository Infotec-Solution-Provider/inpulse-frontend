import { useEffect, useRef, useState } from "react";
import { Alert, Button, LinearProgress } from "@mui/material";
import { Play, Search } from "lucide-react";
import type {
  Definition,
  NamedItem,
  Operator,
  HttpSample,
  JsonValue,
  Scenario,
  Simulation,
  StudioApi,
  StudioContact,
} from "@/lib/services/message-flow-studio.service";
import { Field } from "./step-form";
import FlowMap from "./flow-map";
import { errorMessage } from "./validation-message";
import { scenarioSummary } from "./scenario-summary";
import { isHttpQuery, isLegacyQuery, stepName, titles, typeTitle } from "./step-model";

interface Choice {
  id: string;
  label: string;
  definition: Definition;
}
function ContactPicker({
  api,
  chosen,
  onChange,
}: {
  api: StudioApi;
  chosen: StudioContact | null;
  onChange: (c: StudioContact | null) => void;
}) {
  const [term, setTerm] = useState(""),
    [hits, setHits] = useState<StudioContact[]>([]);
  const [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [searching, busy] = useState(false);
  const [error, setError] = useState(""),
    [reload, retry] = useState(0);
  useEffect(() => {
    setHits([]);
    setPages(1);
    setError("");
    busy(false);
    if (!term.trim() || chosen) return;
    const ctl = new AbortController();
    busy(true);
    const timer = window.setTimeout(() => {
      void api
        .contacts(term.trim(), page, ctl.signal)
        .then((data) => {
          if (!ctl.signal.aborted) {
            setHits(data.data);
            setPages(data.pagination.totalPages || 1);
          }
        })
        .catch(() => {
          if (!ctl.signal.aborted) setError("Falha na busca de contatos.");
        })
        .finally(() => {
          if (!ctl.signal.aborted) busy(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [api, chosen, page, reload, term]);
  if (chosen)
    return (
      <div className="fs-chosen">
        <div>
          <strong>{chosen.name || chosen.phone}</strong>
          <small>
            {chosen.phone} ·{" "}
            {chosen.customerId ? "Cliente #" + chosen.customerId : "Sem cliente vinculado"}
          </small>
        </div>
        <Button
          size="small"
          onClick={() => {
            onChange(null);
            setTerm("");
          }}
        >
          Trocar contato
        </Button>
      </div>
    );
  return (
    <div>
      <Field label="Buscar contato por nome ou telefone">
        <input
          type="search"
          value={term}
          onChange={(e) => {
            setPage(1);
            setTerm(e.target.value);
          }}
        />
      </Field>
      {searching && <LinearProgress aria-label="Buscando contatos" />}
      {error && (
        <Alert
          severity="error"
          action={<Button onClick={() => retry((r) => r + 1)}>Tentar novamente</Button>}
        >
          {error}
        </Alert>
      )}
      {!!hits.length && (
        <ul className="fs-contacts" aria-label="Resultados da busca">
          {hits.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onChange(c)}>
                <Search size={14} />
                <span>
                  <strong>{c.name || c.phone}</strong>
                  <small>
                    {c.phone} ·{" "}
                    {c.customerId ? "Cliente #" + c.customerId : "Sem cliente vinculado"}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {term.trim() && !searching && !error && !hits.length && (
        <p role="status">Nenhum contato encontrado.</p>
      )}
      {pages > 1 && (
        <div className="fs-actions">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Anterior
          </Button>
          <span>
            {page} de {pages}
          </span>
          <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Próxima
          </Button>
        </div>
      )}
    </div>
  );
}
function OverrideUsers({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: Operator[];
  value?: number[];
  onChange: (v: number[] | undefined) => void;
}) {
  return (
    <div>
      <label className="fs-check">
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked ? [] : undefined)}
        />
        {label}
      </label>
      {value && (
        <div className="fs-operator-list">
          {items.length ? (
            items.map((item) => (
              <label className="fs-check" key={item.id}>
                <input
                  type="checkbox"
                  checked={value.includes(item.id)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked ? [...value, item.id] : value.filter((id) => id !== item.id),
                    )
                  }
                />
                {item.name}
              </label>
            ))
          ) : (
            <small>Nenhum operador disponível no setor.</small>
          )}
        </div>
      )}
    </div>
  );
}
export default function Simulator({
  choices,
  api,
  users,
  channels,
  onClose,
}: {
  choices: Choice[];
  api: StudioApi;
  users: Operator[];
  channels: NamedItem[];
  onClose: () => void;
}) {
  const [choice, select] = useState(choices[0].id);
  const selected = choices.find((c) => c.id === choice) || choices[0];
  const [channelId, setChannelId] = useState<number | null>(null);
  const [entryType, setEntryType] = useState<"message" | "call">("message");
  const hasBot = selected.definition.steps.some(
    (s) => s.type === "START_BOT" && s.enabled !== false,
  );
  const [contact, setContact] = useState<StudioContact | null>(null),
    [body, setBody] = useState("");
  const [scenario, setScenario] = useState<Scenario>({}),
    [samples, setSamples] = useState<Record<string, string>>({});
  const httpSteps = selected.definition.steps.filter((step) => isHttpQuery(step) && step.enabled !== false);
  const [httpExamples, setHttpExamples] = useState<Record<number, { mode: "response" | "failure"; raw: string }>>({});
  const [result, setResult] = useState<(Simulation & { assumptions: string[] }) | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [traceSelection, setTraceSelection] = useState<number | null>(null);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => ctl.current?.abort();
  }, []);
  function clearResult() {
    ctl.current?.abort();
    setBusy(false);
    setResult(null);
    setTraceSelection(null);
    setError("");
  }
  function change<K extends keyof Scenario>(key: K, value: Scenario[K]) {
    clearResult();
    setScenario((current) => {
      const next = { ...current };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  }
  async function simulate() {
    if (!contact || busy) return;
    clearResult();
    const controller = new AbortController();
    ctl.current = controller;
    try {
      const querySamples: NonNullable<Scenario["querySamples"]> = {};
      for (const step of selected.definition.steps.filter(isLegacyQuery)) {
        const raw = samples[step.stepNumber]?.trim();
        if (!raw) continue;
        let rows: unknown;
        try {
          rows = JSON.parse(raw);
        } catch {
          rows = null;
        }
        if (
          !Array.isArray(rows) ||
          !rows.every((r) => r && typeof r === "object" && !Array.isArray(r))
        )
          throw new Error(
            "Informe uma lista de linhas JSON válida para a etapa " + step.stepNumber + ".",
          );
        querySamples[step.stepNumber] = rows;
      }
      const httpSamples: Record<string, HttpSample> = {};
      for (const step of httpSteps) {
        const sample = httpExamples[step.stepNumber];
        if (!sample) continue;
        if (sample.mode === "failure") {
          httpSamples[step.stepNumber] = { kind: "failure" };
          continue;
        }
        try {
          httpSamples[step.stepNumber] = { kind: "response", value: JSON.parse(sample.raw) as JsonValue };
        } catch {
          throw new Error("Informe uma resposta JSON válida para a etapa " + step.stepNumber + ".");
        }
      }
      if (scenario.customerStatus === "found" && !scenario.customerId && !contact.customerId)
        throw new Error("Informe o código do cliente para simular um vínculo neste contato.");
      setBusy(true);
      const applied = {
        ...scenario,
        ...(Object.keys(querySamples).length ? { querySamples } : {}),
        ...(Object.keys(httpSamples).length ? { httpSamples } : {}),
      };
      const outcome = await api.simulate(
        selected.definition.steps,
        {
          contactId: contact.id,
          ...(hasBot && channelId !== null ? { channelId } : {}),
          ...(entryType === "call" ? { entryType } : { messageBody: body }),
          scenario: applied,
        },
        controller.signal,
      );
      if (!controller.signal.aborted)
        setResult({
          ...outcome,
          assumptions: scenarioSummary(applied, contact, users, outcome.trace),
        });
    } catch (e) {
      if (!controller.signal.aborted) setError(errorMessage(e));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="fs-simulator" aria-label="Simulador">
      <div className="fs-section-title">
        <div>
          <h2>Simular distribuição</h2>
          <p>Teste um contato e acompanhe o caminho de uma mensagem ou ligação recebida.</p>
        </div>
        <Button onClick={onClose}>Voltar ao editor</Button>
      </div>
      <div className="fs-two-col">
        <div className="fs-panel fs-controls">
          <Field label="Versão para simular">
            <select
              value={selected.id}
              onChange={(e) => {
                clearResult();
                setSamples({});
                setHttpExamples({});
                select(e.target.value);
              }}
            >
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <ContactPicker
            api={api}
            chosen={contact}
            onChange={(c) => {
              clearResult();
              setContact(c);
            }}
          />
          {hasBot && (
            <Field label="Canal de entrada simulado">
              <select
                value={channelId ?? ""}
                onChange={(e) => {
                  clearResult();
                  setChannelId(e.target.value ? Number(e.target.value) : null);
                }}
              >
                <option value="">Sem canal identificado</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Tipo de entrada">
            <select
              value={entryType}
              onChange={(e) => {
                clearResult();
                setEntryType(e.target.value === "call" ? "call" : "message");
              }}
            >
              <option value="message">Mensagem</option>
              <option value="call">Ligação recebida</option>
            </select>
          </Field>
          {entryType === "message" && <Field label="Mensagem de entrada">
            <textarea
              value={body}
              rows={2}
              maxLength={8192}
              onChange={(e) => {
                clearResult();
                setBody(e.target.value);
              }}
            />
          </Field>}
          <details className="fs-details">
            <summary>Hipóteses do cenário</summary>
            <div className="fs-controls">
              <Field label="Restrição do contato">
                <select
                  value={scenario.isOnlyAdmin == null ? "" : String(scenario.isOnlyAdmin)}
                  onChange={(e) =>
                    change("isOnlyAdmin", e.target.value ? e.target.value === "true" : undefined)
                  }
                >
                  <option value="">Usar estado atual</option>
                  <option value="true">Somente supervisores</option>
                  <option value="false">Atendimento normal</option>
                </select>
              </Field>
              <Field label="Identificação do cliente">
                <select
                  value={scenario.customerStatus || ""}
                  onChange={(e) => {
                    const status = e.target.value as Scenario["customerStatus"];
                    change("customerStatus", status || undefined);
                    if (status !== "found") change("customerId", undefined);
                  }}
                >
                  <option value="">Usar estado atual</option>
                  <option value="found">Cliente encontrado</option>
                  <option value="not_found">Sem cliente</option>
                  <option value="ambiguous">Vínculo ambíguo</option>
                  <option value="unavailable">Consulta indisponível</option>
                </select>
              </Field>
              {scenario.customerStatus === "found" && (
                <Field label="Código do cliente simulado">
                  <input
                    type="number"
                    min="1"
                    value={scenario.customerId ?? ""}
                    placeholder={String(contact?.customerId || "")}
                    onChange={(e) =>
                      change("customerId", e.target.value ? Number(e.target.value) : undefined)
                    }
                  />
                </Field>
              )}
              <Field label="Fidelização">
                <select
                  value={scenario.loyaltyUserId === null ? "none" : (scenario.loyaltyUserId ?? "")}
                  onChange={(e) =>
                    change(
                      "loyaltyUserId",
                      e.target.value === "none"
                        ? null
                        : e.target.value
                          ? Number(e.target.value)
                          : undefined,
                    )
                  }
                >
                  <option value="">Usar estado atual</option>
                  <option value="none">Sem operador fidelizado</option>
                  <option value="0">Agenda pública</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Field>
              <OverrideUsers
                label="Definir operadores online"
                items={users}
                value={scenario.onlineUserIds}
                onChange={(v) => change("onlineUserIds", v)}
              />
              <OverrideUsers
                label="Definir operadores em pausa"
                items={users}
                value={scenario.pausedUserIds}
                onChange={(v) => change("pausedUserIds", v)}
              />
              <label className="fs-check">
                <input
                  type="checkbox"
                  checked={!!scenario.openChats}
                  onChange={(e) => change("openChats", e.target.checked ? {} : undefined)}
                />
                Definir quantidade de conversas por operador
              </label>
              {scenario.openChats &&
                users.map((u) => (
                  <Field key={u.id} label={"Conversas de " + u.name}>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={scenario.openChats?.[u.id] ?? ""}
                      placeholder="Atual"
                      onChange={(e) => {
                        const next = { ...scenario.openChats };
                        if (!e.target.value) delete next[u.id];
                        else next[u.id] = Number(e.target.value);
                        change("openChats", next);
                      }}
                    />
                  </Field>
                ))}
            </div>
          </details>
          {selected.definition.steps.some(isLegacyQuery) && (
            <details className="fs-details">
              <summary>Amostras de consultas SQL</summary>
              <p>
                Informe as linhas esperadas como objetos JSON. Uma lista vazia representa uma
                consulta sem resultados.
              </p>
              {selected.definition.steps.filter(isLegacyQuery).map((s) => (
                <Field key={s.stepNumber} label={"Amostra da etapa " + s.stepNumber}>
                  <textarea
                    rows={3}
                    placeholder={'[{"status":"encontrado"}]'}
                    value={samples[s.stepNumber] || ""}
                    onChange={(e) => {
                      clearResult();
                      setSamples({ ...samples, [s.stepNumber]: e.target.value });
                    }}
                  />
                </Field>
              ))}
            </details>
          )}
          {!!httpSteps.length && (
            <details className="fs-details">
              <summary>Respostas HTTP simuladas</summary>
              <p>Informe uma resposta JSON fictícia ou simule uma falha para testar a contingência.</p>
              {httpSteps.map((step) => {
                const sample = httpExamples[step.stepNumber];
                const label = "Etapa " + step.stepNumber + " · " + stepName(step);
                return (
                  <div className="fs-controls" key={step.stepNumber}>
                    <Field label={label}>
                      <select
                        value={sample?.mode ?? ""}
                        onChange={(event) => {
                          clearResult();
                          const next = { ...httpExamples };
                          if (!event.target.value) delete next[step.stepNumber];
                          else next[step.stepNumber] = {
                            mode: event.target.value === "failure" ? "failure" : "response",
                            raw: sample?.raw ?? "",
                          };
                          setHttpExamples(next);
                        }}
                      >
                        <option value="">Sem resposta simulada</option>
                        <option value="response">Informar resposta JSON</option>
                        <option value="failure">Simular falha</option>
                      </select>
                    </Field>
                    {sample?.mode === "response" && (
                      <Field label={"Resposta JSON da etapa " + step.stepNumber}>
                        <textarea
                          rows={3}
                          spellCheck={false}
                          value={sample.raw}
                          onChange={(event) => {
                            clearResult();
                            setHttpExamples({
                              ...httpExamples,
                              [step.stepNumber]: { ...sample, raw: event.target.value },
                            });
                          }}
                        />
                      </Field>
                    )}
                  </div>
                );
              })}
            </details>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Button
            variant="contained"
            startIcon={<Play size={16} />}
            disabled={!contact || busy}
            onClick={() => void simulate()}
          >
            Simular
          </Button>
        </div>
        <div className="fs-result" aria-live="polite">
          {busy && <LinearProgress aria-label="Simulando distribuição" />}
          {result ? (
            <>
              <div className="fs-result-heading">
                <small>Resultado da simulação</small>
                <h3>
                  {result.status === "assigned"
                    ? result.destination?.name || "Destino atribuído"
                    : result.status === "indeterminate"
                      ? "Destino indeterminado"
                      : "Falha na simulação"}
                </h3>
                <p>{result.reason}</p>
                {result.destination?.kind === "bot" && (
                  <p>Bot publicado · versão {result.destination.version}</p>
                )}
                <small>{new Date(result.observedAt).toLocaleString("pt-BR")}</small>
              </div>
              <section className="fs-assumptions" aria-label="Hipóteses aplicadas">
                <h4>Dados do cenário</h4>
                {result.assumptions.length ? (
                  <ul>
                    {result.assumptions.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                ) : (
                  <p>Estado atual do contato e do setor, sem hipóteses.</p>
                )}
              </section>
              <ol className="fs-trace">
                {result.trace.map((t, i) => {
                  const step = selected.definition.steps.find((entry) => entry.stepNumber === t.stepNumber);
                  return <li key={i} className={traceSelection === t.stepNumber ? "selected" : ""}>
                    <button type="button" onClick={() => setTraceSelection(t.stepNumber)}>
                      Etapa {t.stepNumber} · {step ? typeTitle(step) : titles[t.type] || t.type}
                    </button>
                    <p>
                      {t.reason}
                      {t.nextStepNumber != null && " → Etapa " + t.nextStepNumber}
                    </p>
                  </li>
                })}
              </ol>
            </>
          ) : (
            <h3>Caminho da mensagem</h3>
          )}
          <FlowMap
            steps={selected.definition.steps}
            selected={traceSelection}
            onSelect={setTraceSelection}
            result={result}
          />
          {traceSelection != null && (
            <p>
              {stepName(selected.definition.steps.find((s) => s.stepNumber === traceSelection)!)}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
