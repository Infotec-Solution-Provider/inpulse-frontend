"use client";

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  InputAdornment,
  MenuItem,
  TextField,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import { Funnel } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { FilterChipBar, OperationalIconButton, UiIcon, usePilotPortal } from "@/lib/ui-system";
import useInternalChatContext from "../../internal-context";
import { useWhatsappContext } from "../../whatsapp-context";
import useMonitorContext from "../context";
import { createInitialFilters } from "../filters-state";
import { appliedFilterLabels } from "../applied-filter-labels";
import type { MonitorFiltersState } from "../types";
import MonitorChannelPicker from "./channel-picker";
import { lastMessageChannelLabel } from "../channel-label";
import { MonitorRequestGate } from "../request-gate";
import { dialogPaperSx } from "../surface";

function FilterCheckbox({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
      style={{ color: "var(--ip-text)" }}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4"
        style={{ accentColor: "var(--ip-accent)" }}
      />
      {children}
    </label>
  );
}

function FilterDateRange({
  label,
  value,
  onChange,
}: {
  label: string;
  value: MonitorFiltersState["startedAt"];
  onChange: (value: MonitorFiltersState["startedAt"]) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="ip-muted mb-1 text-[13px] font-medium">{label}</legend>
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
        <TextField
          type="date"
          size="small"
          fullWidth
          label="De"
          value={value.from ?? ""}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { "aria-label": `${label}: de`, max: value.to || undefined },
          }}
          onChange={(event) => onChange({ ...value, from: event.target.value || null })}
        />
        <TextField
          type="date"
          size="small"
          fullWidth
          label="Até"
          value={value.to ?? ""}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { "aria-label": `${label}: até`, min: value.from || undefined },
          }}
          onChange={(event) => onChange({ ...value, to: event.target.value || null })}
        />
      </div>
    </fieldset>
  );
}

/** Filters set in the dialog; search and the quick filter have their own controls. */
function dialogFilterCount(filters: MonitorFiltersState): number {
  return [
    filters.user !== "all",
    filters.sectorId !== null,
    filters.unassignedOnly,
    filters.criticalWaitOnly,
    filters.lastMessageChannelId !== "all",
    filters.scheduledFor !== "all",
    filters.showBots,
    !filters.showOngoing || !filters.showFinished,
    filters.showOnlyScheduled,
    filters.showUnreadOnly,
    filters.showPendingResponseOnly,
    Object.values(filters.categories).some((visible) => !visible),
    ...[filters.startedAt, filters.finishedAt, filters.scheduledAt, filters.scheduledTo].map(
      (range) => !!range.from || !!range.to,
    ),
  ].filter(Boolean).length;
}

const sectionTitle = "ip-muted mb-3 text-[13px] font-semibold";

