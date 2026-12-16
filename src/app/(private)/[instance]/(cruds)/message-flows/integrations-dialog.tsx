import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type {
  Integration,
  IntegrationCatalog,
  IntegrationInput,
  StudioApi,
} from "@/lib/services/message-flow-studio.service";
import { Field } from "./field";
import { errorMessage } from "./validation-message";

const empty: IntegrationInput = {
  name: "",
  url: "",
  method: "GET",
  parameters: [],
  authMode: "none",
};

export function IntegrationsDialog({
  api,
  catalog,
  onClose,
  onRefresh,
}: {
  api: StudioApi;
  catalog: IntegrationCatalog | null;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState<Integration | "new" | null>(null);
  const [draft, setDraft] = useState<IntegrationInput>(empty);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function edit(item: Integration | "new") {
    setEditing(item);
    setDraft(
      item === "new"
        ? empty
        : {
            name: item.name,
            url: item.url,
            method: item.method,
            parameters: item.parameters,
            authMode: item.authMode,
          },
    );
    setEnabled(item === "new" || item.enabled);
    setError("");
  }
  function update(key: number, patch: Partial<IntegrationInput["parameters"][number]>) {
    setDraft({
      ...draft,
      parameters: draft.parameters.map((parameter, index) =>
        index === key ? { ...parameter, ...patch } : parameter,
      ),
    });
  }

  async function save() {
    if (!editing || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    try {
      const name = draft.name.trim();
      const credential = draft.credential?.trim();
      if (editing === "new") {
        await api.createIntegration(
          {
            name,
            url: draft.url.trim(),
            method: draft.method,
            parameters: draft.parameters.map((parameter) => ({
              ...parameter,
              name: parameter.name.trim(),
            })),
            authMode: draft.authMode,
            ...(draft.authMode !== "none" && credential ? { credential } : {}),
          },
          controller.signal,
        );
      } else {
        await api.updateIntegration(
          editing.id,
          {
            name,
            enabled,
            ...(credential ? { credential } : {}),
          },
          controller.signal,
        );
      }
      if (!controller.signal.aborted) {
        setEditing(null);
        setDraft(empty);
        onRefresh();
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  const creating = editing === "new";
  const invalid =
    !draft.name.trim() ||
    (creating &&
      (!draft.url.trim() ||
        draft.parameters.some(({ name }) => !name.trim()) ||
        new Set(draft.parameters.map(({ name }) => name.trim())).size !== draft.parameters.length ||
        (draft.authMode !== "none" && !draft.credential?.trim())));
  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>
        {creating
          ? "Cadastrar integração HTTP"
          : editing
            ? "Editar integração HTTP"
            : "Integrações HTTP"}
      </DialogTitle>
      <DialogContent>
        {error && <Alert severity="error">{error}</Alert>}
        {editing ? (
          <div className="fs-controls">
            <Field label="Nome da integração">
              <input
                value={draft.name}
                maxLength={191}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                disabled={busy}
              />
            </Field>
            <Field label="Endereço HTTPS">
              <input
                type="url"
                value={draft.url}
                onChange={(event) => setDraft({ ...draft, url: event.target.value })}
                readOnly={!creating}
                disabled={busy}
              />
            </Field>
            {creating && <p>Use um destino aprovado para a empresa.</p>}
            <Field label="Método HTTP">
              <select
                value={draft.method}
                onChange={(event) =>
                  setDraft({ ...draft, method: event.target.value === "POST" ? "POST" : "GET" })
                }
                disabled={!creating || busy}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </Field>
            <Field label="Autenticação">
              <select
                value={draft.authMode}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    authMode: event.target.value as IntegrationInput["authMode"],
                    credential: undefined,
                  })
                }
                disabled={!creating || busy}
              >
                <option value="none">Sem autenticação</option>
                <option value="bearer">Token Bearer</option>
                <option value="apiKey">Chave no cabeçalho X-API-Key</option>
              </select>
            </Field>
            {draft.authMode !== "none" && (
              <Field label={creating ? "Credencial" : "Nova credencial"}>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={draft.credential ?? ""}
                  placeholder={creating ? undefined : "Deixe vazio para manter a credencial"}
                  disabled={busy}
                  onChange={(event) => setDraft({ ...draft, credential: event.target.value })}
                />
              </Field>
            )}
            <fieldset className="fs-controls">
              <legend>Parâmetros da integração</legend>
              {draft.parameters.map((parameter, index) => (
                <div key={index} className="fs-http-parameter">
                  <Field label={"Nome do parâmetro " + (index + 1)}>
                    <input
                      value={parameter.name}
                      onChange={(event) => update(index, { name: event.target.value })}
                      readOnly={!creating}
                      disabled={busy}
                    />
                  </Field>
                  <label className="fs-check">
                    <input
                      type="checkbox"
                      checked={parameter.required}
                      disabled={!creating || busy}
                      onChange={(event) => update(index, { required: event.target.checked })}
                    />
                    Obrigatório
                  </label>
                  {creating && (
                    <Button
                      size="small"
                      disabled={busy}
                      aria-label={"Remover parâmetro " + (index + 1)}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          parameters: draft.parameters.filter((_, key) => key !== index),
                        })
                      }
                    >
                      Remover
                    </Button>
                  )}
                </div>
              ))}
              {!creating && !draft.parameters.length && <p>Nenhum parâmetro configurado.</p>}
              {creating && (
                <Button
                  size="small"
                  disabled={busy}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      parameters: [...draft.parameters, { name: "", required: false }],
                    })
                  }
                >
                  Adicionar parâmetro
                </Button>
              )}
            </fieldset>
            {!creating && (
              <label className="fs-check">
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={busy}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
                Integração habilitada
              </label>
            )}
          </div>
        ) : (
          <>
            {catalog === null ? (
              <p>Carregando integrações…</p>
            ) : (
              !catalog.integrations.length && <p>Nenhuma integração cadastrada.</p>
            )}
            {!!catalog?.integrations.length && (
              <ul className="fs-flow-list">
                {catalog.integrations.map((item) => (
                  <li className="fs-flow-row" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <p>
                        {item.method} · {item.enabled ? "Habilitada" : "Desabilitada"}
                      </p>
                      <small>{item.url}</small>
                    </div>
                    <Button onClick={() => edit(item)} aria-label={"Editar " + item.name}>
                      Editar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button
          disabled={busy}
          onClick={() => {
            if (editing) {
              setEditing(null);
              setDraft(empty);
              setError("");
            } else onClose();
          }}
        >
          {editing ? "Voltar" : "Fechar"}
        </Button>
        {editing ? (
          <Button variant="contained" disabled={invalid || busy} onClick={() => void save()}>
            Salvar integração
          </Button>
        ) : (
          <Button variant="contained" disabled={!catalog?.available} onClick={() => edit("new")}>
            Cadastrar integração
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
