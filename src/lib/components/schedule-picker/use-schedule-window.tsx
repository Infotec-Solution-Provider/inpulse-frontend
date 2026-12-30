"use client";

import { useEffect, useState } from "react";
import { Alert, Button } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import customersService from "@/lib/services/customers.service";
import { callWindowReason, civilTimeLabel, type ScheduleWindowInput, type ScheduleWindow } from "./window";

type Options = {
  value: string;
  onChange: (value: string) => void;
  customerId?: number | null;
  scheduleId?: number;
  operatorId?: number;
  disabled?: boolean;
};

// A response for a previous customer, operator or draft cannot enable the new save.
export function useScheduleWindow({ value, onChange, customerId, scheduleId, operatorId, disabled }: Options) {
  const { instance, user, token } = useAuthContext();
  const active = Boolean(instance && process.env.NEXT_PUBLIC_SCHEDULE_WINDOW_ENABLED_INSTANCES
    ?.split(",").some(name => name.trim() === instance));
  const scheduledAt = value.length === 16 ? value + ":00" : value;
  const [revision, refreshRevision] = useState(0);
  const refresh = () => refreshRevision(n => n + 1);
  const [result, setResult] = useState<{ key: string; data: ScheduleWindow | null }>();
  const key = JSON.stringify([instance, user?.CODIGO, customerId, scheduleId, operatorId, scheduledAt, revision]);
  const checkLocalTime = Boolean(active && customerId);
  const needed = Boolean(checkLocalTime && value);
  useEffect(() => {
    if (!needed || !customerId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const input: ScheduleWindowInput = { customerId, scheduledAt, scheduleId, operatorId };
      try {
        if (token) customersService.setAuth(token);
        const data = await customersService.scheduleWindow(input, controller.signal);
        if (!controller.signal.aborted) setResult({ key, data: data?.enabled ? data : null });
      } catch {
        if (!controller.signal.aborted) setResult({ key, data: null });
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, customerId, scheduledAt, operatorId, scheduleId, needed, token]);

  const data = result?.key === key ? result.data : undefined;
  const blocked = needed && data?.allowed !== true;
  let panel = null;
  if (needed) {
    if (data === undefined) panel = <p role="status">Conferindo horário do cliente e disponibilidade…</p>;
    else if (data === null) panel = <Alert severity="error">
      Não foi possível conferir o horário local.
      <Button onClick={refresh} disabled={disabled} size="small">Consultar novamente</Button>
    </Alert>;
    else panel = (
      <Alert severity={blocked || data.fallbackCount ? "warning" : "info"} role={blocked ? "alert" : "status"}>
        <div>CRM · {civilTimeLabel(scheduledAt)}{data.customerAt && <> · Cliente · {civilTimeLabel(data.customerAt)}</>}</div>
        {data.fallbackCount ? <div>Localização não identificada. Usamos o horário de Brasília.</div> : null}
        {blocked && <>
          <div>{callWindowReason(data.reason)}</div>
          {data.nextAt ? (
            <div>
              Próxima opção no CRM · {civilTimeLabel(data.nextAt)}
              {data.nextCustomerAt && <> · Cliente · {civilTimeLabel(data.nextCustomerAt)}</>}
              <div><Button variant="outlined" disabled={disabled} size="small"
                onClick={() => onChange(data.nextAt!.slice(0, 16))}>Usar este horário</Button></div>
            </div>
          ) : <div>Nenhuma alternativa encontrada. Confira o cadastro e os horários disponíveis.</div>}
          <Button onClick={refresh} size="small" disabled={disabled}>Consultar novamente</Button>
        </>}
      </Alert>
    );
  }
  const otherOperator = needed && Boolean(operatorId && operatorId !== user?.CODIGO);
  return { checkLocalTime, enabled: needed, otherOperator, blocked, panel, refresh };
}
