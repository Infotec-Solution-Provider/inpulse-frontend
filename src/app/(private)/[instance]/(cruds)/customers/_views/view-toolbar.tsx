"use client";

import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControlLabel, ListItemIcon, Menu, MenuItem, TextField,
} from "@mui/material";
import { ChevronDown, ChevronRight, ChevronUp, Columns3, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CrmToolbar, OperationalIconButton, OperationalPanel, UiIcon } from "@/lib/ui-system";
import { CSV_EXPORT_LIMIT, exportCustomerView, readPresets, removePreset, savePreset, type ExportOptions } from "./api";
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
  leadingControls?: ReactNode;
  refreshControl: ReactNode;
  onLayout: (columns: string[], sort: Sort | undefined) => void;
  onApply: (preset: ViewDefinition) => void;
}

const BUILT_IN_ID = "built-in";
const PRESET_LOAD_ERROR = "Não foi possível carregar os filtros rápidos.";
const PRESET_ACTION_LABELS = {
  create: "Salvar como filtro rápido",
  edit: "Atualizar filtro rápido",
  delete: "Excluir filtro rápido",
} as const;
type PresetAction = keyof typeof PRESET_ACTION_LABELS;

export default function ViewToolbar({
  instance, definition, columnLabels, sortFields, total, exportDisabled, builtIn, exportFilters,
  leadingControls, refreshControl, onLayout, onApply,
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
  const [presetAnchor, setPresetAnchor] = useState<HTMLButtonElement | null>(null);
  const [exportAnchor, setExportAnchor] = useState<HTMLButtonElement | null>(null);
  const [choosingCsvFormat, setChoosingCsvFormat] = useState(false);
  const presetMenuId = useId();
  const exportMenuId = useId();
  const presetDialogId = useId();
  const operation = useRef<AbortController | null>(null);
  const current = presets.find(({ id }) => id === selected);
  const selectedName = selected === BUILT_IN_ID ? builtIn?.name : current?.name;
  const presetOptions = [
    { id: "", name: "Sem filtro rápido" },
    ...(builtIn ? [{ id: BUILT_IN_ID, name: builtIn.name }] : []),
    ...presets,
  ];
  const effectiveSortFields = sortFields ?? Object.keys(columnLabels);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoadingPresets(true);
    void readPresets(instance, ctrl.signal)
      .then((items) => {
        if (!ctrl.signal.aborted) setPresets(items.filter((item) => item.view === definition.view));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(PRESET_LOAD_ERROR);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingPresets(false);
      });
    return () => ctrl.abort();
  }, [instance, definition.view, reload]);

  useEffect(() => () => operation.current?.abort(), []);

  function selectPreset(id: string) {
    setPresetAnchor(null);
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
    setPresetAnchor(null);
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
        setNotice("Filtro rápido excluído.");
      } else {
        const saved = await savePreset(instance, { ...definition, name: name.trim() }, ctrl.signal, current && action === "edit" ? current.id : undefined);
        if (ctrl.signal.aborted) return;
        setPresets((items) => [...items.filter((item) => item.id !== saved.id), saved]);
        setSelected(saved.id);
        setNotice("Filtro rápido salvo.");
      }
      setAction(undefined);
    } catch (cause) {
      if (!ctrl.signal.aborted) setDialogError(cause instanceof Error ? cause.message : "Falha ao alterar o filtro rápido.");
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }

  function closeExportMenu() {
    setExportAnchor(null);
    setChoosingCsvFormat(false);
  }

  async function download(options: ExportOptions) {
    closeExportMenu();
    if (busy || exportDisabled) return;
    setError("");
    setNotice("");
    if (options.format === "csv" && total > CSV_EXPORT_LIMIT) {
      setError(`O limite de CSV é de ${CSV_EXPORT_LIMIT.toLocaleString("pt-BR")} linhas. Aplique mais filtros.`);
      return;
    }
    const ctrl = new AbortController();
    operation.current = ctrl;
    setBusy(true);
    try {
      await exportCustomerView(
        instance, { ...definition, filters: exportFilters ?? definition.filters }, options, ctrl.signal,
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
        <Box sx={{ display: "flex", flex: "1 1 24rem", minWidth: 0, flexWrap: "wrap", alignItems: "center", gap: 1 }}>
          <Button
            variant="outlined" size="small" aria-label="Filtro rápido"
            aria-haspopup="menu" aria-expanded={Boolean(presetAnchor)}
            aria-controls={presetAnchor ? presetMenuId : undefined}
            disabled={loadingPresets || busy}
            endIcon={<UiIcon icon={ChevronDown} scale="row" />}
            sx={{ maxWidth: "min(100%, 16rem)", textTransform: "none" }}
            onClick={(event) => setPresetAnchor(event.currentTarget)}
          >
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={selectedName}>
              {selectedName || "Filtro rápido"}
            </Box>
          </Button>
          {leadingControls}
        </Box>
        <Box sx={{ display: "flex", ml: "auto", flexShrink: 0, alignItems: "center", gap: 1 }}>
          {refreshControl}
          <OperationalIconButton
            label="Colunas e ordenação"
            onClick={() => {
              setColumns(definition.columns);
              setSort(definition.sort);
              setLayoutOpen(true);
            }}
          >
            <UiIcon icon={Columns3} scale="toolbar" style={{ color: "var(--ip-warning)" }} />
          </OperationalIconButton>
          <OperationalIconButton
            label="Exportar"
            disabled={busy || exportDisabled}
            aria-haspopup="menu"
            aria-expanded={Boolean(exportAnchor)}
            aria-controls={exportAnchor ? exportMenuId : undefined}
            onClick={(event) => setExportAnchor(event.currentTarget)}
          >
            <UiIcon icon={Download} scale="toolbar" style={{ color: "var(--ip-success)" }} />
          </OperationalIconButton>
        </Box>
        <Menu
          anchorEl={presetAnchor}
          open={Boolean(presetAnchor)}
          onClose={() => setPresetAnchor(null)}
          slotProps={{ list: { id: presetMenuId, "aria-label": "Filtro rápido" } }}
        >
          {presetOptions.map(({ id, name }) => (
            <MenuItem
              key={id} role="menuitemradio" aria-checked={selected === id}
              selected={selected === id} onClick={() => selectPreset(id)}
            >{name}</MenuItem>
          ))}
          <Divider />
          <MenuItem onClick={() => openAction("create")}>{PRESET_ACTION_LABELS.create}</MenuItem>
          {current && <MenuItem onClick={() => openAction("edit")}>{PRESET_ACTION_LABELS.edit}</MenuItem>}
          {current && <MenuItem onClick={() => openAction("delete")}>{PRESET_ACTION_LABELS.delete}</MenuItem>}
        </Menu>
        <Menu
          anchorEl={exportAnchor}
          open={Boolean(exportAnchor)}
          onClose={closeExportMenu}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{ list: { id: exportMenuId, "aria-label": choosingCsvFormat ? "Formato do CSV" : "Exportar" } }}
        >
          {choosingCsvFormat ? [
            <MenuItem key="comma" autoFocus onClick={() => void download({ format: "csv", csvDelimiter: "," })}>
              CSV padrão (vírgula)
            </MenuItem>,
            <MenuItem key="semicolon" onClick={() => void download({ format: "csv", csvDelimiter: ";" })}>
              CSV para Excel (ponto e vírgula)
            </MenuItem>,
            <MenuItem key="back" onClick={() => setChoosingCsvFormat(false)}>
              <ListItemIcon><UiIcon name="back" scale="row" /></ListItemIcon>
              Voltar
            </MenuItem>,
          ] : [
            <MenuItem key="csv" autoFocus onClick={() => setChoosingCsvFormat(true)}>
              <ListItemIcon sx={{ color: "success.main" }}><UiIcon icon={FileSpreadsheet} /></ListItemIcon>
              CSV
              <UiIcon icon={ChevronRight} scale="metadata" className="ml-auto" />
            </MenuItem>,
            <MenuItem key="pdf" onClick={() => void download({ format: "pdf" })}>
              <ListItemIcon sx={{ color: "error.main" }}><UiIcon icon={FileText} /></ListItemIcon>
              PDF
            </MenuItem>,
          ]}
        </Menu>
      </CrmToolbar>
      {error && <Alert severity="error" onClose={() => setError("")} action={
        error === PRESET_LOAD_ERROR ? <Button color="inherit" onClick={() => { setError(""); setReload((n) => n + 1); }}>Tentar novamente</Button> : undefined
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
      <Dialog open={Boolean(action)} onClose={busy ? undefined : () => setAction(undefined)} aria-labelledby={presetDialogId} fullWidth maxWidth="xs">
        <DialogTitle id={presetDialogId}>{action && PRESET_ACTION_LABELS[action]}</DialogTitle>
        <form onSubmit={(event) => { event.preventDefault(); void applyAction(); }}>
          <DialogContent>
            {dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}
            {action === "delete" ? <p>Excluir o filtro rápido “{current?.name}”?</p> :
              <TextField autoFocus fullWidth label="Nome do filtro rápido" value={name} required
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
