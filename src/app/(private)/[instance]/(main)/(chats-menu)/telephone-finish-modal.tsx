"use client";
import { useScheduleWindow } from "@/lib/components/schedule-picker/use-schedule-window";
import { RepurchaseDialog, parseRepurchaseError, type RepurchaseConfirmation, type RepurchasePrompt } from "@/lib/components/repurchase-dialog";
import TelephoneSurveyFields from "@/lib/components/telephone-survey-fields";
import { useAttendanceEmail } from "@/lib/components/use-attendance-email";
import { completeSurvey, surveyPayload, type SurveyQuestion } from "@/lib/satisfaction";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import customersService from "@/lib/services/customers.service";

import SchedulePicker, { isHolidayBlocked, scheduleHolidayLabel, validateScheduleAvailability } from "@/lib/components/schedule-picker";
import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { useAuthContext } from "@/app/auth-context";
import CrmProposalsClient, { type Proposal } from "@/lib/sdk-local/crm-proposals.client";
import TelephonyFinishClient, { type FinishOptions } from "@/lib/sdk-local/telephony-finish.client";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { Formatter } from "@in.pulse-crm/utils";
import CloseIcon from "@mui/icons-material/Close";
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  IconButton,
  MenuItem,
  TextField,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import type {
  TelephoneFinishResult,
  TelephoneQueueItem,
  TelephoneFinishExtensions,
} from "./telephone-dialer.types";
import useChatActionScope from "../(chat)/(actions)/use-chat-action-scope";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import { scheduleHolidayError } from "@/lib/schedule-holiday-error";

interface TelephoneFinishModalProps {
  appointment: TelephoneQueueItem;
  selectedPhone?: string;
  callId?: string;
  beforeV2Confirm?: () => Promise<void>;
  onV2Committed?: (operationId: string, recovered: boolean, blockRequestId?: number) => Promise<void>;
  onConfirm: (
    resultId: number,
    scheduleDate: string | undefined,
    operationId: string,
    finishedAt: string,
    extensions?: TelephoneFinishExtensions,
  ) => Promise<void>;
  onCheckConfirmation: (operationId: string) => Promise<"applied" | "not_confirmed">;
}

const formatPhone = (phone: string) => {
  try {
    return Formatter.phone(phone);
  } catch {
    return phone;
  }
};

