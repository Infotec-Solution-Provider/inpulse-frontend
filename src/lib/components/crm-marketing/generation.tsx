"use client";
import RecordLink from "@/lib/components/record-link";
import { RepurchaseDialog, parseRepurchaseError, type RepurchasePrompt, type RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { CrmToolbar, OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useCrmQueryState } from "@/lib/ui-system/query-state";
import CrmCampaignGenerationClient, {
  type CrmGenerationPreview,
} from "@/lib/sdk-local/crm-campaign-generation.client";
import type { CrmCampaignConfiguration } from "@/lib/sdk-local/types/crm-marketing.types";
import { civilTimeLabel, crmNow, windowReason } from "@/lib/components/schedule-picker/window";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import { crmError } from "@/lib/crm-marketing-form";
import {
  Alert,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Button,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { CrmLookup, useCrmMutation, useCrmSession } from "./shared";
function isScheduleBlock(error: unknown): boolean {
  const { status, code, outcome } = getCustomerSegmentsError(error);
  return (
    status === 409 &&
    outcome !== "UNKNOWN" &&
    (code === "SCHEDULE_HOLIDAY_BLOCKED" || code === "SCHEDULE_WINDOW_BLOCKED")
  );
}

function BatchTimes({ at, offsets }: { at: string; offsets: number[] }) {
  // Use UTC arithmetic on civil values so a browser in another time zone never shifts the date.
  const crm = Date.parse(at.replace(" ", "T") + "Z");
  return (
    <Stack>
      <Typography variant="body2">CRM · {civilTimeLabel(at)}</Typography>
      {offsets.map((offset) => {
        const local = new Date(crm + offset * 3_600_000).toISOString();
        const zone =
          offset === 0 ? "mesmo fuso do CRM" : `CRM ${offset > 0 ? "+" : "−"}${Math.abs(offset)} h`;
        return (
          <Typography variant="body2" key={offset}>
            Clientes ({zone}) · {civilTimeLabel(local)}
          </Typography>
        );
      })}
    </Stack>
  );
}

export default function GenerationPanel({
  campaignId,
  configuration,
  disabled,
  onReload,
}: {
  campaignId: number;
  configuration: CrmCampaignConfiguration | null;
  disabled: boolean;
  onReload: () => void;
}) {
  const { client, token, instance } = useCrmSession(),
    api = useMemo(
      () =>
        new CrmCampaignGenerationClient(
          process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002",
          token,
          instance,
        ),
      [token, instance],
    ),
    mutation = useCrmMutation();
  const [confirm, setConfirm] = useState(false);
  const [repurchasePrompt, setRepurchasePrompt] = useState<RepurchasePrompt | null>(null);
  const [operatorName, setOperatorName] = useState<string | null>(null);
  const [operator, setOperator] = useState<string | null>(null),
    [date, setDate] = useState(crmNow),
    [preview, setPreview] = useState<CrmGenerationPreview | null>(null),
    [reading, setReading] = useState(false),
    [knownGenerated, setKnownGenerated] = useState(false),
    sequence = useRef(0),
    alive = useRef(true),
    current = useRef(api);
  current.current = api;
  const initialDate = useRef(date);
  const confirmedInput = useRef({ operator: null as string | null, date: initialDate.current });
  useCrmLeaveGuard(
    Boolean(
      preview ||
        operator !== confirmedInput.current.operator ||
        date !== confirmedInput.current.date,
    ),
    mutation.busy,
    mutation.gate,
  );
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    sequence.current++;
    setPreview(null);
    setRepurchasePrompt(null);
    setConfirm(false);
    setReading(false);
    setKnownGenerated(configuration?.GERADO_LISTA === "SIM");
  }, [api, campaignId, configuration?.SQL_CAMPANHA, configuration?.GERADO_LISTA]);
  function invalidate() {
    sequence.current++;
    setConfirm(false);
    mutation.setError("");
    setPreview(null);
    setReading(false);
    mutation.setSuccess("");
  }
  function input() {
    const scheduledAt = date.replace("T", " "),
      parsed = new Date(`${date}Z`);
    if (
      !operator ||
      !/^[1-9]\d*$/.test(operator) ||
      Number(operator) > 2147483647 ||
      !/^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(scheduledAt) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 19) !== date
    )
      throw new Error("Selecione um usuário e uma data/hora válida para os agendamentos.");
    return { operatorId: Number(operator), scheduledAt };
  }
  async function inspect() {
    let data;
    try {
      data = input();
    } catch (error) {
      mutation.setError(error instanceof Error ? error.message : "Confira os campos.");
      return;
    }
    const version = ++sequence.current,
      started = api;
    setReading(true);
    setPreview(null);
    mutation.setError("");
    try {
      const response = await api.preview(campaignId, data);
      if (alive.current && version === sequence.current && started === current.current)
        setPreview(response);
    } catch (error) {
      if (alive.current && version === sequence.current) {
        mutation.setError(crmError(error).message);
      }
    } finally {
      if (alive.current && version === sequence.current) setReading(false);
    }
  }
  async function generate(repurchase?: RepurchaseConfirmation) {
    if (!preview || cannotGenerate) return;
    const result = await mutation.write(async () => {
      try {
        const data = await api.generate(campaignId, {
          operatorId: preview.operatorId,
          scheduledAt: preview.scheduledAt,
          expectedCount: preview.batchCount,
          expected: preview.expected,
          ...(repurchase ? { repurchase } : {}),
        });
        return { kind: "generated" as const, data };
      } catch (error) {
        const prompt = parseRepurchaseError(error);
        if (prompt) return { kind: "repurchase" as const, prompt };
        if (!isScheduleBlock(error)) throw error;
        return { kind: "blocked" as const, message: crmError(error).message };
      }
    });
    if (result) {
      if (result.value.kind === "repurchase") {
        setRepurchasePrompt(result.value.prompt);
        return;
      }
      if (result.value.kind === "blocked") {
        setPreview(null);
        mutation.setError(result.value.message);
        return;
      }
      const generated = result.value.data;
      confirmedInput.current = {
        operator: String(preview.operatorId),
        date: preview.scheduledAt.replace(" ", "T"),
      };
      setPreview(null);
      setKnownGenerated(generated.GERADO_LISTA === "SIM");
      mutation.setSuccess(
        `${generated.insertedCount.toLocaleString("pt-BR")} agendamentos gerados.${generated.hasMore ? " Confira o próximo lote antes de gerar." : ""}`,
      );
      onReload();
      if (generated.hasMore) await inspect();
    }
  }
  async function reconcile() {
    const version = ++sequence.current,
      started = api;
    setReading(true);
    try {
      const config = await client.configuration(campaignId);
      if (!alive.current || version !== sequence.current || started !== current.current) return;
      setKnownGenerated(config.GERADO_LISTA === "SIM");
      setPreview(null);
      mutation.reconcile();
      mutation.setSuccess(
        "Situação da campanha conferida. Revise os agendamentos antes de continuar.",
      );
      onReload();
    } catch (error) {
      if (alive.current) mutation.setError(crmError(error).message);
    } finally {
      if (alive.current && version === sequence.current) setReading(false);
    }
  }
  const blocked = disabled || mutation.busy || mutation.gate || !configuration?.managed;
  const schedule = preview?.scheduleWindow;
  const suggestion = schedule && !schedule.allowed ? schedule.nextAt : null;
  const cannotGenerate =
    blocked ||
    reading ||
    !preview ||
    preview.batchCount < 1 ||
    preview.batchCount > preview.limit ||
    Boolean(schedule && !schedule.allowed);
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack gap={2}>
        <Typography variant="h6">Gerar agendamentos</Typography>
        <Typography color="text.secondary" variant="body2">
          Escolha o responsável e a data/hora dos novos agendamentos. Clientes já vinculados a esta
          campanha são preservados.
        </Typography>
        {!configuration?.managed && (
          <Alert severity="info">
            Salve os critérios estruturados da campanha para preparar a geração.
          </Alert>
        )}
        {knownGenerated && (
          <Alert severity="info">
            Uma geração já foi concluída. Prepare uma nova prévia para acrescentar clientes
            elegíveis; os vínculos existentes serão preservados.
          </Alert>
        )}
        {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
        {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
        {reading && <LinearProgress aria-label="Conferindo geração" />}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
          <CrmLookup
            kind="operators"
            label="Responsável pelos novos agendamentos"
            onLabelChange={setOperatorName}
            value={operator}
            disabled={blocked}
            onChange={(value) => {
              invalidate();
              setOperator(typeof value === "string" ? value : null);
            }}
          />
          <TextField
            label="Data e hora no CRM"
            type="datetime-local"
            value={date}
            disabled={blocked}
            onChange={(event) => {
              invalidate();
              setDate(
                event.target.value.length === 16 ? `${event.target.value}:00` : event.target.value,
              );
            }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }}
          />
        </Box>
        {preview && (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack gap={1}>
              <Typography fontWeight={700}>Revisão do próximo lote</Typography>
              <Typography variant="body2">
                Responsável:{" "}
                <RecordLink reference={{ kind: "user", id: operator }}>
                  {operatorName ?? `Usuário ${operator}`}
                </RecordLink>
              </Typography>
              {preview.selectedCount !== undefined && (
                <Typography variant="body2">
                  Público correspondente: {preview.selectedCount.toLocaleString("pt-BR")} clientes
                </Typography>
              )}
              <Typography variant="body2">
                Novos elegíveis: {preview.eligibleCount.toLocaleString("pt-BR")}
              </Typography>
              <Typography variant="body2">
                Já vinculados{" "}
                {preview.alreadyLinkedInSelectionCount === undefined
                  ? "à campanha"
                  : "neste público"}
                :{" "}
                {(
                  preview.alreadyLinkedInSelectionCount ?? preview.alreadyLinkedCount
                ).toLocaleString("pt-BR")}
              </Typography>
              {preview.withoutDialablePhoneCount !== undefined && (
                <Typography variant="body2">
                  Sem telefone válido neste público:{" "}
                  {preview.withoutDialablePhoneCount.toLocaleString("pt-BR")}
                </Typography>
              )}
              <Typography fontWeight={700}>
                Este lote: {preview.batchCount.toLocaleString("pt-BR")} agendamentos
              </Typography>
              <Typography variant="caption">
                Limite de {preview.limit.toLocaleString("pt-BR")} por lote.
                {!schedule && <> Data e hora no CRM: {preview.scheduledAt}.</>}
              </Typography>
              {schedule && (
                <Alert severity={schedule.allowed && !schedule.fallbackCount ? "success" : "warning"}>
                  <Stack gap={1}>
                    <strong>
                      {schedule.allowed
                        ? "Horário disponível para todo o lote."
                        : windowReason(schedule.reason)}
                    </strong>
                    {schedule.fallbackCount ? (
                      <span>
                        Usamos o horário de Brasília para {schedule.fallbackCount === 1
                          ? "1 cliente sem localização identificada."
                          : `${schedule.fallbackCount} clientes sem localização identificada.`}
                      </span>
                    ) : null}
                    <BatchTimes at={preview.scheduledAt} offsets={schedule.offsets} />
                    {suggestion && (
                      <>
                        <strong>Próximo horário comum ao lote</strong>
                        <BatchTimes at={suggestion} offsets={schedule.offsets} />
                        <Button
                          variant="outlined"
                          sx={{ alignSelf: "flex-start" }}
                          disabled={blocked || reading}
                          onClick={() => {
                            invalidate();
                            setDate(suggestion.replace(" ", "T"));
                            mutation.setSuccess(
                              "Horário preenchido. Faça uma nova prévia para validar o lote.",
                            );
                          }}
                        >
                          Usar horário sugerido
                        </Button>
                      </>
                    )}
                    {!schedule.allowed && !suggestion && (
                      <Typography variant="body2">
                        Nenhum horário comum encontrado. Confira os dados e faça outra prévia.
                      </Typography>
                    )}
                  </Stack>
                </Alert>
              )}
              {preview.batchCount === 0 && (
                <Alert severity="info">Nenhum novo cliente elegível para gerar agora.</Alert>
              )}
            </Stack>
          </Paper>
        )}
        <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
          {mutation.gate && (
            <Button disabled={reading || mutation.busy} onClick={() => void reconcile()}>
              Conferir geração
            </Button>
          )}
          <Button
            variant="outlined"
            disabled={blocked || reading || !operator}
            onClick={() => {
              mutation.setSuccess("");
              void inspect();
            }}
          >
            Prévia dos agendamentos
          </Button>
          <Button variant="contained" disabled={cannotGenerate} onClick={() => setConfirm(true)}>
            {mutation.busy
              ? "Gerando…"
              : preview
                ? `Gerar próximos ${preview.batchCount.toLocaleString("pt-BR")} de ${preview.eligibleCount.toLocaleString("pt-BR")}`
                : "Gerar agendamentos"}
          </Button>
        </Stack>
      </Stack>
      <Dialog
        open={confirm}
        onClose={() => {
          if (!mutation.busy) setConfirm(false);
        }}
        aria-labelledby="generation-confirm-title"
      >
        <DialogTitle id="generation-confirm-title">Confirmar geração do lote?</DialogTitle>
        <DialogContent>
          {preview?.batchCount.toLocaleString("pt-BR")} novos agendamentos serão gerados para o
          usuário selecionado em {date.replace("T", " ")}. Confira a prévia antes de confirmar.
        </DialogContent>
        <DialogActions>
          <Button disabled={mutation.busy} onClick={() => setConfirm(false)}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={cannotGenerate}
            onClick={() => {
              setConfirm(false);
              void generate();
            }}
          >
            Confirmar lote
          </Button>
        </DialogActions>
      </Dialog>
      <RepurchaseDialog prompt={repurchasePrompt} busy={mutation.busy}
        onCancel={() => setRepurchasePrompt(null)}
        onConfirm={confirmation => { setRepurchasePrompt(null); void generate(confirmation); }} />
    </Paper>
  );
}
