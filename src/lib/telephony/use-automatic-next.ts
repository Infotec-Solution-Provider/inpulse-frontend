import { useEffect, useRef, useState } from "react";
import type { useTelephony } from "./telephony-provider";
import type { CustomerTelephonySchedule } from "@/lib/sdk-local";

interface Candidate { scheduleId: number; number: string; dialedNumber: string; delaySeconds: number; schedule: CustomerTelephonySchedule }
interface Pending extends Candidate { operationId: string; finishedId: number; deadline: number }

export function useAutomaticNext(phone: ReturnType<typeof useTelephony>, identity: string, enabled: boolean) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dialing, setDialing] = useState<Candidate | null>(null);
  const revision = useRef(0);
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const seen = useRef(new Set<string>());
  const latest = useRef({ phone, enabled });
  latest.current = { phone, enabled };
  const callable = () => {
    const current = latest.current;
    return current.enabled && current.phone.enabled && current.phone.state.connection === "ready" &&
      !current.phone.busy && current.phone.operatorState?.enabled === true &&
      current.phone.operatorState.state === "available" && !current.phone.operatorState.pendingSync;
  };

  function cancel() {
    revision.current++;
    setPending(null);
  }

  useEffect(() => {
    seen.current.clear();
    setPending(null);
    setError(null);
    setDialing(null);
    return () => { revision.current++; };
  }, [identity]);

  const canDial = callable();
  useEffect(() => {
    if (!canDial) cancel();
  }, [canDial]);

  useEffect(() => {
    if (!pending) return;
    const sequence = revision.current;
    const tick = () => {
      if (sequence !== revision.current) return;
      if (!callable()) { cancel(); return; }
      const remaining = Math.max(0, Math.ceil((pending.deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining !== 0) return;
      cancel();
      const scope = identity;
      setDialing(pending);
      void latest.current.phone.dial(pending.number, pending.scheduleId, {
        operationId: pending.operationId, finishedId: pending.finishedId, dialedNumber: pending.dialedNumber,
      }).catch(failure => {
        if (scope === currentIdentity.current)
          setError(failure instanceof Error ? failure.message : "Não foi possível discar o próximo agendamento.");
      });
    };
    const timer = window.setInterval(tick, 150);
    tick();
    return () => window.clearInterval(timer);
  }, [pending]);

  async function afterFinish(operationId: string, finishedId: number) {
    if (seen.current.has(operationId)) return;
    seen.current.add(operationId);
    setDialing(null);
    if (!callable()) return;
    const sequence = ++revision.current;
    setError(null);
    try {
      const candidate = await latest.current.phone.runtime.request<Candidate | null>(
        `/telephony/next-dial?finishedId=${finishedId}`,
      );
      if (sequence !== revision.current || !callable() || !candidate) return;
      setSeconds(candidate.delaySeconds);
      setPending({ ...candidate, operationId, finishedId, deadline: Date.now() + candidate.delaySeconds * 1000 });
    } catch {
      if (sequence === revision.current) setError("Não foi possível conferir a próxima ligação. Use a discagem manual.");
    }
  }

  return { pending, dialing, seconds, error, cancel, afterFinish };
}
