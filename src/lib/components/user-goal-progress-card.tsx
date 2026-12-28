"use client";

import { useId, useState } from "react";
import {
  Box, Chip, IconButton, LinearProgress, ListItemIcon, Menu, MenuItem, Paper, Stack, Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  CalendarClock, CalendarDays, CircleAlert, CircleCheck, CircleMinus, CircleX, Clock3, Eye, EyeOff,
  Flag, History, MoreHorizontal, Pencil, Target, UserRound, Users, type LucideIcon,
} from "lucide-react";
import {
  formatGoalDate as dateLabel, formatGoalInstant as instantLabel, formatGoalValue as valueLabel,
  type GoalIndicator, type UserGoal,
} from "@/lib/services/user-goals.service";

export type GoalCardAction = "history" | "edit" | "close" | "cancel";

const statuses = {
  available: { label: "Em andamento", icon: Target, tone: "primary" },
  met: { label: "Meta atingida", icon: CircleCheck, tone: "success" },
  pending: { label: "Aguardando apuração", icon: Clock3, tone: "neutral" },
  scheduled: { label: "Agendada", icon: CalendarClock, tone: "neutral" },
  no_sample: { label: "Sem amostra", icon: CircleMinus, tone: "neutral" },
  unavailable: { label: "Indisponível", icon: CircleAlert, tone: "warning" },
  closed: { label: "Encerrada", icon: Flag, tone: "neutral" },
  cancelled: { label: "Cancelada", icon: CircleX, tone: "error" },
  visible: { label: "Visível aos participantes", icon: Eye, tone: "neutral" },
  hidden: { label: "Oculta dos participantes", icon: EyeOff, tone: "neutral" },
} satisfies Record<string, { label: string; icon: LucideIcon; tone: "primary" | "success" | "warning" | "error" | "neutral" }>;

const actions = [
  { id: "history", label: "Histórico", icon: History },
  { id: "edit", label: "Editar", icon: Pencil },
  { id: "close", label: "Encerrar", icon: Flag },
  { id: "cancel", label: "Cancelar", icon: CircleX },
] as const;

function StatusChip({ status }: { status: keyof typeof statuses }) {
  const { label, icon: Icon, tone } = statuses[status];
  return (
    <Chip size="small" icon={<Icon size={14} aria-hidden="true" />} label={label} sx={(theme) => {
      const color = tone === "neutral" ? theme.palette.text.secondary : theme.palette[tone].main;
      return { color, bgcolor: tone === "neutral" ? theme.palette.action.hover : alpha(color, 0.12),
        fontWeight: 650, "& .MuiChip-icon": { color } };
    }} />
  );
}

