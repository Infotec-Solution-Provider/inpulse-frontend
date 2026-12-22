"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowBack,
  EditOutlined,
  GroupsOutlined,
  ManageSearch,
  Pause,
  PhoneOutlined,
  PlayArrow,
} from "@mui/icons-material";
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
    description:
      "Suspende a fila normal da campanha. Algumas ligações prioritárias continuam elegíveis.",
    pause: "Pausar campanha",
    resume: "Retomar campanha",
    pausedMessage: "Campanha pausada.",
    resumedMessage: "Campanha retomada.",
  },
  {
    field: "PAUSAR_AG_PUBLICA",
    label: "Ligações sem operador",
    description:
      "Suspende a fila compartilhada, inclusive as ligações prioritárias sem operador atribuído.",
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
      {Number.isSafeInteger(campaignId) && campaignId >= -2147483648 && campaignId <= 2147483647 ? (
        <CampaignDetail key={campaignId} campaignId={campaignId} initialSection={initialSection} />
      ) : (
        <Alert severity="error">Código de campanha inválido.</Alert>
      )}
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
    pathname = usePathname(),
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
    if (sections[index] !== initialSection) next.set("section", sections[index]);
    else next.delete("section");
    // Keep /configure mounted while switching tabs so pending edits survive.
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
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
      setContext(
        (previous) =>
          previous && { ...previous, campaign: { ...previous.campaign, ...result.value } },
      );
      setReload((r) => r + 1);
      mutation.setSuccess(selected.resume ? selected.resumedMessage : selected.pausedMessage);
    }
  }
  return (
    <Stack gap={2} sx={workspaceSx}>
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
          <Button autoFocus onClick={() => setConfirmation(null)}>
            Cancelar
          </Button>
          <Button variant="contained" disabled={!canConfirm} onClick={() => void toggle()}>
            {selected?.title}
          </Button>
        </DialogActions>
      </Dialog>
      <Button
        component={Link}
        href={returnTo}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: "flex-start", overflowWrap: "anywhere" }}
      >
        {context?.unit && returnTo.split("?")[0] === `/${instance}/crm-units/${context.unit.CODIGO}`
          ? `Voltar para ${context.unit.DESCRICAO ?? "unidade"}`
          : returnTo.split("?")[0] === `/${instance}/crm-units`
            ? "Por unidade"
            : "Todas as campanhas"}
      </Button>
      {loading && <LinearProgress aria-label="Carregando campanha" />}
      {error && (
        <Alert
          severity="error"
          action={
            <Button disabled={loading} onClick={() => setReload((r) => r + 1)}>
              Tentar novamente
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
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
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
                <Typography variant="h5" component="h2" sx={{ overflowWrap: "anywhere" }}>
                  {String(campaign.NOME ?? "Campanha sem nome")}
                </Typography>
                <CampaignStatus value={campaign.PAUSADA} />
              </Stack>
              <Typography
                variant="body2"
                color="text.secondary"
                mt={0.5}
                sx={{ overflowWrap: "anywhere" }}
              >
                {context.unit?.DESCRICAO ?? "Sem unidade vinculada"} ·{" "}
                {campaignRole({ ...campaign, OPERATION_MODE: context.operationMode })} · Código{" "}
                {campaign.CODIGO}
              </Typography>
            </Box>
            {!editing && (
              <Button
                startIcon={<EditOutlined />}
                onClick={() => setEditing(true)}
                disabled={locked || !context.capabilities.edit.allowed}
                sx={{ alignSelf: "flex-start", flexShrink: 0 }}
              >
                Editar dados
              </Button>
            )}
          </Stack>
          {context.capabilities.edit.reasons.map((reason) => (
            <Alert key={reason.code} severity="info">
              {reason.message}
            </Alert>
          ))}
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
                    ? context.capabilities.rename.reasons.map((r) => r.message).join(" ") ||
                      "O nome desta campanha é fixo."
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
              sx={{ mb: 2 }}
              onChange={(_, next) => navigateSection(next)}
              variant="scrollable"
              allowScrollButtonsMobile
              aria-label="Seções da campanha"
            >
              {["Resumo", "Público", "Equipe", "Operação"].map((label, i) => (
                <Tab
                  key={label}
                  label={label}
                  id={`campaign-detail-tab-${i}`}
                  aria-controls={`campaign-detail-panel-${i}`}
                />
              ))}
            </Tabs>
            <Box
              hidden={section !== 0}
              role="tabpanel"
              id="campaign-detail-panel-0"
              aria-labelledby="campaign-detail-tab-0"
            >
              <Stack gap={2}>
                {campaign.DESCRICAO && (
                  <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {String(campaign.DESCRICAO)}
                  </Typography>
                )}
                <Paper variant="outlined">
                  <Stack divider={<Divider />}>
                    {[
                      {
                        Icon: ManageSearch,
                        name: "Público da campanha",
                        body: !campaign.SQL_CAMPANHA
                          ? "Escolha os clientes e confira a prévia antes de salvar."
                          : context.capabilities.generate.allowed
                            ? "Critérios salvos. Você pode revisar a seleção antes de gerar agendamentos."
                            : "A seleção é anterior a este cadastro. Revise e salve os critérios para preparar um lote.",
                        action: "Configurar público",
                        tab: 1,
                      },
                      {
                        Icon: GroupsOutlined,
                        name: "Equipe vinculada",
                        body: "Vincule pessoas à campanha. Você escolhe o responsável pelos agendamentos em cada lote.",
                        action: "Gerenciar equipe",
                        tab: 2,
                      },
                      {
                        Icon: PhoneOutlined,
                        name: "Operação",
                        body:
                          campaign.GERADO_LISTA === "SIM"
                            ? "Lista gerada. Confira novos clientes elegíveis ou ajuste as pausas."
                            : "Prepare os agendamentos e controle as pausas das ligações.",
                        action: "Abrir operação",
                        tab: 3,
                      },
                    ].map((item) => (
                      <Stack
                        direction={{ xs: "column", sm: "row" }}
                        alignItems={{ sm: "center" }}
                        gap={1.5}
                        key={item.name}
                        sx={{ p: 2 }}
                      >
                        <item.Icon color="action" sx={{ display: { xs: "none", sm: "block" } }} />
                        <Box sx={{ flex: 1 }}>
                          <Typography fontWeight={700}>{item.name}</Typography>
                          <Typography variant="body2" color="text.secondary" mt={0.5}>
                            {item.body}
                          </Typography>
                        </Box>
                        <Button
                          variant={
                            item.tab ===
                            (context.capabilities.generate.allowed && campaign.SQL_CAMPANHA ? 3 : 1)
                              ? "contained"
                              : "text"
                          }
                          onClick={() => navigateSection(item.tab)}
                        >
                          {item.action}
                        </Button>
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
                <Typography variant="caption" color="text.secondary">
                  {campaign.TIPO ? `Papel no ciclo de compra · ${campaign.TIPO}. ` : ""}
                  Salvar os dados ou o público mantém a situação da campanha e os agendamentos
                  atuais.
                </Typography>
              </Stack>
            </Box>
            <Box hidden={section === 0}>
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
                              <Typography component="h3" fontWeight={700}>
                                {action.label}
                              </Typography>
                              {action.available &&
                                (action.field === "PAUSADA" ? (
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
                              {action.available
                                ? action.description
                                : "Pausa indisponível para esta campanha."}
                            </Typography>
                          </Stack>
                          {action.available && (
                            <Button
                              startIcon={action.resume ? <PlayArrow /> : <Pause />}
                              disabled={locked || !action.capability?.allowed}
                              onClick={() =>
                                setConfirmation({ field: action.field, original: campaign })
                              }
                              variant="outlined"
                              sx={{ flexShrink: 0 }}
                            >
                              {action.title}
                            </Button>
                          )}
                        </Stack>
                        {action.capability?.reasons.map((reason) => (
                          <Alert key={reason.code} severity="info">
                            {reason.message}
                          </Alert>
                        ))}
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
              )}
              <ConfigurationPanel
                onChanged={() => setReload((value) => value + 1)}
                onSectionChange={(next) => navigateSection(next + 1)}
                campaignId={campaignId}
                sectionOverride={section - 1}
                hideTabs
              />
            </Box>
          </Box>
        </>
      )}
    </Stack>
  );
}
