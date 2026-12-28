"use client";
import { crmScheduleInstant } from "@/lib/components/schedule-picker/window";
import { useScheduleWindow } from "@/lib/components/schedule-picker/use-schedule-window";
import SchedulePicker, { isHolidayBlocked, scheduleHolidayLabel, validateScheduleAvailability } from "@/lib/components/schedule-picker";
import { holidayBlockedMessage } from "@/lib/components/schedule-picker/availability";
import { scheduleHolidayError } from "@/lib/schedule-holiday-error";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import { RepurchaseDialog, parseRepurchaseError, type RepurchasePrompt, type RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import { toast } from "react-toastify";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import CloseIcon from "@mui/icons-material/Close";
import { Alert, Button, IconButton, MenuItem, TextField } from "@mui/material";
import { useContext, useEffect, useRef, useState } from "react";
import { AppContext } from "../../../app-context";
import { WhatsappContext } from "../../../whatsapp-context";
import useChatActionScope from "./use-chat-action-scope";

interface Result {
  id: number;
  name: string;
  COD_ACAO?: number;
  FIDELIZARCOTACAO?: string | null;
}

interface FinishChatModalProps {
  chatId?: number;
  onSuccess?: () => void;
}

export default function FinishChatModal({ chatId, onSuccess }: FinishChatModalProps = {}) {
  const scope = useChatActionScope();
  const { closeModal } = useContext(AppContext);
  const { finishChat, currentChat, wppApi } = useContext(WhatsappContext);
  const [resultId, setResultId] = useState<number | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>("");
  const [holidayConfirmation, setHolidayConfirmation] = useState<string | null>(null);
  const [review, setReview] = useState<{ targetId: number; prompt: RepurchasePrompt } | null>(null);
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultsError, setResultsError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const submitting = useRef(false);

  const selected = results.find(r => r.id === resultId);
  const scheduleWindow = useScheduleWindow({
    value: selected?.COD_ACAO === 2 && selected.FIDELIZARCOTACAO !== "NAO" &&
      selected.FIDELIZARCOTACAO !== null ? scheduleDate : "",
    operatorId: currentChat?.chatType === "wpp" ? currentChat.userId ?? undefined : undefined,
    onChange: changeScheduleDate,
    customerId: currentChat?.chatType === "wpp" && (!chatId || chatId === currentChat.id)
      ? currentChat.customer?.CODIGO ?? currentChat.contact?.customerId : null,
    disabled: isSubmitting,
  });

  const handleFinishChat = async (repurchase?: RepurchaseConfirmation) => {
    const targetId = chatId ?? currentChat?.id;
    if (repurchase && review?.targetId !== targetId) {
      setError("A conversa mudou. Reabra a finalização para conferir o atendimento.");
      return;
    }
    if (targetId && resultId && !submitting.current && scope.isActive()) {
      const selectedResult = results.find((r) => r.id === resultId);
      const needsScheduleDate = selectedResult?.COD_ACAO === 2;

      if (needsScheduleDate && scheduleWindow.blocked) return;
      if (needsScheduleDate && !scheduleDate) {
        setError("Selecione uma data de agendamento.");
        return;
      }
      submitting.current = true;
      setIsSubmitting(true);
      setError(null);
      let finalizationStarted = false;
      try {
        const holiday = needsScheduleDate ? await validateScheduleAvailability(scheduleDate, scheduleWindow.enabled, scheduleWindow.otherOperator) : undefined;
        if (!scope.isActive()) return;
        const holidayLabel = holiday ? scheduleHolidayLabel(holiday.description) : null;
        if (holidayLabel && holidayConfirmation !== holidayLabel) {
          setHolidayConfirmation(holidayLabel);
          return;
        }
        finalizationStarted = true;
        const instant = needsScheduleDate
          ? (scheduleWindow.enabled ? crmScheduleInstant(scheduleDate) : new Date(scheduleDate))
          : null;
        await finishChat(targetId, resultId, instant, undefined, repurchase);
        if (!scope.isActive()) return;
        closeModal();
        onSuccess?.();
      } catch (error) {
        if (!scope.isActive()) return;
        const prompt = finalizationStarted && parseRepurchaseError(error);
        if (prompt) {
          setReview({ targetId, prompt });
          return;
        }
        if (scheduleWindow.enabled) scheduleWindow.refresh();
        setHolidayConfirmation(null);
        const { code } = getCustomerSegmentsError(error);
        if (code === "CRM_SCHEDULE_CHECK_UNAVAILABLE") {
          setError("Não foi possível validar o retorno no CRM. A conversa continua aberta.");
          return;
        }
        if (code === "TENANT_SCHEDULE_WINDOW_BLOCKED") {
          setError("O horário não está disponível. Escolha outro horário antes de finalizar.");
          return;
        }
        if (code === "TENANT_REPURCHASE_CONFLICT") {
          setError("A agenda mudou. Confira o retorno antes de finalizar a conversa.");
          return;
        }
        if (code === "TENANT_SCHEDULE_HOLIDAY_BLOCKED" || isHolidayBlocked(error)) {
          setScheduleDate("");
          setAvailabilityRevision((revision) => revision + 1);
          setError(holidayBlockedMessage);
          return;
        }
        const holidayError = scheduleHolidayError(error);
        if (holidayError?.chatFinished) {
          toast.warning(holidayError.message);
          closeModal();
          onSuccess?.();
        } else {
          setError(holidayError?.message ?? (
            !finalizationStarted
              ? error instanceof Error ? error.message : "Não foi possível consultar a disponibilidade."
              : "Não foi possível confirmar a finalização. Confira o estado da conversa antes de tentar novamente."
          ));
        }
      } finally {
        submitting.current = false;
        if (scope.isActive()) setIsSubmitting(false);
      }
    }
  };

  const onChangeResult = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setResultId(value ? parseInt(value) : null);
    setReview(null);
    changeScheduleDate("");
  };

  function changeScheduleDate(value: string) {
    setScheduleDate(value);
    setHolidayConfirmation(null);
    setError(null);
  }

  useEffect(() => {
    let active = true;
    setResultsError(false);
    wppApi.current
      .getResults()
      .then((results) => {
        if (!active) return;
        setResults(results.filter((r) => r.name.trim() !== ""));
      })
      .catch(() => {
        if (active) setResultsError(true);
      });
    return () => {
      active = false;
    };
  }, [wppApi, loadAttempt]);

  if (!scope.valid) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="finish-chat-title"
      className="w-[26rem] max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-md bg-white px-4 py-4 text-gray-800 dark:bg-slate-800 dark:text-white"
    >
      <header className="flex items-center justify-between pb-8">
        <h1 id="finish-chat-title" className="text-xl">
          Finalizar conversa
        </h1>
        <IconButton onClick={closeModal} disabled={isSubmitting} aria-label="Fechar finalização">
          <CloseIcon />
        </IconButton>
      </header>
      <form className="flex flex-col gap-6">
        {resultsError && (
          <Alert
            severity="error"
            action={
              <Button onClick={() => setLoadAttempt((value) => value + 1)}>Tentar novamente</Button>
            }
          >
            Não foi possível carregar os resultados.
          </Alert>
        )}
        <TextField
          select
          label="Resultado"
          required
          onChange={onChangeResult}
          value={resultId ?? ""}
          disabled={isSubmitting}
          className="!text-sm"
          slotProps={{
            select: {
              maxRows: 5,
              MenuProps: {
                PaperProps: {
                  className: "!text-xsm max-w-[12rem] scrollbar-whatsapp",
                  sx: {
                    maxHeight: "20rem",
                  },
                },
              },
            },
          }}
        >
          {results.map((result) => (
            <MenuItem key={`result_${result.id}`} value={result.id}>
              {result.name}
            </MenuItem>
          ))}
        </TextField>

        {/* Mostrar input de data se COD_ACAO = 2 */}
        {resultId && results.find((r) => r.id === resultId)?.COD_ACAO === 2 && (
          <SchedulePicker checkLocalTime={scheduleWindow.checkLocalTime}
            value={scheduleDate}
            onChange={changeScheduleDate}
            disabled={isSubmitting}
            availabilityRevision={availabilityRevision}
          />
        )}
        {scheduleWindow.panel}

        {error && <Alert severity="error">{error}</Alert>}
        {holidayConfirmation && (
          <Alert severity="warning">
            <strong>{holidayConfirmation}</strong>
            <div>Confirme a finalização com agendamento no feriado.</div>
          </Alert>
        )}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="contained"
            color="secondary"
            className="w-32"
            onClick={closeModal}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="contained"
            color="primary"
            className="ip-action-solid min-w-32"
            data-action-tone="success"
            startIcon={<ActionIcon name="check-circle" />}
            onClick={() => void handleFinishChat()}
            disabled={Boolean(
              isSubmitting ||
                !resultId ||
                (resultId &&
                  results.find((r) => r.id === resultId)?.COD_ACAO === 2 &&
                  (!scheduleDate || scheduleWindow.blocked)),
            )}
          >
            {isSubmitting ? "Finalizando..." : holidayConfirmation ? "Finalizar em feriado" : "Finalizar"}
          </Button>
        </div>
      </form>
      <RepurchaseDialog prompt={review?.prompt ?? null} busy={isSubmitting}
        onCancel={() => setReview(null)}
        onConfirm={(confirmation) => {
          setReview(null);
          void handleFinishChat(confirmation);
        }}
      />
    </div>
  );
}



