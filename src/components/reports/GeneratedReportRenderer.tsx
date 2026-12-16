"use client";

import { DndContext, type DragEndEvent, useDraggable, useDroppable } from "@dnd-kit/core";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import DownloadIcon from "@mui/icons-material/Download";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTheme } from "@mui/material";
import { UiIcon } from "@/lib/ui-system/icons";
import { reportSeriesColors, uiPalette } from "@/lib/ui-system/tokens";
import { downloadReportFile, validateReportPeriod, reportPeriodLabel } from "@/lib/reports/filters";
import "./reports.css";
import { toast } from "react-toastify";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { ptBR } from "@mui/x-data-grid/locales";
import { CSS as DndCSS } from "@dnd-kit/utilities";
import { useMemo } from "react";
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
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  GeneratedReportBlock,
  GeneratedReportBlockType,
  GeneratedReportExecution,
} from "@/types/generated-reports";

function formatValue(value: unknown, format?: GeneratedReportBlock["format"]): string {
  if (value === null || value === undefined) return "—";
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (format === "currency" && Number.isFinite(numeric))
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(numeric);
  if (format === "percent" && Number.isFinite(numeric))
    return new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 }).format(
      numeric / 100,
    );
  if (format === "number" && Number.isFinite(numeric))
    return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(numeric);
  if (format === "duration" && Number.isFinite(numeric))
    return `${Math.floor(numeric / 60)} min ${Math.round(numeric % 60)} s`;
  if (format === "date") {
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const period = { startDate: raw, endDate: raw };
      return validateReportPeriod(period) ? "—" : reportPeriodLabel(period).split(" a ")[0];
    }
    const date = new Date(raw);
    return Number.isNaN(date.getTime())
      ? "—"
      : new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone: "America/Sao_Paulo",
        }).format(date);
  }
  return String(value);
}

function DraggableBlock({
  block,
  children,
  editable,
  fullWidth,
}: {
  block: GeneratedReportBlock;
  children: React.ReactNode;
  editable: boolean;
  fullWidth: boolean;
}) {
  const draggable = useDraggable({ id: block.id, disabled: !editable });
  const droppable = useDroppable({ id: block.id, disabled: !editable });
  const style = {
    transform: DndCSS.Translate.toString(draggable.transform),
    opacity: draggable.isDragging ? 0.55 : 1,
  };
  return (
    <div
      ref={(node) => {
        draggable.setNodeRef(node);
        droppable.setNodeRef(node);
      }}
      style={style}
      className={fullWidth ? "relative min-w-0 lg:col-span-2" : "relative min-w-0"}
      data-report-block={block.id}
    >
      {editable && (
        <IconButton
          size="small"
          {...draggable.attributes}
          {...draggable.listeners}
          sx={{ position: "absolute", right: 8, top: 8, zIndex: 3, cursor: "grab" }}
          aria-label="Reorganizar bloco"
        >
          <DragIndicatorIcon fontSize="small" />
        </IconButton>
      )}
      {children}
    </div>
  );
}