export default function TelephoneFinishModal({
  appointment,
  selectedPhone = appointment.phone,
  onConfirm,
  onCheckConfirmation,
  callId,
  beforeV2Confirm,
  onV2Committed,
}: TelephoneFinishModalProps) {
  const { closeModal } = useAppContext();
  const { token, instance, user } = useAuthContext();
  const { wppApi } = useWhatsappContext();
  // Homolog preserves the existing materialized flow: proposals and surveys are always available.
  const salesEnabled = true;
  const satisfactionEnabled = true;
  const finishApi = useMemo(
    () =>
      token
        ? new TelephonyFinishClient(
            process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002",
            { instance, token },
          )
        : null,
    [instance, token],
  );
  const [finishOptions, setFinishOptions] = useState<FinishOptions>();
  const advanced = finishOptions?.enabled === true;
  const supportsQueueActions = advanced || finishOptions?.reserved === true;
  const blockApprovalRequired = finishOptions?.blockApprovalRequired === true;
  const hasSatisfaction = advanced || satisfactionEnabled;
  const hasSales = advanced || salesEnabled;
  const api = useMemo(
    () =>
      token
        ? new CrmProposalsClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002", {
            instance,
            token,
          })
        : null,
    [instance, token],
  );
  // New reads capture current credentials without clearing drafts when the JWT renews.
  const apiRef = useRef(api);
  apiRef.current = api;
  const scope = useChatActionScope();
  const [resultId, setResultId] = useState<number | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>("");
  const [holidayConfirmation, setHolidayConfirmation] = useState<string | null>(null);
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const [scheduleError, setScheduleError] = useState("");
  const [results, setResults] = useState<TelephoneFinishResult[]>([]);
  const [loadingResults, setLoadingResults] = useState(true);
  const [surveyState, setSurveyState] = useState<{
    resultId: number;
    required: boolean;
    questions: SurveyQuestion[];
  } | null>(null);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<number, string>>({});
  const [surveyError, setSurveyError] = useState("");
  const [surveyReload, setSurveyReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState<RepurchasePrompt | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [proposalValue, setProposalValue] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [cancelIds, setCancelIds] = useState<number[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(false);
  const [proposalError, setProposalError] = useState("");
  const [observation, setObservation] = useState("");
  const email = useAttendanceEmail({
    location: "CALL",
    id: appointment.id,
    customerId: appointment.customerId,
    title: `${appointment.contactName} · Ligação`,
    observation,
  });
  const [redialPhone, setRedialPhone] = useState(selectedPhone);
  const [delegateOperatorId, setDelegateOperatorId] = useState("");
  const [phaseContactId, setPhaseContactId] = useState("");
  const [priority, setPriority] = useState(false);
  const [confirmInactivation, setConfirmInactivation] = useState(false);
  const [saleDescription, setSaleDescription] = useState("");
  const [saleValue, setSaleValue] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [saleProposalIds, setSaleProposalIds] = useState<number[]>([]);
  const submitting = useRef(false);
  const operation = useRef<{ id: string; finishedAt: string } | null>(null);

  const selectedResult = useMemo(
    () => results.find((result) => result.id === resultId) ?? null,
    [resultId, results],
  );

  useEffect(() => {
    let cancelled = false;
    if (!finishApi) return;
    setFinishOptions(undefined);
    finishApi
      .options(appointment.id)
      .then((value) => {
        if (!cancelled) setFinishOptions(value);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Não foi possível conferir o fluxo de finalização. Reabra o atendimento.");
          setLoadingResults(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [finishApi, appointment.id]);

  useEffect(() => {
    let cancelled = false;

    async function loadResults() {
      if (!finishOptions) return;
      setLoadingResults(true);

      try {
        const current = apiRef.current;
        if (!current) throw new Error("Sessão indisponível.");
        const fetchedResults = advanced
          ? finishOptions.results || []
          : salesEnabled
            ? await current.results()
            : await wppApi.current.getResults();

        if (!cancelled) {
          setResults(
            fetchedResults.filter((result) => result.name.trim() !== "") as TelephoneFinishResult[],
          );
        }
      } catch {
        if (!cancelled) {
          toast.error("Falha ao carregar resultados de atendimento.");
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingResults(false);
        }
      }
    }

    void loadResults();

    return () => {
      cancelled = true;
    };
  }, [instance, user?.CODIGO, salesEnabled, wppApi, finishOptions, advanced]);

  useEffect(() => {
    let cancelled = false;
    setSurveyState(null);
    setSurveyAnswers({});
    setSurveyError("");
    if (!resultId || !token || !hasSatisfaction) return;
    customersService
      .getCallSatisfaction(appointment.id, resultId, { instance, token })
      .then((data) => {
        if (!cancelled) setSurveyState({ resultId, ...data });
      })
      .catch(() => {
        if (!cancelled)
          setSurveyError(
            "Não foi possível carregar a pesquisa deste resultado. Recarregue a pesquisa para tentar.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [resultId, instance, appointment.id, surveyReload, user?.CODIGO, hasSatisfaction]);
  const surveyReady =
    !hasSatisfaction ||
    (surveyState?.resultId === resultId &&
      (!surveyState.required || completeSurvey(surveyState.questions, surveyAnswers)));
  const requiresScheduleDate =
    selectedResult?.COD_ACAO === 2 ||
    (supportsQueueActions && [7, 8].includes(Number(selectedResult?.COD_ACAO)));
  const requiresRedial = supportsQueueActions && selectedResult?.COD_ACAO === 1;
  const requiresDelegation = supportsQueueActions && selectedResult?.COD_ACAO === 8;
  const queueActionIncomplete =
    (requiresRedial && !appointment.phoneOptions.some((option) => option.phone === redialPhone)) ||
    (requiresDelegation && !finishOptions?.operators?.some((operator) => String(operator.id) === delegateOperatorId));
  const needsBlockConfirmation = selectedResult?.COD_ACAO === 6 && (advanced || blockApprovalRequired);
  const flagged = (flag: unknown) => flag === "SIM" || flag === "S" || flag === true || flag === 1;
  const requiresProposal = hasSales && flagged(selectedResult?.PROPOSTA);
  const requiresCancellation = hasSales && flagged(selectedResult?.CANCELAPROPOSTA);
  const requiresSale =
    advanced &&
    finishOptions?.saleEnabled &&
    flagged((selectedResult as { EVENDA?: string })?.EVENDA);
  const observationNeeded = Boolean(
    finishOptions?.observationRequired ||
      finishOptions?.phases?.some(
        (p) => String(p.id) === phaseContactId && p.observationRequired === "S",
      ),
  );
  useEffect(() => {
    let cancelled = false;
    setProposals([]);
    setCancelIds([]);
    setProposalError("");
    setLoadingProposals(Boolean(requiresCancellation || requiresSale));
    if ((requiresCancellation || requiresSale) && apiRef.current)
      apiRef.current
        .forSchedule(appointment.id)
        .then((rows) => {
          if (!cancelled) setProposals(rows);
        })
        .catch(() => {
          if (!cancelled)
            setProposalError(
              "Não foi possível carregar propostas deste cliente. Reabra a finalização.",
            );
        })
        .finally(() => {
          if (!cancelled) setLoadingProposals(false);
        });
    return () => {
      cancelled = true;
    };
  }, [resultId, requiresCancellation, requiresSale, instance, user?.CODIGO, appointment.id]);
  const validProposal =
    /^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/.test(proposalValue) &&
    Number(proposalValue.replace(",", ".")) > 0;

  function changeScheduleDate(value: string) {
    setScheduleDate(value);
    setHolidayConfirmation(null);
    setScheduleError("");
  }

  function refreshBlockedHoliday(failure: unknown) {
    if (!isHolidayBlocked(failure)) return;
    setScheduleDate("");
    setAvailabilityRevision((revision) => revision + 1);
  }

  const scheduleWindow = useScheduleWindow({
    value: requiresScheduleDate ? scheduleDate : "",
    onChange: changeScheduleDate,
    customerId: appointment.customerId,
    scheduleId: appointment.id,
    operatorId: selectedResult?.COD_ACAO === 8 ? Number(delegateOperatorId) : undefined,
    disabled: saving || blocked,
  });

  const handleConfirm = async (repurchase?: RepurchaseConfirmation) => {
    if (!surveyReady || !selectedResult || blocked || submitting.current || !scope.isActive())
      return;
    if (requiresScheduleDate && (!scheduleDate || scheduleWindow.blocked)) return;
    if (queueActionIncomplete) return;
    if (needsBlockConfirmation && !confirmInactivation) return;
    if (
      advanced &&
      (!finishApi ||
        (observationNeeded && !observation.trim()) ||
        (finishOptions?.phaseRequired && !phaseContactId) ||
        (requiresSale &&
          (!saleDescription.trim() ||
            !paymentMethod.trim() ||
            Number(saleValue.replace(",", ".")) <= 0)))
    )
      return;
    if (
      (requiresProposal && !validProposal) ||
      (requiresCancellation && (!cancelIds.length || loadingProposals || proposalError))
    )
      return;

    submitting.current = true;
    setSaving(true);
    setError("");
    setScheduleError("");

    try {
      if (requiresScheduleDate && !(scheduleWindow.enabled && selectedResult.COD_ACAO === 8)) {
        try {
          const holiday = await validateScheduleAvailability(scheduleDate, scheduleWindow.enabled);
          if (!scope.isActive()) return;
          const holidayLabel = holiday ? scheduleHolidayLabel(holiday.description) : null;
          if (holidayLabel && holidayConfirmation !== holidayLabel) {
            setHolidayConfirmation(holidayLabel);
            return;
          }
        } catch (failure) {
          if (scope.isActive()) {
            setHolidayConfirmation(null);
            refreshBlockedHoliday(failure);
            setScheduleError(failure instanceof Error ? failure.message : "Não foi possível consultar a agenda.");
          }
          return;
        }
      }
      const attempt = (operation.current ??= { id: crypto.randomUUID(), finishedAt: new Date().toISOString() });
      if (advanced && finishApi) {
        await beforeV2Confirm?.();
        const receipt = await finishApi.finish(appointment.id, {
          operationId: attempt.id,
          ...(repurchase ? { repurchase } : {}),
          resultId: selectedResult.id,
          observation,
          ...(phaseContactId ? { phaseContactId: Number(phaseContactId) } : {}),
          ...(callId ? { callId } : {}),
          ...(requiresScheduleDate ? { scheduleDate } : {}),
          ...(selectedResult.COD_ACAO === 1 ? { redialPhone } : {}),
          ...(selectedResult.COD_ACAO === 8
            ? { delegateOperatorId: Number(delegateOperatorId) }
            : {}),
          ...(selectedResult.COD_ACAO === 6 ? { confirmInactivation, blockApprovalRequired } : {}),
          priority,
          ...(surveyState?.required
            ? { survey: surveyPayload(surveyState.questions, surveyAnswers) }
            : {}),
          ...(requiresProposal ? { proposalValue: proposalValue.replace(",", ".") } : {}),
          ...(requiresCancellation
            ? {
                cancelProposals: proposals
                  .filter((p) => cancelIds.includes(p.id))
                  .map((p) => ({ id: p.id, version: p.version })),
              }
            : {}),
          ...(requiresSale
            ? {
                sale: {
                  description: saleDescription,
                  value: saleValue.replace(",", "."),
                  paymentMethod,
                  proposalIds: saleProposalIds,
                },
              }
            : {}),
        });
        if (!scope.isActive()) return;
        if (receipt.repurchaseRequestId)
          toast.success(`Solicitação de retorno #${receipt.repurchaseRequestId} enviada para aprovação.`);
        await onV2Committed?.(attempt.id, false, receipt.blockRequestId);
      } else
        await onConfirm(
          selectedResult.id,
          requiresScheduleDate ? scheduleDate : undefined,
          attempt.id,
          attempt.finishedAt,
          {
            ...(selectedResult.COD_ACAO === 6 ? { blockApprovalRequired } : {}),
            ...(repurchase ? { repurchase } : {}),
            ...(requiresRedial ? { redialPhone } : {}),
            ...(requiresDelegation ? { delegateOperatorId: Number(delegateOperatorId) } : {}),
            ...(hasSatisfaction && surveyState?.required
              ? { survey: surveyPayload(surveyState.questions, surveyAnswers) }
              : {}),
            ...(requiresProposal ? { proposalValue: proposalValue.replace(",", ".") } : {}),
            ...(requiresCancellation
              ? {
                  cancelProposals: proposals
                    .filter((p) => cancelIds.includes(p.id))
                    .map((p) => ({ id: p.id, version: p.version })),
                }
              : {}),
          },
        );
      if (scope.isActive()) closeModal();
    } catch (failure) {
      if (!scope.isActive()) return;
      const holidayError = scheduleHolidayError(failure);
      if (holidayError) {
        operation.current = null;
        refreshBlockedHoliday(failure);
        setScheduleError(holidayError.message);
        return;
      }
      const detail = getCustomerSegmentsError(failure);
      const repurchasePrompt = parseRepurchaseError(failure);
      if (detail.outcome !== "UNKNOWN" && repurchasePrompt) {
        operation.current = null;
        setPrompt(repurchasePrompt);
        return;
      }
      if (detail.outcome === "NOT_COMMITTED" && detail.code?.startsWith("REPURCHASE_")) {
        operation.current = null;
        setError(failure instanceof Error ? failure.message : "Confira o horário e as solicitações de recompra.");
        return;
      }
      if (detail.status === 409 && detail.code === "SCHEDULE_WINDOW_BLOCKED" && detail.outcome !== "UNKNOWN") {
        operation.current = null;
        scheduleWindow.refresh();
        setError("O horário ficou indisponível. Confira a agenda antes de confirmar novamente.");
        return;
      }
      if (
        !detail.status ||
        detail.status === 401 ||
        detail.status === 409 ||
        detail.status >= 500 ||
        detail.outcome === "UNKNOWN"
      ) {
        setBlocked(true);
        setError(
          "Não foi possível confirmar a finalização. Confira o atendimento antes de continuar. Não repita a operação sem reler a fila.",
        );
      } else setError("Não foi possível finalizar. Confira o resultado e a data informados.");
    } finally {
      submitting.current = false;
      if (scope.isActive()) setSaving(false);
    }
  };

  const checkConfirmation = async () => {
    if (!operation.current || checking || !scope.isActive()) return;
    setChecking(true);
    try {
      const operationId = operation.current.id;
      const checked = advanced && finishApi
        ? await finishApi.status(appointment.id, operationId)
        : { status: await onCheckConfirmation(operationId), receipt: undefined };
      if (!scope.isActive()) return;
      if (checked.status === "applied") {
        if (checked.receipt?.repurchaseRequestId)
          toast.success(`Solicitação de retorno #${checked.receipt.repurchaseRequestId} enviada para aprovação.`);
        if (advanced) await onV2Committed?.(operationId, true, checked.receipt?.blockRequestId);
        if (scope.isActive()) closeModal();
      } else
        setError(
          "A finalização ainda não foi confirmada. Feche esta janela, releia a fila e confira o atendimento antes de iniciar outra operação.",
        );
    } catch {
      if (scope.isActive())
        setError(
          "Não foi possível conferir a finalização. Mantenha a operação sem repetir e releia a fila.",
        );
    } finally {
      if (scope.isActive()) setChecking(false);
    }
  };
  if (!scope.valid) return null;
  return (
    <div className="max-h-[90vh] w-[24rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md bg-white px-4 py-4 text-gray-800 dark:bg-slate-800 dark:text-white">
      <header className="flex items-center justify-between pb-5">
        <div>
          <h1 className="text-lg font-semibold">Finalizar atendimento</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
            {appointment.contactName} • {appointment.phone ? formatPhone(appointment.phone) : "Sem telefone válido"}
          </p>
        </div>
        <IconButton
          onClick={closeModal}
          disabled={saving || checking}
          aria-label="Fechar finalização"
        >
          <CloseIcon />
        </IconButton>
      </header>

      <form className="flex flex-col gap-4">
        {error && <Alert severity="error">{error}</Alert>}
        {blocked && (
          <Button type="button" onClick={checkConfirmation} disabled={checking}>
            Conferir finalização
          </Button>
        )}
        {loadingResults ? (
          <div className="flex items-center justify-center py-6">
            <CircularProgress size={24} />
          </div>
        ) : (
          <TextField
            select
            label="Resultado"
            value={resultId ?? ""}
            disabled={saving || blocked}
            onChange={(event) => {
              setResultId(Number(event.target.value));
              changeScheduleDate("");
              setProposalValue("");
              setCancelIds([]);
              setDelegateOperatorId("");
              setConfirmInactivation(false);
              setSaleDescription("");
              setSaleValue("");
              setPaymentMethod("");
              setSaleProposalIds([]);
            }}
            required
            fullWidth
          >
            {results.map((result) => (
              <MenuItem key={result.id} value={result.id}>
                {result.name}
              </MenuItem>
            ))}
          </TextField>
        )}

        {hasSatisfaction && resultId && !surveyState && !surveyError && (
          <CircularProgress size={20} aria-label="Carregando pesquisa" />
        )}
        {hasSatisfaction && surveyError && (
          <Alert severity="error">
            {surveyError}
            <Button
              disabled={saving || blocked}
              onClick={() => setSurveyReload((value) => value + 1)}
            >
              Recarregar pesquisa
            </Button>
          </Alert>
        )}
        {hasSatisfaction && surveyState?.resultId === resultId && surveyState.required && (
          <TelephoneSurveyFields
            questions={surveyState.questions}
            answers={surveyAnswers}
            disabled={saving || blocked}
            onChange={(id, value) => setSurveyAnswers((current) => ({ ...current, [id]: value }))}
          />
        )}

        {requiresRedial && (appointment.phoneOptions.length ? (
          <TextField
            select
            label="Telefone para rediscar"
            required
            value={redialPhone}
            disabled={saving || blocked}
            onChange={(e) => setRedialPhone(e.target.value)}
          >
            {appointment.phoneOptions.map((p) => (
              <MenuItem key={p.key} value={p.phone}>
                {formatPhone(p.phone)}
              </MenuItem>
            ))}
          </TextField>
        ) : <Alert severity="info">Escolha outro resultado quando a agenda estiver sem telefone válido.</Alert>)}
        {requiresDelegation && (
          <TextField
            select
            label="Delegar para"
            required
            value={delegateOperatorId}
            disabled={saving || blocked}
            onChange={(e) => setDelegateOperatorId(String(e.target.value))}
          >
            {finishOptions?.operators?.map((op) => (
              <MenuItem key={op.id} value={op.id}>
                {op.name}
              </MenuItem>
            ))}
          </TextField>
        )}
        {advanced && (
          <>
            <TextField
              label="Observação do atendimento"
              required={
                finishOptions?.observationRequired ||
                finishOptions?.phases?.some(
                  (p) => String(p.id) === phaseContactId && p.observationRequired === "S",
                )
              }
              multiline
              minRows={3}
              value={observation}
              disabled={saving || blocked}
              onChange={(e) => setObservation(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            {!!finishOptions?.phases?.length && (
              <TextField
                select
                label="Fase do contato"
                required={finishOptions.phaseRequired}
                value={phaseContactId}
                disabled={saving || blocked}
                onChange={(e) => setPhaseContactId(String(e.target.value))}
              >
                {finishOptions.phases.map((phase) => (
                  <MenuItem key={phase.id} value={phase.id}>
                    {phase.name}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {selectedResult?.COD_ACAO !== 6 && finishOptions?.priorityAllowed && (
              <FormControlLabel
                label="Alta prioridade"
                control={
                  <Checkbox
                    checked={priority}
                    disabled={saving || blocked}
                    onChange={(e) => setPriority(e.target.checked)}
                  />
                }
              />
            )}
            {email.enabled && [7, 14].includes(Number(selectedResult?.COD_ACAO)) && (
              <Button
                type="button"
                startIcon={<ActionIcon name="envelope-simple" />}
                disabled={saving || checking || blocked}
                onClick={email.open}
              >
                Compor e-mail
              </Button>
            )}
            {requiresSale && (
              <>
                <TextField
                  label="Descrição da venda"
                  value={saleDescription}
                  required
                  disabled={saving || blocked}
                  onChange={(e) => setSaleDescription(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 60 } }}
                />
                <TextField
                  label="Valor da venda (R$)"
                  required
                  value={saleValue}
                  disabled={saving || blocked}
                  onChange={(e) => setSaleValue(e.target.value)}
                  slotProps={{ htmlInput: { inputMode: "decimal" } }}
                />
                <TextField
                  label="Forma de pagamento"
                  required
                  value={paymentMethod}
                  disabled={saving || blocked}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
                {proposals
                  .filter((p) => !cancelIds.includes(p.id))
                  .map((p) => (
                    <FormControlLabel
                      key={p.id}
                      label={`Vincular proposta #${p.id} · R$ ${p.value}`}
                      control={
                        <Checkbox
                          checked={saleProposalIds.includes(p.id)}
                          disabled={saving || blocked}
                          onChange={(e) =>
                            setSaleProposalIds(
                              e.target.checked
                                ? [...saleProposalIds, p.id]
                                : saleProposalIds.filter((id) => id !== p.id),
                            )
                          }
                        />
                      }
                    />
                  ))}
              </>
            )}
          </>
        )}
        {needsBlockConfirmation && (
          <div>
            <FormControlLabel
              label={blockApprovalRequired ? "Solicitar bloqueio deste cliente" : "Confirmo a inativação deste cliente"}
              control={
                <Checkbox
                  checked={confirmInactivation}
                  disabled={saving || blocked}
                  onChange={(e) => setConfirmInactivation(e.target.checked)}
                />
              }
            />
            {blockApprovalRequired && (
              <p className="text-sm text-slate-500 dark:text-slate-300">
                O cliente será inativado se um administrador aprovar a solicitação.
              </p>
            )}
          </div>
        )}
        {requiresScheduleDate && (
          <SchedulePicker checkLocalTime={scheduleWindow.checkLocalTime}
            value={scheduleDate}
            onChange={changeScheduleDate}
            disabled={saving || blocked}
            availabilityRevision={availabilityRevision}
          />
        )}
        {scheduleWindow.panel}

        {requiresProposal && (
          <TextField
            label="Valor da proposta (R$)"
            required
            value={proposalValue}
            disabled={saving || blocked}
            onChange={(e) => setProposalValue(e.target.value)}
            helperText="Valor positivo, com até duas casas decimais."
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
          />
        )}
        {requiresCancellation && (
          <div>
            {loadingProposals ? (
              <CircularProgress size={20} />
            ) : proposalError ? (
              <Alert severity="error">{proposalError}</Alert>
            ) : proposals.length === 0 ? (
              <Alert severity="warning">
                Não há propostas abertas para cancelar. Selecione outro resultado ou revise o
                cliente.
              </Alert>
            ) : (
              <>
                <p>Selecione as propostas a cancelar (máximo 20):</p>
                {proposals.map((p) => (
                  <FormControlLabel
                    key={p.id}
                    label={`#${p.id} · R$ ${p.value} · ${p.campaignName || "Campanha"}`}
                    control={
                      <Checkbox
                        checked={cancelIds.includes(p.id)}
                        disabled={
                          saving || blocked || (!cancelIds.includes(p.id) && cancelIds.length >= 20)
                        }
                        onChange={(e) =>
                          setCancelIds(
                            e.target.checked
                              ? [...cancelIds, p.id]
                              : cancelIds.filter((id) => id !== p.id),
                          )
                        }
                      />
                    }
                  />
                ))}
              </>
            )}
          </div>
        )}
        {scheduleError && <Alert severity="error">{scheduleError}</Alert>}
        {holidayConfirmation && (
          <Alert severity="warning">
            <strong>{holidayConfirmation}</strong>
            <div>Confirme a finalização com agendamento no feriado.</div>
          </Alert>
        )}
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="contained"
            color="secondary"
            onClick={closeModal}
            disabled={saving || checking}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="contained"
            color="success"
            className="ip-action-solid"
            data-action-tone="success"
            startIcon={<ActionIcon name="check-circle" />}
            onClick={() => void handleConfirm()}
            disabled={
              loadingResults ||
              !finishOptions ||
              saving ||
              blocked ||
              !selectedResult ||
              (requiresProposal && !validProposal) ||
              (requiresCancellation &&
                (!cancelIds.length || loadingProposals || !!proposalError)) ||
              !surveyReady ||
              (needsBlockConfirmation && !confirmInactivation) ||
              (advanced &&
                ((observationNeeded && !observation.trim()) ||
                  (finishOptions?.phaseRequired && !phaseContactId) ||
                  (requiresSale &&
                    (!saleDescription.trim() || !paymentMethod.trim() || !saleValue)))) ||
              queueActionIncomplete ||
              (requiresScheduleDate && (!scheduleDate || scheduleWindow.blocked))
            }
          >
            {saving ? "Finalizando..." : holidayConfirmation ? "Finalizar em feriado" : "Finalizar"}
          </Button>
        </div>
      </form>
      {email.dialog}
      <RepurchaseDialog prompt={prompt} busy={saving} onCancel={() => setPrompt(null)}
        onConfirm={confirmation => { setPrompt(null); void handleConfirm(confirmation); }} />
    </div>
  );
}

