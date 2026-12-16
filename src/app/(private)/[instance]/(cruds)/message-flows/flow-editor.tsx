import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { ArrowDown, ArrowUp, GitFork, List, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { FlowField, Integration, NamedItem, Operator, StudioApi, StudioStep } from "@/lib/services/message-flow-studio.service";
import FlowMap from "./flow-map";
import { fieldsForStep, nativeFieldOptions } from "./flow-fields";
import { Field, StepForm } from "./step-form";
import { edgesOf, newStep, remapSteps, removeStep, sorted, stepName, titles } from "./step-model";

export default function FlowEditor({
  steps,
  types,
  users,
  wallets,
  bots,
  api,
  fieldCatalog,
  integrations,
  onChange,
  onInvalid,
}: {
  steps: StudioStep[];
  types: string[];
  users: Operator[];
  wallets: NamedItem[];
  bots: NamedItem[];
  api: StudioApi;
  fieldCatalog?: FlowField[];
  integrations: Integration[];
  onChange: (steps: StudioStep[]) => void;
  onInvalid: (invalid: boolean) => void;
}) {
  const [selected, setSelected] = useState<number | null>(
    () => sorted(steps)[0]?.stepNumber ?? null,
  );
  const [view, setView] = useState<"map" | "list">("map"),
    [adding, add] = useState(false),
    [removing, remove] = useState(false);
  const [kind, setKind] = useState("");
  const ordered = sorted(steps);
  const step = ordered.find((s) => s.stepNumber === selected) || ordered[0];
  const index = step ? ordered.indexOf(step) : -1;
  const nativeFields = useMemo(() => nativeFieldOptions(fieldCatalog ?? []), [fieldCatalog]);
  const fields = useMemo(
    () => step ? fieldsForStep(nativeFields, steps, step) : nativeFields,
    [nativeFields, steps, step],
  );
  const follow = (n: number) => setSelected(n);
  function move(delta: number) {
    const from = ordered[index].stepNumber;
    const to = ordered[index + delta].stepNumber;
    onChange(
      remapSteps(
        steps,
        new Map([
          [from, to],
          [to, from],
        ]),
      ),
    );
    setSelected(to);
  }
  return (
    <>
      <div className="fs-editor-grid">
        <section className="fs-panel">
          <div className="fs-panel-header">
            <h3>Etapas</h3>
            <div className="fs-actions">
              <div className="fs-view-switch" aria-label="Visualização das etapas">
                <button aria-pressed={view === "map"} onClick={() => setView("map")}>
                  <GitFork size={15} />
                  Mapa
                </button>
                <button aria-pressed={view === "list"} onClick={() => setView("list")}>
                  <List size={15} />
                  Lista
                </button>
              </div>
              <Button
                size="small"
                startIcon={<Plus size={16} />}
                onClick={() => {
                  add(true);
                  setKind(types.includes("ASSIGN") ? "ASSIGN" : types[0] || "");
                }}
              >
                Adicionar etapa
              </Button>
            </div>
          </div>
          {view === "map" ? (
            <FlowMap steps={steps} selected={step?.stepNumber} onSelect={follow} />
          ) : ordered.length ? (
            <ol className="fs-step-list">
              {ordered.map((s) => (
                <li key={s.stepNumber}>
                  <button
                    type="button"
                    aria-pressed={s.stepNumber === step?.stepNumber}
                    onClick={() => follow(s.stepNumber)}
                  >
                    <strong>
                      {s.stepNumber}. {stepName(s)}
                      {s.enabled === false ? " · Desligada" : ""}
                    </strong>
                    <small>
                      {edgesOf(s)
                        .map((e) => e.label + " → #" + e.to)
                        .join(" · ") || "Sem conexão explícita"}
                    </small>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="fs-empty">Adicione uma etapa para configurar o fluxo.</p>
          )}
        </section>
        <section className="fs-panel fs-inspector" aria-label="Configuração da etapa">
          {step ? (
            <>
              <Field label="Etapa selecionada">
                <select value={step.stepNumber} onChange={(e) => follow(Number(e.target.value))}>
                  {ordered.map((s) => (
                    <option key={s.stepNumber} value={s.stepNumber}>
                      {s.stepNumber}. {stepName(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <StepForm
                key={step.stepNumber + "-" + step.type}
                step={step}
                steps={steps}
                operators={users}
                wallets={wallets}
                bots={bots}
                api={api}
                fields={fields}
                nativeFields={nativeFields}
                integrations={integrations}
                onInvalid={onInvalid}
                onChange={(changed) =>
                  onChange(steps.map((s) => (s.stepNumber === step.stepNumber ? changed : s)))
                }
              />
              <div className="fs-actions">
                <Button
                  startIcon={<ArrowUp size={14} />}
                  size="small"
                  disabled={index <= 0}
                  onClick={() => move(-1)}
                >
                  Subir
                </Button>
                <Button
                  startIcon={<ArrowDown size={14} />}
                  size="small"
                  disabled={index >= ordered.length - 1}
                  onClick={() => move(1)}
                >
                  Descer
                </Button>
                <Button
                  size="small"
                  color="error"
                  startIcon={<Trash2 size={14} />}
                  onClick={() => remove(true)}
                >
                  Remover etapa
                </Button>
              </div>
            </>
          ) : (
            <p className="fs-empty">Selecione uma etapa para editar os campos e as conexões.</p>
          )}
        </section>
      </div>
      <Dialog
        open={adding}
        onClose={() => add(false)}
        fullWidth
        maxWidth="xs"
        aria-labelledby="fs-add-title"
      >
        <DialogTitle id="fs-add-title">Adicionar etapa</DialogTitle>
        <DialogContent>
          <Field label="Tipo de etapa">
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {titles[t] || t}
                </option>
              ))}
            </select>
          </Field>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => add(false)}>Cancelar</Button>
          <Button
            variant="contained"
            disabled={!kind}
            onClick={() => {
              const s = newStep(kind, steps);
              onChange([...steps, s]);
              setSelected(s.stepNumber);
              add(false);
            }}
          >
            Adicionar
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={removing} onClose={() => remove(false)} aria-labelledby="fs-remove-title">
        <DialogTitle id="fs-remove-title">Remover a etapa {step?.stepNumber}?</DialogTitle>
        <DialogContent>
          As conexões com esta etapa serão removidas do rascunho.
          {step?.stepNumber === 1 &&
            steps.length > 1 &&
            " A próxima etapa de entrada assumirá o número 1."}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => remove(false)}>Cancelar</Button>
          <Button
            color="error"
            onClick={() => {
              if (step) {
                const next = removeStep(steps, step.stepNumber);
                onChange(next);
                setSelected(next[Math.min(index, next.length - 1)]?.stepNumber ?? null);
              }
              remove(false);
            }}
          >
            Remover
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