async function exportBlockPng(block: GeneratedReportBlock): Promise<void> {
  const root = document.querySelector(`[data-report-block="${window.CSS.escape(block.id)}"]`);
  const svg = root?.querySelector("svg.recharts-surface");
  if (!root || !svg) throw new Error("Este bloco não possui um gráfico exportável.");
  const serialized = new XMLSerializer().serializeToString(svg);
  const source = URL.createObjectURL(
    new Blob([serialized], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(640, image.width);
    canvas.height = Math.max(240, image.height) + 72;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas indisponível.");
    const style = getComputedStyle(root);
    context.fillStyle = style.getPropertyValue("--ip-surface").trim() || "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = style.getPropertyValue("--ip-text").trim() || "#202027";
    context.font = "600 20px Inter, sans-serif";
    context.fillText(block.title, 16, 28, canvas.width - 32);
    context.drawImage(image, (canvas.width - image.width) / 2, 56);
    const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!file) throw new Error("Não foi possível gerar o PNG.");
    downloadReportFile(
      (block.title.trim().replace(/[^a-z0-9_-]+/gi, "-") || "grafico") + ".png",
      file,
    );
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function GeneratedReportRenderer({
  execution,
  blocks,
  editable = false,
  exportDisabled = false,
  onBlocksChange,
  onExportPng,
}: {
  execution: GeneratedReportExecution;
  blocks: GeneratedReportBlock[];
  editable?: boolean;
  exportDisabled?: boolean;
  onBlocksChange?: (blocks: GeneratedReportBlock[]) => void;
  onExportPng?: (block: GeneratedReportBlock) => Promise<void>;
}) {
  const mode = useTheme().palette.mode;
  const colors = reportSeriesColors[mode];
  const tokens = uiPalette[mode];
  const datasets = useMemo(
    () => new Map(execution.datasets.map((dataset) => [dataset.id, dataset])),
    [execution.datasets],
  );
  const sorted = useMemo(() => [...blocks].sort((a, b) => a.position - b.position), [blocks]);

  const updateBlock = (id: string, type: GeneratedReportBlockType) =>
    onBlocksChange?.(sorted.map((block) => (block.id === id ? { ...block, type } : block)));
  const moveBlock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= sorted.length) return;
    const reordered = [...sorted];
    const [moved] = reordered.splice(from, 1);
    if (!moved) return;
    reordered.splice(to, 0, moved);
    onBlocksChange?.(reordered.map((block, position) => ({ ...block, position })));
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    moveBlock(
      sorted.findIndex((block) => block.id === active.id),
      sorted.findIndex((block) => block.id === over.id),
    );
  };

  async function exportPng(block: GeneratedReportBlock) {
    try {
      await (onExportPng ? onExportPng(block) : exportBlockPng(block));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Falha ao gerar PNG.");
    }
  }

  return (
    <DndContext onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sorted.map((block, position) => {
          const dataset = datasets.get(block.datasetId);
          const rows = dataset?.rows ?? [];
          const columns = block.columns?.length ? block.columns : (dataset?.columns ?? []);
          const series = block.yKeys?.length ? block.yKeys : [block.valueKey ?? ""];
          const pieKey = block.valueKey ?? series[0];
          const hasChartMapping = Boolean(
            (block.type === "pie" ? block.nameKey || block.xKey : block.xKey) && series[0],
          );
          const chartLimit = block.type === "pie" ? 12 : 100;
          const chartRows = rows.slice(0, chartLimit);
          const pieValues =
            block.type === "pie" && pieKey
              ? chartRows.map((row) => {
                  const value = row[pieKey];
                  return typeof value === "number" || (typeof value === "string" && value.trim())
                    ? Number(value)
                    : NaN;
                })
              : [];
          const unsuitablePie =
            pieValues.length > 0 &&
            (pieValues.some((value) => !Number.isFinite(value) || value < 0) ||
              !pieValues.some((value) => value > 0));
          const requestedChart =
            block.type === "bar" || block.type === "line" || block.type === "pie";
          const effectiveType: GeneratedReportBlockType =
            requestedChart && (!hasChartMapping || unsuitablePie) ? "table" : block.type;
          const chart = requestedChart && effectiveType !== "table";
          const tableRows = rows.map((row, index) => ({
            ...row,
            ipGridKey: `${block.id}-${index}`,
          }));
          const tableColumns: GridColDef[] = columns.map((column) => ({
            field: column,
            headerName: column,
            minWidth: 130,
            flex: 1,
            valueFormatter: (value) => formatValue(value, block.format),
          }));
          return (
            <DraggableBlock
              block={block}
              editable={editable}
              fullWidth={effectiveType === "table"}
              key={block.id}
            >
              <Card variant="outlined" sx={{ height: "100%" }}>
                <CardContent>
                  <div className="mb-3 flex items-center justify-between gap-3 pr-8">
                    <Typography fontWeight={700}>{block.title}</Typography>
                    <div className="flex flex-wrap items-center gap-1">
                      {editable && (
                        <>
                          <IconButton
                            aria-label={"Mover " + block.title + " para cima"}
                            disabled={position === 0}
                            onClick={() => moveBlock(position, position - 1)}
                          >
                            <UiIcon icon={ArrowUp} />
                          </IconButton>
                          <IconButton
                            aria-label={"Mover " + block.title + " para baixo"}
                            disabled={position === sorted.length - 1}
                            onClick={() => moveBlock(position, position + 1)}
                          >
                            <UiIcon icon={ArrowDown} />
                          </IconButton>
                        </>
                      )}
                      {editable && (
                        <FormControl size="small">
                          <Select
                            value={block.type}
                            inputProps={{ "aria-label": "Visualização de " + block.title }}
                            onChange={(event) =>
                              updateBlock(block.id, event.target.value as GeneratedReportBlockType)
                            }
                          >
                            <MenuItem value="table">Tabela</MenuItem>
                            <MenuItem value="bar">Barras</MenuItem>
                            <MenuItem value="line">Linhas</MenuItem>
                            <MenuItem value="pie">Pizza</MenuItem>
                            {block.type === "kpi" && <MenuItem value="kpi">KPI</MenuItem>}
                          </Select>
                        </FormControl>
                      )}
                      {["bar", "line", "pie"].includes(effectiveType) && (
                        <Tooltip title="Exportar gráfico em PNG">
                          <span>
                            <IconButton
                              size="small"
                              disabled={
                                exportDisabled || !!dataset?.error || chartRows.length === 0
                              }
                              aria-label={"Exportar " + block.title + " em PNG"}
                              onClick={() => void exportPng(block)}
                            >
                              <DownloadIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                  {dataset?.error ? (
                    <Alert severity="error">{dataset.error}</Alert>
                  ) : rows.length === 0 ? (
                    <Alert severity="info">Nenhum dado encontrado para os filtros aplicados.</Alert>
                  ) : effectiveType === "kpi" ? (
                    <Typography variant="h3" color="primary" fontWeight={800}>
                      {formatValue(rows[0]?.[block.valueKey ?? columns[0] ?? ""], block.format)}
                    </Typography>
                  ) : effectiveType === "table" ? (
                    <div
                      role="region"
                      aria-label={block.title}
                      style={{ width: "100%", minHeight: 340 }}
                    >
                      <DataGrid
                        localeText={ptBR.components.MuiDataGrid.defaultProps.localeText}
                        rows={tableRows}
                        getRowId={(row) => row.ipGridKey}
                        columns={tableColumns}
                        initialState={{
                          pagination: { paginationModel: { pageSize: 10, page: 0 } },
                        }}
                        pageSizeOptions={[10, 25, 50, 100]}
                        disableRowSelectionOnClick
                        density="compact"
                      />
                    </div>
                  ) : (
                    <div className="h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        {effectiveType === "bar" ? (
                          <BarChart data={chartRows}>
                            <CartesianGrid stroke={tokens.border} strokeDasharray="3 3" />
                            <XAxis dataKey={block.xKey} tick={{ fill: tokens.muted }} />
                            <YAxis tick={{ fill: tokens.muted }} />
                            <ChartTooltip formatter={(value) => formatValue(value, block.format)} />
                            <Legend />
                            {series.map((key, index) => (
                              <Bar
                                key={key}
                                dataKey={key}
                                fill={colors[index % colors.length]}
                                isAnimationActive={false}
                              />
                            ))}
                          </BarChart>
                        ) : effectiveType === "line" ? (
                          <LineChart data={chartRows}>
                            <CartesianGrid stroke={tokens.border} strokeDasharray="3 3" />
                            <XAxis dataKey={block.xKey} tick={{ fill: tokens.muted }} />
                            <YAxis tick={{ fill: tokens.muted }} />
                            <ChartTooltip formatter={(value) => formatValue(value, block.format)} />
                            <Legend />
                            {series.map((key, index) => (
                              <Line
                                key={key}
                                dataKey={key}
                                stroke={colors[index % colors.length]}
                                strokeWidth={2}
                                isAnimationActive={false}
                              />
                            ))}
                          </LineChart>
                        ) : (
                          <PieChart>
                            <Pie
                              data={chartRows}
                              dataKey={pieKey ?? "value"}
                              nameKey={block.nameKey ?? block.xKey}
                              label
                              isAnimationActive={false}
                            >
                              {chartRows.map((_row, index) => (
                                <Cell key={index} fill={colors[index % colors.length]} />
                              ))}
                            </Pie>
                            <ChartTooltip formatter={(value) => formatValue(value, block.format)} />
                            <Legend />
                          </PieChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}
                  {unsuitablePie && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Estes valores são exibidos em tabela. O gráfico de pizza exige valores
                      válidos, sem negativos e com ao menos uma categoria acima de zero.
                    </Alert>
                  )}
                  {dataset?.truncated && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      A consulta retornou mais de {rows.length} registros. Os arquivos de dados
                      respeitam o mesmo limite.
                    </Alert>
                  )}
                  {chart && rows.length > chartLimit && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      O gráfico mostra os primeiros {chartLimit} registros.
                    </Alert>
                  )}
                  {chart && rows.length > 0 && !dataset?.error && (
                    <details className="mt-3">
                      <summary className="cursor-pointer">Dados do gráfico</summary>
                      <div className="ip-report-table-scroll mt-2">
                        <table className="ip-report-table">
                          <caption className="sr-only">{block.title}</caption>
                          <thead>
                            <tr>
                              {columns.map((column) => (
                                <th scope="col" key={column}>
                                  {column}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {chartRows.map((row, index) => (
                              <tr key={index}>
                                {columns.map((column) => (
                                  <td key={column}>{formatValue(row[column], block.format)}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}
                </CardContent>
              </Card>
            </DraggableBlock>
          );
        })}
      </div>
    </DndContext>
  );
}
