"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowBack, EditOutlined, Pause, PlayArrow } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  LinearProgress,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { crmError, crmExpected } from "@/lib/crm-marketing-form";
import type { CrmCampaignContext } from "@/lib/sdk-local/types/crm-units.types";
import { CrmMarketingFrame, useCrmMutation, useCrmSession } from "./shared";
import { CampaignStatus, campaignRole } from "./campaign-common";
import CampaignEditor from "./campaign-editor";
import { ConfigurationPanel } from "./configuration";
import { workspaceSx } from "./workspace-styles";

const pauseOptions = [
  {
    field: "PAUSADA",
    label: "Campanha",
    description: "Suspende a fila normal da campanha. Algumas ligações prioritárias continuam elegíveis.",
    pause: "Pausar campanha",
    resume: "Retomar campanha",
    pausedMessage: "Campanha pausada.",
    resumedMessage: "Campanha retomada.",
  },
  {
    field: "PAUSAR_AG_PUBLICA",
    label: "Ligações sem operador",
    description: "Suspende a fila compartilhada, inclusive as ligações prioritárias sem operador atribuído.",
    pause: "Pausar ligações sem operador",
    resume: "Retomar ligações sem operador",
    pausedMessage: "Fila sem operador pausada.",
    resumedMessage: "Fila sem operador retomada.",
  },
] as const;
type PauseField = (typeof pauseOptions)[number]["field"];

