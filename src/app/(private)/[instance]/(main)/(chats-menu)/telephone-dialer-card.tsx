"use client";

import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { parseRepurchaseError } from "@/lib/components/repurchase-dialog";
import { useAuthContext } from "@/app/auth-context";
import customersService from "@/lib/services/customers.service";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { ChevronRight } from "lucide-react";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { UiIcon } from "@/lib/ui-system/icons";
import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel } from "@mui/material";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { toast } from "react-toastify";
import { useTelephony } from "@/lib/telephony/telephony-provider";
import { callPhaseLabels } from "@/lib/telephony/types";
import { useAutomaticNext } from "@/lib/telephony/use-automatic-next";
import type { InterruptedQueueCall, QueueReservation } from "@/lib/telephony/runtime-client";
import TelephoneAttendanceDrawer, { type TelephoneAttendanceWhatsappPane } from "./telephone-attendance-drawer";
import TelephoneFinishModal from "./telephone-finish-modal";
import { mapReservedTelephonySchedule, mapTelephonyQueuePreview, TelephoneQueueItem } from "./telephone-dialer.types";
import type { DialAgendaSchedule } from "./(schedules-modal)/schedule-actions";

export interface TelephoneAppointmentWorkspace {
  appointment: TelephoneQueueItem | null;
  host: HTMLDivElement | null;
  whatsappPane?: TelephoneAttendanceWhatsappPane;
  onOpen: (appointment: TelephoneQueueItem) => void;
  onClose: () => void;
}

