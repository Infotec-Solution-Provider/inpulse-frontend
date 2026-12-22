"use client";
import { useEffect, useRef, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore } from "@mui/icons-material";
import {
  crmDraft,
  crmExpected,
  crmLabels,
  crmPayload,
  type CrmDraft,
} from "@/lib/crm-marketing-form";
import type {
  CrmMarketingField,
  CrmMarketingRecord,
} from "@/lib/sdk-local/types/crm-marketing.types";
import type { CrmUnitDetail } from "@/lib/sdk-local/types/crm-units.types";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { CrmLookup, NullableCrmField, useCrmMutation, useCrmSession } from "./shared";
import { cycleLabels } from "./campaign-common";
import { formActionsSx } from "./workspace-styles";

/** The same editor serves the unit and the cross-unit entry point. */
export default function CampaignEditor({
  original,
  unitId,
  initialUnit,
  unitName,
  usedTypes = [],
  renameReason,
  onSaved,
  onCancel,
}: {
  original?: CrmMarketingRecord;
  unitId?: number;
  initialUnit?: string;
  unitName?: string | null;
  usedTypes?: string[];
  renameReason?: string;
  onSaved: (record: CrmMarketingRecord) => void;
  onCancel: () => void;
}) {
  const { client } = useCrmSession(),
    mutation = useCrmMutation();
  const base = useRef(original).current,
    currentClient = useRef(client);
  currentClient.current = client;
  const attempt = useRef<{ baseline: number[]; name: string; unit: number } | null>(null);
  const [reconciling, setReconciling] = useState(false),
    [candidates, setCandidates] = useState<CrmMarketingRecord[]>([]);
  const [fields, setFields] = useState<CrmMarketingField[]>([]),
    [draft, setDraft] = useState<CrmDraft>({}),
    [initial, setInitial] = useState<CrmDraft>({}),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null),
    seeded = useRef(false);
  const [mode, setMode] = useState("audience-manual");
  const [unitDetail, setUnitDetail] = useState<CrmUnitDetail | null>(null),
    [unitError, setUnitError] = useState(false),
    [reload, setReload] = useState(0);
  const selectedUnit = draft.UNIDADE;
  useEffect(() => {
    if (original || unitId !== undefined || !selectedUnit) return;
    let active = true;
    setUnitError(false);
    setUnitDetail(null);
    void client
      .unit(Number(selectedUnit))
      .then((detail) => {
        if (active) setUnitDetail(detail);
      })
      .catch(() => {
        if (active) setUnitError(true);
      });
    return () => {
      active = false;
    };
  }, [client, selectedUnit, original, unitId, reload]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    void client
      .schema("campaigns")
      .then(({ fields }) => {
        if (!active) return;
        setFields(fields);
        if (!seeded.current) {
          const next = crmDraft(fields, base);
          if (!original) {
            next.PAUSADA = "SIM";
            next.UNIDADE = unitId === undefined ? (initialUnit ?? null) : String(unitId);
            next.TIPO = null;
          }
          setDraft(next);
          setInitial(next);
          seeded.current = true;
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoadError("Não foi possível abrir os dados da campanha.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [client, reload]);
  const unit = unitDetail?.data.CODIGO === Number(selectedUnit) ? unitDetail : null;
  const unitReady = unitId !== undefined || Boolean(unit);
  const occupied = unitId !== undefined ? usedTypes : (unit?.campaigns.map((c) => c.TIPO) ?? []);
  const available = Object.keys(cycleLabels).filter((type) => !occupied.includes(type));
  const cycle = !original && mode === "purchase-cycle";
  const role = draft.TIPO && available.includes(draft.TIPO) ? draft.TIPO : available[0];
  const selectedUnitName = unitName ?? unit?.data.DESCRICAO;
  const displayName = cycle
    ? selectedUnitName && role
      ? `${selectedUnitName} - ${role}`
      : ""
    : (draft.NOME ?? "");
  const dirty =
      JSON.stringify(draft) !== JSON.stringify(initial) ||
      (!original && mode !== "audience-manual"),
    locked = loading || !!loadError || mutation.busy || mutation.gate || reconciling,
    canSave = !locked && (original ? dirty : unitReady) && Boolean(displayName.trim());
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  useEffect(() => {
    if (mutation.error) errorRef.current?.focus();
  }, [mutation.error]);
  const change = (key: string, value: string | null) =>
    setDraft((current) => ({ ...current, [key]: value }));
  async function save() {
    if (!canSave) return;
    try {
      const payload = crmPayload(
        fields,
        {
          ...draft,
          NOME: displayName,
          ...(cycle ? { TIPO: role } : {}),
        },
        base,
      );
      if (!original) {
        if (draft.UNIDADE == null) throw new Error("Selecione a unidade da campanha.");
        payload.PAUSADA = "SIM";
        if (mode === "audience-manual") {
          payload.operationMode = mode;
          payload.organizationalUnitId = Number(draft.UNIDADE);
          payload.UNIDADE = null;
          payload.TIPO = null;
        }
      }
      if (!Object.keys(payload).length) {
        onCancel();
        return;
      }
      const result = await mutation.write(async () =>
        original
          ? client.patch("campaigns", original.CODIGO, {
              changes: payload,
              expected: crmExpected(fields, base!),
            })
          : (async () => {
              const before = await client.list("campaigns", {
                NOME: displayName.trim(),
                UNIDADE: String(draft.UNIDADE),
                page: 1,
                perPage: 100,
              });
              if (before.page.totalRows > 100)
                throw new Error(
                  "Refine o nome da campanha antes de criar; há muitos cadastros com nome semelhante.",
                );
              attempt.current = {
                baseline: before.data.map((row) => row.CODIGO),
                name: displayName.trim(),
                unit: Number(draft.UNIDADE),
              };
              return client.create("campaigns", payload);
            })(),
      );
      if (result) {
        setInitial(draft);
        onSaved(result.value);
      }
    } catch (error) {
      mutation.setError(error instanceof Error ? error.message : "Confira os campos.");
    }
  }
  async function reconcile(candidate?: CrmMarketingRecord) {
    const started = client;
    setReconciling(true);
    try {
      if (base || candidate) {
        const record = await client.detail("campaigns", (base ?? candidate)!.CODIGO);
        if (currentClient.current !== started) return;
        if (base) onCancel();
        else onSaved(record);
      } else if (attempt.current) {
        const snapshot = attempt.current;
        const response = await client.list("campaigns", {
          NOME: snapshot.name,
          UNIDADE: String(snapshot.unit),
          page: 1,
          perPage: 100,
        });
        if (currentClient.current !== started) return;
        const matches = response.data.filter(
          (row) => !snapshot.baseline.includes(row.CODIGO) && row.NOME === snapshot.name,
        );
        setCandidates(matches);
        mutation.setError(
          matches.length
            ? "Confira abaixo o cadastro encontrado. A criação permanece bloqueada até abrir o resultado."
            : "O resultado ainda não foi localizado. A criação permanece bloqueada para evitar repetição.",
        );
      } else
        mutation.setError(
          "Não foi possível identificar a solicitação. Confira os cadastros gravados antes de iniciar uma nova criação.",
        );
    } catch (error) {
      mutation.setError(
        error instanceof Error ? error.message : "Não foi possível conferir o resultado.",
      );
    } finally {
      setReconciling(false);
    }
  }
  const advanced = fields.filter(
    (field) =>
      !field.readOnly &&
      ![
        "CODIGO",
        "NOME",
        "DESCRICAO",
        "TIPO",
        "UNIDADE",
        "PAUSADA",
        "PRIORIDADE",
        "SQL_CAMPANHA",
        "GERADO_LISTA",
      ].includes(field.key),
  );
  return (
    <Stack
      component="form"
      gap={2}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      sx={{ minWidth: 0 }}
    >
      {loading && <LinearProgress aria-label="Carregando dados da campanha" />}
      {loadError && (
        <Alert
          severity="error"
          action={<Button onClick={() => setReload((r) => r + 1)}>Tentar novamente</Button>}
        >
          {loadError}
        </Alert>
      )}
      {mutation.error && (
        <Alert severity="error" ref={errorRef} tabIndex={-1}>
          {mutation.error}
        </Alert>
      )}
      {mutation.gate && (
        <Alert severity="warning">
          Confira a campanha gravada antes de tentar novamente. Seu texto foi preservado.{" "}
          <Button disabled={reconciling} onClick={() => void reconcile()}>
            Conferir campanha
          </Button>
        </Alert>
      )}
      {candidates.map((record) => (
        <Button
          key={record.CODIGO}
          variant="outlined"
          disabled={reconciling}
          onClick={() => void reconcile(record)}
        >
          Abrir resultado: {record.NOME} · código {record.CODIGO}
        </Button>
      ))}
      {!original && (
        <>
          <Typography variant="body2" color="text.secondary">
            A campanha começa pausada. Após criar, você poderá escolher os clientes e conferir o
            público.
          </Typography>
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
            }}
          >
            {unitId === undefined ? (
              <CrmLookup
                kind="units"
                label="Unidade da campanha"
                required
                value={draft.UNIDADE ?? null}
                disabled={locked}
                onChange={(v) => {
                  setDraft((current) => ({
                    ...current,
                    UNIDADE: typeof v === "string" ? v : null,
                    TIPO: null,
                  }));
                }}
              />
            ) : (
              <TextField
                label="Unidade da campanha"
                value={unitName ?? `Unidade ${unitId}`}
                slotProps={{ input: { readOnly: true } }}
              />
            )}
            <TextField
              select
              label="Forma de operação"
              slotProps={{ select: { SelectDisplayProps: { style: { whiteSpace: "normal" } } } }}
              value={mode}
              disabled={locked}
              onChange={(e) => setMode(e.target.value)}
            >
              <MenuItem value="audience-manual" sx={{ whiteSpace: "normal" }}>
                Público definido · geração manual
              </MenuItem>
              <MenuItem
                value="purchase-cycle"
                disabled={!unitReady || !available.length || !selectedUnitName}
              >
                Ciclo de compra
              </MenuItem>
            </TextField>
          </Box>
          {selectedUnit && unitError && (
            <Alert
              severity="error"
              action={<Button onClick={() => setReload((r) => r + 1)}>Tentar novamente</Button>}
            >
              Não foi possível conferir a unidade. Escolha outra ou tente novamente.
            </Alert>
          )}
          {selectedUnit && !unitReady && !unitError && (
            <LinearProgress aria-label="Conferindo unidade" />
          )}
          {unitReady && (!available.length || !selectedUnitName) && (
            <Alert severity={cycle ? "warning" : "info"}>
              {available.length
                ? "A unidade precisa de um nome para criar campanhas do ciclo de compra."
                : "Esta unidade já tem todos os papéis do ciclo de compra."}{" "}
              Escolha a geração manual para criar outra campanha.
            </Alert>
          )}
          {cycle && unitReady && !!available.length && (
            <TextField
              select
              label="Papel no ciclo de compra"
              value={role ?? ""}
              disabled={locked}
              onChange={(e) => change("TIPO", e.target.value)}
              helperText="Cada papel pode aparecer uma única vez por unidade."
            >
              {available.map((type) => (
                <MenuItem key={type} value={type}>
                  {cycleLabels[type]}
                </MenuItem>
              ))}
            </TextField>
          )}
        </>
      )}
      <TextField
        required={!cycle && !renameReason}
        autoFocus={Boolean(original && !renameReason)}
        label="Nome da campanha"
        value={displayName}
        disabled={locked}
        onChange={(e) => change("NOME", e.target.value)}
        slotProps={{
          htmlInput: { maxLength: fields.find((f) => f.key === "NOME")?.maxLength ?? 150 },
          input: { readOnly: Boolean(renameReason) || cycle },
        }}
        helperText={
          renameReason ||
          (cycle ? "O CRM monta o nome com a unidade e o papel no ciclo." : undefined)
        }
      />
      {fields.some((f) => f.key === "DESCRICAO") && (
        <TextField
          label="Descrição"
          multiline
          minRows={2}
          maxRows={6}
          value={draft.DESCRICAO ?? ""}
          disabled={locked}
          onChange={(e) => change("DESCRICAO", e.target.value)}
          inputProps={{ maxLength: fields.find((f) => f.key === "DESCRICAO")?.maxLength ?? 65535 }}
        />
      )}
      {!!advanced.length && (
        <Accordion disableGutters variant="outlined" sx={{ "&::before": { display: "none" } }}>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Typography>Configurações avançadas</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}
            >
              {advanced.map((field) => {
                const value = draft[field.key] ?? null;
                if (field.key === "OPERADOR")
                  return (
                    <CrmLookup
                      key={field.key}
                      kind="operators"
                      label="Operador da campanha"
                      value={value}
                      disabled={locked}
                      onChange={(next) => change(field.key, typeof next === "string" ? next : null)}
                    />
                  );
                if (field.key === "MAX_RESPOSTA" && field.type === "number")
                  return (
                    <TextField
                      key={field.key}
                      type="number"
                      label="Tempo para finalizar (segundos)"
                      value={value ?? ""}
                      disabled={locked}
                      required={!field.nullable}
                      slotProps={{ htmlInput: { min: field.min, max: field.max, step: 1 } }}
                      onChange={(event) => change(field.key, event.target.value || null)}
                    />
                  );
                if (field.key === "PAUSAR_AG_PUBLICA" && field.type === "enum")
                  return (
                    <TextField
                      key={field.key}
                      select
                      label="Pausar ligações sem operador"
                      value={value ?? "__null"}
                      disabled={locked}
                      onChange={(event) =>
                        change(
                          field.key,
                          event.target.value === "__null" ? null : event.target.value,
                        )
                      }
                    >
                      {(field.nullable || value === null) && (
                        <MenuItem disabled={!field.nullable} value="__null">
                          {field.nullable ? "Indefinido" : "Selecione"}
                        </MenuItem>
                      )}
                      {value !== null && !field.values?.includes(value) && (
                        <MenuItem value={value} disabled>
                          Valor anterior ({value || "vazio"})
                        </MenuItem>
                      )}
                      {field.values?.map((option) => (
                        <MenuItem key={option} value={option}>
                          {["SIM", "S"].includes(option)
                            ? "Sim"
                            : ["NAO", "N"].includes(option)
                              ? "Não"
                              : option}
                        </MenuItem>
                      ))}
                    </TextField>
                  );
                return field.type === "datetime" ? (
                  <CampaignDateField
                    key={field.key}
                    field={field}
                    value={draft[field.key] ?? null}
                    disabled={locked}
                    onChange={(v) => change(field.key, v)}
                  />
                ) : (
                  <NullableCrmField
                    key={field.key}
                    field={field}
                    label={
                      field.key === "PAUSAR_AG_PUBLICA"
                        ? "Pausar ligações sem operador"
                        : (crmLabels[field.key] ?? field.key)
                    }
                    value={draft[field.key] ?? null}
                    onChange={(v) => change(field.key, v)}
                    disabled={locked}
                  />
                );
              })}
            </Box>
          </AccordionDetails>
        </Accordion>
      )}
      {dirty && (
        <Typography variant="caption" color="text.secondary">
          Alterações não salvas
        </Typography>
      )}
      <Stack direction="row" gap={1} justifyContent="flex-end" flexWrap="wrap" sx={formActionsSx}>
        <Button
          disabled={mutation.busy || mutation.gate}
          onClick={() => {
            if (!dirty || window.confirm("Descartar alterações não salvas?")) onCancel();
          }}
        >
          Cancelar
        </Button>
        <Button variant="contained" type="submit" disabled={!canSave}>
          {mutation.busy ? "Salvando…" : original ? "Salvar alterações" : "Criar campanha"}
        </Button>
      </Stack>
    </Stack>
  );
}

function CampaignDateField({
  field,
  value,
  disabled,
  onChange,
}: {
  field: CrmMarketingField;
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  // Zero dates in older records must survive unrelated edits.
  const historical = value?.startsWith("0000-");
  return (
    <TextField
      label={crmLabels[field.key] ?? field.key}
      type="datetime-local"
      required={!field.nullable && !historical}
      value={historical ? "" : (value?.replace(" ", "T") ?? "")}
      disabled={disabled}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }}
      helperText={
        historical ? "Data antiga sem valor definido. Preencha para substituir." : "Horário do CRM"
      }
      onChange={(event) => {
        const next = event.target.value;
        onChange(next ? (next.length === 16 ? `${next}:00` : next) : null);
      }}
    />
  );
}
