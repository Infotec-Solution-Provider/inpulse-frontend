"use client";

import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useState, type FormEvent } from "react";
import { metaManagementService, type MetaCosts } from "@/lib/services/meta-management.service";
import { SettingsPanel } from "@/lib/ui-system/settings-sections";
import { MetaOperatorBudgets } from "./meta-operator-budgets";
import {
  costCategoryLabel,
  costNumber,
  formatCost,
  metaCurrentMonth,
  pricingTypeLabel,
} from "./meta-costs-display";
import { useMetaQuery } from "./meta-query";

export function MetaCostsPanel({ clientId, token }: { clientId?: number; token: string }) {
  const currentMonth = metaCurrentMonth();
  const [month, setMonth] = useState(currentMonth);
  const [draftMonth, setDraftMonth] = useState(currentMonth);
  const [revision, setRevision] = useState(0);

  function applyMonth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(draftMonth)) {
      setMonth(draftMonth);
      setRevision((value) => value + 1);
    }
  }

  return (
    <Stack spacing={2}>
      <Stack
        component="form"
        onSubmit={applyMonth}
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        alignItems={{ sm: "center" }}
      >
        <TextField
          type="month"
          label="Mês de referência"
          size="small"
          required
          value={draftMonth}
          onChange={(event) => setDraftMonth(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: "2000-01", max: "2099-12" } }}
        />
        <Button type="submit" variant="outlined" disabled={!draftMonth}>
          {draftMonth === month ? "Atualizar" : "Aplicar"}
        </Button>
      </Stack>
      <MetaChannelCostReport
        key={month + ":" + revision + ":" + clientId}
        clientId={clientId}
        month={month}
      />
      <MetaCompanyCosts key={month + ":" + revision} month={month} token={token} />
    </Stack>
  );
}

function MetaChannelCostReport({ clientId, month }: { clientId?: number; month: string }) {
  return (
    <SettingsPanel
      title="Relatório da Meta"
      description="Estimativa da Meta para o canal oficial selecionado."
    >
      {month > metaCurrentMonth() ? (
        <Alert severity="info">O relatório fica disponível após o início do mês.</Alert>
      ) : clientId === undefined ? (
        <Alert severity="info">
          Selecione um canal oficial para consultar o relatório da Meta.
        </Alert>
      ) : (
        <MetaChannelCostReportData clientId={clientId} month={month} />
      )}
    </SettingsPanel>
  );
}

