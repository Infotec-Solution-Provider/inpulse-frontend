"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  LinearProgress,
  Radio,
  RadioGroup,
  Tooltip,
  useMediaQuery,
} from "@mui/material";
import { CalendarClock, History as HistoryIcon, Settings as SettingsIcon } from "lucide-react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  Appointment,
  Options,
  Person,
  Rule,
  Settings,
} from "@/lib/sdk-local/schedule-transfers";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { StableResults } from "@/lib/ui-system/stable-results";
import LegacyHistory from "../crm-administration-history";
import type { CustomerOption } from "../advanced-customer-picker";
import { ScheduleSelection } from "./selection";
import { Distribution } from "./preview";
import { History } from "./history";
import { CoverageNotice, RequestState, useRead } from "./shared";
import { OperationNotice, useOperation } from "./operations";
import { failure, rules } from "./model";
import "./transfer.css";

function SettingsDialog({
  api,
  cancel,
  save,
}: {
  api: Client;
  cancel: () => void;
  save: (cfg: Settings) => void;
}) {
  const query = useRead(useCallback(() => api.scheduleTransfer({ action: "options" }), [api]));
  const narrow = useMediaQuery("(max-width: 599px)", { noSsr: true });
  const current = query.data?.settings;
  const [choice, setChoice] = useState<Rule>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const rule = choice ?? current?.rule;
  const canSave = !!current && !!rule && rule !== current.rule && !error && !busy;
  const locked = useRef(false);
  async function submit() {
    if (locked.current || !canSave) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const settings = await api.scheduleTransfer({
        action: "settings",
        rule,
        revision: current.revision,
      });
      save(settings);
    } catch (err) {
      setError(failure(err).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <CrmDialog
      open
      fullWidth
      maxWidth="sm"
      stableHeight={narrow ? 510 : 410}
      aria-labelledby="st-settings"
      onClose={() => {
        if (!busy) cancel();
      }}
    >
      <DialogTitle id="st-settings">Configurações da transferência</DialogTitle>
      <DialogContent sx={{ scrollbarGutter: "stable" }}>
        <StableResults
          loading={query.loading}
          refreshing={query.refreshing}
          label="Carregando configurações"
        >
          <RequestState query={query} />
          {current && (
            <div className="ip-coverage st-stack">
              <strong id="st-settings-rule">Ao finalizar o atendimento do substituto</strong>
              <RadioGroup
                aria-labelledby="st-settings-rule"
                value={rule}
                onChange={(_, v) => setChoice(v as Rule)}
              >
                {(["preserve", "company"] as const).map((value) => (
                  <FormControlLabel
                    key={value}
                    disabled={busy}
                    value={value}
                    control={<Radio size="small" />}
                    sx={{ my: 1, alignItems: "flex-start" }}
                    label={
                      <span className="st-stack">
                        {rules[value]}
                        <span className="st-meta">
                          {value === "preserve"
                            ? "Cada responsável mantém seus vínculos. O atendimento e a venda ficam em nome de quem atendeu."
                            : "O atendimento ou a venda pode transferir o cliente e outras ligações conforme a configuração da empresa."}
                        </span>
                      </span>
                    }
                  />
                ))}
              </RadioGroup>
              <Alert severity="info">
                Vale apenas para novas transferências da empresa. As já confirmadas mantêm a regra
                anterior.
              </Alert>
              {error && (
                <Alert severity="error">
                  {error} Feche e reabra a configuração para consultar a regra vigente.
                </Alert>
              )}
            </div>
          )}
        </StableResults>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={cancel}>
          Cancelar
        </Button>
        <Button disabled={!canSave} variant="contained" onClick={() => void submit()}>
          Salvar configuração
        </Button>
      </DialogActions>
    </CrmDialog>
  );
}

export default function ScheduleTransfers({
  api,
  storageKey,
  onLock,
  onDirty,
}: {
  api: Client;
  storageKey: string;
  onLock: (value: boolean) => void;
  onDirty?: (value: boolean) => void;
}) {
  const query = useRead(useCallback(() => api.scheduleTransfer({ action: "options" }), [api]));
  const [settings, setSettings] = useState<Settings | null>(null);
  const [source, setSource] = useState<Person | null>(null),
    [selected, setSelected] = useState<Appointment[]>([]);
  const [view, setView] = useState<"list" | "review">("list");
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [dialog, setDialog] = useState<"history" | "settings" | null>(null);
  const [revision, setRevision] = useState(0),
    [settingsNotice, setSettingsNotice] = useState(false);
  const [conflicts, setConflicts] = useState(new Map<number, string>());
  const op = useOperation(api, storageKey, ({ action, result }) => {
    setRevision((v) => v + 1);
    if (action === "confirm") {
      const reasons = new Map(
        result.items
          .filter((i) => i.status === "conflict")
          .map((i) => [i.id, i.reason || "Revisar destino"]),
      );
      const remaining = selected.filter((item) => reasons.has(item.id));
      setConflicts(reasons);
      setSelected(remaining);
      if (!remaining.length) setView("list");
    }
  });
  useCrmLeaveGuard(!!selected.length, op.busy, !!op.pending);
  useLayoutEffect(() => {
    onDirty?.(!!selected.length);
  }, [onDirty, selected.length]);
  useLayoutEffect(() => {
    onLock(op.blocked);
    return () => onLock(false);
  }, [op.blocked, onLock]);
  const options: Options | undefined = query.data && {
    ...query.data,
    settings: settings ?? query.data.settings,
  };
  function chooseSource(next: Person | null) {
    setSource(next);
    setCustomers([]);
    setSelected([]);
    setConflicts(new Map());
    op.clear();
  }
  function returnToList() {
    setRevision((v) => v + 1);
    setView("list");
  }
  function openDialog(next: "history" | "settings") {
    op.clear();
    setSettingsNotice(false);
    setDialog(next);
  }
  return (
    <div className="ip-coverage st-frame" style={{ position: "relative" }}>
      <div className="st-between st-pad">
        <div className="st-row">
          <CalendarClock size={19} aria-hidden />
          <h2>Transferência de agendamentos</h2>
        </div>
        <div className="st-row">
          <Button
            size="small"
            startIcon={<HistoryIcon size={16} />}
            variant="outlined"
            disabled={op.blocked || !options}
            onClick={() => openDialog("history")}
          >
            Histórico
          </Button>
          <Tooltip title="Configurações da transferência">
            <span>
              <IconButton
                size="small"
                aria-label="Configurações da transferência"
                disabled={op.blocked || !options}
                onClick={() => openDialog("settings")}
              >
                <SettingsIcon size={18} />
              </IconButton>
            </span>
          </Tooltip>
        </div>
      </div>
      {op.busy && (
        <LinearProgress
          aria-label="Processando"
          sx={{ position: "absolute", inset: "0 12px auto", height: 2 }}
        />
      )}
      {!dialog && <OperationNotice op={op} />}
      {settingsNotice && (
        <Alert severity="success" onClose={() => setSettingsNotice(false)}>
          Configuração salva para novas transferências.
        </Alert>
      )}
      {!options && (
        <StableResults
          loading={query.loading}
          refreshing={query.refreshing}
          label="Carregando opções de transferência"
        >
          <RequestState query={query} />
          {query.error && <LegacyHistory api={api} disabled={op.blocked} />}
        </StableResults>
      )}
      {options && (
        <>
          <CoverageNotice />
          <div hidden={view !== "list"}>
            <ScheduleSelection
              api={api}
              options={options}
              source={source}
              setSource={chooseSource}
              customers={customers}
              setCustomers={setCustomers}
              selected={selected}
              onSelect={setSelected}
              onReview={() => {
                op.clear();
                setSettingsNotice(false);
                setView("review");
              }}
              disabled={op.blocked}
              refresh={revision}
            />
          </div>
          {view === "review" && source && (
            <Distribution
              customers={customers}
              api={api}
              options={options}
              source={source}
              selected={selected}
              remove={(id) => {
                setSelected(selected.filter((row) => row.id !== id));
                if (selected.length === 1) returnToList();
              }}
              back={returnToList}
              submit={op.write}
              blocked={op.blocked}
              revision={revision}
              conflicts={conflicts}
            />
          )}
          {dialog === "settings" && (
            <SettingsDialog
              api={api}
              cancel={() => setDialog(null)}
              save={(cfg) => {
                setSettings(cfg);
                setSettingsNotice(true);
                setDialog(null);
                setRevision((v) => v + 1);
              }}
            />
          )}
          {dialog === "history" && (
            <History
              revision={revision}
              source={source}
              api={api}
              options={options}
              op={op}
              close={() => setDialog(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
