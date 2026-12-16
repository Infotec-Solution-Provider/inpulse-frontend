import { useEffect, useId, useState } from "react";
import type { Integration, NamedItem, Operator, StudioApi, StudioStep } from "@/lib/services/message-flow-studio.service";
import { Field } from "./field";
import { FlowFieldPicker } from "./flow-field-picker";
import { contractOf, type FieldOption } from "./flow-fields";
import { HttpQueryForm } from "./http-query-form";
import { ResponseContractEditor } from "./response-contract-editor";
import { isHttpQuery, isLegacyQuery, sorted, stepName, typeTitle } from "./step-model";

export { Field } from "./field";

function OptionList({ items, value }: { items: NamedItem[]; value: unknown }) {
  return (
    <>
      {typeof value === "number" && !items.some((i) => i.id === value) && (
        <option value={value}>#{value} · indisponível</option>
      )}
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name} (#{item.id})
        </option>
      ))}
    </>
  );
}
function Destination({
  label,
  value,
  onChange,
  items,
  variables = false,
  fields = [],
}: {
  label: string;
  value: unknown;
  onChange: (v: string | number | undefined) => void;
  items: NamedItem[];
  variables?: boolean;
  fields?: FieldOption[];
}) {
  const variable = typeof value === "string";
  const expression = variable && value.match(/^\$\{([^}]+)\}$/);
  return (
    <>
      <Field label={label}>
        <select
          value={variable ? "variable" : typeof value === "number" ? value : ""}
          onChange={(e) =>
            onChange(
              e.target.value === "variable"
                ? ""
                : e.target.value
                  ? Number(e.target.value)
                  : undefined,
            )
          }
        >
          <option value="">Sem seleção</option>
          <OptionList value={value} items={items} />
          {(variables || variable) && <option value="variable">Variável do fluxo</option>}
        </select>
      </Field>
      {variable && (
        <FlowFieldPicker
          label={"Variável para " + label.toLowerCase()}
          value={expression ? expression[1] : value}
          manualValue={value}
          onManualChange={onChange}
          options={fields}
          onChange={(path) => onChange(path ? "${" + path + "}" : "")}
        />
      )}
    </>
  );
}
function OnlineOperator({
  config,
  users,
  fields,
  onChange,
}: {
  config: NonNullable<StudioStep["config"]>;
  users: Operator[];
  fields: FieldOption[];
  onChange: (config: NonNullable<StudioStep["config"]>) => void;
}) {
  const helpId = useId();
  const fieldHelpId = useId();
  const [editingField, setEditingField] = useState(false);
  const fromField =
    typeof config.userIdField === "string" && (config.userIdField.length > 0 || editingField);
  function choose(value: string) {
    setEditingField(value === "field");
    const next = { ...config };
    delete next.userId;
    delete next.userIdField;
    if (value === "field") next.userIdField = "";
    else if (value) next.userId = Number(value);
    onChange(next);
  }
  return (
    <>
      <Field label="Operador a verificar">
        <select
          aria-describedby={helpId}
          value={fromField ? "field" : typeof config.userId === "number" ? config.userId : ""}
          onChange={(event) => choose(event.target.value)}
        >
          <option value="">
            {users.length ? "Selecione um operador" : "Nenhum operador ativo neste setor"}
          </option>
          {(users.length > 0 || typeof config.userId === "number") && (
            <optgroup label="Operadores do setor">
              <OptionList items={users} value={config.userId} />
            </optgroup>
          )}
          <optgroup label="Avançado">
            <option value="field">Usar o operador de uma etapa anterior</option>
          </optgroup>
        </select>
      </Field>
      <p className="fs-field-hint" id={helpId}>
        O caminho “Disponível” exige que o operador esteja online e possa receber atendimentos. Se
        estiver offline ou em pausa, o fluxo segue por “Indisponível”.
      </p>
      {fromField && (
        <>
          <FlowFieldPicker
            label="Campo que contém o código do operador"
            descriptionId={fieldHelpId}
            value={String(config.userIdField)}
            options={fields}
            onChange={(path) => {
              setEditingField(true);
              onChange({ ...config, userIdField: path });
            }}
          />
          <p className="fs-field-hint" id={fieldHelpId}>
            Use o campo em que a etapa anterior guardou o código numérico do operador. Por exemplo,
            se uma consulta salva a coluna <code>OPERADOR</code> em <code>customerData</code>, use{" "}
            <code>customerData.OPERADOR</code> para uma única linha ou{" "}
            <code>customerData.0.OPERADOR</code> para a primeira linha de uma lista. Se a etapa
            anterior não encontrar um operador, o fluxo segue por “Indisponível”.
          </p>
        </>
      )}
    </>
  );
}
function ExcludedOperators({
  users,
  value,
  onChange,
}: {
  users: Operator[];
  value: unknown;
  onChange: (ids: number[] | undefined) => void;
}) {
  const helpId = useId();
  const selected = new Set<number>(
    Array.isArray(value)
      ? value.filter((id): id is number => Number.isSafeInteger(id) && id > 0)
      : [],
  );
  const availableIds = new Set(users.map((user) => user.id));
  const options = [
    ...users.map(({ id, name }) => ({ id, label: `${name} (#${id})` })),
    ...Array.from(selected)
      .filter((id) => !availableIds.has(id))
      .map((id) => ({ id, label: `#${id} · cadastro indisponível no setor` })),
  ];

  function toggle(id: number, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onChange(next.size ? Array.from(next) : undefined);
  }

  return (
    <fieldset aria-describedby={helpId}>
      <legend>Operadores excluídos da distribuição</legend>
      <p className="fs-field-hint" id={helpId}>
        Os operadores marcados ficam fora da seleção nesta etapa, mesmo quando estão online.
      </p>
      {options.length ? (
        <div className="fs-operator-list">
          {options.map(({ id, label }) => (
            <label key={id} className="fs-check">
              <input
                type="checkbox"
                checked={selected.has(id)}
                onChange={(event) => toggle(id, event.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
      ) : (
        <p className="fs-field-hint">Nenhum operador ativo neste setor.</p>
      )}
    </fieldset>
  );
}
function ConditionValue({
  value,
  onChange,
  onInvalid,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
  onInvalid: (invalid: boolean) => void;
}) {
  const idType = (v: unknown) =>
    v === null
      ? "null"
      : Array.isArray(v)
        ? "json"
        : typeof v === "object"
          ? "json"
          : typeof v === "undefined"
            ? "string"
            : typeof v;
  const kind = idType(value),
    format = (v: unknown) =>
      v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  const [raw, setRaw] = useState(() => format(value));
  const [error, setError] = useState("");
  useEffect(() => {
    setRaw(format(value));
    setError("");
    onInvalid(false);
  }, [value, onInvalid]);
  useEffect(() => () => onInvalid(false), [onInvalid]);
  return (
    <>
      <Field label="Tipo do valor">
        <select
          value={kind}
          onChange={(e) =>
            onChange(
              (
                { string: "", number: 0, boolean: true, null: null, json: [] } as Record<
                  string,
                  unknown
                >
              )[e.target.value],
            )
          }
        >
          <option value="string">Texto</option>
          <option value="number">Número</option>
          <option value="boolean">Sim ou não</option>
          <option value="null">Nulo</option>
          <option value="json">Lista ou objeto (JSON)</option>
        </select>
      </Field>
      {kind === "boolean" ? (
        <Field label="Valor da condição">
          <select value={String(value)} onChange={(e) => onChange(e.target.value === "true")}>
            <option value="true">Sim</option>
            <option value="false">Não</option>
          </select>
        </Field>
      ) : (
        kind !== "null" && (
          <Field label="Valor da condição">
            <input
              value={raw}
              aria-invalid={!!error}
              onChange={(e) => {
                const next = e.target.value;
                setRaw(next);
                try {
                  const v =
                    kind === "json" ? JSON.parse(next) : kind === "number" ? Number(next) : next;
                  if (kind === "json" && (v === null || typeof v !== "object")) throw new Error();
                  if (kind === "number" && (!next.trim() || !Number.isFinite(v))) throw new Error();
                  setError("");
                  onInvalid(false);
                  onChange(v);
                } catch {
                  setError("Corrija o valor para aplicar a alteração.");
                  onInvalid(true);
                }
              }}
            />
          </Field>
        )
      )}
      {error && (
        <small role="alert" className="fs-error">
          {error}
        </small>
      )}
    </>
  );
}
const operators: [string, string][] = [
  ["equals", "Igual"],
  ["notEquals", "Diferente"],
  ["contains", "Contém"],
  ["in", "Pertence a"],
  ["gt", "Maior que"],
  ["gte", "Maior ou igual"],
  ["lt", "Menor que"],
  ["lte", "Menor ou igual"],
  ["exists", "Existe"],
  ["notExists", "Ausente"],
  ["regex", "Expressão regular"],
  ["between", "Entre"],
];
const priorityNames: Record<string, string> = {
  LOW: "Baixa",
  NORMAL: "Normal",
  HIGH: "Alta",
  VERY_HIGH: "Muito alta",
  URGENCY: "Urgente",
};

export function StepForm({
  step,
  steps,
  onChange,
  operators: users,
  wallets,
  bots,
  api,
  fields,
  nativeFields,
  integrations,
  onInvalid,
}: {
  step: StudioStep;
  steps: StudioStep[];
  onChange: (s: StudioStep) => void;
  operators: Operator[];
  wallets: NamedItem[];
  bots: NamedItem[];
  api: StudioApi;
  fields: FieldOption[];
  nativeFields: FieldOption[];
  integrations: Integration[];
  onInvalid: (invalid: boolean) => void;
}) {
  const cfg = step.config || {},
    conn = step.connections || {};
  const set = (key: string, value: unknown) => {
    const config = { ...cfg };
    if (value === undefined) delete config[key];
    else config[key] = value;
    onChange({ ...step, config });
  };
  const numericFields = fields.filter((field) => ["number", "integer"].includes(field.type));
  const assignmentFields = numericFields.filter(
    (field) => field.source !== "http" && /^\w+(?:\.\w+)*$/.test(field.path),
  );
  const text = (key: string, label: string) => (
    <Field label={label}>
      <input
        value={String(cfg[key] ?? "")}
        onChange={(e) => set(key, e.target.value || undefined)}
      />
    </Field>
  );
  const bool = (key: string, label: string) => (
    <Field label={label}>
      <select
        value={cfg[key] == null ? "" : String(cfg[key])}
        onChange={(e) => set(key, e.target.value ? e.target.value === "true" : undefined)}
      >
        <option value="">Padrão do fluxo</option>
        <option value="true">Sim</option>
        <option value="false">Não</option>
      </select>
    </Field>
  );
  const link = (label: string, target: unknown, change: (n: number | null) => void) => (
    <Field label={label}>
      <select
        value={typeof target === "number" ? target : ""}
        onChange={(e) => change(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">
          {step.type === "START_BOT"
            ? "Selecione a etapa de contingência"
            : "Sem conexão explícita"}
        </option>
        <OptionList
          value={target}
          items={sorted(steps)
            .filter(
              (s) =>
                step.type !== "START_BOT" ||
                (s.stepNumber !== step.stepNumber && s.enabled !== false),
            )
            .map((s) => ({ id: s.stepNumber, name: stepName(s) }))}
        />
      </select>
    </Field>
  );
  const branch = (key: string, label: string) =>
    link(label, conn[key], (n) => {
      const next = { ...conn };
      if (n == null) delete next[key];
      else next[key] = n;
      onChange({ ...step, connections: next });
    });
  const routes = (
    conn.routes && typeof conn.routes === "object" && !Array.isArray(conn.routes) ? conn.routes : {}
  ) as Record<string, number>;
  const updateRoutes = (values: Record<string, number>) =>
    onChange({ ...step, connections: { ...conn, routes: values } });
  const [routeName, setRouteName] = useState(""),
    [routeTarget, setRouteTarget] = useState<number | null>(null);
  const assignment = cfg.walletId != null ? (cfg.userId != null ? "legacy" : "wallet")
    : cfg.userId != null && cfg.userId !== -1 ? "user" : "admin";
  function changeAssignment(mode: string) {
    const config = { ...cfg };
    for (const key of ["userId", "walletId", "validateUser", "fallbackUserId", "fallbackRequireAdmin"]) delete config[key];
    if (mode === "wallet") config.walletId = 0;
    else config.userId = mode === "admin" ? -1 : 0;
    onChange({ ...step, config });
  }
  return (
    <div className="fs-step-form">
      <div className="fs-section-title">
        <div>
          <small>Etapa {step.stepNumber}</small>
          <h3>{typeTitle(step)}</h3>
        </div>
        <label className="fs-check">
          <input
            type="checkbox"
            checked={step.enabled !== false}
            onChange={(e) => onChange({ ...step, enabled: e.target.checked })}
          />{" "}
          Habilitada
        </label>
      </div>
      <Field label="Nome da etapa">
        <input
          value={step.description || ""}
          maxLength={191}
          placeholder={typeTitle(step)}
          onChange={(e) => onChange({ ...step, description: e.target.value })}
        />
      </Field>
      {isHttpQuery(step) && (
        <HttpQueryForm
          step={step}
          api={api}
          integrations={integrations}
          nativeFields={nativeFields}
          onChange={(config) => onChange({ ...step, config })}
        />
      )}
      {isLegacyQuery(step) && (
        <>
          <details className="fs-details">
            <summary>Consulta SQL existente · somente leitura</summary>
            <pre>{String(cfg.query)}</pre>
            <p>Resultado em <code>{String(cfg.storeAs || "—")}</code></p>
          </details>
          <ResponseContractEditor
            api={api}
            value={contractOf(step)}
            storeAs={typeof cfg.storeAs === "string" ? cfg.storeAs : undefined}
            row
            rows={cfg.single !== true}
            onChange={(contract) => set("responseContract", contract)}
          />
        </>
      )}
      {step.type === "QUERY" && !isLegacyQuery(step) && !isHttpQuery(step) &&
        text("storeAs", "Salvar identificação do cliente na variável")}
      {(step.type === "CONDITION" || step.type === "ROUTER") && (
        <FlowFieldPicker
          label="Campo do fluxo"
          value={typeof cfg.field === "string" ? cfg.field : ""}
          options={fields}
          onChange={(path) => set("field", path || undefined)}
        />
      )}
      {step.type === "CONDITION" && (
        <>
          <button
            type="button"
            onClick={() => onChange({
              ...step,
              config: { ...cfg, field: "message.type", operator: "equals", value: "call_log:incoming" },
            })}
          >
            Usar condição de ligação recebida
          </button>
          <Field label="Operação">
            <select
              value={String(cfg.operator ?? "equals")}
              onChange={(e) => set("operator", e.target.value)}
            >
              {!operators.some(([k]) => k === cfg.operator) && cfg.operator != null && (
                <option value={String(cfg.operator)}>{String(cfg.operator)}</option>
              )}
              {operators.map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <ConditionValue
            value={cfg.value}
            onChange={(v) => set("value", v)}
            onInvalid={onInvalid}
          />
        </>
      )}
      {step.type === "ASSIGN" && (
        <>
          <Field label="Destino do atendimento">
            <select value={assignment} onChange={e => changeAssignment(e.target.value)}>
              <option value="admin">Supervisão do setor</option>
              <option value="user">Operador</option>
              <option value="wallet">Carteira</option>
              {assignment === "legacy" && <option value="legacy">Operador e carteira (fluxo existente)</option>}
            </select>
          </Field>
          {(assignment === "user" || assignment === "legacy") && <Destination
            label="Operador de destino"
            value={cfg.userId === 0 ? undefined : cfg.userId}
            items={assignment === "legacy" ? [{ id: -1, name: "Supervisão do setor" }, ...users] : users}
            variables
            fields={assignmentFields}
            onChange={(v) => set("userId", v ?? (assignment === "legacy" ? undefined : 0))}
          />}
          {(assignment === "wallet" || assignment === "legacy") && <Destination
            label="Carteira de destino"
            value={cfg.walletId === 0 ? undefined : cfg.walletId}
            items={wallets}
            variables
            fields={assignmentFields}
            onChange={(v) => set("walletId", v ?? (assignment === "legacy" ? undefined : 0))}
          />}
          {wallets.some(row => row.id === cfg.walletId && row.memberCount === 0) && <p role="status">Carteira sem participantes ativos. As conversas aguardam até alguém entrar.</p>}
          {assignment !== "wallet" && bool("validateUser", "Validar operador na atribuição")}
          {(cfg.validateUser === true || cfg.fallbackUserId != null) && (
            <>
              <Destination
                label="Operador de contingência"
                value={cfg.fallbackUserId}
                items={cfg.fallbackRequireAdmin === true ? users.filter((u) => u.admin) : users}
                onChange={(v) => set("fallbackUserId", v)}
              />
              {bool("fallbackRequireAdmin", "Exigir administrador na contingência")}
            </>
          )}
          <Field label="Prioridade">
            <select
              value={String(cfg.priority || "")}
              onChange={(e) => set("priority", e.target.value || undefined)}
            >
              <option value="">Padrão</option>
              {Object.entries(priorityNames).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tipo do atendimento">
            <select
              value={String(cfg.type || "")}
              onChange={(e) => set("type", e.target.value || undefined)}
            >
              <option value="">Padrão</option>
              <option value="RECEPTIVE">Receptivo</option>
              <option value="ACTIVE">Ativo</option>
            </select>
          </Field>
          {text("decisionReason", "Motivo da atribuição")}
        </>
      )}
      {step.type === "CHECK_USER_ONLINE" && (
        <OnlineOperator
          config={cfg}
          users={users}
          fields={numericFields}
          onChange={(config) => onChange({ ...step, config })}
        />
      )}
      {step.type === "CHECK_AVAILABLE_USERS" && (
        <ExcludedOperators
          users={users}
          value={cfg.excludedUserIds}
          onChange={(ids) => set("excludedUserIds", ids)}
        />
      )}
      {step.type === "START_BOT" && (
        <>
          <Field label="Bot publicado">
            <select
              value={typeof cfg.botId === "number" ? cfg.botId : ""}
              onChange={(e) => set("botId", e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">Selecione um bot</option>
              <OptionList items={bots} value={cfg.botId} />
            </select>
          </Field>
          <small>
            {bots.length
              ? "Ao iniciar o bot, o fluxo entrega a conversa à versão publicada no canal."
              : "Nenhum bot publicado disponível neste setor."}
          </small>
        </>
      )}

      {step.type === "SEND_TO_SECTOR_USER" && bool("preferAdmin", "Priorizar administrador")}
      {step.type === "ASSIGN" && text("systemMessage", "Mensagem de sistema")}
      {step.type === "AI_AGENT" && (
        <Field label="Código do agente de IA">
          <input
            type="number"
            min="1"
            value={String(cfg.agentId ?? "")}
            placeholder="Seleção automática"
            onChange={(e) => set("agentId", e.target.value ? Number(e.target.value) : undefined)}
          />
        </Field>
      )}
      <fieldset>
        <legend>Conexões</legend>
        {step.type !== "START_BOT" &&
          link("Próxima etapa", step.nextStepId, (n) => onChange({ ...step, nextStepId: n }))}
        {link(
          step.type === "START_BOT"
            ? "Se o bot estiver indisponível (obrigatório)"
            : "Etapa de contingência",
          step.fallbackStepId,
          (n) => onChange({ ...step, fallbackStepId: n }),
        )}
        {["CONDITION", "CHECK_USER_ONLINE"].includes(step.type) && (
          <>
            {branch(
              "onTrue",
              step.type === "CHECK_USER_ONLINE"
                ? "Se o operador estiver disponível"
                : "Caminho se sim",
            )}
            {branch(
              "onFalse",
              step.type === "CHECK_USER_ONLINE"
                ? "Se o operador estiver indisponível"
                : "Caminho se não",
            )}
          </>
        )}
        {step.type === "CHECK_LOALTY" &&
          branch("onPublicAgenda", "Se o cliente estiver na agenda pública")}
        {step.type === "ROUTER" && (
          <>
            {branch("defaultRoute", "Caminho padrão")}
            {Object.entries(routes).map(([value, n]) => (
              <div className="fs-inline" key={value}>
                {link("Se o valor for " + value, n, (target) => {
                  const updated = { ...routes };
                  if (target === null) delete updated[value];
                  else updated[value] = target;
                  updateRoutes(updated);
                })}
                <button
                  type="button"
                  className="fs-text-button"
                  onClick={() => {
                    const updated = { ...routes };
                    delete updated[value];
                    updateRoutes(updated);
                  }}
                >
                  Remover caminho {value}
                </button>
              </div>
            ))}
            <Field label="Novo valor de roteamento">
              <input value={routeName} onChange={(e) => setRouteName(e.target.value)} />
            </Field>
            {link("Destino do novo caminho", routeTarget, setRouteTarget)}
            <button
              className="fs-secondary"
              type="button"
              disabled={
                !routeName.trim() || routeTarget == null || Object.hasOwn(routes, routeName.trim())
              }
              onClick={() => {
                updateRoutes({ ...routes, [routeName.trim()]: routeTarget! });
                setRouteName("");
                setRouteTarget(null);
              }}
            >
              Adicionar caminho
            </button>
          </>
        )}
      </fieldset>
    </div>
  );
}
