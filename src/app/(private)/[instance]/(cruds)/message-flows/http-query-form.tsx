import { useState } from "react";
import type {
  Integration,
  IntegrationBinding,
  StudioApi,
  StudioStep,
} from "@/lib/services/message-flow-studio.service";
import { Field } from "./field";
import { FlowFieldPicker } from "./flow-field-picker";
import { contractOf, scalarField, type FieldOption } from "./flow-fields";
import { ResponseContractEditor } from "./response-contract-editor";

function HttpBinding({
  name,
  required,
  value,
  fields,
  onChange,
}: {
  name: string;
  required: boolean;
  value?: IntegrationBinding;
  fields: FieldOption[];
  onChange: (binding: IntegrationBinding | undefined) => void;
}) {
  type Mode = "skip" | "field" | "string" | "number" | "boolean";
  const [mode, setMode] = useState<Mode>(() => {
    if (value?.kind === "field") return "field";
    if (!value) return "skip";
    if (typeof value.value === "number") return "number";
    return typeof value.value === "boolean" ? "boolean" : "string";
  });

  function choose(nextMode: Mode) {
    setMode(nextMode);
    switch (nextMode) {
      case "skip":
      case "field":
      case "number":
        onChange(undefined);
        break;
      case "string":
        onChange({ kind: "literal", value: "" });
        break;
      case "boolean":
        onChange({ kind: "literal", value: true });
        break;
    }
  }
  return (
    <div className="fs-controls">
      <Field label={name + (required ? " (obrigatório)" : "")}>
        <select value={mode} onChange={(event) => choose(event.target.value as Mode)}>
          <option value="skip">{required ? "Selecione a origem" : "Omitir parâmetro"}</option>
          <option value="field">Campo de entrada</option>
          <option value="string">Texto fixo</option>
          <option value="number">Número fixo</option>
          <option value="boolean">Sim ou não fixo</option>
        </select>
      </Field>
      {mode === "field" && (
        <FlowFieldPicker
          label={"Campo para " + name}
          value={value?.kind === "field" ? value.path : ""}
          options={fields}
          onChange={(path) => onChange(path ? { kind: "field", path } : undefined)}
          allowManual={false}
        />
      )}
      {mode === "boolean" && (
        <Field label={"Valor de " + name}>
          <select
            value={String(value?.kind === "literal" ? value.value : true)}
            onChange={(event) =>
              onChange({ kind: "literal", value: event.target.value === "true" })
            }
          >
            <option value="true">Sim</option>
            <option value="false">Não</option>
          </select>
        </Field>
      )}
      {(mode === "string" || mode === "number") && (
        <Field label={"Valor de " + name}>
          <input
            type={mode === "number" ? "number" : "text"}
            step={mode === "number" ? "any" : undefined}
            value={value?.kind === "literal" ? String(value.value) : ""}
            onChange={(event) => {
              if (mode === "string") onChange({ kind: "literal", value: event.target.value });
              else {
                const number = event.target.valueAsNumber;
                onChange(Number.isFinite(number) ? { kind: "literal", value: number } : undefined);
              }
            }}
          />
        </Field>
      )}
    </div>
  );
}

export function HttpQueryForm({
  step,
  api,
  integrations,
  nativeFields,
  onChange,
}: {
  step: StudioStep;
  api: StudioApi;
  integrations: Integration[];
  nativeFields: FieldOption[];
  onChange: (config: NonNullable<StudioStep["config"]>) => void;
}) {
  const config = step.config ?? {};
  const integration = integrations.find((item) => item.id === config.integrationId);
  const bindings = (config.bindings ?? {}) as Record<string, IntegrationBinding>;
  const fields = nativeFields.filter(({ type }) => scalarField(type));
  const storeAs = typeof config.storeAs === "string" ? config.storeAs : "";

  function changeIntegration(id: string) {
    const next: NonNullable<StudioStep["config"]> = { ...config, bindings: {} };
    if (typeof config.integrationId === "number") delete next.responseContract;
    if (id) next.integrationId = Number(id);
    else delete next.integrationId;
    onChange(next);
  }

  return (
    <>
      <Field label="Integração HTTP">
        <select
          value={typeof config.integrationId === "number" ? config.integrationId : ""}
          onChange={(event) => changeIntegration(event.target.value)}
        >
          <option value="">Selecione uma integração</option>
          {!integration && typeof config.integrationId === "number" && (
            <option value={config.integrationId}>
              Integração #{config.integrationId} indisponível
            </option>
          )}
          {integrations
            .filter((item) => item.enabled || item.id === integration?.id)
            .map((item) => (
              <option key={item.id} value={item.id} disabled={!item.enabled}>
                {item.name}
                {item.enabled ? "" : " · Desativada"}
              </option>
            ))}
        </select>
      </Field>
      {!integrations.some((item) => item.enabled) && (
        <p className="fs-field-hint">
          Cadastre uma integração em Integrações HTTP na biblioteca de fluxos.
        </p>
      )}
      <Field label="Salvar resposta na variável">
        <input
          value={storeAs}
          maxLength={64}
          spellCheck={false}
          placeholder="dadosConsulta"
          onChange={(event) => onChange({ ...config, storeAs: event.target.value })}
        />
      </Field>
      {!!integration?.parameters.length && (
        <fieldset className="fs-controls">
          <legend>Parâmetros da consulta</legend>
          {integration.parameters.map(({ name, required }) => (
            <HttpBinding
              key={integration.id + ":" + name}
              name={name}
              required={required}
              value={Object.hasOwn(bindings, name) ? bindings[name] : undefined}
              fields={fields}
              onChange={(binding) => {
                const next = { ...bindings };
                if (binding) next[name] = binding;
                else delete next[name];
                onChange({ ...config, bindings: next });
              }}
            />
          ))}
        </fieldset>
      )}
      <ResponseContractEditor
        api={api}
        value={contractOf(step)}
        storeAs={storeAs}
        onChange={(responseContract) => {
          const next = { ...config };
          if (responseContract) next.responseContract = responseContract;
          else delete next.responseContract;
          onChange(next);
        }}
      />
    </>
  );
}
