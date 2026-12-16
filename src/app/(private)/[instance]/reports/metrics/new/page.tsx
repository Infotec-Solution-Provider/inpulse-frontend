"use client";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getTables, createMetric } from "@/lib/reports/api";
import { type TableMeta, type AggregationType, type VisualizationType } from "@/types/reports";
import { Alert, Autocomplete } from "@mui/material";
import Button from "@mui/material/Button";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import CircularProgress from "@mui/material/CircularProgress";

const STEPS = ["Nome", "Fonte de dados", "Agregação", "Visualização", "Revisão"];

const AGGREGATIONS: AggregationType[] = ["count", "sum", "avg", "min", "max", "count_distinct"];
const VIZ_TYPES: { value: VisualizationType; label: string }[] = [
  { value: "bar", label: "Gráfico de Barras" },
  { value: "line", label: "Gráfico de Linha" },
  { value: "pie", label: "Gráfico de Pizza" },
  { value: "table", label: "Tabela" },
  { value: "card", label: "Card (KPI)" },
];

export default function NewMetricPage() {
  const { instance } = useParams<{ instance: string }>();
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [tables, setTables] = useState<TableMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tableName, setTableName] = useState("");
  const [column, setColumn] = useState("");
  const [aggregation, setAggregation] = useState<AggregationType>("count");
  const [groupBy, setGroupBy] = useState("");
  const [vizType, setVizType] = useState<VisualizationType>("bar");

  useEffect(() => {
    getTables()
      .then(setTables)
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : "Falha ao carregar as fontes de dados."),
      )
      .finally(() => setLoading(false));
  }, []);

  const selectedTable = tables.find((t) => t.name === tableName);
  const allCols = selectedTable?.columns ?? [];
  const selectedColumn = allCols.find((item) => item.name === column);
  const allowedAggregations = AGGREGATIONS.filter(
    (item) => selectedColumn?.numeric || (item !== "sum" && item !== "avg"),
  );

  const canNext = () => {
    if (step === 0) return name.trim().length > 0;
    if (step === 1) return !!tableName && !!column;
    if (step === 2) return allowedAggregations.includes(aggregation);
    if (step === 3) return vizType !== "card" || !groupBy;
    return true;
  };

  const handleFinish = async () => {
    if (
      saving ||
      !name.trim() ||
      !selectedColumn ||
      !allowedAggregations.includes(aggregation) ||
      (vizType === "card" && groupBy)
    )
      return;
    setSaving(true);
    setError(null);
    try {
      await createMetric({
        name: name.trim(),
        description: description.trim() || undefined,
        tableName,
        column,
        aggregation,
        groupBy: groupBy || undefined,
        visualizationType: vizType,
      });
      router.push(`/${instance}/reports/metrics`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao salvar a métrica.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mt-24 flex justify-center">
        <CircularProgress />
      </div>
    );
  }

  return (
    <ReportPageShell
      instance={instance}
      category="Painéis e métricas"
      title="Nova métrica"
      description="Defina nome, fonte de dados, agregação e visualização."
      actions={
        <Button onClick={() => router.push("/" + instance + "/reports/metrics")}>
          Ver métricas
        </Button>
      }
    >
      {error && <Alert severity="error">{error}</Alert>}
      <Stepper activeStep={step} alternativeLabel sx={{ mb: 4 }}>
        {STEPS.map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      <div className="flex flex-col gap-4">
        {step === 0 && (
          <>
            <TextField
              label="Nome da métrica"
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
              autoFocus
            />
            <TextField
              label="Descrição (opcional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />
          </>
        )}

        {step === 1 && (
          <>
            <Autocomplete
              options={tables}
              value={selectedTable ?? null}
              getOptionLabel={(table) => table.label + " (" + table.name + ")"}
              onChange={(_, table) => {
                setTableName(table?.name ?? "");
                setColumn("");
                setGroupBy("");
              }}
              renderInput={(params) => <TextField {...params} label="Pesquisar tabela" />}
            />
            {tableName && (
              <Autocomplete
                options={allCols}
                value={selectedColumn ?? null}
                getOptionLabel={(item) => item.name + (item.numeric ? " (numérico)" : "")}
                onChange={(_, item) => {
                  setColumn(item?.name ?? "");
                  if (!item?.numeric && (aggregation === "sum" || aggregation === "avg"))
                    setAggregation("count");
                }}
                renderInput={(params) => <TextField {...params} label="Pesquisar coluna" />}
              />
            )}
          </>
        )}

        {step === 2 && (
          <>
            <TextField
              select
              label="Agregação"
              value={aggregation}
              onChange={(e) => setAggregation(e.target.value as AggregationType)}
              fullWidth
            >
              {allowedAggregations.map((a) => (
                <MenuItem key={a} value={a}>
                  {a.toUpperCase()}
                </MenuItem>
              ))}
            </TextField>

            <Autocomplete
              options={allCols.map((item) => item.name)}
              value={groupBy || null}
              onChange={(_, value) => setGroupBy(value ?? "")}
              renderInput={(params) => <TextField {...params} label="Agrupar por (opcional)" />}
            />
          </>
        )}

        {step === 3 && (
          <TextField
            select
            label="Tipo de visualização"
            helperText={
              groupBy ? "Indicadores de valor único exigem uma métrica sem agrupamento." : undefined
            }
            value={vizType}
            onChange={(e) => setVizType(e.target.value as VisualizationType)}
            fullWidth
          >
            {VIZ_TYPES.map((v) => (
              <MenuItem key={v.value} value={v.value} disabled={v.value === "card" && !!groupBy}>
                {v.label}
              </MenuItem>
            ))}
          </TextField>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-2">
            <Typography variant="body1">
              <strong>Nome:</strong> {name}
            </Typography>
            {description && (
              <Typography variant="body1">
                <strong>Descrição:</strong> {description}
              </Typography>
            )}
            <Typography variant="body1">
              <strong>Tabela:</strong> {tableName}
            </Typography>
            <Typography variant="body1">
              <strong>Coluna:</strong> {column}
            </Typography>
            <Typography variant="body1">
              <strong>Agregação:</strong> {aggregation.toUpperCase()}
            </Typography>
            {groupBy && (
              <Typography variant="body1">
                <strong>Agrupar por:</strong> {groupBy}
              </Typography>
            )}
            <Typography variant="body1">
              <strong>Visualização:</strong> {VIZ_TYPES.find((v) => v.value === vizType)?.label}
            </Typography>
          </div>
        )}
      </div>

      <div className="ip-crud-actions mt-8 justify-between">
        <Button
          onClick={() =>
            step === 0 ? router.push(`/${instance}/reports/metrics`) : setStep((s) => s - 1)
          }
          disabled={saving}
        >
          {step === 0 ? "Cancelar" : "Voltar"}
        </Button>

        {step < STEPS.length - 1 ? (
          <Button variant="contained" onClick={() => setStep((s) => s + 1)} disabled={!canNext()}>
            Próximo
          </Button>
        ) : (
          <Button variant="contained" onClick={handleFinish} disabled={saving}>
            {saving ? <CircularProgress size={18} /> : "Salvar Métrica"}
          </Button>
        )}
      </div>
    </ReportPageShell>
  );
}
