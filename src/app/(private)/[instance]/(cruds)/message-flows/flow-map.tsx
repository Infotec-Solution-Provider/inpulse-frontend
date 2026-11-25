import { useId, useLayoutEffect, useMemo, useRef } from "react";
import { GitBranch, Route, UserRoundCheck, Search, Bot } from "lucide-react";
import type { Simulation, StudioStep } from "@/lib/services/message-flow-studio.service";
import { edgesOf, sorted, stepName, typeTitle } from "./step-model";

const cardW = 210,
  cardH = 66,
  col = 255,
  row = 133;
function layout(steps: StudioStep[]) {
  const byId = new Map(steps.map((s) => [s.stepNumber, s]));
  const levels = new Map<number, number>(),
    queue: number[] = [];
  function visit(id: number, depth: number) {
    if (!byId.has(id) || levels.has(id)) return;
    levels.set(id, depth);
    queue.push(id);
  }
  visit(1, 0);
  let cursor = 0,
    bottom = -1;
  for (const start of sorted(steps)) {
    visit(start.stepNumber, bottom + 1);
    while (cursor < queue.length) {
      const id = queue[cursor++],
        depth = levels.get(id)!;
      bottom = Math.max(bottom, depth);
      for (const { to } of edgesOf(byId.get(id)!)) visit(to, depth + 1);
    }
  }
  const groups = new Map<number, number[]>();
  for (const [id, level] of levels) {
    const ids = groups.get(level) || [];
    ids.push(id);
    groups.set(level, ids);
  }
  const width = Math.max(1, ...Array.from(groups.values(), (a) => a.length)) * col + 100;
  const points = new Map<number, { x: number; y: number }>();
  for (const [level, ids] of groups)
    ids.forEach((id, i) =>
      points.set(id, {
        x: width / 2 + (i - (ids.length - 1) / 2) * col,
        y: 22 + level * row,
      }),
    );
  return { width, height: Math.max(125, (bottom + 1) * row), points };
}

export default function FlowMap({
  steps,
  selected,
  onSelect,
  result,
}: {
  steps: StudioStep[];
  selected?: number | null;
  onSelect: (n: number) => void;
  result?: Simulation | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { width, height, points } = useMemo(() => layout(steps), [steps]);
  const viewport = useRef<HTMLDivElement>(null);
  const focus = points.get(selected ?? 1) ?? points.values().next().value;
  const focusX = focus?.x,
    focusY = focus?.y;
  useLayoutEffect(() => {
    const region = viewport.current;
    if (!region || focusX === undefined || focusY === undefined) return;
    const frameSelection = () => {
      region.scrollLeft = Math.max(0, focusX - region.clientWidth / 2);
      const top = region.scrollTop,
        bottom = top + region.clientHeight;
      if (focusY < top || focusY + cardH > bottom)
        region.scrollTop = Math.max(0, focusY - (region.clientHeight - cardH) / 2);
    };
    frameSelection();
    const observer = new ResizeObserver(frameSelection);
    observer.observe(region);
    return () => observer.disconnect();
  }, [focusX, focusY, width]);
  const taken = new Set(result?.trace.map((t) => t.stepNumber + "/" + t.nextStepNumber));
  const path = new Set(result?.trace.map((t) => t.stepNumber));
  if (!steps.length)
    return <p className="fs-empty">Adicione a primeira etapa para começar o mapa.</p>;
  return (
    <div
      ref={viewport}
      className="fs-map-scroll"
      role="region"
      aria-label="Mapa do fluxo"
      tabIndex={0}
    >
      <div className="fs-map" style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true" focusable="false">
          <defs>
            {["base", "taken"].map((kind) => (
              <marker
                key={kind}
                id={uid + kind}
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="3"
                orient="auto"
              >
                <path className={"fs-arrow-" + kind} d="M0,0 L6,3 L0,6 Z" />
              </marker>
            ))}
          </defs>
          {steps.flatMap((s) => {
            const from = points.get(s.stepNumber)!;
            const destinations = new Map<number, string[]>();
            for (const { to, label } of edgesOf(s)) {
              const labels = destinations.get(to) ?? [];
              labels.push(label);
              destinations.set(to, labels);
            }
            return [...destinations].flatMap(([to, labels], i) => {
              const label = labels.join(" / ");
              const target = points.get(to);
              if (!target) return [];
              const active = taken.has(s.stepNumber + "/" + to);
              const x = from.x,
                y = from.y + cardH,
                tx = target.x,
                ty = target.y - 2;
              const forward = ty > y;
              const side = Math.max(x, tx) + cardW / 2 + 15 + (i % 3) * 6;
              const d = forward
                ? "M " +
                  x +
                  " " +
                  y +
                  " C " +
                  x +
                  " " +
                  (y + 37) +
                  ", " +
                  tx +
                  " " +
                  (ty - 30) +
                  ", " +
                  tx +
                  " " +
                  ty
                : "M " +
                  x +
                  " " +
                  y +
                  " v 13 H " +
                  side +
                  " V " +
                  (ty - 12) +
                  " H " +
                  tx +
                  " V " +
                  ty;
              return (
                <g key={s.stepNumber + ":" + i}>
                  <path
                    d={d}
                    className={active ? "fs-edge taken" : "fs-edge"}
                    markerEnd={"url(#" + uid + (active ? "taken" : "base") + ")"}
                  />
                  {label !== "Seguinte" && (
                    <text
                      x={forward ? (x + tx) / 2 + 5 : side - 3}
                      y={forward ? (y + ty) / 2 + (i % 2 ? 12 : -3) : y + 27 + (i % 3) * 9}
                      textAnchor={forward ? "start" : "end"}
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            });
          })}
        </svg>
        {sorted(steps).map((step) => {
          const n = step.stepNumber,
            p = points.get(n)!;
          const Icon = ["ROUTER", "CONDITION", "CHECK_USER_ONLINE"].includes(step.type)
            ? GitBranch
            : step.type === "QUERY"
              ? Search
              : step.type === "AI_AGENT" || step.type === "START_BOT"
                ? Bot
                : ["ASSIGN", "SEND_TO_ADMIN", "SEND_TO_SECTOR_USER"].includes(step.type)
                  ? UserRoundCheck
                  : Route;
          return (
            <button
              type="button"
              key={n}
              className={
                "fs-node" + (path.has(n) ? " visited" : "") + (selected === n ? " selected" : "")
              }
              aria-pressed={selected === n}
              aria-label={
                "Etapa " + n + ", " + stepName(step) + (path.has(n) ? ", percorrida" : "")
              }
              style={{ left: p.x - cardW / 2, top: p.y, width: cardW, height: cardH }}
              onClick={() => onSelect(n)}
            >
              <Icon size={18} />
              <span>
                <small>
                  Etapa {n}
                  {step.enabled === false && " · Desligada"}
                  {path.has(n) && " · Percorrida"}
                </small>
                <strong title={typeTitle(step)}>{stepName(step)}</strong>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
