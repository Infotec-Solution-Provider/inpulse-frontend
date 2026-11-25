"use client";

import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, MenuItem, TextField,
} from "@mui/material";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CrmToolbar, OperationalIconButton, OperationalPanel, UiIcon } from "@/lib/ui-system";
import { EXPORT_LIMITS, exportCustomerView, readPresets, removePreset, savePreset, type ExportFormat } from "./api";
import type { NamedView, SavedView, Sort, ViewDefinition } from "./model";

interface Props {
  instance: string;
  definition: ViewDefinition;
  columnLabels: Record<string, string>;
  sortFields?: string[];
  total: number;
  exportDisabled?: boolean;
  builtIn?: NamedView;
  exportFilters?: Record<string, unknown>;
  onLayout: (columns: string[], sort: Sort | undefined) => void;
  onApply: (preset: ViewDefinition) => void;
}

const BUILT_IN_ID = "built-in";

type PresetAction = "create" | "edit" | "delete";

export default function ViewToolbar({
  instance, definition, columnLabels, sortFields, total, exportDisabled, builtIn, exportFilters,
  onLayout, onApply,
}: Props) {
  const [presets, setPresets] = useState<SavedView[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(true);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(builtIn ? BUILT_IN_ID : "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [columns, setColumns] = useState(definition.columns);
  const [sort, setSort] = useState(definition.sort);
  const [action, setAction] = useState<PresetAction>();
  const [name, setName] = useState("");
  const [dialogError, setDialogError] = useState("");
  const operation = useRef<AbortController | null>(null);
  const current = presets.find(({ id }) => id === selected);
  const effectiveSortFields = sortFields ?? Object.keys(columnLabels);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoadingPresets(true);
    void readPresets(instance, ctrl.signal)
      .then((items) => {
        if (!ctrl.signal.aborted) setPresets(items.filter((item) => item.view === definition.view));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError("Não foi possível carregar os presets da empresa.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingPresets(false);
      });
    return () => ctrl.abort();
  }, [instance, definition.view, reload]);

  useEffect(() => () => operation.current?.abort(), []);

  function selectPreset(id: string) {
    setSelected(id);
    const preset = id === BUILT_IN_ID ? builtIn : presets.find((item) => item.id === id);
    if (preset) onApply(preset);
  }

  function moveColumn(column: string, step: number) {
    setColumns((old) => {
      const from = old.indexOf(column);
      const to = from + step;
      if (from < 0 || to < 0 || to >= old.length) return old;
      const next = [...old];
      next.splice(from, 1);
      next.splice(to, 0, column);
      return next;
    });
  }

  function openAction(kind: PresetAction) {
    setName(kind === "create" ? "" : current?.name ?? "");
    setDialogError("");
    setAction(kind);
  }

  async function applyAction() {
    if (!action || busy) return;
    if (action !== "delete" && !name.trim()) return;
    if (action !== "create" && !current) return;
    const ctrl = new AbortController();
    operation.current = ctrl;
    setBusy(true);
    setDialogError("");
    setNotice("");
    try {
      if (action === "delete" && current) {
        await removePreset(instance, current.id, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setPresets((items) => items.filter((item) => item.id !== current.id));
        setSelected("");
        setNotice("Preset excluído.");
      } else {
        const saved = await savePreset(instance, { ...definition, name: name.trim() }, ctrl.signal, current && action === "edit" ? current.id : undefined);
        if (ctrl.signal.aborted) return;
        setPresets((items) => [...items.filter((item) => item.id !== saved.id), saved]);
        setSelected(saved.id);
        setNotice("Preset salvo para a empresa.");
      }
      setAction(undefined);
    } catch (cause) {
      if (!ctrl.signal.aborted) setDialogError(cause instanceof Error ? cause.message : "Falha ao alterar o preset.");
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }

  async function download(format: ExportFormat) {
    if (busy) return;
    setError("");
    setNotice("");
    const limit = EXPORT_LIMITS[format];
    if (total > limit) {
      setError(`O limite de ${format.toUpperCase()} é de ${limit.toLocaleString("pt-BR")} linhas. Aplique mais filtros.`);
      return;
    }
    const ctrl = new AbortController();
    operation.current = ctrl;
    setBusy(true);
    try {
      await exportCustomerView(
        instance, { ...definition, filters: exportFilters ?? definition.filters }, format, ctrl.signal,
      );
    } catch (cause) {
      if (!ctrl.signal.aborted) setError(cause instanceof Error ? cause.message : "Falha na exportação.");
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }

  const orderedChoices = [...columns, ...Object.keys(columnLabels).filter((column) => !columns.includes(column))];
  return (
    <div className="flex flex-col gap-2">
      <CrmToolbar>
        <TextField
          select size="small" label="Preset da empresa" value={selected}
          disabled={loadingPresets || busy}
          sx={{ minWidth: 210, flex: "1 1 210px", maxWidth: 320 }}
          onChange={(event) => selectPreset(event.target.value)}
        >
          <MenuItem value="">Sem preset</MenuItem>
          {builtIn && <MenuItem value={BUILT_IN_ID}>{builtIn.name}</MenuItem>}
          {presets.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
        </TextField>
        {selected && <Button
          size="small" disabled={loadingPresets || busy}
          onClick={() => selectPreset(selected)}
        >Reaplicar preset</Button>}
        <Button size="small" disabled={busy || loadingPresets} onClick={() => openAction("create")}>Salvar como preset</Button>
        {current && (
          <>
            <Button size="small" disabled={busy} onClick={() => openAction("edit")}>Atualizar preset</Button>
            <OperationalIconButton label="Excluir preset" tooltip="Excluir preset" disabled={busy} onClick={() => openAction("delete")}>
              <UiIcon name="delete" scale="toolbar" />
            </OperationalIconButton>
          </>
        )}
        <Button
          size="small" startIcon={<UiIcon name="sort" scale="toolbar" />}
          onClick={() => {
            setColumns(definition.columns);
            setSort(definition.sort);
            setLayoutOpen(true);
          }}
        >
          Colunas e ordenação
        </Button>
        <Button size="small" variant="outlined" disabled={busy || exportDisabled} onClick={() => void download("csv")}>Exportar CSV</Button>
        <Button size="small" variant="outlined" disabled={busy || exportDisabled} onClick={() => void download("pdf")}>Exportar PDF</Button>
      </CrmToolbar>
      {error && <Alert severity="error" onClose={() => setError("")} action={
        error.includes("carregar os presets") ? <Button color="inherit" onClick={() => { setError(""); setReload((n) => n + 1); }}>Tentar novamente</Button> : undefined
      }>{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}
      <OperationalPanel
        open={layoutOpen}
        title="Colunas e ordenação"
        onClose={() => setLayoutOpen(false)}
        footer={<>
          <Button onClick={() => setLayoutOpen(false)}>Cancelar</Button>
          <Button variant="contained" disabled={columns.length === 0} onClick={() => {
            onLayout(columns, sort);
            setLayoutOpen(false);
          }}>Aplicar</Button>
        </>}
      >
        <div className="flex flex-wrap gap-3">
          <TextField
            select label="Ordenar por" size="small" value={sort?.field ?? ""}
            sx={{ flex: "1 1 150px" }}
            onChange={(event) => setSort({ field: event.target.value, direction: sort?.direction ?? "asc" })}
          >
            {effectiveSortFields.map((field) => <MenuItem key={field} value={field}>{columnLabels[field]}</MenuItem>)}
          </TextField>
          <TextField
            select label="Direção" size="small" value={sort?.direction ?? "asc"}
            sx={{ flex: "1 1 120px" }}
            onChange={(event) => setSort({
              field: sort?.field ?? effectiveSortFields[0],
              direction: event.target.value === "desc" ? "desc" : "asc",
            })}
          >
            <MenuItem value="asc">Crescente</MenuItem>
            <MenuItem value="desc">Decrescente</MenuItem>
          </TextField>
        </div>
        <div className="mt-4 flex flex-col gap-1">
          {orderedChoices.map((column) => {
            const position = columns.indexOf(column);
            return (
              <div key={column} className="flex items-center justify-between gap-2">
                <FormControlLabel label={columnLabels[column]} control={
                  <Checkbox
                    size="small" checked={position >= 0}
                    disabled={position >= 0 && columns.length === 1}
                    onChange={(event) => setColumns((old) => event.target.checked ? [...old, column] : old.filter((item) => item !== column))}
                  />
                } />
                {position >= 0 && <div className="flex shrink-0">
                  <OperationalIconButton label={`Subir ${columnLabels[column]}`} tooltip="Subir" disabled={position === 0} onClick={() => moveColumn(column, -1)}>
                    <UiIcon icon={ChevronUp} />
                  </OperationalIconButton>
                  <OperationalIconButton label={`Descer ${columnLabels[column]}`} tooltip="Descer" disabled={position === columns.length - 1} onClick={() => moveColumn(column, 1)}>
                    <UiIcon icon={ChevronDown} />
                  </OperationalIconButton>
                </div>}
              </div>
            );
          })}
        </div>
      </OperationalPanel>
      <Dialog open={Boolean(action)} onClose={busy ? undefined : () => setAction(undefined)} fullWidth maxWidth="xs">
        <DialogTitle id="customer-view-preset-title">{action === "delete" ? "Excluir preset" : action === "edit" ? "Atualizar preset" : "Salvar como preset"}</DialogTitle>
        <form aria-labelledby="customer-view-preset-title" onSubmit={(event) => { event.preventDefault(); void applyAction(); }}>
          <DialogContent>
            {dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}
            {action === "delete" ? <p>Excluir “{current?.name}” para a empresa?</p> :
              <TextField autoFocus fullWidth label="Nome do preset" value={name} required
                slotProps={{ htmlInput: { maxLength: 80 } }} onChange={(event) => setName(event.target.value)} />}
          </DialogContent>
          <DialogActions>
            <Button disabled={busy} onClick={() => setAction(undefined)}>Cancelar</Button>
            <Button disabled={busy || (action !== "delete" && !name.trim())}
              type="submit" variant="contained" color={action === "delete" ? "error" : "primary"}>
              {action === "delete" ? "Excluir" : "Salvar"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </div>
  );
}
