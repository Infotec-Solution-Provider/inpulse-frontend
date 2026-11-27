"use client";

import axios from "axios";
import { useContext, useState } from "react";
import { Alert, Tab, Tabs } from "@mui/material";
import { AuthContext } from "@/app/auth-context";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import { ReportResultTable } from "@/components/reports/ReportResults";
import {
  defaultOperatorReportFilters,
  operatorFiltersLabels,
  OperatorReportFields,
  type OperatorReportFilters,
} from "@/components/reports/OperatorReportFilters";
import { downloadReportCsv, validateReportPeriod } from "@/lib/reports/filters";
import { useReportForm } from "@/lib/reports/use-report-form";
import type {
  SatisfactionSurveyAnalyticalRow,
  SatisfactionSurveySyntheticRow,
} from "../dashboard/dashboard-context";
import { SatisfactionSurveySyntheticView } from "./satisfaction-charts";

const REPORTS_URL = process.env.NEXT_PUBLIC_REPORTS_URL || "http://localhost:8006";
const questions = ["q1", "q2", "q3", "q4"] as const;
const columns = [
  ...["Cliente", "Operador", "Contato", "Telefone", "Data"].map((label) => ({ label })),
  ...questions.map((question) => ({ label: question.toUpperCase(), numeric: true })),
];
const csvHeaders = [
  "chatId",
  "operadorId",
  "operador",
  "contato",
  "telefone",
  "clienteId",
  "cliente",
  "cnpj",
  "inicio",
  "fim",
  ...questions,
];

function ratings(row: SatisfactionSurveyAnalyticalRow) {
  return questions.map((question) => {
    const rating = row.answers?.[question]?.rating;
    if (rating == null) return null;
    if (rating === 99) return "Não se aplica";
    return Number.isInteger(rating) && rating >= 1 && rating <= 10 ? rating : "Fora de escala";
  });
}

export default function SatisfactionReport() {
  const { instance, token, user } = useContext(AuthContext);
  const scope = `${instance}:${user?.CODIGO ?? ""}:satisfaction`;
  const [view, setView] = useState<"analytical" | "synthetic">("analytical");

  const form = useReportForm({
    scope,
    defaults: defaultOperatorReportFilters,
    validate: (filters: OperatorReportFilters) => validateReportPeriod(filters.period),
    execute: async (filters, signal) => {
      const operators = filters.operators.map((operator) => operator.id).join(",");
      const response = await axios.get<{
        data: {
          analytical: SatisfactionSurveyAnalyticalRow[];
          synthetic: SatisfactionSurveySyntheticRow[];
          metadata?: {
            unknownDatesExcludedFromPeriod: boolean;
            missingDateCount: number;
            unverifiedModernIdMatchCount: number;
            unresolvedAssociationCount: number;
            conflictingAnswerCount?: number;
          };
        };
      }>(`${REPORTS_URL}/api/reports/satisfaction-survey`, {
        headers: { authorization: `Bearer ${token}` },
        signal,
        params: { ...filters.period, ...(operators ? { operators } : {}) },
      });
      return response.data.data;
    },
  });

  const data = form.result;
  const metadata = data?.metadata;
  const notices = [
    "O período segue a data de encerramento no horário de Brasília. As médias usam notas de 1 a 10.",
    metadata?.unknownDatesExcludedFromPeriod && metadata.missingDateCount > 0
      ? `${metadata.missingDateCount} pesquisas na base sem data de encerramento ficaram fora do recorte.`
      : null,
    (metadata?.unverifiedModernIdMatchCount ?? 0) > 0
      ? "O vínculo com atendimento e operador usa o ID disponível. A autoria histórica ainda precisa de confirmação."
      : null,
    (metadata?.conflictingAnswerCount ?? 0) > 0
      ? `${metadata?.conflictingAnswerCount} respostas conflitantes na base ficaram fora da média.`
      : null,
  ].filter((notice): notice is string => notice !== null);
  return (
    <ReportPageShell
      instance={instance}
      category="Qualidade"
      title="Pesquisa de Satisfação"
      description="Consulte as respostas dos clientes e acompanhe a distribuição das notas por pergunta."
    >
      <ReportFormControls
        form={form}
        cancelable
        period={form.draft.period}
        disabled={!token}
        setPeriod={(period) => form.setDraft((current) => ({ ...current, period }))}
      >
        <OperatorReportFields
          scope={scope}
          token={token ?? ""}
          filters={form.draft}
          onChange={form.setDraft}
          showSectors={false}
        />
      </ReportFormControls>
      <ReportQueryStatus
        query={form}
        labels={operatorFiltersLabels(form.applied, false)}
        notices={data ? notices : undefined}
      />
      {data && (
        <div className="ip-report-panel grid min-w-0 gap-4">
          <Tabs
            value={view}
            onChange={(_, next) => setView(next)}
            aria-label="Visualização da pesquisa"
          >
            <Tab value="analytical" label="Respostas" />
            <Tab value="synthetic" label="Resumo por pergunta" />
          </Tabs>
          {view === "synthetic" ? (
            <SatisfactionSurveySyntheticView synthetic={data.synthetic} />
          ) : data.analytical.length === 0 ? (
            <Alert severity="info">Nenhuma resposta para os filtros aplicados.</Alert>
          ) : (
            <ReportResultTable
              columns={columns}
              exportDisabled={form.locked}
              searchHint="Cliente, contato, telefone ou operador"
              rows={data.analytical.map((row) => ({
                key: row.chatId,
                recordReferences: {
                  0: row.customerName ? { kind: "customer", id: row.customerId } : { kind: "whatsapp-contact", id: row.contactId },
                  1: { kind: "user", id: row.operatorId },
                  2: { kind: "whatsapp-contact", id: row.contactId },
                },
                cells: [
                  row.customerName || row.contactName,
                  row.operatorName ?? row.operatorId,
                  row.contactName,
                  row.contactPhone,
                  row.finishedAt
                    ? new Date(row.finishedAt).toLocaleString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      })
                    : null,
                  ...ratings(row),
                ],
                search: [
                  row.customerName,
                  row.contactName,
                  row.contactPhone,
                  row.operatorName,
                  row.operatorId,
                  row.customerCnpj,
                ].join(" "),
              }))}
              onExport={() =>
                downloadReportCsv(
                  "pesquisa-satisfacao-analitico.csv",
                  csvHeaders,
                  data.analytical.map((row) => [
                    row.chatId,
                    row.operatorId,
                    row.operatorName,
                    row.contactName,
                    row.contactPhone,
                    row.customerId,
                    row.customerName,
                    row.customerCnpj,
                    row.startedAt,
                    row.finishedAt,
                    ...ratings(row),
                  ]),
                )
              }
            />
          )}
        </div>
      )}
    </ReportPageShell>
  );
}
