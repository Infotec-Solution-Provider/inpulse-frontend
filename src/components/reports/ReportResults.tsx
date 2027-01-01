"use client";
import RecordLink from "@/lib/components/record-link";
import type { RecordReference } from "@/lib/record-links";

import { useId, useMemo, useState, type ReactNode } from "react";
import {
  Button,
  MenuItem,
  TablePagination,
  TableSortLabel,
  TextField,
  useTheme,
} from "@mui/material";
import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { normalizeReportSearch } from "@/lib/reports/catalog";
import { reportSeriesColors, uiPalette } from "@/lib/ui-system/tokens";
import "./reports.css";

const reportCollator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

export interface ResultColumn {
  label: string;
  numeric?: boolean;
  sortable?: boolean;
}

export interface ResultRow {
  key: string | number;
  cells: ReactNode[];
  recordReferences?: Partial<Record<number, RecordReference>>;
  sortValues?: (number | string | null)[];
  search: string;
}

export function ReportResultTable({
  columns,
  rows,
  searchHint,
  searchLabel = "Pesquisar nos resultados",
  externalPagination = false,
  exportDisabled,
  onExport,
  title = "Resultados",
  totalRows,
  exportDescription,
}: {
  columns: ResultColumn[];
  rows: ResultRow[];
  searchHint: string;
  searchLabel?: string;
  externalPagination?: boolean;
  exportDisabled: boolean;
  onExport?: () => void;
  title?: string;
  totalRows?: number;
  exportDescription?: string;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState<{ index: number; direction: "asc" | "desc" }>();
  const headingId = useId();
  const sortable = useMemo(
    () =>
      columns.map(
        (column, index) =>
          column.sortable ??
          rows.every(
            ({ cells }) =>
              cells[index] == null ||
              typeof cells[index] === "number" ||
              typeof cells[index] === "string",
          ),
      ),
    [columns, rows],
  );
  const filtered = useMemo(() => {
    const terms = normalizeReportSearch(search).split(/\s+/).filter(Boolean);
    const matches = terms.length
      ? rows.filter((row) => {
          const text = normalizeReportSearch(row.search);
          return terms.every((term) => text.includes(term));
        })
      : rows;
    if (!sort || !sortable[sort.index]) return matches;
    const sortValue = (row: ResultRow) =>
      row.sortValues && sort.index < row.sortValues.length
        ? row.sortValues[sort.index]
        : row.cells[sort.index];
    return [...matches].sort((left, right) => {
      const a = sortValue(left);
      const b = sortValue(right);
      if (a === b) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      const comparison =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : reportCollator.compare(String(a), String(b));
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [rows, search, sort, sortable]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const partial = totalRows !== undefined && totalRows > rows.length;

  return (
    <section className="ip-report-panel grid gap-4" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="ip-report-section-title">
          {title}
        </h2>
        {onExport && (
          <Button
            variant="outlined"
            startIcon={<Download size={16} />}
            disabled={exportDisabled}
            onClick={onExport}
          >
            Exportar CSV
          </Button>
        )}
      </div>
      <TextField
        size="small"
        label={searchLabel}
        placeholder={searchHint}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(0);
        }}
      />
      <p className="ip-report-muted text-xs" role="status">
        {filtered.length} de {rows.length} registros carregados.
        {partial && " Total no recorte: " + totalRows + "."}
        {onExport &&
          " " +
            (exportDescription ??
              (partial ? "O CSV usa os registros carregados." : "O CSV inclui todo o resultado."))}
      </p>
      <div
        className="ip-report-table-scroll"
        role="region"
        aria-label={"Tabela · " + title}
        tabIndex={0}
      >
        <table className="ip-report-table">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              {columns.map((column, index) => {
                const direction = sort?.index === index ? sort.direction : undefined;
                return (
                  <th
                    key={column.label}
                    scope="col"
                    className={column.numeric ? "ip-report-number" : undefined}
                    aria-sort={
                      direction === "asc"
                        ? "ascending"
                        : direction === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    {sortable[index] && rows.length ? (
                      <TableSortLabel
                        active={Boolean(direction)}
                        direction={direction ?? "asc"}
                        aria-label={"Ordenar por " + column.label}
                        onClick={() => {
                          setSort({ index, direction: direction === "asc" ? "desc" : "asc" });
                          setPage(0);
                        }}
                      >
                        {column.label}
                      </TableSortLabel>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {(externalPagination
              ? filtered
              : filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
            ).map((row) => (
              <tr key={row.key}>
                {row.cells.map((value, index) => {
                  const text = typeof value === "number" ? value.toLocaleString("pt-BR") : (value ?? "—");
                  const reference = row.recordReferences?.[index];
                  return (
                    <td key={columns[index].label} className={columns[index].numeric ? "ip-report-number" : undefined}>
                      {reference && value != null ? <RecordLink readOnly={reference.kind !== "user"} reference={reference}>{text}</RecordLink> : text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 && (
        <p className="ip-report-empty">
          {rows.length
            ? "Nenhum registro corresponde à pesquisa."
            : "Nenhum registro no recorte aplicado."}
        </p>
      )}
      {!externalPagination && (
        <TablePagination
          component="div"
          count={filtered.length}
          page={currentPage}
          rowsPerPage={pageSize}
          rowsPerPageOptions={[10, 25, 50]}
          onPageChange={(_, next) => setPage(next)}
          onRowsPerPageChange={(event) => {
            setPageSize(Number(event.target.value));
            setPage(0);
          }}
          labelRowsPerPage="Por página"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
          getItemAriaLabel={(type) =>
            ({
              first: "Primeira página",
              previous: "Página anterior",
              next: "Próxima página",
              last: "Última página",
            })[type]
          }
          sx={{
            ".MuiTablePagination-toolbar": { flexWrap: "wrap", justifyContent: "flex-end", pl: 0 },
            ".MuiTablePagination-spacer": { display: "none" },
          }}
        />
      )}
    </section>
  );
}

const chartLabels: Record<ReportChartType, string> = { bar: "Barras", line: "Linha", pie: "Pizza" };

export type ReportChartType = "bar" | "line" | "pie";
export interface ReportChartPoint {
  label: string;
  total: number;
  sent?: number;
  received?: number;
}

export function ReportResultChart({
  title,
  points,
  initialType = "bar",
  directions = false,
  metric,
  note,
  hideXAxis = false,
  formatValue,
}: {
  title: string;
  points: ReportChartPoint[];
  initialType?: ReportChartType;
  directions?: boolean;
  hideXAxis?: boolean;
  metric: string;
  note?: string;
  formatValue?: (value: number) => string;
}) {
  const [selectedType, setType] = useState(initialType);
  const availableTypes: ReportChartType[] =
    initialType === "line"
      ? ["line", "bar"]
      : initialType === "pie" && !directions
        ? ["pie", "bar"]
        : ["bar"];
  const type = availableTypes.includes(selectedType) ? selectedType : availableTypes[0];
  const theme = useTheme();
  const colors = reportSeriesColors[theme.palette.mode];
  const tokens = uiPalette[theme.palette.mode];
  // Recharts v2 discovers axes and series among direct children, including arrays.
  const axes = [
    <CartesianGrid key="grid" strokeDasharray="3 3" stroke={tokens.border} />,
    <XAxis key="x" dataKey="label" hide={hideXAxis} tick={{ fill: tokens.muted }} />,
    <YAxis
      key="y"
      allowDecimals={false}
      tick={{ fill: tokens.muted }}
      tickFormatter={formatValue}
    />,
    <Tooltip
      key="tooltip"
      formatter={formatValue ? (value) => formatValue(Number(value)) : undefined}
      contentStyle={{
        backgroundColor: tokens.surfaceRaised,
        borderColor: tokens.border,
      }}
    />,
  ];
  const series: { key: "total" | "sent" | "received"; label: string; color: string }[] = directions
    ? [
        { key: "sent", label: "Enviadas", color: colors[1] },
        { key: "received", label: "Recebidas", color: colors[0] },
      ]
    : [{ key: "total", label: metric, color: colors[0] }];
  return (
    <section className="ip-report-panel grid gap-4" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ip-report-section-title">{title}</h2>
        {availableTypes.length > 1 && (
          <TextField
            select
            size="small"
            label="Tipo de gráfico"
            value={type}
            onChange={(event) => setType(event.target.value as ReportChartType)}
            sx={{ minWidth: 152 }}
          >
            {availableTypes.map((option) => (
              <MenuItem key={option} value={option}>
                {chartLabels[option]}
              </MenuItem>
            ))}
          </TextField>
        )}
      </div>
      <div className="h-80 min-w-0" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          {type === "pie" ? (
            <PieChart>
              <Pie
                data={points}
                dataKey="total"
                nameKey="label"
                outerRadius={100}
                isAnimationActive={false}
              >
                {points.map((_, index) => (
                  <Cell key={index} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: tokens.surfaceRaised,
                  borderColor: tokens.border,
                }}
              />
            </PieChart>
          ) : type === "line" ? (
            <LineChart data={points}>
              {axes}
              {directions && <Legend />}
              {series.map((item) => (
                <Line
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          ) : (
            <BarChart data={points}>
              {axes}
              {directions && <Legend />}
              {series.map((item) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={item.color}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {note && <p className="ip-report-muted text-xs">{note}</p>}
      <details>
        <summary className="cursor-pointer text-sm">Dados do gráfico</summary>
        <div
          className="ip-report-table-scroll mt-2"
          role="region"
          aria-label={"Dados · " + title}
          tabIndex={0}
        >
          <table className="ip-report-table">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">Categoria</th>
                {series.map(({ key, label }) => (
                  <th className="ip-report-number" key={key} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => (
                <tr key={index}>
                  <th scope="row">{point.label}</th>
                  {series.map(({ key }) => (
                    <td className="ip-report-number" key={key}>
                      {point[key]?.toLocaleString("pt-BR") ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
