"use client";

import Link from "next/link";
import { Alert, Button, Chip, CircularProgress, TextField } from "@mui/material";
import { ArrowLeft, FileChartColumn, RotateCcw } from "lucide-react";
import { UiIcon } from "@/lib/ui-system/icons";
import { isReportDestination, useReportNavigation } from "@/lib/reports/report-navigation";
import "./reports.css";
import { useState, type ReactNode } from "react";
import {
  reportPeriodShortcut,
  validateReportPeriod,
  type ReportPeriod,
} from "@/lib/reports/filters";

export function ReportPageShell({
  instance,
  category,
  title,
  description,
  children,
  actions,
}: {
  instance: string;
  category: string;
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const navigation = useReportNavigation();
  const origin = navigation?.origin;
  const catalogHref =
    origin && navigation && isReportDestination(navigation.pathname, origin.target)
      ? origin.href
      : "/" + instance + "/reports";
  return (
    <div className="ip-report-page">
      <div className="ip-report-content">
        <header className="ip-report-header">
          <nav
            aria-label="Caminho do relatório"
            className="ip-report-navigation flex flex-wrap items-center gap-2 text-sm"
          >
            <Link href={catalogHref} className="inline-flex items-center gap-1">
              <UiIcon icon={ArrowLeft} scale="metadata" />
              Relatórios
            </Link>
            <span aria-hidden="true">/</span>
            <span>{category}</span>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="ip-report-title">{title}</h1>
              {description && (
                <p className="ip-report-muted mt-2 max-w-3xl text-sm leading-6">{description}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

export function ReportFilterPanel({
  period,
  onPeriodChange,
  onGenerate,
  onClear,
  onRestore,
  loading,
  dirty,
  children,
  submitLabel = "Gerar relatório",
  pendingLabel = "Gerando relatório…",
  disabled = false,
  onCancel,
}: {
  period?: ReportPeriod;
  onPeriodChange?: (period: ReportPeriod) => void;
  onGenerate: () => void;
  onClear?: () => void;
  onRestore?: () => void;
  loading: boolean;
  dirty: boolean;
  children?: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  disabled?: boolean;
  onCancel?: () => void;
}) {
  const [attempted, setAttempted] = useState(false);
  const periodError = attempted && period ? validateReportPeriod(period) : null;
  return (
    <form
      className="ip-report-panel grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled || loading) return;
        setAttempted(true);
        if (period && validateReportPeriod(period)) {
          event.currentTarget.querySelector<HTMLInputElement>('input[type="date"]')?.focus();
          onGenerate();
          return;
        }
        setAttempted(false);
        onGenerate();
      }}
    >
      {(period || children) && <h2 className="ip-report-section-title">Filtros</h2>}
      {period && onPeriodChange && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Atalhos de período">
          {[
            ["today", "Hoje"],
            ["yesterday", "Ontem"],
            ["last7", "Últimos 7 dias"],
            ["month", "Este mês"],
            ["previousMonth", "Mês anterior"],
          ].map(([id, label]) => (
            <Button
              key={id}
              size="small"
              variant="outlined"
              onClick={() => onPeriodChange(reportPeriodShortcut(id))}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {(period || children) && (
        <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {period && onPeriodChange && (
            <>
              <TextField
                label="Data inicial"
                type="date"
                size="small"
                value={period.startDate}
                error={Boolean(periodError)}
                onChange={(event) => onPeriodChange({ ...period, startDate: event.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
              <TextField
                label="Data final"
                type="date"
                size="small"
                value={period.endDate}
                error={Boolean(periodError)}
                onChange={(event) => onPeriodChange({ ...period, endDate: event.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
            </>
          )}
          {children}
        </div>
      )}
      <div
        className={
          period || children
            ? "flex flex-wrap items-center gap-3 border-t pt-4 [border-color:var(--ip-border-subtle)]"
            : "flex flex-wrap items-center gap-3"
        }
      >
        <Button
          type="submit"
          variant="contained"
          disabled={loading || disabled}
          startIcon={
            loading ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <UiIcon icon={FileChartColumn} />
            )
          }
        >
          {loading ? pendingLabel : submitLabel}
        </Button>
        {loading && onCancel && <Button onClick={onCancel}>Cancelar consulta</Button>}
        {onClear && (
          <Button
            onClick={() => {
              setAttempted(false);
              onClear();
            }}
            startIcon={<UiIcon icon={RotateCcw} scale="metadata" />}
          >
            Limpar filtros
          </Button>
        )}
        {dirty && onRestore && (
          <Button
            onClick={() => {
              setAttempted(false);
              onRestore();
            }}
          >
            Descartar alterações
          </Button>
        )}
      </div>
      {dirty && (
        <Alert severity="warning">
          Filtros alterados. Gere novamente para atualizar o resultado e liberar a exportação.
        </Alert>
      )}
    </form>
  );
}

export function ReportExecutionStatus({
  loading,
  error,
  generatedAt,
  labels,
  hasResult,
  hasFilters = true,
  notices,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  generatedAt: string | null;
  labels: string[];
  hasResult: boolean;
  hasFilters?: boolean;
  notices?: string[];
  onRetry?: () => void;
}) {
  return (
    <div className="grid gap-3">
      {error && (
        <Alert
          severity="error"
          action={onRetry && <Button onClick={onRetry}>Tentar novamente</Button>}
        >
          {error}
          {hasResult ? " O resultado anterior foi mantido." : ""}
        </Alert>
      )}
      {loading && (
        <Alert role="status" severity="info" icon={<CircularProgress size={18} />}>
          Gerando relatório. Aguarde a conclusão.
        </Alert>
      )}
      {!hasResult && !loading && !error && (
        <div className="ip-report-empty">
          {hasFilters
            ? "Defina os filtros e clique em Gerar relatório para consultar os dados."
            : "Clique em Gerar relatório para consultar os dados."}
        </div>
      )}
      {hasResult &&
        notices?.map((notice) => (
          <Alert key={notice} severity="warning">
            {notice}
          </Alert>
        ))}
      {hasResult && (
        <div
          className="ip-report-muted flex flex-wrap items-center gap-2 text-xs"
          aria-label="Filtros aplicados"
        >
          <span>
            Resultado gerado em {generatedAt && new Date(generatedAt).toLocaleString("pt-BR")}
            {labels.length > 0 && " · filtros aplicados:"}
          </span>
          {labels.map((label) => (
            <Chip key={label} size="small" label={label} />
          ))}
        </div>
      )}
    </div>
  );
}
