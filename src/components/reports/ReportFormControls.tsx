"use client";

import type { ReactNode } from "react";
import { ReportExecutionStatus, ReportFilterPanel } from "./ReportWorkflow";
import type { ReportPeriod } from "@/lib/reports/filters";

interface ReportFormControlsState {
  submit: () => Promise<void>;
  clear: () => void;
  restore?: () => void;
  dirty: boolean;
  loading: boolean;
  cancel?: () => void;
}

export function ReportFormControls({
  form,
  period,
  setPeriod,
  children,
  submitLabel,
  disabled,
  pendingLabel,
  cancelable = false,
}: {
  form: ReportFormControlsState;
  period?: ReportPeriod;
  setPeriod?: (period: ReportPeriod) => void;
  children?: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  disabled?: boolean;
  cancelable?: boolean;
}) {
  return (
    <ReportFilterPanel
      period={period}
      onPeriodChange={setPeriod}
      onGenerate={() => void form.submit()}
      onClear={form.clear}
      onRestore={form.restore}
      dirty={form.dirty}
      loading={form.loading}
      submitLabel={submitLabel}
      pendingLabel={pendingLabel}
      disabled={disabled}
      onCancel={cancelable ? form.cancel : undefined}
    >
      {children}
    </ReportFilterPanel>
  );
}

export function ReportQueryStatus({
  query,
  labels,
  notices,
}: {
  query: {
    result: unknown;
    loading: boolean;
    error: string | null;
    generatedAt: string | null;
    failure?: "validation" | "request" | null;
    retry?: () => Promise<void>;
  };
  notices?: string[];
  labels: string[];
}) {
  return (
    <ReportExecutionStatus
      hasResult={query.result !== null}
      loading={query.loading}
      error={query.error}
      generatedAt={query.generatedAt}
      labels={labels}
      notices={notices}
      onRetry={query.failure === "request" && query.retry ? () => void query.retry?.() : undefined}
    />
  );
}
