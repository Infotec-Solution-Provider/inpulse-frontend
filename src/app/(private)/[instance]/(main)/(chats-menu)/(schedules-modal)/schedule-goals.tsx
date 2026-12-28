import Link from "next/link";
import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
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
  if (reading.state === "unavailable") return reading.reason ? `Indisponível. ${reading.reason}` : "Apuração indisponível";
  if (reading.state === "scheduled") return "Aguardando o início do período";
  return formatGoalValue(reading.total?.value ?? null, indicator);
}

export function ScheduleGoals({ token, instance, onOpenGoals }: {
  token: string;
  instance: string;
  onOpenGoals: () => void;
}) {
  const [state, setState] = useState<
    { kind: "loading" | "error" } |
    { kind: "ready"; indicators: GoalOptions["indicators"]; goals: UserGoal[]; hasMore: boolean }
  >({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const client = new UserGoalsClient(token, instance);
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: SCHEDULE_TIME_ZONE }).format(new Date());
    setState({ kind: "loading" });
    void Promise.all([client.options(signal), client.goals({ mine: true, first: today, last: today }, signal)])
      .then(([options, page]) => {
        if (signal.aborted) return;
        const open = page.items.filter((goal) => goal.status === "open");
        setState({ kind: "ready", goals: open.slice(0, 3), indicators: options.indicators, hasMore: open.length > 3 || page.next !== null });
      })
      .catch(() => {
        if (!signal.aborted) setState({ kind: "error" });
      });
    return () => controller.abort();
  }, [token, instance]);

  return (
    <Paper component="section" variant="outlined" aria-label="Andamento das metas" sx={{ mb: 2, p: 1.5 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography component="h3" variant="subtitle2">Andamento das metas</Typography>
        <Button component={Link} href={`/${instance}/my-goals`} onClick={onOpenGoals} size="small">Minhas metas</Button>
      </Stack>
      <Box aria-live="polite">
        {state.kind === "loading" && <Typography variant="body2">Carregando metas…</Typography>}
        {state.kind === "error" && <Typography variant="body2" color="warning.main">Não foi possível consultar as metas.</Typography>}
        {state.kind === "ready" && (state.goals.length > 0 ? (
          <Stack spacing={1} sx={{ mt: 0.5 }}>
            {state.goals.map((goal) => {
              const indicator = state.indicators[goal.indicator];
              return (
                <Stack key={goal.id} direction={{ xs: "column", sm: "row" }} gap={{ xs: 0, sm: 1 }} alignItems={{ sm: "center" }}>
                  <Typography variant="body2" fontWeight={600}>
                    {indicator?.label ?? "Meta"}{goal.kind === "collective" && " · Coletiva"}
                  </Typography>
                  <Typography variant="body2">
                    {readingLabel(goal, indicator)} · Alvo {formatGoalValue(goal.target, indicator)}
                    {indicator?.direction === "lower" ? " ou menos" : " ou mais"}
                  </Typography>
                  {goal.evaluation?.met && <Chip size="small" color="success" label="Atingida" sx={{ alignSelf: "flex-start" }} />}
                </Stack>
              );
            })}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {state.hasMore ? "Consulte o restante das metas em Minhas metas." : "Nenhuma meta visível em andamento hoje."}
          </Typography>
        ))}
      </Box>
    </Paper>
  );
}
