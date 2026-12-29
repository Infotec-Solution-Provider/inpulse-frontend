import { useState, type ReactNode } from "react";
import { Box, ButtonBase, Typography, useMediaQuery } from "@mui/material";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CallOutlinedIcon from "@mui/icons-material/CallOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import type { UnifiedSchedule } from "@/lib/sdk-local";
import { formatScheduleDate, queueTiming, scheduleName } from "./schedule-query";

export function ScheduleQueue({
  rows,
  referenceAt,
  children,
}: {
  rows: UnifiedSchedule[];
  referenceAt?: string;
  children: (row: UnifiedSchedule) => ReactNode;
}) {
  const compact = useMediaQuery("(max-width: 719px)");
  const [selectedId, setSelectedId] = useState(() => rows[0]?.id);
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  if (!selected) return null;
  // Se o retorno saiu da fila, fixe o novo primeiro item para as próximas atualizações.
  if (selected.id !== selectedId) setSelectedId(selected.id);
  return (
    <Box
      sx={{
        display: compact ? "block" : "grid",
        gridTemplateColumns: "minmax(0, 41%) minmax(0, 1fr)",
        flex: 1,
        minHeight: compact ? "auto" : 290,
      }}
    >
      <Box
        component="ul"
        aria-label="Fila de agendamentos"
        sx={{
          m: 0,
          p: 1,
          listStyle: "none",
          minWidth: 0,
          overflowY: compact ? "visible" : "auto",
          overscrollBehavior: "contain",
          bgcolor: "action.hover",
          borderRight: compact ? 0 : 1,
          borderColor: "divider",
        }}
      >
        {rows.map((row) => {
          const active = row.id === selected.id;
          const { hour, caption, status } = queueTiming(row, referenceAt);
          const whatsapp = row.channel === "WHATSAPP";
          const Channel = whatsapp ? WhatsAppIcon : CallOutlinedIcon;
          const name = scheduleName(row);
          const contact =
            row.contactName && row.contactName !== name ? row.contactName : row.contactPhone;
          const indicator = whatsapp ? "WhatsApp" : "Telefonia";
          return (
            <Box component="li" key={row.id} sx={{ "& + li": { mt: 0.5 } }}>
              <ButtonBase
                aria-label={`Selecionar agendamento #${row.scheduleId} de ${name}`}
                aria-pressed={active}
                aria-description={`${formatScheduleDate(row.scheduleAt)} · ${status} · ${indicator} · ${contact || ""}`}
                onClick={(event) => {
                  setSelectedId(row.id);
                  if (compact) {
                    const button = event.currentTarget;
                    requestAnimationFrame(() =>
                      button.scrollIntoView({ block: "start", inline: "nearest" }),
                    );
                  }
                }}
                sx={{
                  width: "100%",
                  textAlign: "left",
                  gap: 1.5,
                  px: 1.5,
                  py: 1.25,
                  bgcolor: active ? "background.paper" : "transparent",
                  border: 1,
                  borderColor: active ? "divider" : "transparent",
                  borderRadius: 2,
                  boxShadow: active ? 1 : 0,
                  "&:hover": { bgcolor: active ? "background.paper" : "action.hover" },
                  "&.Mui-focusVisible": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                    outlineOffset: -2,
                  },
                  ...(active && {
                    "&::before": {
                      content: '""',
                      position: "absolute",
                      left: 0,
                      top: 9,
                      bottom: 9,
                      width: 3,
                      bgcolor: "primary.main",
                      borderRadius: 1,
                    },
                  }),
                }}
              >
                <Box
                  component="span"
                  sx={{
                    minWidth: 62,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                    textAlign: "center",
                    fontVariantNumeric: "tabular-nums",
                    color: status === "Atrasado" ? "warning.main" : "text.primary",
                  }}
                >
                  <Typography component="span" variant="body2" display="block" fontWeight={650}>
                    {hour}
                  </Typography>
                  <Typography
                    component="span"
                    variant="caption"
                    color={status === "Atrasado" ? "inherit" : "text.secondary"}
                  >
                    {status === "Atrasado" ? `Há ${caption}` : caption}
                  </Typography>
                </Box>
                <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    component="span"
                    display="block"
                    variant="body2"
                    noWrap
                    fontWeight={600}
                    color={active ? "primary" : "text.primary"}
                  >
                    {name}
                  </Typography>
                  <Box
                    component="span"
                    sx={{ display: "flex", alignItems: "center", gap: 0.65, mt: 0.25 }}
                  >
                    <Channel
                      color={whatsapp ? "success" : "primary"}
                      sx={{ fontSize: 15 }}
                      titleAccess={indicator}
                    />
                    <Typography component="span" variant="caption" noWrap color="text.secondary">
                      {contact || indicator}
                    </Typography>
                  </Box>
                </Box>
                {active &&
                  (compact ? (
                    <ExpandMoreIcon color="primary" fontSize="small" />
                  ) : (
                    <ChevronRightIcon color="primary" fontSize="small" />
                  ))}
              </ButtonBase>
              {compact && active && children(row)}
            </Box>
          );
        })}
      </Box>
      {!compact && children(selected)}
    </Box>
  );
}