function GoalActions({ active, onAction }: { active: boolean; onAction: (action: GoalCardAction) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();
  return (
    <>
      <IconButton aria-label="Ações da meta" aria-haspopup="menu" aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? menuId : undefined} onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ border: 1, borderColor: "divider", borderRadius: 2, flexShrink: 0 }}>
        <MoreHorizontal size={18} aria-hidden="true" />
      </IconButton>
      <Menu id={menuId} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ list: { "aria-label": "Ações da meta" } }}>
        {(active ? actions : actions.slice(0, 1)).map(({ id, label, icon: Icon }) => (
          <MenuItem key={id} onClick={() => { setAnchor(null); onAction(id); }}
            sx={{ color: id === "cancel" ? "error.main" : undefined }}>
            <ListItemIcon sx={{ color: "inherit" }}><Icon size={16} aria-hidden="true" /></ListItemIcon>{label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export function UserGoalProgressCard({ goal, indicator, mode, onAction }: {
  goal: UserGoal;
  indicator: GoalIndicator | undefined;
  mode: "manage" | "mine";
  onAction?: (action: GoalCardAction) => void;
}) {
  const titleId = useId();
  const manager = mode === "manage" && goal.canManage;
  const collective = goal.kind === "collective";
  const ScopeIcon = collective ? Users : UserRound;
  const reading = goal.evaluation;
  const value = reading?.state === "available" && typeof reading.total?.value === "number" && Number.isFinite(reading.total.value)
    ? reading.total.value : null;
  const met = goal.status !== "cancelled" && value !== null && reading?.met === true;
  const readingState = !reading ? "pending" : reading.state === "available" && value === null ? "unavailable" : reading.state;
  const state = met ? "met" : readingState !== "available" || goal.status === "open" ? readingState : null;
  const lower = indicator?.direction === "lower";
  const ratio = indicator?.direction === "higher" && goal.status !== "cancelled" && value !== null && value >= 0 && goal.target > 0
    ? value / goal.target * 100 : null;
  const percent = ratio === null ? null : ratio >= 100 ? Math.round(ratio) : Math.min(99, Math.round(ratio));
  const percentLabel = percent !== null ? `${percent.toLocaleString("pt-BR")}%` : "";
  const gap = value === null || goal.status === "cancelled" || !indicator ? null : value - goal.target;
  const gapLabel = gap === null ? "" : valueLabel(Math.abs(gap), indicator);
  const comparison = gap === 0 ? (lower ? "No limite" : "No alvo") : gap === null || gapLabel === valueLabel(0, indicator) ? ""
    : `${gapLabel} ${gap < 0 ? "abaixo" : "acima"} ${lower ? "do limite" : "do alvo"}`;
  const measured = reading?.state === "available" || reading?.state === "no_sample";
  const lastValid = reading?.state === "unavailable" ? reading.lastValid : undefined;
  const participants = collective && measured ? reading?.participants : undefined;
  const ownContribution = participants?.[0];
  const samples = value !== null && indicator?.aggregation === "average" ? reading?.total?.samples : undefined;
  const sampleLabel = samples === undefined ? "" : goal.indicator === "ticket"
    ? `${samples} ${samples === 1 ? "venda apurada" : "vendas apuradas"}`
    : `${samples} ${samples === 1 ? "amostra" : "amostras"}`;

  return (
    <Paper component="article" aria-labelledby={titleId} variant="outlined" sx={{ p: { xs: 1.75, sm: 2 }, borderRadius: 3, minWidth: 0 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}>
          <Stack direction="row" gap={1.25} alignItems="flex-start" minWidth={0}>
            <Box sx={(theme) => ({ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 2,
              flexShrink: 0, bgcolor: alpha(theme.palette.primary.main, 0.12), color: "primary.main" })}>
              <Target size={19} aria-hidden="true" />
            </Box>
            <Stack spacing={0.25} minWidth={0}>
              <Typography id={titleId} component="h2" variant="subtitle1" fontWeight={750} sx={{ lineHeight: 1.3, overflowWrap: "anywhere" }}>
                {indicator?.label ?? goal.indicator}
              </Typography>
              <Typography component="span" variant="caption" color="text.secondary"
                sx={{ display: "flex", alignItems: "center", gap: 0.5, overflowWrap: "anywhere", "& svg": { flexShrink: 0 } }}>
                <ScopeIcon size={13} aria-hidden="true" />
                {collective ? `Coletiva · ${goal.participantCount} participantes` : ["Individual", goal.participants[0]?.name].filter(Boolean).join(" · ")}
              </Typography>
            </Stack>
          </Stack>
          {manager && onAction && <GoalActions active={goal.status === "open"} onAction={onAction} />}
        </Stack>

        <Stack direction="row" gap={0.75} flexWrap="wrap">
          {goal.status !== "open" && <StatusChip status={goal.status} />}
          {state && <StatusChip status={state} />}
          {manager && <StatusChip status={goal.visible ? "visible" : "hidden"} />}
        </Stack>

        <Stack spacing={0.85}>
          <Stack direction="row" flexWrap="wrap" gap={0.75} alignItems="baseline">
            <Typography variant="h5" component="p" fontWeight={750}
              sx={{ fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" }}>
              {value === null ? "—" : valueLabel(value, indicator)}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              {lower ? "Limite de " : value === null ? "Alvo de " : "de "}<strong>{valueLabel(goal.target, indicator)}</strong>
            </Typography>
          </Stack>
          {ratio !== null && percent !== null && (
            <LinearProgress variant="determinate" value={Math.min(100, ratio)} color={met ? "success" : "primary"}
              aria-label="Percentual do alvo realizado" aria-valuenow={Math.min(100, percent)} aria-valuetext={`${percentLabel} do alvo`}
              sx={(theme) => ({ height: 8, borderRadius: 4,
                bgcolor: alpha(theme.palette[met ? "success" : "primary"].main, 0.14), "& .MuiLinearProgress-bar": { borderRadius: 4 } })} />
          )}
          {(comparison || percentLabel) && (
            <Stack direction="row" justifyContent="space-between" gap={0.75} flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">{comparison}</Typography>
              {percentLabel && <Typography variant="caption" fontWeight={700} color={met ? "success.main" : "primary.main"}>{percentLabel}</Typography>}
            </Stack>
          )}
          {readingState === "unavailable" && reading?.reason && <Typography variant="body2">{reading.reason}</Typography>}
          {lastValid?.total && lastValid.through && (
            <Typography variant="caption" color="text.secondary">
              Última leitura válida em {instantLabel(lastValid.through, goal.timeZone)} · {valueLabel(lastValid.total.value, indicator)}
            </Typography>
          )}
        </Stack>

        {manager && participants?.length ? (
          <Box component="details">
            <Typography component="summary" variant="body2" fontWeight={600} color="text.secondary">Contribuições da equipe</Typography>
            <Stack mt={0.75} spacing={0.5}>
              {participants.map((person) => (
                <Typography variant="body2" key={person.id} sx={{ overflowWrap: "anywhere" }}>
                  {goal.participants.find(({ id }) => id === person.id)?.name ?? `Usuário #${person.id}`} · {valueLabel(person.value, indicator)}
                  {indicator?.aggregation === "average" && ` · ${person.samples} ${person.samples === 1 ? "amostra" : "amostras"}`}
                </Typography>
              ))}
            </Stack>
          </Box>
        ) : !manager && ownContribution && (
          <Typography variant="body2" color="text.secondary">
            Sua contribuição · <strong>{valueLabel(ownContribution.value, indicator)}</strong>
            {indicator?.aggregation === "average" && ` · ${ownContribution.samples} ${ownContribution.samples === 1 ? "amostra" : "amostras"}`}
          </Typography>
        )}
        {collective && measured && indicator?.aggregation === "distinct" && (
          <Typography variant="caption" color="text.secondary">Cada cliente conta uma vez no total da equipe.</Typography>
        )}

        <Stack component="footer" direction="row" flexWrap="wrap" gap={1.25} pt={1.25} sx={{ borderTop: 1, borderColor: "divider" }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <CalendarDays size={14} aria-hidden="true" /> {dateLabel(goal.startOn)} a {dateLabel(goal.endOn)}
          </Typography>
          {sampleLabel && <Typography variant="caption" color="text.secondary">{sampleLabel}</Typography>}
          {measured && reading?.through && (
            <Typography variant="caption" color="text.secondary">Apurado até {instantLabel(reading.through, goal.timeZone)}</Typography>
          )}
          {measured && reading?.firstMetAt && (
            <Typography variant="caption" color="text.secondary">Primeiro atingimento em {instantLabel(reading.firstMetAt, goal.timeZone)}</Typography>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}
