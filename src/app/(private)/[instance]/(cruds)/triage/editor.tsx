import { useEffect, useState } from "react";
import type {
  AgentCatalog,
  Block,
  BlockType,
  Detail,
  Definition,
  Issue,
  TriageApi,
} from "@/lib/services/triage.service";
import { BlockForm, Settings } from "./block-form";
import { BlockPicker, FlowMap } from "./flow-map";
import { changes, connect, exits, makeBlock, removeBlock } from "./graph";
import { Preview } from "./preview";
import { useDraft } from "./use-draft";
import s from "./triage.module.css";

type Tab = "Fluxo" | "Expediente e contingência" | "Testar conversa" | "Versões";
type Intent = { kind: "publish" | "pause" | "rollback"; versionId?: number };
export function Editor({
  api,
  initial,
  onChange,
  onLock,
  bindFlush,
}: {
  api: TriageApi;
  initial: Detail;
  onChange: (detail: Detail) => void;
  onLock: (locked: boolean) => void;
  bindFlush: (f: (() => Promise<Detail>) | null) => void;
}) {
  const model = useDraft(api, initial);
  const { detail, draft, edit, flush } = model,
    flow = draft.definition;
  const [tab, setTab] = useState<Tab>("Fluxo");
  const [selected, select] = useState(flow.entry);
  const [add, setAdd] = useState<{ id: string; key: string } | null | undefined>(undefined);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [validated, setValidated] = useState(false);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [agentCatalog, setAgentCatalog] = useState<AgentCatalog | null>(null);
  const [agentCatalogError, setAgentCatalogError] = useState(false);
  const [agentCatalogAttempt, retryAgentCatalog] = useState(0);
  useEffect(() => {
    onChange(detail);
  }, [detail, onChange]);
  useEffect(() => {
    onLock(busy || !!intent);
    return () => onLock(false);
  }, [busy, intent, onLock]);
  const [confirm, setConfirm] = useState<"delete" | "blank" | "template" | "reload" | null>(null);
  const node = flow.nodes.find((n) => n.id === selected);
  const needsAgents = tab === "Fluxo" && (add !== undefined || node?.type === "ai_agent");
  const source = add && flow.nodes.find((n) => n.id === add.id);
  const previousDestination =
    source && add && exits(source).find((edge) => edge.key === add.key)?.target;
  useEffect(() => {
    if (!needsAgents) return;
    let active = true;
    setAgentCatalog(null);
    setAgentCatalogError(false);
    api.agents(detail.channelId).then(
      (catalog) => {
        if (active) setAgentCatalog(catalog);
      },
      () => {
        if (active) setAgentCatalogError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, detail.channelId, needsAgents, agentCatalogAttempt]);
  const active = detail.versions.find((v) => v.id === detail.activeVersionId);
  const diff = changes(
    detail.activeDefinition
      ? { name: detail.activeName ?? "", definition: detail.activeDefinition }
      : null,
    draft,
  );
  useEffect(() => {
    bindFlush(flush);
    return () => bindFlush(null);
  }, [bindFlush, flush]);
  function change(definition: Definition) {
    setValidated(false);
    setIssues([]);
    edit({ ...draft, definition });
  }
  function update(b: Block) {
    change({ ...flow, nodes: flow.nodes.map((n) => (n.id === b.id ? b : n)) });
  }
  function insert(type: BlockType) {
    let block = makeBlock(type);
    const firstExit = exits(block)[0];
    if (previousDestination && firstExit)
      block = connect(block, firstExit.key, previousDestination);
    change({
      ...flow,
      entry: flow.entry || block.id,
      nodes: [
        ...flow.nodes.map((n) => (add && n.id === add.id ? connect(n, add.key, block.id) : n)),
        block,
      ],
    });
    select(block.id);
    setAdd(undefined);
  }
  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      if ((e as { cause?: { response?: { status?: number } } }).cause?.response?.status === 409) {
        model.markConflict();
        setIntent(null);
      }
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function validate() {
    const r = await api.validate(detail.channelId, flow);
    setIssues(r.issues);
    setValidated(true);
    return r.issues.length === 0;
  }
  function jump(i: Issue) {
    setTab(
      !i.nodeId && /schedule|timezone|fallback|timeout|maxInvalid/i.test(i.field)
        ? "Expediente e contingência"
        : "Fluxo",
    );
    if (i.nodeId) select(i.nodeId);
    setAdd(undefined);
  }
  async function applyIntent() {
    if (!intent) return;
    let saved = await flush();
    if (intent.kind === "publish" && saved.revision === 0) {
      saved = await api.save(detail.channelId, detail.botId, 0, draft);
      model.accept(saved);
    }
    const next = await api.action(
      detail.channelId,
      detail.botId,
      intent.kind,
      saved.revision,
      intent.versionId,
    );
    model.accept(next);
    setIntent(null);
    setTab("Versões");
  }
  function resetDefinition(blank: boolean) {
    const fresh = structuredClone(detail.template);
    if (blank) {
      fresh.nodes = [];
      fresh.entry = "";
    }
    change(fresh);
    select(fresh.entry);
    setAdd(undefined);
    setConfirm(null);
  }
  const operations: Record<string, string> = {
    PUBLISHED: "Publicação",
    ROLLED_BACK: "Reversão",
    PAUSED: "Pausa",
    GRANTED: "Acesso delegado",
    REVOKED: "Acesso revogado",
  };
  return (
    <div className={s.workspace}>
      <div className={s.bar}>
        <div>
          <h2>{draft.name || "Bot sem nome"}</h2>
          <small>
            {!active
              ? "Sem publicação"
              : `Versão ${active.number} · ${detail.paused ? "pausada" : "em atendimento"}`}
            {diff.length && active ? " · Há alterações no rascunho" : ""}
          </small>
        </div>
        <div className={s.actions}>
          <span role="status" className={s.muted}>
            {model.error
              ? "Falha ao salvar"
              : model.saving
                ? "Salvando…"
                : model.dirty
                  ? "Alterações pendentes"
                  : detail.revision
                    ? "Rascunho salvo"
                    : "Modelo inicial"}
          </span>
          <button
            disabled={busy || !!intent}
            onClick={() =>
              attempt(async () => {
                await validate();
              })
            }
          >
            Verificar fluxo
          </button>
          <button
            className={s.primary}
            disabled={
              busy || !!intent || model.conflict || (!!active && !detail.paused && !diff.length)
            }
            onClick={() =>
              attempt(async () => {
                if (await validate()) setIntent({ kind: "publish" });
              })
            }
          >
            Revisar publicação
          </button>
        </div>
      </div>
      {(error || model.error) && (
        <div role="alert" className={s.error}>
          {error || model.error}{" "}
          {model.conflict ? (
            <button onClick={() => setConfirm("reload")}>Recarregar revisão</button>
          ) : (
            model.error && (
              <button
                onClick={() =>
                  attempt(async () => {
                    await flush();
                  })
                }
              >
                Tentar salvar
              </button>
            )
          )}
        </div>
      )}
      {issues.length > 0 && (
        <div className={s.error} role="alert">
          <strong>Corrija o fluxo</strong>
          <ul>
            {issues.map((i, k) => (
              <li key={k}>
                <button onClick={() => jump(i)}>{i.message}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {validated && !issues.length && !intent && (
        <div role="status" className={s.notice}>
          Fluxo válido para este canal.
        </div>
      )}
      {intent && (
        <section className={s.notice} aria-label="Confirmar alteração">
          <h3>
            {intent.kind === "publish"
              ? "Publicar bot"
              : intent.kind === "pause"
                ? "Pausar novas entradas"
                : "Reativar versão anterior"}{" "}
            · {draft.name} · {detail.channelName}
          </h3>
          {intent.kind === "publish" && (
            <ul>
              {diff.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <p>
            {intent.kind === "pause"
              ? "Os fluxos e gatilhos que selecionam este bot deixarão de iniciá-lo."
              : "Os fluxos e gatilhos que selecionam este bot passarão a usar esta versão. Defina quando iniciá-lo em Fluxos de mensagens."}{" "}
            Conversas em andamento continuam na versão em que começaram.
          </p>
          <div className={s.actions}>
            <button disabled={busy} onClick={() => setIntent(null)}>
              Cancelar
            </button>
            <button className={s.primary} disabled={busy} onClick={() => attempt(applyIntent)}>
              {intent.kind === "publish"
                ? "Confirmar publicação"
                : intent.kind === "pause"
                  ? "Confirmar pausa"
                  : "Confirmar reversão"}
            </button>
          </div>
        </section>
      )}
      {confirm && (
        <section className={s.notice} aria-label="Confirmar edição">
          <p>
            {confirm === "delete"
              ? "Excluir a etapa e desvincular as saídas que apontam para ela?"
              : confirm === "reload"
                ? "Recarregar a revisão do servidor e descartar as alterações locais em conflito?"
                : "Substituir as etapas do rascunho? A versão publicada continuará em atendimento."}
          </p>
          <div className={s.actions}>
            <button onClick={() => setConfirm(null)}>Cancelar</button>
            <button
              onClick={() => {
                if (confirm === "delete" && node) {
                  change(removeBlock(flow, node.id));
                  select("");
                } else if (confirm === "reload") {
                  void attempt(model.reload);
                } else resetDefinition(confirm === "blank");
                setConfirm(null);
              }}
            >
              Confirmar
            </button>
          </div>
        </section>
      )}
      <fieldset
        disabled={busy || !!intent || !!confirm}
        style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "grid", gap: "1rem" }}
      >
        <div className={s.tabs} aria-label="Seções do bot">
          {(["Fluxo", "Expediente e contingência", "Testar conversa", "Versões"] as Tab[]).map(
            (t) => (
              <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
                {t}
              </button>
            ),
          )}
        </div>
        {tab === "Fluxo" && (
          <>
            <label>
              Nome do bot
              <input
                value={draft.name}
                maxLength={120}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            <div className={s.actions}>
              <button onClick={() => setAdd(null)}>Adicionar etapa</button>
              <button onClick={() => setConfirm("blank")}>Começar em branco</button>
              <button onClick={() => setConfirm("template")}>Usar modelo Vendas e Suporte</button>
            </div>
            <div className={s.layout}>
              <FlowMap
                flow={flow}
                selected={selected}
                onSelect={(id) => {
                  select(id);
                  setAdd(undefined);
                }}
                onAdd={(x) => setAdd(x ?? null)}
                issues={new Set(issues.flatMap((i) => (i.nodeId ? [i.nodeId] : [])))}
              />
              <section className={s.panel}>
                {add !== undefined ? (
                  <div className={s.fields}>
                    <h3>Adicionar etapa</h3>
                    <BlockPicker
                      choose={insert}
                      aiEnabled={agentCatalog?.enabled === true}
                      hasExistingDestination={Boolean(previousDestination)}
                    />
                    {agentCatalog?.enabled && previousDestination && (
                      <p>Para acionar um agente nesta saída, adicione a etapa separadamente e selecione-a como destino.</p>
                    )}
                    <button onClick={() => setAdd(undefined)}>Cancelar</button>
                  </div>
                ) : node ? (
                  <>
                    {issues
                      .filter((i) => i.nodeId === node.id)
                      .map((i, k) => (
                        <p key={k} className={s.error}>
                          {i.message}
                        </p>
                      ))}
                    <BlockForm
                      flow={flow}
                      node={node}
                      sectors={detail.sectors}
                      agentCatalog={agentCatalog}
                      update={update}
                      remove={() => setConfirm("delete")}
                      asEntry={() => change({ ...flow, entry: node.id })}
                    />
                  </>
                ) : (
                  <p>Selecione uma etapa no mapa para editá-la.</p>
                )}
                {needsAgents && agentCatalogError && (
                  <div role="alert" className={s.error}>
                    Não foi possível carregar os agentes de IA.{" "}
                    <button type="button" onClick={() => retryAgentCatalog((n) => n + 1)}>
                      Tentar novamente
                    </button>
                  </div>
                )}
                {needsAgents && !agentCatalog && !agentCatalogError && (
                  <p role="status">Carregando agentes de IA…</p>
                )}
                {needsAgents && agentCatalog?.enabled === false && add === undefined && (
                  <p>Os agentes de IA estão indisponíveis para este canal.</p>
                )}
                {needsAgents && agentCatalog?.enabled && !agentCatalog.agents.length && (
                  <p>Nenhum agente de IA ativo disponível para este canal.</p>
                )}
              </section>
            </div>
          </>
        )}
        {tab === "Expediente e contingência" && (
          <Settings flow={flow} sectors={detail.sectors} change={change} />
        )}
        {tab === "Testar conversa" && (
          <Preview api={api} detail={detail} draft={draft} issues={setIssues} />
        )}
        {tab === "Versões" && (
          <div className={s.fields}>
            <h3>Versões publicadas</h3>
            {!detail.versions.length && <p>Este bot ainda não tem uma versão publicada.</p>}
            <div className={s.list}>
              {detail.versions.map((v) => (
                <div key={v.id}>
                  <div>
                    <strong>
                      Versão {v.number} · {v.name}
                    </strong>
                    <br />
                    <small>
                      {new Date(v.createdAt).toLocaleString("pt-BR")} · Usuário #{v.createdBy}
                    </small>
                  </div>
                  {v.id === detail.activeVersionId && !detail.paused ? (
                    <button onClick={() => setIntent({ kind: "pause" })}>Pausar bot</button>
                  ) : (
                    <button onClick={() => setIntent({ kind: "rollback", versionId: v.id })}>
                      Ativar versão {v.number}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!!detail.history.length && (
              <>
                <h3>Histórico do bot</h3>
                <div className={s.list}>
                  {detail.history.map((a, i) => (
                    <div key={i}>
                      <span>
                        {operations[a.action] ?? a.action} · Usuário #{a.actorId}
                      </span>
                      <small>{new Date(a.createdAt).toLocaleString("pt-BR")}</small>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </fieldset>
    </div>
  );
}
