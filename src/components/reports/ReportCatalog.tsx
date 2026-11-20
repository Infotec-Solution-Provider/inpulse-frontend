"use client";

import Link from "next/link";
import { useEffect } from "react";
import { UiIcon } from "@/lib/ui-system/icons";
import { useReportNavigation } from "@/lib/reports/report-navigation";
import "./reports.css";
import { Alert, Chip, InputAdornment, TextField } from "@mui/material";
import { ArrowUpRight, ChartColumn, FileDown, LayoutDashboard, Printer, Search } from "lucide-react";
import { REPORT_CATEGORIES, searchReports, type ReportDefinition } from "@/lib/reports/catalog";

const outputIcons = { Arquivo: FileDown, Painel: LayoutDashboard, "Tabela e gráfico": ChartColumn, Impressão: Printer };

export function ReportCatalogView({
  instance,
  reports,
  query,
  category,
  onChange,
}: {
  instance: string;
  reports: ReportDefinition[];
  query: string;
  category: string;
  onChange: (query: string, category: string) => void;
}) {
  const categories = REPORT_CATEGORIES.filter((item) =>
    reports.some((report) => report.category === item.id),
  );
  const visible = searchReports(reports, query, category);
  const navigation = useReportNavigation();
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category !== "all") params.set("category", category);
  const catalogPath = "/" + instance + "/reports";
  const catalogHref = params.size ? catalogPath + "?" + params : catalogPath;

  useEffect(() => {
    const origin = navigation?.origin;
    if (
      !navigation ||
      !origin?.visited ||
      origin.href !== catalogHref ||
      navigation.pathname !== catalogPath
    )
      return;
    document.getElementById("report-card-" + origin.reportId)?.focus();
    navigation.clear();
  }, [catalogHref, catalogPath, navigation]);
  return (
    <div className="ip-report-page">
      <div className="ip-report-content">
        <div className="ip-report-panel grid gap-5">
          <header>
            <h1 className="ip-report-title">Relatórios</h1>
            <p className="ip-report-muted mt-2 text-sm leading-6">
              Busque por nome ou assunto, ou explore os relatórios por categoria.
            </p>
          </header>
          <TextField
            label="Buscar relatório"
            value={query}
            onChange={(event) => onChange(event.target.value, category)}
            placeholder="Nome, assunto ou palavra-chave"
            fullWidth
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <UiIcon icon={Search} />
                </InputAdornment>
              ),
            }}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Categorias de relatórios">
            {[{ id: "all", title: "Todos" }, ...categories].map((item) => (
              <Chip
                key={item.id}
                label={item.title}
                color={category === item.id ? "primary" : "default"}
                variant={category === item.id ? "filled" : "outlined"}
                onClick={() => onChange(query, item.id)}
                aria-pressed={category === item.id}
              />
            ))}
          </div>
        </div>
        <p className="ip-report-muted text-sm" role="status">
          {visible.length}{" "}
          {visible.length === 1 ? "relatório encontrado" : "relatórios encontrados"}
        </p>
        {!visible.length && (
          <Alert severity="info">
            Nenhum relatório encontrado. Tente outro termo ou categoria.
          </Alert>
        )}
        {categories.map((item) => {
          const group = visible.filter((report) => report.category === item.id);
          if (!group.length) return null;
          return (
            <section key={item.id} className="grid gap-3" aria-label={item.title}>
              <h2 className="ip-report-section-title">{item.title}</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {group.map((report) => {
                  const Icon = outputIcons[report.output];
                  return (
                    <Link
                      key={report.id}
                      href={`/${instance}${report.href}`}
                      id={"report-card-" + report.id}
                      onNavigate={() =>
                        navigation?.remember({
                          target: "/" + instance + report.href,
                          href: catalogHref,
                          reportId: report.id,
                        })
                      }
                      className="ip-report-catalog-card group flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="ip-report-catalog-icon rounded-lg p-2">
                          <UiIcon icon={Icon} />
                        </span>
                        <UiIcon icon={ArrowUpRight} className="ip-report-muted shrink-0" />
                      </div>
                      <div className="grid gap-1">
                        <h3 className="font-semibold">{report.title}</h3>
                        <p className="ip-report-muted text-sm leading-6">{report.description}</p>
                      </div>
                      <span className="ip-report-muted mt-auto text-xs font-medium">
                        {report.output}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
