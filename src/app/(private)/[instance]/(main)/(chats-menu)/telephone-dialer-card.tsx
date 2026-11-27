"use client";

import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { useAuthContext } from "@/app/auth-context";
import customersService from "@/lib/services/customers.service";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { ChevronRight } from "lucide-react";
import { UiIcon } from "@/lib/ui-system/icons";
import { Button } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useTelephony } from "@/lib/telephony/telephony-provider";
import { callPhaseLabels } from "@/lib/telephony/types";
import { useAutomaticNext } from "@/lib/telephony/use-automatic-next";
import TelephoneAttendanceDrawer, { type TelephoneAttendanceWhatsappPane } from "./telephone-attendance-drawer";
import TelephoneFinishModal from "./telephone-finish-modal";
import { mapTelephonyScheduleToQueueItem, TelephoneQueueItem } from "./telephone-dialer.types";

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
}: {
  workspace?: TelephoneAppointmentWorkspace;
  onFinished?: () => void;
} = {}) {
  const { token, instance, user, impersonating } = useAuthContext();
  const authScope = useRef({ instance, userId: user?.CODIGO });
  authScope.current = { instance, userId: user?.CODIGO };
  const { openModal } = useAppContext();
  const phone = useTelephony();
  const automatic = useAutomaticNext(phone, `${instance}:${user?.CODIGO ?? ""}`, !!token && !impersonating);
  const [queue, setQueue] = useState<TelephoneQueueItem[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [phoneSelection, setPhoneSelection] = useState<{ appointmentId: number; phone: string }>();
  const [isStartingDial, setIsStartingDial] = useState(false);
  const [finishedCallId, setFinishedCallId] = useState<string | null>(null);

  const callIsCurrent = !phone.state.callId || phone.state.callId !== finishedCallId;
  const nextAppointment = useMemo(() =>
    callIsCurrent && automatic.dialing?.scheduleId === phone.state.scheduleId && automatic.dialing
      ? mapTelephonyScheduleToQueueItem(automatic.dialing.schedule) : queue[0] ?? null,
    [callIsCurrent, automatic.dialing, phone.state.scheduleId, queue]);
  const appointment = workspace ? workspace.appointment : nextAppointment;
  const matchesCall = callIsCurrent && appointment != null && appointment.id === phone.state.scheduleId;
  const nextMatchesCall = callIsCurrent && nextAppointment != null && nextAppointment.id === phone.state.scheduleId;
  const isDialing = matchesCall && phone.busy;
  const startedAt = matchesCall ? phone.state.startedAt : null;
  const callStatusLabel = matchesCall ? callPhaseLabels[phone.state.phase] : "Não iniciado";
  const dialedPhone = phoneSelection && appointment?.id === phoneSelection.appointmentId &&
    appointment.phoneOptions.some(({ phone }) => phone === phoneSelection.phone)
    ? phoneSelection.phone
    : matchesCall && appointment.phoneOptions.some(option => option.phone === phone.state.number)
      ? phone.state.number
      : appointment?.phone || "";
  const closeAttendance = workspace?.onClose ?? (() => setIsDrawerOpen(false));

  const integrated = workspace !== undefined;
  useEffect(() => {
    if (integrated) setIsDrawerOpen(false);
  }, [integrated]);

  useEffect(() => {
    if (!token) {
      setQueue([]);
      setIsLoadingQueue(false);
      return;
    }

    const authToken = token;

    let cancelled = false;

    async function loadQueue() {
      setIsLoadingQueue(true);
      setQueueError(null);

      try {
        customersService.setAuth(authToken);
        const response = await customersService.getTelephonySchedules({
          page: "1",
          perPage: "20",
        });

        if (!cancelled) {
          setQueue(response.data.map(mapTelephonyScheduleToQueueItem));
        }
      } catch (err) {
        if (!cancelled) {
          setQueue([]);
          setQueueError(sanitizeErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingQueue(false);
        }
      }
    }

    void loadQueue();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const reloadQueue = async () => {
    if (!token) {
      setQueue([]);
      return;
    }

    setIsLoadingQueue(true);
    setQueueError(null);

    try {
      customersService.setAuth(token);
      const response = await customersService.getTelephonySchedules({
        page: "1",
        perPage: "20",
      });

      setQueue(response.data.map(mapTelephonyScheduleToQueueItem));
    } catch (err) {
      setQueue([]);
      setQueueError(sanitizeErrorMessage(err));
      throw err;
    } finally {
      setIsLoadingQueue(false);
    }
  };

  const handleStartDial = async () => {
    if (!appointment || !dialedPhone) return;
    automatic.cancel();

    if (!token) {
      toast.error("Sessao invalida para iniciar atendimento.");
      return;
    }

    setIsStartingDial(true);

    try {
      await phone.dial(dialedPhone, appointment.id);
    } catch (err) {
      toast.error(`Falha ao iniciar ligacao: ${sanitizeErrorMessage(err)}`);
    } finally {
      setIsStartingDial(false);
    }
  };

  const handleFinishAppointment = async (
    resultId: number,
    scheduleDate: string | undefined,
    operationId: string,
    finishedAt: string,
    extensions?: import("./telephone-dialer.types").TelephoneFinishExtensions,
  ) => {
    if (!appointment) return;
    if (phone.busy) throw new Error("Desligue a chamada antes de finalizar o atendimento.");

    if (!token) {
      throw new Error("Sessao invalida para finalizar atendimento.");
    }

    try {
      await phone.waitForSync();
      if (authScope.current.instance !== instance || authScope.current.userId !== user?.CODIGO)
        throw new Error("A empresa ou o usuário mudou. Releia a fila antes de finalizar.");
      await customersService.finishTelephonySchedule(
        appointment.id,
        {
          operationId,
          resultId,
          scheduleDate,
          startedAt: startedAt || undefined,
          finishedAt: (matchesCall && phone.state.endedAt) || finishedAt,
          dialedPhone: (matchesCall && phone.state.number) || dialedPhone,
          ...extensions,
        },
        { instance, token },
      );
      if (authScope.current.instance !== instance || authScope.current.userId !== user?.CODIGO)
        return;
      if (matchesCall) setFinishedCallId(phone.state.callId ?? null);
      setPhoneSelection(undefined);
      closeAttendance();
      onFinished?.();
      toast.success("Atendimento telefonico finalizado com sucesso.");
      try {
        await reloadQueue();
        await phone.refreshOperator();
        void automatic.afterFinish(operationId, appointment.id);
      } catch { /* The finalization committed. Keep a queue/connection error separate. */ }
    } catch (err) {
      toast.error(`Falha ao finalizar atendimento: ${sanitizeErrorMessage(err)}`);
      throw err;
    }
  };

  const handleOpenFinishModal = () => {
    if (!appointment) return;
    automatic.cancel();

    openModal(
      <TelephoneFinishModal
        appointment={appointment}
        selectedPhone={dialedPhone}
        callId={matchesCall ? phone.state.callId || undefined : undefined}
        beforeV2Confirm={async () => {
          if (phone.busy) throw new Error("Desligue a ligação antes de finalizar.");
          await phone.waitForSync();
        }}
        onV2Committed={async (operationId, recovered) => {
          if (matchesCall) setFinishedCallId(phone.state.callId ?? null);
          setPhoneSelection(undefined);
          onFinished?.();
          closeAttendance();
          try {
            await reloadQueue();
            await phone.refreshOperator();
            if (!recovered) void automatic.afterFinish(operationId, appointment.id);
          } catch { /* The finalization committed. Keep a queue/connection error separate. */ }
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

  const handleOpenDrawer = () => {
    if (!nextAppointment) return;
    if (workspace) workspace.onOpen(nextAppointment);
    else setIsDrawerOpen(true);
  };

  const renderNextCall = () => {
    if (isLoadingQueue) {
      return (
        <section
          aria-label="Próxima ligação"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-summary"
          role="status"
        >
          <h2>Próxima ligação</h2>
          <span>Carregando…</span>
        </section>
      );
    }

    if (queueError) {
      return (
        <section
          data-queue-state="error"
          aria-label="Próxima ligação"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-error"
        >
          <div>
            <h2>Próxima ligação</h2>
            <p role="status">{queueError}</p>
          </div>
          <Button size="small" color="error" onClick={() => void reloadQueue()}>
            Tentar novamente
          </Button>
        </section>
      );
    }

    if (!nextAppointment) {
      return (
        <section
          aria-label="Próxima ligação"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-summary"
        >
          <h2>Próxima ligação</h2>
          <span>
            {phone.operatorState?.state === "paused" ? "Operação em pausa" : "Sem pendências"}
          </span>
        </section>
      );
    }

    return (
      <>
        {automatic.pending && <div className="attendance-next-call" role="status">
          <span>Próxima discagem: {automatic.pending.dialedNumber} em {automatic.seconds} s</span>
          <Button size="small" onClick={automatic.cancel}>Cancelar</Button>
        </div>}
        {automatic.error && <p role="status">{automatic.error}</p>}
        <button
          type="button"
          className="ip-attendance-next-call attendance-next-call attendance-next-call-open"
          aria-label={`Abrir próxima ligação: ${nextAppointment.contactName}`}
          onClick={handleOpenDrawer}
        >
          <span className="attendance-next-call-copy">
            <span className="attendance-next-call-label">
              Próxima ligação{nextMatchesCall ? ` · ${callPhaseLabels[phone.state.phase]}` : ""}
            </span>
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

  const callUnavailableReason = !dialedPhone ? "O cliente não tem um telefone disponível."
    : phone.state.connection !== "ready" ? "Conecte o ramal no discador para ligar."
    : phone.busy ? "Encerre a ligação atual antes de discar."
    : phone.operatorState?.state === "paused" ? "Retome o atendimento para ligar."
    : null;

  return (
    <>
      {renderNextCall()}
      {appointment && (workspace || (!isLoadingQueue && !queueError)) && (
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
          canFinish={!phone.busy && !isStartingDial}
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
