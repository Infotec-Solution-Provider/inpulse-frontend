"use client";
import Link from "next/link";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { ArrowRight, CornerDownRight, Hand, Megaphone, Repeat2, UsersRound } from "lucide-react";
import type { CrmMarketingRecord } from "@/lib/sdk-local/types/crm-marketing.types";
import { UnitMark } from "./campaign-unit-mark";
import { interactiveCardSx } from "./workspace-styles";
export const cycleLabels: Record<string, string> = {
  ATIVOS: "Clientes ativos",
  INAT_R: "Inativos recentes",
  INAT_A: "Inativos antigos",
  PROSPE: "Prospecção",
};
function isManual(row: CrmMarketingRecord) {
  return (row.OPERATION_MODE ?? row.operationMode) === "audience-manual";
}
export function campaignRole(row: CrmMarketingRecord) {
  return isManual(row)
    ? "Público definido · geração manual"
    : (cycleLabels[String(row.TIPO)] ?? "Campanha do CRM");
}
export function campaignUrl(instance: string, id: number, returnTo?: string, section?: "audience") {
  const params = new URLSearchParams();
  if (section) params.set("section", section);
  if (returnTo) params.set("returnTo", returnTo);
  return `/${instance}/crm-campaigns/${id}${params.size ? `?${params}` : ""}`;
}
export function CampaignStatus({ value, short = false }: { value: unknown; short?: boolean }) {
  const paused = value === "SIM";
  const active = value === "NAO";
  return (
    <Box
      component="span"
      sx={(theme) => {
        const color = active
          ? theme.palette.success.main
          : paused
            ? theme.palette.warning.main
            : theme.palette.text.secondary;
        return {
          gridArea: "status",
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          borderRadius: "999px",
          px: 1,
          py: 0.5,
          color,
          bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.16 : 0.09),
          fontSize: 12,
          fontWeight: 600,
          lineHeight: 1.25,
          width: "fit-content",
          whiteSpace: "nowrap",
          "&::before": {
            content: '""',
            width: 6,
            height: 6,
            borderRadius: "50%",
            bgcolor: "currentColor",
          },
          "@container (max-width: 680px)": { justifySelf: "end" },
        };
      }}
    >
      {active ? "Ativa" : paused ? "Pausada" : short ? "Histórica" : "Situação histórica"}
    </Box>
  );
}

type CampaignProps = {
  campaign: CrmMarketingRecord;
  instance: string;
  unitName?: string | null;
  returnTo?: string;
};

const titleSx = {
  color: "text.primary",
  textDecoration: "none",
  fontWeight: 600,
  lineHeight: 1.35,
  minWidth: 0,
  overflowWrap: "anywhere",
  "&:hover": { color: "primary.main", textDecoration: "underline", textUnderlineOffset: 3 },
};

const actionSx = {
  fontSize: 12,
  color: "primary.main",
  px: 0.75,
  whiteSpace: "nowrap",
  minWidth: 0,
  "&:hover": { color: "primary.main" },
  "& .MuiButton-startIcon": { ml: 0, mr: 0.75 },
  "& .MuiButton-endIcon": { ml: 0.5, mr: 0 },
};

function CampaignUnit({ campaign, unitName }: CampaignProps) {
  if (unitName === undefined) return null;
  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={1}
      sx={{ gridArea: "unit", minWidth: 0, "@container (max-width: 540px)": { width: "100%" } }}
    >
      <UnitMark code={Number(campaign.organizationalUnitId ?? campaign.UNIDADE ?? 0)} size={24} />
      <Typography component="span" fontSize={12.5} sx={{ overflowWrap: "anywhere" }}>
        {unitName || "Sem unidade vinculada"}
      </Typography>
    </Stack>
  );
}

function CampaignMode({ campaign }: CampaignProps) {
  const manual = isManual(campaign);
  const Icon = manual ? Hand : cycleLabels[String(campaign.TIPO)] ? Repeat2 : Megaphone;
  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={0.75}
      sx={{ gridArea: "mode", minWidth: 0, color: "text.secondary" }}
    >
      <Icon size={15} aria-hidden style={{ flexShrink: 0 }} />
      <Typography component="span" fontSize={12} sx={{ overflowWrap: "anywhere" }}>
        {manual ? "Geração manual" : campaignRole(campaign)}
      </Typography>
    </Stack>
  );
}

function AudienceLink({ campaign, instance, returnTo }: CampaignProps) {
  return (
    <Button
      component={Link}
      href={campaignUrl(instance, campaign.CODIGO, returnTo, "audience")}
      aria-label={`Configurar público de ${campaign.NOME ?? "campanha"}`}
      startIcon={<UsersRound size={16} aria-hidden />}
      sx={{ ...actionSx, gridArea: "audience", justifySelf: "end" }}
    >
      Público
    </Button>
  );
}

