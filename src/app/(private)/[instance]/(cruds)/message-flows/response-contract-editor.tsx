import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type {
  ResponseContract,
  StructuralSchema,
  StudioApi,
} from "@/lib/services/message-flow-studio.service";
import { Field } from "./field";
import { fieldTypeLabel, schemaFields } from "./flow-fields";
import { errorMessage } from "./validation-message";

function ContractFields({
  schema,
  root,
  rows,
}: {
  schema: StructuralSchema;
  root: string;
  rows?: boolean;
}) {
  const output = rows ? { type: "array", items: schema } : schema;
  return (
    <ul>
      {schemaFields(output, root, "Resultado").map((field) => (
        <li key={field.path}>
          <code>{field.path}</code> · {fieldTypeLabel(field.type)}
          {field.optional ? " · Pode estar ausente" : ""}
        </li>
      ))}
    </ul>
  );
}

export function ResponseContractEditor({
  api,
  value,
  row,
  rows,
  storeAs,
  onChange,
}: {
  api: StudioApi;
  value: ResponseContract | undefined;
  row?: boolean;
  rows?: boolean;
  storeAs?: string;
  onChange: (contract: ResponseContract | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ResponseContract["mode"]>("example");
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<ResponseContract | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function edit() {
    setMode(value?.mode ?? "example");
    setSource(value?.mode === "schema" ? JSON.stringify(value.schema, null, 2) : "");
    setPreview(null);
    setError("");
    setOpen(true);
  }

  async function showPreview() {
    if (!source.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPreview(null);
    setBusy(true);
    try {
      const result = await api.previewContract(mode, source, controller.signal);
      if (!controller.signal.aborted) setPreview(result);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        request.current = null;
      }
    }
  }

  const root = storeAs || "resultado";
  return (
    <fieldset className="fs-contract">
      <legend>Contrato da resposta</legend>
      <p>
        {row
          ? "Declare o formato de uma linha retornada pela consulta."
          : "Declare o formato do JSON retornado pela API para usar seus campos nas próximas etapas."}
      </p>
      {value && (
        <p role="status">
          {value.mode === "example"
            ? "Estrutura extraída de um exemplo JSON."
            : "JSON Schema configurado."}
        </p>
      )}
      {value && (
        <details className="fs-details fs-contract-preview">
          <summary>Campos do contrato salvo</summary>
          <ContractFields schema={value.schema} root={root} rows={rows} />
        </details>
      )}
      <div className="fs-actions">
        <Button size="small" variant="outlined" onClick={edit}>
          {value ? "Editar contrato" : "Definir contrato"}
        </Button>
        {value && (
          <Button size="small" onClick={() => onChange(undefined)}>
            Remover contrato
          </Button>
        )}
      </div>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Contrato da resposta</DialogTitle>
        <DialogContent className="fs-controls">
          <Field label="Formato do contrato">
            <select
              value={mode}
              disabled={busy}
              onChange={(event) => {
                setMode(event.target.value === "schema" ? "schema" : "example");
                setSource("");
                setPreview(null);
                setError("");
              }}
            >
              <option value="example">Exemplo JSON</option>
              <option value="schema">JSON Schema</option>
            </select>
          </Field>
          <Field
            label={mode === "example" ? "Exemplo de resposta JSON" : "JSON Schema da resposta"}
          >
            <textarea
              rows={8}
              spellCheck={false}
              disabled={busy}
              placeholder={
                mode === "example"
                  ? '{"status":"ativo","itens":[{"codigo":42}]}'
                  : '{"type":"object","properties":{"status":{"type":"string"}}}'
              }
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setPreview(null);
                setError("");
              }}
            />
          </Field>
          {mode === "example" && (
            <small>
              {value?.mode === "example"
                ? "Informe um novo exemplo fictício para alterar o contrato. O CRM guarda só a estrutura."
                : "Use valores fictícios. O CRM guarda a estrutura extraída do exemplo."}
            </small>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {preview && (
            <div className="fs-contract-preview" aria-label="Campos do contrato">
              <strong>Campos do contrato</strong>
              <ContractFields schema={preview.schema} root={root} rows={rows} />
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={() => void showPreview()} disabled={busy || !source.trim()}>
            Ver campos
          </Button>
          <Button
            variant="contained"
            disabled={busy || !preview}
            onClick={() => {
              if (!preview) return;
              onChange(preview);
              setOpen(false);
            }}
          >
            Aplicar contrato
          </Button>
        </DialogActions>
      </Dialog>
    </fieldset>
  );
}
