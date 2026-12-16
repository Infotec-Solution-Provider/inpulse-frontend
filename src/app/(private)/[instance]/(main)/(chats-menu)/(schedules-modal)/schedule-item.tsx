import RecordLink from "@/lib/components/record-link";
import { Box, Chip, Typography } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { normalizeWhatsappPhone } from "../telephone-attendance-format";
import { recordId } from "@/lib/record-links";
import type { UnifiedSchedule } from "@/lib/sdk-local";
import { formatScheduleDate, scheduleTimeLabel } from "./schedule-query";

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
  const timeLabel = scheduleTimeLabel(s, referenceAt);
  const name = s.customerName || s.customerFantasyName || s.contactName || "Cliente não vinculado";
  const unavailable = busy ? "Aguarde a operação em andamento." : disabledReason;
  const phone = normalizeWhatsappPhone(s.contactPhone);
  const dialReason = unavailable ?? (!onDial ? "Telefonia indisponível nesta sessão." :
    s.channel === "WHATSAPP" && phone.length < 8 ? "Este agendamento não tem telefone para discagem." : undefined);
  const whatsappReason = unavailable ?? (recordId(s.meta.wppContactId) === null &&
    recordId(s.customerId) === null && !phone ? "Este agendamento não tem contato ou telefone de WhatsApp." : undefined);
  const customerReason = unavailable ?? (!onCustomer ? "Ficha do cliente indisponível para este agendamento." : undefined);
  const actionSx = { "&[aria-disabled=true]": { opacity: 0.55, cursor: "default" } };
  const details = [
    ["Contato", s.contactName],
    ["Telefone", s.contactPhone],
    ["Origem", s.customerOriginDescription],
    ["Campanha do cliente", s.customerCampaignName],
    ...(s.telephonyCampaignName ? [["Campanha operacional", s.telephonyCampaignName]] : []),
  ];
  return (
    <Box
      component="li"
      sx={{
        listStyle: "none",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 1,
        p: 1.5,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 0.75 }}>
        <Typography variant="subtitle2">{formatScheduleDate(s.scheduleAt)}</Typography>
        <Chip
          size="small"
          label={timeLabel}
          color={timeLabel === "Atrasado" ? "warning" : "default"}
          variant="outlined"
        />
        <Chip
          size="small"
          label={s.channel === "WHATSAPP" ? "WhatsApp" : "Telefonia"}
          variant="outlined"
        />
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>{name}</Typography>
        <Box role="group" aria-label={"Ações de " + name} sx={{ display: "flex", gap: 0.5 }}>
          <OperationalIconButton size="small" label={"Ligar agora para " + name}
            tooltip={dialReason ?? "Ligar agora"} tone="success" aria-disabled={!!dialReason}
            aria-description={dialReason} sx={actionSx}
            onClick={dialReason ? undefined : onDial}>
            <ActionIcon name="phone-outgoing" scale="row" />
          </OperationalIconButton>
          <OperationalIconButton size="small" label={"Atender no WhatsApp: " + name}
            tooltip={whatsappReason ?? "Atender no WhatsApp"} tone="success" aria-disabled={!!whatsappReason}
            aria-description={whatsappReason} sx={actionSx}
            onClick={whatsappReason ? undefined : onWhatsapp}>
            <WhatsAppIcon fontSize="small" aria-hidden />
          </OperationalIconButton>
          <OperationalIconButton size="small" label={"Reagendar " + name}
            tooltip={unavailable ?? "Reagendar"} tone="schedule" aria-disabled={!!unavailable}
            aria-description={unavailable} sx={actionSx}
            onClick={unavailable ? undefined : onReschedule}>
            <ActionIcon name="calendar-plus" scale="row" />
          </OperationalIconButton>
          <OperationalIconButton size="small" label={"Consultar cliente: " + name}
            tooltip={customerReason ?? "Consultar cliente"} tone="info" aria-disabled={!!customerReason}
            aria-description={customerReason} sx={actionSx}
            onClick={customerReason ? undefined : onCustomer}>
            <ActionIcon name="clock-counter-clockwise" scale="row" />
          </OperationalIconButton>
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
        {s.contactName && <RecordLink reference={{ kind: "whatsapp-contact", id: s.meta.wppContactId }}>{s.contactName}</RecordLink>}
        {s.contactName && s.contactPhone && " · "}
        {s.contactPhone || (!s.contactName && "Contato indisponível")}
      </Typography>
      {s.customerCampaignName && (
        <Typography variant="caption" color="text.secondary">
          {s.customerCampaignName}
        </Typography>
      )}
      <Box
        component="details"
        sx={{
          mt: 1,
          "& summary": { cursor: "pointer", fontSize: 13, py: 0.5 },
          "& summary:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
        }}
      >
        <summary aria-label={`Detalhes do agendamento ${s.scheduleId}`}>
          Detalhes · #{s.scheduleId}
        </summary>
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
            gap: 1,
            m: 0,
            mt: 1,
          }}
        >
          {details.map(([label, value]) => (
            <Box key={label} sx={{ minWidth: 0 }}>
              <Typography component="dt" variant="caption" color="text.secondary">
                {label}
              </Typography>
              <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: "anywhere" }}>
                {value || "—"}
              </Typography>
            </Box>
          ))}
        </Box>
        {s.description && (
          <Typography
            variant="body2"
            sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", mt: 1 }}
          >
            {s.description}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
