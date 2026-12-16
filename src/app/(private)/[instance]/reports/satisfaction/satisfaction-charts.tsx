"use client";

import { ReportResultChart, ReportResultTable } from "@/components/reports/ReportResults";
import type { SatisfactionSurveySyntheticRow } from "../dashboard/dashboard-context";

const formatRating = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function SatisfactionSurveySyntheticView({
  synthetic,
}: {
  synthetic: SatisfactionSurveySyntheticRow[];
}) {
  const summaries = synthetic.map((item) => {
    const distribution = item.distribution.filter(
      ({ score }) => Number.isInteger(score) && score >= 1 && score <= 10,
    );
    const valid = item.validAnswers ?? distribution.reduce((total, item) => total + item.count, 0);
    const notApplicable =
      item.notApplicableAnswers ?? item.distribution.find(({ score }) => score === 99)?.count ?? 0;
    const invalid = item.invalidAnswers ?? Math.max(0, item.totalAnswers - valid - notApplicable);
    return { ...item, distribution, valid, notApplicable, invalid };
  });

  return (
    <div className="grid gap-4">
      <ReportResultTable
        title="Notas por pergunta"
        searchHint="Pergunta"
        exportDisabled
        columns={[
          "Pergunta",
          "Média (1–10)",
          "Notas válidas",
          "Não se aplica",
          "Fora de escala",
        ].map((label, i) => ({ label, numeric: i > 0 }))}
        rows={summaries.map((item) => ({
          key: item.questionKey,
          search: item.questionLabel,
          cells: [
            item.questionLabel,
            item.averageScore == null ? null : formatRating.format(item.averageScore),
            item.valid,
            item.notApplicable,
            item.invalid,
          ],
        }))}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {summaries
          .filter((item) => item.valid > 0)
          .map((item) => (
            <ReportResultChart
              key={item.questionKey}
              title={item.questionLabel}
              metric="Respostas válidas"
              points={item.distribution.map(({ score, count }) => ({
                label: String(score),
                total: count,
              }))}
            />
          ))}
      </div>
    </div>
  );
}
