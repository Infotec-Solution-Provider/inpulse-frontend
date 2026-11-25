"use client";

import { useEffect, useReducer, useState } from "react";
import { Button } from "@mui/material";
import { CalendarClock, Phone } from "lucide-react";
import { useAuthContext } from "@/app/auth-context";
import { useTelephony } from "@/lib/telephony/telephony-provider";
import { normalizeDialTarget } from "@/lib/telephony/types";
import { UiIcon } from "@/lib/ui-system/icons";
import { useAppContext } from "../app-context";
import { useWhatsappContext } from "../whatsapp-context";
import ScheduleChatModal from "./(chat)/(actions)/schedule-chat-modal";
import CustomerCrmDetailModal from "./(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import {
  AttendanceCustomerActivity,
  AttendanceCustomerSummary,
  AttendancePanelHeader,
  type AttendancePanelCustomer,
} from "./(chats-menu)/telephone-attendance-panel";
import { formatDateTime, formatPhone } from "./(chats-menu)/telephone-attendance-format";
import type { IntegratedCustomerDetails } from "./integrated-call-history";

function earliestDate(dates: string[]) {
  let earliest: string | null = null;
  let earliestTime = Infinity;

  for (const date of dates) {
    const time = Date.parse(date.replace(" ", "T"));
    if (time < earliestTime) {
      earliest = date;
      earliestTime = time;
    }
  }

  return earliest;
}

function useWhatsappAppointment(contactId: number | undefined, version: number) {
  const { instance, token, user } = useAuthContext();
  const { wppApi } = useWhatsappContext();
  const userId = user?.CODIGO;
  const scope = token && contactId && userId ? `${instance}:${userId}:${contactId}:${version}` : null;
  const [result, setResult] = useState<{ scope: string; date: string | null; failed: boolean }>();

  useEffect(() => {
    if (!scope || !contactId || !userId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await wppApi.current.getSchedules(
          String(userId), undefined, undefined, controller.signal,
        );
        const dates = response.data
          .filter((schedule) => schedule.contactId === contactId)
          .map((schedule) => schedule.scheduleDate);
        if (!controller.signal.aborted)
          setResult({ scope, date: earliestDate(dates), failed: false });
      } catch {
        if (!controller.signal.aborted) setResult({ scope, date: null, failed: true });
      }
    })();
    return () => controller.abort();
  }, [contactId, scope, token, userId, wppApi]);

  return scope ? (result?.scope === scope ? result : null) : { date: null, failed: false };
}