function MetaChannelCostReportData({ clientId, month }: { clientId: number; month: string }) {
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.getChannelCosts(clientId, month, signal),
    [clientId, month],
  );
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "loading")
    return <LinearProgress aria-label="Carregando relatório da Meta" />;
  if (state.phase === "failed") {
    return (
      <Alert
        severity="warning"
        action={
          <Button color="inherit" onClick={reload}>
            Tentar novamente
          </Button>
        }
      >
        Não foi possível consultar o relatório da Meta para este canal.
      </Alert>
    );
  }

  const { report, timeZone } = state.data;
  if (!report)
    return <Alert severity="info">O relatório da Meta está indisponível para este canal.</Alert>;
  return (
    <Stack gap={2}>
      {report.totalCost === null && (
        <Alert severity="info">
          A Meta retornou os volumes deste canal sem informar o custo total.
        </Alert>
      )}
      {report.totalCost !== null && !report.currency && (
        <Alert severity="info">
          A Meta retornou os valores sem identificar a moeda de faturamento.
        </Alert>
      )}
      {report.buckets.length ? (
        <TableContainer>
          <Table size="small" aria-label="Custos informados pela Meta por categoria">
            <TableHead>
              <TableRow>
                <TableCell>Categoria</TableCell>
                <TableCell>Cobrança</TableCell>
                <TableCell align="right">Entregues</TableCell>
                <TableCell align="right">Custo</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {report.buckets.map((bucket) => (
                <TableRow key={bucket.category + ":" + bucket.pricingType}>
                  <TableCell component="th" scope="row">
                    {costCategoryLabel(bucket.category)}
                  </TableCell>
                  <TableCell>{pricingTypeLabel(bucket.pricingType)}</TableCell>
                  <TableCell align="right">{costNumber.format(bucket.volume)}</TableCell>
                  <TableCell align="right">{formatCost(bucket.cost, report.currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell component="th" scope="row" colSpan={2}>
                  Total
                </TableCell>
                <TableCell align="right">{costNumber.format(report.totalVolume)}</TableCell>
                <TableCell align="right">{formatCost(report.totalCost, report.currency)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </TableContainer>
      ) : (
        <Typography variant="body2" color="text.secondary">
          A Meta retornou um relatório sem mensagens para este mês.
        </Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        Fuso do relatório: {timeZone}. A fatura confirma o valor final.
      </Typography>
    </Stack>
  );
}

function MetaCompanyCosts({ month, token }: { month: string; token: string }) {
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.getCosts(month, signal),
    [month],
  );
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "loading")
    return <LinearProgress aria-label="Carregando estimativas e orçamentos" />;
  if (state.phase === "failed") {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={reload}>
            Tentar novamente
          </Button>
        }
      >
        {state.message}
      </Alert>
    );
  }

  const { estimate } = state.data;
  const hasEstimate =
    estimate.pricedMessages > 0 ||
    (estimate.unpricedMessages === 0 && estimate.unclassifiedMessages === 0);

  return (
    <>
      <MetaCostEstimate
        estimate={estimate}
        timeZone={state.data.timeZone}
        hasEstimate={hasEstimate}
      />
      <MetaOperatorBudgets
        month={month}
        token={token}
        operators={state.data.operators}
        estimateAvailable={
          estimate.status === "available" && estimate.observedMessages > 0 && hasEstimate
        }
        reload={reload}
      />
    </>
  );
}

function MetaCostEstimate({
  estimate,
  timeZone,
  hasEstimate,
}: {
  estimate: MetaCosts["estimate"];
  timeZone: string;
  hasEstimate: boolean;
}) {
  const {
    rows,
    totalCents,
    unpricedMessages,
    unclassifiedMessages,
    withoutOperatorMessages,
    withoutOperatorCents,
  } = estimate;
  return (
    <SettingsPanel
      title="Estimativa do in.pulse"
      description="Mensagens confirmadas dos canais oficiais da empresa. A estimativa usa tarifas de lista em reais para destinatários brasileiros, de julho a dezembro de 2026."
    >
      {estimate.status === "unavailable" ? (
        <Alert severity="warning">
          {estimate.reason || "A estimativa do in.pulse está indisponível."}
        </Alert>
      ) : estimate.observedMessages === 0 ? (
        <Alert severity="info">
          {estimate.channelCount === 0
            ? "Não há canais oficiais elegíveis na empresa para estimar os custos."
            : "Nenhum recibo de entrega ou leitura foi localizado neste mês."}
        </Alert>
      ) : (
        <Stack gap={2}>
          <Box>
            <Typography component="p" variant="body2" color="text.secondary">
              Custo estimado
            </Typography>
            <Typography component="p" variant="h5" fontWeight={650}>
              {formatCost(hasEstimate ? totalCents / 100 : null, estimate.currency)}
            </Typography>
          </Box>
          {rows.length ? (
            <TableContainer>
              <Table size="small" aria-label="Estimativa por categoria">
                <TableHead>
                  <TableRow>
                    <TableCell>Categoria</TableCell>
                    <TableCell align="right">Cobradas</TableCell>
                    <TableCell align="right">Gratuitas</TableCell>
                    <TableCell align="right">Estimativa</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.category}>
                      <TableCell component="th" scope="row">
                        {costCategoryLabel(row.category)}
                      </TableCell>
                      <TableCell align="right">{costNumber.format(row.paidMessages)}</TableCell>
                      <TableCell align="right">{costNumber.format(row.freeMessages)}</TableCell>
                      <TableCell align="right">
                        {formatCost(
                          hasEstimate ? row.estimateCents / 100 : null,
                          estimate.currency,
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Sem mensagens classificadas no período.
            </Typography>
          )}
          {(unpricedMessages > 0 || unclassifiedMessages > 0) && (
            <Alert severity="warning">
              Fora da estimativa: {costNumber.format(unpricedMessages)} mensagens sem tarifa de
              referência e {costNumber.format(unclassifiedMessages)} sem classificação de cobrança.
            </Alert>
          )}
          {withoutOperatorMessages > 0 && (
            <Typography variant="body2" color="text.secondary">
              Sem operador identificado: {costNumber.format(withoutOperatorMessages)} mensagens.
              Valor estimado de{" "}
              {formatCost(hasEstimate ? withoutOperatorCents / 100 : null, estimate.currency)}.
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            {costNumber.format(estimate.observedMessages)} mensagens confirmadas em{" "}
            {costNumber.format(estimate.channelCount)} canais oficiais. Fuso: {timeZone}.
          </Typography>
        </Stack>
      )}
    </SettingsPanel>
  );
}
