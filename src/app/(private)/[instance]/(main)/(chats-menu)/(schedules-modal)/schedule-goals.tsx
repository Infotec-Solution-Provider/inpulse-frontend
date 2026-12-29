import Link from "next/link";
import { Box, Button, Chip, LinearProgress, Popover, Stack, Typography } from "@mui/material";
import { ChevronDown, Target } from "lucide-react";
import { useEffect, useId, useState } from "react";
import {
  formatGoalValue,
  UserGoalsClient,
  type GoalIndicator,
  type GoalOptions,
  type UserGoal,
} from "@/lib/services/user-goals.service";
import { SCHEDULE_TIME_ZONE } from "./schedule-query";

function readingLabel(goal: UserGoal, indicator: GoalIndicator | undefined) {
  const reading = goal.evaluation;
  if (!reading) return "Aguardando apuração";
  if (reading.state === "unavailable")
    return reading.reason ? `Indisponível. ${reading.reason}` : "Apuração indisponível";
  if (reading.state === "scheduled") return "Aguardando o início do período";
  if (reading.state === "no_sample") return "Sem amostra";
  return formatGoalValue(reading.total?.value ?? null, indicator);
}

function goalReading(goal: UserGoal, indicator: GoalIndicator | undefined) {
  const direction = indicator?.direction === "lower" ? " ou menos" : " ou mais";
  return `${readingLabel(goal, indicator)} · Alvo ${formatGoalValue(goal.target, indicator)}${direction}`;
}

function goalSummary(goal: UserGoal, indicator: GoalIndicator | undefined) {
  const value = goal.evaluation?.state === "available" ? goal.evaluation.total?.value : null;
  if (value == null || !Number.isFinite(value) || !indicator) return null;
  const current = formatGoalValue(value);
  const target = formatGoalValue(goal.target);
  if (indicator.direction === "lower") {
    const unit = indicator.unit === "segundos" ? "s" : indicator.unit;
    return { text: `${current} ${unit} · ≤ ${target} ${unit}`, percent: null };
  }
  const percent = value >= 0 && goal.target > 0 ? Math.min(100, (value / goal.target) * 100) : null;
  return { text: `${indicator.unit === "BRL" ? "R$ " : ""}${current} / ${target}`, percent };
}

export function ScheduleGoals({
  token,
  instance,
  onOpenGoals,
}: {
  token: string;
  instance: string;
  onOpenGoals: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const panelId = useId();
  const [state, setState] = useState<
    | { kind: "loading" | "error" }
    | { kind: "ready"; indicators: GoalOptions["indicators"]; goals: UserGoal[]; hasMore: boolean }
  >({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const client = new UserGoalsClient(token, instance);
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: SCHEDULE_TIME_ZONE }).format(
      new Date(),
    );
    setState({ kind: "loading" });
    void Promise.all([
      client.options(signal),
      client.goals({ mine: true, first: today, last: today }, signal),
    ])
      .then(([options, page]) => {
        if (signal.aborted) return;
        const open = page.items.filter((goal) => goal.status === "open");
        setState({
          kind: "ready",
          goals: open.slice(0, 3),
          indicators: options.indicators,
          hasMore: open.length > 3 || page.next !== null,
        });
      })
      .catch(() => {
        if (!signal.aborted) setState({ kind: "error" });
      });
    return () => controller.abort();
  }, [token, instance]);

  const first = state.kind === "ready" ? state.goals[0] : undefined;
  const indicator = first && state.kind === "ready" ? state.indicators[first.indicator] : undefined;
  const summary = first && goalSummary(first, indicator);
  const label =
    state.kind === "loading"
      ? "Carregando metas…"
      : state.kind === "error"
        ? "Metas indisponíveis"
        : (indicator?.label ?? "Minhas metas");
  const tone = state.kind === "error" ? "warning" : first?.evaluation?.met ? "success" : "primary";

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        aria-label="Andamento das metas"
        aria-description={first ? `${label} · ${goalReading(first, indicator)}` : label}
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? panelId : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{
          gap: 0.75,
          px: 1,
          minWidth: 36,
          maxWidth: { xs: 44, sm: "32vw", md: 278 },
          "@media (pointer: coarse)": { minWidth: 44 },
          "& svg": { flexShrink: 0 },
          "& > svg:last-child": { display: { xs: "none", sm: "block" } },
        }}
      >
        <Box component="span" sx={{ display: "flex", color: `${tone}.main` }}>
          <Target size={18} aria-hidden />
        </Box>
        <Box component="span" sx={{ display: { xs: "none", sm: "grid" }, gap: 0.4, minWidth: 0 }}>
          <Stack component="span" direction="row" gap={1} alignItems="center" minWidth={0}>
            <Typography component="span" variant="caption" noWrap>
              {label}
            </Typography>
            {summary && (
              <Typography
                component="span"
                variant="caption"
                fontWeight={650}
                noWrap
                color={`${tone}.main`}
                sx={{ flexShrink: 0, maxWidth: "65%", fontVariantNumeric: "tabular-nums" }}
              >
                {summary.text}
              </Typography>
            )}
          </Stack>
          {summary?.percent != null && (
            <LinearProgress
              aria-hidden
              variant="determinate"
              color={tone}
              value={summary.percent}
              sx={{ borderRadius: 1 }}
            />
          )}
        </Box>
        <ChevronDown size={14} aria-hidden />
      </Button>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            id: panelId,
            role: "region",
            "aria-label": "Andamento das metas",
            sx: { width: 370, p: 2, overflowWrap: "anywhere" },
          },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          gap={1}
          mb={1}
        >
          <Typography component="h3" variant="subtitle2">
            Andamento das metas
          </Typography>
          <Button
            component={Link}
            href={`/${instance}/my-goals`}
            onClick={onOpenGoals}
            size="small"
          >
            Minhas metas
          </Button>
        </Stack>
        <Stack aria-live="polite" spacing={1.5}>
          {state.kind === "loading" && <Typography variant="body2">Carregando metas…</Typography>}
          {state.kind === "error" && (
            <Typography variant="body2" color="warning.main">
              Não foi possível consultar as metas.
            </Typography>
          )}
          {state.kind === "ready" &&
            state.goals.map((goal) => {
              const metric = state.indicators[goal.indicator];
              return (
                <Box key={goal.id}>
                  <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                    <Typography variant="body2" fontWeight={600}>
                      {metric?.label ?? "Meta"}
                      {goal.kind === "collective" && " · Coletiva"}
                    </Typography>
                    {goal.evaluation?.met && <Chip size="small" color="success" label="Atingida" />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {goalReading(goal, metric)}
                  </Typography>
                </Box>
              );
            })}
          {state.kind === "ready" && (state.hasMore || !state.goals.length) && (
            <Typography variant="body2" color="text.secondary">
              {state.hasMore
                ? "Consulte o restante das metas em Minhas metas."
                : "Nenhuma meta visível em andamento hoje."}
            </Typography>
          )}
        </Stack>
      </Popover>
    </>
  );
}
