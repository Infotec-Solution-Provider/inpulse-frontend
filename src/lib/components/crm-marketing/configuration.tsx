"use client";
import { UiIcon } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { crmError, initialSelection, sameSelection } from "@/lib/crm-marketing-form";
import type {
  CrmCampaignConfiguration,
  CrmSelectionCriteria,
  CrmSelectionPreview,
} from "@/lib/sdk-local/types/crm-marketing.types";
import { ArrowForward, ExpandMore } from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Tabs,
  Tab,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CrmLookup,
  CrmMarketingFrame,
  useCrmMutation,
  useCrmSession,
  type LookupKind,
} from "./shared";
import GenerationPanel from "./generation";
import CampaignMembers from "./campaign-members";

export default function CrmConfigurationPage({ campaignId }: { campaignId: number }) {
  return (
    <CrmMarketingFrame title={`Configurar campanha ${campaignId}`}>
      <ConfigurationPanel key={campaignId} campaignId={campaignId} />
    </CrmMarketingFrame>
  );
}
export function ConfigurationPanel({
  campaignId,
  sectionOverride,
  hideTabs = false,
  onChanged,
  onSectionChange,
}: {
  campaignId: number;
  sectionOverride?: number;
  hideTabs?: boolean;
  onChanged?: () => void;
  onSectionChange?: (section: number) => void;
}) {
  const { client } = useCrmSession(),
    current = useRef(client),
    mutation = useCrmMutation();
  current.current = client;
  const [localSection, setSection] = useState(0),
    section = sectionOverride ?? localSection,
    openSection = onSectionChange ?? setSection;
  const [original, setOriginal] = useState<CrmCampaignConfiguration | null>(null),
    [criteria, setCriteria] = useState<CrmSelectionCriteria>(initialSelection),
    [preview, setPreview] = useState<CrmSelectionPreview | null>(null),
    [loading, setLoading] = useState(true),
    [previewing, setPreviewing] = useState(false),
    [loadError, setLoadError] = useState(""),
    [reload, setReload] = useState(0);
  const sequence = useRef(0),
    alive = useRef(true),
    explicitReload = useRef(false);
  const originalRef = useRef(original),
    criteriaRef = useRef(criteria);
  originalRef.current = original;
  criteriaRef.current = criteria;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setPreview(null);
    setPreviewing(false);
    sequence.current++;
    void client
      .configuration(campaignId)
      .then((data) => {
        if (!active) return;
        if (
          explicitReload.current ||
          !originalRef.current ||
          sameSelection(criteriaRef.current, originalRef.current.criteria ?? initialSelection)
        ) {
          setOriginal(data);
          setCriteria(data.criteria ?? { ...initialSelection });
        }
        if (explicitReload.current) {
          mutation.reconcile();
          explicitReload.current = false;
          mutation.setSuccess(
            "Configuração recarregada. Confira os critérios e gere uma nova prévia.",
          );
        }
      })
      .catch((error) => {
        if (active) setLoadError(crmError(error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, campaignId, reload]);
  function change(next: Partial<CrmSelectionCriteria>) {
    sequence.current++;
    setPreview(null);
    setPreviewing(false);
    setCriteria((current) => ({ ...current, ...next }));
    mutation.setError("");
    mutation.setSuccess("");
  }
  async function showPreview() {
    const version = ++sequence.current,
      started = client;
    setPreviewing(true);
    setPreview(null);
    mutation.setError("");
    mutation.setSuccess("");
    try {
      const result = await client.preview(criteria);
      if (alive.current && sequence.current === version && started === current.current) {
        if (!sameSelection(result.criteria, criteria)) {
          mutation.setError(
            "Os critérios da prévia diferem dos filtros atuais. Confira o público e tente novamente.",
          );
          return;
        }
        setPreview(result);
      }
    } catch (error) {
      if (alive.current && sequence.current === version) mutation.setError(crmError(error).message);
    } finally {
      if (alive.current && sequence.current === version) setPreviewing(false);
    }
  }
  async function save() {
    if (disabled || !original || !preview || previewing) return;
    const result = await mutation.write(() =>
      client.configure(campaignId, criteria, {
        SQL_CAMPANHA: original.SQL_CAMPANHA,
        GERADO_LISTA: original.GERADO_LISTA,
      }),
    );
    if (result) {
      setOriginal(result.value);
      setPreview(null);
      onChanged?.();
      setCriteria(result.value.criteria ?? criteria);
      mutation.setSuccess("Critérios salvos. A lista está marcada para geração.");
    }
  }
  function reloadConfiguration() {
    if (
      dirty &&
      !window.confirm(
        "Recarregar a configuração descarta os critérios ainda não salvos. Continuar?",
      )
    )
      return;
    explicitReload.current = true;
    setReload((value) => value + 1);
  }
  const dirty = Boolean(
    original && !sameSelection(criteria, original.criteria ?? initialSelection),
  );
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  const disabled = loading || mutation.busy || mutation.gate || Boolean(loadError) || !original,
    multi: {
      key: "segmentIds" | "groupIds" | "originIds" | "operatorIds";
      kind: LookupKind;
      label: string;
    }[] = [
      { key: "segmentIds", kind: "segments", label: "Segmentos" },
      { key: "groupIds", kind: "groups", label: "Grupos de clientes" },
      { key: "originIds", kind: "origins", label: "Origens" },
      { key: "operatorIds", kind: "operators", label: "Responsável atual do cliente" },
    ];
  if (!Number.isSafeInteger(campaignId) || campaignId < -2147483648 || campaignId > 2147483647)
    return <Alert severity="error">Código de campanha inválido.</Alert>;
  const filtersSx = {
    display: "grid",
    gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: 2,
  };
  const panel = (index: number) => ({
    active: section === index,
    id: hideTabs ? `campaign-detail-panel-${index + 1}` : `campaign-panel-${index}`,
    labelledBy: hideTabs ? `campaign-detail-tab-${index + 1}` : `campaign-section-${index}`,
  });
  const prepared = original?.managed && !dirty && !disabled;
  return (
    <Stack gap={2}>
      {!hideTabs && (
        <Tabs
          value={section}
          onChange={(_, value) => openSection(value)}
          variant="scrollable"
          allowScrollButtonsMobile
          aria-label="Configuração da campanha"
        >
          {["Público", "Equipe", "Operação"].map((label, index) => (
            <Tab
              key={label}
              label={label}
              id={`campaign-section-${index}`}
              aria-controls={`campaign-panel-${index}`}
            />
          ))}
        </Tabs>
      )}
      <CampaignTab {...panel(0)}>
        <Stack gap={2}>
          {loading && <LinearProgress aria-label="Carregando configuração" />}
          {loadError && <Alert severity="error">{loadError}</Alert>}
          {original && !original.managed && original.SQL_CAMPANHA && (
            <Alert severity="warning">
              Esta campanha usa uma seleção anterior. Salvar os critérios abaixo substituirá a
              seleção atual.
            </Alert>
          )}
          <Box
            sx={{
              display: "grid",
              gap: 2,
              alignItems: "start",
              gridTemplateColumns: {
                xs: "minmax(0, 1fr)",
                lg: "minmax(0, 1fr) minmax(280px, 30%)",
              },
            }}
          >
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, minWidth: 0 }}>
              <Stack gap={2}>
                <Box>
                  <Typography variant="h6" component="h3">
                    Quem participa da campanha
                  </Typography>
                  <Typography variant="body2" color="text.secondary" mt={0.5}>
                    Deixe em branco os filtros que quiser ignorar. A unidade aqui é a do cliente.
                  </Typography>
                </Box>
                <Box sx={filtersSx}>
                  <TextField
                    select
                    label="Situação dos clientes"
                    value={criteria.active}
                    disabled={disabled}
                    onChange={(event) =>
                      change({ active: event.target.value as CrmSelectionCriteria["active"] })
                    }
                  >
                    <MenuItem value="SIM">Ativos</MenuItem>
                    <MenuItem value="NAO">Inativos</MenuItem>
                    <MenuItem value="all">Todos</MenuItem>
                  </TextField>
                  <CrmLookup
                    kind="units"
                    label="Unidade dos clientes"
                    value={criteria.unitId === null ? null : String(criteria.unitId)}
                    disabled={disabled}
                    onChange={(value) =>
                      change({ unitId: typeof value === "string" ? Number(value) : null })
                    }
                  />
                </Box>
                <Typography variant="subtitle2" component="h4">
                  Perfil e responsável
                </Typography>
                <Box sx={filtersSx}>
                  {multi.map((field) => (
                    <CrmLookup
                      key={field.key}
                      kind={field.kind}
                      label={field.label}
                      multiple
                      value={criteria[field.key].map(String)}
                      disabled={disabled}
                      onChange={(values) =>
                        change({
                          [field.key]: Array.isArray(values)
                            ? values.map(Number).sort((a, b) => a - b)
                            : [],
                        })
                      }
                    />
                  ))}
                </Box>
                <Typography variant="subtitle2" component="h4">
                  Localização
                </Typography>
                <Box sx={filtersSx}>
                  <CrmLookup
                    kind="states"
                    label="Estado"
                    value={criteria.state}
                    disabled={disabled}
                    onChange={(value) =>
                      change({ state: typeof value === "string" ? value : null })
                    }
                  />
                  <CrmLookup
                    kind="cities"
                    label="Cidade"
                    value={criteria.city}
                    disabled={disabled}
                    onChange={(value) => change({ city: typeof value === "string" ? value : null })}
                  />
                </Box>
                <Stack direction="row" flexWrap="wrap" gap={1} justifyContent="space-between">
                  <Button
                    size="small"
                    startIcon={<UiIcon name="refresh" scale="row" />}
                    disabled={mutation.busy || loading}
                    onClick={reloadConfiguration}
                  >
                    {mutation.gate ? "Conferir configuração" : "Recarregar configuração"}
                  </Button>
                  {dirty && (
                    <Button
                      size="small"
                      disabled={disabled}
                      onClick={() => change(original?.criteria ?? initialSelection)}
                    >
                      Desfazer alterações
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Paper>
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, minWidth: 0 }}>
              <Stack gap={1.5}>
                <Box aria-live="polite">
                  <Typography variant="h6" component="h3">
                    {preview
                      ? `${preview.totalRows.toLocaleString("pt-BR")} ${preview.totalRows === 1 ? "cliente" : "clientes"} na prévia`
                      : dirty
                        ? "Alterações não salvas"
                        : prepared
                          ? "Público configurado"
                          : "Conferir público"}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" mt={0.5}>
                    {preview
                      ? "Salvar prepara a lista. Você gera os agendamentos na aba Operação."
                      : prepared
                        ? "Consulte a prévia para revisar a seleção ou prepare os agendamentos."
                        : "Confira a quantidade de clientes antes de salvar os critérios."}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  A prévia considera as exceções de clientes, segmentos, estados e cidades.
                </Typography>
                {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
                {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
                {mutation.gate && (
                  <Alert severity="warning">
                    Confira a configuração antes de salvar novamente.
                  </Alert>
                )}
                <Button
                  startIcon={<UiIcon name="view" scale="row" />}
                  disabled={disabled || previewing}
                  onClick={() => void showPreview()}
                  variant={preview || prepared ? "outlined" : "contained"}
                >
                  {previewing ? "Consultando público…" : "Prévia do público"}
                </Button>
                <Button
                  startIcon={<UiIcon name="finish" scale="row" />}
                  disabled={disabled || !preview || previewing}
                  variant={preview ? "contained" : "outlined"}
                  onClick={() => void save()}
                >
                  {mutation.busy ? "Salvando…" : "Salvar critérios"}
                </Button>
                {prepared && (
                  <Button
                    variant={preview ? "text" : "contained"}
                    endIcon={<ArrowForward />}
                    onClick={() => openSection(2)}
                  >
                    Preparar agendamentos
                  </Button>
                )}
              </Stack>
            </Paper>
          </Box>
          {original?.SQL_CAMPANHA && (
            <Accordion variant="outlined" disableGutters sx={{ "&::before": { display: "none" } }}>
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Typography>Consultar seleção salva</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TextField
                  fullWidth
                  multiline
                  minRows={3}
                  maxRows={8}
                  value={original.SQL_CAMPANHA}
                  slotProps={{ input: { readOnly: true } }}
                  label="Consulta de seleção (somente leitura)"
                />
              </AccordionDetails>
            </Accordion>
          )}
        </Stack>
      </CampaignTab>
      <CampaignTab {...panel(1)}>
        <CampaignMembers campaignId={campaignId} />
      </CampaignTab>
      <CampaignTab {...panel(2)}>
        {(dirty || mutation.gate || loadError) && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            action={<Button onClick={() => openSection(0)}>Revisar público</Button>}
          >
            {mutation.gate || loadError
              ? "Confira a configuração do público antes de preparar um lote."
              : "Salve ou desfaça as alterações do público antes de preparar um lote."}
          </Alert>
        )}
        <GenerationPanel
          campaignId={campaignId}
          configuration={original}
          disabled={disabled || dirty}
          onReload={() => {
            setReload((value) => value + 1);
            onChanged?.();
          }}
        />
      </CampaignTab>
    </Stack>
  );
}

// Avoid requests for unopened sections. Keep visited sections mounted to preserve their drafts.
function CampaignTab({
  active,
  id,
  labelledBy,
  children,
}: {
  active: boolean;
  id: string;
  labelledBy: string;
  children: ReactNode;
}) {
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  return (
    <Box role="tabpanel" id={id} aria-labelledby={labelledBy} hidden={!active}>
      {(active || visited) && children}
    </Box>
  );
}