export function IntegratedCustomer({
  details,
  onClose,
}: {
  details: IntegratedCustomerDetails | undefined;
  onClose: () => void;
}) {
  const { currentChat, isReadOnlyMode, parameters } = useWhatsappContext();
  const { user } = useAuthContext();
  const { openModal, closeModal } = useAppContext();
  const phone = useTelephony();
  const [error, setError] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleVersion, refreshSchedule] = useReducer((version: number) => version + 1, 0);
  const chat = currentChat?.chatType === "wpp" ? currentChat : null;
  const whatsappAppointment = useWhatsappAppointment(chat?.contactId, scheduleVersion);
  if (!chat) return null;

  const customer = chat.customer;
  const customerId = customer?.CODIGO ?? chat.contact?.customerId ?? null;
  const detail = details?.detail;
  // A fila telefônica usa essa data legada como marcador para linhas sem agendamento.
  const phoneAppointment = earliestDate(
    (detail?.schedules ?? []).flatMap((schedule) =>
      schedule.CLIENTE === customerId &&
      (schedule.CONCLUIDO === "NAO" || schedule.CONCLUIDO === null) &&
      schedule.DT_AGENDAMENTO &&
      !/^2011-11-08[ T]13:55:31/.test(schedule.DT_AGENDAMENTO)
        ? [schedule.DT_AGENDAMENTO]
        : [],
    ),
  );
  const whatsappDate = whatsappAppointment?.date;
  const hasAppointment = Boolean(phoneAppointment || whatsappDate);
  const appointmentLoading = whatsappAppointment === null || details?.status === "loading";
  const appointmentFailed = whatsappAppointment?.failed || details?.status === "error";

  const address = chat.contact?.phone ?? "";
  const number = address.split("@")[0] || "";
  let target = "";
  if (number && !/@(?:lid|g\.us)$/i.test(address)) {
    try {
      const normalized = normalizeDialTarget(number);
      if (/^\+?[0-9]{8,15}$/.test(normalized)) target = normalized;
    } catch {
      /* O contato pode não ter um telefone discável. */
    }
  }

  const canInteract = !isReadOnlyMode && !chat.isFinished;
  const canDial = target && canInteract;
  const canSchedule =
    canInteract && chat.contactId && chat.sectorId && user &&
    (chat.userId === user.CODIGO || user.NIVEL === "ADMIN");
  const showSchedule = canSchedule && !hasAppointment && !appointmentLoading && !appointmentFailed;
  const showCustomer = (initialTab: "main" | "observations") => {
    if (customerId == null) return;
    openModal(
      <CustomerCrmDetailModal
        customerId={customerId}
        onClose={closeModal}
        canEdit={parameters["customer_detail_edit_enabled"] === "true"}
        initialTab={initialTab}
      />,
    );
  };
  const customerPanel: AttendancePanelCustomer = {
    id: customerId,
    data: detail?.customer ?? customer ?? null,
    loading: details?.status === "loading",
    purchases: detail?.purchases.slice(0, 3) ?? [],
    history: detail?.callHistory.slice(0, 5) ?? [],
    onOpen: () => showCustomer("main"),
    onOpenObservations: () => showCustomer("observations"),
  };
  const metadata = [];
  if (target) metadata.push({ label: "Telefone atual", value: formatPhone(number) });

  if (phoneAppointment) {
    metadata.push({ label: "Ligação agendada", value: formatDateTime(phoneAppointment) });
  }
  if (whatsappDate) {
    metadata.push({ label: "Retorno no WhatsApp", value: formatDateTime(whatsappDate) });
  }
  if (!hasAppointment) {
    metadata.push({
      label: "Agendamento",
      value: appointmentLoading
        ? "Consultando agendamentos…"
        : appointmentFailed
          ? "Consulta indisponível"
          : "Sem agendamento",
    });
  }

  return (
    <section className="telephone-attendance-panel" aria-label="Ficha do cliente">
      <AttendancePanelHeader
        label="Atendimento via WhatsApp"
        closeLabel="Fechar ficha do cliente"
        onClose={onClose}
        title={chat.contact?.name || "Contato"}
        subtitle={customerPanel.data?.RAZAO}
        metadata={metadata}
      />

      {(canDial || showSchedule || error) && (
        <div className="telephone-attendance-panel-actions">
          {canDial && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<UiIcon icon={Phone} scale="row" />}
              disabled={
                phone.busy ||
                phone.state.connection !== "ready" ||
                phone.operatorState?.state === "paused"
              }
              onClick={() => {
                setError(null);
                void phone
                  .dial(target)
                  .catch((reason) =>
                    setError(reason instanceof Error ? reason.message : "Não foi possível ligar."),
                  );
              }}
            >
              Ligar
            </Button>
          )}
          {showSchedule && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<UiIcon icon={CalendarClock} scale="row" />}
              disabled={scheduling}
              onClick={() =>
                openModal(
                  <ScheduleChatModal
                    integratedChatId={chat.id}
                    onScheduleStart={() => setScheduling(true)}
                    onScheduleAttempt={() => {
                      refreshSchedule();
                      setScheduling(false);
                    }}
                  />,
                )
              }
            >
              {scheduling ? "Agendando retorno…" : "Agendar retorno"}
            </Button>
          )}
          {error && <p className="telephone-attendance-panel-error" role="alert">{error}</p>}
        </div>
      )}

      <AttendanceCustomerSummary customer={customerPanel} />
      <AttendanceCustomerActivity customer={customerPanel} />
    </section>
  );
}