export default function MonitorFilters() {
  const {
    filters,
    appliedFilters,
    setFilters,
    applyFilters,
    hasUnappliedFilters,
    removeAppliedFilter,
    resetFilters,
    setFilterPanelOpen,
    viewMode,
    setViewMode,
    chats,
  } = useMonitorContext();
  const { users = [] } = useInternalChatContext();
  const { sectors } = useWhatsappContext();
  const dialogId = useId();
  const portal = usePilotPortal();
  const [open, setOpen] = useState(false);
  const [channelPicker, setChannelPicker] = useState(false);
  const [channelLabels, setChannelLabels] = useState<Record<number, string>>({});
  const channelTrigger = useRef<HTMLButtonElement>(null);
  const channelRequestGate = useRef(new MonitorRequestGate());
  const channelLabel = (id: number) =>
    channelLabels[id] ||
    lastMessageChannelLabel(
      chats.find((chat) => chat.operational?.lastMessageChannel?.id === id)?.operational,
    ) ||
    `Canal #${id}`;
  const sectorLabel = (id: number) => sectors.find((sector) => sector.id === id)?.name || `#${id}`;
  const returnToFilters = () => {
    setChannelPicker(false);
    requestAnimationFrame(() => channelTrigger.current?.focus());
  };
  // Draft when the dialog opened; cancelling restores it, discarding only dialog edits.
  const snapshot = useRef(filters);
  const update = <K extends keyof MonitorFiltersState>(key: K, value: MonitorFiltersState[K]) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const appliedCount = dialogFilterCount(appliedFilters);
  const chips = appliedFilterLabels(
    appliedFilters,
    (id) => users.find((user) => user.CODIGO === id)?.NOME || `Operador ${id}`,
    channelLabel,
    sectorLabel,
  ).map((item) => ({ ...item, onDelete: () => removeAppliedFilter(item.key) }));
  useEffect(() => {
    setFilterPanelOpen(open);
    return () => setFilterPanelOpen(false);
  }, [open, setFilterPanelOpen]);
  const openDialog = () => {
    snapshot.current = filters;
    setOpen(true);
    setChannelPicker(false);
  };
  const cancel = () => {
    setFilters(snapshot.current);
    setOpen(false);
    setChannelPicker(false);
  };

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
        aria-label="Filtros da monitoria"
        className="ip-toolbar ip-conversation-query"
      >
        <TextField
          size="small"
          className="ip-conversation-search"
          label="Pesquisar"
          placeholder="Nome, telefone, código ERP ou última mensagem"
          value={filters.searchText}
          onChange={(event) => update("searchText", event.target.value)}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <OperationalIconButton
                    type="submit"
                    label="Buscar"
                    tooltip={hasUnappliedFilters ? "Aplicar busca e ordenação" : "Buscar conversas"}
                    sx={{
                      color: hasUnappliedFilters ? "var(--ip-accent)" : undefined,
                      background: hasUnappliedFilters ? "var(--ip-accent-soft)" : undefined,
                    }}
                  >
                    <UiIcon name="search" scale="toolbar" />
                  </OperationalIconButton>
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 0 }}
        />
        <TextField
          select
          size="small"
          className="ip-conversation-sort"
          label="Ordenar por"
          value={filters.sortBy}
          sx={{ minWidth: 0 }}
          onChange={(event) =>
            update("sortBy", event.target.value as MonitorFiltersState["sortBy"])
          }
        >
          <MenuItem value="urgency">Urgência operacional</MenuItem>
          <MenuItem value="startedAt">Data de início</MenuItem>
          <MenuItem value="finishedAt">Data de finalização</MenuItem>
          <MenuItem value="lastMessage">Última mensagem</MenuItem>
          <MenuItem value="name">Nome</MenuItem>
          <MenuItem value="scheduledAt">Agendado para</MenuItem>
        </TextField>
        <OperationalIconButton
          className="ip-conversation-filter-trigger"
          label={
            appliedCount
              ? `Filtros, ${appliedCount} ${appliedCount === 1 ? "aplicado" : "aplicados"}`
              : "Filtros"
          }
          tooltip={appliedCount ? `Filtros (${appliedCount} aplicados)` : "Filtros"}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={openDialog}
        >
          <UiIcon icon={Funnel} scale="toolbar" />
          {appliedCount > 0 && <span className="ip-icon-action-count">{appliedCount}</span>}
        </OperationalIconButton>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          size="small"
          className="ip-conversation-view-switch"
          aria-label="Modo de visualização"
          onChange={(_event, value: "cards" | "compact" | null) => {
            if (value) setViewMode(value);
          }}
        >
          <Tooltip title="Lista compacta" describeChild>
            <ToggleButton value="compact" aria-label="Exibir lista compacta">
              <UiIcon name="list" scale="toolbar" />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="Cartões" describeChild>
            <ToggleButton value="cards" aria-label="Exibir cartões">
              <UiIcon name="cards" scale="toolbar" />
            </ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>
        <p
          role="status"
          className={
            hasUnappliedFilters && !open
              ? "basis-full text-[13px] text-[var(--ip-warning)]"
              : "sr-only"
          }
        >
          {hasUnappliedFilters
            ? "Há alterações de filtros para aplicar."
            : "Os filtros selecionados estão aplicados."}
        </p>
      </form>
      <FilterChipBar
        items={chips}
        onShowAll={openDialog}
        onClearAll={resetFilters}
        maxVisible={3}
      />
      <Dialog
        open={open}
        container={portal}
        maxWidth={false}
        aria-labelledby={`${dialogId}-title`}
        aria-describedby={channelPicker ? `${dialogId}-description` : undefined}
        onClose={(_event, reason) => {
          if (reason !== "backdropClick") cancel();
        }}
        slotProps={{
          paper: {
            id: dialogId,
            sx: {
              ...dialogPaperSx,
              m: 1.5,
              width: "min(680px, calc(100vw - 24px))",
              maxWidth: "none",
              maxHeight: "calc(100dvh - 24px)",
            },
          },
        }}
      >
        <Box
          component="header"
          sx={{ display: "flex", gap: 1, alignItems: "center", justifyContent: "space-between", px: { xs: 2, sm: 3 }, py: 1.5 }}
        >
          <h2 id={`${dialogId}-title`} className="ip-panel-title">
            {channelPicker ? "Canal da última mensagem" : "Filtros da monitoria"}
          </h2>
          <OperationalIconButton label="Fechar filtros" onClick={cancel} autoFocus>
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </Box>
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
          {channelPicker && (
            <p id={`${dialogId}-description`} className="ip-muted mb-3 text-sm">
              Canais inativos também podem ter histórico.
            </p>
          )}
          {channelPicker ? (
            <MonitorChannelPicker
              requestGate={channelRequestGate.current}
              value={filters.lastMessageChannelId}
              label={
                filters.lastMessageChannelId === "all"
                  ? "Todos os canais"
                  : channelLabel(filters.lastMessageChannelId)
              }
              onConfirm={(id, label) => {
                if (id !== "all") setChannelLabels((current) => ({ ...current, [id]: label }));
                update("lastMessageChannelId", id);
                returnToFilters();
              }}
            />
          ) : (
            <form
              id="conversation-monitor-filters"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters();
                setOpen(false);
              }}
              className="space-y-6"
            >
              <section aria-labelledby="monitor-filters-search">
                <h3 id="monitor-filters-search" className={sectionTitle}>
                  Busca, equipe e ordenação
                </h3>
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <Button
                    ref={channelTrigger}
                    className="sm:col-span-2"
                    variant="outlined"
                    onClick={() => setChannelPicker(true)}
                    sx={{
                      justifyContent: "space-between",
                      textAlign: "left",
                      overflowWrap: "anywhere",
                    }}
                    endIcon={<UiIcon name="search" scale="row" />}
                  >
                    Canal da última mensagem:{" "}
                    {filters.lastMessageChannelId === "all"
                      ? "Todos os canais"
                      : channelLabel(filters.lastMessageChannelId)}
                  </Button>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Buscar em"
                    className="sm:col-span-2"
                    value={filters.searchColumn}
                    onChange={(event) =>
                      update(
                        "searchColumn",
                        event.target.value as MonitorFiltersState["searchColumn"],
                      )
                    }
                  >
                    <MenuItem value="all">Todos os campos</MenuItem>
                    <MenuItem value="name">Nome</MenuItem>
                    <MenuItem value="phone">Telefone</MenuItem>
                    <MenuItem value="customer">Cliente ou código ERP</MenuItem>
                    <MenuItem value="message" sx={{ whiteSpace: "normal" }}>
                      Última mensagem ou descrição do agendamento
                    </MenuItem>
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Atendente / participante"
                    fullWidth
                    value={filters.user}
                    onChange={(event) =>
                      update(
                        "user",
                        event.target.value === "all" ? "all" : Number(event.target.value),
                      )
                    }
                  >
                    <MenuItem value="all">Todos</MenuItem>
                    {users.map((user) => (
                      <MenuItem key={user.CODIGO} value={user.CODIGO}>
                        {user.NOME}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Setor"
                    fullWidth
                    value={filters.sectorId ?? ""}
                    onChange={(event) =>
                      update("sectorId", event.target.value === "" ? null : Number(event.target.value))
                    }
                  >
                    <MenuItem value="">Todos os setores</MenuItem>
                    {filters.sectorId !== null && !sectors.some(({ id }) => id === filters.sectorId) && (
                      <MenuItem value={filters.sectorId}>{`Setor #${filters.sectorId}`}</MenuItem>
                    )}
                    {sectors.map((sector) => (
                      <MenuItem key={sector.id} value={sector.id}>
                        {sector.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Ordenar por"
                    value={filters.sortBy}
                    onChange={(event) =>
                      update("sortBy", event.target.value as MonitorFiltersState["sortBy"])
                    }
                  >
                    <MenuItem value="urgency">Urgência operacional</MenuItem>
                    <MenuItem value="startedAt">Data de início</MenuItem>
                    <MenuItem value="finishedAt">Data de finalização</MenuItem>
                    <MenuItem value="lastMessage">Última mensagem</MenuItem>
                    <MenuItem value="name">Nome</MenuItem>
                    <MenuItem value="scheduledAt">Agendado para</MenuItem>
                  </TextField>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Ordem"
                    value={filters.sortOrder}
                    onChange={(event) =>
                      update("sortOrder", event.target.value as MonitorFiltersState["sortOrder"])
                    }
                  >
                    <MenuItem value="desc">
                      {filters.sortBy === "urgency" ? "Mais urgentes primeiro" : "Decrescente"}
                    </MenuItem>
                    <MenuItem value="asc">
                      {filters.sortBy === "urgency" ? "Menos urgentes primeiro" : "Crescente"}
                    </MenuItem>
                  </TextField>
                </div>
              </section>

              <div className="grid gap-6 sm:grid-cols-2">
                <section aria-labelledby="monitor-filters-categories">
                  <h3 id="monitor-filters-categories" className={sectionTitle}>
                    Categorias
                  </h3>
                  {(
                    [
                      ["showCustomerChats", "Conversas com clientes"],
                      ["showInternalChats", "Conversas internas"],
                      ["showInternalGroups", "Grupos internos"],
                      ["showSchedules", "Agendamentos"],
                    ] as const
                  ).map(([key, label]) => (
                    <FilterCheckbox
                      key={key}
                      id={`monitor-${key}`}
                      checked={filters.categories[key]}
                      onChange={(checked) =>
                        setFilters((current) => ({
                          ...current,
                          categories: { ...current.categories, [key]: checked },
                        }))
                      }
                    >
                      {label}
                    </FilterCheckbox>
                  ))}
                </section>
                <section aria-labelledby="monitor-filters-situation">
                  <h3 id="monitor-filters-situation" className={sectionTitle}>
                    Situação
                  </h3>
                  {(
                    [
                      ["showBots", "Incluir bots"],
                      ["showOngoing", "Em andamento"],
                      ["showFinished", "Finalizados"],
                      ["unassignedOnly", "Sem atendente"],
                      ["criticalWaitOnly", "Espera crítica"],
                      ["showUnreadOnly", "Apenas não lidas"],
                      ["showPendingResponseOnly", "Apenas sem resposta"],
                    ] as const
                  ).map(([key, label]) => (
                    <FilterCheckbox
                      key={key}
                      id={`monitor-${key}`}
                      checked={filters[key]}
                      onChange={(checked) => update(key, checked)}
                    >
                      {label}
                    </FilterCheckbox>
                  ))}
                </section>
              </div>

              <section aria-labelledby="monitor-filters-period">
                <h3 id="monitor-filters-period" className={sectionTitle}>
                  Período da conversa
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FilterDateRange
                    label="Data de início"
                    value={filters.startedAt}
                    onChange={(value) => update("startedAt", value)}
                  />
                  <FilterDateRange
                    label="Data de finalização"
                    value={filters.finishedAt}
                    onChange={(value) => update("finishedAt", value)}
                  />
                </div>
              </section>

              <section aria-labelledby="monitor-filters-schedules">
                <h3 id="monitor-filters-schedules" className={sectionTitle}>
                  Agendamentos
                </h3>
                <div className="grid items-end gap-4 sm:grid-cols-2">
                  <FilterDateRange
                    label="Agendado no dia"
                    value={filters.scheduledAt}
                    onChange={(value) => update("scheduledAt", value)}
                  />
                  <FilterDateRange
                    label="Agendado para o dia"
                    value={filters.scheduledTo}
                    onChange={(value) => update("scheduledTo", value)}
                  />
                  <TextField
                    select
                    size="small"
                    label="Agendado para"
                    className="sm:col-span-2"
                    fullWidth
                    value={filters.scheduledFor}
                    onChange={(event) =>
                      update(
                        "scheduledFor",
                        event.target.value === "all" ? "all" : Number(event.target.value),
                      )
                    }
                  >
                    <MenuItem value="all">Qualquer atendente</MenuItem>
                    {users.map((user) => (
                      <MenuItem key={user.CODIGO} value={user.CODIGO}>
                        {user.NOME}
                      </MenuItem>
                    ))}
                  </TextField>
                </div>
                <div className="mt-2">
                  <FilterCheckbox
                    id="monitor-showOnlyScheduled"
                    checked={filters.showOnlyScheduled}
                    onChange={(checked) => update("showOnlyScheduled", checked)}
                  >
                    Apenas agendados
                  </FilterCheckbox>
                </div>
              </section>
            </form>
          )}
        </DialogContent>
        <DialogActions
          disableSpacing
          sx={{ flexWrap: "wrap", gap: 1, px: { xs: 2, sm: 3 }, py: 1.5 }}
        >
          {channelPicker ? (
            <>
              <Button onClick={returnToFilters}>Voltar aos filtros</Button>
              <Button type="submit" form="monitor-channel-picker" variant="contained">
                Usar canal
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={() =>
                  setFilters((current) => ({
                    ...createInitialFilters(),
                    searchText: current.searchText,
                    operationalStatus: current.operationalStatus,
                  }))
                }
                sx={{ mr: "auto" }}
              >
                Limpar
              </Button>
              <Button onClick={cancel}>Cancelar</Button>
              <Button
                type="submit"
                form="conversation-monitor-filters"
                variant="contained"
                startIcon={<UiIcon icon={Funnel} scale="row" />}
              >
                Aplicar filtros
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
