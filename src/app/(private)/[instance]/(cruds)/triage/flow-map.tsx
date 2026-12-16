import {
  Bot,
  CornerDownRight,
  GitBranch,
  MessageSquare,
  List,
  Clock3,
  Send,
  CircleHelp,
  ChevronRight,
  Plus,
} from "lucide-react";
import type { Block, BlockType, Definition } from "@/lib/services/triage.service";
import { blockNames, exits } from "./graph";
import { BlockHelp } from "./block-help";
import s from "./triage.module.css";

export const blockIcons = {
  message: MessageSquare,
  menu: List,
  question: CircleHelp,
  condition: GitBranch,
  hours: Clock3,
  handoff: Send,
  ai_agent: Bot,
};
export function FlowMap({
  flow,
  selected,
  onSelect,
  onAdd,
  issues,
}: {
  flow: Definition;
  selected: string;
  onSelect: (id: string) => void;
  onAdd: (from?: { id: string; key: string }) => void;
  issues: Set<string>;
}) {
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const drawn = new Set<string>();
  function branch(node: Block) {
    if (drawn.has(node.id))
      return (
        <span className={s.stepTitle}>
          <button type="button" className={s.jump} onClick={() => onSelect(node.id)}>
            <CornerDownRight size={14} />
            {node.title || blockNames[node.type]}
          </button>
          <BlockHelp type={node.type} />
        </span>
      );
    drawn.add(node.id);
    const Icon = blockIcons[node.type];
    return (
      <div>
        <div
          className={s.node}
          data-active={selected === node.id}
          data-issue={issues.has(node.id)}
        >
          <button type="button" className={s.stepAction} onClick={() => onSelect(node.id)}>
            <span className={s.nodeIcon} data-kind={node.type}>
              <Icon size={16} aria-hidden="true" />
            </span>
            <span className={s.nodeText}>
              <small>{blockNames[node.type]}</small>
              <strong>{node.title || "Etapa sem título"}</strong>
            </span>
          </button>
          <BlockHelp type={node.type} />
          <ChevronRight size={15} aria-hidden="true" />
        </div>
        {exits(node).map((edge) => {
          const target = byId.get(edge.target);
          return (
            <div className={s.branch} key={edge.key}>
              <div className={s.edge}>
                <span>{edge.label}</span>
                <button
                  aria-label={`Inserir etapa em ${node.title}, saída ${edge.label}`}
                  onClick={() => onAdd({ id: node.id, key: edge.key })}
                >
                  <Plus size={13} />
                </button>
              </div>
              {target ? (
                branch(target)
              ) : (
                <button className={s.jump} onClick={() => onAdd({ id: node.id, key: edge.key })}>
                  Adicionar destino
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }
  const root = byId.get(flow.entry);
  const tree = root ? branch(root) : null;
  const unconnected = flow.nodes.filter((n) => !drawn.has(n.id));
  return (
    <nav className={s.map} aria-label="Mapa da conversa">
      <span className={s.start}>Entrada do cliente</span>
      {tree || (
        <button className={s.jump} onClick={() => onAdd()}>
          Adicionar primeira etapa
        </button>
      )}
      {unconnected.length > 0 && (
        <>
          <h4>Etapas sem ligação com a entrada</h4>
          {unconnected.map((n) => (drawn.has(n.id) ? null : <div key={n.id}>{branch(n)}</div>))}
        </>
      )}
    </nav>
  );
}
export function BlockPicker({
  choose,
  aiEnabled,
  hasExistingDestination,
}: {
  choose: (t: BlockType) => void;
  aiEnabled: boolean;
  hasExistingDestination: boolean;
}) {
  const types = (Object.keys(blockNames) as BlockType[]).filter(
    (type) => type !== "ai_agent" || aiEnabled,
  );
  return (
    <div className={s.picker}>
      {types.map((type) => {
        const Icon = blockIcons[type];
        return (
          <div key={type} className={s.pickerItem}>
            <button
              type="button"
              className={s.stepAction}
              disabled={type === "ai_agent" && hasExistingDestination}
              onClick={() => choose(type)}
            >
              <Icon size={19} aria-hidden="true" />
              {blockNames[type]}
            </button>
            <BlockHelp type={type} />
          </div>
        );
      })}
    </div>
  );
}
