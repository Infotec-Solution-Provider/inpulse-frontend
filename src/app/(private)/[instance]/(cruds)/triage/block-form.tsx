import type { AgentCatalog, Block, Definition, Named } from "@/lib/services/triage.service";
import { blockNames, connect, exits } from "./graph";
import { BlockHelp } from "./block-help";
import s from "./triage.module.css";

export function SectorSelect({
  label,
  value,
  sectors,
  change,
}: {
  label: string;
  value?: number | null;
  sectors: Named[];
  change: (id: number | undefined) => void;
}) {
  return (
    <label>
      {label}
      <select value={value ?? ""} onChange={(e) => change(Number(e.target.value) || undefined)}>
        <option value="">Escolher setor</option>
        {sectors.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function AgentSelect({
  value,
  catalog,
  change,
}: {
  value?: number;
  catalog: AgentCatalog | null;
  change: (id: number | undefined) => void;
}) {
  const agents = catalog?.agents ?? [];
  const selectedAgentMissing = value != null && !agents.some((agent) => agent.id === value);
  const nameCounts = new Map<string, number>();
  for (const { name } of agents) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);

  return (
    <label>
      Agente de IA
      <select
        value={value ?? ""}
        disabled={!catalog?.enabled || !agents.length}
        onChange={(e) => change(Number(e.target.value) || undefined)}
      >
        <option value="">Escolher agente</option>
        {selectedAgentMissing && (
          <option value={value} disabled>
            Agente #{value}{catalog ? " indisponível" : ""}
          </option>
        )}
        {agents.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}{(nameCounts.get(name) ?? 0) > 1 ? ` (#${id})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
export function BlockForm({
  node,
  flow,
  sectors,
  agentCatalog,
  update,
  remove,
  asEntry,
}: {
  node: Block;
  flow: Definition;
  sectors: Named[];
  agentCatalog: AgentCatalog | null;
  update: (b: Block) => void;
  remove: () => void;
  asEntry: () => void;
}) {
  const values = flow.nodes.filter((n) => n.type === "question" || n.type === "menu");
  return (
    <div className={s.fields}>
      <div className={s.sectionTitle}>
        <span className={s.stepTitle}>
          {blockNames[node.type]}
          <BlockHelp type={node.type} />
        </span>
        {flow.entry === node.id && <small>Etapa inicial</small>}
      </div>
      <label>
        {node.type === "question" || node.type === "menu"
          ? "Título no resumo do atendente"
          : "Nome da etapa"}
        <input value={node.title} onChange={(e) => update({ ...node, title: e.target.value })} />
      </label>
      {["message", "menu", "question", "handoff"].includes(node.type) && (
        <label>
          Mensagem ao cliente{node.type === "handoff" ? " (opcional)" : ""}
          <textarea
            rows={3}
            value={node.text ?? ""}
            onChange={(e) => update({ ...node, text: e.target.value })}
          />
        </label>
      )}
      {node.type === "menu" && (
        <fieldset>
          <legend>Opções do cliente</legend>
          {node.options?.map((o, i) => (
            <div className={s.row} key={i}>
              <label>
                Opção {i + 1}
                <input
                  value={o.label}
                  onChange={(e) =>
                    update({
                      ...node,
                      options: node.options?.map((v, j) =>
                        i === j ? { ...v, label: e.target.value } : v,
                      ),
                    })
                  }
                />
              </label>
              <button
                aria-label={`Remover opção ${i + 1}`}
                onClick={() =>
                  update({ ...node, options: node.options?.filter((_, j) => j !== i) })
                }
              >
                Remover
              </button>
            </div>
          ))}
          <button
            onClick={() =>
              update({ ...node, options: [...(node.options ?? []), { label: "", next: "" }] })
            }
          >
            Adicionar opção
          </button>
        </fieldset>
      )}
      {node.type === "condition" && (
        <>
          <label>
            Resposta a verificar
            <select
              value={node.answerKey ?? ""}
              onChange={(e) => update({ ...node, answerKey: e.target.value })}
            >
              <option value="">Escolher pergunta ou menu</option>
              {values.map((n) => (
                <option key={n.id} value={n.answerKey || n.id}>
                  {n.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            É igual a
            <input
              value={node.equals ?? ""}
              onChange={(e) => update({ ...node, equals: e.target.value })}
            />
          </label>
        </>
      )}
      {node.type === "handoff" && (
        <SectorSelect
          label="Equipe de destino"
          value={node.sectorId}
          sectors={sectors}
          change={(sectorId) => update({ ...node, sectorId })}
        />
      )}
      {node.type === "ai_agent" && (
        <>
          <AgentSelect
            value={node.agentId}
            catalog={agentCatalog}
            change={(agentId) => update({ ...node, agentId })}
          />
          <p>Se o agente não puder assumir, a conversa segue para a equipe de contingência do bot.</p>
        </>
      )}
      {node.type === "hours" && (
        <p>A decisão usa a agenda semanal do canal, em Expediente e contingência.</p>
      )}
      {exits(node).map((edge) => (
        <label key={edge.key}>
          {edge.label}
          <select
            value={edge.target}
            onChange={(e) => update(connect(node, edge.key, e.target.value))}
          >
            <option value="">Escolher destino</option>
            {flow.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className={s.actions}>
        {flow.entry !== node.id && <button onClick={asEntry}>Usar como início</button>}
        <button className={s.danger} onClick={remove}>
          Excluir etapa
        </button>
      </div>
    </div>
  );
}
const days = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export function Settings({
  flow,
  sectors,
  change,
}: {
  flow: Definition;
  sectors: Named[];
  change: (flow: Definition) => void;
}) {
  const schedule = flow.schedule;
  return (
    <div className={s.fields}>
      <h3>Expediente e contingência</h3>
      <SectorSelect
        label="Equipe de contingência"
        sectors={sectors}
        value={flow.fallbackSectorId}
        change={(id) => change({ ...flow, fallbackSectorId: id ?? null })}
      />
      <div className={s.row}>
        <label>
          Minutos sem resposta
          <input
            type="number"
            min={1}
            value={flow.timeoutMinutes}
            onChange={(e) => change({ ...flow, timeoutMinutes: Number(e.target.value) })}
          />
        </label>
        <label>
          Respostas inválidas antes de encaminhar
          <input
            type="number"
            min={1}
            value={flow.maxInvalid}
            onChange={(e) => change({ ...flow, maxInvalid: Number(e.target.value) })}
          />
        </label>
      </div>
      <label>
        Fuso do expediente
        <input
          list="triage-zones"
          value={schedule.timezone}
          onChange={(e) => change({ ...flow, schedule: { ...schedule, timezone: e.target.value } })}
        />
        <datalist id="triage-zones">
          {[
            "America/Sao_Paulo",
            "America/Fortaleza",
            "America/Manaus",
            "America/Rio_Branco",
            "America/Belem",
            "America/Cuiaba",
            "America/Noronha",
            "UTC",
          ].map((z) => (
            <option key={z}>{z}</option>
          ))}
        </datalist>
      </label>
      <fieldset>
        <legend>Faixas de atendimento</legend>
        {schedule.days.map((d, i) => {
          function set(p: Partial<typeof d>) {
            change({
              ...flow,
              schedule: {
                ...schedule,
                days: schedule.days.map((v, j) => (j === i ? { ...v, ...p } : v)),
              },
            });
          }
          return (
            <div className={s.slot} key={i}>
              <select
                aria-label={`Dia da faixa ${i + 1}`}
                value={d.day}
                onChange={(e) => set({ day: Number(e.target.value) })}
              >
                {days.map((day, j) => (
                  <option key={day} value={j}>
                    {day}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Início da faixa ${i + 1}`}
                type="time"
                value={d.start}
                onChange={(e) => set({ start: e.target.value })}
              />
              <input
                aria-label={`Fim da faixa ${i + 1}`}
                type="time"
                value={d.end}
                onChange={(e) => set({ end: e.target.value })}
              />
              <button
                aria-label={`Excluir faixa ${i + 1}`}
                onClick={() =>
                  change({
                    ...flow,
                    schedule: { ...schedule, days: schedule.days.filter((_, j) => i !== j) },
                  })
                }
              >
                ×
              </button>
            </div>
          );
        })}
        <button
          onClick={() =>
            change({
              ...flow,
              schedule: {
                ...schedule,
                days: [...schedule.days, { day: 1, start: "08:00", end: "18:00" }],
              },
            })
          }
        >
          Adicionar faixa
        </button>
      </fieldset>
    </div>
  );
}
