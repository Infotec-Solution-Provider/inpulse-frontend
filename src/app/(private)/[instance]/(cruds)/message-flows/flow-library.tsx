import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
} from "@mui/material";
import { ArrowLeft, Check, Copy, GitBranch, Pencil, Play, Plus, Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  Definition,
  BotTriggers,
  FlowLibrary,
  IntegrationCatalog,
  NamedItem,
  Operator,
  StudioApi,
  StudioFlow,
} from "@/lib/services/message-flow-studio.service";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { Field } from "./step-form";
import { changedSteps } from "./step-model";
import FlowEditor from "./flow-editor";
import { IntegrationsDialog } from "./integrations-dialog";
import Simulator from "./simulator";
import TriggerDialog, { botLabel } from "./trigger-dialog";

import { errorMessage, errorResponse, validationMessage } from "./validation-message";
interface Working {
  source: StudioFlow | null;
  definition: Definition;
  baseline: Definition;
}
const copy = (d: Definition): Definition => ({ name: d.name, steps: structuredClone(d.steps) });
export default function StudioLibrary({
  api,
  botsEnabled,
  sector,
  users,
  onDirty,
}: {
  api: StudioApi;
  botsEnabled: boolean;
  sector: NamedItem;
  users: Operator[];
  onDirty: (dirty: boolean) => void;
}) {
  const [library, setLibrary] = useState<FlowLibrary | null>(null),
    [editor, setEditor] = useState<Working | null>(null);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false),
    [simulating, simulate] = useState(false);
  const [activate, review] = useState<StudioFlow | null>(null),
    [reviewedFingerprint, setReviewedFingerprint] = useState("");
  const [duplicate, setDuplicate] = useState<StudioFlow | null>(null),
    [duplicateName, setDuplicateName] = useState("");
  const [validation, validate] = useState<{ valid: boolean; errors: string[] } | null>(null);
  const [wallets, setWallets] = useState<NamedItem[]>([]),
    [walletError, setWalletError] = useState(false);
  const [botSettings, setBotSettings] = useState<BotTriggers | null>(null);
  const [editingTriggers, setEditingTriggers] = useState(false);
  const [botError, setBotError] = useState("");
  const [botReload, reloadBots] = useState(0);
  useEffect(() => {
    if (!botsEnabled) return;
    const ctl = new AbortController();
    setBotError("");
    void api
      .botTriggers(ctl.signal)
      .then((settings) => {
        if (!ctl.signal.aborted) setBotSettings(settings);
      })
      .catch((e) => {
        if (!ctl.signal.aborted) setBotError(errorMessage(e));
      });
    return () => ctl.abort();
  }, [api, botsEnabled, botReload]);
  const [integrations, setIntegrations] = useState<IntegrationCatalog | null>(null);
  const [editingIntegrations, setEditingIntegrations] = useState(false);
  const [integrationError, setIntegrationError] = useState("");
  const [integrationReload, reloadIntegrations] = useState(0);
  const httpEnabled = library?.httpIntegrationsAvailable === true;
  useEffect(() => {
    if (!httpEnabled) return;
    const ctl = new AbortController();
    setIntegrationError("");
    void api.integrations(ctl.signal)
      .then((catalog) => {
        if (!ctl.signal.aborted) setIntegrations(catalog);
      })
      .catch((cause) => {
        if (!ctl.signal.aborted) setIntegrationError(errorMessage(cause));
      });
    return () => ctl.abort();
  }, [api, httpEnabled, integrationReload]);
  const [generation, setGeneration] = useState(0),
    [walletReload, reloadWallets] = useState(0);
  const [editorKey, setEditorKey] = useState(0),
    [invalidEntry, setInvalidEntry] = useState(false);
  const running = useRef<AbortController | null>(null),
    mounted = useRef(false);
  const dirty =
    !!editor &&
    (invalidEntry || JSON.stringify(editor.baseline) !== JSON.stringify(editor.definition));
  useCrmLeaveGuard(dirty, busy);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    mounted.current = true;
    const ctl = new AbortController();
    setBusy(true);
    setError("");
    void api
      .list(ctl.signal)
      .then((data) => {
        if (!ctl.signal.aborted) setLibrary(data);
      })
      .catch((e) => {
        if (!ctl.signal.aborted) setError(errorMessage(e));
      })
      .finally(() => {
        if (!ctl.signal.aborted) setBusy(false);
      });
    return () => {
      ctl.abort();
      running.current?.abort();
      running.current = null;
      mounted.current = false;
    };
  }, [api, generation]);
  const editing = !!editor;
  useEffect(() => {
    if (!editing) return;
    const ctl = new AbortController();
    setWalletError(false);
    void api
      .wallets(ctl.signal)
      .then((rows) => {
        if (!ctl.signal.aborted) setWallets(rows);
      })
      .catch(() => {
        if (!ctl.signal.aborted) setWalletError(true);
      });
    return () => ctl.abort();
  }, [api, editing, walletReload]);
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (busy || running.current) return;
    const ctl = new AbortController();
    running.current = ctl;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work(ctl.signal);
    } catch (e) {
      if (!ctl.signal.aborted) {
        setError(errorMessage(e));
        if (errorResponse(e)?.status === 409) {
          setConflict(true);
          review(null);
          try {
            const data = await api.list(ctl.signal);
            if (!ctl.signal.aborted) setLibrary(data);
          } catch {
            /* retain the local edit */
          }
        }
      }
    } finally {
      if (!ctl.signal.aborted && mounted.current) {
        setBusy(false);
        running.current = null;
      }
    }
  }
  function open(definition: Definition, source: StudioFlow | null) {
    setEditor({ source, definition: copy(definition), baseline: copy(definition) });
    setEditorKey((n) => n + 1);
    setError("");
    setNotice("");
    setConflict(false);
    validate(null);
    simulate(false);
  }
  function closeEditor() {
    if (dirty && !window.confirm("Descartar as alterações deste rascunho?")) return;
    setEditor(null);
    setError("");
    setNotice("");
    setConflict(false);
    validate(null);
    simulate(false);
  }
  function edit(definition: Definition) {
    setEditor((current) => (current ? { ...current, definition } : null));
    validate(null);
    setNotice("");
  }
  function putSaved(saved: StudioFlow) {
    setLibrary(
      (current) =>
        current && {
          ...current,
          flows: [...current.flows.filter((f) => f.id !== saved.id), saved].sort((a, b) =>
            a.name.localeCompare(b.name, "pt-BR"),
          ),
        },
    );
    open(saved, saved);
    setNotice("Rascunho salvo · revisão " + saved.revision + ".");
  }
  function save(asCopy = false) {
    if (!editor || invalidEntry || !editor.definition.name.trim()) return;
    void run(async (signal) => {
      const saved = await api.save(
        { ...editor.definition, name: editor.definition.name.trim() + (asCopy ? " (cópia)" : "") },
        asCopy ? null : editor.source,
        signal,
      );
      if (!signal.aborted) putSaved(saved);
    });
  }
  function prepare(flow: StudioFlow) {
    if (!library) return;
    validate(null);
    setReviewedFingerprint(library.active.fingerprint);
    review(flow);
    void run(async (signal) => {
      const res = await api.validate(flow.steps, signal);
      if (!signal.aborted) validate(res);
    });
  }
  const summary =
    library &&
    (library.active.source === "default"
      ? "Padrão do sistema"
      : library.active.source === "legacy"
        ? "Configuração existente"
        : "Revisão " + library.active.revision);
  const alerts = (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity="success" onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      {busy && <LinearProgress aria-label="Processando fluxo" />}
    </>
  );
  if (!library)
    return (
      <>
        {alerts}
        {!busy && error && (
          <Button onClick={() => setGeneration((n) => n + 1)}>Tentar novamente</Button>
        )}
      </>
    );
  const { active, flows } = library;
  const activeVersion = flows.find((f) => f.id === active.flowId && f.revision === active.revision);
  const isActiveRevision = (f: StudioFlow) =>
    active.flowId === f.id && active.revision === f.revision;
  const publishCurrent = !!activate && active.flowId === activate.id;
  const reviewLabel = (flow: StudioFlow) =>
    active.flowId === flow.id ? "Publicar alterações" : "Revisar e ativar";
  const reviewChanges = activate ? changedSteps(active, activate) : [];
  return (
    <div className="fs-library">
      {alerts}
      {botsEnabled && botError && (
        <Alert
          severity="warning"
          action={<Button onClick={() => reloadBots((n) => n + 1)}>Tentar novamente</Button>}
        >
          Falha ao carregar os gatilhos e os bots deste setor. {botError}
        </Alert>
      )}
      {httpEnabled && !simulating && (
        <div className="fs-actions">
          <Button variant="outlined" onClick={() => setEditingIntegrations(true)}>
            Integrações HTTP
          </Button>
        </div>
      )}
      {httpEnabled && integrationError && (
        <Alert
          severity="warning"
          action={<Button onClick={() => reloadIntegrations((count) => count + 1)}>Tentar novamente</Button>}
        >
          Falha ao carregar as integrações HTTP. {integrationError}
        </Alert>
      )}
      {httpEnabled && editingIntegrations && (
        <IntegrationsDialog
          api={api}
          catalog={integrations}
          onClose={() => setEditingIntegrations(false)}
          onRefresh={() => reloadIntegrations((count) => count + 1)}
        />
      )}
      {editor ? (
        simulating ? (
          <Simulator
            api={api}
            users={users}
            channels={
              botsEnabled && botSettings
                ? Array.from(
                    new Map(
                      botSettings.bots.map((b) => [
                        b.channelId,
                        { id: b.channelId, name: b.channelName },
                      ]),
                    ).values(),
                  )
                : []
            }
            onClose={() => simulate(false)}
            choices={[
              {
                id: "edit",
                label: "Edição atual · " + (editor.definition.name || "Sem nome"),
                definition: editor.definition,
              },
              ...(editor.source
                ? [
                    {
                      id: "saved",
                      label: "Rascunho salvo · revisão " + editor.source.revision,
                      definition: editor.source,
                    },
                  ]
                : []),
              { id: "active", label: "Em uso · " + active.name, definition: active },
            ]}
          />
        ) : (
          <>
            <div className="fs-section-title">
              <Button
                size="small"
                startIcon={<ArrowLeft size={16} />}
                onClick={closeEditor}
                disabled={busy}
              >
                Biblioteca de fluxos
              </Button>
              <small>
                {editor.source ? "Rascunho · revisão " + editor.source.revision : "Novo rascunho"}
                {dirty ? " · Alterações pendentes" : ""}
              </small>
            </div>
            <fieldset disabled={busy} className="fs-editor-body">
              <div className="fs-edit-header">
                <Field label="Nome do fluxo">
                  <input
                    value={editor.definition.name}
                    maxLength={191}
                    onChange={(e) => edit({ ...editor.definition, name: e.target.value })}
                    placeholder="Nome do fluxo"
                  />
                </Field>
                <div className="fs-actions">
                  <Button
                    startIcon={<Play size={15} />}
                    disabled={invalidEntry || !editor.definition.steps.length || busy}
                    onClick={() => simulate(true)}
                  >
                    Simular fluxo
                  </Button>
                  <Button
                    disabled={invalidEntry || busy}
                    onClick={() =>
                      void run(async (signal) => {
                        const res = await api.validate(editor.definition.steps, signal);
                        if (!signal.aborted) validate(res);
                      })
                    }
                  >
                    Validar
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<Save size={15} />}
                    disabled={
                      invalidEntry ||
                      busy ||
                      !editor.definition.name.trim() ||
                      (!dirty && !!editor.source)
                    }
                    onClick={() => save()}
                  >
                    Salvar rascunho
                  </Button>
                </div>
              </div>
              {conflict && (
                <div className="fs-actions">
                  <Button onClick={() => save(true)}>Salvar como cópia</Button>
                  {editor.source && (
                    <Button
                      onClick={() => {
                        const latest = flows.find((f) => f.id === editor.source?.id);
                        if (
                          latest &&
                          window.confirm("Substituir sua edição pela última revisão salva?")
                        )
                          open(latest, latest);
                      }}
                    >
                      Reabrir revisão atual
                    </Button>
                  )}
                </div>
              )}
              {validation && !activate && (
                <Alert severity={validation.valid ? "success" : "warning"}>
                  {validation.valid ? (
                    "Fluxo válido para ativação."
                  ) : (
                    <>
                      <strong>Revise as etapas indicadas.</strong>
                      <ul>
                        {validation.errors.map((err, i) => (
                          <li key={i}>{validationMessage(err)}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </Alert>
              )}
              {walletError && (
                <Alert
                  severity="warning"
                  action={
                    <Button onClick={() => reloadWallets((n) => n + 1)}>Tentar novamente</Button>
                  }
                >
                  Não foi possível carregar as carteiras.
                </Alert>
              )}
              <FlowEditor
                key={editorKey}
                steps={editor.definition.steps}
                types={[
                  ...library.stepTypes.filter((type) => type !== "START_BOT" || botsEnabled),
                  ...(httpEnabled && library.stepTypes.includes("QUERY") ? ["HTTP_QUERY"] : []),
                ]}
                api={api}
                fieldCatalog={library.fieldCatalog}
                integrations={httpEnabled ? integrations?.integrations ?? [] : []}
                users={users}
                wallets={wallets}
                bots={
                  botsEnabled && botSettings
                    ? botSettings.bots.map((b) => ({ id: b.botId, name: botLabel(b) }))
                    : []
                }
                onInvalid={setInvalidEntry}
                onChange={(steps) => edit({ ...editor.definition, steps })}
              />
              {editor.source && !dirty && !isActiveRevision(editor.source) && (
                <div className="fs-publish">
                  <p>
                    Revisão {editor.source.revision} salva para {sector.name}.
                  </p>
                  <Button variant="outlined" onClick={() => prepare(editor.source!)}>
                    {reviewLabel(editor.source)}
                  </Button>
                </div>
              )}
            </fieldset>
          </>
        )
      ) : (
        <>
          <section className="fs-active">
            <div className="fs-active-icon">
              <GitBranch size={23} />
            </div>
            <div className="fs-active-label">
              <small>Fluxo em uso</small>
              <h2>{active.name}</h2>
              <p>
                {summary} · {active.steps.length} etapas
              </p>
            </div>
            <div className="fs-actions">
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => open(active, activeVersion || null)}
              >
                Abrir fluxo em uso
              </Button>
            </div>
          </section>
          {botsEnabled && botSettings && (
            <section className="fs-panel fs-trigger-summary" aria-label="Gatilhos do setor">
              <div>
                <h3>Gatilhos de bot</h3>
                <p>
                  {botSettings.rules.length === 1
                    ? "1 gatilho configurado"
                    : botSettings.rules.length + " gatilhos configurados"}{" "}
                  em {sector.name}.
                </p>
              </div>
              <Button variant="outlined" onClick={() => setEditingTriggers(true)}>
                Configurar gatilhos
              </Button>
            </section>
          )}
          <div className="fs-section-title">
            <div>
              <h2>Biblioteca de fluxos</h2>
              <p>Rascunhos e revisões de {sector.name}.</p>
            </div>
            <Button
              variant="contained"
              startIcon={<Plus size={16} />}
              disabled={busy}
              onClick={() => open({ name: "", steps: [] }, null)}
            >
              Criar fluxo
            </Button>
          </div>
          {!flows.length ? (
            <div className="fs-empty fs-panel">Ainda não há fluxos salvos neste setor.</div>
          ) : (
            <ul className="fs-flow-list">
              {flows.map((flow) => (
                <li className="fs-flow-row" key={flow.id}>
                  <div>
                    <h3>{flow.name}</h3>
                    <small>
                      Revisão {flow.revision} · {flow.steps.length} etapas ·{" "}
                      {isActiveRevision(flow) ? "Em uso" : "Rascunho"}
                    </small>
                  </div>
                  <div className="fs-actions">
                    <Button
                      size="small"
                      startIcon={<Pencil size={15} />}
                      disabled={busy}
                      onClick={() => open(flow, flow)}
                    >
                      Editar
                    </Button>
                    <Button
                      size="small"
                      startIcon={<Copy size={15} />}
                      disabled={busy}
                      onClick={() => {
                        setDuplicate(flow);
                        setDuplicateName(flow.name + " (cópia)");
                      }}
                    >
                      Duplicar
                    </Button>
                    {!isActiveRevision(flow) && (
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={busy}
                        onClick={() => prepare(flow)}
                      >
                        {reviewLabel(flow)}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {botsEnabled && editingTriggers && botSettings && (
        <TriggerDialog
          initial={botSettings}
          api={api}
          sectorName={sector.name}
          onSaved={setBotSettings}
          onClose={() => setEditingTriggers(false)}
        />
      )}
      <Dialog
        open={!!duplicate}
        onClose={() => {
          if (!busy) setDuplicate(null);
        }}
        aria-labelledby="fs-copy-title"
      >
        <DialogTitle id="fs-copy-title">Duplicar fluxo</DialogTitle>
        <DialogContent>
          <Field label="Nome da cópia">
            <input
              value={duplicateName}
              onChange={(e) => setDuplicateName(e.target.value)}
              maxLength={191}
            />
          </Field>
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setDuplicate(null)}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={busy || !duplicateName.trim()}
            onClick={() => {
              if (duplicate)
                void run(async (signal) => {
                  const saved = await api.duplicate(duplicate, duplicateName.trim(), signal);
                  if (!signal.aborted) {
                    setDuplicate(null);
                    putSaved(saved);
                  }
                });
            }}
          >
            Duplicar
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!activate}
        onClose={() => {
          if (!busy) review(null);
        }}
        fullWidth
        maxWidth="sm"
        aria-labelledby="fs-review-title"
      >
        <DialogTitle id="fs-review-title">
          {publishCurrent ? "Publicar alterações no fluxo em uso" : "Revisar ativação"}
        </DialogTitle>
        {activate && (
          <DialogContent className="fs-review">
            <p>
              Novas mensagens de <strong>{sector.name}</strong> usarão{" "}
              <strong>{activate.name}</strong>, revisão {activate.revision}.
            </p>
            <p>
              O fluxo em uso é {active.name} · {summary}.
            </p>
            <h3>Mudanças nas etapas</h3>
            {reviewChanges.length ? (
              <ul>
                {reviewChanges.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p>As etapas são idênticas às do fluxo em uso.</p>
            )}
            {busy && <LinearProgress aria-label="Validando revisão" />}
            {error && <Alert severity="error">{error}</Alert>}
            {validation &&
              (validation.valid ? (
                <Alert severity="success">Revisão válida.</Alert>
              ) : (
                <Alert severity="warning">
                  <ul>
                    {validation.errors.map((line, i) => (
                      <li key={i}>{validationMessage(line)}</li>
                    ))}
                  </ul>
                </Alert>
              ))}
          </DialogContent>
        )}
        <DialogActions>
          <Button
            disabled={busy}
            onClick={() => {
              review(null);
              validate(null);
            }}
          >
            Cancelar
          </Button>
          <Button
            variant="contained"
            startIcon={<Check size={16} />}
            disabled={!activate || busy || !validation?.valid}
            onClick={() => {
              if (activate)
                void run(async (signal) => {
                  const data = await api.activate(activate, reviewedFingerprint, signal);
                  if (!signal.aborted) {
                    setLibrary(data);
                    review(null);
                    validate(null);
                    setNotice(
                      (publishCurrent ? "Alterações publicadas para " : "Fluxo ativado para ") +
                        sector.name +
                        ".",
                    );
                  }
                });
            }}
          >
            {publishCurrent ? "Publicar alterações" : "Ativar fluxo"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