export default function TelephoneDialerCard({
  workspace,
  onFinished,
  agendaDialRef,
}: {
  workspace?: TelephoneAppointmentWorkspace;
  onFinished?: () => void;
  agendaDialRef?: MutableRefObject<DialAgendaSchedule | null>;
} = {}) {
  const { token, instance, user, impersonating } = useAuthContext();
  const authenticated = Boolean(token);
  const identity = `${instance}:${user?.CODIGO ?? ""}`;
  const authScope = useRef({ instance, userId: user?.CODIGO, impersonating });
  authScope.current = { instance, userId: user?.CODIGO, impersonating };
  const { openModal } = useAppContext();
  const phone = useTelephony();
  const latestPhone = useRef(phone);
  latestPhone.current = phone;
  const [preview, setPreview] = useState<TelephoneQueueItem | null>(null);
  const [reservation, setReservation] = useState<QueueReservation | null>(null);
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [reservationError, setReservationError] = useState<string | null>(null);
  const [isReserving, setIsReserving] = useState(false);
  const [recovery, setRecovery] = useState<{
    key: string;
    call?: InterruptedQueueCall | null;
    error?: string;
  } | null>(null);
  const [recoveryRevision, setRecoveryRevision] = useState(0);
  const [confirmRecovery, setConfirmRecovery] = useState(false);
  const [isEndingRecovery, setIsEndingRecovery] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [phoneSelection, setPhoneSelection] = useState<{ appointmentId: number; phone: string }>();
  const [isStartingDial, setIsStartingDial] = useState(false);
  const [finishedCallId, setFinishedCallId] = useState<string | null>(null);
  const [resultFor, setResultFor] = useState<string | null>(null);
  const [pauseAfter, setPauseAfter] = useState(false);
  const cycle = useRef({ active: false, pauseAfter: false });
  const promptedCall = useRef<string | null>(null);
  const queueVersion = useRef(0);
  const mounted = useRef(false);
  const manualAttempt = useRef<string | null>(null);
  const agendaAttempt = useRef<{ identity: string; scheduleId: number; operationId: string } | null>(null);
  const acquiring = useRef(false);

  function showAppointment(item: TelephoneQueueItem) {
    if (workspace) workspace.onOpen(item);
    else setIsDrawerOpen(true);
  }

  function presentReservation(reserved: QueueReservation) {
    const item = mapReservedTelephonySchedule(reserved);
    showAppointment(item);
    if (!reserved.resumed && item.phoneOptions.length === 0) setResultFor(reserved.reservationId);
  }

  const automatic = useAutomaticNext(phone, identity, authenticated && !impersonating, (reserved, open) => {
    queueVersion.current++;
    setReservation(reserved);
    setIsLoadingQueue(false);
    setPreview(null);
    if (open) presentReservation(reserved);
  });

  const callIsCurrent = !phone.state.callId || phone.state.callId !== finishedCallId;
  const heldAppointment = useMemo(() => reservation ? mapReservedTelephonySchedule(reservation) : null, [reservation]);
  const nextAppointment = heldAppointment ?? preview;
  const appointment = workspace ? workspace.appointment : heldAppointment;
  const matchesCall = callIsCurrent && appointment != null && appointment.id === phone.state.scheduleId;
  const nextMatchesCall = callIsCurrent && nextAppointment != null && nextAppointment.id === phone.state.scheduleId;
  const isDialing = matchesCall && phone.busy;
  const startedAt = matchesCall ? phone.state.startedAt : null;
  const callStatusLabel = matchesCall ? callPhaseLabels[phone.state.phase] : reservation?.resumed ? "Atendimento reservado" : "Não iniciado";
  const dialedPhone = phoneSelection && appointment?.id === phoneSelection.appointmentId &&
    appointment.phoneOptions.some(({ phone }) => phone === phoneSelection.phone)
    ? phoneSelection.phone
    : matchesCall && appointment.phoneOptions.some(option => option.phone === phone.state.number)
      ? phone.state.number
      : appointment?.phone || "";
  const dialingProblem = reservation?.number === dialedPhone && !reservation.dialedNumber
    ? reservation.dialingProblem || "O ramal não consegue discar este número. Selecione outro telefone ou registre o resultado."
    : null;
  const closeAttendance = workspace?.onClose ?? (() => setIsDrawerOpen(false));
  const recoveryScheduleId = reservation?.resumed && !phone.busy && !matchesCall ? reservation.schedule.CODIGO : null;
  const recoveryKey = recoveryScheduleId === null ? null : `${identity}:${reservation?.reservationId}`;
  const currentRecovery = recoveryKey !== null && recovery?.key === recoveryKey ? recovery : null;
  const needsRecoveryCheck = recoveryKey !== null && currentRecovery?.call === undefined;

  const integrated = workspace !== undefined;
  useEffect(() => {
    if (integrated) setIsDrawerOpen(false);
  }, [integrated]);

  const reloadQueue = useCallback(async (signal?: AbortSignal) => {
    const version = ++queueVersion.current;
    const current = () => !signal?.aborted && version === queueVersion.current && mounted.current;
    if (!authenticated) {
      setPreview(null);
      setReservation(null);
      setIsLoadingQueue(false);
      return;
    }
    setIsLoadingQueue(true);
    setQueueError(null);
    try {
      const reserved = await phone.runtime.queueReservation(signal);
      if (!current()) return;
      setReservation(reserved ? { ...reserved, resumed: true } : null);
      if (reserved) {
        setPreview(null);
        return;
      }
      const next = await phone.runtime.queuePreview(signal);
      if (current()) setPreview(next ? mapTelephonyQueuePreview(next) : null);
    } catch (error) {
      if (!current()) return;
      setPreview(null);
      setQueueError(error instanceof Error ? error.message : sanitizeErrorMessage(error));
      throw error;
    } finally {
      if (current()) setIsLoadingQueue(false);
    }
  }, [phone.runtime, authenticated]);

  useEffect(() => {
    mounted.current = true;
    cycle.current = { active: false, pauseAfter: false };
    promptedCall.current = null;
    setPauseAfter(false);
    setResultFor(null);
    const controller = new AbortController();
    if (!impersonating) void reloadQueue(controller.signal).catch(() => undefined);
    else {
      setPreview(null);
      setReservation(null);
      setIsLoadingQueue(false);
    }
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [reloadQueue, identity, impersonating]);

  useEffect(() => {
    if (recoveryKey === null || recoveryScheduleId === null) return;
    const controller = new AbortController();
    setRecovery({ key: recoveryKey });
    void phone.runtime.interruptedQueueCall(recoveryScheduleId, controller.signal).then(
      (call) => {
        if (!controller.signal.aborted) setRecovery({ key: recoveryKey, call });
      },
      () => {
        if (!controller.signal.aborted)
          setRecovery({ key: recoveryKey, error: "Não foi possível conferir o estado da tentativa anterior." });
      },
    );
    return () => controller.abort();
  }, [phone.runtime, recoveryKey, recoveryRevision, recoveryScheduleId]);

  function stillSameOperator() {
    return mounted.current && authScope.current.instance === instance &&
      authScope.current.userId === user?.CODIGO && !authScope.current.impersonating;
  }

  function canDialNow(scheduleId?: number) {
    const current = latestPhone.current;
    const operator = current.operatorState;
    return current.enabled && current.state.connection === "ready" && !current.busy &&
      !operator?.activeCallId && !operator?.pendingSync &&
      (operator?.state === "available" || (scheduleId !== undefined &&
        operator?.state === "pending" && operator.pendingScheduleId === scheduleId));
  }

  const dialAgendaSchedule: DialAgendaSchedule = async (schedule) => {
    const { scheduleId, channel, contactPhone } = schedule;
    if (!token || impersonating || !stillSameOperator() || !latestPhone.current.enabled)
      throw new Error("A telefonia não está disponível para esta sessão.");
    if (acquiring.current) throw new Error("Aguarde a operação de telefonia em andamento.");
    if (latestPhone.current.state.connection !== "ready") throw new Error("Conecte o ramal para ligar.");
    const telephonySchedule = channel === "TELEFONIA";
    if ((reservation && (!telephonySchedule || reservation.schedule.CODIGO !== scheduleId)) ||
        (automatic.pending && (!telephonySchedule || automatic.pending.reservation.schedule.CODIGO !== scheduleId)))
      throw new Error("Conclua o atendimento reservado antes de ligar.");
    if (!canDialNow(telephonySchedule ? scheduleId : undefined))
      throw new Error("Verifique a disponibilidade do ramal e finalize o atendimento pendente antes de ligar.");

    acquiring.current = true;
    try {
      if (!telephonySchedule) {
        const digits = contactPhone?.replace(/\D/g, "") ?? "";
        if (digits.length < 10 || digits.length > 15) throw new Error("O agendamento não tem telefone válido.");
        const dialTarget = digits.length > 11 && (digits.startsWith("55") || contactPhone?.startsWith("+"))
          ? `+${digits}` : digits;
        await latestPhone.current.dial(dialTarget);
        return;
      }

      const previous = agendaAttempt.current;
      const operationId = previous?.identity === identity && previous.scheduleId === scheduleId
        ? previous.operationId : crypto.randomUUID();
      agendaAttempt.current = { identity, scheduleId, operationId };
      queueVersion.current++;
      automatic.cancel();
      let selected: QueueReservation | null;
      try {
        selected = await latestPhone.current.runtime.reserveQueue({ operationId, mode: "schedule", scheduleId });
        agendaAttempt.current = null;
      } catch (error) {
        const failure = error as { outcome?: string; status?: number };
        if (failure.outcome === "NOT_COMMITTED" || (failure.outcome !== "UNKNOWN" && failure.status && failure.status < 500))
          agendaAttempt.current = null;
        throw error;
      }
      if (!stillSameOperator()) throw new Error("A empresa ou o operador mudou. Reabra a agenda.");
      if (!selected || selected.schedule.CODIGO !== scheduleId)
        throw new Error("O agendamento não está mais disponível. Atualize a agenda.");
      setReservation(selected);
      setIsLoadingQueue(false);
      setPreview(null);
      presentReservation(selected);
      if (!selected.number || !selected.dialedNumber)
        throw new Error(selected.dialingProblem || "Confira os telefones do agendamento na ficha do discador.");
      if (selected.resumed) {
        const interrupted = await latestPhone.current.runtime.interruptedQueueCall(scheduleId);
        if (!stillSameOperator() || interrupted || latestPhone.current.operatorState?.state === "pending")
          throw new Error("Confira o atendimento reservado no discador antes de ligar novamente.");
      }
      if (!canDialNow(scheduleId)) throw new Error("O ramal deixou de estar disponível. Confira a reserva no discador.");
      cycle.current.active = false;
      await latestPhone.current.dial(selected.number, scheduleId, undefined, selected);
    } finally {
      acquiring.current = false;
    }
  };

  useEffect(() => {
    if (!agendaDialRef) return;
    agendaDialRef.current = dialAgendaSchedule;
    return () => { agendaDialRef.current = null; };
  });

  const startReservedDial = async (item: TelephoneQueueItem, number: string) => {
    if (!token || !item.reservationId || !number || !stillSameOperator()) return;
    setIsStartingDial(true);
    try {
      await latestPhone.current.dial(number, item.id, undefined, {
        reservationId: item.reservationId,
        minimumConversationSeconds: reservation?.minimumConversationSeconds,
      });
    } catch (err) {
      if (stillSameOperator()) toast.error(`Falha ao iniciar ligação: ${sanitizeErrorMessage(err)}`);
    } finally {
      if (stillSameOperator()) setIsStartingDial(false);
    }
  };

  const handleStartDial = () => {
    if (!appointment || !dialedPhone || dialingProblem || automatic.pending) return;
    cycle.current.active = true;
    return startReservedDial(appointment, dialedPhone);
  };

  function pauseCycleAfterCall(checked: boolean) {
    cycle.current.pauseAfter = checked;
    setPauseAfter(checked);
    if (checked && (!automatic.pending || automatic.pending.automatic)) automatic.cancel();
  }

  function cancelCountdown() {
    cycle.current.active = false;
    automatic.cancel();
  }

  async function handleOpenDrawer() {
    if (!token || impersonating || acquiring.current || (phone.busy && !heldAppointment)) return;
    if (heldAppointment) {
      showAppointment(heldAppointment);
      return;
    }
    const retrying = manualAttempt.current !== null;
    const operationId = manualAttempt.current ?? crypto.randomUUID();
    manualAttempt.current = operationId;
    queueVersion.current++;
    acquiring.current = true;
    setIsReserving(true);
    setReservationError(null);
    try {
      const reserved = await phone.runtime.reserveQueue({ operationId, mode: "manual" });
      if (!stillSameOperator()) return;
      manualAttempt.current = null;
      setQueueError(null);
      setPreview(null);
      if (!reserved) return;
      const acquired = retrying ? { ...reserved, resumed: true } : reserved;
      setReservation(acquired);
      presentReservation(acquired);
      if (!acquired.resumed) {
        cycle.current.active = true;
        automatic.startReserved(acquired);
      }
    } catch (failure) {
      if (!stillSameOperator()) return;
      const result = failure as { outcome?: string; status?: number };
      if (result.outcome === "NOT_COMMITTED" || (result.outcome !== "UNKNOWN" && result.status && result.status < 500))
        manualAttempt.current = null;
      setReservationError(failure instanceof Error ? failure.message : "Não foi possível reservar a próxima ligação.");
    } finally {
      acquiring.current = false;
      if (stillSameOperator()) setIsReserving(false);
    }
  }

  function refreshAfterFinish(operationId: string, appointmentId: number, recovered = false) {
    void (async () => {
      if (!recovered && cycle.current.active && !cycle.current.pauseAfter &&
        await automatic.afterFinish(operationId, appointmentId)) return;
      if (stillSameOperator()) {
        await reloadQueue();
        await latestPhone.current.refreshOperator();
      }
    })().catch(() => undefined);
  }

  async function endRecoveredCall() {
    if (!currentRecovery?.call || latestPhone.current.busy || isEndingRecovery) return;
    setIsEndingRecovery(true);
    try {
      await phone.runtime.endInterruptedQueueCall(currentRecovery.call);
      if (stillSameOperator()) {
        setConfirmRecovery(false);
        setRecovery({ key: currentRecovery.key, call: null });
        toast.success("Tentativa encerrada. Registre o resultado do atendimento.");
      }
    } catch (failure) {
      if (stillSameOperator()) toast.error(failure instanceof Error ? failure.message : "Não foi possível encerrar a tentativa.");
    } finally {
      if (stillSameOperator()) setIsEndingRecovery(false);
    }
  }

  const handleFinishAppointment = async (
    resultId: number,
    scheduleDate: string | undefined,
    operationId: string,
    finishedAt: string,
    extensions?: import("./telephone-dialer.types").TelephoneFinishExtensions,
  ) => {
    if (!appointment?.reservationId) return;
    if (phone.busy) throw new Error("Desligue a chamada antes de finalizar o atendimento.");

    if (!token) {
      throw new Error("Sessao invalida para finalizar atendimento.");
    }

    try {
      await phone.waitForSync();
      if (authScope.current.instance !== instance || authScope.current.userId !== user?.CODIGO)
        throw new Error("A empresa ou o usuário mudou. Releia a fila antes de finalizar.");
      const response = await customersService.finishTelephonySchedule(
        appointment.id,
        {
          operationId,
          resultId,
          scheduleDate,
          startedAt: startedAt || undefined,
          finishedAt: (matchesCall && phone.state.endedAt) || finishedAt,
          ...((matchesCall && phone.state.number) || dialedPhone
            ? { dialedPhone: (matchesCall && phone.state.number) || dialedPhone } : {}),
          ...(matchesCall && phone.state.callId ? { callId: phone.state.callId } : {}),
          ...extensions,
        },
        { instance, token },
      );
      if (authScope.current.instance !== instance || authScope.current.userId !== user?.CODIGO)
        return;
      if (matchesCall) setFinishedCallId(phone.state.callId ?? null);
      setReservation(null);
      setPhoneSelection(undefined);
      closeAttendance();
      onFinished?.();
      toast.success(response?.repurchaseRequestId
        ? `Atendimento finalizado. Solicitação de retorno #${response.repurchaseRequestId} enviada para aprovação.`
        : extensions?.blockApprovalRequired
        ? "Solicitação de bloqueio enviada para aprovação."
        : "Atendimento telefônico finalizado com sucesso.");
      refreshAfterFinish(operationId, appointment.id);
    } catch (err) {
      if (!parseRepurchaseError(err)) toast.error(`Falha ao finalizar atendimento: ${sanitizeErrorMessage(err)}`);
      throw err;
    }
  };

  const handleOpenFinishModal = () => {
    if (!appointment?.reservationId || needsRecoveryCheck || currentRecovery?.call || automatic.pending) return;
    automatic.cancel();
    setResultFor(null);
    if (matchesCall && phone.state.callId) promptedCall.current = phone.state.callId;

    openModal(
      <TelephoneFinishModal
        appointment={appointment}
        selectedPhone={dialedPhone}
        callId={matchesCall ? phone.state.callId || undefined : undefined}
        beforeV2Confirm={async () => {
          if (phone.busy) throw new Error("Desligue a ligação antes de finalizar.");
          await phone.waitForSync();
        }}
        onV2Committed={async (operationId, recovered, blockRequestId) => {
          if (matchesCall) setFinishedCallId(phone.state.callId ?? null);
          setReservation(null);
          setPhoneSelection(undefined);
          onFinished?.();
          closeAttendance();
          if (blockRequestId) toast.success(`Solicitação de bloqueio #${blockRequestId} enviada para aprovação.`);
          refreshAfterFinish(operationId, appointment.id, recovered);
        }}
        onConfirm={handleFinishAppointment}
        onCheckConfirmation={async (operationId) => {
          if (
            !token ||
            authScope.current.instance !== instance ||
            authScope.current.userId !== user?.CODIGO
          )
            throw new Error("Reabra a fila na sessão atual.");
          const response = await customersService.getTelephonyFinishStatus(
            appointment.id,
            operationId,
            { instance, token },
          );
          if (authScope.current.instance !== instance || authScope.current.userId !== user?.CODIGO)
            throw new Error("A sessão mudou. Releia a fila.");
          if (response.data.status === "applied") {
            if (matchesCall) setFinishedCallId(phone.state.callId ?? null);
            setReservation(null);
            setPhoneSelection(undefined);
            closeAttendance();
            onFinished?.();
            await reloadQueue();
            toast.success("Finalização confirmada. A fila foi atualizada.");
          }
          return response.data.status;
        }}
      />,
    );
  };

  const { callId, endedAt, startedAt: phoneStartedAt, scheduleId } = phone.state;
  const releaseDelay = reservation?.releaseDelaySeconds ?? 0;
  useEffect(() => {
    const reservedId = heldAppointment?.reservationId;
    if (!reservedId || heldAppointment.id !== scheduleId || !callIsCurrent || phone.busy ||
      !callId || !phoneStartedAt || !endedAt || releaseDelay <= 0 || promptedCall.current === callId) return;
    const run = () => {
      if (promptedCall.current === callId) return;
      promptedCall.current = callId;
      showAppointment(heldAppointment);
      setResultFor(reservedId);
    };
    const timer = window.setTimeout(run, Math.max(0, Date.parse(endedAt) + releaseDelay * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [heldAppointment, scheduleId, callIsCurrent, phone.busy, callId, phoneStartedAt, endedAt, releaseDelay, workspace?.onOpen]);

  useEffect(() => {
    if (resultFor !== null && appointment?.reservationId === resultFor && !phone.busy)
      handleOpenFinishModal();
  });

  const renderNextCall = () => {
    if (isLoadingQueue || isReserving) {
      return (
        <section
          aria-label="Próxima ligação"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-summary"
          role="status"
        >
          <h2>Próxima ligação</h2>
          <span>{isReserving ? "Reservando…" : "Carregando…"}</span>
        </section>
      );
    }

    const canReserve = Boolean(token) && !impersonating &&
      (Boolean(heldAppointment) || (!phone.busy && phone.operatorState?.state !== "paused"));
    const wouldDial = !heldAppointment && canDialNow();
    const action = heldAppointment ? "Abrir atendimento reservado" :
      wouldDial ? "Reservar e ligar · iniciar ciclo ativo" : "Reservar próxima ligação";
    const problem = reservationError || queueError;

    if (!nextAppointment) {
      return (
        <section
          aria-label="Próxima ligação"
          data-queue-state={problem ? "error" : undefined}
          className="ip-attendance-next-call attendance-next-call"
        >
          <div>
            <h2>Próxima ligação</h2>
            {problem ? <p role="alert">{problem}</p> :
              <span>{phone.operatorState?.state === "paused" ? "Operação em pausa" : "Sem prévia da fila"}</span>}
          </div>
          <Button size="small" disabled={!canReserve} onClick={() => void handleOpenDrawer()}>
            {action}
          </Button>
          {queueError && <Button size="small" onClick={() => void reloadQueue().catch(() => undefined)}>
            Atualizar fila
          </Button>}
        </section>
      );
    }

    return (
      <>
        {problem && <p role="alert">{problem}</p>}
        <button
          type="button"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-open"
          aria-label={heldAppointment ? `${action}: ${nextAppointment.contactName}` : action}
          disabled={!canReserve}
          onClick={() => void handleOpenDrawer()}
        >
          <span className="attendance-next-call-copy">
            <span className="attendance-next-call-label">
              {heldAppointment ? "Ligação reservada" : "Próxima ligação · prévia"}
              {nextMatchesCall ? ` · ${callPhaseLabels[phone.state.phase]}` : ""}
            </span>
            <span className="attendance-next-call-meta">{action}</span>
            <strong title={nextAppointment.contactName}>{nextAppointment.contactName}</strong>
            {nextAppointment.customerName &&
              nextAppointment.customerName !== nextAppointment.contactName && (
                <span className="attendance-next-call-customer" title={nextAppointment.customerName}>
                  {nextAppointment.customerName}
                </span>
              )}
            <span className="attendance-next-call-meta" title={nextAppointment.campaignName}>
              {nextAppointment.campaignName} · #{nextAppointment.campaignClientId}
            </span>
            {nextMatchesCall && phone.state.dialedNumber && <span>Número discado: {phone.state.dialedNumber}</span>}
          </span>
          <UiIcon icon={ChevronRight} scale="row" />
        </button>
      </>
    );
  };

  const recoveryReason = currentRecovery?.call ? "Encerre a tentativa interrompida antes de continuar." :
    needsRecoveryCheck ? currentRecovery?.error || "Conferindo a tentativa anterior…" : null;
  const callUnavailableReason = recoveryReason || dialingProblem || (!dialedPhone ? "A agenda não tem telefone válido. Você pode registrar o resultado."
    : automatic.pending ? "Aguardando o intervalo para discar o número reservado."
    : phone.state.connection !== "ready" ? "Conecte o ramal no discador para ligar."
    : phone.busy ? "Encerre a ligação atual antes de discar."
    : phone.operatorState?.state === "paused" ? "Retome o atendimento para ligar."
    : null);

  const classicDrawerOpen = !workspace && isDrawerOpen && Boolean(appointment?.reservationId);
  const cycleControls = (
    <>
      {phone.enabled && !impersonating && <FormControlLabel
        sx={{ marginLeft: 0, marginRight: 0, "& .MuiFormControlLabel-label": { fontSize: "0.8125rem" } }}
        control={<Checkbox size="small" checked={pauseAfter}
          onChange={(_, checked) => pauseCycleAfterCall(checked)} />}
        label="Pausar após esta ligação"
      />}
      {automatic.pending && <div className="attendance-next-call" role="status">
        <span>Próxima discagem em {automatic.seconds} s</span>
        <div>
          <Button size="small" onClick={automatic.dialNow}>Ligar agora</Button>
          <Button size="small" data-action-tone="danger" startIcon={<ActionIcon name="x-circle" />}
            onClick={cancelCountdown}>Cancelar próxima discagem</Button>
        </div>
      </div>}
      {automatic.error && <p role="status">{automatic.error}</p>}
      {currentRecovery?.call && <Button size="small" disabled={phone.busy || isEndingRecovery}
        onClick={() => setConfirmRecovery(true)}>Encerrar tentativa interrompida</Button>}
      {currentRecovery?.error && <Button size="small" disabled={isEndingRecovery}
        onClick={() => setRecoveryRevision((value) => value + 1)}>Conferir tentativa novamente</Button>}
    </>
  );

  return (
    <>
      {!classicDrawerOpen && cycleControls}
      {renderNextCall()}
      {confirmRecovery && currentRecovery?.call && (
        <Dialog open onClose={() => { if (!isEndingRecovery) setConfirmRecovery(false); }}
          aria-labelledby="telephone-recovery-title">
          <DialogTitle id="telephone-recovery-title">Encerrar tentativa interrompida</DialogTitle>
          <DialogContent>
            <DialogContentText>Confirme que a ligação foi encerrada no telefone antes de continuar.</DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button disabled={isEndingRecovery} onClick={() => setConfirmRecovery(false)}>Cancelar</Button>
            <Button disabled={isEndingRecovery || phone.busy} onClick={() => void endRecoveredCall()}>
              Confirmar encerramento
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {appointment?.reservationId && (workspace || isDrawerOpen) && (
        <TelephoneAttendanceDrawer
          key={appointment.id}
          open={workspace ? true : isDrawerOpen}
          inlineHost={workspace?.host}
          whatsappPane={workspace?.whatsappPane}
          appointment={appointment}
          isDialing={isDialing || isStartingDial}
          callStatusLabel={callStatusLabel}
          canStartCall={!callUnavailableReason && !isStartingDial}
          callUnavailableReason={callUnavailableReason}
          classicCallControls={classicDrawerOpen ? <>
            {cycleControls}
            {isDialing && <Button size="small" data-action-tone="danger" disabled={phone.releaseWaitSeconds > 0}
              onClick={phone.hangup}>
              {phone.releaseWaitSeconds > 0 ? `Desligar em ${phone.releaseWaitSeconds} s` : "Desligar"}
            </Button>}
          </> : undefined}
          canFinish={!phone.busy && !isStartingDial && !recoveryReason && !automatic.pending}
          dialedPhone={dialedPhone}
          onClose={closeAttendance}
          onSelectPhone={(phone) => setPhoneSelection({ appointmentId: appointment.id, phone })}
          onStartDial={handleStartDial}
          onOpenFinishModal={handleOpenFinishModal}
        />
      )}
    </>
  );
}
