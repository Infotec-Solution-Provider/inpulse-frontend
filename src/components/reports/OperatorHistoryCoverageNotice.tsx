import { Alert } from "@mui/material";
import { reportPeriodLabel } from "@/lib/reports/filters";
import type { OperatorHistoryCoverage } from "@/lib/reports/operator-logins";

export function OperatorHistoryCoverageNotice({
  coverage,
}: {
  coverage: OperatorHistoryCoverage;
}) {
  if (coverage.status === "unavailable") {
    return <Alert severity="warning">O histórico do Delphi está indisponível nesta empresa.</Alert>;
  }
  if (coverage.status === "empty") {
    return <Alert severity="info">O histórico do Delphi desta empresa está vazio.</Alert>;
  }
  if (!coverage.earliest || !coverage.latest) return null;
  const period = reportPeriodLabel({
    startDate: coverage.earliest,
    endDate: coverage.latest,
  });
  return <Alert severity="info">Datas do primeiro e do último registro no Delphi: {period}.</Alert>;
}
