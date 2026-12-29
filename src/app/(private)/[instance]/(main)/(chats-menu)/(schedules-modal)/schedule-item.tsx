import RecordLink from "@/lib/components/record-link";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import NotesIcon from "@mui/icons-material/Notes";
import { Avatar, Box, Chip, Typography } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { normalizeWhatsappPhone } from "../telephone-attendance-format";
import { recordId } from "@/lib/record-links";
import type { UnifiedSchedule } from "@/lib/sdk-local";
import { formatScheduleDate, queueTiming, scheduleName } from "./schedule-query";
import type { ReactNode } from "react";

export function ScheduleItem({
  schedule: s,
  referenceAt,
  busy,
  disabledReason,
  onCustomer,
  onDial,
  onWhatsapp,
  onReschedule,
}: {
  schedule: UnifiedSchedule;
  referenceAt?: string;
  busy: boolean;
  disabledReason?: string;
  onCustomer?: () => void;
  onDial?: () => void;
  onWhatsapp: () => void;
  onReschedule: () => void;
}) {
  const { status, caption } = queueTiming(s, referenceAt);
  const name = scheduleName(s);
  const unavailable = busy ? "Aguarde a operação em andamento." : disabledReason;
  const phone = normalizeWhatsappPhone(s.contactPhone);
  const dialReason =
    unavailable ??
    (!onDial
      ? "Telefonia indisponível nesta sessão."
      : s.channel === "WHATSAPP" && phone.length < 8
        ? "Este agendamento não tem telefone para discagem."
        : undefined);
  const whatsappReason =
    unavailable ??
    (recordId(s.meta.wppContactId) === null && recordId(s.customerId) === null && !phone
      ? "Este agendamento não tem contato ou telefone de WhatsApp."
      : undefined);
  const customerReason =
    unavailable ??
    (!onCustomer ? "Ficha do cliente indisponível para este agendamento." : undefined);
  const actionSx = {
    minWidth: 38,
    minHeight: 38,
    borderRadius: 2,
    "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 },
    "&[aria-disabled=true]": { opacity: 0.55, cursor: "default" },
  };
  const details: [string, ReactNode][] = [
    [
      "Contato",
      s.contactName && (
        <RecordLink reference={{ kind: "whatsapp-contact", id: s.meta.wppContactId }}>
          {s.contactName}
        </RecordLink>
      ),
    ],
    ["Telefone", s.contactPhone],
    ["Campanha do cliente", s.customerCampaignName],
    ["Origem", s.customerOriginDescription],
  ];
  if (s.telephonyCampaignName) details.push(["Campanha operacional", s.telephonyCampaignName]);
  return (
    <Box
      component="section"
      aria-label={`Detalhes do agendamento #${s.scheduleId}`}
      sx={{
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
        overflowWrap: "anywhere",
        "@media (max-width: 719px)": {
          mt: 0.5,
          mb: 1,
          borderRadius: 2,
          border: 1,
          borderColor: "divider",
        },
      }}
    >
      <Box
        sx={{
          flex: "1 1 auto",
          overflowY: "auto",
          p: { xs: 1.5, sm: 2.5 },
          display: "flex",
          flexDirection: "column",
          gap: { xs: 1.25, sm: 2.25 },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Avatar
            aria-hidden
            sx={{
              color: "primary.main",
              bgcolor: "action.selected",
              fontSize: 16,
              fontWeight: 650,
            }}
          >
            {name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0])
              .join("")
              .toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h3" variant="subtitle1" fontWeight={650} lineHeight={1.3}>
              {name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {s.channel === "WHATSAPP" ? "WhatsApp" : "Telefonia"}
              {s.customerFantasyName && s.customerFantasyName !== name
                ? " · " + s.customerFantasyName
                : ""}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
          <AccessTimeIcon sx={{ fontSize: 18 }} color="action" />
          <Typography variant="body2" fontWeight={600} sx={{ mr: "auto" }}>
            {formatScheduleDate(s.scheduleAt)}
          </Typography>
          <Chip
            size="small"
            label={status === "Atrasado" ? `Atrasado · ${caption}` : status}
            color={status === "Atrasado" ? "warning" : "default"}
            variant="outlined"
          />
        </Box>
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 1.75,
            m: 0,
          }}
        >
          {details.map(([label, value]) => (
            <Box key={label}>
              <Typography component="dt" variant="caption" color="text.secondary">
                {label}
              </Typography>
              <Typography component="dd" variant="body2" fontWeight={500} sx={{ m: 0 }}>
                {value || "—"}
              </Typography>
            </Box>
          ))}
        </Box>
        <Box sx={{ bgcolor: "action.hover", p: 1.5, borderRadius: 2 }}>
          <Typography
            variant="caption"
            color="text.secondary"
            fontWeight={600}
            sx={{ display: "flex", gap: 0.75, alignItems: "center", mb: 0.5 }}
          >
            <NotesIcon sx={{ fontSize: 16 }} />{" "}
            {s.channel === "TELEFONIA" ? "Dados da ligação" : "Motivo do retorno"}
          </Typography>
          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
            {s.description?.trim() || "Sem observações."}
          </Typography>
        </Box>
      </Box>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          flexWrap: "wrap",
          borderTop: 1,
          borderColor: "divider",
          px: { xs: 1.5, sm: 2.5 },
          py: 1.25,
        }}
      >
        <Typography variant="caption" color="text.secondary">
          Agendamento #{s.scheduleId}
        </Typography>
        <Box role="group" aria-label={"Ações de " + name} sx={{ display: "flex", gap: 0.5 }}>
          <OperationalIconButton
            size="small"
            label={"Ligar agora para " + name}
            tooltip={dialReason ?? "Ligar agora"}
            tone="success"
            aria-disabled={!!dialReason}
            aria-description={dialReason}
            sx={actionSx}
            onClick={dialReason ? undefined : onDial}
          >
            <ActionIcon name="phone-outgoing" scale="row" />
          </OperationalIconButton>
          <OperationalIconButton
            size="small"
            label={"Atender no WhatsApp: " + name}
            tooltip={whatsappReason ?? "Atender no WhatsApp"}
            tone="success"
            aria-disabled={!!whatsappReason}
            aria-description={whatsappReason}
            sx={actionSx}
            onClick={whatsappReason ? undefined : onWhatsapp}
          >
            <WhatsAppIcon fontSize="small" aria-hidden />
          </OperationalIconButton>
          <OperationalIconButton
            size="small"
            label={"Reagendar " + name}
            tooltip={unavailable ?? "Reagendar"}
            tone="schedule"
            aria-disabled={!!unavailable}
            aria-description={unavailable}
            sx={actionSx}
            onClick={unavailable ? undefined : onReschedule}
          >
            <ActionIcon name="calendar-plus" scale="row" />
          </OperationalIconButton>
          <OperationalIconButton
            size="small"
            label={"Consultar cliente: " + name}
            tooltip={customerReason ?? "Consultar cliente"}
            tone="info"
            aria-disabled={!!customerReason}
            aria-description={customerReason}
            sx={actionSx}
            onClick={customerReason ? undefined : onCustomer}
          >
            <ActionIcon name="clock-counter-clockwise" scale="row" />
          </OperationalIconButton>
        </Box>
      </Box>
    </Box>
  );
}