export default function CrmCampaignDetailPage({
  campaignId,
  initialSection = "summary",
}: {
  campaignId: number;
  initialSection?: string;
}) {
  return (
    <CrmMarketingFrame title="Ficha da campanha">
      <CampaignDetail key={campaignId} campaignId={campaignId} initialSection={initialSection} />
    </CrmMarketingFrame>
  );
}
const sections = ["summary", "audience", "team", "operation"];
function CampaignDetail({
  campaignId,
  initialSection,
}: {
  campaignId: number;
  initialSection: string;
}) {
  const { client, instance } = useCrmSession(),
    router = useRouter(),
    params = useSearchParams(),
    mutation = useCrmMutation();
  const active = sections.indexOf(params.get("section") ?? initialSection),
    section = active < 0 ? 0 : active;
  const [context, setContext] = useState<CrmCampaignContext | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [editing, setEditing] = useState(false),
    [reload, setReload] = useState(0);
  const [confirmation, setConfirmation] = useState<{
    field: PauseField;
    original: CrmCampaignContext["campaign"];
  } | null>(null);
  const current = useRef(client);
  current.current = client;
  useEffect(() => {
    let active = true;
    const started = client;
    setLoading(true);
    setError("");
    void client
      .campaignContext(campaignId)
      .then((data) => {
        if (active && started === current.current) setContext(data);
      })
      .catch((f) => {
        if (active) setError(crmError(f).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, campaignId, reload]);
  function navigateSection(index: number) {
    const next = new URLSearchParams(params.toString());
    if (index) next.set("section", sections[index]);
    else next.delete("section");
    router.replace(`/${instance}/crm-campaigns/${campaignId}?${next}`, { scroll: false });
  }
  const campaign = context?.campaign,
    rawReturn = params.get("returnTo"),
    returnTo = rawReturn?.startsWith(`/${instance}/crm-`)
      ? rawReturn
      : context?.unit
        ? `/${instance}/crm-units/${context.unit.CODIGO}`
        : `/${instance}/crm-campaigns`;
  const actions = pauseOptions.map((option) => {
    const value = campaign?.[option.field];
    const resume = value === "SIM" || (option.field === "PAUSAR_AG_PUBLICA" && value === "S");
    const capability =
      option.field === "PAUSADA"
        ? context?.capabilities[resume ? "resume" : "pause"]
        : context?.capabilities.edit;
    const available = Boolean(campaign && Object.hasOwn(campaign, option.field));
    return {
      ...option,
      resume,
      capability,
      available,
      title: resume ? option.resume : option.pause,
    };
  });
  const selected = actions.find((action) => action.field === confirmation?.field);
  const locked = loading || Boolean(error) || mutation.busy || mutation.gate;
  const canConfirm = Boolean(
    confirmation &&
      campaign === confirmation.original &&
      selected?.available &&
      selected.capability?.allowed &&
      !locked,
  );
  async function toggle() {
    if (!canConfirm || !confirmation || !selected) return;
    const { original, field } = confirmation;
    setConfirmation(null);
    const result = await mutation.write(async () => {
      const schema = await client.schema("campaigns");
      return client.patch("campaigns", original.CODIGO, {
        changes: { [field]: selected.resume ? "NAO" : "SIM" },
        expected: crmExpected(schema.fields, original),
      });
    });
    if (result) {
      setContext((previous) =>
        previous && { ...previous, campaign: { ...previous.campaign, ...result.value } },
      );
      setReload((r) => r + 1);
      mutation.setSuccess(selected.resume ? selected.resumedMessage : selected.pausedMessage);
    }
  }
  return (
    <Stack gap={3} sx={workspaceSx}>
      <Dialog
        open={Boolean(selected)}
        onClose={() => setConfirmation(null)}
        fullWidth
        maxWidth="xs"
        aria-labelledby="campaign-operation-title"
        aria-describedby="campaign-operation-description"
      >
        <DialogTitle id="campaign-operation-title">{selected?.title}?</DialogTitle>
        <DialogContent>
          <Typography fontWeight={600} sx={{ mb: 1, overflowWrap: "anywhere" }}>
            {String(confirmation?.original.NOME ?? "")}
          </Typography>
          <DialogContentText id="campaign-operation-description">
            Os agendamentos e as ligações em atendimento serão preservados.
            {selected?.field === "PAUSAR_AG_PUBLICA" &&
              selected.resume &&
              campaign?.PAUSADA === "SIM" &&
              " A pausa da campanha continua ativa."}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button autoFocus onClick={() => setConfirmation(null)}>Cancelar</Button>
          <Button variant="contained" disabled={!canConfirm} onClick={() => void toggle()}>
            {selected?.title}
          </Button>
        </DialogActions>
      </Dialog>
      <Button
        component={Link}
        href={returnTo}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: "flex-start" }}
      >
        {context?.unit
          ? `Voltar para ${context.unit.DESCRICAO ?? "unidade"}`
          : "Todas as campanhas"}
      </Button>
      {loading && <LinearProgress aria-label="Carregando campanha" />}
      {(error || mutation.error) && <Alert severity="error">{error || mutation.error}</Alert>}
      {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
      {mutation.gate && (
        <Alert severity="warning">
          Confira a campanha antes de outra alteração.{" "}
          <Button
            onClick={() => {
              mutation.reconcile();
              setReload((r) => r + 1);
            }}
          >
            Conferir campanha
          </Button>
        </Alert>
      )}
      {context && campaign && (
        <>
          <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" gap={2}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h5" component="h2" sx={{ overflowWrap: "anywhere" }}>
                {String(campaign.NOME ?? "Campanha sem nome")}
              </Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5}>
                {context.unit?.DESCRICAO ?? "Sem unidade vinculada"} ·{" "}
                {campaignRole({ ...campaign, OPERATION_MODE: context.operationMode })}
              </Typography>
              <Box mt={1}>
                <CampaignStatus value={campaign.PAUSADA} />
              </Box>
            </Box>
            {!editing && (
              <Button
                startIcon={<EditOutlined />}
                onClick={() => setEditing(true)}
                disabled={loading || mutation.busy || mutation.gate}
                sx={{ alignSelf: "flex-start" }}
              >
                Editar dados
              </Button>
            )}
          </Stack>
          {editing && (
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
              <Typography variant="h6" mb={2}>
                Editar dados da campanha
              </Typography>
              <CampaignEditor
                original={campaign}
                unitName={context.unit?.DESCRICAO}
                renameReason={
                  !context.capabilities.rename.allowed
                    ? context.capabilities.rename.reasons.map((r) => r.message).join(" ")
                    : undefined
                }
                onCancel={() => {
                  setEditing(false);
                  setReload((r) => r + 1);
                }}
                onSaved={() => {
                  setEditing(false);
                  setReload((r) => r + 1);
                  mutation.setSuccess("Dados da campanha atualizados.");
                }}
              />
            </Paper>
          )}
          <Box hidden={editing}>
            <Tabs
              value={section}
              onChange={(_, next) => navigateSection(next)}
              variant="scrollable"
              allowScrollButtonsMobile
              aria-label="Seções da campanha"
            >
              {["Resumo", "Público", "Equipe", "Operação"].map((label, i) => (
                <Tab key={label} label={label} id={`campaign-detail-tab-${i}`} />
              ))}
            </Tabs>
            <Box hidden={section !== 0} role="tabpanel" aria-labelledby="campaign-detail-tab-0">
              <Stack gap={2}>
                {campaign.DESCRICAO && (
                  <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {String(campaign.DESCRICAO)}
                  </Typography>
                )}
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                    gap: 2,
                  }}
                >
                  {[
                    {
                      name: "Público da campanha",
                      body: campaign.SQL_CAMPANHA
                        ? "Seleção salva. Confira os critérios e a prévia antes de gerar."
                        : "Defina quais clientes devem participar da campanha.",
                      action: "Configurar público",
                      tab: 1,
                    },
                    {
                      name: "Equipe vinculada",
                      body: "Gerencie as pessoas vinculadas. O responsável pelos novos agendamentos é escolhido em cada lote.",
                      action: "Gerenciar equipe",
                      tab: 2,
                    },
                    {
                      name: "Operação",
                      body: "Gerencie a pausa das ligações e prepare lotes de agendamentos.",
                      action: "Abrir operação",
                      tab: 3,
                    },
                  ].map((item) => (
                    <Paper variant="outlined" key={item.name} sx={{ p: 2 }}>
                      <Typography fontWeight={700}>{item.name}</Typography>
                      <Typography variant="body2" color="text.secondary" mt={1} mb={1}>
                        {item.body}
                      </Typography>
                      <Button onClick={() => navigateSection(item.tab)}>{item.action}</Button>
                    </Paper>
                  ))}
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Código {campaign.CODIGO}
                  {campaign.TIPO ? ` · Papel legado: ${campaign.TIPO}` : ""} · Salvar dados ou
                  público não ativa a campanha nem gera agendamentos.
                </Typography>
              </Stack>
            </Box>
            {section === 3 && (
              <Paper
                component="section"
                aria-labelledby="campaign-pause-title"
                variant="outlined"
                sx={{ p: { xs: 2, md: 3 }, mb: 2 }}
              >
                <Stack gap={2}>
                  <Typography variant="h6" component="h2" id="campaign-pause-title">
                    Pausa de ligações
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Cada pausa pode ser ativada e retomada separadamente.
                  </Typography>
                  {actions.map((action) => (
                    <Stack key={action.field} gap={1.5}>
                      <Divider />
                      <Stack
                        direction={{ xs: "column", sm: "row" }}
                        alignItems={{ xs: "flex-start", sm: "center" }}
                        justifyContent="space-between"
                        gap={1.5}
                      >
                        <Stack gap={0.5}>
                          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
                            <Typography component="h3" fontWeight={700}>{action.label}</Typography>
                            {action.available && (action.field === "PAUSADA" ? (
                              <CampaignStatus value={campaign.PAUSADA} />
                            ) : (
                              <Chip
                                size="small"
                                label={action.resume ? "Pausa ativa" : "Pausa desativada"}
                                color={action.resume ? "warning" : "default"}
                              />
                            ))}
                          </Stack>
                          <Typography variant="body2" color="text.secondary">
                            {action.available ? action.description : "Pausa indisponível para esta campanha."}
                          </Typography>
                        </Stack>
                        {action.available && (
                          <Button
                            startIcon={action.resume ? <PlayArrow /> : <Pause />}
                            disabled={locked || !action.capability?.allowed}
                            onClick={() => setConfirmation({ field: action.field, original: campaign })}
                            variant="outlined"
                            sx={{ flexShrink: 0 }}
                          >
                            {action.title}
                          </Button>
                        )}
                      </Stack>
                      {action.capability?.reasons.map((reason) => (
                        <Alert key={reason.code} severity="info">{reason.message}</Alert>
                      ))}
                    </Stack>
                  ))}
                </Stack>
              </Paper>
            )}
            <Box hidden={section === 0}>
              <ConfigurationPanel
                onChanged={() => setReload((value) => value + 1)}
                campaignId={campaignId}
                sectionOverride={Math.max(0, section - 1)}
                hideTabs
              />
            </Box>
          </Box>
        </>
      )}
    </Stack>
  );
}
