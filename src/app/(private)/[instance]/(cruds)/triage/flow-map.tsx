import {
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
import s from "./triage.module.css";

export const blockIcons = {
  message: MessageSquare,
  menu: List,
  question: CircleHelp,
  condition: GitBranch,
  hours: Clock3,
  handoff: Send,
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
        <button type="button" className={s.jump} onClick={() => onSelect(node.id)}>
          <CornerDownRight size={14} />
          {node.title || blockNames[node.type]}
        </button>
      );
    drawn.add(node.id);
    const Icon = blockIcons[node.type];
    return (
      <div>
        <button
          type="button"
          className={s.node}
          data-active={selected === node.id}
          data-issue={issues.has(node.id)}
          onClick={() => onSelect(node.id)}
        >
          <span className={s.nodeIcon} data-kind={node.type}>
            <Icon size={16} />
          </span>
          <span>
            <small>{blockNames[node.type]}</small>
            <strong>{node.title || "Etapa sem título"}</strong>
          </span>
          <ChevronRight size={15} />
        </button>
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
export function BlockPicker({ choose }: { choose: (t: BlockType) => void }) {
  return (
    <div className={s.picker}>
      {(Object.keys(blockNames) as BlockType[]).map((type) => {
        const Icon = blockIcons[type];
        return (
          <button key={type} onClick={() => choose(type)}>
            <Icon size={19} />
            {blockNames[type]}
          </button>
        );
      })}
    </div>
  );
}
