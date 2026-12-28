"use client";
import { useScheduleWindow } from "@/lib/components/schedule-picker/use-schedule-window";

import { useCallback, useEffect, useRef, useState } from "react";
import { RepurchaseDialog, parseRepurchaseError, type RepurchaseConfirmation, type RepurchasePrompt } from "@/lib/components/repurchase-dialog";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { scheduleHolidayError } from "@/lib/schedule-holiday-error";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import { dialogPaperSx } from "../../surface";
import { civilScheduleValue, scheduleFailureCode, scheduleOutcomeUnknown } from "../schedule-edit";
import type { TelephonyLookupOption, TelephonyMonitorItem } from "../types";
import TelephonyLookupDialog, { type LookupPageRequest } from "./lookup-dialog";

interface Props {
  instance: string;
  customer: Pick<TelephonyMonitorItem["customer"], "id" | "name">;
  renderDateHint?: (scheduledAt: string) => React.ReactNode;
  onClose: (refresh: boolean) => void;
  onSaved: () => void;
}

const fields = { campaigns: "Campanha", operators: "Operador" } as const;
type Field = keyof typeof fields;

export default function ScheduleCreateDialog({ instance, customer, renderDateHint, onClose, onSaved }: Props) {
  const [scheduledAt, setScheduledAt] = useState("");
  const [options, setOptions] = useState<Partial<Record<Field, TelephonyLookupOption>>>({});
  const [lookup, setLookup] = useState<Field | null>(null);
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState<RepurchasePrompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshOnClose, setRefreshOnClose] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => pendingRequest.current?.abort(), []);

  const loadOptions = useCallback(({ signal, ...params }: LookupPageRequest) => {
    if (!lookup) throw new Error("Selecione um campo para pesquisar.");
    return telephonyMonitorService.scheduleCreationOptions(lookup, params, signal);
  }, [lookup]);

  const closeLookup = () => {
    setLookup(null);
    window.requestAnimationFrame(() => document.getElementById(`schedule-create-${lookup}`)?.focus());
  };

  const close = () => {
    if (pendingRequest.current) return;
    if (lookup) closeLookup();
    else onClose(refreshOnClose);
  };

  const scheduleWindow = useScheduleWindow({
    value: options.operators ? scheduledAt : "", onChange: setScheduledAt, customerId: customer.id,
    operatorId: Number(options.operators?.id), disabled: saving,
  });

  const save = async (repurchase?: RepurchaseConfirmation) => {
    if (scheduleWindow.blocked || pendingRequest.current || refreshOnClose) return;
    const civil = civilScheduleValue(scheduledAt);
    const campaignId = Number(options.campaigns?.id);
    const operatorId = Number(options.operators?.id);
    if (!civil || !Number.isSafeInteger(campaignId) || campaignId < 1 ||
        !Number.isSafeInteger(operatorId) || operatorId < 1) {
      setError("Informe a data e a hora e selecione a campanha e o operador.");
      return;
    }
    const controller = new AbortController();
    pendingRequest.current = controller;
    setSaving(true);
    setError(null);
    try {
      await telephonyMonitorService.createSchedule(instance, customer.id,
        { scheduledAt: civil, campaignId, operatorId, ...(repurchase ? { repurchase } : {}) }, controller.signal);
      if (!controller.signal.aborted) onSaved();
    } catch (failure) {
      if (controller.signal.aborted) return;
      const rule = parseRepurchaseError(failure);
      if (rule) return setPrompt(rule);
      scheduleWindow.refresh();
      const holidayError = scheduleHolidayError(failure);
      if (holidayError) {
        setError(holidayError.message);
        return;
      }
      const unknown = scheduleOutcomeUnknown(failure);
      setRefreshOnClose(unknown || scheduleFailureCode(failure) === "TENANT_SCHEDULE_CREATE_PENDING");
      setError(unknown
        ? "Não foi possível confirmar a gravação. Atualize a lista e confira em Agendamentos antes de tentar novamente."
        : failure instanceof Error ? failure.message : "Não foi possível agendar a ligação.");
    } finally {
      pendingRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  const disabled = saving || refreshOnClose;
  const selected = lookup ? options[lookup] : undefined;
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close} aria-labelledby="schedule-create-title"
      slotProps={{ paper: { sx: dialogPaperSx } }}>
      <DialogTitle id="schedule-create-title">
        {lookup ? `Selecionar ${fields[lookup].toLocaleLowerCase("pt-BR")}` : "Agendar ligação"}
      </DialogTitle>
      {lookup ? (
        <TelephonyLookupDialog
          key={lookup}
          embedded
          title={fields[lookup]}
          multiple={false}
          allowEmpty={false}
          initialSelection={selected ? [selected] : []}
          selectionHint="Selecione uma opção e confirme."
          loadPage={loadOptions}
          onClose={closeLookup}
          onConfirm={([choice]) => {
            setOptions(current => ({ ...current, [lookup]: choice }));
            closeLookup();
          }}
        />
      ) : (
        <form onSubmit={event => { event.preventDefault(); void save(); }}>
          <DialogContent dividers className="space-y-4">
            <p className="font-medium">{customer.name?.trim() || `Cliente #${customer.id}`}</p>
            <TextField
              fullWidth required type="datetime-local" label="Data e hora"
              value={scheduledAt} onChange={event => setScheduledAt(event.target.value)}
              disabled={disabled} slotProps={{ inputLabel: { shrink: true } }}
            />
            {renderDateHint?.(scheduledAt)}
            {scheduleWindow.panel}
            {(["campaigns", "operators"] as const).map(field => (
              <div key={field} className="flex flex-wrap items-center justify-between gap-2">
                <span>{fields[field]}{options[field] && ` · ${options[field]?.label}`}</span>
                <Button id={`schedule-create-${field}`} variant="outlined" disabled={disabled}
                  onClick={() => setLookup(field)}>
                  Selecionar {fields[field].toLocaleLowerCase("pt-BR")}
                </Button>
              </div>
            ))}
            {error && <Alert severity="error">{error}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button disabled={saving} onClick={close}>{refreshOnClose ? "Fechar e atualizar lista" : "Cancelar"}</Button>
            <Button type="submit" variant="contained" disabled={disabled || scheduleWindow.blocked}>
              {saving ? "Agendando…" : "Agendar"}
            </Button>
          </DialogActions>
        </form>
      )}
      <RepurchaseDialog prompt={prompt} busy={saving} onCancel={() => setPrompt(null)}
        onConfirm={confirmation => { setPrompt(null); void save(confirmation); }} />
    </Dialog>
  );
}