export function CampaignCard(props: CampaignProps) {
  const { instance, campaign, returnTo } = props;
  const url = campaignUrl(instance, campaign.CODIGO, returnTo);
  return (
    <Paper
      component="article"
      variant="outlined"
      sx={{
        ...interactiveCardSx,
        containerType: "inline-size",
        display: "flex",
        flexDirection: "column",
        minHeight: campaign.DESCRICAO ? 108 : 84,
        position: "relative",
        p: 0,
        px: 2,
        pt: 1.75,
        pb: 0.75,
      }}
    >
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}>
        <Typography
          component={Link}
          href={url}
          sx={{
            ...titleSx,
            fontSize: 15.5,
            letterSpacing: "-0.02em",
            "&::after": { content: '""', position: "absolute", inset: 0, borderRadius: "13px" },
          }}
        >
          {String(campaign.NOME ?? "Campanha sem nome")}
        </Typography>
        <CampaignStatus value={campaign.PAUSADA} short />
      </Stack>
      {campaign.DESCRICAO && (
        <Typography
          color="text.secondary"
          fontSize={13}
          sx={{
            mt: 0.5,
            mb: 1,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            overflowWrap: "anywhere",
          }}
        >
          {String(campaign.DESCRICAO)}
        </Typography>
      )}
      <Stack
        direction="row"
        alignItems="center"
        flexWrap="wrap"
        columnGap={2}
        rowGap={0.5}
        sx={{
          mt: "auto",
          pt: 0.5,
          "@container (max-width: 540px)": {
            columnGap: 1,
          },
        }}
      >
        <CampaignUnit {...props} />
        <CampaignMode {...props} />
        <Stack direction="row" alignItems="center" gap={1} ml="auto" position="relative">
          <AudienceLink {...props} />
          <Button
            component={Link}
            href={url}
            endIcon={<ArrowRight size={16} aria-hidden />}
            aria-label={`Abrir ${campaign.NOME ?? "campanha"}`}
            sx={actionSx}
          >
            Abrir
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}

export function campaignColumns(showUnit: boolean): string {
  return showUnit
    ? "minmax(0, 1.55fr) minmax(0, 1fr) minmax(116px, 0.9fr) minmax(90px, 0.75fr) 96px"
    : "minmax(0, 1.45fr) minmax(135px, 1fr) minmax(102px, 0.8fr) 116px";
}

export function CampaignCompactRow(props: CampaignProps) {
  const { instance, campaign, unitName, returnTo } = props;
  const showUnit = unitName !== undefined;
  return (
    <Box
      component="article"
      sx={{
        display: "grid",
        gridTemplateColumns: campaignColumns(showUnit),
        gridTemplateAreas: showUnit
          ? '"name unit mode status audience"'
          : '"name mode status audience"',
        alignItems: "center",
        minWidth: 0,
        minHeight: 46,
        px: 2,
        py: 0.25,
        gap: 1.5,
        borderTop: 1,
        borderColor: "divider",
        "&:hover, &:focus-within": { bgcolor: "action.hover" },
        "@container (max-width: 680px)": {
          gridTemplateColumns: "minmax(0, 1fr) auto",
          gridTemplateAreas: showUnit
            ? '"name status" "unit audience" "mode audience"'
            : '"name status" "mode audience"',
          px: 1.5,
          py: 1,
          columnGap: 1,
          rowGap: 0.5,
        },
      }}
    >
      <Typography
        component={Link}
        href={campaignUrl(instance, campaign.CODIGO, returnTo)}
        aria-label={`Abrir ${campaign.NOME ?? "campanha"}`}
        sx={{
          ...titleSx,
          gridArea: "name",
          display: "flex",
          alignItems: "center",
          gap: 1,
          pl: showUnit ? 0 : 2,
          fontSize: 13,
          "& svg": { color: "text.secondary", flexShrink: 0 },
          "@container (max-width: 680px)": { pl: 0, fontSize: 14 },
          "@container (max-width: 360px)": { "& svg": { display: "none" } },
        }}
      >
        {!showUnit && <CornerDownRight size={15} aria-hidden />}
        {String(campaign.NOME ?? "Campanha sem nome")}
      </Typography>
      <CampaignUnit {...props} />
      <CampaignMode {...props} />
      <CampaignStatus value={campaign.PAUSADA} short />
      <AudienceLink {...props} />
    </Box>
  );
}
