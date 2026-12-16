import { useEffect, useRef, useState } from "react";
import type { AutomaticNext } from "./browser-phone";
import type { QueueReservation, RuntimeOperatorState } from "./runtime-client";
import type { useTelephony } from "./telephony-provider";

interface Pending {
  reservation: QueueReservation;
  automatic?: AutomaticNext;
  deadline: number;
}

export function useAutomaticNext(
  phone: ReturnType<typeof useTelephony>,
  identity: string,
  enabled: boolean,
  onReservation?: (reservation: QueueReservation, open: boolean) => void,
) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const queued = useRef<Pending | null>(null);
  const revision = useRef(0);
  const mounted = useRef(false);
  const seen = useRef(new Set<string>());
  const latest = useRef({ phone, enabled, identity, onReservation });
  latest.current = { phone, enabled, identity, onReservation };

  const callable = (scheduleId?: number, checkedStatus?: RuntimeOperatorState) => {
    const current = latest.current;
    const status = checkedStatus ?? current.phone.operatorState;
    return current.enabled && current.phone.enabled && current.phone.state.connection === "ready" &&
      !current.phone.busy && !status?.activeCallId && !status?.pendingSync &&
      (status?.state === "available" || (scheduleId !== undefined &&
        status?.state === "pending" && status.pendingScheduleId === scheduleId));
  };

  function cancel() {
    revision.current++;
    queued.current = null;
    setPending(null);
  }

  function dialPending(current: Pending) {
    if (queued.current !== current || !mounted.current || latest.current.identity !== identity) return;
    const { reservation, automatic } = current;
    const scheduleId = reservation.schedule.CODIGO;
    if (!reservation.number || !reservation.dialedNumber || !callable(scheduleId)) { cancel(); return; }
    queued.current = null;
    setPending(null);
    const sequence = revision.current;
    void latest.current.phone.dial(reservation.number, scheduleId, automatic, reservation).catch((failure) => {
      if (mounted.current && latest.current.identity === identity && sequence === revision.current)
        setError(failure instanceof Error ? failure.message : "Não foi possível iniciar a próxima ligação.");
    });
  }

  function startReserved(reservation: QueueReservation, automatic?: AutomaticNext, checkedStatus?: RuntimeOperatorState) {
    if (reservation.resumed || !reservation.number || !reservation.dialedNumber ||
      !callable(reservation.schedule.CODIGO, checkedStatus)) return;
    const delay = reservation.delaySeconds ?? 0;
    if (!Number.isSafeInteger(delay) || delay < 0 || delay > 86400) {
      setError("Confira o intervalo configurado para a próxima ligação.");
      return;
    }
    revision.current++;
    setError(null);
    setSeconds(delay);
    const next = { reservation, automatic, deadline: Date.now() + (delay + 1) * 1000 };
    queued.current = next;
    setPending(next);
  }

  useEffect(() => {
    mounted.current = true;
    seen.current.clear();
    queued.current = null;
    setPending(null);
    setError(null);
    return () => {
      mounted.current = false;
      revision.current++;
    };
  }, [identity]);

  useEffect(() => {
    if (!pending) return;
    const { reservation, deadline } = pending;
    const scheduleId = reservation.schedule.CODIGO;
    const tick = () => {
      if (queued.current !== pending || !mounted.current || latest.current.identity !== identity) return;
      if (!callable(scheduleId)) { cancel(); return; }
      const untilDial = deadline - Date.now();
      if (untilDial > 0) setSeconds(Math.ceil(untilDial / 1000) - 1);
      else dialPending(pending);
    };
    const timer = window.setInterval(tick, 150);
    tick();
    return () => window.clearInterval(timer);
  }, [pending, identity]);

  async function afterFinish(operationId: string, finishedId: number): Promise<boolean> {
    if (seen.current.has(operationId)) return false;
    seen.current.add(operationId);
    const current = latest.current;
    if (!current.enabled || !current.phone.enabled || current.phone.busy || current.phone.state.connection !== "ready")
      return false;
    const sequence = ++revision.current;
    setError(null);
    try {
      const status = await current.phone.runtime.refreshState();
      if (!mounted.current || sequence !== revision.current || !callable(undefined, status)) return false;
      const reserved = await current.phone.runtime.reserveQueue({ operationId, mode: "automatic", finishedId });
      if (!reserved || !mounted.current || latest.current.identity !== identity) return false;
      const start = sequence === revision.current && callable(reserved.schedule.CODIGO, status);
      latest.current.onReservation?.(reserved, start);
      if (start && reserved.dialedNumber)
        startReserved(reserved, { operationId, finishedId, dialedNumber: reserved.dialedNumber }, status);
      return true;
    } catch (failure) {
      if (mounted.current && sequence === revision.current)
        setError(failure instanceof Error ? failure.message : "Não foi possível reservar a próxima ligação.");
      return false;
    }
  }

  return {
    pending, seconds, error, cancel, afterFinish, startReserved,
    dialNow: () => { if (queued.current) dialPending(queued.current); },
  };
}
