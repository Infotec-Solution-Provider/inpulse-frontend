import { useEffect, useRef, useState } from "react";
import { Alert, Button, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import dayjs from "dayjs";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { useAuthContext } from "@/app/auth-context";
import type { UnifiedSchedule } from "@/lib/sdk-local";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useWhatsappContext } from "../../../whatsapp-context";
import { civilScheduleValue, scheduleOutcomeUnknown } from "../../../monitor/telephony/schedule-edit";
import { SCHEDULE_TIME_ZONE } from "./schedule-query";

export default function WhatsappRescheduleDialog({ schedule, onClose, onSaved, onRefresh }: {
  schedule: UnifiedSchedule;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const { token } = useAuthContext();
  const { wppApi } = useWhatsappContext();
  const [scheduledAt, setScheduledAt] = useState(() => {
    const date = dayjs(schedule.scheduleAt);
    return date.isValid() ? date.tz(SCHEDULE_TIME_ZONE).format("YYYY-MM-DDTHH:mm:ss") : "";
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function save() {
    if (!token || request.current || unconfirmed) return;
    const civil = civilScheduleValue(scheduledAt);
    const date = civil ? dayjs.tz(civil, SCHEDULE_TIME_ZONE) : null;
    if (!date || !date.isValid() || date.valueOf() <= Date.now()) {
      setError("Informe uma data e hora futuras no horário de Brasília.");
      return;
    }
    if (date.valueOf() === Date.parse(schedule.scheduleAt)) {
      setError("Altere a data ou o horário antes de salvar.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError(null);
    try {
      wppApi.current.setAuth(token);
      await wppApi.current.reschedule(schedule.scheduleId, date.toISOString(), controller.signal);
      if (!controller.signal.aborted) onSaved();
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (scheduleOutcomeUnknown(failure)) setUnconfirmed(true);
        else setError(sanitizeErrorMessage(failure));
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function close() {
    if (!request.current) onClose();
  }

  return (
    <CrmDialog open onClose={close} fullWidth maxWidth="xs" aria-labelledby="agenda-whatsapp-reschedule">
      <DialogTitle id="agenda-whatsapp-reschedule">Reagendar WhatsApp</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {unconfirmed && <Alert severity="warning" sx={{ mb: 2 }}>
          A resposta da gravação não foi confirmada. Atualize a agenda e confira a data do retorno antes de tentar novamente.
        </Alert>}
        <TextField autoFocus fullWidth type="datetime-local" label="Data e hora do agendamento"
          value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)}
          disabled={saving || unconfirmed} slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }}
          helperText="Horário de Brasília." />
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={saving}>Fechar</Button>
        {unconfirmed
          ? <Button onClick={onRefresh} variant="outlined">Atualizar agenda</Button>
          : <Button onClick={() => void save()} disabled={saving || !token} variant="contained">
              {saving ? "Salvando…" : "Salvar agendamento"}
            </Button>}
      </DialogActions>
    </CrmDialog>
  );
}
